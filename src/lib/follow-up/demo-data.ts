import { analyzeMeeting, buildActivityLog, DEMO_AS_OF_DATE } from "./engine";
import type { MeetingInput, MeetingRecord } from "./types";

function withDependencies(
  meeting: MeetingRecord,
  dependencyIndexes: Readonly<Record<number, readonly number[]>>,
): MeetingRecord {
  const actionIds = meeting.actionItems.map((action) => action.id);
  const actionItems = meeting.actionItems.map((action, index) => ({
    ...action,
    source: action.source.map((source) => ({ ...source })),
    missingInformation: action.missingInformation.map((missing) => ({ ...missing })),
    dependsOnActionIds: (dependencyIndexes[index + 1] ?? []).map((dependencyIndex) => {
      const dependencyId = actionIds[dependencyIndex - 1];
      if (!dependencyId) {
        throw new Error(`Demo Actionの依存Indexが不正です: ${dependencyIndex}`);
      }
      return dependencyId;
    }),
  }));
  const linked: MeetingRecord = { ...meeting, actionItems, activityLog: [] };
  return { ...linked, activityLog: buildActivityLog(linked, DEMO_AS_OF_DATE) };
}

const developmentStandupInput: MeetingInput = {
  id: "development-standup",
  title: "開発定例",
  heldAt: "2026-08-25T10:00:00+09:00",
  participants: ["田中（PM）", "佐藤（Backend）", "高橋（Platform）", "鈴木（SRE）"],
  minutes: [
    "目的: 検索機能の段階リリースに向けた最終確認を行った。",
    "決定事項: 検索APIは段階公開とし、初日は社内ユーザーのみを対象にする。",
    "決定事項: 負荷テストの基準を満たした後に本番公開の可否をHuman Reviewで判断する。",
    "Action: 外部APIベンダーからレート上限の回答を取得する｜担当: 高橋｜期限: 2026-08-25｜状態: Blocked",
    "Action: ステージングで負荷テストを実施する｜担当: 佐藤｜期限: 2026-08-26｜状態: 進行中",
    "Action: リリース判定チェックリストを更新する｜担当: 田中｜期限: 2026-08-28｜状態: 未着手",
  ].join("\n"),
  notes: [
    "ベンダー回答がないと負荷条件を確定できない。",
    "Action: 本番監視アラートの閾値を確認する｜担当: 鈴木｜期限: 未定｜状態: 未着手",
  ].join("\n"),
};

const salesMeetingInput: MeetingInput = {
  id: "sales-meeting",
  title: "営業会議",
  heldAt: "2026-08-24T14:00:00+09:00",
  participants: ["山本（営業責任者）", "佐々木（AE）", "伊藤（CS）", "森（マーケティング）"],
  minutes: [
    "決定事項: 北斗商事には全社導入ではなく3部署の有償Pilotを提案する。",
    "決定事項: 値引きではなく導入支援メニューを追加して提案価値を高める。",
    "Action: 北斗商事へPilot条件の確認メール案を作成する｜担当: 山本｜期限: 2026-08-25｜状態: 進行中",
    "Action: 導入支援メニューを反映した提案書を更新する｜担当: 佐々木｜期限: 2026-08-27｜状態: 未着手",
  ].join("\n"),
  notes: [
    "Action: 類似業界の導入事例を1ページにまとめる｜担当: 未定｜期限: 2026-09-01｜状態: 未着手",
    "競合比較資料の作成を進める",
  ].join("\n"),
};

const projectProgressInput: MeetingInput = {
  id: "project-progress",
  title: "プロジェクト進捗会議",
  heldAt: "2026-08-26T16:00:00+09:00",
  participants: ["中村（Project Owner）", "小林（PM）", "斎藤（移行Lead）", "加藤（業務Lead）"],
  minutes: [
    "決定事項: Phase 2開始条件はデータ移行Dry Runと業務受入テストの両方の完了とする。",
    "決定事項: 現行システムの停止日は次回会議で最終承認する。",
    "Action: 結合テスト結果を承認記録へ添付する｜担当: 小林｜期限: 2026-08-25｜状態: 完了",
    "Action: 移行ベンダーから欠損データの再抽出を受領する｜担当: 斎藤｜期限: 2026-08-27｜状態: Blocked",
    "Action: データ移行Dry Runを再実施する｜担当: 斎藤｜期限: 2026-08-31｜状態: 未着手",
    "Action: 業務受入テストの確認会を実施する｜担当: 加藤｜期限: 2026-08-29｜状態: 進行中",
  ].join("\n"),
  notes: [
    "欠損データの再抽出時刻はベンダーから未回答。",
    "Action: Steering Committee向け進捗資料を作成する｜期限: 2026-09-02｜状態: 未着手",
  ].join("\n"),
};

export const DEVELOPMENT_STANDUP = withDependencies(
  analyzeMeeting(developmentStandupInput, DEMO_AS_OF_DATE),
  { 2: [1], 3: [2] },
);

export const SALES_MEETING = withDependencies(
  analyzeMeeting(salesMeetingInput, DEMO_AS_OF_DATE),
  { 2: [1] },
);

export const PROJECT_PROGRESS_MEETING = withDependencies(
  analyzeMeeting(projectProgressInput, DEMO_AS_OF_DATE),
  { 3: [2] },
);

export const DEMO_MEETINGS: readonly MeetingRecord[] = [
  DEVELOPMENT_STANDUP,
  SALES_MEETING,
  PROJECT_PROGRESS_MEETING,
];

function cloneMeeting(meeting: MeetingRecord): MeetingRecord {
  return {
    ...meeting,
    participants: [...meeting.participants],
    decisions: meeting.decisions.map((decision) => ({
      ...decision,
      source: decision.source.map((source) => ({ ...source })),
    })),
    actionItems: meeting.actionItems.map((action) => ({
      ...action,
      source: action.source.map((source) => ({ ...source })),
      missingInformation: action.missingInformation.map((missing) => ({ ...missing })),
      dependsOnActionIds: [...action.dependsOnActionIds],
    })),
    activityLog: meeting.activityLog.map((activity) => ({ ...activity })),
  };
}

export function getDemoMeetings(): MeetingRecord[] {
  return DEMO_MEETINGS.map(cloneMeeting);
}
