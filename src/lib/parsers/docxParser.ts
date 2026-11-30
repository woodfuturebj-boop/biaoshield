import JSZip from "jszip";
import type {
  DocumentComment,
  DocumentMetadata,
  DocumentParagraph,
  DocumentRevision,
  DocumentTable,
  HiddenTextItem,
  ImageExifItem,
  ParsedDocument,
} from "@/types/audit";
import {
  getElementsByLocalName,
  getFirstTextByLocalName,
  parseXmlString,
} from "./xmlHelper";
import { extractJpegExif } from "./exifParser";

function extractTextFromParagraphElement(
  pEl: Element,
  includeDeleted = false
): { text: string; hiddenTexts: string[] } {
  const parts: string[] = [];
  const hiddenTexts: string[] = [];

  function walk(node: Node, insideDeleted: boolean) {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const local = el.localName || el.nodeName.split(":").pop();

    if (local === "del") {
      if (!includeDeleted) return;
      for (let i = 0; i < el.childNodes.length; i++) {
        walk(el.childNodes[i], true);
      }
      return;
    }

    if (local === "r") {
      const rPr = getElementsByLocalName(el, "rPr")[0];
      const isHidden = rPr ? getElementsByLocalName(rPr, "vanish").length > 0 : false;
      const runTexts: string[] = [];
      for (let i = 0; i < el.childNodes.length; i++) {
        const child = el.childNodes[i];
        if (child.nodeType !== 1) continue;
        const cEl = child as Element;
        const cLocal = cEl.localName || cEl.nodeName.split(":").pop();
        if (cLocal === "t" || (insideDeleted && cLocal === "delText")) {
          runTexts.push(cEl.textContent || "");
        } else if (cLocal === "tab") {
          runTexts.push("\t");
        } else if (cLocal === "br" || cLocal === "cr") {
          runTexts.push("\n");
        }
      }
      const joined = runTexts.join("");
      if (isHidden && joined.trim().length > 0) {
        hiddenTexts.push(joined.trim());
      }
      parts.push(joined);
      return;
    }

    // 跳过内嵌文本框避免重复（文本框单独抽取）
    if (local === "txbxContent") return;

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i], insideDeleted);
    }
  }

  for (let i = 0; i < pEl.childNodes.length; i++) {
    walk(pEl.childNodes[i], false);
  }

  return { text: parts.join("").replace(/\s+/g, " ").trim(), hiddenTexts };
}

function collectRevisionsFromXml(
  doc: Document,
  sectionName: string
): DocumentRevision[] {
  const revisions: DocumentRevision[] = [];
  const insEls = getElementsByLocalName(doc, "ins");
  for (const el of insEls) {
    const author =
      el.getAttribute("w:author") || el.getAttribute("author") || "未知修改人";
    const date = el.getAttribute("w:date") || el.getAttribute("date") || "";
    const tEls = getElementsByLocalName(el, "t");
    const text = tEls.map((t) => t.textContent || "").join("").trim();
    if (text || author !== "未知修改人") {
      revisions.push({
        type: "insert",
        author,
        date,
        text: text.slice(0, 120) || "（格式或空白插入）",
        locationLabel: sectionName,
      });
    }
  }

  const delEls = getElementsByLocalName(doc, "del");
  for (const el of delEls) {
    const author =
      el.getAttribute("w:author") || el.getAttribute("author") || "未知修改人";
    const date = el.getAttribute("w:date") || el.getAttribute("date") || "";
    const tEls = getElementsByLocalName(el, "delText");
    const text = tEls.map((t) => t.textContent || "").join("").trim();
    revisions.push({
      type: "delete",
      author,
      date,
      text: text.slice(0, 120) || "（删除残留标记）",
      locationLabel: sectionName,
    });
  }

  return revisions;
}

export async function parseDocx(
  bytes: Uint8Array,
  fileName: string
): Promise<ParsedDocument> {
  const zip = await JSZip.loadAsync(bytes);

  const metadata: DocumentMetadata = {
    customProperties: [],
  };

  // 1. 解析 docProps/core.xml
  const coreFile = zip.file("docProps/core.xml");
  if (coreFile) {
    const coreDoc = parseXmlString(await coreFile.async("string"));
    metadata.author = getFirstTextByLocalName(coreDoc, "creator");
    metadata.lastModifiedBy = getFirstTextByLocalName(coreDoc, "lastModifiedBy");
    metadata.title = getFirstTextByLocalName(coreDoc, "title");
    metadata.subject = getFirstTextByLocalName(coreDoc, "subject");
    metadata.keywords = getFirstTextByLocalName(coreDoc, "keywords");
    metadata.created = getFirstTextByLocalName(coreDoc, "created");
    metadata.modified = getFirstTextByLocalName(coreDoc, "modified");
    metadata.revision = getFirstTextByLocalName(coreDoc, "revision");
  }

  // 2. 解析 docProps/app.xml
  let declaredPages = 0;
  const appFile = zip.file("docProps/app.xml");
  if (appFile) {
    const appDoc = parseXmlString(await appFile.async("string"));
    metadata.company = getFirstTextByLocalName(appDoc, "Company");
    metadata.manager = getFirstTextByLocalName(appDoc, "Manager");
    metadata.application = getFirstTextByLocalName(appDoc, "Application");
    metadata.appVersion = getFirstTextByLocalName(appDoc, "AppVersion");
    metadata.totalTimeMinutes = getFirstTextByLocalName(appDoc, "TotalTime");
    const pagesText = getFirstTextByLocalName(appDoc, "Pages");
    if (pagesText && !Number.isNaN(Number(pagesText))) {
      declaredPages = Number(pagesText);
    }
  }

  // 3. 解析 docProps/custom.xml
  const customFile = zip.file("docProps/custom.xml");
  if (customFile) {
    const customDoc = parseXmlString(await customFile.async("string"));
    const props = getElementsByLocalName(customDoc, "property");
    for (const p of props) {
      const name = p.getAttribute("name") || "未命名属性";
      const val = (p.textContent || "").trim();
      if (val) {
        metadata.customProperties.push({ name, value: val });
      }
    }
  }

  const paragraphs: DocumentParagraph[] = [];
  const tables: DocumentTable[] = [];
  const revisions: DocumentRevision[] = [];
  const comments: DocumentComment[] = [];
  const hiddenTexts: HiddenTextItem[] = [];
  let pCounter = 0;

  // 4. 解析主文档 word/document.xml
  const docFile = zip.file("word/document.xml");
  if (docFile) {
    const mainDoc = parseXmlString(await docFile.async("string"));
    revisions.push(...collectRevisionsFromXml(mainDoc, "正文 (word/document.xml)"));

    const body = getElementsByLocalName(mainDoc, "body")[0];
    if (body) {
      let tableIdx = 0;
      for (let i = 0; i < body.childNodes.length; i++) {
        const child = body.childNodes[i];
        if (child.nodeType !== 1) continue;
        const el = child as Element;
        const local = el.localName || el.nodeName.split(":").pop();

        if (local === "p") {
          const { text, hiddenTexts: hList } = extractTextFromParagraphElement(el);
          pCounter++;
          const loc = `正文 · 第 ${pCounter} 段`;
          for (const h of hList) {
            hiddenTexts.push({ text: h, locationLabel: loc });
          }
          if (text) {
            paragraphs.push({
              index: pCounter,
              source: "body",
              locationLabel: loc,
              text,
            });
          }
        } else if (local === "tbl") {
          tableIdx++;
          const rows: string[][] = [];
          const trEls = getElementsByLocalName(el, "tr");
          for (let r = 0; r < trEls.length; r++) {
            // 只取当前表的直接行，避免嵌套表混算
            if (trEls[r].parentNode !== el) continue;
            const rowCells: string[] = [];
            const tcEls = getElementsByLocalName(trEls[r], "tc");
            for (const tc of tcEls) {
              if (tc.parentNode !== trEls[r]) continue;
              const cellPs = getElementsByLocalName(tc, "p");
              const cellTextParts: string[] = [];
              for (const cp of cellPs) {
                const { text, hiddenTexts: hList } =
                  extractTextFromParagraphElement(cp);
                for (const h of hList) {
                  hiddenTexts.push({
                    text: h,
                    locationLabel: `表格 ${tableIdx} · 第 ${r + 1} 行`,
                  });
                }
                if (text) cellTextParts.push(text);
              }
              rowCells.push(cellTextParts.join(" ").trim());
            }
            if (rowCells.length > 0) {
              rows.push(rowCells);
              const joinedRow = rowCells.filter(Boolean).join(" | ");
              if (joinedRow) {
                pCounter++;
                paragraphs.push({
                  index: pCounter,
                  source: "table",
                  locationLabel: `表格 ${tableIdx} · 第 ${r + 1} 行`,
                  text: joinedRow,
                });
              }
            }
          }
          if (rows.length > 0) {
            // 检测表格上方紧邻段落或表头是否写明「单位：万元」
            const prevParaText = paragraphs[paragraphs.length - rows.length - 1]?.text || "";
            const headerJoined = rows.slice(0, 2).flat().join(" ");
            const unitHint = /单位\s*[:：]?\s*万元|\(万元\)|（万元）/.test(
              prevParaText + " " + headerJoined
            )
              ? "wanyuan"
              : "yuan";
            tables.push({
              index: tableIdx,
              locationLabel: `表格 ${tableIdx}`,
              unitHint,
              rows,
            });
          }
        }
      }
    }

    // 抽取内嵌文本框 txbxContent
    const txbxEls = getElementsByLocalName(mainDoc, "txbxContent");
    txbxEls.forEach((tx, idx) => {
      const ps = getElementsByLocalName(tx, "p");
      for (const p of ps) {
        const { text, hiddenTexts: hList } = extractTextFromParagraphElement(p);
        const loc = `文本框 ${idx + 1}`;
        for (const h of hList) {
          hiddenTexts.push({ text: h, locationLabel: loc });
        }
        if (text) {
          pCounter++;
          paragraphs.push({
            index: pCounter,
            source: "textbox",
            locationLabel: loc,
            text,
          });
        }
      }
    });
  }

  // 5. 解析所有页眉与页脚 word/header*.xml & word/footer*.xml
  const hfNames = Object.keys(zip.files)
    .filter((name) => /^word\/(header|footer)\d*\.xml$/i.test(name))
    .sort();

  for (const hfName of hfNames) {
    const hfFile = zip.file(hfName);
    if (!hfFile) continue;
    const isHeader = hfName.toLowerCase().includes("header");
    const shortName = hfName.replace("word/", "");
    const hfDoc = parseXmlString(await hfFile.async("string"));
    revisions.push(
      ...collectRevisionsFromXml(
        hfDoc,
        `${isHeader ? "页眉" : "页脚"} (${shortName})`
      )
    );
    const ps = getElementsByLocalName(hfDoc, "p");
    for (const p of ps) {
      const { text, hiddenTexts: hList } = extractTextFromParagraphElement(p);
      const loc = `${isHeader ? "页眉" : "页脚"} (${shortName})`;
      for (const h of hList) {
        hiddenTexts.push({ text: h, locationLabel: loc });
      }
      if (text) {
        pCounter++;
        paragraphs.push({
          index: pCounter,
          source: isHeader ? "header" : "footer",
          locationLabel: loc,
          text,
        });
      }
    }
  }

  // 6. 解析批注 word/comments.xml
  const commentsFile = zip.file("word/comments.xml");
  if (commentsFile) {
    const cDoc = parseXmlString(await commentsFile.async("string"));
    const cEls = getElementsByLocalName(cDoc, "comment");
    for (const c of cEls) {
      const id = c.getAttribute("w:id") || c.getAttribute("id") || "";
      const author =
        c.getAttribute("w:author") || c.getAttribute("author") || "未知批注人";
      const date = c.getAttribute("w:date") || c.getAttribute("date") || "";
      const tEls = getElementsByLocalName(c, "t");
      const text = tEls.map((t) => t.textContent || "").join("").trim();
      comments.push({
        id,
        author,
        date,
        text: text.slice(0, 150) || "（空白批注残留）",
      });
    }
  }

  // 7. 扫描脚注与尾注（常藏旧模板备注或企业标识）
  for (const notePath of ["word/footnotes.xml", "word/endnotes.xml"]) {
    const nFile = zip.file(notePath);
    if (!nFile) continue;
    const isEndnote = notePath.includes("endnotes");
    const nDoc = parseXmlString(await nFile.async("string"));
    const ps = getElementsByLocalName(nDoc, "p");
    for (const p of ps) {
      const { text } = extractTextFromParagraphElement(p);
      if (text) {
        pCounter++;
        paragraphs.push({
          index: pCounter,
          source: "footnote",
          locationLabel: isEndnote ? "尾注区域" : "脚注区域",
          text,
        });
      }
    }
  }

  // 8. 扫描文档外部超链接与企业邮箱（word/_rels/*.rels）
  const externalLinksSet = new Set<string>();
  const relPaths = Object.keys(zip.files).filter((n) =>
    /^word\/_rels\/.+\.rels$/i.test(n)
  );
  for (const rp of relPaths) {
    const rf = zip.file(rp);
    if (!rf) continue;
    const rDoc = parseXmlString(await rf.async("string"));
    const rels = getElementsByLocalName(rDoc, "Relationship");
    for (const rel of rels) {
      const mode = rel.getAttribute("TargetMode") || "";
      const target = (rel.getAttribute("Target") || "").trim();
      if (
        mode.toLowerCase() === "external" &&
        target &&
        /^(https?:|mailto:|www\.)/i.test(target)
      ) {
        externalLinksSet.add(target);
      }
    }
  }

  // 9. 扫描内嵌 JPEG 图片的 EXIF 信息
  const imageExifs: ImageExifItem[] = [];
  const mediaNames = Object.keys(zip.files).filter((name) =>
    /^word\/media\/.+\.(jpe?g)$/i.test(name)
  );
  for (const mName of mediaNames) {
    const mFile = zip.file(mName);
    if (!mFile) continue;
    const imgBytes = await mFile.async("uint8array");
    const tags = extractJpegExif(imgBytes);
    if (Object.keys(tags).length > 0) {
      imageExifs.push({
        imageName: mName.replace("word/media/", ""),
        tags,
      });
    }
  }

  const charCount = paragraphs.reduce((sum, p) => sum + p.text.length, 0);
  const estimatedPages = declaredPages > 0 ? declaredPages : Math.max(1, Math.ceil(charCount / 900));

  return {
    fileName,
    fileSize: bytes.byteLength,
    fileType: "docx",
    rawBytes: bytes,
    pageCount: estimatedPages,
    charCount,
    externalLinks: Array.from(externalLinksSet),
    metadata,
    paragraphs,
    tables,
    revisions,
    comments,
    hiddenTexts,
    imageExifs,
  };
}
