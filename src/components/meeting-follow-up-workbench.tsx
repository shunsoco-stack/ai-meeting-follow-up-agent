"use client";

import {
  Activity,
  AlertCircle,
  ArrowRight,
  BellRing,
  Bot,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  ClipboardCheck,
  Clock3,
  Copy,
  FileCheck2,
  FileText,
  GitBranch,
  History,
  Info,
  LayoutDashboard,
  Link2,
  ListChecks,
  LockKeyhole,
  MessageSquareText,
  PanelRight,
  Plus,
  Quote,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  StickyNote,
  UserCheck,
  UserRound,
  Users,
  WandSparkles,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

import { BrandMark } from "@/components/brand-mark";
import {
  ACTION_STATUSES,
  DASHBOARD_BUCKETS,
  DEMO_AS_OF_DATE,
  DEMO_MEETINGS,
  analyzeBlockedImpact,
  analyzeMeeting,
  buildDashboard,
  completeActionInformation,
  createNextAgendaDraft,
  createReminderDraft,
  getDemoMeetings,
  updateActionStatus,
  type ActionItem,
  type ActionStatus,
  type DashboardAction,
  type MeetingInput,
  type MeetingRecord,
} from "@/lib/follow-up";

type View =
  | "dashboard"
  | "input"
  | "actions"
  | "review"
  | "continuity"
  | "activity";

const VIEW_LABELS: Record<View, string> = {
  dashboard: "フォローアップ",
  input: "会議を追加",
  actions: "Action Tracker",
  review: "Review Queue",
  continuity: "Follow-up Studio",
  activity: "Activity",
};

const NAV_ITEMS: Array<{
  id: View;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "フォローアップ", shortLabel: "Home", icon: LayoutDashboard },
  { id: "input", label: "会議", shortLabel: "会議", icon: CalendarDays },
  { id: "actions", label: "Action Tracker", shortLabel: "Action", icon: ListChecks },
  { id: "review", label: "Review Queue", shortLabel: "Review", icon: ClipboardCheck },
  { id: "continuity", label: "Follow-up Studio", shortLabel: "Draft", icon: BellRing },
  { id: "activity", label: "Activity", shortLabel: "Log", icon: History },
];

const WORKFLOW_STEPS = [
  ["01", "Meeting Notes", "会議情報を受け取る"],
  ["02", "Decision Extraction", "決定事項を分離"],
  ["03", "Action Items", "実行項目を構造化"],
  ["04", "Owner / Due Date", "担当と期限を確認"],
  ["05", "Missing Information", "不足を明示"],
  ["06", "Follow-up Plan", "期限順に整理"],
  ["07", "Progress Update", "人が状態を更新"],
  ["08", "Delay Detection", "通常コードで判定"],
  ["09", "Reminder Draft", "確認文を下書き"],
  ["10", "Human Review", "承認して利用"],
] as const;

const PHASES = ["Extract", "Assign", "Monitor", "Delay", "Follow-up"] as const;

const inputPreset: MeetingInput = {
  title: "ECリニューアル 開発定例",
  heldAt: "2026-08-25T10:00",
  participants: ["高橋麻衣", "佐藤健", "鈴木遥", "山本直子"],
  minutes: `[10:12] 決定: 内部βは9月4日14時に開始する
[10:15] 決定: 今週は新規機能を増やさず、認証の安定化を優先する
[10:18] Action: Safariログイン不具合の再現条件を整理する｜担当: 佐藤健｜期限: 2026-08-26｜状態: 進行中
[10:24] Action: APIレート制限仕様を更新する｜担当: 鈴木遥｜期限: 2026-08-28｜状態: 未着手
[10:29] Action: 回帰テスト項目を確定する｜担当: 山本直子｜期限: 2026-09-01｜状態: Blocked
[10:33] Action: ステージング切替手順を更新する｜担当: 未定｜期限: 未定｜状態: 未着手`,
  notes: "内部βのReady判定を次回定例で確認。ステージング切替手順はOwner・Due未確定。",
};

function formatDate(value: string | null, withTime = false) {
  if (!value) return "未設定";
  const date = new Date(withTime ? value : `${value}T00:00:00+09:00`);
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

function formatFullDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function initials(name: string | null) {
  if (!name) return "?";
  return name.replace(/\s/gu, "").slice(0, 1);
}

function statusClass(status: ActionStatus) {
  if (status === "完了") return "is-complete";
  if (status === "Blocked") return "is-blocked";
  if (status === "進行中") return "is-progress";
  return "is-not-started";
}

function bucketMeta(bucket: string) {
  if (bucket === "期限超過") return { icon: AlertCircle, tone: "danger", hint: "要フォロー" };
  if (bucket === "今日") return { icon: Clock3, tone: "today", hint: "今日中" };
  if (bucket === "期限接近") return { icon: BellRing, tone: "warning", hint: "48時間以内" };
  if (bucket === "今週") return { icon: CalendarCheck2, tone: "week", hint: "7日以内" };
  return { icon: CircleDashed, tone: "neutral", hint: "情報補完" };
}

function confidencePercent(confidence: ActionItem["confidence"]) {
  return confidence === "高" ? "96%" : confidence === "中" ? "84%" : "74%";
}

function meetingForAction(meetings: MeetingRecord[], actionId: string) {
  return meetings.find((meeting) =>
    meeting.actionItems.some((action) => action.id === actionId),
  );
}

export function MeetingFollowUpWorkbench({ initialView }: { initialView: string }) {
  const [view, setView] = useState<View>(initialView as View);
  const [meetings, setMeetings] = useState<MeetingRecord[]>(getDemoMeetings);
  const [selectedMeetingId, setSelectedMeetingId] = useState(DEMO_MEETINGS[0].id);
  const [evidenceActionId, setEvidenceActionId] = useState(DEMO_MEETINGS[0].actionItems[0].id);
  const [toast, setToast] = useState<string | null>(null);
  const [draftInput, setDraftInput] = useState<MeetingInput>(inputPreset);
  const [participantText, setParticipantText] = useState(inputPreset.participants.join("、"));
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, { owner: string; dueDate: string }>>({});
  const [reminderActionId, setReminderActionId] = useState("sales-01");
  const [reminderOverride, setReminderOverride] = useState("");

  const selectedMeeting =
    meetings.find((meeting) => meeting.id === selectedMeetingId) ?? meetings[0];
  const dashboard = useMemo(
    () => buildDashboard(meetings, DEMO_AS_OF_DATE),
    [meetings],
  );
  const missingActions = useMemo(
    () =>
      meetings.flatMap((meeting) =>
        meeting.actionItems
          .filter((action) => action.missingInformation.length > 0)
          .map((action) => ({ meeting, action })),
      ),
    [meetings],
  );
  const blockedActions = useMemo(
    () =>
      meetings.flatMap((meeting) =>
        meeting.actionItems
          .filter((action) => action.status === "Blocked")
          .map((action) => ({ meeting, action })),
      ),
    [meetings],
  );
  const reminderCandidates = useMemo(
    () => [
      ...dashboard.buckets["期限超過"],
      ...dashboard.buckets["期限接近"],
      ...dashboard.buckets["今日"],
    ].filter((item) => item.action.owner),
    [dashboard],
  );
  const reminderTarget =
    reminderCandidates.find((item) => item.action.id === reminderActionId) ??
    reminderCandidates[0];
  const reminderDraft = reminderTarget
    ? createReminderDraft(
        reminderTarget.action,
        meetings.find((meeting) => meeting.id === reminderTarget.meetingId)!,
        DEMO_AS_OF_DATE,
      )
    : null;
  const agendaDraft = createNextAgendaDraft(selectedMeeting, DEMO_AS_OF_DATE);
  const selectedEvidenceAction =
    selectedMeeting.actionItems.find((action) => action.id === evidenceActionId) ??
    selectedMeeting.actionItems[0];
  const primaryBlocked =
    selectedMeeting.actionItems.find((action) => action.status === "Blocked") ??
    blockedActions[0]?.action;
  const primaryBlockedMeeting = primaryBlocked
    ? meetingForAction(meetings, primaryBlocked.id)
    : null;
  const blockedImpact =
    primaryBlocked && primaryBlockedMeeting
      ? analyzeBlockedImpact(primaryBlockedMeeting, primaryBlocked.id)
      : null;

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2400);
  }

  function navigate(nextView: View) {
    setView(nextView);
    const url = new URL(window.location.href);
    url.searchParams.set("view", nextView);
    window.history.replaceState({}, "", url);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function selectMeeting(id: string) {
    setSelectedMeetingId(id);
    const meeting = meetings.find((candidate) => candidate.id === id);
    if (meeting?.actionItems[0]) setEvidenceActionId(meeting.actionItems[0].id);
  }

  function handleStatusChange(actionId: string, status: ActionStatus) {
    const at = "2026-08-26T10:30:00+09:00";
    setMeetings((current) =>
      current.map((meeting) =>
        meeting.actionItems.some((action) => action.id === actionId)
          ? updateActionStatus(meeting, actionId, status, "ポートフォリオ閲覧者", at)
          : meeting,
      ),
    );
    showToast(`Statusを「${status}」へ更新しました（Human操作）`);
  }

  function handleReviewSave(
    meeting: MeetingRecord,
    action: ActionItem,
    submitted?: { owner: string; dueDate: string },
  ) {
    const draft =
      submitted ??
      reviewDrafts[action.id] ??
      { owner: action.owner ?? "", dueDate: action.dueDate ?? "" };
    setMeetings((current) =>
      current.map((candidate) =>
        candidate.id === meeting.id
          ? completeActionInformation(
              candidate,
              action.id,
              {
                owner: draft.owner.trim() || undefined,
                dueDate: draft.dueDate
                  ? (draft.dueDate as `${number}-${number}-${number}`)
                  : undefined,
              },
              "ポートフォリオ閲覧者",
              "2026-08-26T10:32:00+09:00",
            )
          : candidate,
      ),
    );
    showToast("入力内容を確認し、Actionへ反映しました");
  }

  function handleExtraction() {
    if (!draftInput.title.trim() || !draftInput.heldAt || !draftInput.minutes.trim()) {
      showToast("会議タイトル・日時・議事録を入力してください");
      return;
    }
    const analyzed = analyzeMeeting({
      ...draftInput,
      participants: participantText
        .split(/[、,\n]/u)
        .map((name) => name.trim())
        .filter(Boolean),
    });
    setMeetings((current) => [analyzed, ...current.filter((meeting) => meeting.id !== analyzed.id)]);
    setSelectedMeetingId(analyzed.id);
    if (analyzed.actionItems[0]) setEvidenceActionId(analyzed.actionItems[0].id);
    showToast("DecisionとActionを分離し、根拠付きで抽出しました");
    navigate("actions");
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label}をコピーしました。外部送信は行っていません`);
    } catch {
      showToast(`${label}は画面上で選択してコピーできます`);
    }
  }

  const openCount = dashboard.counts.open;
  const headerDescription =
    view === "dashboard"
      ? "会議横断のExecution Cockpit"
      : view === "input"
        ? "Meeting Notesから実行管理を開始"
        : view === "actions"
          ? "DecisionとActionを分離して確認"
          : view === "review"
            ? "AIが推測しなかった不足情報を補完"
            : view === "continuity"
              ? "Reminderと次回Agendaを人が仕上げる"
              : "ExtractからFollow-upまでの監査証跡";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <BrandMark />
          <div>
            <span>AI Meeting</span>
            <strong>Follow-up Agent</strong>
          </div>
        </div>

        <nav className="sidebar__nav" aria-label="メインナビゲーション">
          <p className="sidebar__label">Workspace</p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={view === item.id ? "nav-item is-active" : "nav-item"}
                type="button"
                aria-current={view === item.id ? "page" : undefined}
                onClick={() => navigate(item.id)}
              >
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === "review" && missingActions.length > 0 ? (
                  <span className="nav-item__count">{missingActions.length}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="sidebar__agent">
          <div className="sidebar__agent-heading">
            <span className="agent-pulse" aria-hidden="true" />
            <strong>Agent monitoring</strong>
          </div>
          <p>{openCount}件の未完了Actionを追跡中</p>
          <div className="mini-flow" aria-label="Agent activity phases">
            {PHASES.map((phase, index) => (
              <span key={phase}>
                {phase}
                {index < PHASES.length - 1 ? <i aria-hidden="true" /> : null}
              </span>
            ))}
          </div>
        </div>

        <div className="sidebar__guardrail">
          <ShieldCheck size={17} aria-hidden="true" />
          <div>
            <strong>Human-in-the-loop</strong>
            <span>変更・送信は自動実行しません</span>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar__title">
            <span>{VIEW_LABELS[view]}</span>
            <small>{headerDescription}</small>
          </div>
          <div className="topbar__actions">
            {view !== "input" ? (
              <label className="meeting-picker">
                <span className="sr-only">会議を選択</span>
                <CalendarDays size={16} aria-hidden="true" />
                <select
                  value={selectedMeeting.id}
                  onChange={(event) => selectMeeting(event.target.value)}
                >
                  {meetings.map((meeting) => (
                    <option key={meeting.id} value={meeting.id}>
                      {meeting.title}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
            ) : null}
            <button className="button button--primary topbar__cta" type="button" onClick={() => navigate("input")}>
              <Plus size={17} aria-hidden="true" />
              会議を追加
            </button>
            <span className="avatar" aria-label="Human reviewer: 山田">
              山
            </span>
          </div>
        </header>

        <main className="main-content" data-testid={`view-${view}`}>
          {view === "dashboard" ? (
            <DashboardView
              dashboard={dashboard}
              blockedActions={blockedActions}
              blockedImpact={blockedImpact}
              selectedMeeting={selectedMeeting}
              agendaDraft={agendaDraft}
              onNavigate={navigate}
              onSelectMeeting={selectMeeting}
              onSelectAction={(meetingId, actionId) => {
                selectMeeting(meetingId);
                setEvidenceActionId(actionId);
                navigate("actions");
              }}
            />
          ) : null}

          {view === "input" ? (
            <MeetingInputView
              input={draftInput}
              participantText={participantText}
              onInputChange={setDraftInput}
              onParticipantChange={setParticipantText}
              onExtract={handleExtraction}
              onLoadDemo={() => {
                setDraftInput(inputPreset);
                setParticipantText(inputPreset.participants.join("、"));
                showToast("開発定例のサンプルを読み込みました");
              }}
            />
          ) : null}

          {view === "actions" ? (
            <ActionsView
              meeting={selectedMeeting}
              evidenceAction={selectedEvidenceAction}
              onEvidenceSelect={setEvidenceActionId}
              onStatusChange={handleStatusChange}
              onReview={() => navigate("review")}
            />
          ) : null}

          {view === "review" ? (
            <ReviewQueueView
              entries={missingActions}
              drafts={reviewDrafts}
              onDraftChange={(actionId, field, value) =>
                setReviewDrafts((current) => ({
                  ...current,
                  [actionId]: {
                    owner: current[actionId]?.owner ?? "",
                    dueDate: current[actionId]?.dueDate ?? "",
                    [field]: value,
                  },
                }))
              }
              onSave={handleReviewSave}
            />
          ) : null}

          {view === "continuity" ? (
            <ContinuityView
              meetings={meetings}
              selectedMeeting={selectedMeeting}
              agendaDraft={agendaDraft}
              reminderCandidates={reminderCandidates}
              reminderActionId={reminderTarget?.action.id ?? ""}
              reminderDraft={reminderDraft}
              reminderText={reminderOverride || reminderDraft?.body || ""}
              onReminderActionChange={(id) => {
                setReminderActionId(id);
                setReminderOverride("");
              }}
              onReminderTextChange={setReminderOverride}
              onMeetingChange={selectMeeting}
              onCopy={copyText}
            />
          ) : null}

          {view === "activity" ? <ActivityView meetings={meetings} /> : null}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="モバイルナビゲーション">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={view === item.id ? "is-active" : ""}
              type="button"
              onClick={() => navigate(item.id)}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {toast ? (
        <div className="toast" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          {toast}
          <button type="button" aria-label="通知を閉じる" onClick={() => setToast(null)}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function DashboardView({
  dashboard,
  blockedActions,
  blockedImpact,
  selectedMeeting,
  agendaDraft,
  onNavigate,
  onSelectMeeting,
  onSelectAction,
}: {
  dashboard: ReturnType<typeof buildDashboard>;
  blockedActions: Array<{ meeting: MeetingRecord; action: ActionItem }>;
  blockedImpact: ReturnType<typeof analyzeBlockedImpact> | null;
  selectedMeeting: MeetingRecord;
  agendaDraft: ReturnType<typeof createNextAgendaDraft>;
  onNavigate: (view: View) => void;
  onSelectMeeting: (id: string) => void;
  onSelectAction: (meetingId: string, actionId: string) => void;
}) {
  const kpis = [
    { label: "未完了", value: dashboard.counts.open, note: `全${dashboard.counts.total} Action`, tone: "ink", icon: ListChecks },
    { label: "期限超過", value: dashboard.counts.overdue, note: "確認が必要", tone: "red", icon: AlertCircle },
    { label: "Blocked", value: dashboard.counts.blocked, note: "影響を分析済み", tone: "amber", icon: GitBranch },
    { label: "要確認", value: dashboard.counts.needsReview, note: "Owner / Due", tone: "purple", icon: UserCheck },
  ];

  return (
    <div className="view-stack dashboard-view">
      <section className="dashboard-hero">
        <div className="dashboard-hero__copy">
          <span className="eyebrow"><Sparkles size={14} aria-hidden="true" /> AIエージェント / 会議・タスクフォロー</span>
          <h1>会議を、<em>実行</em>に変える。</h1>
          <p>議事録を作って終わりにしない。決定とActionを根拠付きで追跡し、次の会議までつなげます。</p>
          <div className="hero-actions">
            <button className="button button--primary" type="button" onClick={() => onNavigate("actions")}>
              今日のActionを見る <ArrowRight size={16} aria-hidden="true" />
            </button>
            <span><span className="agent-pulse" /> 基準日 {DEMO_AS_OF_DATE.replaceAll("-", "/")} JST</span>
          </div>
        </div>
        <div className="dashboard-hero__visual" aria-label="Meeting to execution workflow">
          <div className="hero-orbit hero-orbit--one" />
          <div className="hero-orbit hero-orbit--two" />
          <div className="hero-agent-card">
            <div className="hero-agent-card__head">
              <BrandMark compact />
              <span><strong>Execution Agent</strong><small>Monitoring 12 actions</small></span>
              <span className="live-chip">LIVE</span>
            </div>
            <div className="hero-agent-card__flow">
              {[
                [FileText, "Meeting", "3 synced"],
                [ListChecks, "Actions", "12 open"],
                [BellRing, "Follow-up", "2 due"],
              ].map(([Icon, label, value]) => {
                const Component = Icon as typeof FileText;
                return (
                  <div key={label as string}>
                    <span><Component size={16} aria-hidden="true" /></span>
                    <p><strong>{label as string}</strong><small>{value as string}</small></p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="kpi-grid" aria-label="フォローアップ指標">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <article className={`kpi-card kpi-card--${kpi.tone}`} key={kpi.label}>
              <span className="kpi-card__icon"><Icon size={18} aria-hidden="true" /></span>
              <div><span>{kpi.label}</span><strong>{kpi.value}</strong></div>
              <small>{kpi.note}</small>
            </article>
          );
        })}
      </section>

      <div className="dashboard-layout">
        <section className="panel followup-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">FOLLOW-UP PLAN</span>
              <h2>今日のフォローアップ</h2>
            </div>
            <button className="text-button" type="button" onClick={() => onNavigate("actions")}>すべてのAction <ArrowRight size={14} /></button>
          </div>

          <div className="bucket-grid">
            {DASHBOARD_BUCKETS.slice(0, 4).map((bucket) => {
              const meta = bucketMeta(bucket);
              const Icon = meta.icon;
              const items = dashboard.buckets[bucket];
              return (
                <article className={`bucket-card bucket-card--${meta.tone}`} key={bucket}>
                  <header>
                    <span><Icon size={15} aria-hidden="true" /> {bucket}</span>
                    <strong>{items.length}</strong>
                  </header>
                  <small>{meta.hint}</small>
                  <div className="bucket-card__items">
                    {items.slice(0, 2).map((item) => (
                      <button key={item.action.id} type="button" onClick={() => onSelectAction(item.meetingId, item.action.id)}>
                        <span>{item.action.task}</span>
                        <small>{item.action.owner ?? "Owner未設定"} · {formatDate(item.action.dueDate)}</small>
                      </button>
                    ))}
                    {items.length === 0 ? <p className="empty-mini">該当なし</p> : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="panel attention-panel">
          <div className="panel-heading panel-heading--compact">
            <div>
              <span className="section-kicker">AGENT ATTENTION</span>
              <h2>確認が必要です</h2>
            </div>
            <span className="attention-count">{dashboard.counts.blocked + dashboard.counts.needsReview}</span>
          </div>

          <div className="attention-item attention-item--review">
            <span className="attention-item__icon"><UserCheck size={17} /></span>
            <div><strong>Owner / Dueが不足</strong><p>{dashboard.counts.needsReview}件はAIが推測せず保留しています。</p></div>
            <button type="button" aria-label="Review Queueへ" onClick={() => onNavigate("review")}><ArrowRight size={15} /></button>
          </div>

          {blockedActions.slice(0, 2).map(({ meeting, action }) => (
            <div className="attention-item attention-item--blocked" key={action.id}>
              <span className="attention-item__icon"><GitBranch size={17} /></span>
              <div><strong>{action.task}</strong><p>{meeting.title} · Blocked</p></div>
              <button type="button" aria-label={`${action.task}を確認`} onClick={() => {
                onSelectMeeting(meeting.id);
                onNavigate("actions");
              }}><ArrowRight size={15} /></button>
            </div>
          ))}

          {blockedImpact ? (
            <div className="impact-note">
              <span><Bot size={15} /> Re-plan insight</span>
              <p>{blockedImpact.summary}</p>
              <small>値は変更せず、次の確認事項だけを提案しています。</small>
            </div>
          ) : null}
        </aside>
      </div>

      <section className="panel continuity-preview">
        <div className="continuity-preview__header">
          <div className="next-meeting-icon"><CalendarCheck2 size={20} /></div>
          <div><span className="section-kicker">MEETING-TO-MEETING CONTINUITY</span><h2>次回会議へ、未完了を持ち越さない。</h2></div>
          <button className="button button--secondary" type="button" onClick={() => onNavigate("continuity")}>Agenda Draftを開く <ArrowRight size={15} /></button>
        </div>
        <div className="continuity-preview__grid">
          <div><span>前回決定事項</span><strong>{agendaDraft.previousDecisions.length}</strong><small>{selectedMeeting.title}</small></div>
          <div><span>未完了Task</span><strong>{agendaDraft.unfinishedActions.length}</strong><small>Ownerと進捗を確認</small></div>
          <div><span>Blocker</span><strong>{agendaDraft.blockers.length}</strong><small>影響と解除条件</small></div>
          <div><span>確認事項</span><strong>{agendaDraft.confirmationItems.length}</strong><small>AI Draft / Human Review</small></div>
        </div>
      </section>
    </div>
  );
}

function MeetingInputView({
  input,
  participantText,
  onInputChange,
  onParticipantChange,
  onExtract,
  onLoadDemo,
}: {
  input: MeetingInput;
  participantText: string;
  onInputChange: (input: MeetingInput) => void;
  onParticipantChange: (value: string) => void;
  onExtract: () => void;
  onLoadDemo: () => void;
}) {
  return (
    <div className="view-stack input-view">
      <section className="page-intro">
        <div>
          <span className="eyebrow"><WandSparkles size={14} /> MEETING INPUT</span>
          <h1>会議後のActionを起動する</h1>
          <p>議事録とメモから「決まったこと」と「やること」を分け、根拠を保ったまま実行管理へつなぎます。</p>
        </div>
        <div className="demo-mode-chip"><Sparkles size={15} /><span><strong>Demo Mode</strong><small>3 meeting scenarios</small></span></div>
      </section>

      <div className="input-layout">
        <section className="panel meeting-form-panel">
          <div className="panel-heading">
            <div><span className="section-kicker">REQUIRED INPUT</span><h2>会議情報</h2></div>
            <button className="button button--ghost" type="button" onClick={onLoadDemo}><FileCheck2 size={15} /> 開発定例を読み込む</button>
          </div>
          <div className="form-grid">
            <label className="field field--wide">
              <span>会議タイトル <em>必須</em></span>
              <div className="field-control"><FileText size={17} /><input value={input.title} onChange={(event) => onInputChange({ ...input, title: event.target.value })} /></div>
            </label>
            <label className="field">
              <span>日時 <em>必須</em></span>
              <div className="field-control"><CalendarClock size={17} /><input type="datetime-local" value={input.heldAt} onChange={(event) => onInputChange({ ...input, heldAt: event.target.value })} /></div>
            </label>
            <label className="field">
              <span>参加者 <em>必須</em></span>
              <div className="field-control"><Users size={17} /><input value={participantText} onChange={(event) => onParticipantChange(event.target.value)} /></div>
              <small>「、」またはカンマで区切ってください</small>
            </label>
            <label className="field field--wide">
              <span>議事録 <em>必須</em></span>
              <div className="textarea-wrap"><span><FileText size={16} /> Transcript</span><textarea rows={10} value={input.minutes} onChange={(event) => onInputChange({ ...input, minutes: event.target.value })} /></div>
            </label>
            <label className="field field--wide">
              <span>会議メモ</span>
              <div className="textarea-wrap"><span><StickyNote size={16} /> Notes</span><textarea rows={4} value={input.notes} onChange={(event) => onInputChange({ ...input, notes: event.target.value })} /></div>
            </label>
          </div>
          <div className="form-footer">
            <div><ShieldCheck size={17} /><span><strong>Evidence-first</strong><small>原文を保持し、担当者・期限を推測で補いません</small></span></div>
            <button className="button button--primary button--large" type="button" onClick={onExtract}><Sparkles size={17} /> Actionを抽出する <ArrowRight size={16} /></button>
          </div>
        </section>

        <aside className="panel workflow-panel">
          <div className="panel-heading panel-heading--compact"><div><span className="section-kicker">AGENT WORKFLOW</span><h2>会議後を支援</h2></div><span className="ai-chip"><Bot size={14} /> AI</span></div>
          <ol className="workflow-list">
            {WORKFLOW_STEPS.map(([number, title, detail], index) => (
              <li key={title} className={index < 5 ? "is-ready" : ""}>
                <span>{number}</span>
                <div><strong>{title}</strong><small>{detail}</small></div>
                {index < 5 ? <Check size={14} aria-hidden="true" /> : <CircleDashed size={14} aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <div className="guardrail-card"><LockKeyhole size={19} /><div><strong>Human Completion</strong><p>AIは不足情報を明示するだけ。Owner・Due・Statusは人が確定します。</p></div></div>
        </aside>
      </div>
    </div>
  );
}

function ActionsView({
  meeting,
  evidenceAction,
  onEvidenceSelect,
  onStatusChange,
  onReview,
}: {
  meeting: MeetingRecord;
  evidenceAction: ActionItem;
  onEvidenceSelect: (id: string) => void;
  onStatusChange: (id: string, status: ActionStatus) => void;
  onReview: () => void;
}) {
  const blocked = meeting.actionItems.find((action) => action.status === "Blocked");
  const impact = blocked ? analyzeBlockedImpact(meeting, blocked.id) : null;
  return (
    <div className="view-stack actions-view">
      <section className="meeting-context">
        <div>
          <span className="eyebrow"><SearchCheck size={14} /> EXTRACTION REVIEW</span>
          <h1>{meeting.title}</h1>
          <p>{formatFullDate(meeting.heldAt)} · {meeting.participants.length}名 · AI抽出結果</p>
        </div>
        <div className="review-state"><ShieldCheck size={18} /><span><strong>Human Review</strong><small>AI提案を確認中</small></span></div>
      </section>

      <section className="panel decision-panel">
        <div className="panel-heading"><div><span className="section-kicker">DECISIONS ≠ ACTIONS</span><h2>決まったこと</h2></div><span className="count-chip">{meeting.decisions.length} Decisions</span></div>
        <div className="decision-grid">
          {meeting.decisions.map((decision, index) => (
            <article className="decision-card" key={decision.id}>
              <span className="decision-card__number">D{String(index + 1).padStart(2, "0")}</span>
              <div><p>{decision.statement}</p><small><Quote size={13} /> {decision.source[0]?.locator} · {decision.confidence}信頼</small></div>
              <CheckCircle2 size={18} aria-label="Decision extracted" />
            </article>
          ))}
        </div>
      </section>

      <div className="actions-layout">
        <section className="panel action-table-panel">
          <div className="panel-heading"><div><span className="section-kicker">STRUCTURED ACTION ITEMS</span><h2>実行すること</h2></div><span className="count-chip count-chip--green">{meeting.actionItems.length} Actions</span></div>
          <div className="action-table" role="table" aria-label="Action Items">
            <div className="action-table__head" role="row">
              <span>Task</span><span>Owner</span><span>Due Date</span><span>Status</span><span>Source</span><span>Confidence</span>
            </div>
            {meeting.actionItems.map((action) => (
              <div className={evidenceAction.id === action.id ? "action-row is-selected" : "action-row"} role="row" key={action.id}>
                <div className="action-task"><span className={`status-dot ${statusClass(action.status)}`} /><div><strong>{action.task}</strong><small>{action.id.toUpperCase()}</small></div></div>
                <div className={action.owner ? "owner-cell" : "owner-cell is-missing"}><span className="mini-avatar">{initials(action.owner)}</span><span>{action.owner ?? "未設定"}</span></div>
                <div className={action.dueDate ? "due-cell" : "due-cell is-missing"}><CalendarDays size={14} /> {formatDate(action.dueDate)}</div>
                <label className={`status-select ${statusClass(action.status)}`}><select aria-label={`${action.task}のStatus`} value={action.status} onChange={(event) => onStatusChange(action.id, event.target.value as ActionStatus)}>{ACTION_STATUSES.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={12} /></label>
                <button className="source-button" type="button" onClick={() => onEvidenceSelect(action.id)}><Quote size={13} /> {action.source[0]?.locator ?? "Source"}</button>
                <div className="confidence-cell"><span>{confidencePercent(action.confidence)}</span>{action.needsReview ? <button type="button" onClick={onReview}>Needs Review</button> : <small>High</small>}</div>
              </div>
            ))}
          </div>
          <div className="action-table-note"><Info size={15} /><span>Status変更はHuman操作だけです。Due Date超過を検知しても自動で完了・担当変更はしません。</span></div>
        </section>

        <aside className="panel evidence-panel">
          <div className="panel-heading panel-heading--compact"><div><span className="section-kicker">EVIDENCE</span><h2>抽出根拠</h2></div><PanelRight size={18} /></div>
          <div className="evidence-task"><span className="ai-chip"><Sparkles size={13} /> AI extracted</span><h3>{evidenceAction.task}</h3></div>
          {evidenceAction.source.map((source) => (
            <blockquote key={`${source.source}-${source.line}`}>
              <Quote size={18} aria-hidden="true" />
              <p>「{source.quote}」</p>
              <footer><span>{source.source}</span><strong>{source.locator}</strong></footer>
            </blockquote>
          ))}
          <div className="evidence-fields">
            <div><span>Owner</span><strong className={evidenceAction.owner ? "" : "missing-text"}>{evidenceAction.owner ?? "不明 — 補完が必要"}</strong></div>
            <div><span>Due Date</span><strong className={evidenceAction.dueDate ? "" : "missing-text"}>{evidenceAction.dueDate ?? "不明 — 補完が必要"}</strong></div>
            <div><span>Confidence</span><strong>{confidencePercent(evidenceAction.confidence)} · {evidenceAction.confidence}</strong></div>
          </div>
          {evidenceAction.needsReview ? <button className="button button--review" type="button" onClick={onReview}><UserCheck size={16} /> Human Reviewで補完 <ArrowRight size={15} /></button> : null}
        </aside>
      </div>

      {impact ? (
        <section className="panel replan-strip">
          <span className="replan-strip__icon"><GitBranch size={20} /></span>
          <div><span className="section-kicker">AGENT RE-PLAN · DRAFT ONLY</span><h3>{impact.blockedTask} の影響を検出</h3><p>{impact.summary}</p></div>
          <div className="replan-questions"><strong>次に確認</strong>{impact.nextQuestions.slice(0, 2).map((question) => <span key={question}><MessageSquareText size={13} /> {question}</span>)}</div>
        </section>
      ) : null}
    </div>
  );
}

function ReviewQueueView({
  entries,
  drafts,
  onDraftChange,
  onSave,
}: {
  entries: Array<{ meeting: MeetingRecord; action: ActionItem }>;
  drafts: Record<string, { owner: string; dueDate: string }>;
  onDraftChange: (actionId: string, field: "owner" | "dueDate", value: string) => void;
  onSave: (
    meeting: MeetingRecord,
    action: ActionItem,
    submitted: { owner: string; dueDate: string },
  ) => void;
}) {
  return (
    <div className="view-stack review-view">
      <section className="page-intro page-intro--review">
        <div><span className="eyebrow"><UserCheck size={14} /> HUMAN COMPLETION</span><h1>不足情報を、人が確定する。</h1><p>AIが作らなかったOwner・Due Dateを、Evidenceを見ながら補完します。保存前はTaskへ反映されません。</p></div>
        <div className="review-summary"><span>Review Queue</span><strong>{entries.length}</strong><small>AI推測なし</small></div>
      </section>

      <div className="review-guardrail"><LockKeyhole size={18} /><div><strong>安全ガードレール</strong><p>担当者・期限は会議本文にない限り空欄のままです。候補の自動確定は行いません。</p></div><span>Human required</span></div>

      <section className="review-list">
        {entries.map(({ meeting, action }, index) => {
          const draft = drafts[action.id] ?? { owner: action.owner ?? "", dueDate: action.dueDate ?? "" };
          return (
            <form
              className="panel review-card"
              key={action.id}
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                onSave(meeting, action, {
                  owner: String(data.get("owner") ?? ""),
                  dueDate: String(data.get("dueDate") ?? ""),
                });
              }}
            >
              <header>
                <div className="review-card__index">{String(index + 1).padStart(2, "0")}</div>
                <div><span>{meeting.title}</span><h2>{action.task}</h2></div>
                <span className="needs-review-chip"><AlertCircle size={13} /> Needs Review</span>
              </header>
              <div className="review-card__body">
                <div className="review-source"><span><Quote size={14} /> Source · {action.source[0]?.locator}</span><blockquote>「{action.source[0]?.quote}」</blockquote><small>Confidence {confidencePercent(action.confidence)} · Evidenceは編集されません</small></div>
                <div className="review-fields">
                  <label><span><UserRound size={14} /> Owner {action.owner ? null : <em>不足</em>}</span><div className="field-control"><input name="owner" placeholder="担当者を入力" value={draft.owner} onChange={(event) => onDraftChange(action.id, "owner", event.target.value)} /></div><small>参加者: {meeting.participants.join(" / ")}</small></label>
                  <label><span><CalendarDays size={14} /> Due Date {action.dueDate ? null : <em>不足</em>}</span><div className="field-control"><input name="dueDate" type="date" value={draft.dueDate} onChange={(event) => onDraftChange(action.id, "dueDate", event.target.value)} /></div><small>期限が未定なら空欄のまま保留できます</small></label>
                </div>
              </div>
              <footer><div><span className="draft-chip">Draft</span><small>まだTaskへ未反映</small></div><button className="button button--primary" type="submit"><UserCheck size={16} /> 確認してTaskへ反映</button></footer>
            </form>
          );
        })}
        {entries.length === 0 ? <div className="panel empty-state"><CheckCircle2 size={28} /><h2>Review Queueは空です</h2><p>すべての不足情報がHuman Reviewで補完されました。</p></div> : null}
      </section>
    </div>
  );
}

function ContinuityView({
  meetings,
  selectedMeeting,
  agendaDraft,
  reminderCandidates,
  reminderActionId,
  reminderDraft,
  reminderText,
  onReminderActionChange,
  onReminderTextChange,
  onMeetingChange,
  onCopy,
}: {
  meetings: MeetingRecord[];
  selectedMeeting: MeetingRecord;
  agendaDraft: ReturnType<typeof createNextAgendaDraft>;
  reminderCandidates: DashboardAction[];
  reminderActionId: string;
  reminderDraft: ReturnType<typeof createReminderDraft> | null;
  reminderText: string;
  onReminderActionChange: (id: string) => void;
  onReminderTextChange: (value: string) => void;
  onMeetingChange: (id: string) => void;
  onCopy: (value: string, label: string) => void;
}) {
  const agendaText = [
    `# ${agendaDraft.title}`,
    "## 前回決定事項",
    ...agendaDraft.previousDecisions.map((decision) => `- ${decision.statement}`),
    "## 未完了Task",
    ...agendaDraft.unfinishedActions.map((action) => `- [${action.status}] ${action.task} / ${action.owner ?? "Owner未設定"} / ${action.dueDate ?? "期限未設定"}`),
    "## Blocker",
    ...agendaDraft.blockers.map((blocker) => `- ${blocker.task}: ${blocker.impactSummary}`),
    "## 確認事項",
    ...agendaDraft.confirmationItems.map((item) => `- ${item}`),
  ].join("\n");

  return (
    <div className="view-stack continuity-view">
      <section className="page-intro">
        <div><span className="eyebrow"><BellRing size={14} /> FOLLOW-UP STUDIO</span><h1>確認文と、次の会議を準備する。</h1><p>期限接近・期限超過へのReminderと、未完了を引き継ぐAgendaをAIがDraft。送信・公開は人が行います。</p></div>
        <div className="safety-badge"><LockKeyhole size={16} /><span><strong>Draft only</strong><small>自動送信なし</small></span></div>
      </section>

      <div className="studio-layout">
        <section className="panel studio-card reminder-studio">
          <div className="studio-card__header">
            <div className="studio-icon studio-icon--reminder"><BellRing size={19} /></div>
            <div><span className="section-kicker">REMINDER DRAFT</span><h2>担当者への確認文</h2></div>
            <span className="human-review-chip"><UserCheck size={13} /> Human Review待ち</span>
          </div>
          <label className="studio-select"><span>対象Action</span><div><select value={reminderActionId} onChange={(event) => onReminderActionChange(event.target.value)}>{reminderCandidates.map((item) => <option key={item.action.id} value={item.action.id}>{item.action.task} · {item.action.owner}</option>)}</select><ChevronDown size={14} /></div></label>
          {reminderDraft ? (
            <>
              <div className="draft-meta"><div><span>To</span><strong>{reminderDraft.recipient}</strong></div><div><span>Reason</span><strong className="danger-text">{reminderDraft.reason}</strong></div><div><span>Due</span><strong>{formatDate(reminderCandidates.find((item) => item.action.id === reminderDraft.actionId)?.action.dueDate ?? null)}</strong></div></div>
              <label className="draft-subject"><span>件名</span><input value={reminderDraft.subject} readOnly /></label>
              <label className="draft-body"><span>本文 <small>編集できます</small></span><textarea rows={10} value={reminderText} onChange={(event) => onReminderTextChange(event.target.value)} /></label>
              <div className="draft-safety"><LockKeyhole size={15} /><span><strong>AI生成Draft</strong> · この画面から外部送信されません</span></div>
              <div className="studio-actions"><button className="button button--secondary" type="button" onClick={() => onCopy(`${reminderDraft.subject}\n\n${reminderText}`, "Reminder Draft")}><Copy size={16} /> Draftをコピー</button><span><CheckCircle2 size={14} /> 内容を確認してから利用</span></div>
            </>
          ) : <div className="empty-state"><Info size={24} /><p>Reminder対象のActionがありません。</p></div>}
        </section>

        <section className="panel studio-card agenda-studio">
          <div className="studio-card__header">
            <div className="studio-icon studio-icon--agenda"><CalendarCheck2 size={19} /></div>
            <div><span className="section-kicker">NEXT AGENDA DRAFT</span><h2>次回会議への引き継ぎ</h2></div>
            <span className="draft-chip">Draft</span>
          </div>
          <label className="studio-select"><span>対象Meeting</span><div><select value={selectedMeeting.id} onChange={(event) => onMeetingChange(event.target.value)}>{meetings.map((meeting) => <option key={meeting.id} value={meeting.id}>{meeting.title}</option>)}</select><ChevronDown size={14} /></div></label>
          <div className="agenda-title"><CalendarDays size={16} /><div><span>次回Agenda</span><strong>{agendaDraft.title}</strong></div></div>
          <div className="agenda-sections">
            <AgendaSection icon={CheckCircle2} title="前回決定事項" count={agendaDraft.previousDecisions.length} items={agendaDraft.previousDecisions.map((item) => item.statement)} tone="green" />
            <AgendaSection icon={ListChecks} title="未完了Task" count={agendaDraft.unfinishedActions.length} items={agendaDraft.unfinishedActions.slice(0, 3).map((item) => `${item.task} · ${item.owner ?? "Owner未設定"}`)} tone="blue" />
            <AgendaSection icon={GitBranch} title="Blocker" count={agendaDraft.blockers.length} items={agendaDraft.blockers.map((item) => item.task)} tone="amber" />
            <AgendaSection icon={MessageSquareText} title="確認事項" count={agendaDraft.confirmationItems.length} items={agendaDraft.confirmationItems.slice(0, 3)} tone="purple" />
          </div>
          <div className="studio-actions"><button className="button button--primary" type="button" onClick={() => onCopy(agendaText, "Agenda Draft")}><Copy size={16} /> AgendaをMarkdownでコピー</button><span><UserCheck size={14} /> Human Review後に会議へ</span></div>
        </section>
      </div>

      <section className="continuity-flow panel">
        <div><Link2 size={18} /><span><strong>Meeting-to-Meeting Continuity</strong><small>前回の実行状態を、次回の確認事項へ接続</small></span></div>
        {["前回決定", "未完了", "Blocker", "次回Agenda"].map((label, index) => <span key={label}>{label}{index < 3 ? <ArrowRight size={13} /> : null}</span>)}
      </section>
    </div>
  );
}

function AgendaSection({
  icon: Icon,
  title,
  count,
  items,
  tone,
}: {
  icon: typeof CheckCircle2;
  title: string;
  count: number;
  items: string[];
  tone: string;
}) {
  return (
    <section className={`agenda-section agenda-section--${tone}`}>
      <header><span><Icon size={15} /> {title}</span><strong>{count}</strong></header>
      <ul>{items.length > 0 ? items.map((item) => <li key={item}>{item}</li>) : <li className="empty-mini">該当なし</li>}</ul>
    </section>
  );
}

function ActivityView({ meetings }: { meetings: MeetingRecord[] }) {
  const events = meetings
    .flatMap((meeting) => meeting.activityLog.map((event) => ({ ...event, meetingTitle: meeting.title })))
    .sort((left, right) => right.timestamp.localeCompare(left.timestamp));
  return (
    <div className="view-stack activity-view">
      <section className="page-intro"><div><span className="eyebrow"><Activity size={14} /> ACTIVITY LOG</span><h1>Agentの判断を、追跡できる。</h1><p>Extract → Assign → Monitor → Delay → Follow-up の各操作を、ActorとEvidenceにひもづけて記録します。</p></div></section>
      <div className="phase-ribbon">{PHASES.map((phase, index) => <div key={phase}><span>{index + 1}</span><strong>{phase}</strong>{index < PHASES.length - 1 ? <ArrowRight size={15} /> : null}</div>)}</div>
      <section className="panel activity-panel">
        <div className="panel-heading"><div><span className="section-kicker">AUDITABLE TRACE</span><h2>最近のActivity</h2></div><span className="count-chip">{events.length} events</span></div>
        <div className="activity-list">
          {events.map((event) => (
            <article key={`${event.meetingTitle}-${event.id}`}>
              <span className={`activity-dot activity-dot--${event.phase.toLowerCase().replace("-", "")}`}><Activity size={14} /></span>
              <div><header><strong>{event.title}</strong><span>{event.actor}</span></header><p>{event.detail}</p><footer>{event.meetingTitle} · {formatFullDate(event.timestamp)}</footer></div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
