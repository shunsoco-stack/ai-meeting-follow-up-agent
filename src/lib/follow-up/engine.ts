import {
  ACTION_STATUSES,
  DASHBOARD_BUCKETS,
  type ActionInformationCompletion,
  type ActionItem,
  type ActionStatus,
  type ActivityEvent,
  type AgendaAction,
  type AgendaBlocker,
  type BlockedImpactAnalysis,
  type Confidence,
  type DashboardAction,
  type DashboardBucket,
  type Decision,
  type EvidenceReference,
  type EvidenceSource,
  type FollowUpDashboard,
  type ISODate,
  type MeetingInput,
  type MeetingRecord,
  type MissingInformation,
  type NextAgendaDraft,
  type ReminderDraft,
} from "./types";

export const DEMO_AS_OF_DATE: ISODate = "2026-08-26";

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/u;
const MISSING_VALUE_PATTERN = /^(?:未定|不明|未設定|なし|N\/?A|-+)$/iu;
const DECISION_PATTERN =
  /^(?:決定事項|決定|合意事項|合意|承認事項|承認)\s*[:：]\s*(.+)$/u;
const EXPLICIT_ACTION_PATTERN =
  /^(?:action(?:\s*item)?|アクション(?:項目)?|対応事項|タスク|todo)\s*[:：]\s*(.+)$/iu;
const ACTION_CANDIDATE_PATTERN =
  /(?:作成|確認|更新|準備|提出|共有|送付|実施|調整|検証|連絡|対応|取得).*(?:する|進める|行う|まとめる)[。.]?$/u;
const OWNER_PATTERN = /担当(?:者)?\s*[:：]\s*([^｜|、,;；\n]+)/u;
const DUE_DATE_PATTERN = /期限\s*[:：]\s*([^｜|、,;；\n]+)/u;
const STATUS_PATTERN = /(?:状態|ステータス)\s*[:：]\s*(未着手|進行中|完了|Blocked)/iu;
const METADATA_PATTERN =
  /(?:\s*[｜|、,;；]\s*)?(?:担当(?:者)?|期限|状態|ステータス)\s*[:：]/u;

interface SourceLine {
  source: EvidenceSource;
  line: number;
  text: string;
  quote: string;
}

function dateParts(value: string): [number, number, number] | null {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return [year, month, day];
}

export function assertISODate(value: string): asserts value is ISODate {
  if (!dateParts(value)) {
    throw new Error(`日付は実在するYYYY-MM-DD形式で指定してください: ${value}`);
  }
}

function dateEpoch(value: ISODate): number {
  assertISODate(value);
  const [year, month, day] = dateParts(value) as [number, number, number];
  return Date.UTC(year, month - 1, day);
}

export function differenceInCalendarDays(from: ISODate, to: ISODate): number {
  return Math.round((dateEpoch(to) - dateEpoch(from)) / 86_400_000);
}

function normalizeDate(year: number, month: number, day: number): ISODate | null {
  const candidate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return dateParts(candidate) ? (candidate as ISODate) : null;
}

function normalizeDueDate(rawValue: string | undefined, meetingYear: number): ISODate | null {
  if (!rawValue) return null;
  const value = rawValue.trim().replace(/[。.]$/u, "");
  if (!value || MISSING_VALUE_PATTERN.test(value)) return null;

  if (DATE_ONLY_PATTERN.test(value)) {
    return dateParts(value) ? (value as ISODate) : null;
  }

  const slashDate = /^(\d{1,2})[/-](\d{1,2})$/u.exec(value);
  if (slashDate) {
    return normalizeDate(meetingYear, Number(slashDate[1]), Number(slashDate[2]));
  }

  const japaneseDate = /^(\d{1,2})月(\d{1,2})日$/u.exec(value);
  if (japaneseDate) {
    return normalizeDate(meetingYear, Number(japaneseDate[1]), Number(japaneseDate[2]));
  }

  return null;
}

function normalizeOwner(rawValue: string | undefined): string | null {
  if (!rawValue) return null;
  const owner = rawValue.trim().replace(/[。.]$/u, "");
  if (!owner || MISSING_VALUE_PATTERN.test(owner)) return null;
  return owner;
}

function normalizeStatus(rawValue: string | undefined): ActionStatus {
  if (!rawValue) return "未着手";
  const normalized = rawValue.toLowerCase() === "blocked" ? "Blocked" : rawValue;
  return ACTION_STATUSES.includes(normalized as ActionStatus)
    ? (normalized as ActionStatus)
    : "未着手";
}

function stripListMarker(value: string): string {
  return value
    .replace(/^(?:[-*・●]\s*|\d+[.)、]\s*)/u, "")
    .replace(/^\[\d{1,2}:\d{2}\]\s*/u, "")
    .trim();
}

function toSourceLines(source: EvidenceSource, value: string): SourceLine[] {
  return value
    .split(/\r?\n/u)
    .map((line, index) => ({
      source,
      line: index + 1,
      quote: line.trim(),
      text: stripListMarker(line.trim()),
    }))
    .filter((line) => line.text.length > 0);
}

function allSourceLines(input: MeetingInput): SourceLine[] {
  return [
    ...toSourceLines("議事録", input.minutes),
    ...toSourceLines("会議メモ", input.notes),
  ];
}

function evidenceFor(line: SourceLine): EvidenceReference {
  return {
    source: line.source,
    line: line.line,
    locator: `${line.source} ${line.line}行目`,
    quote: line.quote,
  };
}

function stableToken(value: string): string {
  let hash = 2_166_136_261;
  for (const character of value) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(36);
}

function resolveMeetingId(input: MeetingInput): string {
  const explicitId = input.id?.trim();
  return explicitId || `meeting-${stableToken(`${input.title}|${input.heldAt}`)}`;
}

function meetingDate(input: MeetingInput): ISODate {
  const value = input.heldAt.slice(0, 10);
  assertISODate(value);
  return value;
}

function confidenceForAction(
  explicit: boolean,
  owner: string | null,
  dueDate: ISODate | null,
): Confidence {
  if (explicit && owner && dueDate) return "高";
  if (explicit || owner || dueDate) return "中";
  return "低";
}

function actionTaskText(value: string): string {
  const explicitMatch = EXPLICIT_ACTION_PATTERN.exec(value);
  const withoutPrefix = explicitMatch?.[1] ?? value;
  const metadataIndex = withoutPrefix.search(METADATA_PATTERN);
  const task = metadataIndex >= 0 ? withoutPrefix.slice(0, metadataIndex) : withoutPrefix;
  return task.trim().replace(/[｜|、,;；\s]+$/u, "").replace(/[。.]$/u, "").trim();
}

export function detectMissingInformation(action: Pick<ActionItem, "owner" | "dueDate">): MissingInformation[] {
  const missing: MissingInformation[] = [];
  if (!action.owner?.trim()) {
    missing.push({
      field: "Owner",
      label: "担当者",
      reason: "根拠内に担当者の明示がありません。Human Completionが必要です。",
    });
  }
  if (!action.dueDate) {
    missing.push({
      field: "Due Date",
      label: "期限",
      reason: "根拠内に絶対日付の期限がありません。Human Completionが必要です。",
    });
  }
  return missing;
}

export function extractDecisions(input: MeetingInput): Decision[] {
  const meetingId = resolveMeetingId(input);
  const decisions: Decision[] = [];

  for (const line of allSourceLines(input)) {
    const match = DECISION_PATTERN.exec(line.text);
    if (!match) continue;
    const statement = match[1].trim().replace(/[。.]$/u, "");
    if (!statement) continue;

    const duplicate = decisions.find((decision) => decision.statement === statement);
    if (duplicate) {
      duplicate.source.push(evidenceFor(line));
      continue;
    }

    decisions.push({
      id: `${meetingId}-decision-${String(decisions.length + 1).padStart(2, "0")}`,
      statement,
      source: [evidenceFor(line)],
      confidence: "高",
      needsReview: false,
    });
  }

  return decisions;
}

export function extractActionItems(input: MeetingInput): ActionItem[] {
  const meetingId = resolveMeetingId(input);
  const [, meetingYear] = [meetingDate(input), Number(meetingDate(input).slice(0, 4))];
  const actions: ActionItem[] = [];

  for (const line of allSourceLines(input)) {
    if (DECISION_PATTERN.test(line.text)) continue;
    const explicit = EXPLICIT_ACTION_PATTERN.test(line.text);
    if (!explicit && !ACTION_CANDIDATE_PATTERN.test(line.text)) continue;

    const task = actionTaskText(line.text);
    if (!task) continue;

    const owner = normalizeOwner(OWNER_PATTERN.exec(line.text)?.[1]);
    const dueDate = normalizeDueDate(DUE_DATE_PATTERN.exec(line.text)?.[1], meetingYear);
    const status = normalizeStatus(STATUS_PATTERN.exec(line.text)?.[1]);
    const missingInformation = detectMissingInformation({ owner, dueDate });
    const confidence = confidenceForAction(explicit, owner, dueDate);

    actions.push({
      id: `${meetingId}-action-${String(actions.length + 1).padStart(2, "0")}`,
      task,
      owner,
      dueDate,
      status,
      source: [evidenceFor(line)],
      confidence,
      needsReview: confidence === "低" || missingInformation.length > 0,
      missingInformation,
      dependsOnActionIds: [],
    });
  }

  return actions;
}

function normalizeParticipants(participants: string[]): string[] {
  return [...new Set(participants.map((participant) => participant.trim()).filter(Boolean))];
}

export function analyzeMeeting(
  input: MeetingInput,
  asOf: ISODate = DEMO_AS_OF_DATE,
): MeetingRecord {
  assertISODate(asOf);
  meetingDate(input);
  const title = input.title.trim();
  if (!title) throw new Error("会議タイトルは必須です。");

  const record: MeetingRecord = {
    id: resolveMeetingId(input),
    title,
    heldAt: input.heldAt,
    participants: normalizeParticipants(input.participants),
    minutes: input.minutes,
    notes: input.notes,
    decisions: extractDecisions(input),
    actionItems: extractActionItems(input),
    activityLog: [],
  };

  return { ...record, activityLog: buildActivityLog(record, asOf) };
}

export function isActionOverdue(
  action: Pick<ActionItem, "dueDate" | "status">,
  asOf: ISODate = DEMO_AS_OF_DATE,
): boolean {
  assertISODate(asOf);
  return Boolean(
    action.status !== "完了" &&
      action.dueDate &&
      differenceInCalendarDays(asOf, action.dueDate) < 0,
  );
}

export function classifyActionBucket(
  action: Pick<ActionItem, "dueDate" | "status">,
  asOf: ISODate = DEMO_AS_OF_DATE,
): DashboardBucket | "今後" | null {
  assertISODate(asOf);
  if (action.status === "完了") return null;
  if (!action.dueDate) return "未設定";

  const daysUntilDue = differenceInCalendarDays(asOf, action.dueDate);
  if (daysUntilDue < 0) return "期限超過";
  if (daysUntilDue === 0) return "今日";
  if (daysUntilDue <= 2) return "期限接近";
  if (daysUntilDue <= 7) return "今週";
  return "今後";
}

function dashboardAction(
  meeting: MeetingRecord,
  action: ActionItem,
  bucket: DashboardBucket | "今後",
  asOf: ISODate,
): DashboardAction {
  return {
    meetingId: meeting.id,
    meetingTitle: meeting.title,
    action,
    bucket,
    daysUntilDue: action.dueDate
      ? differenceInCalendarDays(asOf, action.dueDate)
      : null,
  };
}

function sortDashboardActions(actions: DashboardAction[]): DashboardAction[] {
  return [...actions].sort((left, right) => {
    const leftDate = left.action.dueDate ?? "9999-12-31";
    const rightDate = right.action.dueDate ?? "9999-12-31";
    return (
      leftDate.localeCompare(rightDate) ||
      left.meetingTitle.localeCompare(right.meetingTitle, "ja") ||
      left.action.id.localeCompare(right.action.id)
    );
  });
}

export function buildDashboard(
  meetings: readonly MeetingRecord[],
  asOf: ISODate = DEMO_AS_OF_DATE,
): FollowUpDashboard {
  assertISODate(asOf);
  const buckets = Object.fromEntries(
    DASHBOARD_BUCKETS.map((bucket) => [bucket, [] as DashboardAction[]]),
  ) as Record<DashboardBucket, DashboardAction[]>;
  const future: DashboardAction[] = [];
  const allActions = meetings.flatMap((meeting) =>
    meeting.actionItems.map((action) => ({ meeting, action })),
  );

  for (const { meeting, action } of allActions) {
    const bucket = classifyActionBucket(action, asOf);
    if (!bucket) continue;
    const item = dashboardAction(meeting, action, bucket, asOf);
    if (bucket === "今後") future.push(item);
    else buckets[bucket].push(item);
  }

  for (const bucket of DASHBOARD_BUCKETS) {
    buckets[bucket] = sortDashboardActions(buckets[bucket]);
  }

  const openActions = allActions.filter(({ action }) => action.status !== "完了");
  return {
    asOf,
    buckets,
    future: sortDashboardActions(future),
    counts: {
      total: allActions.length,
      open: openActions.length,
      completed: allActions.length - openActions.length,
      blocked: openActions.filter(({ action }) => action.status === "Blocked").length,
      overdue: buckets["期限超過"].length,
      needsReview: openActions.filter(({ action }) => action.needsReview).length,
    },
  };
}

function requireAction(meeting: MeetingRecord, actionId: string): ActionItem {
  const action = meeting.actionItems.find((candidate) => candidate.id === actionId);
  if (!action) throw new Error(`Action Itemが見つかりません: ${actionId}`);
  return action;
}

export function analyzeBlockedImpact(
  meeting: MeetingRecord,
  actionId: string,
): BlockedImpactAnalysis {
  const blockedAction = requireAction(meeting, actionId);
  const impacted = new Map<string, "直接" | "間接">();

  if (blockedAction.status === "Blocked") {
    const queue: Array<{ id: string; relation: "直接" | "間接" }> = meeting.actionItems
      .filter(
        (action) =>
          action.status !== "完了" && action.dependsOnActionIds.includes(blockedAction.id),
      )
      .map((action) => ({ id: action.id, relation: "直接" as const }));

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || impacted.has(current.id)) continue;
      impacted.set(current.id, current.relation);
      for (const action of meeting.actionItems) {
        if (
          action.status !== "完了" &&
          action.dependsOnActionIds.includes(current.id) &&
          !impacted.has(action.id)
        ) {
          queue.push({ id: action.id, relation: "間接" });
        }
      }
    }
  }

  const impactedActions = [...impacted.entries()].map(([impactedId, relation]) => {
    const action = requireAction(meeting, impactedId);
    return {
      actionId: action.id,
      task: action.task,
      owner: action.owner,
      dueDate: action.dueDate,
      relation,
    };
  });
  const impactLevel =
    impactedActions.length >= 2
      ? "重大"
      : impactedActions.length === 1
        ? "注意"
        : "なし";
  const summary =
    blockedAction.status !== "Blocked"
      ? `「${blockedAction.task}」はBlockedではないため、影響分析の対象外です。`
      : impactedActions.length === 0
        ? `「${blockedAction.task}」はBlockedですが、明示された後続Actionはありません。`
        : `「${blockedAction.task}」のBlockerにより、後続${impactedActions.length}件へ影響する可能性があります。期限や担当は変更せず、Human Reviewを待ちます。`;
  const nextQuestions =
    blockedAction.status === "Blocked"
      ? [
          `「${blockedAction.task}」のBlockerの具体的な解消条件は何ですか？`,
          "Blocker解消の担当者と確認先は誰ですか？",
          "Blockerの解消見込み日はいつですか？",
          ...(impactedActions.length > 0
            ? ["影響を受ける後続Actionの優先順位または期限を見直す必要がありますか？"]
            : []),
        ]
      : [];

  return {
    blockedActionId: blockedAction.id,
    blockedTask: blockedAction.task,
    impactLevel,
    impactedActions,
    summary,
    nextQuestions,
    proposesChanges: false,
    humanReviewRequired: true,
  };
}

function reminderReason(
  action: Pick<ActionItem, "dueDate" | "status">,
  asOf: ISODate,
): ReminderDraft["reason"] | null {
  if (action.status === "完了" || !action.dueDate) return null;
  const daysUntilDue = differenceInCalendarDays(asOf, action.dueDate);
  if (daysUntilDue < 0) return "期限超過";
  if (daysUntilDue <= 2) return "期限接近";
  return null;
}

export function createReminderDraft(
  action: ActionItem,
  meeting: MeetingRecord,
  asOf: ISODate = DEMO_AS_OF_DATE,
): ReminderDraft | null {
  assertISODate(asOf);
  const reason = reminderReason(action, asOf);
  if (!reason || !action.dueDate) return null;

  const days = Math.abs(differenceInCalendarDays(asOf, action.dueDate));
  const timing =
    reason === "期限超過"
      ? `期限を${days}日超過しています`
      : differenceInCalendarDays(asOf, action.dueDate) === 0
        ? "本日が期限です"
        : `期限まであと${days}日です`;
  const greeting = action.owner ? `${action.owner}さん` : "ご担当者さま";
  const ownerWarning = action.owner
    ? ""
    : "\n※担当者が未設定です。送信先をHuman Reviewで補完してください。";
  const blockerQuestion =
    action.status === "Blocked"
      ? "\nBlockerの内容と、解消に必要な支援もあわせて教えてください。"
      : "";

  return {
    id: `${meeting.id}-${action.id}-reminder-${asOf}`,
    meetingId: meeting.id,
    actionId: action.id,
    recipient: action.owner,
    reason,
    subject: `【進捗確認】${action.task}`,
    body: `${greeting}\n\nお疲れさまです。「${meeting.title}」で確認した「${action.task}」について、${timing}。\n現在のステータスは「${action.status}」です。最新状況と完了見込みをご共有いただけますか？${blockerQuestion}${ownerWarning}\n\n※AIが作成した確認文Draftです。内容を確認・編集してからご利用ください。`,
    status: "Human Review待ち",
    autoSend: false,
    humanReviewRequired: true,
  };
}

function agendaAction(action: ActionItem): AgendaAction {
  return {
    actionId: action.id,
    task: action.task,
    owner: action.owner,
    dueDate: action.dueDate,
    status: action.status,
  };
}

export function createNextAgendaDraft(
  meeting: MeetingRecord,
  asOf: ISODate = DEMO_AS_OF_DATE,
): NextAgendaDraft {
  assertISODate(asOf);
  const unfinishedActions = meeting.actionItems
    .filter((action) => action.status !== "完了")
    .map(agendaAction);
  const blockers: AgendaBlocker[] = meeting.actionItems
    .filter((action) => action.status === "Blocked")
    .map((action) => ({
      actionId: action.id,
      task: action.task,
      impactSummary: analyzeBlockedImpact(meeting, action.id).summary,
    }));
  const confirmationItems: string[] = [];

  for (const action of meeting.actionItems) {
    if (action.status === "完了") continue;
    for (const missing of action.missingInformation) {
      confirmationItems.push(`「${action.task}」の${missing.label}を確認する`);
    }
    if (isActionOverdue(action, asOf) && action.dueDate) {
      const days = Math.abs(differenceInCalendarDays(asOf, action.dueDate));
      confirmationItems.push(`「${action.task}」の期限超過（${days}日）と完了見込みを確認する`);
    }
    if (action.status === "Blocked") {
      confirmationItems.push(`「${action.task}」のBlocker解消条件と見込み日を確認する`);
    }
  }

  return {
    meetingId: meeting.id,
    title: `次回「${meeting.title}」Agenda Draft`,
    asOf,
    previousDecisions: meeting.decisions.map((decision) => ({
      ...decision,
      source: decision.source.map((source) => ({ ...source })),
    })),
    unfinishedActions,
    blockers,
    confirmationItems: [...new Set(confirmationItems)],
    status: "Draft",
    autoPublish: false,
    humanReviewRequired: true,
  };
}

function activityTimestamp(asOf: ISODate, hour: string): string {
  return `${asOf}T${hour}:00+09:00`;
}

export function buildActivityLog(
  meeting: MeetingRecord,
  asOf: ISODate = DEMO_AS_OF_DATE,
): ActivityEvent[] {
  assertISODate(asOf);
  const missingOwner = meeting.actionItems.filter((action) => !action.owner).length;
  const missingDueDate = meeting.actionItems.filter((action) => !action.dueDate).length;
  const open = meeting.actionItems.filter((action) => action.status !== "完了");
  const overdue = meeting.actionItems.filter((action) => isActionOverdue(action, asOf));
  const reminderCandidates = meeting.actionItems.filter(
    (action) => reminderReason(action, asOf) !== null,
  );
  const baseline: ActivityEvent[] = [
    {
      id: `${meeting.id}-activity-extract`,
      phase: "Extract",
      actor: "AI",
      timestamp: meeting.heldAt,
      title: "決定事項とAction Itemを分離",
      detail: `決定事項${meeting.decisions.length}件、Action Item${meeting.actionItems.length}件を根拠付きで抽出しました。`,
      actionId: null,
    },
    {
      id: `${meeting.id}-activity-assign`,
      phase: "Assign",
      actor: "AI",
      timestamp: meeting.heldAt,
      title: "Owner / Due Dateを整理",
      detail: `担当者未設定${missingOwner}件、期限未設定${missingDueDate}件。未記載情報は補完していません。`,
      actionId: null,
    },
    {
      id: `${meeting.id}-activity-monitor-${asOf}`,
      phase: "Monitor",
      actor: "通常コード",
      timestamp: activityTimestamp(asOf, "09:00"),
      title: "進捗状態を確認",
      detail: `未完了${open.length}件、Blocked${open.filter((action) => action.status === "Blocked").length}件を確認しました。`,
      actionId: null,
    },
    {
      id: `${meeting.id}-activity-delay-${asOf}`,
      phase: "Delay",
      actor: "通常コード",
      timestamp: activityTimestamp(asOf, "09:01"),
      title: "Due Date × Statusで遅延判定",
      detail: `期限超過${overdue.length}件。完了済みActionは遅延対象から除外しました。`,
      actionId: null,
    },
    {
      id: `${meeting.id}-activity-follow-up-${asOf}`,
      phase: "Follow-up",
      actor: "AI",
      timestamp: activityTimestamp(asOf, "09:02"),
      title: "Follow-up候補を準備",
      detail: `Reminder Draft候補${reminderCandidates.length}件と次回Agenda DraftをHuman Review用に準備しました。自動送信は行いません。`,
      actionId: null,
    },
  ];
  const humanEvents = meeting.activityLog
    .filter((event) => event.actor === "Human")
    .map((event) => ({ ...event }));
  return [...baseline, ...humanEvents];
}

function requireHumanActor(actor: string): string {
  const normalized = actor.trim();
  if (!normalized) throw new Error("Human操作の実行者名は必須です。");
  return normalized;
}

export function updateActionStatus(
  meeting: MeetingRecord,
  actionId: string,
  status: ActionStatus,
  actor: string,
  timestamp: string,
): MeetingRecord {
  const human = requireHumanActor(actor);
  const current = requireAction(meeting, actionId);
  const actionItems = meeting.actionItems.map((action) =>
    action.id === actionId ? { ...action, status } : { ...action },
  );
  const event: ActivityEvent = {
    id: `${meeting.id}-human-status-${stableToken(`${actionId}|${status}|${timestamp}|${human}`)}`,
    phase: "Monitor",
    actor: "Human",
    timestamp,
    title: "Statusを更新",
    detail: `${human}が「${current.task}」を「${current.status}」から「${status}」へ更新しました。`,
    actionId,
  };
  return {
    ...meeting,
    actionItems,
    activityLog: [...meeting.activityLog.map((item) => ({ ...item })), event],
  };
}

export function completeActionInformation(
  meeting: MeetingRecord,
  actionId: string,
  completion: ActionInformationCompletion,
  actor: string,
  timestamp: string,
): MeetingRecord {
  const human = requireHumanActor(actor);
  const current = requireAction(meeting, actionId);
  const hasOwner = Object.prototype.hasOwnProperty.call(completion, "owner");
  const hasDueDate = Object.prototype.hasOwnProperty.call(completion, "dueDate");
  const nextOwner = hasOwner ? normalizeOwner(completion.owner ?? undefined) : current.owner;
  const nextDueDate = hasDueDate ? (completion.dueDate ?? null) : current.dueDate;
  if (nextDueDate) assertISODate(nextDueDate);
  const missingInformation = detectMissingInformation({
    owner: nextOwner,
    dueDate: nextDueDate,
  });
  const actionItems = meeting.actionItems.map((action) =>
    action.id === actionId
      ? {
          ...action,
          owner: nextOwner,
          dueDate: nextDueDate,
          missingInformation,
          needsReview: action.confidence === "低" || missingInformation.length > 0,
        }
      : { ...action },
  );
  const changedFields = [
    hasOwner ? "担当者" : null,
    hasDueDate ? "期限" : null,
  ].filter((value): value is string => Boolean(value));
  const event: ActivityEvent = {
    id: `${meeting.id}-human-assign-${stableToken(`${actionId}|${timestamp}|${human}|${changedFields.join("/")}`)}`,
    phase: "Assign",
    actor: "Human",
    timestamp,
    title: "不足情報を補完",
    detail: `${human}が「${current.task}」の${changedFields.join("・") || "情報"}を補完しました。AIによる推測値は使用していません。`,
    actionId,
  };
  return {
    ...meeting,
    actionItems,
    activityLog: [...meeting.activityLog.map((item) => ({ ...item })), event],
  };
}
