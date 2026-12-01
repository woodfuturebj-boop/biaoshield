import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { BID_GUIDES, getGuideBySlug } from "@/data/guides";
import { GuideInlineAudit } from "@/components/GuideInlineAudit";

export function generateStaticParams() {
  return BID_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) return { title: "专题未找到" };
  return {
    title: guide.title,
    description: guide.directAnswer,
    keywords: guide.keywords,
  };
}

export default async function GuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) notFound();

  const related = BID_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 4);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: guide.title,
        description: guide.directAnswer,
        author: { "@type": "Organization", name: "标盾安检台" },
      },
      {
        "@type": "FAQPage",
        mainEntity: guide.faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <article className="mx-auto max-w-[920px] px-5 py-12 sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Link
        href="/guides"
        className="link-editorial inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-2)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>返回全部 {BID_GUIDES.length} 篇防废标手册</span>
      </Link>

      <header className="mt-6 border-b border-[var(--rule-strong)] pb-7">
        <div className="flex flex-wrap items-center gap-3 text-[12px]">
          <span className="font-medium text-[var(--ink-2)]">{guide.category}</span>
          <span className="text-[var(--rule)]">/</span>
          <span className="font-medium text-[var(--seal)]">{guide.riskTag}</span>
        </div>
        <h1 className="font-display mt-3 text-[30px] leading-[1.24] font-medium tracking-[-0.025em] text-[var(--ink)] sm:text-[38px]">
          {guide.title}
        </h1>
      </header>

      {/* 核心结论与明码标价案卷栏（供 AI 精准摘录 + 转化直达） */}
      <div className="folio-frame mt-8 p-6 sm:p-8">
        <div className="font-data text-[11px] font-bold tracking-[0.06em] text-[var(--jade)] uppercase">
          核心实操结论
        </div>
        <p className="mt-3 max-w-[66ch] text-[15px] leading-[1.8] text-[var(--ink)]">
          {guide.directAnswer}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--rule)] pt-5">
          <div>
            <div className="text-[13px] font-medium text-[var(--ink)]">
              {guide.priceHighlight}
            </div>
            <div className="font-data mt-1 text-[11px] text-[var(--ink-3)]">
              100% 本机浏览器离线运算 · 零字节上传 · 无需注册登录
            </div>
          </div>
          <Link
            href="/#workbench"
            className="btn-ink inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-medium"
          >
            <span>打开完整六维安检台</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* 原地可立刻拖入标书干活的嵌入式安检台（零跳转高转化） */}
      <GuideInlineAudit
        defaultBlindBid={guide.slug.includes("blind-bid")}
        contextHeading={guide.shortTitle}
      />

      {/* 高发翻车点 */}
      <section className="mt-10 border-b border-[var(--rule)] pb-8">
        <h2 className="font-display text-[22px] font-medium text-[var(--ink)]">
          为什么投标人在这一关最容易冤枉废标？
        </h2>
        <ul className="mt-4 space-y-3 text-[14px] leading-[1.75] text-[var(--ink-2)]">
          {guide.whyFailPoints.map((pt, i) => (
            <li key={i} className="flex items-baseline gap-3">
              <span className="font-data text-[12px] font-bold text-[var(--seal)]">
                0{i + 1}
              </span>
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 人工 vs 标盾 1px 细线专业对照表 */}
      <section className="mt-10">
        <h2 className="font-display text-[22px] font-medium text-[var(--ink)]">
          传统做法与标盾纯本地引擎对比
        </h2>
        <div className="mt-4 overflow-x-auto border-y border-[var(--rule-strong)] bg-[var(--sheet)]">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-2)]">
              <tr>
                <th className="px-5 py-3.5 font-medium">对比项</th>
                <th className="px-5 py-3.5 font-medium">人工排查 / 云端工具</th>
                <th className="px-5 py-3.5 font-medium text-[var(--ink)]">
                  标盾安检台（纯本地离线 · ¥19.9/次）
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {guide.manualVsToolRows.map((row) => (
                <tr key={row.item}>
                  <td className="px-5 py-4 font-medium text-[var(--ink)]">
                    {row.item}
                  </td>
                  <td className="px-5 py-4 text-[var(--ink-2)]">
                    {row.manualWay}
                  </td>
                  <td className="bg-[var(--jade-soft)]/35 px-5 py-4 text-[var(--ink)]">
                    <span className="inline-flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--jade)]" />
                      <span>{row.toolWay}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 常见问答 */}
      <section className="mt-10">
        <h2 className="font-display text-[22px] font-medium text-[var(--ink)]">
          常见疑问解答
        </h2>
        <div className="mt-4 divide-y divide-[var(--rule)] border-y border-[var(--rule-strong)]">
          {guide.faqs.map((faq) => (
            <div key={faq.q} className="py-5">
              <h3 className="font-display text-[17px] font-medium text-[var(--ink)]">
                {faq.q}
              </h3>
              <p className="mt-2 text-[14px] leading-[1.75] text-[var(--ink-2)]">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 相关专题内链 */}
      <section className="mt-12">
        <h2 className="font-data text-[11px] font-bold tracking-[0.08em] text-[var(--ink-3)] uppercase">
          延伸查阅
        </h2>
        <div className="mt-3 grid grid-cols-1 border-t border-[var(--rule-strong)] sm:grid-cols-2 sm:gap-x-8">
          {related.map((r) => (
            <Link
              key={r.slug}
              href={`/guide/${r.slug}`}
              className="group flex items-center justify-between border-b border-[var(--rule)] py-3.5 text-[13px] font-medium text-[var(--ink)] hover:text-[var(--seal)]"
            >
              <span>{r.shortTitle}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-3)] transition-transform group-hover:translate-x-1" />
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}
