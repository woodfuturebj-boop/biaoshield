import { describe, expect, it } from "vitest";
import { POST as demoUnlock } from "@/app/api/payment/demo-unlock/route";
import { POST as verifyRoute } from "@/app/api/payment/verify/route";
import { GET as statusRoute } from "@/app/api/payment/status/route";
import { POST as afdianWebhook } from "@/app/api/payment/afdian/webhook/route";

describe("支付解锁 API 全链路验证", () => {
  it("演示模式生成真实防伪解锁码并可通过 verify 接口和 status 轮询接口", async () => {
    const orderId = `TEST-${Date.now()}`;
    const res1 = await demoUnlock(
      new Request("http://localhost:3000/api/payment/demo-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, plan: "single" }),
      })
    );
    expect(res1.status).toBe(200);
    const data1 = (await res1.json()) as { ok: boolean; unlockCode: string };
    expect(data1.ok).toBe(true);
    expect(data1.unlockCode).toMatch(/^BS1-S-[0-9A-F]{8}-[0-9A-F]{10}$/);

    // 校验解锁码核销接口
    const res2 = await verifyRoute(
      new Request("http://localhost:3000/api/payment/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: data1.unlockCode }),
      })
    );
    expect(res2.status).toBe(200);
    const data2 = (await res2.json()) as { ok: boolean; plan: string };
    expect(data2.ok).toBe(true);
    expect(data2.plan).toBe("single");

    // 校验订单状态轮询接口
    const res3 = await statusRoute(
      new Request(`http://localhost:3000/api/payment/status?orderId=${orderId}`)
    );
    const data3 = (await res3.json()) as { paid: boolean; unlockCode: string };
    expect(data3.paid).toBe(true);
    expect(data3.unlockCode).toBe(data1.unlockCode);
  });

  it("爱发电 Webhook 回调正确返回 ec=200 且拦截 1 分钱恶意绕过", async () => {
    const validOrderId = `AFD-OK-${Date.now()}`;
    const resOk = await afdianWebhook(
      new Request("http://localhost:3000/api/payment/afdian/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ec: 200,
          data: {
            type: "order",
            order: {
              out_trade_no: "202612010001",
              custom_order_id: validOrderId,
              total_amount: "19.90",
              status: 2,
            },
          },
        }),
      })
    );
    expect(resOk.status).toBe(200);
    const jsonOk = (await resOk.json()) as { ec: number; em: string };
    expect(jsonOk).toEqual({ ec: 200, em: "" });

    const stOk = await statusRoute(
      new Request(
        `http://localhost:3000/api/payment/status?orderId=${validOrderId}`
      )
    );
    const stOkJson = (await stOk.json()) as { paid: boolean; plan: string };
    expect(stOkJson.paid).toBe(true);
    expect(stOkJson.plan).toBe("single");

    // 测试低价 0.01 元绕过必须被拦截（不标记 paid）
    const cheatOrderId = `AFD-CHEAT-${Date.now()}`;
    await afdianWebhook(
      new Request("http://localhost:3000/api/payment/afdian/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ec: 200,
          data: {
            type: "order",
            order: {
              custom_order_id: cheatOrderId,
              total_amount: "0.01",
              status: 2,
            },
          },
        }),
      })
    );
    const stCheat = await statusRoute(
      new Request(
        `http://localhost:3000/api/payment/status?orderId=${cheatOrderId}`
      )
    );
    const stCheatJson = (await stCheat.json()) as { paid: boolean };
    expect(stCheatJson.paid).toBe(false);
  });
});
