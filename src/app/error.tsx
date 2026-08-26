"use client";

import { RotateCcw } from "lucide-react";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="route-state">
      <div className="route-state__mark route-state__mark--alert" aria-hidden="true">!</div>
      <h1>画面を読み込めませんでした</h1>
      <p>データは変更されていません。もう一度お試しください。</p>
      <button className="button button--primary" type="button" onClick={reset}>
        <RotateCcw size={16} aria-hidden="true" />
        再読み込み
      </button>
    </main>
  );
}
