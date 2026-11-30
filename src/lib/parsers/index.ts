import type { ParsedDocument, SupportedFileType } from "@/types/audit";
import { parseDocx } from "./docxParser";
import { parsePdf } from "./pdfParser";
import { parseXlsx } from "./xlsxParser";

export function detectFileType(fileName: string, bytes: Uint8Array): SupportedFileType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return "xlsx";

  // 魔数兜底识别
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "pdf";
  }

  throw new Error(
    `暂不支持「${fileName}」格式。请拖入 Word（.docx）、PDF（.pdf）或 Excel 报价表（.xlsx）。老版 .doc 请先在 Word/WPS 中另存为 .docx。`
  );
}

export async function parseBidFile(file: File): Promise<ParsedDocument> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return parseBidBytes(bytes, file.name);
}

export async function parseBidBytes(
  bytes: Uint8Array,
  fileName: string
): Promise<ParsedDocument> {
  const fileType = detectFileType(fileName, bytes);
  if (fileType === "docx") return parseDocx(bytes, fileName);
  if (fileType === "pdf") return parsePdf(bytes, fileName);
  return parseXlsx(bytes, fileName);
}
