# AI会議フォローアップエージェント

> **Concept Project / 自主制作**<br>
> 会議名、人物名、企業名、議事録、Action Itemはすべて架空のデモデータです。

会議終了後の議事録・メモから、DecisionとAction Itemを根拠付きで分離し、Owner / Due Date、不足情報、進捗、遅延、Blocker、Reminder Draft、次回会議のAgenda Draftまでを継続管理する、会議・タスクフォロー向けAIエージェントです。

**会議を、実行に変える。**<br>
議事録を作って終わりにせず、会議後のExecutionを次の会議までつなぎます。

## Release Links

| Link | URL | Status |
| --- | --- | --- |
| Vercel Production | [ai-meeting-follow-up-agent.vercel.app](https://ai-meeting-follow-up-agent.vercel.app) | READY / Production |
| Immutable deployment | [ai-meeting-follow-up-agent-etiqkdrl1-shunsoco-stacks-projects.vercel.app](https://ai-meeting-follow-up-agent-etiqkdrl1-shunsoco-stacks-projects.vercel.app) | `dpl_7A6Vn21DDZkMr8mHGn7eGJ1Y3dRc` |
| Public GitHub | [github.com/shunsoco-stack/ai-meeting-follow-up-agent](https://github.com/shunsoco-stack/ai-meeting-follow-up-agent) | Public / README画像 5/5 PASS |

公開結果、Screenshot、GitHub UI確認は [docs/QA.md](docs/QA.md) に、撮影条件と画像台帳は [docs/screenshots/README.md](docs/screenshots/README.md) に記録します。未確認の項目をPASSとは表記しません。

## AI議事録作成アプリとの違い

| | AI議事録作成アプリ | AI会議フォローアップエージェント |
| --- | --- | --- |
| 主目的 | 会議内容をまとめる | 会議後のActionを追跡する |
| 主な入力 | 音声、文字起こし | 議事録、会議メモ、決定事項の根拠 |
| 中心画面 | 要約、議題、発言内容 | 未完了、Owner、Due Date、Blocked、期限超過 |
| 時間軸 | 会議開始から議事録完成まで | 会議終了後から次回会議まで |
| 成果物 | 読める議事録 | 実行可能なAction、Follow-up、次回Agenda |
| Human-in-the-loop | 内容の校正 | 不足情報補完、Status更新、Draft確認 |

本作品の初期画面は録音や要約ではなく、複数会議を横断して未完了Actionを確認する **Follow-up Dashboard** です。マイク、波形、文字起こしを主役にせず、次の流れを製品の中心に置いています。

~~~text
Meeting
  ↓
Actions
  ↓
Ownership
  ↓
Monitoring
  ↓
Delay
  ↓
Follow-up
  ↓
Next Meeting
~~~

## Agent Workflow

~~~text
Meeting Notes
  ↓
Decision Extraction
  ↓
Action Items
  ↓
Owner / Due Date
  ↓
Missing Information
  ↓
Follow-up Plan
  ↓
Progress Update
  ↓
Delay Detection
  ↓
Reminder Draft
  ↓
Human Review
~~~

画面上のActivity Logでは、この長いWorkflowを `Extract → Assign → Monitor → Delay → Follow-up` の5種類へ集約して表示します。

## 主な機能

### Follow-up Dashboard

基準日をもとに、会議横断で次の状態を確認できます。

- 未完了Action
- 期限超過
- 今日が期限
- 期限接近
- 今週が期限
- Blocked
- Owner / Due Dateの不足
- 次回会議へ引き継ぐ確認事項

### Meeting Input

最低限の入力項目は次の5つです。

- 会議タイトル
- 日時
- 参加者
- 議事録
- 会議メモ

Demo Modeでは「開発定例」「営業会議」「プロジェクト進捗会議」を選択し、APIキーなしで主要フローを確認できます。

### Decision Extraction

「決まったこと」と「誰かが実行すること」を別の型として扱います。

- **Decision**: 方針、承認、合意、日程など、会議で確定した内容
- **Action Item**: 実行対象、担当、期限、進捗を追跡するTask

DecisionへOwnerやDue Dateを無理に持たせず、Action Itemとの混同を防ぎます。

### Structured Action Items

各Action Itemは次の情報を持ちます。

| Field | Meaning |
| --- | --- |
| Task | 実行する内容 |
| Owner | 担当者。根拠がなければ未設定 |
| Due Date | 期限。根拠がなければ未設定 |
| Status | 未着手 / 進行中 / 完了 / Blocked |
| Source | 議事録または会議メモの参照位置 |
| Confidence | 抽出信頼度 |
| Needs Review | 不足情報または低信頼のHuman Review表示 |

### Evidence

DecisionとAction Itemから、抽出元の発言時刻・行・引用へ移動できます。Actionの文言をユーザーが編集しても、抽出根拠であるEvidenceは原文として保持します。

### Missing Information / Human Completion

「資料作成を進める」のように担当者や期限が明記されていない場合は、次のように不足を表示します。

~~~text
Task: 資料作成を進める
Owner: 未設定 — 補完が必要
Due Date: 未設定 — 補完が必要
~~~

AIは参加者や日付から勝手に補完しません。ユーザーがEvidenceを確認し、Owner / Due Dateを入力してからTaskへ反映します。「未定として保留」もHuman decisionとして記録できます。

### Progress Update

Statusはユーザーが明示的に更新します。

- 未着手
- 進行中
- 完了
- Blocked

期限を過ぎてもAgentがStatusを完了へ変更することはありません。Blockedへ変更するときは理由を入力し、その理由と依存関係から影響候補を表示します。

### Deterministic Delay Detection

期限判定はAIの文章判断ではなく、JSTの基準日、Due Date、Statusを使う通常コードです。

~~~text
期限超過 = Due Date < 基準日 AND Status != 完了
今日     = Due Date == 基準日 AND Status != 完了
期限接近 = 基準日の1〜2日後 AND Status != 完了
今週     = 基準日の3〜7日後 AND Status != 完了
期限未定 = Due Date is null
~~~

- 期限当日は期限超過にしません。
- 完了済みTaskは期限バケットから除外します。
- Due DateがないTaskは期限超過にせず、Missing Informationとして扱います。
- Blockedは遅延とは別のRisk signalです。期限を過ぎた場合だけ期限超過も併記します。
- Demoの基準日は **2026-08-26（Asia/Tokyo）** です。

### Agent Re-plan

Blocked Taskがある場合、Agentは次をDraftとして提示します。

- Blockerの根拠
- 影響を受ける関連Action
- 次に確認すべきこと
- 次回Agendaへ追加できる質問

Re-planは影響分析と確認事項の提案であり、Owner、Due Date、Status、依存関係を自動変更しません。

### Reminder Draft

期限接近・期限超過Taskについて、Ownerへ状況を確認する文面を生成します。

- 宛先名
- 件名
- Task、期限、現在Statusを含む本文
- Blockerや支援要否の確認
- 元になったAction Item

Draftは編集・レビュー・コピーだけが可能です。メール、チャット、外部サービスへの送信機能はありません。

### Meeting-to-Meeting Continuity

選択した会議について、次回会議用のAgenda Draftを生成します。

1. 前回決定事項
2. 未完了Task
3. Blocker
4. 確認事項

Agenda生成は既存Taskを変更せず、Markdownとしてコピーできます。

## Demo Mode

基準日は2026-08-26 JST、すべて架空データです。

### 1. 開発定例

**開発定例** — 2026-08-25 10:00<br>
参加者: 田中（PM）、佐藤（Backend）、高橋（Platform）、鈴木（SRE）

Decision:

- 検索APIは段階公開とし、初日は社内ユーザーだけを対象にする
- 負荷テスト基準を満たした後、Human Reviewで本番公開可否を判断する

Action:

| Task | Owner | Due | Status | Evidence |
| --- | --- | --- | --- | --- |
| 外部APIベンダーからレート上限回答を取得 | 高橋 | 8/25 | Blocked・期限超過 | 議事録 4行目 |
| ステージングで負荷テストを実施 | 佐藤 | 8/26 | 進行中・今日 | 議事録 5行目 |
| リリース判定チェックリストを更新 | 田中 | 8/28 | 未着手 | 議事録 6行目 |
| 本番監視アラートの閾値を確認 | 鈴木 | 未設定 | 未着手 | 会議メモ 2行目 |

ベンダー回答待ちが負荷テストとリリース判定へ与える直接・間接影響と、次の確認事項を提示します。

### 2. 営業会議

**営業会議** — 2026-08-24 14:00<br>
参加者: 山本（営業責任者）、佐々木（AE）、伊藤（CS）、森（マーケティング）

Decision:

- 北斗商事には全社導入ではなく3部署の有償Pilotを提案する
- 値引きではなく導入支援メニューを追加して提案価値を高める

Action:

| Task | Owner | Due | Status | Evidence |
| --- | --- | --- | --- | --- |
| 北斗商事へPilot条件の確認メール案を作成 | 山本 | 8/25 | 進行中・期限超過 | 議事録 3行目 |
| 導入支援メニューを反映した提案書を更新 | 佐々木 | 8/27 | 未着手 | 議事録 4行目 |
| 類似業界の導入事例を1ページにまとめる | 未設定 | 9/1 | 未着手 | 会議メモ 1行目 |
| 競合比較資料の作成を進める | 未設定 | 未設定 | 未着手 | 会議メモ 2行目 |

期限超過した確認メール案作成TaskについてReminder Draftを生成できますが、自動送信はしません。

### 3. プロジェクト進捗会議

**プロジェクト進捗会議** — 2026-08-26 16:00<br>
参加者: 中村（Project Owner）、小林（PM）、斎藤（移行Lead）、加藤（業務Lead）

Decision:

- Phase 2開始条件はデータ移行Dry Runと業務受入テストの両方の完了
- 現行システムの停止日は次回会議で最終承認する

Action:

| Task | Owner | Due | Status | Evidence |
| --- | --- | --- | --- | --- |
| 結合テスト結果を承認記録へ添付 | 小林 | 8/25 | 完了 | 議事録 3行目 |
| 移行ベンダーから欠損データの再抽出を受領 | 斎藤 | 8/27 | Blocked | 議事録 4行目 |
| データ移行Dry Runを再実施 | 斎藤 | 8/31 | 未着手 | 議事録 5行目 |
| 業務受入テストの確認会を実施 | 加藤 | 8/29 | 進行中 | 議事録 6行目 |
| Steering Committee向け進捗資料を作成 | 未設定 | 9/2 | 未着手 | 会議メモ 2行目 |

欠損データの再抽出待ちがDry RunとPhase 2開始条件へ与える影響を確認できます。

### Demo Initial Metrics

| Metric | Value |
| --- | ---: |
| Action Item | 13 |
| 未完了 | 12 |
| 期限超過 | 2 |
| 今日が期限 | 1 |
| Blocked | 2 |
| Needs Review | 4 |
| Decision | 6 |

これらは固定Demo Dataと2026-08-26の基準日に対する値であり、一般的な業務改善効果を示す数値ではありません。

## Screenshots

### 1. Meeting Input

![会議タイトル・日時・参加者・議事録・会議メモを入力するMeeting Input画面](docs/screenshots/01-meeting-input.png)

### 2. Decisions / Action Items

![決定事項とAction Itemを分離し抽出根拠を確認するレビュー画面](docs/screenshots/02-decisions-action-items.png)

### 3. Missing Owner / Due Date

![担当者と期限が不明なAction Itemを人が補完するReview Queue画面](docs/screenshots/03-missing-owner-due-date.png)

### 4. Follow-up Dashboard

![未完了・期限超過・Blocked・要確認を会議横断で追跡するDashboard画面](docs/screenshots/04-follow-up-dashboard.png)

### 5. Reminder / Next Agenda

![自動送信しないReminder Draftと次回会議Agenda Draftの確認画面](docs/screenshots/05-reminder-next-agenda.png)

5枚は同一Vercel Production deploymentから取得し、GitHubのRendered READMEと実ブラウザで5/5の表示を確認済みです。

## Human-in-the-loop Guardrails

Agentは次を自動実行しません。

- 根拠のないOwner設定
- 根拠のないDue Date設定
- Taskの完了判定
- Owner変更
- Due Date変更
- Status変更
- Re-planの自動適用
- Reminderの自動送信
- Agenda Draftによる既存Taskの変更

Human Reviewの結果はActivity Logへ残し、AI抽出、通常コードの判定、人の確定を画面上で区別します。

## Domain Model

~~~text
Meeting
├─ participants[]
├─ minutes / notes
├─ decisions[] ── evidence[]
└─ actionItems[]
   ├─ task
   ├─ ownerId?
   ├─ dueDate?
   ├─ status
   ├─ evidence[]
   ├─ confidence
   ├─ missingInformation[] / needsReview
   ├─ dependsOnIds[]
   └─ blockerNote?

Action Items
├─ deterministic Follow-up Plan / Delay Detection
├─ Blocker Impact Draft
├─ Reminder Draft ── Human Review ── Copy only
├─ Next Agenda Draft
└─ Activity Log
~~~

### Important Domain Rules

- DecisionとAction Itemを別Entityとして扱う
- Evidenceは議事録または会議メモの出典を保持する
- `ownerId = null` と低ConfidenceのOwner候補を区別する
- `dueDate = null` は期限超過ではない
- Statusの変更主体はHumanのみ
- Follow-up PlanはAction Itemから導出し、期限バケットへ二重計上しない
- ReminderはDraft stateを持ち、送信済みstateを持たない
- Activityへactor、時刻、対象、変更前後を記録する

## Architecture

~~~text
Next.js App Router
├─ Client Workbench
│  ├─ Follow-up Dashboard
│  ├─ Meeting Input / Extraction Review
│  ├─ Review Queue / Action Tracker
│  ├─ Reminder / Next Agenda
│  └─ Activity Log
├─ Browser-local Demo State
├─ Deterministic Domain Logic
│  ├─ Due-date buckets / Delay Detection
│  ├─ Missing Information
│  ├─ Blocker relationship analysis
│  └─ Demo Draft generation
├─ Human-in-the-loop mutation boundary
└─ Health endpoint
~~~

Demo Modeは外部LLM、メール、チャット、Task管理API、Databaseへ接続しません。AI AgentのWorkflow、説明可能性、Human Reviewを評価するため、固定fixtureと決定論的なロジックで再現します。

## Dedicated Icon

専用アイコンは **Meeting + Checklist + AI Nodes** を表現します。会議カード、チェック項目、接続されたAI nodeを一つの記号へまとめ、既存のマイク中心の議事録アイコンと区別しています。

## Tech Stack

- Next.js 16 App Router
- React 19
- TypeScript 5.9
- Lucide React
- CSS
- Vitest / Testing Library / jsdom
- Playwright
- Vercel

## Local Development

Node.js 24系を使用します。

~~~bash
cd ai-meeting-follow-up-agent
npm install
npm run dev
~~~

Demo ModeにCredentialは不要です。Production URLをmetadataへ反映するときだけ、必要に応じて `.env.local` へ次を設定します。

~~~text
NEXT_PUBLIC_SITE_URL=https://<your-project>.vercel.app
~~~

秘密値に `NEXT_PUBLIC_` を付けないでください。`.env.local` はGitへcommitしません。

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local development |
| `npm run build` | Production build |
| `npm run start` | Built appを起動 |
| `npm run lint` | ESLint |
| `npm run typecheck` | Next route type生成＋TypeScript |
| `npm test` | Vitest |
| `npm run verify` | lint / typecheck / test / build |
| `npm run secret:scan` | Workspaceと利用可能なGit履歴のSecret scan |
| `npm run verify:production -- <URL>` | Production smoke test |
| `npm run verify:responsive -- <URL>` | Mobile / responsive browser QA |
| `npm run capture:production -- <URL>` | Productionから5画像を取得 |
| `npm run verify:github -- <GitHub URL> --ref main` | Public GitHubとREADME画像を検証 |

## Verification and Release

~~~bash
npm run verify
npm run secret:scan

# Vercel Production公開後
npm run verify:production -- https://ai-meeting-follow-up-agent.vercel.app
npm run verify:responsive -- https://ai-meeting-follow-up-agent.vercel.app
npm run capture:production -- https://ai-meeting-follow-up-agent.vercel.app

# Public GitHubへpush後
npm run verify:github -- https://github.com/shunsoco-stack/ai-meeting-follow-up-agent --ref main
~~~

Vercel、GitHub、Screenshotの実測結果は [docs/QA.md](docs/QA.md) に記録しています。

## Security / Privacy

- Demo Dataは完全架空
- API Key不要
- 外部AI送信なし
- Reminder自動送信なし
- CSP、frame deny、MIME sniff防止、Referrer Policy、Permissions Policy
- `X-Powered-By`を公開しない
- Production公開前にWorkspaceとGit履歴をSecret Scan
- 実在の機密会議を入力する本番システムとしては使用しない

## Known Limitations

- 固定Demo Dataを使うConcept Project
- 外部LLM、音声文字起こし、メール、チャット、Calendar、Task管理APIは未接続
- Browser-local stateのみで、認証・組織分離・共有・永続Databaseなし
- 祝日・営業時間・組織固有SLAは考慮しない
- Blocker impactはDemo用の依存関係に基づく説明候補
- Reminder / AgendaはDraftであり、自動送信・自動登録しない
- 実務上の人事、契約、法務、業務判断を代替しない

## Portfolio Handoff

既存ポートフォリオへ本作品を追加するための貼り付け用プロンプトは [docs/PORTFOLIO_PROMPT.md](docs/PORTFOLIO_PROMPT.md) にあります。
