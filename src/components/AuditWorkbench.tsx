"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileUp,
  Lock,
  Printer,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type {
  AuditConfig,
  AuditFinding,
  AuditReport,
  FindingCategory,
  ParsedDocument,
} from "@/types/audit";
import { parseBidBytes, parseBidFile } from "@/lib/parsers";
import { runFullBidAudit } from "@/lib/checkers";
import { buildAuditExcelBytes, cleanBidDocument } from "@/lib/cleaners";
import {
  generateDemoBidDocxBytes,
  generateDemoTenderDocxBytes,
} from "@/lib/sample/sampleBidGenerator";
import { UnlockModal } from "./UnlockModal";

const STORAGE_MONTH_KEY = "biaoshield_month_unlock_v1";
const FREE_VISIBLE_FINDINGS = 2;

function getTodayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerBrowserDownload(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string
) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const SPECIMEN_PREVIEW = [
  {
    path: "docProps/app.xml",
    tag: "底层串标暗雷",
    excerpt: 'Company = "上一家模板公司" · LastModifiedBy = "Admin-PC"',
    tone: "seal" as const,
  },
  {
    path: "投标函 · 报价核验",
    tag: "差额 ¥900.00",
    excerpt: "¥1,285,400.00 ≠ 壹佰贰拾捌万肆仟伍佰元（且缺「整」字）",
    tone: "seal" as const,
  },
  {
    path: "word/comments.xml",
    tag: "内部批注残留",
    excerpt: '李经理："底价最多再降3万，别把上次给海淀区的旧表忘删了"',
    tone: "amber" as const,
  },
];

export function AuditWorkbench() {
  const [bidDoc, setBidDoc] = useState<ParsedDocument | null>(null);
  const [tenderDoc, setTenderDoc] = useState<ParsedDocument | null>(null);
  const [refDoc, setRefDoc] = useState<ParsedDocument | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [config, setConfig] = useState<AuditConfig>({
    projectName: "",
    projectCode: "",
    purchaserName: "",
    bidDate: getTodayString(),
    isBlindBid: false,
    companyNames: "",
    forbiddenOldWords: "",
  });

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [report, setReport] = useState<AuditReport | null>(null);

  const [unlocked, setUnlocked] = useState(false);
  const [unlockPlan, setUnlockPlan] = useState<"single" | "month" | null>(null);
  const [showUnlockModal, setShowUnlockModal] = useState(false);

  const [activeCategory, setActiveCategory] = useState<FindingCategory | "all">("all");
  const [cleaning, setCleaning] = useState(false);
  const [lastCleanInfo, setLastCleanInfo] = useState<{
    fileName: string;
    bytes: Uint8Array;
    removedItems: string[];
  } | null>(null);

  const bidInputRef = useRef<HTMLInputElement>(null);
  const tenderInputRef = useRef<HTMLInputElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);
  const reportAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MONTH_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { expiresAt: number; code: string };
      if (parsed.expiresAt > Date.now()) {
        setUnlocked(true);
        setUnlockPlan("month");
      } else {
        localStorage.removeItem(STORAGE_MONTH_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  async function handlePrimaryFileChange(file: File) {
    setErrorMsg("");
    setScanning(true);
    setStatusText(`正在本机内存中解包校验「${file.name}」（0 字节上传）...`);
    try {
      const parsed = await parseBidFile(file);
      setBidDoc(parsed);
      setLastCleanInfo(null);
      if (unlockPlan !== "month") {
        setUnlocked(false);
      }
      const nextReport = runFullBidAudit({
        bidDoc: parsed,
        config,
        tenderDoc: tenderDoc || undefined,
        referenceDoc: refDoc || undefined,
      });
      setReport(nextReport);
      setActiveCategory("all");
      setTimeout(() => {
        reportAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "解析文件失败，请确认文件未损坏且未设置打开密码。"
      );
    } finally {
      setScanning(false);
      setStatusText("");
    }
  }

  async function handleTenderFileChange(file: File) {
    setErrorMsg("");
    setScanning(true);
    setStatusText(`正在本机提取招标文件「${file.name}」的★星号条款...`);
    try {
      const parsed = await parseBidFile(file);
      setTenderDoc(parsed);
      if (bidDoc) {
        setReport(
          runFullBidAudit({
            bidDoc,
            config,
            tenderDoc: parsed,
            referenceDoc: refDoc || undefined,
          })
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "招标文件解析失败");
    } finally {
      setScanning(false);
      setStatusText("");
    }
  }

  async function handleRefFileChange(file: File) {
    setErrorMsg("");
    setScanning(true);
    setStatusText(`正在本机建立参考标书「${file.name}」查重指纹...`);
    try {
      const parsed = await parseBidFile(file);
      setRefDoc(parsed);
      if (bidDoc) {
        setReport(
          runFullBidAudit({
            bidDoc,
            config,
            tenderDoc: tenderDoc || undefined,
            referenceDoc: parsed,
          })
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "参考标书解析失败");
    } finally {
      setScanning(false);
      setStatusText("");
    }
  }

  function handleRerunWithConfig() {
    if (!bidDoc) return;
    setErrorMsg("");
    setReport(
      runFullBidAudit({
        bidDoc,
        config,
        tenderDoc: tenderDoc || undefined,
        referenceDoc: refDoc || undefined,
      })
    );
  }

  async function handleLoadDemoSample() {
    setErrorMsg("");
    setScanning(true);
    setStatusText("正在您本机内存中实时生成含 8 类典型废标暗雷的示例标书与招标文件...");
    try {
      const [bidBytes, tenderBytes] = await Promise.all([
        generateDemoBidDocxBytes(),
        generateDemoTenderDocxBytes(),
      ]);
      const parsedBid = await parseBidBytes(
        bidBytes,
        "江宁智慧园区安防改造-投标文件初稿(示例).docx"
      );
      const parsedTender = await parseBidBytes(
        tenderBytes,
        "江宁智慧园区安防改造-公开招标文件(示例).docx"
      );
      const demoConfig: AuditConfig = {
        projectName: "江宁区智慧园区弱电及安防系统升级改造项目",
        projectCode: "JN-2026-089",
        purchaserName: "江宁区智慧园区建设指挥部",
        bidDate: getTodayString(),
        isBlindBid: true,
        companyNames: "北京华盛建工集团有限公司,华盛建工",
        forbiddenOldWords: "海淀区,HD-2025-008",
      };
      setConfig(demoConfig);
      setShowAdvanced(true);
      setBidDoc(parsedBid);
      setTenderDoc(parsedTender);
      setRefDoc(null);
      setLastCleanInfo(null);
      if (unlockPlan !== "month") {
        setUnlocked(false);
      }
      const nextReport = runFullBidAudit({
        bidDoc: parsedBid,
        config: demoConfig,
        tenderDoc: parsedTender,
      });
      setReport(nextReport);
      setActiveCategory("all");
      setTimeout(() => {
        reportAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "示例标书生成失败");
    } finally {
      setScanning(false);
      setStatusText("");
    }
  }

  async function handleExportCleanFile() {
    if (!bidDoc) return;
    if (!unlocked) {
      setShowUnlockModal(true);
      return;
    }
    setCleaning(true);
    setErrorMsg("");
    try {
      const result = await cleanBidDocument(bidDoc);
      triggerBrowserDownload(result.bytes, result.fileName, result.mimeType);
      setLastCleanInfo({
        fileName: result.fileName,
        bytes: result.bytes,
        removedItems: result.removedItems,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "一键脱敏导出失败");
    } finally {
      setCleaning(false);
    }
  }

  async function handleReVerifyCleanedFile() {
    if (!lastCleanInfo) return;
    setScanning(true);
    setStatusText("正在把刚导出的清白版文件重新送入安检台复验...");
    try {
      const cleanedParsed = await parseBidBytes(
        lastCleanInfo.bytes,
        lastCleanInfo.fileName
      );
      setBidDoc(cleanedParsed);
      const verifiedReport = runFullBidAudit({
        bidDoc: cleanedParsed,
        config,
        tenderDoc: tenderDoc || undefined,
        referenceDoc: refDoc || undefined,
      });
      setReport(verifiedReport);
      setActiveCategory("metadata");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "复验清白文件失败");
    } finally {
      setScanning(false);
      setStatusText("");
    }
  }

  function handleExportExcel() {
    if (!report) return;
    if (!unlocked) {
      setShowUnlockModal(true);
      return;
    }
    const bytes = buildAuditExcelBytes(report);
    const baseName = report.fileName.replace(/\.(docx|pdf|xlsx)$/i, "");
    triggerBrowserDownload(
      bytes,
      `【标盾防废标核对清单】${baseName}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
  }

  function handleUnlockSuccess(plan: "single" | "month", code: string) {
    setUnlocked(true);
    setUnlockPlan(plan);
    setShowUnlockModal(false);
    if (plan === "month") {
      try {
        localStorage.setItem(
          STORAGE_MONTH_KEY,
          JSON.stringify({
            code,
            expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
          })
        );
      } catch {
        // ignore
      }
    }
  }

  const filteredFindings: AuditFinding[] = report
    ? activeCategory === "all"
      ? report.findings
      : report.findings.filter((f) => f.category === activeCategory)
    : [];

  const visibleFindings = unlocked
    ? filteredFindings
    : filteredFindings.slice(0, FREE_VISIBLE_FINDINGS);
  const lockedCount = unlocked
    ? 0
    : Math.max(0, filteredFindings.length - FREE_VISIBLE_FINDINGS);

  return (
    <>
      {/* 1. 首屏：建筑级 12 栏双栏布局（桌面端精准满屏不露下节标题，左：典籍宋体主命题与双按钮 / 右：活态精密案卷安检台） */}
      <section
        id="workbench"
        className="no-print border-b border-[var(--rule)] py-10 lg:flex lg:min-h-[calc(100svh-57px)] lg:flex-col lg:justify-center lg:py-14"
      >
        <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8">
          <div className="hero-settle grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-10">
            {/* 左 5 栏：无眉毛标签、直击要害的大号宋体标题 + 冷静实话 + 主次操作 + 硬核刻度 */}
            <div className="flex flex-col justify-between lg:col-span-5 lg:pt-2">
              <div>
                <h1 className="font-display text-[38px] leading-[1.14] font-medium tracking-[-0.03em] text-[var(--ink)] sm:text-[48px] xl:text-[52px]">
                  封标前最后一道
                  <br />
                  本机离线防废标安检
                </h1>

                <p className="mt-5 max-w-[44ch] text-[15px] leading-[1.75] text-[var(--ink-2)]">
                  专查云端聊天框看不见、算不准的六大废标硬伤：Word 与 PDF 底层隐藏作者、未清修订、内部批注与图片拍摄指纹，报价大小写差额与分项算术错误，暗标公司名泄密，以及招标{" "}
                  <span className="font-medium text-[var(--ink)]">★</span>{" "}
                  星号一票否决漏项。
                </p>

                {/* 仅两组核心动作，等高并排利落对齐 */}
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => bidInputRef.current?.click()}
                    className="btn-ink inline-flex items-center justify-center gap-2 px-5 py-3.5 text-[14px] font-medium whitespace-nowrap disabled:opacity-50"
                  >
                    <FileUp className="h-4 w-4" />
                    <span>选择待检标书</span>
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={handleLoadDemoSample}
                    className="btn-outline inline-flex items-center justify-center gap-1.5 px-5 py-3.5 text-[14px] font-medium whitespace-nowrap disabled:opacity-50"
                  >
                    <span>载入 8 雷示例标书体验</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 底部三列报刊细线刻度（绝非塑料盒子） */}
              <div className="mt-10 grid grid-cols-3 border-t border-[var(--rule-strong)] pt-5">
                <div className="pr-3">
                  <div className="font-data text-[24px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                    ¥19.9
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--ink-2)]">
                    单次全解锁与清白导出
                  </div>
                </div>
                <div className="border-l border-[var(--rule)] px-3.5">
                  <div className="font-data text-[24px] font-bold tracking-[-0.02em] text-[var(--jade)]">
                    0 B
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--ink-2)]">
                    上传服务器 · 可拔网线
                  </div>
                </div>
                <div className="border-l border-[var(--rule)] pl-3.5">
                  <div className="font-data text-[24px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                    0.01元
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--ink-2)]">
                    纯整数分报价复核精度
                  </div>
                </div>
              </div>
            </div>

            {/* 右 7 栏：活态精密案卷安检台（实时可拖放 + 底层透视标本） */}
            <div className="lg:col-span-7">
              <div className="folio-frame">
                {/* 案卷台顶条：引擎状态 + 暗标严查切换 */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] bg-[var(--paper)]/70 px-5 py-3">
                  <div className="font-data flex items-center gap-2 text-[11px] tracking-[0.04em] text-[var(--ink-2)]">
                    <span className="h-1.5 w-1.5 bg-[var(--jade)]" />
                    <span>LOCAL AUDIT ENGINE · .DOCX / .PDF / .XLSX</span>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={config.isBlindBid}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, isBlindBid: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 accent-[var(--seal)]"
                    />
                    <span>开启暗标零泄密严查</span>
                  </label>
                </div>

                {/* 主拖放区 */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) handlePrimaryFileChange(f);
                  }}
                  onClick={() => bidInputRef.current?.click()}
                  className={`cursor-pointer px-6 py-7 transition-colors ${
                    isDragging
                      ? "bg-[var(--tint)]"
                      : bidDoc
                        ? "bg-[var(--jade-soft)]/50"
                        : "bg-[var(--sheet)] hover:bg-[#f9f7f2]"
                  }`}
                >
                  <input
                    ref={bidInputRef}
                    type="file"
                    accept=".docx,.pdf,.xlsx"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePrimaryFileChange(f);
                      e.target.value = "";
                    }}
                  />

                  {bidDoc ? (
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="font-data text-[11px] font-bold tracking-[0.06em] text-[var(--jade)] uppercase">
                          已载入本机内存 · 零上传
                        </div>
                        <p className="font-display mt-1 truncate text-[18px] font-medium text-[var(--ink)]">
                          {bidDoc.fileName}
                        </p>
                        <p className="font-data mt-1 text-[12px] text-[var(--ink-2)]">
                          {bidDoc.fileType.toUpperCase()} ·{" "}
                          {formatBytes(bidDoc.fileSize)} · 约 {bidDoc.pageCount}{" "}
                          页 · {bidDoc.charCount.toLocaleString()} 字
                        </p>
                      </div>
                      <span className="btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium">
                        <RefreshCw className="h-3.5 w-3.5" />
                        替换标书文件
                      </span>
                    </div>
                  ) : (
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-display text-[20px] font-medium text-[var(--ink)]">
                            将投标文件拖入此案卷台，或点击选取
                          </p>
                          <p className="mt-1 text-[13px] text-[var(--ink-2)]">
                            免注册免费先验前 2 处真实废标雷 · 支持 Word（.docx）、PDF 与 Excel 报价表
                          </p>
                        </div>
                        <span className="border border-[var(--rule-strong)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)]">
                          浏览文件
                        </span>
                      </div>

                      {/* 真实底层靶标透视标本（展示为何聊天框干不了、一眼建立硬核权威） */}
                      <div className="mt-6 border-t border-[var(--rule)] pt-4">
                        <div className="font-data flex items-center justify-between text-[11px] text-[var(--ink-3)]">
                          <span>本机引擎待命透视的典型底层废标样本</span>
                          <span>确定性规则 · 0 幻觉</span>
                        </div>
                        <div className="mt-2.5 divide-y divide-[var(--rule)] border border-[var(--rule)] bg-[var(--paper)]/60">
                          {SPECIMEN_PREVIEW.map((item) => (
                            <div
                              key={item.path}
                              className="grid grid-cols-1 gap-1 px-3.5 py-2.5 text-[12px] sm:grid-cols-[126px_1fr_auto] sm:items-baseline sm:gap-3"
                            >
                              <span
                                className={`font-data truncate text-[11px] font-bold ${
                                  item.tone === "seal"
                                    ? "text-[var(--seal)]"
                                    : "text-[var(--amber)]"
                                }`}
                              >
                                {item.path}
                              </span>
                              <span className="font-data truncate text-[11px] text-[var(--ink-2)]">
                                {item.excerpt}
                              </span>
                              <span
                                className={`text-[11px] font-medium sm:text-right ${
                                  item.tone === "seal"
                                    ? "text-[var(--seal)]"
                                    : "text-[var(--amber)]"
                                }`}
                              >
                                {item.tag}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 两个并排选填增强槽（细墨线分割，干净零冗余） */}
                <div className="grid grid-cols-1 border-t border-[var(--rule)] sm:grid-cols-2">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleTenderFileChange(f);
                    }}
                    onClick={() => tenderInputRef.current?.click()}
                    className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--paper)]/70"
                  >
                    <input
                      ref={tenderInputRef}
                      type="file"
                      accept=".docx,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleTenderFileChange(f);
                        e.target.value = "";
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[var(--ink)]">
                        + 附加招标文件（选填）
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">
                        {tenderDoc
                          ? `已载入：${tenderDoc.fileName}`
                          : "自动抽全本 ★ 星号一票否决条款并核对响应"}
                      </div>
                    </div>
                    {tenderDoc && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTenderDoc(null);
                          if (bidDoc) {
                            setReport(
                              runFullBidAudit({
                                bidDoc,
                                config,
                                referenceDoc: refDoc || undefined,
                              })
                            );
                          }
                        }}
                        className="p-1 text-[var(--ink-3)] hover:text-[var(--seal)]"
                        title="移除招标文件"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleRefFileChange(f);
                    }}
                    onClick={() => refInputRef.current?.click()}
                    className="flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--rule)] px-5 py-3.5 transition-colors hover:bg-[var(--paper)]/70 sm:border-t-0 sm:border-l"
                  >
                    <input
                      ref={refInputRef}
                      type="file"
                      accept=".docx,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleRefFileChange(f);
                        e.target.value = "";
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[var(--ink)]">
                        + 附加老标书比对（选填）
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">
                        {refDoc
                          ? `已载入：${refDoc.fileName}`
                          : "纯本地防雷同查重 + 底层作者撞车预警"}
                      </div>
                    </div>
                    {refDoc && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRefDoc(null);
                          if (bidDoc) {
                            setReport(
                              runFullBidAudit({
                                bidDoc,
                                config,
                                tenderDoc: tenderDoc || undefined,
                              })
                            );
                          }
                        }}
                        className="p-1 text-[var(--ink-3)] hover:text-[var(--seal)]"
                        title="移除参考标书"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 折叠的精密核对参数条 */}
                <div className="border-t border-[var(--rule)] bg-[var(--paper)]/45 px-5 py-3">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex w-full items-center justify-between text-[12px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]"
                  >
                    <span>
                      填报核对要素：本次招标编号 / 开标日期 / 我司名称 / 老项目遗留词（选填，查得更准）
                    </span>
                    {showAdvanced ? (
                      <ChevronUp className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    )}
                  </button>

                  {showAdvanced && (
                    <div className="mt-4 space-y-3 border-t border-[var(--rule)] pt-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--ink-2)]">
                            本次招标编号（抓串号）
                          </label>
                          <input
                            type="text"
                            value={config.projectCode}
                            onChange={(e) =>
                              setConfig((p) => ({
                                ...p,
                                projectCode: e.target.value,
                              }))
                            }
                            placeholder="如：JN-2026-089"
                            className="font-data mt-1 w-full border border-[var(--rule)] bg-white px-2.5 py-1.5 text-[12px] text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--ink-2)]">
                            开标日期（核过期资质）
                          </label>
                          <input
                            type="date"
                            value={config.bidDate}
                            onChange={(e) =>
                              setConfig((p) => ({
                                ...p,
                                bidDate: e.target.value,
                              }))
                            }
                            className="font-data mt-1 w-full border border-[var(--rule)] bg-white px-2.5 py-1.5 text-[12px] text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--ink-2)]">
                            我司全称/简称（逗号隔开，暗标严查）
                          </label>
                          <input
                            type="text"
                            value={config.companyNames}
                            onChange={(e) =>
                              setConfig((p) => ({
                                ...p,
                                companyNames: e.target.value,
                              }))
                            }
                            placeholder="如：北京华盛建工集团有限公司,华盛建工"
                            className="mt-1 w-full border border-[var(--rule)] bg-white px-2.5 py-1.5 text-[12px] text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--ink-2)]">
                            招标人名称（暗标模式自动豁免）
                          </label>
                          <input
                            type="text"
                            value={config.purchaserName}
                            onChange={(e) =>
                              setConfig((p) => ({
                                ...p,
                                purchaserName: e.target.value,
                              }))
                            }
                            placeholder="如：江宁区智慧园区建设指挥部"
                            className="mt-1 w-full border border-[var(--rule)] bg-white px-2.5 py-1.5 text-[12px] text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-[var(--ink-2)]">
                            最怕套模板残留的老项目词 / 上家甲方（逗号隔开）
                          </label>
                          <input
                            type="text"
                            value={config.forbiddenOldWords}
                            onChange={(e) =>
                              setConfig((p) => ({
                                ...p,
                                forbiddenOldWords: e.target.value,
                              }))
                            }
                            placeholder="如：海淀区,HD-2025-008"
                            className="mt-1 w-full border border-[var(--rule)] bg-white px-2.5 py-1.5 text-[12px] text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
                          />
                        </div>
                      </div>

                      {bidDoc && (
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={handleRerunWithConfig}
                            className="btn-ink inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>按新参数重新执行 1 秒复检</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 实时进度与错误反馈条 */}
              {scanning && (
                <div className="mt-3 flex items-center gap-2.5 border border-[var(--ink)] bg-[var(--sheet)] px-4 py-3 text-[13px] text-[var(--ink)]">
                  <RefreshCw className="h-4 w-4 animate-spin text-[var(--seal)]" />
                  <span>{statusText || "正在本机浏览器高速扫描..."}</span>
                </div>
              )}

              {errorMsg && (
                <div className="mt-3 flex items-center gap-2.5 border border-[var(--seal)] bg-[var(--seal-soft)] px-4 py-3 text-[13px] text-[var(--seal)]">
                  <AlertOctagon className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. 《投标文件封标前安检鉴证单》完整结果区 */}
      {report && (
        <section
          ref={reportAnchorRef}
          className="border-b border-[var(--rule)] bg-[var(--sheet)] py-12"
        >
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
            {/* 2A. 鉴证单顶部双墨线签头 + 朱砂/松石方印 + 大号安全分 */}
            <div className="border-t-2 border-b border-[var(--rule-strong)] py-6">
              <div className="flex flex-wrap items-start justify-between gap-6">
                <div className="min-w-0 flex-1">
                  <div className="font-data flex flex-wrap items-center gap-3 text-[11px] tracking-[0.06em] text-[var(--ink-3)] uppercase">
                    <span>安检鉴证单号 {report.id}</span>
                    <span>·</span>
                    <span>约 {report.pageCount} 页</span>
                    <span>·</span>
                    <span>{report.charCount.toLocaleString()} 字</span>
                    {unlocked && (
                      <span className="border border-[var(--jade)] bg-[var(--jade-soft)] px-2 py-0.5 font-sans font-medium text-[var(--jade)]">
                        已解锁全量权限
                      </span>
                    )}
                  </div>
                  <h2 className="font-display mt-2 text-[26px] leading-snug font-medium tracking-[-0.02em] text-[var(--ink)] sm:text-[32px]">
                    {report.fileName}
                  </h2>
                </div>

                {/* 右侧：安全分 + 传统双线精刻方印 */}
                <div className="flex items-center gap-5">
                  <div className="text-right">
                    <div className="font-data text-[11px] text-[var(--ink-3)]">
                      安检安全分
                    </div>
                    <div
                      className={`font-display tabular-nums text-[48px] leading-none font-medium ${
                        report.riskLevel === "high"
                          ? "text-[var(--seal)]"
                          : report.riskLevel === "medium"
                            ? "text-[var(--amber)]"
                            : "text-[var(--jade)]"
                      }`}
                    >
                      {report.score}
                      <span className="font-data text-[14px] text-[var(--ink-3)]">
                        /100
                      </span>
                    </div>
                  </div>

                  <div
                    className={`seal-stamp ${
                      report.riskLevel === "high"
                        ? "text-[var(--seal)]"
                        : report.riskLevel === "medium"
                          ? "text-[var(--amber)]"
                          : "text-[var(--jade)]"
                    }`}
                  >
                    <div className="seal-stamp-inner text-[13px] font-medium">
                      {report.riskLevel === "high"
                        ? "高危 · 禁封"
                        : report.riskLevel === "medium"
                          ? "中危 · 复核"
                          : "验讫 · 安全"}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 列细线数值刻度带（零塑料盒） */}
              <div className="mt-6 grid grid-cols-2 border-t border-[var(--rule)] pt-5 sm:grid-cols-4">
                <div className="pr-4">
                  <div className="text-[12px] text-[var(--ink-2)]">致命废标雷</div>
                  <div className="font-data mt-1 text-[30px] leading-none font-bold text-[var(--seal)]">
                    {report.counts.fatal}
                  </div>
                </div>
                <div className="border-l border-[var(--rule)] px-4">
                  <div className="text-[12px] text-[var(--ink-2)]">高危提醒</div>
                  <div className="font-data mt-1 text-[30px] leading-none font-bold text-[var(--amber)]">
                    {report.counts.warning}
                  </div>
                </div>
                <div className="mt-4 border-t border-[var(--rule)] pt-4 pr-4 sm:mt-0 sm:border-t-0 sm:border-l sm:px-4 sm:pt-0">
                  <div className="text-[12px] text-[var(--ink-2)]">可一键抹平</div>
                  <div className="font-data mt-1 text-[30px] leading-none font-bold text-[var(--jade)]">
                    {report.counts.autoCleanable}
                  </div>
                </div>
                <div className="mt-4 border-t border-l border-[var(--rule)] pt-4 pl-4 sm:mt-0 sm:border-t-0 sm:pt-0">
                  <div className="text-[12px] text-[var(--ink-2)]">隐患总计</div>
                  <div className="font-data mt-1 text-[30px] leading-none font-bold text-[var(--ink)]">
                    {report.counts.total}
                  </div>
                </div>
              </div>
            </div>

            {/* 2B. 深炭黑反差行动横条（一键清白导出与 Excel 勾销表） */}
            <div className="no-print flex flex-wrap items-center justify-between gap-4 bg-[var(--ink)] px-6 py-5 text-[var(--paper)]">
              <div className="min-w-0">
                <p className="font-display text-[17px] font-medium">
                  {report.cleanSummary.canClean
                    ? `检出 ${report.cleanSummary.itemsSummary.length} 类文件底层暗雷（作者 / 公司 / 批注 / 修订 / 图片指纹），可在本机 1 秒洗净导出`
                    : "已完成全本底层与正文扫描，可导出结构化 Excel 核对清单留档签字"}
                </p>
                <p className="mt-1 text-[12px] text-[#bdb7aa]">
                  {unlocked
                    ? "全量权限已生效：点击右侧按钮直接在本机打包下载清白脱敏版标书与核对清单。"
                    : "免费验货已明文展示前 2 处真实雷区；单次 19.9 元即可展全量定位清单并一键洗净导出交标文件。"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {report.fileType !== "xlsx" && (
                  <button
                    type="button"
                    disabled={cleaning}
                    onClick={handleExportCleanFile}
                    className="btn-seal inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-medium disabled:opacity-50"
                  >
                    {unlocked ? (
                      <Download className="h-4 w-4" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    <span>
                      {cleaning
                        ? "正在本机无痕清洗封装..."
                        : unlocked
                          ? `一键导出清白脱敏版 .${report.fileType}`
                          : `¥19.9 解锁并一键导出清白版 .${report.fileType}`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 border border-[#4a4740] bg-transparent px-4 py-2.5 text-[12px] font-medium text-[var(--paper)] transition-colors hover:border-[var(--paper)] hover:bg-white/10"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>{unlocked ? "导出 Excel 核对清单" : "解锁 Excel 清单"}</span>
                </button>

                {unlocked && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 border border-[#4a4740] bg-transparent px-4 py-2.5 text-[12px] font-medium text-[var(--paper)] transition-colors hover:border-[var(--paper)] hover:bg-white/10"
                  >
                    <Printer className="h-4 w-4" />
                    <span>打印存档</span>
                  </button>
                )}
              </div>
            </div>

            {/* 导出清白版后的松石绿验讫横条 + 复验归零触发 */}
            {lastCleanInfo && (
              <div className="no-print flex flex-wrap items-center justify-between gap-4 border-x border-b border-[var(--jade)] bg-[var(--jade-soft)] px-6 py-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--jade)]">
                    <Check className="h-4 w-4" />
                    <span>已在本机生成并下载：{lastCleanInfo.fileName}</span>
                  </div>
                  <p className="text-[12px] text-[#265c49]">
                    本次已彻底清除：{lastCleanInfo.removedItems.join(" · ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReVerifyCleanedFile}
                  className="inline-flex items-center gap-1.5 bg-[var(--jade)] px-4 py-2 text-[12px] font-medium text-[#fdfcf9] transition-colors hover:bg-[#0d4332]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>把刚导出的清白版再扫一遍，亲眼验证暗雷归零！</span>
                </button>
              </div>
            )}

            {/* 2C. 六大维度细线刻度切换条（彻底摒弃圆角小卡片） */}
            <div className="no-print mt-8 flex flex-wrap border-b border-[var(--rule)]">
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className={`border-b-2 px-4 py-3 text-[13px] font-medium transition-colors ${
                  activeCategory === "all"
                    ? "border-[var(--ink)] text-[var(--ink)]"
                    : "border-transparent text-[var(--ink-3)] hover:text-[var(--ink)]"
                }`}
              >
                全部维度（<span className="font-data">{report.counts.total}</span>）
              </button>
              {report.categoryStats.map((stat) => {
                const isActive = activeCategory === stat.category;
                return (
                  <button
                    key={stat.category}
                    type="button"
                    onClick={() =>
                      setActiveCategory(isActive ? "all" : stat.category)
                    }
                    className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-[13px] font-medium transition-colors ${
                      isActive
                        ? "border-[var(--ink)] text-[var(--ink)]"
                        : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span>{stat.label}</span>
                    {!stat.checked ? (
                      <span className="font-data text-[11px] text-[var(--ink-3)]">
                        未附加
                      </span>
                    ) : stat.fatal > 0 ? (
                      <span className="font-data text-[11px] font-bold text-[var(--seal)]">
                        {stat.fatal} 致命
                      </span>
                    ) : stat.warning > 0 ? (
                      <span className="font-data text-[11px] font-bold text-[var(--amber)]">
                        {stat.warning} 提醒
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-[var(--jade)]">
                        安全通过
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* 2D. 案卷条文式隐患定位清单 */}
            <div className="mt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                <h3 className="font-display text-[20px] font-medium text-[var(--ink)]">
                  精准隐患定位清单（共{" "}
                  <span className="font-data">{filteredFindings.length}</span> 项）
                </h3>
                {!unlocked && lockedCount > 0 && (
                  <span className="text-[12px] text-[var(--amber)]">
                    免费验货已明文展示前 {FREE_VISIBLE_FINDINGS} 项 · 其余{" "}
                    {lockedCount} 项待解锁
                  </span>
                )}
              </div>

              {filteredFindings.length === 0 ? (
                <div className="border-y border-[var(--rule)] bg-[var(--jade-soft)]/50 px-6 py-12 text-center">
                  <div className="seal-stamp text-[var(--jade)]">
                    <div className="seal-stamp-inner text-[13px]">安全通过</div>
                  </div>
                  <p className="font-display mt-4 text-[18px] font-medium text-[var(--ink)]">
                    该维度未检出明显废标硬伤！
                  </p>
                  <p className="mt-1 text-[13px] text-[var(--ink-2)]">
                    建议封标前同步复核签字盖章页、纸质/电子加密封装要求与截止上传时间。
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--rule)] border-y border-[var(--rule-strong)]">
                  {visibleFindings.map((item, idx) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-1 gap-4 py-6 md:grid-cols-12"
                    >
                      {/* 左 3 栏：条文序号 + 级别 + 精确定位 */}
                      <div className="md:col-span-3">
                        <div className="flex items-center gap-2.5">
                          <span className="font-data text-[13px] font-bold text-[var(--ink-3)]">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[12px] font-medium ${
                              item.severity === "fatal"
                                ? "text-[var(--seal)]"
                                : "text-[var(--amber)]"
                            }`}
                          >
                            {item.severity === "fatal" ? (
                              <AlertOctagon className="h-3.5 w-3.5" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            )}
                            {item.severity === "fatal" ? "致命废标雷" : "高危提醒"}
                          </span>
                        </div>
                        <div className="font-data mt-2 text-[11px] leading-relaxed text-[var(--ink-2)]">
                          定位：{item.location}
                        </div>
                        {item.autoCleanable && (
                          <div className="mt-2 inline-block border border-[var(--jade-border)] bg-[var(--jade-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--jade)]">
                            支持一键自动抹除
                          </div>
                        )}
                      </div>

                      {/* 右 9 栏：标题 + 等宽实测证据 + 原因与建议 */}
                      <div className="space-y-2.5 md:col-span-9">
                        <h4 className="font-display text-[17px] font-medium text-[var(--ink)]">
                          {item.title}
                        </h4>
                        <div className="font-data border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-2.5 text-[12px] break-all text-[var(--ink)]">
                          <span className="font-sans text-[var(--ink-3)]">
                            实测证据：
                          </span>
                          {item.evidence}
                        </div>
                        <p className="text-[13px] leading-relaxed text-[var(--ink-2)]">
                          <strong className="font-medium text-[var(--ink)]">
                            废标原因：
                          </strong>
                          {item.detail}
                        </p>
                        <p className="text-[13px] leading-relaxed text-[var(--jade)]">
                          <strong className="font-medium">处理建议：</strong>
                          {item.suggestion}
                        </p>
                      </div>
                    </div>
                  ))}

                  {/* 第 3 条起的宣纸雾化付费锁屏区 */}
                  {!unlocked && lockedCount > 0 && (
                    <div className="relative overflow-hidden bg-[var(--paper)]/70 px-6 py-12">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none select-none space-y-4 opacity-35 blur-[5px]"
                      >
                        {filteredFindings
                          .slice(FREE_VISIBLE_FINDINGS, FREE_VISIBLE_FINDINGS + 3)
                          .map((item, i) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between border-b border-[var(--rule)] pb-3 text-[13px]"
                            >
                              <span className="font-data">
                                {String(FREE_VISIBLE_FINDINGS + i + 1).padStart(
                                  2,
                                  "0"
                                )}{" "}
                                · {item.category} 高危废标定位已锁定
                              </span>
                              <span>原文与整改建议解锁可见</span>
                            </div>
                          ))}
                      </div>

                      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[var(--sheet)]/30 via-[var(--sheet)]/90 to-[var(--sheet)] p-4">
                        <div className="folio-frame max-w-md p-6 text-center shadow-[0_14px_40px_rgba(23,22,20,0.12)]">
                          <h4 className="font-display text-[20px] font-medium text-[var(--ink)]">
                            还有{" "}
                            <span className="font-data text-[var(--seal)]">
                              {lockedCount}
                            </span>{" "}
                            处高危隐患待展开
                          </h4>
                          <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-2)]">
                            单次{" "}
                            <strong className="font-data text-[var(--ink)]">
                              ¥19.9
                            </strong>
                            ，立即查看全部精确页码与证据、下载 Excel 核对清单，并一键导出抹平底层暗雷的清白版交标文件。
                          </p>
                          <button
                            type="button"
                            onClick={() => setShowUnlockModal(true)}
                            className="btn-ink mt-5 inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-[13px] font-medium"
                          >
                            <Lock className="h-4 w-4" />
                            <span>¥19.9 立即扫码解锁全量报告 & 清白导出</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2E. 招标「★ 星号 / 否决条款」响应核对矩阵 */}
            {report.starClauses.length > 0 && (
              <div className="mt-12">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
                  <h3 className="font-display text-[20px] font-medium text-[var(--ink)]">
                    招标文件「★ 星号 / 否决条款」响应核对矩阵
                  </h3>
                  <span className="font-data text-[12px] text-[var(--ink-3)]">
                    共抽出 {report.starClauses.length} 条一票否决红线条款
                  </span>
                </div>
                <div className="overflow-x-auto border-y border-[var(--rule-strong)]">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-2)]">
                      <tr>
                        <th className="px-4 py-3 font-medium">#</th>
                        <th className="px-4 py-3 font-medium">核验状态</th>
                        <th className="px-4 py-3 font-medium">招标红线原文与出处</th>
                        <th className="px-4 py-3 font-medium">投标文件对应定位</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--rule)]">
                      {(unlocked
                        ? report.starClauses
                        : report.starClauses.slice(0, 2)
                      ).map((clause) => (
                        <tr key={clause.index}>
                          <td className="font-data px-4 py-3.5 text-[var(--ink-3)]">
                            {String(clause.index).padStart(2, "0")}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`font-medium ${
                                clause.status === "matched"
                                  ? "text-[var(--jade)]"
                                  : clause.status === "partial"
                                    ? "text-[var(--amber)]"
                                    : "text-[var(--seal)]"
                              }`}
                            >
                              {clause.status === "matched"
                                ? "已检出响应"
                                : clause.status === "partial"
                                  ? "部分命中"
                                  : clause.status === "negative_deviation"
                                    ? "疑似负偏离"
                                    : "未检出响应"}
                            </span>
                          </td>
                          <td className="max-w-md px-4 py-3.5 text-[var(--ink)]">
                            <div>{clause.clauseText}</div>
                            <div className="font-data mt-1 text-[11px] text-[var(--ink-3)]">
                              {clause.sourceLocation} · 关键词：
                              {clause.keywords.join(" / ")}
                            </div>
                          </td>
                          <td className="max-w-sm px-4 py-3.5 text-[var(--ink-2)]">
                            <div className="font-medium text-[var(--ink)]">
                              {clause.matchedLocation || "未检索到对应段落"}
                            </div>
                            <div className="mt-0.5 text-[11px]">{clause.note}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!unlocked && report.starClauses.length > 2 && (
                  <div className="border-b border-[var(--rule)] bg-[var(--paper)]/60 py-3 text-center text-[12px] text-[var(--ink-2)]">
                    另有 {report.starClauses.length - 2} 条星号条款核对结果，
                    <button
                      type="button"
                      onClick={() => setShowUnlockModal(true)}
                      className="link-editorial font-medium text-[var(--ink)]"
                    >
                      解锁查看全表并导出 Excel 勾销单
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 2F. 双标书纯本地防雷同查重面板 */}
            {report.similaritySummary && (
              <div className="mt-12">
                <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--rule-strong)] pb-4">
                  <div>
                    <h3 className="font-display text-[20px] font-medium text-[var(--ink)]">
                      双标书纯本地防雷同与串标指纹比对
                    </h3>
                    <p className="mt-0.5 text-[12px] text-[var(--ink-3)]">
                      参考文件：{report.similaritySummary.referenceFileName}（已过滤法定通用套话）
                    </p>
                  </div>
                  <div className="font-data text-[18px] font-bold text-[var(--ink)]">
                    有效正文重合率：{report.similaritySummary.overallRate}%
                  </div>
                </div>

                {report.similaritySummary.metadataCollisionReasons.length > 0 && (
                  <div className="mt-4 border border-[var(--seal)] bg-[var(--seal-soft)] px-4 py-3 text-[12px] text-[var(--seal)]">
                    <strong className="font-medium">底层作者指纹撞车：</strong>
                    {report.similaritySummary.metadataCollisionReasons.join("；")}
                  </div>
                )}

                <div className="mt-4 divide-y divide-[var(--rule)] border-b border-[var(--rule)]">
                  {report.similaritySummary.topPairs.length === 0 ? (
                    <p className="py-4 text-[13px] text-[var(--jade)]">
                      未发现 45% 以上高重合实质段落，两份标书正文雷同风险较低。
                    </p>
                  ) : (
                    (unlocked
                      ? report.similaritySummary.topPairs
                      : report.similaritySummary.topPairs.slice(0, 2)
                    ).map((pair, idx) => (
                      <div key={idx} className="py-4 text-[12px]">
                        <div className="flex items-center justify-between font-medium text-[var(--ink)]">
                          <span>
                            重合段 {String(idx + 1).padStart(2, "0")}（
                            {pair.primaryLocation} ↔ {pair.referenceLocation}）
                          </span>
                          <span className="font-data font-bold text-[var(--seal)]">
                            重合度 {Math.round(pair.similarity * 100)}%
                          </span>
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="border border-[var(--rule)] bg-[var(--paper)] p-3 text-[var(--ink-2)]">
                            <div className="font-data mb-1 text-[10px] text-[var(--ink-3)]">
                              本标书原文
                            </div>
                            {pair.primaryText}
                          </div>
                          <div className="border border-[var(--rule)] bg-[var(--paper)] p-3 text-[var(--ink-2)]">
                            <div className="font-data mb-1 text-[10px] text-[var(--ink-3)]">
                              参考标书原文
                            </div>
                            {pair.referenceText}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <UnlockModal
        open={showUnlockModal}
        onClose={() => setShowUnlockModal(false)}
        onUnlocked={handleUnlockSuccess}
        fatalCount={report?.counts.fatal || 0}
        warningCount={report?.counts.warning || 0}
        autoCleanableCount={report?.counts.autoCleanable || 0}
      />
    </>
  );
}
