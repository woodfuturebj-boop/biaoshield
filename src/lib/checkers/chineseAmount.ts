/**
 * 极严密中文人民币大写金额解析与规范性核验器（纯整数「分」运算，彻底避免浮点精度误差）。
 */

export interface ChineseAmountParseResult {
  raw: string;
  cents: number | null; // 精确到分，1元 = 100
  formattedYuan: string;
  formatIssues: string[];
}

const DIGIT_MAP: Record<string, number> = {
  零: 0,
  〇: 0,
  壹: 1,
  贰: 2,
  貳: 2,
  叁: 3,
  參: 3,
  肆: 4,
  伍: 5,
  陆: 6,
  陸: 6,
  柒: 7,
  捌: 8,
  玖: 9,
  // 兼容误写的小写汉字（解析出来用于算差额，同时记入规范错误！）
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const LOWERCASE_CHINESE_CHARS = /[一二两三四五六七八九十百千]/g;

const SMALL_UNIT_MAP: Record<string, number> = {
  拾: 10,
  十: 10,
  佰: 100,
  百: 100,
  仟: 1000,
  千: 1000,
};

function parseChineseIntegerSection(section: string): number | null {
  if (!section) return 0;
  let total = 0;
  let currentDigit = 0;
  let hasDigit = false;

  for (let i = 0; i < section.length; i++) {
    const ch = section[i];
    if (ch === "零" || ch === "〇") {
      currentDigit = 0;
      hasDigit = false;
      continue;
    }
    if (ch in DIGIT_MAP) {
      currentDigit = DIGIT_MAP[ch];
      hasDigit = true;
      continue;
    }
    if (ch in SMALL_UNIT_MAP) {
      const unit = SMALL_UNIT_MAP[ch];
      // 支持“拾万元”省写“壹”的习惯（虽然也提示规范）
      const factor = hasDigit ? currentDigit : unit === 10 ? 1 : 0;
      if (factor === 0 && unit !== 10) return null;
      total += factor * unit;
      currentDigit = 0;
      hasDigit = false;
      continue;
    }
    return null;
  }

  if (hasDigit) {
    total += currentDigit;
  }
  return total;
}

export function parseChineseRmbAmount(rawInput: string): ChineseAmountParseResult {
  const raw = rawInput.trim().replace(/^人民币[:：\s]*/, "");
  const formatIssues: string[] = [];

  if (!raw || !/[元圆角分]/.test(raw)) {
    return { raw, cents: null, formattedYuan: "", formatIssues };
  }

  // 检查是否混入了非规范简体小写汉字
  const lowercaseHits = raw.match(LOWERCASE_CHINESE_CHARS);
  if (lowercaseHits && lowercaseHits.length > 0) {
    const unique = Array.from(new Set(lowercaseHits)).join("、");
    formatIssues.push(
      `大写金额中混用了非规范小写汉字「${unique}」（财务与投标规范须全用壹贰叁肆伍陆柒捌玖拾佰仟）`
    );
  }

  // 拆分整数元部与角分小数部
  const normalized = raw.replace(/圆/g, "元").replace(/萬/g, "万").replace(/億/g, "亿");
  const hasEndZheng = /[整正]$/.test(normalized);
  const body = normalized.replace(/[整正]$/, "");

  const yuanIdx = body.indexOf("元");
  let intPart = "";
  let fracPart = "";

  if (yuanIdx >= 0) {
    intPart = body.slice(0, yuanIdx);
    fracPart = body.slice(yuanIdx + 1);
  } else {
    // 仅有角分，如 伍角叁分
    fracPart = body;
  }

  // 按「亿」「万」分段解析整数部分
  let totalYuan = 0;
  if (intPart.length > 0) {
    const yiParts = intPart.split("亿");
    if (yiParts.length > 2) {
      return { raw, cents: null, formattedYuan: "", formatIssues };
    }
    let restAfterYi = intPart;
    if (yiParts.length === 2) {
      const yiVal = parseChineseIntegerSection(yiParts[0]);
      if (yiVal === null) {
        return { raw, cents: null, formattedYuan: "", formatIssues };
      }
      totalYuan += yiVal * 100_000_000;
      restAfterYi = yiParts[1];
    }

    const wanParts = restAfterYi.split("万");
    if (wanParts.length > 2) {
      return { raw, cents: null, formattedYuan: "", formatIssues };
    }
    let restAfterWan = restAfterYi;
    if (wanParts.length === 2) {
      const wanVal = parseChineseIntegerSection(wanParts[0]);
      if (wanVal === null) {
        return { raw, cents: null, formattedYuan: "", formatIssues };
      }
      totalYuan += wanVal * 10_000;
      restAfterWan = wanParts[1];
    }

    const unitVal = parseChineseIntegerSection(restAfterWan);
    if (unitVal === null) {
      return { raw, cents: null, formattedYuan: "", formatIssues };
    }
    totalYuan += unitVal;
  }

  // 解析角、分
  let jiao = 0;
  let fen = 0;
  const cleanFrac = fracPart.replace(/[零〇]/g, "");
  if (cleanFrac.length > 0) {
    const jiaoMatch = cleanFrac.match(/([壹贰貳叁參肆伍陆陸柒捌玖一二两三四五六七八九])角/);
    const fenMatch = cleanFrac.match(/([壹贰貳叁參肆伍陆陸柒捌玖一二两三四五六七八九])分/);
    if (jiaoMatch) jiao = DIGIT_MAP[jiaoMatch[1]] ?? 0;
    if (fenMatch) fen = DIGIT_MAP[fenMatch[1]] ?? 0;

    // 校验是否有非法残余字
    const leftover = cleanFrac
      .replace(/[壹贰貳叁參肆伍陆陸柒捌玖一二两三四五六七八九][角分]/g, "");
    if (leftover.length > 0) {
      return { raw, cents: null, formattedYuan: "", formatIssues };
    }
  } else if (yuanIdx >= 0 && !hasEndZheng) {
    formatIssues.push("金额精确到「元」且无角分时，按规范末尾应加写「整」或「正」字");
  }

  if (fen > 0 && hasEndZheng) {
    formatIssues.push("金额精确到「分」时，末尾一般不写「整」字");
  }

  const cents = Math.round(totalYuan * 100 + jiao * 10 + fen);

  return {
    raw,
    cents,
    formattedYuan: formatCentsToYuan(cents),
    formatIssues,
  };
}

export function formatCentsToYuan(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const yuan = Math.floor(abs / 100);
  const rem = abs % 100;
  const yuanStr = yuan.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${yuanStr}.${rem.toString().padStart(2, "0")}`;
}

/**
 * 将阿拉伯小写金额文本解析为整数「分」
 * 支持：1,285,400.00 / ¥1285400 / 128.54万元
 */
export function parseNumericAmountToCents(raw: string): number | null {
  const cleaned = raw
    .replace(/[¥￥RMB\s,，]/gi, "")
    .replace(/元$/g, "")
    .trim();
  if (!cleaned) return null;

  const isWan = /万$/.test(cleaned);
  const numStr = cleaned.replace(/万$/, "");
  if (!/^-?\d+(\.\d+)?$/.test(numStr)) return null;

  const val = Number(numStr);
  if (!Number.isFinite(val)) return null;

  const multiplier = isWan ? 1_000_000 : 100; // 1万元 = 1,000,000分
  return Math.round(val * multiplier);
}

const UPPER_DIGITS = ["零", "壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖"];
const SMALL_UNITS = ["", "拾", "佰", "仟"];
const BIG_UNITS = ["", "万", "亿", "万亿"];

function fourDigitToUpper(num: number): string {
  let str = "";
  let needZero = false;
  for (let i = 3; i >= 0; i--) {
    const div = Math.pow(10, i);
    const d = Math.floor(num / div) % 10;
    if (d === 0) {
      if (str.length > 0) needZero = true;
    } else {
      if (needZero) {
        str += "零";
        needZero = false;
      }
      str += UPPER_DIGITS[d] + SMALL_UNITS[i];
    }
  }
  return str;
}

/**
 * 将精确到「分」的整数金额转换为严格符合《财政部87号令》财务规范的中文大写人民币
 */
export function centsToChineseRmb(centsInput: number): string {
  if (!Number.isFinite(centsInput) || centsInput < 0) return "";
  const totalCents = Math.round(centsInput);
  if (totalCents === 0) return "人民币零元整";

  const yuan = Math.floor(totalCents / 100);
  const jiao = Math.floor((totalCents % 100) / 10);
  const fen = totalCents % 10;

  let intStr = "";
  if (yuan > 0) {
    let rem = yuan;
    let groupIdx = 0;
    let prevSectionWasZero = false;
    while (rem > 0) {
      const section = rem % 10000;
      if (section > 0) {
        let secStr = fourDigitToUpper(section);
        // 若上一低位段存在有效数字且本段千位为0，补零衔接
        if (prevSectionWasZero && intStr.length > 0) {
          secStr += "零";
        }
        intStr = secStr + BIG_UNITS[groupIdx] + intStr;
        prevSectionWasZero = section < 1000;
      } else {
        if (intStr.length > 0) prevSectionWasZero = true;
      }
      rem = Math.floor(rem / 10000);
      groupIdx++;
    }
    intStr = intStr.replace(/零+/g, "零").replace(/零$/, "") + "元";
  }

  let fracStr = "";
  if (jiao === 0 && fen === 0) {
    fracStr = "整";
  } else if (jiao > 0 && fen === 0) {
    const needZeroAfterYuan = yuan > 0 && yuan % 10 === 0;
    fracStr = `${needZeroAfterYuan ? "零" : ""}${UPPER_DIGITS[jiao]}角整`;
  } else if (jiao === 0 && fen > 0) {
    fracStr = yuan > 0 ? `零${UPPER_DIGITS[fen]}分` : `${UPPER_DIGITS[fen]}分`;
  } else {
    const needZeroAfterYuan = yuan > 0 && yuan % 10 === 0;
    fracStr = `${needZeroAfterYuan ? "零" : ""}${UPPER_DIGITS[jiao]}角${UPPER_DIGITS[fen]}分`;
  }

  return `人民币${intStr}${fracStr}`;
}

