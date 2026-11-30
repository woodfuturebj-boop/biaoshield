import crypto from "crypto";
import { NextResponse } from "next/server";
import { generateUnlockCode } from "@/lib/payment/unlockToken";
import { recordPaidOrder } from "@/lib/payment/orderStore";

/**
 * 蓝兔支付（LTZF）微信/支付宝原生扫码异步回调预留通道。
 * 后续完成域名备案或办理个体工商户后，将 PAYMENT_PROVIDER=ltzf 并填入 LTZF_MCH_ID 与 LTZF_API_KEY 即可无缝切换。
 */
function verifyLtzfSign(params: Record<string, string>, apiKey: string): boolean {
  const keys = Object.keys(params)
    .filter((k) => k !== "sign" && params[k] !== "" && params[k] !== undefined)
    .sort();
  const str = keys.map((k) => `${k}=${params[k]}`).join("&") + `&key=${apiKey}`;
  const expected = crypto.createHash("md5").update(str).digest("hex").toUpperCase();
  return expected === (params.sign || "").toUpperCase();
}

export async function POST(request: Request) {
  const apiKey = process.env.LTZF_API_KEY || "";
  if (!apiKey) {
    return new NextResponse("FAIL", { status: 400 });
  }

  try {
    const formData = await request.formData();
    const params: Record<string, string> = {};
    formData.forEach((v, k) => {
      params[k] = String(v);
    });

    if (!verifyLtzfSign(params, apiKey)) {
      return new NextResponse("FAIL", { status: 400 });
    }

    if (params.code === "0" && params.out_trade_no) {
      const amountFen = Math.round(Number(params.total_fee || "0") * 100);
      if (amountFen >= 1900) {
        const plan = amountFen >= 4900 ? "month" : "single";
        recordPaidOrder({
          orderId: params.out_trade_no,
          provider: "ltzf",
          plan,
          amountFen,
          unlockCode: generateUnlockCode(plan),
          paidAt: new Date().toISOString(),
        });
      }
    }

    return new NextResponse("SUCCESS", { status: 200 });
  } catch {
    return new NextResponse("FAIL", { status: 400 });
  }
}
