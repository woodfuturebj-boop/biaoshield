"use client";

import React, { useRef, useState } from "react";
import {
  AlertOctagon,
  Download,
  FileUp,
  Lock,
  RefreshCw,
} from "lucide-react";
import type { AuditReport, ParsedDocument } from "@/types/audit";
import { parseBidBytes, parseBidFile } from "@/lib/parsers";
import { runFullBidAudit } from "@/lib/checkers";
import { buildAuditExcelBytes, cleanBidDocument } from "@/lib/cleaners";
import { generateDemoBidDocxBytes } from "@/lib/sample/sampleBidGenerator";
import { UnlockModal } from "./UnlockModal";

function triggerDownload(bytes: Uint8Array, fileName: string, mimeType: string) {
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

interface GuideInlineAuditProps {
  defaultBlindBid?: boolean;
  contextHeading: string;
}

/**
 * 嵌入全部 16 篇 SEO/GEO 专题落地页的轻量原地安检台：
 * 访客从豆包/DeepSeek/必应点进来后无需跳回首页，原地拖标书 3 秒抓出真雷并当场扫码解锁。
 */
export function GuideInlineAudit({
  defaultBlindBid = false,
  contextHeading,
}: GuideInlineAuditProps) {
  const [bidDoc, setBidDoc] = useState<ParsedDocument | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);
  const [isBlindBid, setIsBlindBid] = useState(defaultBlindBid);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const today = new Date().toISOString().slice(0, 10);

  async function runOnDocument(doc: ParsedDocument, blind: boolean) {
    setBidDoc(doc);
    const res = runFullBidAudit({
      bidDoc: doc,
      config: {
        projectName: "",
        projectCode: "",
        purchaserName: "",
        bidDate: today,
        isBlindBid: blind,
        companyNames: "",
        forbiddenOldWords: "",
      },
    });
    setReport(res);
  }

  async function handleFile(file: File) {
    setErrorMsg("");
    setBusy(true);
    try {
      const parsed = await parseBidFile(file);
      await runOnDocument(parsed, isBlindBid);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "解析失败，请检查文件格式");
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo() {
    setErrorMsg("");
    setBusy(true);
    try {
      const bytes = await generateDemoBidDocxBytes();
      const parsed = await parseBidBytes(
        bytes,
        "投标文件初稿(含8类真实暗雷示例).docx"
      );
      await runOnDocument(parsed, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "生成示例失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleExportClean() {
    if (!bidDoc) return;
    if (!unlocked) {
      setShowUnlock(true);
      return;
    }
    setBusy(true);
    try {
      const cleaned = await cleanBidDocument(bidDoc);
      triggerDownload(cleaned.bytes, cleaned.fileName, cleaned.mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "脱敏导出失败");
    } finally {
      setBusy(false);
    }
  }

  function handleExportExcel() {
    if (!report) return;
    if (!unlocked) {
      setShowUnlock(true);
      return;
    }
    const bytes = buildAuditExcelBytes(report);
    triggerDownload(
      bytes,
      `【标盾防废标核对清单】${report.fileName.replace(/\.(docx|pdf|xlsx)$/i, "")}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
  }

  return (
    <div className="folio-frame mt-8 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] bg-[var(--paper)]/75 px-5 py-3">
        <div className="font-data text-[11px] font-bold tracking-[0.04em] text-[var(--ink)]">
          原地快速安检 · {contextHeading}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[var(--ink-2)]">
          <input
            type="checkbox"
            checked={isBlindBid}
            onChange={(e) => {
              const next = e.target.checked;
              setIsBlindBid(next);
              if (bidDoc) runOnDocument(bidDoc, next);
            }}
            className="h-3.5 w-3.5 accent-[var(--seal)]"
          />
          <span>暗标严查模式</span>
        </label>
      </div>

      <div className="p-5 sm:p-6">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          className="flex flex-wrap items-center justify-between gap-4 border border-dashed border-[var(--rule-strong)] bg-[var(--paper)]/45 p-5"
        >
          <input
            ref={inputRef}
            type="file"
            accept=".docx,.pdf,.xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />
          <div>
            <div className="font-display text-[17px] font-medium text-[var(--ink)]">
              直接把您的 Word / PDF 标书拖到这里，3 秒免费查前 2 处真实雷区
            </div>
            <p className="font-data mt-1 text-[11px] text-[var(--ink-3)]">
              100% 浏览器本机内存解析 · 0 字节上传服务器 · 支持拔网线验证
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="btn-ink inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>选择标书检测</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDemo}
              className="btn-outline px-3.5 py-2 text-[12px] font-medium"
            >
              载入示例标书试看
            </button>
          </div>
        </div>

        {busy && (
          <div className="mt-3 flex items-center gap-2 text-[12px] text-[var(--ink-2)]">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--seal)]" />
            <span>正在本机内存中解包检测...</span>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 flex items-center gap-2 border border-[var(--seal)] bg-[var(--seal-soft)] px-3 py-2 text-[12px] text-[var(--seal)]">
            <AlertOctagon className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {report && (
          <div className="mt-5 border-t border-[var(--rule-strong)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[14px] font-medium text-[var(--ink)]">
                  {report.fileName}
                </div>
                <div className="font-data mt-1 text-[12px] text-[var(--ink-2)]">
                  安全分{" "}
                  <strong className="text-[var(--seal)]">{report.score}</strong>{" "}
                  · 致命废标雷{" "}
                  <strong className="text-[var(--seal)]">
                    {report.counts.fatal}
                  </strong>{" "}
                  · 可一键抹平{" "}
                  <strong className="text-[var(--jade)]">
                    {report.counts.autoCleanable}
                  </strong>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {report.fileType !== "xlsx" && (
                  <button
                    type="button"
                    onClick={handleExportClean}
                    className="btn-seal inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium"
                  >
                    {unlocked ? (
                      <Download className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {unlocked
                        ? `一键导出清白版 .${report.fileType}`
                        : `¥19.9 解锁并导出清白版`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="btn-outline px-3 py-2 text-[12px] font-medium"
                >
                  {unlocked ? "导出 Excel 清单" : "解锁全量清单"}
                </button>
              </div>
            </div>

            <div className="mt-4 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
              {(unlocked ? report.findings : report.findings.slice(0, 2)).map(
                (f, i) => (
                  <div key={f.id} className="py-3 text-[12px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-data font-bold text-[var(--seal)]">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="font-medium text-[var(--ink)]">
                        {f.title}
                      </span>
                      <span className="font-data text-[11px] text-[var(--ink-3)]">
                        （{f.location}）
                      </span>
                    </div>
                    <div className="font-data mt-1 text-[11px] break-all text-[var(--ink-2)]">
                      实测证据：{f.evidence}
                    </div>
                  </div>
                )
              )}
            </div>

            {!unlocked && report.findings.length > 2 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--paper)] px-4 py-3 text-[12px]">
                <span className="text-[var(--ink-2)]">
                  另有{" "}
                  <strong className="font-data text-[var(--seal)]">
                    {report.findings.length - 2}
                  </strong>{" "}
                  处真实废标隐患已锁定具体位置
                </span>
                <button
                  type="button"
                  onClick={() => setShowUnlock(true)}
                  className="btn-ink px-4 py-1.5 text-[12px] font-medium"
                >
                  ¥19.9 立即展开全部并洗净导出
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <UnlockModal
        open={showUnlock}
        onClose={() => setShowUnlock(false)}
        onUnlocked={() => {
          setUnlocked(true);
          setShowUnlock(false);
        }}
        fatalCount={report?.counts.fatal || 0}
        warningCount={report?.counts.warning || 0}
        autoCleanableCount={report?.counts.autoCleanable || 0}
      />
    </div>
  );
}
