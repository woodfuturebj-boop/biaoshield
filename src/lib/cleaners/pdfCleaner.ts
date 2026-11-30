import { PDFDocument, PDFName } from "pdf-lib";
import type { CleanResult } from "@/types/audit";

/**
 * 真实重写 PDF 底层 Info 字典与 XMP 元数据流，彻底抹除作者、制作工具、修改时间与文档追踪指纹。
 */
export async function cleanPdfBytes(
  rawBytes: Uint8Array,
  originalFileName: string
): Promise<CleanResult> {
  const pdfDoc = await PDFDocument.load(rawBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const removedItems: string[] = [];

  if (pdfDoc.getAuthor()) removedItems.push(`清除 PDF 作者：${pdfDoc.getAuthor()}`);
  if (pdfDoc.getCreator())
    removedItems.push(`清除创建工具指纹：${pdfDoc.getCreator()}`);
  if (pdfDoc.getProducer())
    removedItems.push(`清除生成引擎指纹：${pdfDoc.getProducer()}`);
  if (pdfDoc.getTitle() || pdfDoc.getSubject() || pdfDoc.getKeywords()) {
    removedItems.push("清除 PDF 隐藏标题 / 主题 / 关键词");
  }

  // 清空所有 Info 字段
  pdfDoc.setTitle("");
  pdfDoc.setAuthor("");
  pdfDoc.setSubject("");
  pdfDoc.setKeywords([]);
  pdfDoc.setCreator("");
  pdfDoc.setProducer("");

  // 彻底删除底层 XMP Metadata 流
  if (pdfDoc.catalog.has(PDFName.of("Metadata"))) {
    pdfDoc.catalog.delete(PDFName.of("Metadata"));
    removedItems.push("彻底剥离 PDF 隐藏 XMP 追踪数据流");
  }

  // 直接清空 Info 字典中的日期字段，防止 pdf-lib 自动写入新时间戳
  const outBytes = await pdfDoc.save({
    useObjectStreams: true,
    updateFieldAppearances: false,
  });

  // 二次剥离 Info 字典中残留的 CreationDate / ModDate / Producer（pdf-lib save 可能重填默认 Producer）
  const secondPass = await PDFDocument.load(outBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const infoRef = secondPass.context.trailerInfo.Info;
  if (infoRef) {
    delete secondPass.context.trailerInfo.Info;
    removedItems.push("清空底层 Info 字典时间戳与软件签名");
  }
  if (secondPass.catalog.has(PDFName.of("Metadata"))) {
    secondPass.catalog.delete(PDFName.of("Metadata"));
  }

  const finalBytes = await secondPass.save({
    useObjectStreams: true,
    updateFieldAppearances: false,
  });

  const baseName = originalFileName.replace(/\.pdf$/i, "");
  return {
    fileName: `【已清白脱敏】${baseName}.pdf`,
    mimeType: "application/pdf",
    bytes: finalBytes,
    removedItems:
      removedItems.length > 0
        ? removedItems
        : ["已完成 PDF 底层属性清空与安全重封装"],
  };
}
