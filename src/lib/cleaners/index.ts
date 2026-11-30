import type { CleanResult, ParsedDocument } from "@/types/audit";
import { cleanDocxBytes } from "./docxCleaner";
import { cleanPdfBytes } from "./pdfCleaner";

export { buildAuditExcelBytes } from "./reportExporter";

export async function cleanBidDocument(doc: ParsedDocument): Promise<CleanResult> {
  if (doc.fileType === "docx") {
    return cleanDocxBytes(doc.rawBytes, doc.fileName);
  }
  if (doc.fileType === "pdf") {
    return cleanPdfBytes(doc.rawBytes, doc.fileName);
  }
  throw new Error("Excel 报价表暂不支持自动改写导出，请根据核对清单在 Excel 中手动修正后另存。");
}
