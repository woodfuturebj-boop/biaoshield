import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AuditWorkbench } from "@/components/AuditWorkbench";
import { BID_GUIDES } from "@/data/guides";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://woodfuturebj-boop.github.io/biaoshield";

const HOME_FAQS = [
  {
    q: "把机密标书拖进标盾安检台，真的一个字都不会上传到服务器吗？",
    a: "100% 不上传。标盾把 Word、PDF 与 Excel 解析、算术复核及底层脱敏改写代码全部放在您自己的浏览器里本地执行，服务器不接收文件任何字节。您可以在打开本页后直接拔掉网线或断开 Wi-Fi，再拖入标书测试，顶栏会亮起松石绿「已物理断网」提示，扫描与脱敏依然照常完成。",
  },
  {
    q: "豆包、DeepSeek 等聊天框也能看文档，为什么封标前还要用标盾？",
    a: "大语言模型聊天框有三条硬伤无法替代：① 必须把机密标书上传到对方云端；② 看不到也删不掉 Word/PDF 底层藏着的作者名、建档公司、未清理修订、内部批注、隐藏文字与图片拍摄信息，更没法导出一份洗干净的新文件直接交标；③ 面对上百页报价表容易发生上下文截断和算术幻觉。标盾采用纯确定性程序，报价复核精确到 0.01 元。",
  },
  {
    q: "收费透明吗？需要注册企业账号或者加销售微信报价吗？",
    a: "全站明码标价、免注册、零销售骚扰。任何标书都可以免费先查安全总分、六大维度红绿灯统计以及前 2 处最致命的真实雷区；确认查得准、需要展开全量定位、下载 Excel 核对表并一键导出清白版交标文件时，单次 19.9 元（常年做标书可选 49 元/30天不限次），扫码自动解锁。",
  },
  {
    q: "什么时候执行「一键清白脱敏」最合适？会破坏 CA 电子签章吗？",
    a: "请在「全文定稿排版完成之后、加盖 CA 电子签章之前」导出清白脱敏版新文件，再对干净的新文件执行最终 CA 签章与上传，避免改写底层结构影响已加盖的数字签名校验。",
  },
];

const AUDIT_SPECS = [
  {
    code: "01",
    title: "底层暗雷透视与一键无痕清白导出",
    desc: "直击电子清标查串标与暗标泄密头号杀手。自动扒出隐藏作者、最后修改人、建档公司、OA 自定义标签、未接受修订、内部批注、隐藏文字与图片拍摄指纹，1 秒无损洗净并重新打包导出干净新文件。",
    target: "core.xml · app.xml · comments · EXIF · PDF XMP",
  },
  {
    code: "02",
    title: "大小写金额与报价表零误差算术复核",
    desc: "摒弃大模型算术幻觉，全程使用整数「分」确定性运算。揪出大小写差 1 分钱、混用简体汉字、漏写「整」字、投标函与开标一览表前后总价矛盾，以及报价表横向乘法与纵向加总错漏。",
    target: "财政部 87 号令 · 精确至 0.01 元",
  },
  {
    code: "03",
    title: "暗标零泄密与套老模板张冠李戴抓鬼",
    desc: "穿透正文、表格、全部分节页眉页脚与文本框。开启暗标模式即严查我司名称、手机号与信用代码泄露；同时自动扫出残留旧招标编号、上家老项目词以及 [此处填写] / XXX公司 等低级占位符。",
    target: "body · header*.xml · footer*.xml · textbox",
  },
  {
    code: "04",
    title: "招标「★」星号一票否决条款响应核对",
    desc: "附加招标文件后，5 秒抽齐所有带 ★ / ▲ 与「否决投标」「无效投标」字样的红线条款，自动在投标文件中检索响应位置并标红疑似漏响应或出现「暂缺/负偏离」的一票否决项。",
    target: "★ / ▲ / 实质性响应矩阵 · 导出 Excel 勾销单",
  },
  {
    code: "05",
    title: "双标书纯本地防雷同与串标指纹碰撞",
    desc: "附加历史老标书或参考标书，自动排除政府采购法定通用套话后 3 秒算出有效正文重合率，高亮重合段落，并交叉比对两份文件的底层作者与公司指纹是否撞车。",
    target: "N-gram 本地指纹 · 法定套话白名单过滤",
  },
  {
    code: "06",
    title: "资质有效期与旧年份落款逻辑自检",
    desc: "自动抽取全文营业执照、资质证书、法代授权委托书的「有效期至」日期，对照设定开标日第一时间标红过期证件，同时揪出套老模板忘记改年的旧落款日期。",
    target: "开标日自动比对 · 资格审查第一关防淘汰",
  },
];

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: "标盾安检台（BiaoShield）",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Windows, macOS, Web Browser (100% Local Offline)",
        url: SITE_URL,
        description:
          "投标文件封标前纯本地防废标安检与元数据一键脱敏工具。文件100%在用户浏览器本地运算绝不上传，支持Word/PDF底层作者修订EXIF清理、大小写金额与报价表算术复核、暗标防泄密、招标★星号条款响应核对与双标书本地查重。",
        offers: [
          {
            "@type": "Offer",
            name: "单次全量安检与一键清白脱敏导出",
            price: "19.90",
            priceCurrency: "CNY",
            availability: "https://schema.org/InStock",
          },
          {
            "@type": "Offer",
            name: "30天不限次标书手畅用卡",
            price: "49.00",
            priceCurrency: "CNY",
            availability: "https://schema.org/InStock",
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: HOME_FAQS.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: f.a,
          },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* 首屏 + 活态案卷工作台 + 实时鉴证结果单 */}
      <AuditWorkbench />

      {/* Section 2: 瑞士报刊级 1px 细墨线「六维检测细则」（彻底告别 6 格 AI 图标卡片） */}
      <section
        id="capabilities"
        className="no-print border-b border-[var(--rule)] py-16 lg:py-20"
      >
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-6 pb-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="font-display text-[30px] leading-[1.2] font-medium tracking-[-0.025em] text-[var(--ink)] sm:text-[36px]">
                六维穿透细则
              </h2>
            </div>
            <div className="lg:col-span-7 lg:pt-2">
              <p className="max-w-[58ch] text-[15px] leading-relaxed text-[var(--ink-2)]">
                每一项均围绕政府采购《财政部 87 号令》与各地公共资源交易中心电子清标真实规则编写，纯确定性代码本机执行，绝不靠概率猜测敷衍。
              </p>
            </div>
          </div>

          <div className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule-strong)]">
            {AUDIT_SPECS.map((spec) => (
              <div
                key={spec.code}
                className="grid grid-cols-1 gap-4 py-6 transition-colors hover:bg-[var(--sheet)]/60 lg:grid-cols-12 lg:items-baseline lg:px-2"
              >
                <div className="flex items-baseline gap-4 lg:col-span-4">
                  <span className="font-data text-[13px] font-bold text-[var(--seal)]">
                    {spec.code}
                  </span>
                  <h3 className="font-display text-[19px] font-medium text-[var(--ink)]">
                    {spec.title}
                  </h3>
                </div>
                <p className="text-[14px] leading-[1.7] text-[var(--ink-2)] lg:col-span-5">
                  {spec.desc}
                </p>
                <div className="font-data text-[11px] leading-relaxed text-[var(--ink-3)] lg:col-span-3 lg:text-right">
                  {spec.target}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: 明码标价收费价目单（档案三列竖线表 + 中列深墨反差块） */}
      <section
        id="pricing"
        className="no-print border-b border-[var(--rule)] bg-[var(--sheet)] py-16 lg:py-20"
      >
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-6 pb-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="font-display text-[30px] leading-[1.2] font-medium tracking-[-0.025em] text-[var(--ink)] sm:text-[36px]">
                明码标价，先验后付
              </h2>
            </div>
            <div className="lg:col-span-7 lg:pt-2">
              <p className="max-w-[58ch] text-[15px] leading-relaxed text-[var(--ink-2)]">
                拒绝传统标书软件“加销售微信谈年费”的黑盒套路。先免费查出真实雷区立住信任，确认省事保平安再扫码解锁，无人值守秒级放行。
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 border border-[var(--rule-strong)] md:grid-cols-3">
            {/* 档位 1：免费验货 */}
            <div className="flex flex-col justify-between bg-[var(--paper)]/55 p-8">
              <div>
                <div className="font-data text-[11px] tracking-[0.06em] text-[var(--ink-3)] uppercase">
                  FREE INSPECTION
                </div>
                <h3 className="font-display mt-2 text-[22px] font-medium text-[var(--ink)]">
                  免费体检验货
                </h3>
                <div className="font-data mt-5 text-[40px] leading-none font-bold text-[var(--ink)]">
                  ¥0
                </div>
                <p className="mt-4 text-[13px] leading-relaxed text-[var(--ink-2)]">
                  免注册直接拖入标书，3 秒查看安全总分、六大维度红绿灯数量，并免费明文展示前 2 处最致命真实废标隐患。
                </p>
              </div>
              <a
                href="#workbench"
                className="btn-outline mt-8 block py-2.5 text-center text-[13px] font-medium"
              >
                拖入标书免费验货
              </a>
            </div>

            {/* 档位 2：主推反差墨黑列 */}
            <div className="flex flex-col justify-between border-y border-[var(--rule-strong)] bg-[var(--ink)] p-8 text-[var(--paper)] md:border-x md:border-y-0">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-data text-[11px] tracking-[0.06em] text-[#a6a094] uppercase">
                    SINGLE SEAL PASS
                  </span>
                  <span className="border border-[var(--seal)] bg-[var(--seal)] px-2 py-0.5 text-[11px] font-medium text-white">
                    封标应急首选
                  </span>
                </div>
                <h3 className="font-display mt-2 text-[22px] font-medium">
                  单次封标全解锁
                </h3>
                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-data text-[40px] leading-none font-bold">
                    ¥19.9
                  </span>
                  <span className="text-[13px] text-[#aba599]">/ 本次</span>
                </div>
                <ul className="mt-5 space-y-2.5 text-[13px] text-[#dad5ca]">
                  <li>· 展开全部废标隐患精确页码与实测原文</li>
                  <li>· 一键无痕导出清白脱敏版 .docx / .pdf</li>
                  <li>· 导出《全量隐患与星号条款勾销表.xlsx》</li>
                  <li>· 导出后可无限次拖回安检台复验暗雷归零</li>
                </ul>
              </div>
              <a
                href="#workbench"
                className="btn-seal mt-8 block py-3 text-center text-[13px] font-medium"
              >
                先验出雷区再按次解锁
              </a>
            </div>

            {/* 档位 3：30 天畅用 */}
            <div className="flex flex-col justify-between bg-[var(--sheet)] p-8">
              <div>
                <div className="font-data text-[11px] tracking-[0.06em] text-[var(--jade)] uppercase">
                  30-DAY UNLIMITED
                </div>
                <h3 className="font-display mt-2 text-[22px] font-medium text-[var(--ink)]">
                  30 天不限次畅用卡
                </h3>
                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-data text-[40px] leading-none font-bold text-[var(--ink)]">
                    ¥49.0
                  </span>
                  <span className="text-[13px] text-[var(--ink-3)]">/ 30 天</span>
                </div>
                <p className="mt-4 text-[13px] leading-relaxed text-[var(--ink-2)]">
                  适合常年高频编标的商务专员、工程预算员与标书工作室。30 天内本机浏览器不限标书份数，反复修改反复验。
                </p>
              </div>
              <a
                href="#workbench"
                className="btn-outline mt-8 block py-2.5 text-center text-[13px] font-medium"
              >
                安检完成后在收银台选用
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: 高频废标排查手册目录（简洁两栏出版物索引，喂给搜索引擎与 AI） */}
      <section className="no-print border-b border-[var(--rule)] py-16">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-8">
            <div>
              <h2 className="font-display text-[28px] font-medium tracking-[-0.02em] text-[var(--ink)] sm:text-[34px]">
                高频废标排查实战目录
              </h2>
              <p className="mt-1.5 text-[14px] text-[var(--ink-2)]">
                针对电子清标、暗标评审、报价算术复核与星号条款整理的 {BID_GUIDES.length} 篇专项实操方案
              </p>
            </div>
            <Link
              href="/guides"
              className="link-editorial inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink)]"
            >
              <span>查阅全部 {BID_GUIDES.length} 篇专题手册</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 border-t border-[var(--rule-strong)] md:grid-cols-2 md:gap-x-10">
            {BID_GUIDES.slice(0, 8).map((g, idx) => (
              <Link
                key={g.slug}
                href={`/guide/${g.slug}`}
                className="group flex items-baseline justify-between gap-4 border-b border-[var(--rule)] py-4 transition-colors hover:bg-[var(--sheet)]/70"
              >
                <div className="flex min-w-0 items-baseline gap-3.5">
                  <span className="font-data text-[11px] text-[var(--ink-3)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium text-[var(--ink)] group-hover:text-[var(--seal)]">
                      {g.shortTitle}
                    </div>
                    <div className="mt-0.5 truncate text-[12px] text-[var(--ink-3)]">
                      {g.category} · {g.priceHighlight}
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-3)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--ink)]" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Section 5: 常见疑虑直白解答（左 4 栏固定标题 + 右 8 栏细线列表） */}
      <section className="no-print py-16">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="font-display text-[28px] leading-[1.2] font-medium tracking-[-0.02em] text-[var(--ink)] sm:text-[34px]">
                投标人最关心的四个问题
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-[var(--ink-2)]">
                每一条都按底层真实逻辑如实作答，不玩文字游戏。
              </p>
            </div>
            <div className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule-strong)] lg:col-span-8">
              {HOME_FAQS.map((faq) => (
                <div key={faq.q} className="py-6">
                  <h3 className="font-display text-[18px] font-medium text-[var(--ink)]">
                    {faq.q}
                  </h3>
                  <p className="mt-2.5 max-w-[68ch] text-[14px] leading-[1.75] text-[var(--ink-2)]">
                    {faq.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
