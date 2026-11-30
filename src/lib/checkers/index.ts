import type {
  AuditConfig,
  AuditFinding,
  AuditReport,
  CategoryStat,
  FindingCategory,
  ParsedDocument,
} from "@/types/audit";
import { runMetadataCheck } from "./metadataChecker";
import { runAmountAndArithmeticCheck } from "./amountChecker";
import { runLeakageAndTemplateCheck } from "./leakageChecker";
import { runStarClauseCheck } from "./starClauseChecker";
import {
  runDateAndExpiryCheck,
  runSimilarityCheck,
} from "./similarityAndDateChecker";

const CATEGORY_LABELS: Record<FindingCategory, string> = {
  metadata: "底层暗雷与修改痕迹",
  amount: "大小写金额与算术复核",
  leakage: "张冠李戴与暗标泄密",
  starClause: "招标★星号条款响应",
  similarity: "标书防雷同与串标碰撞",
  date: "证件有效期与日期逻辑",
};

const SEVERITY_ORDER: Record<AuditFinding["severity"], number> = {
  fatal: 0,
  warning: 1,
  info: 2,
};

export function runFullBidAudit(params: {
  bidDoc: ParsedDocument;
  config: AuditConfig;
  tenderDoc?: ParsedDocument;
  referenceDoc?: ParsedDocument;
}): AuditReport {
  const { bidDoc, config, tenderDoc, referenceDoc } = params;

  const metaRes = runMetadataCheck(bidDoc, config);
  const amountFindings = runAmountAndArithmeticCheck(bidDoc);
  const leakageFindings = runLeakageAndTemplateCheck(bidDoc, config);
  const starRes = runStarClauseCheck(bidDoc, tenderDoc);
  const simRes = runSimilarityCheck(bidDoc, referenceDoc);
  const dateFindings = runDateAndExpiryCheck(bidDoc, config);

  const allFindings: AuditFinding[] = [
    ...metaRes.findings,
    ...amountFindings,
    ...leakageFindings,
    ...starRes.findings,
    ...simRes.findings,
    ...dateFindings,
  ].sort((a, b) => {
    const diff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (diff !== 0) return diff;
    // 优先把可直接一键清理的高震撼雷区排在前面（既帮用户最快见效，也提升付费解锁意愿）
    return Number(Boolean(b.autoCleanable)) - Number(Boolean(a.autoCleanable));
  });

  const fatal = allFindings.filter((f) => f.severity === "fatal").length;
  const warning = allFindings.filter((f) => f.severity === "warning").length;
  const info = allFindings.filter((f) => f.severity === "info").length;
  const autoCleanable = allFindings.filter((f) => f.autoCleanable).length;

  // 计算 0-100 综合封标安全评分
  let score = 100 - fatal * 18 - warning * 6 - info * 2;
  if (fatal > 0 && score > 68) score = 68;
  score = Math.max(8, Math.min(100, score));

  const riskLevel: AuditReport["riskLevel"] =
    fatal > 0 ? "high" : warning > 0 ? "medium" : "safe";

  const categories: FindingCategory[] = [
    "metadata",
    "amount",
    "leakage",
    "starClause",
    "similarity",
    "date",
  ];

  const categoryStats: CategoryStat[] = categories.map((cat) => {
    const sub = allFindings.filter((f) => f.category === cat);
    const checked =
      cat === "starClause"
        ? Boolean(tenderDoc)
        : cat === "similarity"
          ? Boolean(referenceDoc)
          : true;
    return {
      category: cat,
      label: CATEGORY_LABELS[cat],
      fatal: sub.filter((f) => f.severity === "fatal").length,
      warning: sub.filter((f) => f.severity === "warning").length,
      info: sub.filter((f) => f.severity === "info").length,
      checked,
    };
  });

  return {
    id: `AUD-${Date.now().toString(36).toUpperCase()}`,
    generatedAt: new Date().toISOString(),
    fileName: bidDoc.fileName,
    fileType: bidDoc.fileType,
    fileSize: bidDoc.fileSize,
    pageCount: bidDoc.pageCount,
    charCount: bidDoc.charCount,
    score,
    riskLevel,
    counts: {
      fatal,
      warning,
      info,
      total: allFindings.length,
      autoCleanable,
    },
    categoryStats,
    findings: allFindings,
    starClauses: starRes.matches,
    similaritySummary: simRes.summary,
    cleanSummary: metaRes.cleanSummary,
  };
}
