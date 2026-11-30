"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy } from "lucide-react";
import {
  centsToChineseRmb,
  formatCentsToYuan,
  parseChineseRmbAmount,
  parseNumericAmountToCents,
} from "@/lib/checkers/chineseAmount";

export function RmbCalibrationClient() {
  const [numericInput, setNumericInput] = useState("1285400.00");
  const [compareNumeric, setCompareNumeric] = useState("1,285,400.00");
  const [compareUpper, setCompareUpper] = useState("壹佰贰拾捌万肆仟伍佰元");
  const [copied, setCopied] = useState(false);

  const generated = useMemo(() => {
    const cents = parseNumericAmountToCents(numericInput);
    if (cents === null || cents < 0) {
      return { valid: false, formatted: "", upper: "" };
    }
    return {
      valid: true,
      formatted: formatCentsToYuan(cents),
      upper: centsToChineseRmb(cents),
    };
  }, [numericInput]);

  const compareResult = useMemo(() => {
    const numCents = parseNumericAmountToCents(compareNumeric);
    const upParsed = parseChineseRmbAmount(compareUpper);
    if (numCents === null || upParsed.cents === null) {
      return null;
    }
    const diffCents = Math.abs(numCents - upParsed.cents);
    return {
      numCents,
      upperCents: upParsed.cents,
      diffCents,
      isExactMatch: diffCents === 0 && upParsed.formatIssues.length === 0,
      formatIssues: upParsed.formatIssues,
      correctUpper: centsToChineseRmb(numCents),
    };
  }, [compareNumeric, compareUpper]);

  async function handleCopy() {
    if (!generated.valid) return;
    try {
      await navigator.clipboard.writeText(generated.upper);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard fallback
    }
  }

  return (
    <div className="space-y-12">
      {/* 1. 数字转标准财务大写（严格符合财政部87号令） */}
      <div className="folio-frame p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)] pb-4">
          <h2 className="font-display text-[22px] font-medium text-[var(--ink)]">
            01 · 阿拉伯数字转标准投标财务大写
          </h2>
          <span className="font-data text-[11px] text-[var(--jade)]">
            100% 免费 · 精确至 0.01 元
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label
              htmlFor="num-to-upper"
              className="block text-[12px] font-medium text-[var(--ink-2)]"
            >
              输入投标报价金额（支持带逗号或「万元」，如 1285400 或 128.54万元）
            </label>
            <input
              id="num-to-upper"
              type="text"
              value={numericInput}
              onChange={(e) => setNumericInput(e.target.value)}
              placeholder="例如：1285400.00"
              className="font-data mt-2 w-full border border-[var(--rule-strong)] bg-white px-4 py-3 text-[20px] font-bold text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
            />
            {generated.valid && (
              <p className="font-data mt-2 text-[12px] text-[var(--ink-3)]">
                标准千分位小写：¥{generated.formatted}
              </p>
            )}
          </div>

          <div className="flex flex-col justify-between border border-[var(--rule)] bg-[var(--paper)] p-5 lg:col-span-7">
            <div>
              <div className="font-data text-[11px] text-[var(--ink-3)]">
                财政部 87 号令规范财务大写结果
              </div>
              <div className="font-display mt-2 text-[22px] leading-snug font-medium break-all text-[var(--ink)] sm:text-[26px]">
                {generated.valid
                  ? generated.upper
                  : "请输入有效正数金额（如 1285400.00）"}
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={!generated.valid}
                onClick={handleCopy}
                className="btn-ink inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>已复制大写金额</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>一键复制标准大写</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. 双向捉错核对器（把投标函已写大小写粘进来秒查差额与错别字） */}
      <div className="folio-frame p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)] pb-4">
          <h2 className="font-display text-[22px] font-medium text-[var(--ink)]">
            02 · 标书已写大小写金额「双向捉错」核对
          </h2>
          <span className="font-data text-[11px] text-[var(--ink-3)]">
            抓差额 · 抓简体错字 · 抓漏写「整」字
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="cmp-num"
              className="block text-[12px] font-medium text-[var(--ink-2)]"
            >
              粘贴投标函 / 开标一览表里的「小写金额」
            </label>
            <input
              id="cmp-num"
              type="text"
              value={compareNumeric}
              onChange={(e) => setCompareNumeric(e.target.value)}
              className="font-data mt-2 w-full border border-[var(--rule-strong)] bg-white px-3.5 py-2.5 text-[15px] text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="cmp-upper"
              className="block text-[12px] font-medium text-[var(--ink-2)]"
            >
              粘贴对应位置的「中文大写金额」
            </label>
            <input
              id="cmp-upper"
              type="text"
              value={compareUpper}
              onChange={(e) => setCompareUpper(e.target.value)}
              className="mt-2 w-full border border-[var(--rule-strong)] bg-white px-3.5 py-2.5 text-[15px] text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
            />
          </div>
        </div>

        {compareResult && (
          <div
            className={`mt-6 border p-5 ${
              compareResult.isExactMatch
                ? "border-[var(--jade)] bg-[var(--jade-soft)]"
                : "border-[var(--seal)] bg-[var(--seal-soft)]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div
                  className={`font-display text-[19px] font-medium ${
                    compareResult.isExactMatch
                      ? "text-[var(--jade)]"
                      : "text-[var(--seal)]"
                  }`}
                >
                  {compareResult.isExactMatch
                    ? "核对完全一致，书写符合财务与招投标规范"
                    : compareResult.diffCents > 0
                      ? `致命废标雷：大小写不一致，相差 ¥${formatCentsToYuan(compareResult.diffCents)}`
                      : "金额数值一致，但大写汉字书写存在规范瑕疵"}
                </div>
                <div className="font-data mt-2 text-[12px] text-[var(--ink)]">
                  小写解析 = ¥{formatCentsToYuan(compareResult.numCents)} ｜ 大写折算 = ¥
                  {formatCentsToYuan(compareResult.upperCents)}
                </div>
                {compareResult.formatIssues.length > 0 && (
                  <p className="mt-1.5 text-[12px] text-[var(--seal)]">
                    书写规范提示：{compareResult.formatIssues.join("；")}
                  </p>
                )}
                {!compareResult.isExactMatch && (
                  <p className="mt-2 text-[13px] font-medium text-[var(--ink)]">
                    建议改为标准大写：{compareResult.correctUpper}
                  </p>
                )}
              </div>

              <div
                className={`seal-stamp shrink-0 ${
                  compareResult.isExactMatch
                    ? "text-[var(--jade)]"
                    : "text-[var(--seal)]"
                }`}
              >
                <div className="seal-stamp-inner text-[12px]">
                  {compareResult.isExactMatch ? "验讫 · 一致" : "预警 · 必改"}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 自然转化漏斗：引导整本标书全自动安检 */}
      <div className="flex flex-wrap items-center justify-between gap-6 bg-[var(--ink)] p-7 text-[var(--paper)]">
        <div className="max-w-xl">
          <h3 className="font-display text-[22px] font-medium">
            几百页标书不想逐行复制核对？
          </h3>
          <p className="mt-2 text-[13px] leading-relaxed text-[#cbc6bc]">
            把整本 Word（.docx）或 PDF 标书直接拖进「标盾安检台」，3 秒全本自动复核所有大小写金额、几十行报价表单价×数量算术，同时扫出隐藏作者、批注、修订与图片指纹并一键导出清白版交标文件（免费先看前 2 处真雷，单次仅 ¥19.9）。
          </p>
        </div>
        <Link
          href="/#workbench"
          className="btn-seal inline-flex items-center gap-2 px-5 py-3 text-[13px] font-medium whitespace-nowrap"
        >
          <span>去整本标书 3 秒自动安检</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
