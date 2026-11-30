/**
 * 基于 ECDSA P-256 (SHA-256) 的纯前端离线防伪解锁码验证器。
 * - 公钥可安全内置于前端网页中；私钥仅离线保存于本机 .secrets/ 用于批量签发爱发电自动发货卡密。
 * - 即使在物理断网或纯静态托管（GitHub Pages / Cloudflare Pages）环境下，依然 100% 不可伪造、毫秒级验真。
 */

export type OfflineUnlockPlan = "single" | "month";

// 本项目专属 ECDSA P-256 SPKI 公钥（Base64）
const PUBLIC_KEY_SPKI_B64 =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEbRg/1V/Nybk6kLXYfBJiY74ML4XdVtbtRc8VcN1eUmNBF3pZjRPQYqoGVjMuzYezZUjTcRvkFWNYkMkAOCQbdQ==";

function base64ToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  if (typeof atob !== "undefined") {
    const bin = atob(full);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(full, "base64"));
}

let cachedCryptoKey: CryptoKey | null = null;

async function getVerifyKey(): Promise<CryptoKey> {
  if (cachedCryptoKey) return cachedCryptoKey;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("当前浏览器环境不支持 WebCrypto 安全验证");
  }
  const spki = base64ToBytes(PUBLIC_KEY_SPKI_B64);
  const keyBuf = new Uint8Array(spki.byteLength);
  keyBuf.set(spki);
  cachedCryptoKey = await subtle.importKey(
    "spki",
    keyBuf,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  );
  return cachedCryptoKey;
}

export interface OfflineVerifyResult {
  valid: boolean;
  plan?: OfflineUnlockPlan;
  codeId?: string;
  batch?: string;
  reason?: string;
}

/**
 * 校验 BS2.<PLAN>-<BATCH>-<ID>.<SIG> 离线防伪解锁码
 */
export async function verifyOfflineUnlockCode(
  input: string
): Promise<OfflineVerifyResult> {
  const trimmed = input.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 3 || parts[0] !== "BS2") {
    return {
      valid: false,
      reason: "解锁码格式不对，请确认完整复制了整段解锁码",
    };
  }

  const [, payload, sigB64Url] = parts;
  const fields = payload.split("-");
  if (fields.length !== 3) {
    return { valid: false, reason: "解锁码结构损坏，请重新复制" };
  }

  const [planFlag, batch, codeId] = fields;
  if (planFlag !== "S" && planFlag !== "M") {
    return { valid: false, reason: "解锁码档位标记无效" };
  }

  try {
    const key = await getVerifyKey();
    const sigBytes = base64ToBytes(sigB64Url);
    if (sigBytes.byteLength !== 64) {
      return { valid: false, reason: "解锁码防伪签名长度异常" };
    }
    const sigCopy = new Uint8Array(sigBytes.byteLength);
    sigCopy.set(sigBytes);

    const dataBytes = new TextEncoder().encode(`BS2.${payload}`);
    const ok = await globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      sigCopy,
      dataBytes
    );

    if (!ok) {
      return {
        valid: false,
        reason: "解锁码防伪签名未通过，请确认来源于官方订单",
      };
    }

    return {
      valid: true,
      plan: planFlag === "M" ? "month" : "single",
      codeId,
      batch,
    };
  } catch {
    return {
      valid: false,
      reason: "解锁码核验异常，请检查是否多复制了空格或漏字",
    };
  }
}
