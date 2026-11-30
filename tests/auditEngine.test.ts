import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import * as XLSX from "xlsx";
import {
  centsToChineseRmb,
  formatCentsToYuan,
  parseChineseRmbAmount,
  parseNumericAmountToCents,
} from "@/lib/checkers/chineseAmount";
import { verifyOfflineUnlockCode } from "@/lib/payment/offlineKey";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { parseBidBytes } from "@/lib/parsers";
import { runFullBidAudit } from "@/lib/checkers";
import {
  buildAuditExcelBytes,
  cleanBidDocument,
} from "@/lib/cleaners";
import {
  generateDemoBidDocxBytes,
  generateDemoTenderDocxBytes,
} from "@/lib/sample/sampleBidGenerator";
import {
  generateUnlockCode,
  verifyUnlockCode,
} from "@/lib/payment/unlockToken";

describe("1. 中文大写金额与整数分精确解析器", () => {
  it("精确解析标准大写金额并零浮点误差", () => {
    const r1 = parseChineseRmbAmount("壹佰贰拾捌万伍仟肆佰元整");
    expect(r1.cents).toBe(128_540_000);
    expect(r1.formattedYuan).toBe("1,285,400.00");
    expect(r1.formatIssues).toHaveLength(0);

    const r2 = parseChineseRmbAmount("人民币玖拾捌万柒仟陆佰伍拾肆元叁角贰分");
    expect(r2.cents).toBe(98_765_432);
    expect(r2.formattedYuan).toBe("987,654.32");
    expect(r2.formatIssues).toHaveLength(0);

    const r3 = parseChineseRmbAmount("壹亿零伍拾万元整");
    expect(r3.cents).toBe(10_050_000_000);
    expect(r3.formatIssues).toHaveLength(0);
  });

  it("检出混用小写汉字与缺失「整」字等不规范书写", () => {
    const rMixed = parseChineseRmbAmount("一佰贰拾万元整");
    expect(rMixed.cents).toBe(120_000_000);
    expect(rMixed.formatIssues.some((s) => s.includes("小写汉字"))).toBe(true);

    const rNoZheng = parseChineseRmbAmount("壹佰贰拾捌万肆仟伍佰元");
    expect(rNoZheng.cents).toBe(128_450_000);
    expect(rNoZheng.formatIssues.some((s) => s.includes("整"))).toBe(true);
  });

  it("支持万元及千分位小写金额解析", () => {
    expect(parseNumericAmountToCents("¥1,285,400.00元")).toBe(128_540_000);
    expect(parseNumericAmountToCents("128.54万元")).toBe(128_540_000);
    expect(formatCentsToYuan(90_000)).toBe("900.00");
  });
});

describe("2. 真实 Word(.docx) 标书六维安检 + 一键清洗 + 复验暗雷归零闭环", () => {
  it("完整检出底层暗雷、大小写差额、报价表算术错、暗标泄密、星号负偏离与过期日期", async () => {
    const [bidBytes, tenderBytes] = await Promise.all([
      generateDemoBidDocxBytes(),
      generateDemoTenderDocxBytes(),
    ]);
    const bidDoc = await parseBidBytes(bidBytes, "demo-bid.docx");
    const tenderDoc = await parseBidBytes(tenderBytes, "demo-tender.docx");

    const report = runFullBidAudit({
      bidDoc,
      tenderDoc,
      referenceDoc: bidDoc, // 用同源标书测试查重与串标作者碰撞
      config: {
        projectName: "江宁区智慧园区弱电及安防系统升级改造项目",
        projectCode: "JN-2026-089",
        purchaserName: "江宁区智慧园区建设指挥部",
        bidDate: "2026-12-01",
        isBlindBid: true,
        companyNames: "北京华盛建工集团有限公司",
        forbiddenOldWords: "海淀区,HD-2025-008",
      },
    });

    expect(report.riskLevel).toBe("high");
    expect(report.counts.fatal).toBeGreaterThanOrEqual(10);

    // 底层元数据、修订、批注、隐藏文字、图片 EXIF 全部精准捕获
    expect(bidDoc.metadata.author).toBe("王伟-华盛工程标书部");
    expect(bidDoc.metadata.company).toBe("北京华盛建工集团有限公司");
    expect(bidDoc.metadata.customProperties).toHaveLength(2);
    expect(bidDoc.revisions.length).toBeGreaterThanOrEqual(2);
    expect(bidDoc.comments).toHaveLength(1);
    expect(bidDoc.hiddenTexts).toHaveLength(1);
    expect(bidDoc.imageExifs).toHaveLength(1);
    expect(bidDoc.imageExifs[0].tags["设备型号 (Model)"]).toBe("iPhone 15 Pro");

    const titles = report.findings.map((f) => f.title).join("\n");
    expect(titles).toContain("大小写金额不一致");
    expect(titles).toContain("投标总报价」金额自相矛盾");
    expect(titles).toContain("报价表横向乘法算错");
    expect(titles).toContain("报价表纵向加总算错");
    expect(titles).toContain("暗标一票否决雷");
    expect(titles).toContain("串号雷");
    expect(titles).toContain("资质/授权过期雷");
    expect(titles).toContain("星号废标条款");
    expect(titles).toContain("底层作者/公司指纹完全撞车");

    // 校验一键清洗脱敏导出：重新解析导出文件，底层暗雷必须 100% 归零！
    const cleaned = await cleanBidDocument(bidDoc);
    expect(cleaned.fileName).toContain("【已清白脱敏】");
    expect(cleaned.removedItems.length).toBeGreaterThanOrEqual(5);

    const reParsed = await parseBidBytes(cleaned.bytes, cleaned.fileName);
    expect(reParsed.metadata.author).toBeUndefined();
    expect(reParsed.metadata.lastModifiedBy).toBeUndefined();
    expect(reParsed.metadata.company).toBeUndefined();
    expect(reParsed.metadata.customProperties).toHaveLength(0);
    expect(reParsed.revisions).toHaveLength(0);
    expect(reParsed.comments).toHaveLength(0);
    expect(reParsed.hiddenTexts).toHaveLength(0);
    expect(reParsed.imageExifs).toHaveLength(0);

    // 确认终稿正文（45日历天）完好保留，且删除的旧稿（90日历天）已被抹除
    const allText = reParsed.paragraphs.map((p) => p.text).join("\n");
    expect(allText).toContain("45日历天内完成全部安装调试");
    expect(allText).not.toContain("90日历天");
    expect(allText).not.toContain("底价测算毛利18%");

    // 校验 Excel 核对总表真实生成且可正常回读
    const excelBytes = buildAuditExcelBytes(report);
    const wb = XLSX.read(excelBytes, { type: "array" });
    expect(wb.SheetNames).toContain("全量废标隐患清单");
    expect(wb.SheetNames).toContain("星号条款响应核对表");
    expect(wb.SheetNames).toContain("标书防雷同对照表");
  });
});

describe("3. 真实 PDF 底层元数据检出与脱敏归零", () => {
  it("检出 PDF 作者/制作工具并在清洗后彻底抹平", async () => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]);
    page.drawText("Bid Total Price Test", { x: 50, y: 750, size: 12 });
    pdfDoc.setAuthor("LiSi-CompanyA");
    pdfDoc.setCreator("WPS Office 2026");
    pdfDoc.setProducer("Internal Bid Maker");
    pdfDoc.setTitle("Old Secret Bid");
    const rawBytes = await pdfDoc.save();

    const parsed = await parseBidBytes(rawBytes, "sample.pdf");
    expect(parsed.metadata.author).toBe("LiSi-CompanyA");
    expect(parsed.metadata.creator).toBe("WPS Office 2026");

    const cleaned = await cleanBidDocument(parsed);
    const reParsed = await parseBidBytes(cleaned.bytes, cleaned.fileName);
    expect(reParsed.metadata.author).toBeUndefined();
    expect(reParsed.metadata.creator).toBeUndefined();
    expect(reParsed.metadata.title).toBeUndefined();
    expect(reParsed.pageCount).toBe(1);
  });
});

describe("4. 零数据库防伪解锁码签发与防篡改核验", () => {
  it("合法单次/30天解锁码通过校验，篡改任意字符立刻拦截", () => {
    const singleCode = generateUnlockCode("single");
    const v1 = verifyUnlockCode(singleCode);
    expect(v1.valid).toBe(true);
    expect(v1.plan).toBe("single");

    const monthCode = generateUnlockCode("month");
    const v2 = verifyUnlockCode(monthCode);
    expect(v2.valid).toBe(true);
    expect(v2.plan).toBe("month");

    // 篡改最后一位字符
    const tampered =
      singleCode.slice(0, -1) + (singleCode.endsWith("A") ? "B" : "A");
    expect(verifyUnlockCode(tampered).valid).toBe(false);
    expect(verifyUnlockCode("FAKE-CODE-1234").valid).toBe(false);
  });

  it("ECDSA P-256 离线公钥验签：真私钥签发卡密 100% 通过，篡改档位或签名立刻拦截", async () => {
    const privPath = path.resolve(process.cwd(), ".secrets/issuer-private.pem");
    const privPem = fs.readFileSync(privPath, "utf8");
    const body = "BS2.S-2612-A1B2C3D4";
    const sigBuf = crypto.sign("sha256", Buffer.from(body, "utf8"), {
      key: privPem,
      dsaEncoding: "ieee-p1363",
    });
    const sigB64Url = sigBuf
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const validCode = `${body}.${sigB64Url}`;

    const resOk = await verifyOfflineUnlockCode(validCode);
    expect(resOk.valid).toBe(true);
    expect(resOk.plan).toBe("single");

    // 尝试把单次码篡改为 30 天月卡（S -> M），必须拦截！
    const forgedMonth = validCode.replace("BS2.S-", "BS2.M-");
    const resForged = await verifyOfflineUnlockCode(forgedMonth);
    expect(resForged.valid).toBe(false);
  });

  it("反向财务大写转换器精确符合财政部87号令标准", () => {
    expect(centsToChineseRmb(128_540_000)).toBe("人民币壹佰贰拾捌万伍仟肆佰元整");
    expect(centsToChineseRmb(100_050)).toBe("人民币壹仟元零伍角整");
    expect(centsToChineseRmb(100_005)).toBe("人民币壹仟元零伍分");
    expect(centsToChineseRmb(98_765_432)).toBe("人民币玖拾捌万柒仟陆佰伍拾肆元叁角贰分");
  });
});
