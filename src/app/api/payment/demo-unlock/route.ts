import { NextResponse } from "next/server";
import { generateUnlockCode, type UnlockPlan } from "@/lib/payment/unlockToken";
import { recordPaidOrder } from "@/lib/payment/orderStore";

/**
 * 本机/演示模式模拟收款成功（生产环境把 PAYMENT_PROVIDER 改为 afdian 或 ltzf 后此接口自动关闭，防止白嫖）
 */
export async function POST(request: Request) {
  const provider = process.env.PAYMENT_PROVIDER || "demo";
  if (provider !== "demo") {
    return NextResponse.json(
      { ok: false, message: "生产模式已关闭模拟支付，请通过页面扫码付款" },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      orderId?: string;
      plan?: UnlockPlan;
    };
    const plan: UnlockPlan = body.plan === "month" ? "month" : "single";
    const orderId = (body.orderId || `DEMO-${Date.now()}`).trim();
    const unlockCode = generateUnlockCode(plan);

    recordPaidOrder({
      orderId,
      provider: "demo",
      plan,
      amountFen: plan === "month" ? 4900 : 1990,
      unlockCode,
      paidAt: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      orderId,
      plan,
      unlockCode,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "模拟支付请求异常" },
      { status: 400 }
    );
  }
}
