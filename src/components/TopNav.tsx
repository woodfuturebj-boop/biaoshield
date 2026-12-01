"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

export function TopNav() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const sync = () => setIsOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--rule)] bg-[var(--paper)]/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        {/* 左侧：朱砂方印 + 典籍宋体名号（无廉价圆角胶囊） */}
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-offset-4 sm:gap-3"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center border border-[var(--seal)] bg-[var(--seal)] text-[13px] font-medium text-[#fdfcf9] transition-colors group-hover:bg-[#961c13]"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            盾
          </span>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-[18px] font-medium tracking-[-0.02em] text-[var(--ink)] sm:text-[19px]">
              标盾安检台
            </span>
            <span className="font-data hidden text-[11px] tracking-[0.06em] text-[var(--ink-3)] uppercase sm:inline">
              BIAOSHIELD
            </span>
          </div>
        </Link>

        {/* 中间：单线精密离线状态指示（实时感知物理断网，非塑料药丸） */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <span
            className={`h-2 w-2 shrink-0 ${
              isOffline ? "bg-[var(--jade)]" : "bg-[var(--jade)]/80"
            }`}
            aria-hidden="true"
          />
          <span className="text-[12px] tracking-[0.01em] whitespace-nowrap text-[var(--ink-2)]">
            {isOffline ? (
              <strong className="font-medium text-[var(--jade)]">
                已检测到物理断网 · 纯本地离线安检引擎正常运行中
              </strong>
            ) : (
              <>
                文件 100% 本机浏览器运算 ·{" "}
                <span className="font-data text-[var(--ink)]">0 BYTES</span>{" "}
                上传服务器（支持拔网线实测）
              </>
            )}
          </span>
        </div>

        {/* 右侧：克制纯文字导航（手机端绝不换行） */}
        <nav
          aria-label="主导航"
          className="flex shrink-0 items-center gap-4 text-[13px] font-medium whitespace-nowrap text-[var(--ink-2)] sm:gap-6"
        >
          <Link
            href="/#workbench"
            className="hidden py-1 transition-colors hover:text-[var(--ink)] sm:inline"
          >
            安检台
          </Link>
          <Link
            href="/tools/rmb-uppercase"
            className="hidden py-1 transition-colors hover:text-[var(--ink)] md:inline"
          >
            免费大写校准
          </Link>
          <Link
            href="/tools/87-price-fix-simulator"
            className="hidden py-1 transition-colors hover:text-[var(--ink)] xl:inline"
          >
            87号令修正推演
          </Link>
          <Link
            href="/guides"
            className="py-1 transition-colors hover:text-[var(--ink)]"
          >
            防废标手册
          </Link>
          <Link
            href="/#pricing"
            className="border-b border-[var(--ink)] py-0.5 text-[var(--ink)] transition-colors hover:border-[var(--seal)] hover:text-[var(--seal)]"
          >
            收费标准
          </Link>
        </nav>
      </div>
    </header>
  );
}
