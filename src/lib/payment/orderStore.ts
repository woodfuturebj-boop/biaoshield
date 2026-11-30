import type { UnlockPlan } from "./unlockToken";

export interface PaidOrderRecord {
  orderId: string;
  provider: "afdian" | "ltzf" | "demo";
  plan: UnlockPlan;
  amountFen: number;
  unlockCode: string;
  paidAt: string;
}

/**
 * 进程级轻量订单状态池（配合无状态 HMAC 解锁码双保险：
 * 即使无服务器容器重启导致内存清空，用户凭爱发电自动发放的解锁码依然 100% 随时可解）。
 */
const paidOrders = new Map<string, PaidOrderRecord>();

export function recordPaidOrder(order: PaidOrderRecord): void {
  paidOrders.set(order.orderId, order);
  // 控制内存上限，保留最近 5000 条已付单号
  if (paidOrders.size > 5000) {
    const firstKey = paidOrders.keys().next().value;
    if (firstKey) paidOrders.delete(firstKey);
  }
}

export function getPaidOrder(orderId: string): PaidOrderRecord | undefined {
  return paidOrders.get(orderId);
}
