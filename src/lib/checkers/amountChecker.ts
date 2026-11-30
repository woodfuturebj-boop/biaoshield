import type { AuditFinding, ParsedDocument } from "@/types/audit";
import {
  formatCentsToYuan,
  parseChineseRmbAmount,
  parseNumericAmountToCents,
} from "./chineseAmount";

const UPPERCASE_RMB_REGEX =
  /(?:人民币\s*[:：]?\s*)?([零〇壹贰貳叁參肆伍陆陸柒捌玖拾佰仟万萬亿億一二两三四五六七八九十百千]{2,}[元圆](?:[零〇壹贰貳叁參肆伍陆陸柒捌玖一二两三四五六七八九角分]{0,6})?[整正]?)/g;

const NUMERIC_AMOUNT_REGEX =
  /(?:¥|￥|RMB\s*|人民币\s*[:：]?\s*|小写\s*[:：]?\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?|\d{4,}(?:\.\d{1,4})?|\d+(?:\.\d{1,4})?)\s*(万元|元)?/g;

interface ExtractedNumeric {
  raw: string;
  cents: number;
  index: number;
  hasExplicitMarker: boolean;
}

function extractNumericAmounts(text: string): ExtractedNumeric[] {
  const results: ExtractedNumeric[] = [];
  let match: RegExpExecArray | null;
  NUMERIC_AMOUNT_REGEX.lastIndex = 0;

  while ((match = NUMERIC_AMOUNT_REGEX.exec(text)) !== null) {
    const full = match[0];
    const numCore = match[1];
    const unit = match[2] || "";

    // 过滤明显不是金额的纯数字（年份、招标编号、电话、比例）
    const before = text.slice(Math.max(0, match.index - 8), match.index);
    const after = text.slice(
      match.index + full.length,
      match.index + full.length + 6
    );
    if (/^(年|月|日|%|℃|mm|cm|m|kg|项|台|套|个|人|天|小时|页|号|条)/.test(after.trim())) {
      continue;
    }
    if (/(编号|电话|手机|传真|邮编|账号|税号|代码)[:：\s-]*$/i.test(before)) {
      continue;
    }
    // 排除纯4位年份如 2025/2026（除非有货币符号或元/万元后缀）
    const hasExplicitMarker =
      /[¥￥]|RMB|小写|人民币|万元|元/.test(full) ||
      numCore.includes(",") ||
      /\.\d{2}$/.test(numCore);
    if (!hasExplicitMarker) continue;
    if (/^20[12]\d$/.test(numCore) && !unit && !/[¥￥]/.test(full)) continue;

    const cents = parseNumericAmountToCents(numCore + unit);
    if (cents !== null && cents > 0) {
      results.push({
        raw: full.trim(),
        cents,
        index: match.index,
        hasExplicitMarker,
      });
    }
  }

  return results;
}

function parsePlainCellNumber(cell: string): number | null {
  const s = cell
    .replace(/[¥￥,，\s元]/g, "")
    .trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function runAmountAndArithmeticCheck(
  doc: ParsedDocument
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  let fid = 0;

  // 收集标书内关键“总报价”出现记录，用于跨位置（投标函 vs 开标一览表 vs 汇总表）核对
  const totalBidQuotes: Array<{
    location: string;
    cents: number;
    label: string;
    excerpt: string;
  }> = [];

  // 1. 逐段扫描：大写金额规范性 + 大小写金额同段/邻段核对
  for (let i = 0; i < doc.paragraphs.length; i++) {
    const para = doc.paragraphs[i];
    const text = para.text;
    UPPERCASE_RMB_REGEX.lastIndex = 0;
    const upperMatches: Array<{ raw: string; index: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = UPPERCASE_RMB_REGEX.exec(text)) !== null) {
      // 过滤掉诸如“美元”“欧元”或过短误匹配
      const candidate = m[1];
      if (candidate.length >= 3) {
        upperMatches.push({ raw: candidate, index: m.index });
      }
    }

    // 同一段或紧邻上下段（支持开标一览表「上一行小写、下一行大写」以及「上一行大写、下一行小写」双向配对！）
    const sameParaNums = extractNumericAmounts(text);
    const prevPara = doc.paragraphs[i - 1];
    const nextPara = doc.paragraphs[i + 1];
    const prevParaNums =
      prevPara &&
      (/小写|¥|￥|总价|总报价|金额|元/.test(prevPara.text) ||
        prevPara.source === para.source)
        ? extractNumericAmounts(prevPara.text)
        : [];
    const nextParaNums =
      nextPara &&
      (/小写|¥|￥|总价|总报价|金额|元/.test(nextPara.text) ||
        nextPara.source === para.source)
        ? extractNumericAmounts(nextPara.text)
        : [];

    for (const um of upperMatches) {
      const parsed = parseChineseRmbAmount(um.raw);
      if (parsed.cents === null) continue;

      // 1A. 检查大写本身书写规范问题
      if (parsed.formatIssues.length > 0) {
        fid++;
        findings.push({
          id: `amt-format-${fid}`,
          category: "amount",
          severity: parsed.formatIssues.some((s) => s.includes("小写汉字"))
            ? "fatal"
            : "warning",
          title: "人民币大写金额书写不规范",
          location: para.locationLabel,
          evidence: `原文：「${um.raw}」（折算金额：¥${parsed.formattedYuan}）`,
          detail: parsed.formatIssues.join("；") + "。政府采购开标唱标与审查对大写书写要求极其严格，不规范大写易引发评委质疑或算术澄清风险。",
          suggestion: "请严格核对并改为标准财务大写汉字（零壹贰叁肆伍陆柒捌玖拾佰仟万亿），无角分须以「元整」收尾。",
        });
      }

      // 1B. 配对相邻阿拉伯小写金额校验（同段优先，其次上一行小写，再其次下一行小写）
      let matchedNum: ExtractedNumeric | undefined;
      if (sameParaNums.length > 0) {
        matchedNum = sameParaNums.reduce((best, cur) =>
          Math.abs(cur.index - um.index) < Math.abs(best.index - um.index)
            ? cur
            : best
        );
      } else if (
        prevParaNums.length > 0 &&
        /大写|总报价|投标总价|合计/.test(text) &&
        prevPara &&
        !/大写/.test(prevPara.text)
      ) {
        matchedNum = prevParaNums[prevParaNums.length - 1];
      } else if (nextParaNums.length > 0 && /大写|总报价|投标总价|合计/.test(text)) {
        matchedNum = nextParaNums[0];
      }

      if (matchedNum) {
        const diffCents = Math.abs(parsed.cents - matchedNum.cents);
        if (diffCents > 0) {
          fid++;
          findings.push({
            id: `amt-mismatch-${fid}`,
            category: "amount",
            severity: "fatal",
            title: `致命废标雷：大小写金额不一致（相差 ¥${formatCentsToYuan(diffCents)}）`,
            location: para.locationLabel,
            evidence: `大写「${um.raw}」= ¥${parsed.formattedYuan}  ≠  小写「${matchedNum.raw}」= ¥${formatCentsToYuan(matchedNum.cents)}`,
            detail:
              "根据《财政部87号令》与招投标通用条款，大小写金额不一致会强制以大写为准修正，若超出最高限价或与分项报价脱节将直接导致废标/投标无效！",
            suggestion: `请立即核实真实报价，将此处大写与小写金额统一校准（当前差额 ¥${formatCentsToYuan(diffCents)}）。`,
          });
        }
      }

      // 收集总报价上下文
      if (/(投标总价|投标总报价|总报价|报价合计|合同总价)/.test(text)) {
        totalBidQuotes.push({
          location: para.locationLabel,
          cents: parsed.cents,
          label: `大写「${um.raw}」`,
          excerpt: text.slice(0, 90),
        });
      }
    }

    // 也收集仅含小写总报价的段落
    if (
      upperMatches.length === 0 &&
      /(投标总价|投标总报价|开标一览表.*总价|合计金额|总计)/.test(text) &&
      sameParaNums.length > 0
    ) {
      const largest = sameParaNums.reduce((a, b) => (b.cents > a.cents ? b : a));
      totalBidQuotes.push({
        location: para.locationLabel,
        cents: largest.cents,
        label: `小写「${largest.raw}」`,
        excerpt: text.slice(0, 90),
      });
    }
  }

  // 2. 全本不同位置「投标总报价」一致性交叉校验
  if (totalBidQuotes.length >= 2) {
    const distinctMap = new Map<number, typeof totalBidQuotes[0]>();
    for (const q of totalBidQuotes) {
      if (!distinctMap.has(q.cents)) {
        distinctMap.set(q.cents, q);
      }
    }
    if (distinctMap.size >= 2) {
      const list = Array.from(distinctMap.values());
      const first = list[0];
      const second = list[1];
      const diff = Math.abs(first.cents - second.cents);
      fid++;
      findings.push({
        id: `amt-cross-total-${fid}`,
        category: "amount",
        severity: "fatal",
        title: `致命废标雷：标书前后多处「投标总报价」金额自相矛盾`,
        location: `${first.location} vs ${second.location}`,
        evidence: `${first.location} 写为 ¥${formatCentsToYuan(first.cents)}（${first.label}）；但 ${second.location} 写为 ¥${formatCentsToYuan(second.cents)}（${second.label}），相差 ¥${formatCentsToYuan(diff)}`,
        detail:
          "投标函、开标一览表与分项报价汇总表的总报价必须分毫不差！常见原因是最后临开标调价时，只改了一张表忘了改另一处，评委一旦发现将直接作无效投标处理。",
        suggestion: "请把全本标书中所有出现总报价的地方全部校对为同一个最终价格。",
      });
    }
  }

  // 3. 表格逐行算术复核（单价 × 数量 = 合价 & 纵向累加 = 合计/总计）
  for (const table of doc.tables) {
    if (table.rows.length < 2) continue;

    // 定位表头行与关键列索引
    let headerRowIdx = -1;
    let qtyCol = -1;
    let unitPriceCol = -1;
    let totalCol = -1;

    for (let r = 0; r < Math.min(3, table.rows.length); r++) {
      const row = table.rows[r];
      let q = -1;
      let u = -1;
      let t = -1;
      row.forEach((cell, cIdx) => {
        const clean = cell.replace(/\s+/g, "");
        if (/^(数量|工程量|采购数量|需求数量)/.test(clean)) q = cIdx;
        if (/(单价|含税单价|综合单价|投标单价)/.test(clean) && !/总价|合价/.test(clean)) {
          u = cIdx;
        }
        if (/(合价|小计|总价|分项合计|金额)/.test(clean) && !/单价/.test(clean)) {
          t = cIdx;
        }
      });
      if (t >= 0 && (q >= 0 || u >= 0)) {
        headerRowIdx = r;
        qtyCol = q;
        unitPriceCol = u;
        totalCol = t;
        break;
      }
    }

    if (headerRowIdx < 0 || totalCol < 0) continue;

    let sumItemCents = 0;
    let validItemCount = 0;

    for (let r = headerRowIdx + 1; r < table.rows.length; r++) {
      const row = table.rows[r];
      const rowJoined = row.join(" ");
      const isSummaryRow = /(合计|总计|投标总价|总报价|分项总计|小计)/.test(
        row[0] || row[1] || rowJoined
      );

      if (isSummaryRow) {
        // 找到该汇总行中的合计金额（优先 totalCol，其次该行内最大的明确数字）
        let declaredTotalCents: number | null = null;
        if (row[totalCol]) {
          const n = parsePlainCellNumber(row[totalCol]);
          if (n !== null) declaredTotalCents = Math.round(n * 100);
        }
        if (declaredTotalCents === null) {
          const nums = extractNumericAmounts(rowJoined);
          if (nums.length > 0) {
            declaredTotalCents = nums[nums.length - 1].cents;
          }
        }

        if (
          declaredTotalCents !== null &&
          validItemCount >= 2 &&
          Math.abs(sumItemCents - declaredTotalCents) >= 2
        ) {
          const diff = Math.abs(sumItemCents - declaredTotalCents);
          fid++;
          findings.push({
            id: `amt-table-sum-${fid}`,
            category: "amount",
            severity: "fatal",
            title: `报价表纵向加总算错：各项分项相加与总计差 ¥${formatCentsToYuan(diff)}`,
            location: `${table.locationLabel} · 第 ${r + 1} 行`,
            evidence: `前 ${validItemCount} 项合价逐行累加 = ¥${formatCentsToYuan(sumItemCents)}，但表中「合计/总计」填为 ¥${formatCentsToYuan(declaredTotalCents)}`,
            detail:
              "人工修改某一行分项报价后未同步刷新合计行，是商务标算术复核翻车的头号高发区，极易在清标阶段被系统直接标红或否决！",
            suggestion: `请逐行核对 ${table.locationLabel} 各分项金额，将合计行更正为 ¥${formatCentsToYuan(sumItemCents)} 并同步核对大写总价。`,
          });
        }
        // 如果是总计行则停止本段累加
        if (/(总计|总价|总报价|合计)/.test(row[0] || row[1] || "")) {
          sumItemCents = 0;
          validItemCount = 0;
        }
        continue;
      }

      const declaredSub = row[totalCol] ? parsePlainCellNumber(row[totalCol]) : null;
      if (declaredSub !== null) {
        sumItemCents += Math.round(declaredSub * 100);
        validItemCount++;
      }

      // 横向核对：单价 × 数量 = 合价
      if (qtyCol >= 0 && unitPriceCol >= 0 && declaredSub !== null) {
        const qty = row[qtyCol] ? parsePlainCellNumber(row[qtyCol]) : null;
        const unitPrice = row[unitPriceCol]
          ? parsePlainCellNumber(row[unitPriceCol])
          : null;

        if (qty !== null && unitPrice !== null && qty > 0 && unitPrice > 0) {
          const expectedCents = Math.round(qty * unitPrice * 100);
          const actualCents = Math.round(declaredSub * 100);
          const diff = Math.abs(expectedCents - actualCents);

          if (diff >= 2) {
            const itemName = (row[1] || row[0] || `第 ${r + 1} 行`).slice(0, 28);
            fid++;
            findings.push({
              id: `amt-table-row-${fid}`,
              category: "amount",
              severity: "fatal",
              title: `报价表横向乘法算错：「${itemName}」单价×数量≠合价`,
              location: `${table.locationLabel} · 第 ${r + 1} 行`,
              evidence: `单价 ${unitPrice} × 数量 ${qty} = ¥${formatCentsToYuan(expectedCents)}，但表内合价错填为 ¥${formatCentsToYuan(actualCents)}（差额 ¥${formatCentsToYuan(diff)}）`,
              detail:
                "根据招标文件常规算术修正规则，单价与数量乘积不等于合价时，评委将以单价为准强行修正合价和总价，可能导致总报价突变甚至超预算废标！",
              suggestion: `请立即修正该行合价为 ¥${formatCentsToYuan(expectedCents)}，并重新核算本表合计与投标总价。`,
            });
          }
        }
      }
    }
  }

  return findings;
}
