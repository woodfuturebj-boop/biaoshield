import { NextResponse } from "next/server";
import { getPaidOrder } from "@/lib/payment/orderStore";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const orderId = (searchParams.get("orderId") || "").trim();

  if (!orderId) {
    return NextResponse.json({ paid: false }, { status: 400 });
  }

  const record = getPaidOrder(orderId);
  if (!record) {
    return NextResponse.json({ paid: false });
  }

  return NextResponse.json({
    paid: true,
    plan: record.plan,
    unlockCode: record.unlockCode,
    paidAt: record.paidAt,
  });
}
