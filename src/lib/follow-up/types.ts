export type ISODate = `${number}-${number}-${number}`;

export const ACTION_STATUSES = ["未着手", "進行中", "完了", "Blocked"] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export type Confidence = "高" | "中" | "低";
export type EvidenceSource = "議事録" | "会議メモ";
export type MissingField = "Owner" | "Due Date";

export interface EvidenceReference {
  source: EvidenceSource;
  line: number;
  locator: string;
  quote: string;
}

export interface Decision {
  id: string;
  statement: string;
  source: EvidenceReference[];
  confidence: Confidence;
  needsReview: boolean;
}

export interface MissingInformation {
  field: MissingField;
  label: "担当者" | "期限";
  reason: string;
}

export interface ActionItem {
  id: string;
  task: string;
  owner: string | null;
  dueDate: ISODate | null;
  status: ActionStatus;
  source: EvidenceReference[];
  confidence: Confidence;
  needsReview: boolean;
  missingInformation: MissingInformation[];
  dependsOnActionIds: string[];
}

export type ActivityPhase =
  | "Extract"
  | "Assign"
  | "Monitor"
  | "Delay"
  | "Follow-up";

export type ActivityActor = "AI" | "通常コード" | "Human";

export interface ActivityEvent {
  id: string;
  phase: ActivityPhase;
  actor: ActivityActor;
  timestamp: string;
  title: string;
  detail: string;
  actionId: string | null;
}

export interface MeetingInput {
  id?: string;
  title: string;
  heldAt: string;
  participants: string[];
  minutes: string;
  notes: string;
}

export interface MeetingRecord extends Omit<MeetingInput, "id"> {
  id: string;
  decisions: Decision[];
  actionItems: ActionItem[];
  activityLog: ActivityEvent[];
}

export const DASHBOARD_BUCKETS = [
  "期限超過",
  "今日",
  "期限接近",
  "今週",
  "未設定",
] as const;

export type DashboardBucket = (typeof DASHBOARD_BUCKETS)[number];

export interface DashboardAction {
  meetingId: string;
  meetingTitle: string;
  action: ActionItem;
  bucket: DashboardBucket | "今後";
  daysUntilDue: number | null;
}

export interface FollowUpDashboard {
  asOf: ISODate;
  buckets: Record<DashboardBucket, DashboardAction[]>;
  future: DashboardAction[];
  counts: {
    total: number;
    open: number;
    completed: number;
    blocked: number;
    overdue: number;
    needsReview: number;
  };
}

export interface ImpactedAction {
  actionId: string;
  task: string;
  owner: string | null;
  dueDate: ISODate | null;
  relation: "直接" | "間接";
}

export interface BlockedImpactAnalysis {
  blockedActionId: string;
  blockedTask: string;
  impactLevel: "なし" | "注意" | "重大";
  impactedActions: ImpactedAction[];
  summary: string;
  nextQuestions: string[];
  proposesChanges: false;
  humanReviewRequired: true;
}

export interface ReminderDraft {
  id: string;
  meetingId: string;
  actionId: string;
  recipient: string | null;
  reason: "期限接近" | "期限超過";
  subject: string;
  body: string;
  status: "Human Review待ち";
  autoSend: false;
  humanReviewRequired: true;
}

export interface AgendaAction {
  actionId: string;
  task: string;
  owner: string | null;
  dueDate: ISODate | null;
  status: ActionStatus;
}

export interface AgendaBlocker {
  actionId: string;
  task: string;
  impactSummary: string;
}

export interface NextAgendaDraft {
  meetingId: string;
  title: string;
  asOf: ISODate;
  previousDecisions: Decision[];
  unfinishedActions: AgendaAction[];
  blockers: AgendaBlocker[];
  confirmationItems: string[];
  status: "Draft";
  autoPublish: false;
  humanReviewRequired: true;
}

export interface ActionInformationCompletion {
  owner?: string | null;
  dueDate?: ISODate | null;
}
