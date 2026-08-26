import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://ai-meeting-follow-up-agent.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "AI会議フォローアップエージェント",
  description:
    "会議後のDecision・Action・Owner・Due Dateを根拠付きで整理し、遅延検知、Reminder Draft、次回Agendaまで継続管理するAIエージェント。",
  applicationName: "AI会議フォローアップエージェント",
  alternates: { canonical: "/" },
  keywords: [
    "AIエージェント",
    "会議フォローアップ",
    "Action Item",
    "タスク管理",
    "議事録",
  ],
  authors: [{ name: "shunsoco-stack" }],
  openGraph: {
    title: "AI会議フォローアップエージェント",
    description: "会議を、実行に変える。議事録を作って終わりにしない。",
    type: "website",
    locale: "ja_JP",
    siteName: "AI会議フォローアップエージェント",
  },
  twitter: {
    card: "summary",
    title: "AI会議フォローアップエージェント",
    description: "Meeting → Actions → Ownership → Monitoring → Follow-up",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#11241f",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
