"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, KeyRound, X } from "lucide-react";
import { verifyOfflineUnlockCode } from "@/lib/payment/offlineKey";

interface UnlockModalProps {
  open: boolean;
  onClose: () => void;
  onUnlocked: (plan: "single" | "month", code: string) => void;
  fatalCount: number;
  warningCount: number;
  autoCleanableCount: number;
}

export function UnlockModal({
  open,
  onClose,
  onUnlocked,
  fatalCount,
  warningCount,
  autoCleanableCount,
}: UnlockModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<"single" | "month">("single");
  const [codeInput, setCodeInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [polling, setPolling] = useState(false);

  const provider = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER || "demo";
  const afdianSingleUrl =
    process.env.NEXT_PUBLIC_AFDIAN_SINGLE_URL || "https://afdian.com/";
  const afdianMonthUrl =
    process.env.NEXT_PUBLIC_AFDIAN_MONTH_URL || "https://afdian.com/";

  const orderId = useMemo(
    () =>
      `BS${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open]
  );

  useEffect(() => {
    if (!open || !polling) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/payment/status?orderId=${encodeURIComponent(orderId)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          paid?: boolean;
          plan?: "single" | "month";
          unlockCode?: string;
        };
        if (data.paid && data.unlockCode) {
          clearInterval(timer);
          setPolling(false);
          onUnlocked(data.plan || selectedPlan, data.unlockCode);
        }
      } catch {
        // 忽略网络抖动
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [open, polling, orderId, onUnlocked, selectedPlan]);

  if (!open) return null;

  const checkoutUrl = (() => {
    const base = selectedPlan === "month" ? afdianMonthUrl : afdianSingleUrl;
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}custom_order_id=${encodeURIComponent(orderId)}`;
  })();

  async function handleVerifyCode(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setErrorMsg("");
    const code = codeInput.trim();
    if (!code) {
      setErrorMsg("请粘贴您收到的官方解锁码");
      return;
    }

    setVerifying(true);
    try {
      // 1. 优先走浏览器原生 ECDSA P-256 离线公钥验签（BS2. 前缀，断网和纯静态部署均可 100% 防伪验真）
      if (code.startsWith("BS2.")) {
        const offlineRes = await verifyOfflineUnlockCode(code);
        if (offlineRes.valid) {
          onUnlocked(offlineRes.plan || "single", code);
          return;
        }
        setErrorMsg(offlineRes.reason || "解锁码核验未通过，请确认来源于官方订单");
        return;
      }

      // 2. 兼容动态服务端 HMAC 签发码（BS1- 前缀）
      const res = await fetch("/api/payment/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        plan?: "single" | "month";
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.message || "解锁码核验未通过，请确认是否复制完整");
      } else {
        onUnlocked(data.plan || "single", code);
      }
    } catch {
      setErrorMsg("核验遇到网络波动；如使用 BS2. 开头官方卡密，可直接离线秒验解锁");
    } finally {
      setVerifying(false);
    }
  }

  async function handleDemoPay() {
    setErrorMsg("");
    setVerifying(true);
    try {
      const res = await fetch("/api/payment/demo-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, plan: selectedPlan }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        unlockCode?: string;
        plan?: "single" | "month";
        message?: string;
      };
      if (!res.ok || !data.ok || !data.unlockCode) {
        // 纯静态托管预览模式兜底（生产 afdian 模式绝不进入此函数）
        if (provider === "demo" && res.status === 404) {
          onUnlocked(selectedPlan, `DEMO-STATIC-${orderId}`);
          return;
        }
        setErrorMsg(data.message || "模拟收款失败");
        return;
      }
      setCodeInput(data.unlockCode);
      const verifyRes = await fetch("/api/payment/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: data.unlockCode }),
      });
      const verifyData = (await verifyRes.json()) as {
        ok?: boolean;
        plan?: "single" | "month";
      };
      if (verifyRes.ok && verifyData.ok) {
        onUnlocked(verifyData.plan || selectedPlan, data.unlockCode);
      }
    } catch {
      setErrorMsg("请确认本机服务运行正常");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="folio-frame relative w-full max-w-[540px] bg-[var(--sheet)] shadow-[0_24px_60px_rgba(23,22,20,0.3)]">
        {/* 顶部浓墨收银凭单签头 */}
        <div className="flex items-start justify-between border-b border-[var(--rule-strong)] bg-[var(--ink)] px-6 py-5 text-[var(--paper)]">
          <div>
            <h3
              id="unlock-modal-title"
              className="font-display text-[22px] font-medium tracking-[-0.02em]"
            >
              解锁全量鉴证报告与清白版导出
            </h3>
            <p className="mt-1.5 text-[12px] text-[#c8c3b8]">
              本次已检出{" "}
              <span className="font-data font-bold text-[#ff9f96]">
                {fatalCount}
              </span>{" "}
              处致命废标雷、
              <span className="font-data font-bold text-[#f2cf8d]">
                {warningCount}
              </span>{" "}
              项高危提醒
              {autoCleanableCount > 0
                ? `（其中 ${autoCleanableCount} 项底层暗雷可立即一键抹平）`
                : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#b5afa2] transition-colors hover:text-white"
            aria-label="关闭收银台"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* 两档明码标价选择（锐利 1px 账簿分格） */}
          <div className="grid grid-cols-2 border border-[var(--rule-strong)]">
            <button
              type="button"
              onClick={() => setSelectedPlan("single")}
              className={`p-4 text-left transition-colors ${
                selectedPlan === "single"
                  ? "bg-[var(--ink)] text-[var(--paper)]"
                  : "bg-[var(--sheet)] text-[var(--ink)] hover:bg-[var(--paper)]"
              }`}
            >
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium">单次封标全解锁</span>
                <span
                  className={`font-data text-[10px] tracking-[0.06em] ${
                    selectedPlan === "single"
                      ? "text-[#ff9f96]"
                      : "text-[var(--seal)]"
                  }`}
                >
                  应急首选
                </span>
              </div>
              <div className="font-data mt-2 text-[28px] font-bold leading-none">
                ¥19.9
              </div>
              <p
                className={`mt-2 text-[11px] leading-relaxed ${
                  selectedPlan === "single"
                    ? "text-[#cbc6bc]"
                    : "text-[var(--ink-2)]"
                }`}
              >
                展全量定位清单 + 一键洗净导出清白版 + Excel 核对表
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPlan("month")}
              className={`border-l border-[var(--rule-strong)] p-4 text-left transition-colors ${
                selectedPlan === "month"
                  ? "bg-[var(--ink)] text-[var(--paper)]"
                  : "bg-[var(--sheet)] text-[var(--ink)] hover:bg-[var(--paper)]"
              }`}
            >
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium">30 天不限次畅用</span>
                <span
                  className={`font-data text-[10px] tracking-[0.06em] ${
                    selectedPlan === "month"
                      ? "text-[#8dd9bd]"
                      : "text-[var(--jade)]"
                  }`}
                >
                  标书手省钱
                </span>
              </div>
              <div className="font-data mt-2 text-[28px] font-bold leading-none">
                ¥49.0
              </div>
              <p
                className={`mt-2 text-[11px] leading-relaxed ${
                  selectedPlan === "month"
                    ? "text-[#cbc6bc]"
                    : "text-[var(--ink-2)]"
                }`}
              >
                本机浏览器 30 天内不限标书份数，反复修改反复核验
              </p>
            </button>
          </div>

          {/* 交付内容逐条列明 */}
          <div className="grid grid-cols-1 gap-1.5 border-y border-[var(--rule)] py-3.5 text-[12px] text-[var(--ink-2)] sm:grid-cols-2">
            {[
              "全部隐患精确定位与实测原文",
              "一键导出清白脱敏版 Word / PDF",
              "导出《防废标核对勾销表.xlsx》",
              "全程零上传，文件绝不离本机",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--jade)]" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          {/* 支付动作区 */}
          {provider === "demo" ? (
            <div className="space-y-3 border border-[var(--rule)] bg-[var(--paper)] p-4">
              <p className="text-[12px] leading-relaxed text-[var(--ink-2)]">
                <strong className="font-medium text-[var(--ink)]">
                  本机演示验证模式：
                </strong>
                正式上线填入爱发电或蓝兔商户密钥后，此处自动切换为微信/支付宝真实扫码通道。点击下方即可完整验测「签发防伪解锁码 → 核验放行 → 导出清白标书」闭环：
              </p>
              <button
                type="button"
                disabled={verifying}
                onClick={handleDemoPay}
                className="btn-seal flex w-full items-center justify-center gap-2 px-5 py-3 text-[13px] font-medium disabled:opacity-50"
              >
                <span>
                  {verifying
                    ? "正在签发并校验防伪解锁码..."
                    : `一键模拟扫码付 ¥${selectedPlan === "month" ? "49.0" : "19.9"} 并立即解锁`}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <a
                href={checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPolling(true)}
                className="btn-ink flex w-full items-center justify-center gap-2 px-5 py-3.5 text-[14px] font-medium"
              >
                <span>
                  前往微信 / 支付宝扫码支付 ¥
                  {selectedPlan === "month" ? "49.0" : "19.9"}
                </span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
              <p className="font-data text-center text-[11px] text-[var(--ink-3)]">
                {polling
                  ? "正在自动监听到账通知（付款完成自动放行），也可直接粘入收到的解锁码…"
                  : `单号 ${orderId} · 合规资金通道即时自动发货，无需注册账号`}
              </p>
            </div>
          )}

          {/* 双保险防伪解锁码核销框 */}
          <form onSubmit={handleVerifyCode} className="space-y-2 pt-1">
            <label
              htmlFor="unlock-code-input"
              className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-2)]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[var(--ink)]" />
              <span>已有解锁码？粘贴下方直接核验解锁：</span>
            </label>
            <div className="flex gap-2">
              <input
                id="unlock-code-input"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="BS2.S-2612-XXXXXXXX.xxxxxxxx..."
                className="font-data flex-1 border border-[var(--rule-strong)] bg-white px-3 py-2 text-[12px] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:border-[var(--seal)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={verifying}
                className="btn-outline px-4 py-2 text-[12px] font-medium disabled:opacity-50"
              >
                验证放行
              </button>
            </div>
            {errorMsg && (
              <p className="text-[12px] font-medium text-[var(--seal)]">
                {errorMsg}
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
