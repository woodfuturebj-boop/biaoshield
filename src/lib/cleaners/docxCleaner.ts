import JSZip from "jszip";
import type { CleanResult } from "@/types/audit";
import {
  getElementsByLocalName,
  parseXmlString,
  serializeXmlDoc,
} from "../parsers/xmlHelper";
import { stripJpegMetadata } from "../parsers/exifParser";

function removeNodesByLocalNames(doc: Document, localNames: Set<string>): number {
  let removed = 0;
  const all = doc.getElementsByTagName("*");
  const targets: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    const local = el.localName || el.nodeName.split(":").pop() || "";
    if (localNames.has(local)) {
      targets.push(el);
    }
  }
  for (const el of targets) {
    if (el.parentNode) {
      el.parentNode.removeChild(el);
      removed++;
    }
  }
  return removed;
}

function unwrapNodesByLocalName(doc: Document, localName: string): number {
  let count = 0;
  const targets = getElementsByLocalName(doc, localName);
  for (const el of targets) {
    const parent = el.parentNode;
    if (!parent) continue;
    while (el.firstChild) {
      parent.insertBefore(el.firstChild, el);
    }
    parent.removeChild(el);
    count++;
  }
  return count;
}

function removeHiddenTextRuns(doc: Document): number {
  let count = 0;
  const runs = getElementsByLocalName(doc, "r");
  for (const run of runs) {
    const rPr = getElementsByLocalName(run, "rPr")[0];
    if (!rPr) continue;
    if (getElementsByLocalName(rPr, "vanish").length > 0 && run.parentNode) {
      run.parentNode.removeChild(run);
      count++;
    }
  }
  return count;
}

/**
 * 真实修改 .docx 底层 XML 包，彻底清除：
 * 1) core.xml / app.xml 作者、修改人、公司、标题、主题、关键词、编辑时长、时间指纹
 * 2) custom.xml 自定义属性（并同步清理 Content_Types 与 _rels 引用）
 * 3) 所有批注文件及正文批注标记
 * 4) 所有修订痕迹（接受终稿 w:ins、彻底删除 w:del 与格式变更记录）
 * 5) 肉眼不可见的隐藏文字（w:vanish）
 * 6) 内嵌 JPEG 图片的 EXIF / GPS / 编辑软件指纹（画质 100% 无损）
 */
export async function cleanDocxBytes(
  rawBytes: Uint8Array,
  originalFileName: string
): Promise<CleanResult> {
  const zip = await JSZip.loadAsync(rawBytes);
  const removedItems: string[] = [];

  // 1. 清理 docProps/core.xml
  const coreFile = zip.file("docProps/core.xml");
  if (coreFile) {
    const coreDoc = parseXmlString(await coreFile.async("string"));
    const fieldsToClear = [
      "creator",
      "lastModifiedBy",
      "title",
      "subject",
      "description",
      "keywords",
      "category",
      "contentStatus",
      "created",
      "modified",
    ];
    let clearedCore = 0;
    for (const f of fieldsToClear) {
      const els = getElementsByLocalName(coreDoc, f);
      for (const el of els) {
        if ((el.textContent || "").trim()) clearedCore++;
        el.textContent = "";
      }
    }
    const revEls = getElementsByLocalName(coreDoc, "revision");
    for (const el of revEls) {
      el.textContent = "1";
    }
    zip.file("docProps/core.xml", serializeXmlDoc(coreDoc));
    if (clearedCore > 0) {
      removedItems.push(`清空底层核心属性（作者/修改人/时间等 ${clearedCore} 项）`);
    }
  }

  // 2. 清理 docProps/app.xml
  const appFile = zip.file("docProps/app.xml");
  if (appFile) {
    const appDoc = parseXmlString(await appFile.async("string"));
    let clearedApp = 0;
    for (const f of ["Company", "Manager", "HyperlinkBase", "Application", "AppVersion"]) {
      const els = getElementsByLocalName(appDoc, f);
      for (const el of els) {
        if ((el.textContent || "").trim()) clearedApp++;
        el.textContent = "";
      }
    }
    const timeEls = getElementsByLocalName(appDoc, "TotalTime");
    for (const el of timeEls) {
      el.textContent = "0";
    }
    zip.file("docProps/app.xml", serializeXmlDoc(appDoc));
    if (clearedApp > 0) {
      removedItems.push(`清空建档公司/软件指纹属性（${clearedApp} 项）`);
    }
  }

  // 3. 删除 docProps/custom.xml 及关联引用
  const removedPartPaths = new Set<string>();
  if (zip.file("docProps/custom.xml")) {
    zip.remove("docProps/custom.xml");
    removedPartPaths.add("/docProps/custom.xml");
    removedItems.push("移除自定义隐藏属性文件 (docProps/custom.xml)");
  }

  // 4. 删除全部批注 XML 文件
  const commentFiles = Object.keys(zip.files).filter((p) =>
    /^word\/comments.*\.xml$/i.test(p)
  );
  if (commentFiles.length > 0) {
    for (const cf of commentFiles) {
      zip.remove(cf);
      removedPartPaths.add("/" + cf);
    }
    removedItems.push(`彻底删除内部批注文件（${commentFiles.length} 个）`);
  }

  // 同步清理 _rels/.rels、word/_rels/document.xml.rels、[Content_Types].xml，确保 Word 100% 完好打开
  if (removedPartPaths.size > 0) {
    const ctFile = zip.file("[Content_Types].xml");
    if (ctFile) {
      const ctDoc = parseXmlString(await ctFile.async("string"));
      const overrides = getElementsByLocalName(ctDoc, "Override");
      for (const ov of overrides) {
        const pn = ov.getAttribute("PartName") || "";
        if (removedPartPaths.has(pn) && ov.parentNode) {
          ov.parentNode.removeChild(ov);
        }
      }
      zip.file("[Content_Types].xml", serializeXmlDoc(ctDoc));
    }

    for (const relPath of ["_rels/.rels", "word/_rels/document.xml.rels"]) {
      const relFile = zip.file(relPath);
      if (!relFile) continue;
      const relDoc = parseXmlString(await relFile.async("string"));
      const rels = getElementsByLocalName(relDoc, "Relationship");
      for (const rel of rels) {
        const target = rel.getAttribute("Target") || "";
        const normalizedTarget = target.startsWith("/")
          ? target
          : relPath.startsWith("word/")
            ? "/word/" + target
            : "/" + target;
        if (
          removedPartPaths.has(normalizedTarget) ||
          /comments.*\.xml$/i.test(target) ||
          /custom\.xml$/i.test(target)
        ) {
          if (rel.parentNode) rel.parentNode.removeChild(rel);
        }
      }
      zip.file(relPath, serializeXmlDoc(relDoc));
    }
  }

  // 5. 清理正文与全部页眉页脚中的修订痕迹、批注锚点、隐藏文字
  const xmlTargets = Object.keys(zip.files).filter((p) =>
    /^word\/(document|header\d*|footer\d*)\.xml$/i.test(p)
  );

  let totalIns = 0;
  let totalDel = 0;
  let totalCommentRefs = 0;
  let totalHidden = 0;

  const commentRefNames = new Set([
    "commentRangeStart",
    "commentRangeEnd",
    "commentReference",
  ]);
  const delAndChangeNames = new Set([
    "del",
    "rPrChange",
    "pPrChange",
    "sectPrChange",
    "tblPrChange",
    "trPrChange",
    "tcPrChange",
    "tblGridChange",
    "numberingChange",
  ]);

  for (const xmlPath of xmlTargets) {
    const f = zip.file(xmlPath);
    if (!f) continue;
    const xDoc = parseXmlString(await f.async("string"));

    totalCommentRefs += removeNodesByLocalNames(xDoc, commentRefNames);
    totalDel += removeNodesByLocalNames(xDoc, delAndChangeNames);
    totalIns += unwrapNodesByLocalName(xDoc, "ins");
    totalHidden += removeHiddenTextRuns(xDoc);

    zip.file(xmlPath, serializeXmlDoc(xDoc));
  }

  if (totalIns + totalDel > 0) {
    removedItems.push(
      `清理未接受修订痕迹（接受终稿 ${totalIns} 处插入，彻底抹除 ${totalDel} 处删除/改痕）`
    );
  }
  if (totalCommentRefs > 0) {
    removedItems.push(`清除正文批注锚点 ${totalCommentRefs} 处`);
  }
  if (totalHidden > 0) {
    removedItems.push(`清除肉眼不可见的隐藏文字块 ${totalHidden} 处`);
  }

  // 6. 关闭 word/settings.xml 中的 trackRevisions 修订追踪开关
  const settingsFile = zip.file("word/settings.xml");
  if (settingsFile) {
    const sDoc = parseXmlString(await settingsFile.async("string"));
    const trRemoved = removeNodesByLocalNames(sDoc, new Set(["trackRevisions"]));
    if (trRemoved > 0) {
      zip.file("word/settings.xml", serializeXmlDoc(sDoc));
      removedItems.push("自动关闭文档默认「修订追踪」开关");
    }
  }

  // 7. 无损剥离所有内嵌 JPEG 图片的 EXIF / GPS / 软件信息
  const jpgPaths = Object.keys(zip.files).filter((p) =>
    /^word\/media\/.+\.(jpe?g)$/i.test(p)
  );
  let strippedImgCount = 0;
  for (const jp of jpgPaths) {
    const imgFile = zip.file(jp);
    if (!imgFile) continue;
    const imgBytes = await imgFile.async("uint8array");
    const { cleaned, stripped } = stripJpegMetadata(imgBytes);
    if (stripped) {
      zip.file(jp, cleaned);
      strippedImgCount++;
    }
  }
  if (strippedImgCount > 0) {
    removedItems.push(`无损剥离 ${strippedImgCount} 张内嵌图片的 EXIF/设备/GPS 指纹`);
  }

  const outBytes = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const baseName = originalFileName.replace(/\.docx$/i, "");
  return {
    fileName: `【已清白脱敏】${baseName}.docx`,
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    bytes: outBytes,
    removedItems:
      removedItems.length > 0
        ? removedItems
        : ["已完成全量属性标准化校验与重新封装"],
  };
}
