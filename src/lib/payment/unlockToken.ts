import crypto from "crypto";

export type UnlockPlan = "single" | "month";

const DEFAULT_DEV_SECRET = "biaoshield-local-dev-secret-change-in-production-2026";

function getSecret(): string {
  return process.env.UNLOCK_SECRET || DEFAULT_DEV_SECRET;
}

function signPayload(payload: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
}

/**
 * 签发零数据库可独立校验的防伪造解锁码：
 * 格式：BS1-<S|M>-<8位随机ID>-<10位HMAC签名>
 * 可直接批量生成导入爱发电商品「自动发货卡密」，零数据库零漏单。
 */
export function generateUnlockCode(plan: UnlockPlan = "single"): string {
  const planFlag = plan === "month" ? "M" : "S";
  const randId = crypto.randomBytes(4).toString("hex").toUpperCase();
  const body = `BS1-${planFlag}-${randId}`;
  const sig = signPayload(body);
  return `${body}-${sig}`;
}

export interface VerifyUnlockResult {
  valid: boolean;
  plan?: UnlockPlan;
  codeId?: string;
  reason?: string;
}

export function verifyUnlockCode(input: string): VerifyUnlockResult {
  const normalized = input.trim().toUpperCase();
  const parts = normalized.split("-");
  if (parts.length !== 4 || parts[0] !== "BS1") {
    return {
      valid: false,
      reason: "解锁码格式不对（标准格式形如 BS1-S-XXXXXXXX-XXXXXXXXXX）",
    };
  }

  const [prefix, planFlag, randId, sig] = parts;
  if ((planFlag !== "S" && planFlag !== "M") || !/^[0-9A-F]{8}$/.test(randId)) {
    return { valid: false, reason: "解锁码无效，请检查是否复制完整" };
  }

  const expectedSig = signPayload(`${prefix}-${planFlag}-${randId}`);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);

  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return { valid: false, reason: "解锁码核验未通过，请确认来源于官方订单" };
  }

  return {
    valid: true,
    plan: planFlag === "M" ? "month" : "single",
    codeId: randId,
  };
}
