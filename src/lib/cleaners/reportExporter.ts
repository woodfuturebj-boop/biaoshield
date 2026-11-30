import * as XLSX from "xlsx";
import type { AuditReport } from "@/types/audit";

const SEVERITY_CN: Record<string, string> = {
  fatal: "致命废标雷（必须立刻处理）",
  warning: "高危风险（强烈建议复核）",
  info: "提示项",
};

const CATEGORY_CN: Record<string, string> = {
  metadata: "底层暗雷与修改痕迹",
  amount: "大小写金额与算术复核",
  leakage: "张冠李戴与暗标泄密",
  starClause: "招标★星号条款响应",
  similarity: "标书防雷同与串标碰撞",
  date: "证件有效期与日期逻辑",
};

const STAR_STATUS_CN: Record<string, string> = {
  matched: "已命中响应",
  partial: "部分命中（请人工复核）",
  negative_deviation: "疑似负偏离（一票否决高危！）",
  missing: "未检出响应（一票否决高危！）",
};

/**
 * 纯本地导出可打印/交接的 Excel 核对总表（含废标隐患表、星号条款矩阵、查重段落对照）
 */
export function buildAuditExcelBytes(report: AuditReport): Uint8Array {
  const wb = XLSX.utils.book_new();

  // Sheet 1: 封标前安检总览与全量隐患清单
  const findingRows = [
    ["标盾安检台 · 投标文件封标前防废标核对清单"],
    [
      "检测文件",
      report.fileName,
      "安检评分",
      `${report.score} 分`,
      "生成时间",
      new Date(report.generatedAt).toLocaleString("zh-CN"),
    ],
    [
      "致命废标雷",
      report.counts.fatal,
      "高危提醒",
      report.counts.warning,
      "可一键自动脱敏",
      report.counts.autoCleanable,
    ],
    [],
    [
      "序号",
      "风险等级",
      "所属维度",
      "问题标题",
      "精确定位",
      "原文/底层证据摘录",
      "为什么容易废标",
      "整改建议",
      "复核打钩（人工确认）",
    ],
    ...report.findings.map((f, idx) => [
      idx + 1,
      SEVERITY_CN[f.severity] || f.severity,
      CATEGORY_CN[f.category] || f.category,
      f.title,
      f.location,
      f.evidence,
      f.detail,
      f.suggestion,
      "[  ] 已处理",
    ]),
  ];

  const ws1 = XLSX.utils.aoa_to_sheet(findingRows);
  ws1["!cols"] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 20 },
    { wch: 36 },
    { wch: 26 },
    { wch: 44 },
    { wch: 44 },
    { wch: 36 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, "全量废标隐患清单");

  // Sheet 2: 招标星号条款核对矩阵
  if (report.starClauses.length > 0) {
    const starRows = [
      [
        "序号",
        "条款类型",
        "招标文件出处",
        "招标红线原文",
        "关键提取词",
        "核对状态",
        "投标文件对应位置",
        "说明与建议",
      ],
      ...report.starClauses.map((s) => [
        s.index,
        s.clauseTag,
        s.sourceLocation,
        s.clauseText,
        s.keywords.join(" / "),
        STAR_STATUS_CN[s.status] || s.status,
        s.matchedLocation || "未定位",
        s.note,
      ]),
    ];
    const ws2 = XLSX.utils.aoa_to_sheet(starRows);
    ws2["!cols"] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 22 },
      { wch: 46 },
      { wch: 26 },
      { wch: 24 },
      { wch: 24 },
      { wch: 36 },
    ];
    XLSX.utils.book_append_sheet(wb, ws2, "星号条款响应核对表");
  }

  // Sheet 3: 标书防雷同高重合段落对照
  if (report.similaritySummary && report.similaritySummary.topPairs.length > 0) {
    const simRows = [
      [
        "参考比对标书",
        report.similaritySummary.referenceFileName,
        "综合重合率",
        `${report.similaritySummary.overallRate}%`,
      ],
      [],
      ["重合度", "本标书位置", "本标书原文摘录", "参考标书位置", "参考标书原文摘录"],
      ...report.similaritySummary.topPairs.map((p) => [
        `${Math.round(p.similarity * 100)}%`,
        p.primaryLocation,
        p.primaryText,
        p.referenceLocation,
        p.referenceText,
      ]),
    ];
    const ws3 = XLSX.utils.aoa_to_sheet(simRows);
    ws3["!cols"] = [
      { wch: 10 },
      { wch: 22 },
      { wch: 46 },
      { wch: 22 },
      { wch: 46 },
    ];
    XLSX.utils.book_append_sheet(wb, ws3, "标书防雷同对照表");
  }

  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Uint8Array(out);
}
