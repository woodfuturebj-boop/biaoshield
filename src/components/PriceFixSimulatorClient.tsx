"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import {
  centsToChineseRmb,
  formatCentsToYuan,
  parseChineseRmbAmount,
  parseNumericAmountToCents,
} from "@/lib/checkers/chineseAmount";

interface RulingStep {
  ruleRef: string;
  triggered: boolean;
  title: string;
  detail: string;
}

export function PriceFixSimulatorClient() {
  const [ceilingInput, setCeilingInput] = useState("1350000.00");
  const [summaryLowerInput, setSummaryLowerInput] = useState("1285400.00");
  const [summaryUpperInput, setSummaryUpperInput] = useState(
    "人民币壹佰叁拾捌万伍仟肆佰元整"
  );
  const [letterLowerInput, setLetterLowerInput] = useState("1285400.00");

  // 单行分项抽样验算（可选）
  const [unitPriceInput, setUnitPriceInput] = useState("1285.40");
  const [qtyInput, setQtyInput] = useState("1000");
  const [rowTotalInput, setRowTotalInput] = useState("1285400.00");

  function loadScenario(kind: "over_budget" | "decimal_slip" | "clean") {
    if (kind === "over_budget") {
      setCeilingInput("1350000.00");
      setSummaryLowerInput("1285400.00");
      setSummaryUpperInput("人民币壹佰叁拾捌万伍仟肆佰元整");
      setLetterLowerInput("1285400.00");
      setUnitPriceInput("1285.40");
      setQtyInput("1000");
      setRowTotalInput("1285400.00");
    } else if (kind === "decimal_slip") {
      setCeilingInput("1500000.00");
      setSummaryLowerInput("1200000.00");
      setSummaryUpperInput("人民币壹佰贰拾万元整");
      setLetterLowerInput("1220000.00");
      setUnitPriceInput("120.00");
      setQtyInput("1000");
      setRowTotalInput("1200000.00");
    } else {
      setCeilingInput("1350000.00");
      setSummaryLowerInput("1285400.00");
      setSummaryUpperInput("人民币壹佰贰拾捌万伍仟肆佰元整");
      setLetterLowerInput("1285400.00");
      setUnitPriceInput("1285.40");
      setQtyInput("1000");
      setRowTotalInput("1285400.00");
    }
  }

  const analysis = useMemo(() => {
    const ceilingCents = parseNumericAmountToCents(ceilingInput);
    const summaryLowerCents = parseNumericAmountToCents(summaryLowerInput);
    const letterLowerCents = parseNumericAmountToCents(letterLowerInput);
    const upperParsed = parseChineseRmbAmount(summaryUpperInput);

    if (summaryLowerCents === null) {
      return null;
    }

    const steps: RulingStep[] = [];
    let effectiveCents = summaryLowerCents;

    // 规则一：开标一览表 vs 正本投标函
    if (letterLowerCents !== null && letterLowerCents !== summaryLowerCents) {
      steps.push({
        ruleRef: "87号令第59条第(一)项",
        triggered: true,
        title: "开标一览表与投标函正文报价不一致 → 强制以「开标一览表」为准",
        detail: `投标函小写为 ¥${formatCentsToYuan(letterLowerCents)}，开标一览表小写为 ¥${formatCentsToYuan(summaryLowerCents)}，差额 ¥${formatCentsToYuan(Math.abs(letterLowerCents - summaryLowerCents))}。评标委员会法定以唱标用的开标一览表为准。`,
      });
    } else {
      steps.push({
        ruleRef: "87号令第59条第(一)项",
        triggered: false,
        title: "开标一览表与投标函正文金额一致",
        detail: "未发现唱标表与投标函首尾总价矛盾。",
      });
    }

    // 规则二：大写 vs 小写
    if (upperParsed.cents !== null) {
      if (upperParsed.cents !== effectiveCents) {
        const prev = effectiveCents;
        effectiveCents = upperParsed.cents;
        steps.push({
          ruleRef: "87号令第59条第(二)项",
          triggered: true,
          title: "大写金额与小写金额不一致 → 强制以「大写金额」为准修正",
          detail: `小写 ¥${formatCentsToYuan(prev)} 与大写折算值 ¥${formatCentsToYuan(upperParsed.cents)} 相差 ¥${formatCentsToYuan(Math.abs(upperParsed.cents - prev))}！系统已按法规强制将评标基准价修正为大写金额 ¥${formatCentsToYuan(effectiveCents)}。`,
        });
      } else if (upperParsed.formatIssues.length > 0) {
        steps.push({
          ruleRef: "财务大写规范核查",
          triggered: true,
          title: "大小写数值相等，但大写存在书写规范瑕疵",
          detail: upperParsed.formatIssues.join("；"),
        });
      } else {
        steps.push({
          ruleRef: "87号令第59条第(二)项",
          triggered: false,
          title: "大写金额与小写金额分毫不差，且符合「整/正」规范",
          detail: `大写折算精确等于 ¥${formatCentsToYuan(effectiveCents)}。`,
        });
      }
    }

    // 规则三：单价 × 数量 vs 合价（含明显小数点错位识别）
    const unitNum = Number(unitPriceInput.replace(/,/g, "").trim());
    const qtyNum = Number(qtyInput.replace(/,/g, "").trim());
    const rowTotalCents = parseNumericAmountToCents(rowTotalInput);
    let rowDecimalWarning: string | null = null;

    if (
      Number.isFinite(unitNum) &&
      unitNum > 0 &&
      Number.isFinite(qtyNum) &&
      qtyNum > 0 &&
      rowTotalCents !== null
    ) {
      const calcRowCents = Math.round(unitNum * qtyNum * 100);
      if (calcRowCents !== rowTotalCents) {
        const ratio = calcRowCents / (rowTotalCents || 1);
        const isObviousDecimalSlip =
          Math.abs(ratio - 10) < 0.001 ||
          Math.abs(ratio - 100) < 0.001 ||
          Math.abs(ratio - 0.1) < 0.0001 ||
          Math.abs(ratio - 0.01) < 0.00001 ||
          Math.abs(ratio - 10000) < 0.01 ||
          Math.abs(ratio - 0.0001) < 0.000001;

        if (isObviousDecimalSlip) {
          const fixedUnit = (rowTotalCents / 100 / qtyNum).toFixed(2);
          rowDecimalWarning = `检测到单价×数量（¥${formatCentsToYuan(calcRowCents)}）与合价（¥${formatCentsToYuan(rowTotalCents)}）恰好相差 10/100/10000 倍，属于法定「单价金额小数点有明显错误」，依法应以合价 ¥${formatCentsToYuan(rowTotalCents)} 为准，反向修正单价为 ¥${fixedUnit}。`;
          steps.push({
            ruleRef: "87号令第59条第(三)项但书",
            triggered: true,
            title: "触发「单价小数点明显错误」例外条款 → 以合价为准修正单价",
            detail: rowDecimalWarning,
          });
        } else {
          const rowDelta = calcRowCents - rowTotalCents;
          effectiveCents += rowDelta;
          steps.push({
            ruleRef: "87号令第59条第(三)(四)项",
            triggered: true,
            title: "分项单价×数量≠合价 → 强制以「单价」为准重算合价并联动修正总价",
            detail: `单价 ${unitNum} × 数量 ${qtyNum} = ¥${formatCentsToYuan(calcRowCents)}，与表内合价 ¥${formatCentsToYuan(rowTotalCents)} 相差 ¥${formatCentsToYuan(Math.abs(rowDelta))}。修正后总评标价变为 ¥${formatCentsToYuan(effectiveCents)}。`,
          });
        }
      } else {
        steps.push({
          ruleRef: "87号令第59条第(三)项",
          triggered: false,
          title: "抽样分项行「单价 × 数量 = 合价」完全闭合",
          detail: `${unitNum} × ${qtyNum} = ¥${formatCentsToYuan(calcRowCents)}，零尾差。`,
        });
      }
    }

    const overCeiling =
      ceilingCents !== null && ceilingCents > 0 && effectiveCents > ceilingCents;
    const deltaFromIntended = effectiveCents - summaryLowerCents;
    const anyTriggered = steps.some((s) => s.triggered) || overCeiling;

    let verdictLevel: "fatal" | "warn" | "pass" = "pass";
    let verdictStamp = "核验闭合";
    let verdictHeadline = "各项报价逻辑完全自洽，未触发算术修正与限价红线";

    if (overCeiling) {
      verdictLevel = "fatal";
      verdictStamp = "直接废标";
      verdictHeadline = `致命预警：法定修正后评标价（¥${formatCentsToYuan(effectiveCents)}）突破最高限价（¥${formatCentsToYuan(ceilingCents!)}），开标现场将直接判无效投标！`;
    } else if (anyTriggered) {
      verdictLevel = "warn";
      verdictStamp = "强制修正";
      if (deltaFromIntended < 0) {
        verdictHeadline = `利润受损预警：法定修正后评标价降为 ¥${formatCentsToYuan(effectiveCents)}，一旦中标您将硬生生少收 ¥${formatCentsToYuan(Math.abs(deltaFromIntended))}（拒不书面确认则投标无效）！`;
      } else if (deltaFromIntended > 0) {
        verdictHeadline = `报价被动抬高预警：法定修正后评标价升至 ¥${formatCentsToYuan(effectiveCents)}（高出原小写 ¥${formatCentsToYuan(deltaFromIntended)}），价格分将大幅吃亏！`;
      } else {
        verdictHeadline =
          "存在前后矛盾、大写格式瑕疵或单价小数点错位，开标现场需评委启动书面澄清确认！";
      }
    }

    return {
      ceilingCents,
      summaryLowerCents,
      effectiveCents,
      effectiveUpper: centsToChineseRmb(effectiveCents),
      steps,
      verdictLevel,
      verdictStamp,
      verdictHeadline,
      rowDecimalWarning,
    };
  }, [
    ceilingInput,
    summaryLowerInput,
    summaryUpperInput,
    letterLowerInput,
    unitPriceInput,
    qtyInput,
    rowTotalInput,
  ]);

  return (
    <div className="space-y-10">
      {/* 典型翻车案例一键代入 */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--rule)] pb-5 text-[12px]">
        <span className="font-data font-bold text-[var(--ink-3)] uppercase">
          一键代入高频真实惨案：
        </span>
        <button
          type="button"
          onClick={() => loadScenario("over_budget")}
          className="btn-outline px-3 py-1.5 text-[12px] font-medium"
        >
          案例 01 · 大写打错一字导致超预算废标
        </button>
        <button
          type="button"
          onClick={() => loadScenario("decimal_slip")}
          className="btn-outline px-3 py-1.5 text-[12px] font-medium"
        >
          案例 02 · 唱标表与投标函不一 + 单价漏写个零
        </button>
        <button
          type="button"
          onClick={() => loadScenario("clean")}
          className="btn-outline px-3 py-1.5 text-[12px] font-medium"
        >
          案例 03 · 标准零误差报价示范
        </button>
      </div>

      {/* 输入面板 */}
      <div className="folio-frame p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)] pb-4">
          <h2 className="font-display text-[22px] font-medium text-[var(--ink)]">
            填入标书关键报价字段（100% 本机计算 · 零上传）
          </h2>
          <span className="font-data text-[11px] text-[var(--jade)]">
            法规依据：《财政部第 87 号令》第五十九条
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="sim-ceiling"
              className="block text-[12px] font-medium text-[var(--ink-2)]"
            >
              招标最高限价 / 采购预算（元，用于判断是否超限废标）
            </label>
            <input
              id="sim-ceiling"
              type="text"
              value={ceilingInput}
              onChange={(e) => setCeilingInput(e.target.value)}
              className="font-data mt-1.5 w-full border border-[var(--rule-strong)] bg-white px-3.5 py-2.5 text-[16px] font-bold text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="sim-letter-lower"
              className="block text-[12px] font-medium text-[var(--ink-2)]"
            >
              投标函正文小写总价（元）
            </label>
            <input
              id="sim-letter-lower"
              type="text"
              value={letterLowerInput}
              onChange={(e) => setLetterLowerInput(e.target.value)}
              className="font-data mt-1.5 w-full border border-[var(--rule-strong)] bg-white px-3.5 py-2.5 text-[16px] font-bold text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="sim-summary-lower"
              className="block text-[12px] font-medium text-[var(--ink-2)]"
            >
              开标一览表（唱标表）小写总价（元）
            </label>
            <input
              id="sim-summary-lower"
              type="text"
              value={summaryLowerInput}
              onChange={(e) => setSummaryLowerInput(e.target.value)}
              className="font-data mt-1.5 w-full border border-[var(--rule-strong)] bg-white px-3.5 py-2.5 text-[16px] font-bold text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="sim-summary-upper"
              className="block text-[12px] font-medium text-[var(--ink-2)]"
            >
              开标一览表（唱标表）中文大写总价
            </label>
            <input
              id="sim-summary-upper"
              type="text"
              value={summaryUpperInput}
              onChange={(e) => setSummaryUpperInput(e.target.value)}
              className="mt-1.5 w-full border border-[var(--rule-strong)] bg-white px-3.5 py-2.5 text-[16px] font-medium text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
            />
          </div>
        </div>

        {/* 单行分项抽查 */}
        <div className="mt-6 border-t border-[var(--rule)] pt-5">
          <div className="text-[12px] font-medium text-[var(--ink-2)]">
            分项报价表抽样行验算（选填：检验「单价 × 数量 ≠ 合价」及「单价小数点明显错位」判定）
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="sim-unit"
                className="block text-[11px] text-[var(--ink-3)]"
              >
                分项单价（元）
              </label>
              <input
                id="sim-unit"
                type="text"
                value={unitPriceInput}
                onChange={(e) => setUnitPriceInput(e.target.value)}
                className="font-data mt-1 w-full border border-[var(--rule)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="sim-qty"
                className="block text-[11px] text-[var(--ink-3)]"
              >
                数量
              </label>
              <input
                id="sim-qty"
                type="text"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                className="font-data mt-1 w-full border border-[var(--rule)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="sim-row-total"
                className="block text-[11px] text-[var(--ink-3)]"
              >
                表内填写的合价（元）
              </label>
              <input
                id="sim-row-total"
                type="text"
                value={rowTotalInput}
                onChange={(e) => setRowTotalInput(e.target.value)}
                className="font-data mt-1 w-full border border-[var(--rule)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--seal)] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 模拟裁决输出 */}
      {analysis && (
        <div
          className={`border-2 p-6 sm:p-8 ${
            analysis.verdictLevel === "fatal"
              ? "border-[var(--seal)] bg-[var(--seal-soft)]/55"
              : analysis.verdictLevel === "warn"
                ? "border-[var(--amber)] bg-[var(--amber-soft)]/55"
                : "border-[var(--jade)] bg-[var(--jade-soft)]/55"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--rule)] pb-5">
            <div className="max-w-[62ch]">
              <div className="font-data text-[11px] font-bold tracking-[0.08em] text-[var(--ink-3)] uppercase">
                开标现场评标委员会法定推演结果
              </div>
              <h3
                className={`font-display mt-2 text-[21px] leading-snug font-medium ${
                  analysis.verdictLevel === "fatal"
                    ? "text-[var(--seal)]"
                    : "text-[var(--ink)]"
                }`}
              >
                {analysis.verdictHeadline}
              </h3>
            </div>
            <span
              className={`stamp-vermilion shrink-0 ${
                analysis.verdictLevel === "pass"
                  ? "!border-[var(--jade)] !text-[var(--jade)]"
                  : ""
              }`}
            >
              {analysis.verdictStamp}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 border-b border-[var(--rule)] pb-5 sm:grid-cols-2">
            <div className="bg-[var(--sheet)] p-4">
              <div className="text-[11px] text-[var(--ink-3)]">
                法定修正后最终有效评标总价
              </div>
              <div className="font-data mt-1 text-[24px] font-bold text-[var(--ink)]">
                ¥{formatCentsToYuan(analysis.effectiveCents)}
              </div>
              <div className="mt-1 text-[13px] text-[var(--ink-2)]">
                对应规范大写：{analysis.effectiveUpper}
              </div>
            </div>
            <div className="bg-[var(--sheet)] p-4">
              <div className="text-[11px] text-[var(--ink-3)]">
                法定处理后果（87号令第59条末款）
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-2)]">
                修正后的报价经投标人按第 51 条规定<strong>书面确认后产生约束力</strong>；投标人<strong>不确认的，其投标无效</strong>！若修正后突破最高限价，连确认机会都没有，直接作废标处理。
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {analysis.steps.map((step, i) => (
              <div
                key={i}
                className="flex items-start gap-3 bg-[var(--sheet)]/90 px-4 py-3 text-[13px]"
              >
                <span
                  className={`font-data mt-0.5 shrink-0 px-1.5 py-0.5 text-[11px] font-bold ${
                    step.triggered
                      ? "bg-[var(--seal)] text-white"
                      : "bg-[var(--jade)] text-white"
                  }`}
                >
                  {step.triggered ? "触发修正" : "核验通过"}
                </span>
                <div>
                  <div className="font-medium text-[var(--ink)]">
                    <span className="font-data mr-2 text-[11px] text-[var(--ink-3)]">
                      [{step.ruleRef}]
                    </span>
                    {step.title}
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-2)]">
                    {step.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 引流转化桥：从单条手填升级到整本标书 3 秒自动通扫 */}
      <div className="border-t-2 border-[var(--ink)] bg-[var(--sheet)] p-6 sm:p-8">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="font-data text-[11px] font-bold tracking-[0.08em] text-[var(--seal)] uppercase">
              封标前整本自动化终审
            </div>
            <h3 className="font-display mt-2 text-[24px] font-medium text-[var(--ink)]">
              一两百页标书有几十处金额与分项表，靠手填怎么查得完？
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--ink-2)]">
              直接把整本 Word（.docx）、PDF 或 Excel 报价表拖进<strong>标盾安检台</strong>：100% 在您自己电脑浏览器里离线运行（支持拔网线实测），3 秒自动通扫全本大小写、前后总价矛盾、百行表格横向乘法与纵向合计，还能顺手洗掉底层隐藏作者与修改记录！
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-[12px] text-[var(--jade)]">
              <span className="inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> 免注册免费查出前 2 处致命真雷
              </span>
              <span className="inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> 19.9 元一键解锁全量定位与清白版导出
              </span>
            </div>
          </div>
          <div className="flex lg:col-span-4 lg:justify-end">
            <Link
              href="/#workbench"
              className="btn-seal inline-flex items-center gap-2 px-6 py-3.5 text-[14px] font-medium"
            >
              <span>拖入整本标书 3 秒复核</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
