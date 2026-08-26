import { describe, expect, it } from "vitest";

import {
  analyzeBlockedImpact,
  analyzeMeeting,
  buildDashboard,
  completeActionInformation,
  createNextAgendaDraft,
  createReminderDraft,
  DEMO_AS_OF_DATE,
  isActionOverdue,
  updateActionStatus,
} from "./engine";
import {
  DEVELOPMENT_STANDUP,
  getDemoMeetings,
  PROJECT_PROGRESS_MEETING,
  SALES_MEETING,
} from "./demo-data";
import type { MeetingInput } from "./types";

const EXTRACTION_INPUT: MeetingInput = {
  id: "extraction-test",
  title: "抽出テスト会議",
  heldAt: "2026-08-26T11:00:00+09:00",
  participants: ["田中", "佐藤"],
  minutes: [
    "決定事項: 新料金表は9月から適用する。",
    "Action: 新料金表を顧客へ共有する｜担当: 佐藤｜期限: 2026-08-28｜状態: 未着手",
  ].join("\n"),
  notes: "資料作成を進める",
};

describe("meeting follow-up domain", () => {
  it("決定事項とAction Itemを分離し、元行をEvidenceとして保持する", () => {
    const meeting = analyzeMeeting(EXTRACTION_INPUT);

    expect(meeting.decisions).toHaveLength(1);
    expect(meeting.decisions[0]).toMatchObject({
      statement: "新料金表は9月から適用する",
      confidence: "高",
      needsReview: false,
    });
    expect(meeting.decisions[0].source[0]).toEqual({
      source: "議事録",
      line: 1,
      locator: "議事録 1行目",
      quote: "決定事項: 新料金表は9月から適用する。",
    });
    expect(meeting.actionItems.map((action) => action.task)).toEqual([
      "新料金表を顧客へ共有する",
      "資料作成を進める",
    ]);
    expect(meeting.actionItems.some((action) => action.task.includes("適用"))).toBe(false);
  });

  it("時刻付きの議事録でもDecisionとActionの接頭辞を認識する", () => {
    const meeting = analyzeMeeting({
      ...EXTRACTION_INPUT,
      id: "timestamped-test",
      minutes: [
        "[10:12] 決定: 内部βを9月4日に開始する",
        "[10:18] Action: 再現条件を整理する｜担当: 佐藤｜期限: 2026-08-27｜状態: 進行中",
      ].join("\n"),
      notes: "",
    });

    expect(meeting.decisions[0].statement).toBe("内部βを9月4日に開始する");
    expect(meeting.actionItems[0]).toMatchObject({
      task: "再現条件を整理する",
      owner: "佐藤",
      dueDate: "2026-08-27",
      status: "進行中",
    });
    expect(meeting.actionItems[0].source[0].quote).toContain("[10:18]");
  });

  it("根拠にないOwnerとDue Dateを作らず、不足情報として検出する", () => {
    const meeting = analyzeMeeting(EXTRACTION_INPUT);
    const incomplete = meeting.actionItems[1];

    expect(incomplete.owner).toBeNull();
    expect(incomplete.dueDate).toBeNull();
    expect(incomplete.confidence).toBe("低");
    expect(incomplete.needsReview).toBe(true);
    expect(incomplete.missingInformation.map((item) => item.field)).toEqual([
      "Owner",
      "Due Date",
    ]);
    expect(incomplete.source[0]).toMatchObject({
      source: "会議メモ",
      line: 1,
      quote: "資料作成を進める",
    });
  });

  it("Due DateとStatusだけで遅延を判定し、完了済みは遅延にしない", () => {
    const overdue = SALES_MEETING.actionItems[0];
    const completedPastDue = PROJECT_PROGRESS_MEETING.actionItems[0];

    expect(isActionOverdue(overdue, DEMO_AS_OF_DATE)).toBe(true);
    expect(isActionOverdue(completedPastDue, DEMO_AS_OF_DATE)).toBe(false);
  });

  it("未完了Actionを排他的な期限Bucketへ振り分ける", () => {
    const dashboard = buildDashboard(getDemoMeetings(), DEMO_AS_OF_DATE);
    const bucketItems = Object.values(dashboard.buckets).flat();
    const visibleOpenItems = [...bucketItems, ...dashboard.future];
    const ids = visibleOpenItems.map((item) => item.action.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(visibleOpenItems).toHaveLength(dashboard.counts.open);
    expect(dashboard.buckets["期限超過"].length).toBeGreaterThan(0);
    expect(dashboard.buckets["今日"].length).toBeGreaterThan(0);
    expect(dashboard.buckets["期限接近"].length).toBeGreaterThan(0);
    expect(dashboard.buckets["今週"].length).toBeGreaterThan(0);
    expect(dashboard.buckets["未設定"].length).toBeGreaterThan(0);
    expect(
      visibleOpenItems.some((item) => item.action.status === "完了"),
    ).toBe(false);
  });

  it("Blocked Actionの直接・間接影響を示すが、Taskは変更しない", () => {
    const blocker = DEVELOPMENT_STANDUP.actionItems[0];
    const before = JSON.stringify(DEVELOPMENT_STANDUP);
    const impact = analyzeBlockedImpact(DEVELOPMENT_STANDUP, blocker.id);

    expect(impact.impactLevel).toBe("重大");
    expect(impact.impactedActions.map((item) => item.relation)).toEqual([
      "直接",
      "間接",
    ]);
    expect(impact.nextQuestions).toHaveLength(4);
    expect(impact.proposesChanges).toBe(false);
    expect(impact.humanReviewRequired).toBe(true);
    expect(JSON.stringify(DEVELOPMENT_STANDUP)).toBe(before);
  });

  it("期限接近・期限超過だけに未送信Reminder Draftを作成する", () => {
    const overdue = SALES_MEETING.actionItems[0];
    const completed = PROJECT_PROGRESS_MEETING.actionItems[0];
    const later = PROJECT_PROGRESS_MEETING.actionItems.at(-1);
    const draft = createReminderDraft(overdue, SALES_MEETING, DEMO_AS_OF_DATE);

    expect(draft).toMatchObject({
      recipient: "山本",
      reason: "期限超過",
      status: "Human Review待ち",
      autoSend: false,
      humanReviewRequired: true,
    });
    expect(draft?.body).toContain("AIが作成した確認文Draft");
    expect(createReminderDraft(completed, PROJECT_PROGRESS_MEETING)).toBeNull();
    expect(later && createReminderDraft(later, PROJECT_PROGRESS_MEETING)).toBeNull();
  });

  it("次回Agenda Draftへ前回決定・未完了・Blocker・確認事項を継続する", () => {
    const agenda = createNextAgendaDraft(PROJECT_PROGRESS_MEETING, DEMO_AS_OF_DATE);

    expect(agenda.previousDecisions).toHaveLength(2);
    expect(agenda.unfinishedActions.every((action) => action.status !== "完了")).toBe(true);
    expect(agenda.blockers).toHaveLength(1);
    expect(agenda.confirmationItems.some((item) => item.includes("担当者"))).toBe(true);
    expect(agenda.confirmationItems.some((item) => item.includes("Blocker"))).toBe(true);
    expect(agenda.status).toBe("Draft");
    expect(agenda.autoPublish).toBe(false);
    expect(agenda.humanReviewRequired).toBe(true);
  });

  it("Statusと不足情報はHuman操作でだけ更新し、元Meetingを変更しない", () => {
    const original = SALES_MEETING;
    const incomplete = original.actionItems[3];
    const statusUpdated = updateActionStatus(
      original,
      incomplete.id,
      "進行中",
      "山本",
      "2026-08-26T17:00:00+09:00",
    );
    const completedInformation = completeActionInformation(
      statusUpdated,
      incomplete.id,
      { owner: "森", dueDate: "2026-08-30" },
      "山本",
      "2026-08-26T17:05:00+09:00",
    );
    const updated = completedInformation.actionItems.find(
      (action) => action.id === incomplete.id,
    );

    expect(original.actionItems[3]).toMatchObject({
      status: "未着手",
      owner: null,
      dueDate: null,
    });
    expect(updated).toMatchObject({
      status: "進行中",
      owner: "森",
      dueDate: "2026-08-30",
      missingInformation: [],
    });
    expect(updated?.needsReview).toBe(true);
    expect(
      completedInformation.activityLog.filter((event) => event.actor === "Human"),
    ).toHaveLength(2);
  });

  it("Activity LogにExtractからFollow-upまでの全Phaseを持つ", () => {
    expect(DEVELOPMENT_STANDUP.activityLog.map((event) => event.phase)).toEqual([
      "Extract",
      "Assign",
      "Monitor",
      "Delay",
      "Follow-up",
    ]);
  });
});
