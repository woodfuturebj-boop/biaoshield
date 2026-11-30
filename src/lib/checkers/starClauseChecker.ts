import type { AuditFinding, ParsedDocument, StarClauseMatch } from "@/types/audit";

const STOP_WORDS = new Set([
  "招标文件",
  "投标文件",
  "投标人",
  "采购人",
  "招标人",
  "供应商",
  "必须",
  "应当",
  "提供",
  "要求",
  "满足",
  "响应",
  "条款",
  "内容",
  "项目",
  "以上",
  "以下",
  "不得",
  "废标",
  "无效投标",
  "否决投标",
  "实质性",
  "承诺",
  "说明",
  "相关",
  "具有",
  "符合",
  "国家",
  "规定",
  "证明",
  "材料",
  "复印件",
  "加盖公章",
]);

function extractClauseKeywords(text: string): string[] {
  const keywords: string[] = [];

  // 1. 提取带数字与单位的硬指标（如 3年、30日、≥99%、ISO9001、3C、500万）
  const metricMatches =
    text.match(
      /(?:ISO\s*\d+|CMMI\s*\d|3C|CCC|GB\/T\s*[\d.-]+|[≥≤><]\s*\d+(?:\.\d+)?[%a-zA-Z\u4e00-\u9fa5]{0,4}|\d+(?:\.\d+)?(?:年|个月|天|日|小时|%|万元|元|MW|KW|mm|cm|kg|GB|TB|Mbps))/gi
    ) || [];
  for (const m of metricMatches) {
    const clean = m.trim();
    if (clean.length >= 2 && !keywords.includes(clean)) {
      keywords.push(clean);
    }
  }

  // 2. 提取核心中文词组（去标点切分）
  const chunks = text
    .replace(/[★▲*•·：:；;，,。。（()）【\[\]】“”"'\s]+/g, "|")
    .split("|")
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  for (const chunk of chunks) {
    // 抓取关键名词后缀（证书、资质、报告、期限、方式、标准、软件、系统、协议等）
    const domainTerms =
      chunk.match(
        /[\u4e00-\u9fa5A-Za-z0-9]{2,10}(?:证书|资质|报告|许可|认证|质保|保修|交货|交付|工期|付款|发票|社保|纳税|营业执照|授权|承诺书|检测|验收|备案|标准|参数)/g
      ) || [];
    for (const term of domainTerms) {
      if (!STOP_WORDS.has(term) && !keywords.includes(term)) {
        keywords.push(term);
      }
    }
  }

  // 兜底：若仍不够，提取 3-6 字实义片段
  if (keywords.length < 2) {
    for (const chunk of chunks) {
      const candidate = chunk.slice(0, 6);
      if (
        candidate.length >= 3 &&
        !STOP_WORDS.has(candidate) &&
        !keywords.includes(candidate)
      ) {
        keywords.push(candidate);
      }
      if (keywords.length >= 4) break;
    }
  }

  return keywords.slice(0, 5);
}

export function runStarClauseCheck(
  bidDoc: ParsedDocument,
  tenderDoc?: ParsedDocument
): { matches: StarClauseMatch[]; findings: AuditFinding[] } {
  if (!tenderDoc) {
    return { matches: [], findings: [] };
  }

  const matches: StarClauseMatch[] = [];
  const findings: AuditFinding[] = [];
  const seenText = new Set<string>();

  // 从招标文件中抽取所有星号 / 实质性废标红线条款
  for (const para of tenderDoc.paragraphs) {
    const text = para.text.trim();
    if (text.length < 8) continue;

    let tag = "";
    if (/★/.test(text)) {
      tag = "★ 星号废标条款";
    } else if (/▲/.test(text)) {
      tag = "▲ 核心参数条款";
    } else if (/^\s*\*\s*\S/.test(text) || /带\s*[*★]\s*号/.test(text)) {
      tag = "* 实质性条款";
    } else if (/(否决投标|无效投标|作废标处理|实质性要求|不得负偏离)/.test(text)) {
      tag = "否决红线条款";
    }

    if (!tag) continue;
    const normKey = text.replace(/\s+/g, "").slice(0, 60);
    if (seenText.has(normKey)) continue;
    seenText.add(normKey);

    const keywords = extractClauseKeywords(text);
    let bestPara: { locationLabel: string; text: string; score: number } | null =
      null;

    for (const bPara of bidDoc.paragraphs) {
      let hitCount = 0;
      for (const kw of keywords) {
        if (bPara.text.toLowerCase().includes(kw.toLowerCase())) {
          hitCount++;
        }
      }
      if (hitCount > 0) {
        const score = keywords.length > 0 ? hitCount / keywords.length : 0;
        if (!bestPara || score > bestPara.score) {
          bestPara = {
            locationLabel: bPara.locationLabel,
            text: bPara.text,
            score,
          };
        }
      }
    }

    let status: StarClauseMatch["status"] = "missing";
    let note = "投标文件中未检索到该条款的核心响应词，极高风险漏响应废标！";

    if (bestPara) {
      const hasNegative =
        /(负偏离|不满足|无法提供|暂缺|不响应|未取得|暂未办理)/.test(bestPara.text);
      if (hasNegative) {
        status = "negative_deviation";
        note = "匹配段落附近检出「负偏离 / 不满足 / 暂缺」高危字样，星号条款负偏离将一票否决！";
      } else if (bestPara.score >= 0.5) {
        status = "matched";
        note = "已在投标文件中找到对应响应内容，请封标前复核佐证附件与公章。";
      } else {
        status = "partial";
        note = "仅部分关键词命中，请人工核对具体数值指标和证明文件是否完全覆盖。";
      }
    }

    const idx = matches.length + 1;
    matches.push({
      index: idx,
      clauseTag: tag,
      sourceLocation: para.locationLabel,
      clauseText: text.slice(0, 180),
      keywords,
      status,
      matchedLocation: bestPara?.locationLabel,
      matchedExcerpt: bestPara?.text.slice(0, 120),
      note,
    });

    if (status === "missing" || status === "negative_deviation") {
      findings.push({
        id: `star-clause-${idx}`,
        category: "starClause",
        severity: "fatal",
        title:
          status === "negative_deviation"
            ? `一票否决雷：${tag} #${idx} 疑似出现「负偏离」`
            : `一票否决雷：${tag} #${idx} 在投标文件中未检出响应`,
        location: `招标文件 ${para.locationLabel}`,
        evidence: `招标红线：「${text.slice(0, 110)}」${bestPara ? ` | 投标对应处：${bestPara.locationLabel}「${bestPara.text.slice(0, 60)}」` : ""}`,
        detail:
          "招标文件中带★号及标注无效投标的实质性条款具有「一票否决」效力，评标委员会无权宽容，漏响应或负偏离将直接导致投标无效！",
        suggestion:
          "请立即在投标文件偏离表与技术响应章节中逐字正面响应，并附上对应证明材料页码索引。",
      });
    } else if (status === "partial") {
      findings.push({
        id: `star-clause-partial-${idx}`,
        category: "starClause",
        severity: "warning",
        title: `${tag} #${idx} 仅部分关键词命中，需复核响应完整性`,
        location: `招标文件 ${para.locationLabel}`,
        evidence: `招标要求：「${text.slice(0, 95)}」`,
        detail: "该实质性条款有多项硬指标，目前投标文件只命中部分关键词，建议人工核对是否有漏项。",
        suggestion: "打开对应偏离表逐项核对数值和证书复印件是否齐全。",
      });
    }
  }

  return { matches, findings };
}
