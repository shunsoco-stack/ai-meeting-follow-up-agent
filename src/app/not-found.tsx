import Link from "next/link";

export default function NotFound() {
  return (
    <main className="route-state">
      <div className="route-state__mark" aria-hidden="true">404</div>
      <h1>ページが見つかりません</h1>
      <p>Follow-up Dashboardへ戻って、会議後のActionを確認できます。</p>
      <Link className="button button--primary" href="/?view=dashboard">
        Dashboardへ戻る
      </Link>
    </main>
  );
}
