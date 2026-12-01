import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { TopNav } from "@/components/TopNav";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://woodfuturebj-boop.github.io/biaoshield";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default:
      "标盾安检台 — 投标文件封标前纯本地防废标安检与元数据一键脱敏（19.9元/次 · 零上传）",
    template: "%s | 标盾安检台",
  },
  description:
    "专为中国政企与工程招投标打造的纯浏览器本机防废标安检台：文件100%不上传服务器（支持拔网线验证）。3秒查出Word/PDF底层作者、修订批注、图片EXIF、报价大小写与表格算术误差、暗标公司名泄露与★星号条款漏响应，19.9元一键导出清白版交标文件。",
  keywords: [
    "标书防废标检查工具",
    "投标文件元数据清除",
    "标书大小写金额核对",
    "报价表算术复核",
    "暗标公司名排查",
    "招标文件星号条款提取",
    "标书本地查重不上传",
    "Word修订批注一键清除",
  ],
  icons: {
    icon: "/favicon.svg",
  },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    siteName: "标盾安检台",
    title: "标盾安检台 — 投标文件封标前纯本地防废标安检台（19.9元/次）",
    description:
      "文件100%留在本机浏览器运算，绝不上传服务器。3秒排查底层作者/修订/EXIF、大小写算术、暗标泄密、★星号条款与防雷同，19.9元一键生成清白版交标文件。",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">
        <a
          href="#workbench"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[var(--ink)] focus:px-4 focus:py-2 focus:text-xs focus:text-[var(--paper)]"
        >
          跳至安检工作台
        </a>
        <TopNav />
        <main>{children}</main>
        <footer className="no-print mt-20 border-t border-[var(--rule-strong)] bg-[var(--ink)] text-[var(--paper)]">
          <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8">
            <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-7 w-7 items-center justify-center bg-[var(--seal)] text-[13px] text-[#fdfcf9]"
                    style={{ fontFamily: "var(--font-serif)" }}
                  >
                    盾
                  </span>
                  <span className="font-display text-[20px] font-medium tracking-[-0.02em]">
                    标盾安检台
                  </span>
                </div>
                <p className="mt-4 max-w-[44ch] text-[13px] leading-relaxed text-[#b7b1a4]">
                  所有 Word、PDF 与 Excel 标书的解包、算术复核、查重与脱敏改写均在您本机浏览器内存中独立完成，服务器不接收文件任何字节。
                </p>
              </div>

              <div className="md:col-span-4">
                <div className="font-data text-[11px] tracking-[0.08em] text-[#8f897c] uppercase">
                  高频防废标专题直达
                </div>
                <ul className="mt-3.5 space-y-2.5 text-[13px] text-[#d9d4c9]">
                  <li>
                    <Link
                      href="/guide/word-metadata-bid-disqualification"
                      className="transition-colors hover:text-white hover:underline"
                    >
                      Word 底层作者与元数据怎么清除防串标？
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/guide/bid-amount-uppercase-check"
                      className="transition-colors hover:text-white hover:underline"
                    >
                      大小写金额不一致会废标吗（87号令核对）？
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/guide/blind-bid-company-name-leak"
                      className="transition-colors hover:text-white hover:underline"
                    >
                      暗标怎么排查隐藏公司名、页眉页脚与作者？
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tools/87-price-fix-simulator"
                      className="transition-colors hover:text-white hover:underline"
                    >
                      87号令报价算术修正与废标模拟器（免费）
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/guides"
                      className="text-[#f0c784] transition-colors hover:text-white"
                    >
                      查阅全部 24 篇防废标实战手册 →
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="md:col-span-3">
                <div className="font-data text-[11px] tracking-[0.08em] text-[#8f897c] uppercase">
                  使用与合规提示
                </div>
                <p className="mt-3.5 text-[12px] leading-relaxed text-[#a8a296]">
                  本系统辅助投标人在封标前自动排查格式、底层痕迹、算术与实质性响应风险。请在加盖 CA 电子签章之前完成脱敏导出，并结合项目招标文件做好人工终审。
                </p>
              </div>
            </div>

            <div className="font-data mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#2d2b27] pt-6 text-[11px] text-[#8a8478]">
              <span>© {new Date().getFullYear()} 标盾安检台（BIAOSHIELD）</span>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="https://ifdian.net/a/biaoshield"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#c8c3b8] underline underline-offset-4 hover:text-white"
                >
                  官方爱发电主页
                </a>
                <span>纯本机离线运行 · 明码标价 ¥19.9 / 次 · 零上传不泄密</span>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
