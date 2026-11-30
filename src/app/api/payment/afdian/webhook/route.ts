import { NextResponse } from "next/server";
import { generateUnlockCode } from "@/lib/payment/unlockToken";
import { recordPaidOrder } from "@/lib/payment/orderStore";

interface AfdianWebhookPayload {
  ec?: number;
  data?: {
    type?: string;
    order?: {
      out_trade_no?: string;
      custom_order_id?: string;
      total_amount?: string;
      status?: number;
      remark?: string;
    };
  };
}

/**
 * 爱发电官方 Webhook 回调接口（免营业执照、免网站备案即可合规接入微信/支付宝自动收款）
 * 文档规范：收到通知处理成功后必须返回 { "ec": 200, "em": "" }
 */
export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as AfdianWebhookPayload;
    const order = payload?.data?.order;

    if (order && order.status === 2) {
      const orderId = (
        order.custom_order_id ||
        order.remark ||
        order.out_trade_no ||
        ""
      ).trim();
      const amountYuan = Number(order.total_amount || "0");
      const amountFen = Math.round(amountYuan * 100);

      // 满 19 元才签发解锁权限（防 1 分钱恶意绕过）
      if (orderId && amountFen >= 1900) {
        const plan = amountFen >= 4900 ? "month" : "single";
        const unlockCode = generateUnlockCode(plan);
        recordPaidOrder({
          orderId,
          provider: "afdian",
          plan,
          amountFen,
          unlockCode,
          paidAt: new Date().toISOString(),
        });
      }
    }

    return NextResponse.json({ ec: 200, em: "" });
  } catch {
    return NextResponse.json({ ec: 200, em: "" });
  }
}
