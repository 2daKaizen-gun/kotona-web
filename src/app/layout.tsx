import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import DemoBanner from "@/components/DemoBanner";
import SiteNav from "@/components/SiteNav";
import { DEMO_MODE } from "@/lib/demo-mode";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "KOTONA", template: "%s · KOTONA" },
  description: "비즈니스 일본어의 本音과 建前을 읽어내고, 정중도 점수와 상황별 답장을 제안합니다.",
};

// globals.css 의 --background 와 같은 값
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg
                     focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:text-background"
        >
          본문으로 건너뛰기
        </a>
        {DEMO_MODE && <DemoBanner />}
        <SiteNav />
        {children}
        <footer className="site-frame mx-auto mt-auto w-full max-w-3xl px-6 pb-10">
          <div className="border-t border-black/10 pt-6 text-xs opacity-40 dark:border-white/15">
            분석 엔진: Spring Boot + Gemini (비공개 저장소)
          </div>
        </footer>
      </body>
    </html>
  );
}
