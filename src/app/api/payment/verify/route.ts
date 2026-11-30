import { NextResponse } from "next/server";
import { verifyUnlockCode } from "@/lib/payment/unlockToken";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: string };
    const code = (body.code || "").trim();
    if (!code) {
      return NextResponse.json(
        { ok: false, message: "请输入解锁码" },
        { status: 400 }
      );
    }

    const result = verifyUnlockCode(code);
    if (!result.valid) {
      return NextResponse.json(
        { ok: false, message: result.reason || "解锁码无效" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      plan: result.plan,
      codeId: result.codeId,
      message:
        result.plan === "month"
          ? "30天畅用权限已激活，全量定位清单与一键脱敏导出已开启"
          : "本次全量报告与一键清白脱敏导出已解锁",
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "请求格式错误，请重试" },
      { status: 400 }
    );
  }
}
