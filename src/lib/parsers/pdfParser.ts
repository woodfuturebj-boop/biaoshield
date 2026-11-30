import { PDFDocument, PDFName } from "pdf-lib";
import type {
  DocumentMetadata,
  DocumentParagraph,
  DocumentTable,
  ParsedDocument,
} from "@/types/audit";

/**
 * 纯本地 PDF 深度解析器：
 * 1) 使用 pdf-lib 读取底层 Info 字典与 XMP 元数据流
 * 2) 使用 pdfjs-dist（本地自托管 worker，支持断网）逐页精准抽取文本行与坐标分列
 */
export async function parsePdf(
  bytes: Uint8Array,
  fileName: string
): Promise<ParsedDocument> {
  const metadata: DocumentMetadata = {
    customProperties: [],
    hasXmpMetadata: false,
  };

  let pageCount = 1;
  const pageSizeAlerts: string[] = [];

  // 1. pdf-lib 读取底层元数据字典、XMP 流与页面尺寸一致性
  try {
    const pdfDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    pageCount = pdfDoc.getPageCount();
    const cleanStr = (v?: string) => (v && v.trim().length > 0 ? v.trim() : undefined);

    metadata.author = cleanStr(pdfDoc.getAuthor());
    metadata.title = cleanStr(pdfDoc.getTitle());
    metadata.subject = cleanStr(pdfDoc.getSubject());
    metadata.keywords = cleanStr(pdfDoc.getKeywords());
    metadata.creator = cleanStr(pdfDoc.getCreator());
    metadata.producer = cleanStr(pdfDoc.getProducer());
    const created = pdfDoc.getCreationDate();
    const modified = pdfDoc.getModificationDate();
    if (created) metadata.created = created.toISOString();
    if (modified) metadata.modified = modified.toISOString();

    const xmpRef = pdfDoc.catalog.get(PDFName.of("Metadata"));
    if (xmpRef) {
      metadata.hasXmpMetadata = true;
    }

    // 扫描各页尺寸，抓出 A4 正文中混入异常异形页或横竖错乱页
    if (pageCount >= 2) {
      const sizeBuckets = new Map<string, number[]>();
      const pages = pdfDoc.getPages();
      pages.forEach((pg, idx) => {
        const { width, height } = pg.getSize();
        const key = `${Math.round(width / 10) * 10}x${Math.round(height / 10) * 10}`;
        const list = sizeBuckets.get(key) || [];
        list.push(idx + 1);
        sizeBuckets.set(key, list);
      });
      if (sizeBuckets.size >= 2) {
        const sorted = Array.from(sizeBuckets.entries()).sort(
          (a, b) => b[1].length - a[1].length
        );
        const mainSize = sorted[0][0];
        sorted.slice(1).forEach(([sz, nums]) => {
          pageSizeAlerts.push(
            `第 ${nums.slice(0, 6).join("、")}${nums.length > 6 ? "等" : ""} 页尺寸为 ${sz}pt，与主流页（${mainSize}pt）不一致`
          );
        });
      }
    }
  } catch {
    // 某些特殊加密 PDF 降级由 pdfjs 处理
  }

  // 2. pdfjs-dist 逐页精准抽取文本与行结构
  const paragraphs: DocumentParagraph[] = [];
  const tables: DocumentTable[] = [];
  const blankPages: number[] = [];
  let pCounter = 0;

  try {
    const pdfjsLib = await import("pdfjs-dist");
    if (typeof window !== "undefined") {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
      pdfjsLib.GlobalWorkerOptions.workerSrc = `${basePath}/pdf.worker.min.mjs`;
    }

    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(),
      useSystemFonts: true,
      disableFontFace: typeof window === "undefined",
    });

    const pdf = await loadingTask.promise;
    pageCount = pdf.numPages;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();

      // 按 Y 坐标归并成行，再按 X 坐标排序，保留自然表格列结构
      type TextChunk = { str: string; x: number; y: number };
      const items: TextChunk[] = [];
      for (const rawItem of textContent.items) {
        if ("str" in rawItem && rawItem.str.trim().length > 0) {
          const transform = rawItem.transform as number[];
          items.push({
            str: rawItem.str,
            x: Math.round(transform[4] || 0),
            y: Math.round(transform[5] || 0),
          });
        }
      }

      if (items.length === 0) {
        blankPages.push(pageNum);
      }

      // PDF 坐标系 Y 越大越靠上
      items.sort((a, b) => {
        if (Math.abs(b.y - a.y) > 4) return b.y - a.y;
        return a.x - b.x;
      });

      const lines: TextChunk[][] = [];
      for (const item of items) {
        const lastLine = lines[lines.length - 1];
        if (lastLine && Math.abs(lastLine[0].y - item.y) <= 5) {
          lastLine.push(item);
        } else {
          lines.push([item]);
        }
      }

      const candidateTableRows: string[][] = [];

      lines.forEach((lineChunks, lineIdx) => {
        lineChunks.sort((a, b) => a.x - b.x);
        // 检测列间距较大的单元格
        const cells: string[] = [];
        let currentCell = "";
        let prevX = -1000;
        for (const chunk of lineChunks) {
          if (currentCell && chunk.x - prevX > 28) {
            cells.push(currentCell.trim());
            currentCell = chunk.str;
          } else {
            currentCell += (currentCell ? " " : "") + chunk.str;
          }
          prevX = chunk.x + chunk.str.length * 6;
        }
        if (currentCell.trim()) cells.push(currentCell.trim());

        const lineText = cells.join(" ").replace(/\s+/g, " ").trim();
        if (!lineText) return;

        // 判断页眉页脚位置
        const yPos = lineChunks[0].y;
        const source: DocumentParagraph["source"] =
          lineIdx === 0 && yPos > 760
            ? "header"
            : lineIdx === lines.length - 1 && yPos < 65
              ? "footer"
              : "body";

        pCounter++;
        paragraphs.push({
          index: pCounter,
          page: pageNum,
          source,
          locationLabel:
            source === "header"
              ? `第 ${pageNum} 页 · 页眉区域`
              : source === "footer"
                ? `第 ${pageNum} 页 · 页脚区域`
                : `第 ${pageNum} 页 · 第 ${lineIdx + 1} 行`,
          text: lineText,
        });

        if (cells.length >= 3) {
          candidateTableRows.push(cells);
        }
      });

      if (candidateTableRows.length >= 2) {
        tables.push({
          index: tables.length + 1,
          locationLabel: `第 ${pageNum} 页 · 报价/明细区域`,
          rows: candidateTableRows,
        });
      }
    }
  } catch (err) {
    // 保留已读取的底层元数据，记录降级提示
    console.warn("PDF text extraction warning:", err);
  }

  const charCount = paragraphs.reduce((sum, p) => sum + p.text.length, 0);
  const avgCharsPerPage = pageCount > 0 ? charCount / pageCount : 0;
  const isScannedPdf = pageCount >= 1 && avgCharsPerPage < 20;

  return {
    fileName,
    fileSize: bytes.byteLength,
    fileType: "pdf",
    rawBytes: bytes,
    pageCount,
    charCount,
    isScannedPdf,
    blankPages: isScannedPdf ? [] : blankPages,
    pageSizeAlerts,
    metadata,
    paragraphs,
    tables,
    revisions: [],
    comments: [],
    hiddenTexts: [],
    imageExifs: [],
  };
}
