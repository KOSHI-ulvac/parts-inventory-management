import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "全国拠点 部品在庫管理ツール",
  description: "装置修理用部品の全国拠点別の在庫・入出庫・移動依頼を一元管理するポートフォリオ用プロトタイプ。"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ja"><body>{children}</body></html>;
}
