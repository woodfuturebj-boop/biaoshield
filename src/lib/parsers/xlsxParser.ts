import * as XLSX from "xlsx";
import type {
  DocumentMetadata,
  DocumentParagraph,
  DocumentTable,
  ParsedDocument,
} from "@/types/audit";

export async function parseXlsx(
  bytes: Uint8Array,
  fileName: string
): Promise<ParsedDocument> {
  const workbook = XLSX.read(bytes, { type: "array" });

  const props = workbook.Props || {};
  const metadata: DocumentMetadata = {
    author: props.Author?.trim() || undefined,
    lastModifiedBy: props.LastAuthor?.trim() || undefined,
    company: props.Company?.trim() || undefined,
    manager: props.Manager?.trim() || undefined,
    title: props.Title?.trim() || undefined,
    subject: props.Subject?.trim() || undefined,
    keywords: props.Keywords?.trim() || undefined,
    application: props.Application?.trim() || undefined,
    created: props.CreatedDate ? new Date(props.CreatedDate).toISOString() : undefined,
    modified: props.ModifiedDate ? new Date(props.ModifiedDate).toISOString() : undefined,
    customProperties: [],
  };

  if (workbook.Custprops) {
    for (const [k, v] of Object.entries(workbook.Custprops)) {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        metadata.customProperties.push({ name: k, value: String(v).trim() });
      }
    }
  }

  const tables: DocumentTable[] = [];
  const paragraphs: DocumentParagraph[] = [];
  let pCounter = 0;

  workbook.SheetNames.forEach((sheetName, sIdx) => {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
    });

    const cleanRows: string[][] = [];
    rows.forEach((row, rIdx) => {
      if (!Array.isArray(row)) return;
      const cells = row.map((cell) => String(cell ?? "").trim());
      if (cells.some((c) => c.length > 0)) {
        cleanRows.push(cells);
        pCounter++;
        paragraphs.push({
          index: pCounter,
          source: "table",
          locationLabel: `工作表「${sheetName}」 · 第 ${rIdx + 1} 行`,
          text: cells.filter(Boolean).join(" | "),
        });
      }
    });

    if (cleanRows.length > 0) {
      tables.push({
        index: sIdx + 1,
        locationLabel: `工作表「${sheetName}」`,
        rows: cleanRows,
      });
    }
  });

  const charCount = paragraphs.reduce((sum, p) => sum + p.text.length, 0);

  return {
    fileName,
    fileSize: bytes.byteLength,
    fileType: "xlsx",
    rawBytes: bytes,
    pageCount: Math.max(1, workbook.SheetNames.length),
    charCount,
    metadata,
    paragraphs,
    tables,
    revisions: [],
    comments: [],
    hiddenTexts: [],
    imageExifs: [],
  };
}
