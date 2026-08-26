# ポートフォリオ掲載用プロンプト

以下をそのまま既存ポートフォリオの実装担当AIへ渡してください。Release Sourceは2026-08-26 JST時点の検証済み実値です。

---

既存ポートフォリオサイトへ、次の作品を新規掲載してください。

既存作品、デザインシステム、Routing、作品data schema、Category定義、公開設定を壊さず、現在の実装方式へ合わせて追加してください。掲載前に親Repositoryの `AGENTS.md` と既存作品の実装例を確認してください。

## Release Source

- Production URL: **https://ai-meeting-follow-up-agent.vercel.app**
- Immutable Vercel deployment URL: **https://ai-meeting-follow-up-agent-etiqkdrl1-shunsoco-stacks-projects.vercel.app**
- GitHub URL: **https://github.com/shunsoco-stack/ai-meeting-follow-up-agent**
- Deployed source commit: **de819d68b1e2ac3a66e1c18dd412654a4265ceef**
- Production QA status: **PASS — smoke / security / responsive 5 views / screenshot 5枚 / runtime error 0**
- GitHub README image status: **PASS — 相対path 5/5、Raw PNG 5/5、Rendered README 5/5、実Browser load 5/5**

上記URLと検証結果をRelease Sourceとして使用し、別のURLへ置換しないでください。

## Product Identity

- 作品名: AI会議フォローアップエージェント
- Slug: `ai-meeting-follow-up-agent`
- カテゴリ: AIエージェント
- サブカテゴリ: 会議・タスクフォローエージェント
- Label: Concept Project / 自主制作
- Primary CTA: アプリを試す ↗
- Secondary CTA: GitHubを見る
- 専用アイコン: Meeting + Checklist + AI Nodes

## 最重要の差別化

既存の「AI議事録作成アプリ」と別作品であることを、Card、Hero、Overview、Workflowで明確にしてください。

| 作品 | 役割 |
| --- | --- |
| AI議事録作成アプリ | 会議内容をまとめる |
| AI会議フォローアップエージェント | 会議終了後のActionを継続追跡する |

本作品を「議事録からToDoを抜くツール」とだけ説明しないでください。価値は `Meeting → Actions → Ownership → Monitoring → Delay → Follow-up → Next Meeting` の継続管理です。

## Portfolio Card

### Title

AI会議フォローアップエージェント

### Description

会議後のDecisionとActionを根拠付きで分離し、Owner・Due Dateの不足補完、進捗、遅延、Blocked影響、Reminder Draft、次回AgendaまでをHuman-in-the-loopで継続管理する会議フォローAgent。

### Highlights

- Decision / Action Separation
- Evidence-grounded Extraction
- Missing Information Review
- Deterministic Delay Detection
- Blocker Impact / Re-plan Draft
- Reminder + Next Agenda
- Human-in-the-loop

### Technology Tags

- Next.js 16
- React 19
- TypeScript
- Vitest
- Playwright
- Vercel

Card thumbnailには `docs/screenshots/04-follow-up-dashboard.png` を使用してください。

## Detail Hero

- Eyebrow: AI Agent · Meeting Execution
- Heading: 会議を、実行に変える。
- Subheading: 議事録を作って終わりにしない。決定とActionを根拠付きで追跡し、次の会議までつなげます。
- Supporting line: 要約は入力。価値は会議後。
- Primary CTA: アプリを試す ↗ → **https://ai-meeting-follow-up-agent.vercel.app**
- Secondary CTA: GitHubを見る → **https://github.com/shunsoco-stack/ai-meeting-follow-up-agent**

Primary CTAはDetailを開いた直後に見える位置へ置いてください。外部Linkは既存サイトの安全なLink componentと `rel` 方針へ合わせます。

## Overview

会議で決まったActionは、議事録が完成しただけでは実行されません。担当者や期限の不足、複数会議に散らばるTask、進捗更新、期限超過、Blocker、担当者への確認、次回会議への持ち越しを継続して扱う必要があります。

本作品は、議事録・会議メモからDecisionとAction Itemを分離し、各ActionへEvidence、Owner、Due Date、Status、Confidenceを付けます。不明なOwnerや期限は推測せず、Human Reviewで補完します。期限判定はAIではなく通常コードで行い、Blocked時は関連Actionへの影響と次に確認すべきことをDraftとして提示します。

Reminderは自動送信せず、次回Agendaも既存Taskを変更しません。AIは整理・検出・Draftまでを担当し、確定と実行は人が行います。

## Workflow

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

さらにDetail内で、次の長期的な価値を示してください。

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

## Detail Features

### Follow-up Dashboard

未完了、期限超過、今日が期限、期限接近、今週、Blocked、Needs Reviewを複数会議横断で表示します。要約件数ではなく「次に誰が何を確認するか」を中心にしてください。

### Meeting Input

会議タイトル、日時、参加者、議事録、会議メモを入力し、DecisionとActionを抽出します。Demoでは開発定例、営業会議、プロジェクト進捗会議を選択できます。

### Decision / Action Separation

決まった方針・合意と、担当者が実行するTaskを別Entityとして扱います。DecisionへOwnerやDue Dateを無理に付与しません。

### Evidence

Action Itemが議事録・会議メモのどこから抽出されたか、発言時刻または行と引用を表示します。Action編集後もEvidence原文を保持します。

### Missing Information / Human Completion

OwnerまたはDue Dateが明記されていない場合は「未設定 — 補完が必要」と表示します。AIは候補を勝手に確定せず、人がEvidenceを確認して入力します。

### Progress / Delay

Statusは未着手、進行中、完了、Blockedです。変更はHuman操作だけで行います。

期限判定は次の通常コードです。

~~~text
期限超過 = Due Date < 基準日 AND Status != 完了
今日     = Due Date == 基準日 AND Status != 完了
期限接近 = 基準日の1〜2日後 AND Status != 完了
今週     = 基準日の3〜7日後 AND Status != 完了
期限未定 = Due Date is null
~~~

Due DateがないTaskは期限超過にしません。Blockedは別signalとして表示します。

### Blocker Impact / Agent Re-plan

Blocked Taskの根拠、関連Actionへの影響、次に確認すべきことをDraftとして提示します。Owner、期限、Status、依存関係は自動変更しません。

### Reminder Draft

期限接近・期限超過Taskについて、担当者への確認文を生成します。編集、Review、コピーはできますが、メール・チャット送信機能はありません。

### Meeting-to-Meeting Continuity

前回決定事項、未完了Task、Blocker、確認事項を分け、次回会議のAgenda Draftを生成します。Agenda生成は既存Taskを変更しません。

### Activity Log

`Extract → Assign → Monitor → Delay → Follow-up` をactor、timestamp、対象、変更内容とともに表示します。

## Demo Data

基準日は2026-08-26 JST。人名、会社名、会議内容はすべて架空です。

| Meeting | Decisions | Actions | Showcase |
| --- | ---: | ---: | --- |
| 開発定例 | 2 | 4 | ベンダー回答待ちのBlocked、今日の期限、Due不足 |
| 営業会議 | 2 | 4 | 期限超過Task、Reminder Draft、Owner不足 |
| プロジェクト進捗会議 | 2 | 5 | 移行Blocker、後続Dry Run、完了Task、Owner不足 |

初期値:

- Action Item: 13
- 未完了: 12
- 期限超過: 2
- 今日が期限: 1
- Blocked: 2
- Needs Review: 4
- Decision: 6

この数値は固定Demo Dataの初期状態であり、一般的な導入効果として表現しないでください。

## Human-in-the-loop / Guardrails

Agentは次を実行しません。

- 根拠のないOwner・Due Dateの補完
- Taskの自動完了
- Owner変更
- Due Date変更
- Status変更
- Re-planの自動適用
- Reminderの自動送信
- AgendaからのTask自動変更

「完全自律」「自動で担当変更」「自動送信」「外部Task管理へ登録済み」など、未実装機能を想起させる表現は禁止します。

## Engineering Highlights

- DecisionとAction Itemの型分離
- Evidence Source / locator / quote
- nullable Owner / Due DateとMissing field
- ConfidenceとMissing Informationの分離
- 重複しない期限bucket
- JST固定基準日の決定論的Delay判定
- BlockedとOverdueのsignal分離
- Dependencyを使う影響分析Draft
- Reminder copy-only boundary
- Human actorを持つActivity Log
- Health endpointでcode-only / auto-send OFF / Human Review必須を公開
- Secret Scan、Production、Responsive、Screenshot、GitHub image verification

## Architecture

~~~text
Next.js App Router
├─ Follow-up Workbench
├─ Browser-local Demo State
├─ Deterministic Domain Logic
│  ├─ Delay / Follow-up buckets
│  ├─ Missing Information
│  ├─ Blocker impact
│  └─ Demo Draft generation
├─ Human-in-the-loop mutation boundary
├─ Activity Log
└─ Health endpoint
~~~

External LLM、音声文字起こし、Database、Authentication、Email、Chat、Calendar、Task管理APIは接続していません。

## Screenshots

検証済みの同一Vercel Productionから取得した5画像だけを使用してください。

| # | Source | Title | Alt text |
| ---: | --- | --- | --- |
| 1 | `docs/screenshots/01-meeting-input.png` | Meeting Input | 会議タイトル・日時・参加者・議事録・会議メモを入力する画面 |
| 2 | `docs/screenshots/02-decisions-action-items.png` | Decisions / Action Items | 決定事項とAction Itemを分離し抽出根拠を確認する画面 |
| 3 | `docs/screenshots/03-missing-owner-due-date.png` | Missing Owner / Due Date | 不明な担当者と期限を人が補完するReview Queue画面 |
| 4 | `docs/screenshots/04-follow-up-dashboard.png` | Follow-up Dashboard | 未完了・期限超過・Blocked・要確認を会議横断で追跡する画面 |
| 5 | `docs/screenshots/05-reminder-next-agenda.png` | Reminder / Next Agenda | 自動送信しないReminderと次回Agenda Draftを確認する画面 |

- Card thumbnailとDetail Heroには4枚目を使用
- 5枚すべてをGalleryで閲覧可能にする
- 画像を歪めない
- Alt textを空にしない
- 他作品の画像を流用しない
- AI生成の偽UI画像へ置換しない
- Portfolioへcopyする場合は作品固有Directoryへ保存

専用アイコンは元Repositoryの `src/app/icon.svg` を使用し、別作品のマイクIconへ置換しないでください。

## Responsive / Accessibility

- DesktopではDashboardの俯瞰、Action table、Evidence、Agent Attentionを読みやすく表示
- Mobile 390pxではActionをCard化または安全にscroll
- 横overflowなし
- Touch Target 44px以上
- Semantic heading / table / blockquote
- Keyboard操作とVisible focus
- Drawer / Dialogのfocus trap、Escape、focus return
- 状態を色だけで表現しない
- Reduced Motion対応
- Screenshot GalleryのAltを空にしない

## Known Limitations

- 固定Demo Dataを使うConcept Project
- External LLM、音声文字起こし、外部送信なし
- Browser-local stateのみ
- 認証、組織権限、共有、永続Databaseなし
- 祝日・営業時間・組織固有SLAは未考慮
- ReminderとAgendaはDraftのみ
- 実在する機密会議での本番利用を想定しない

## Existing Site Protection

- 既存作品を削除しない
- 既存URL、Category、Design tokenを変更しない
- Global CSSを大規模に上書きしない
- 既存Componentを優先して再利用
- 同一slugを重複登録しない
- Repositoryを再初期化しない
- Production Secretや `.env` を変更しない
- 他作品の画像・Iconを上書きしない
- 無関係な変更を含めない

## Verification

親Portfolioに存在する範囲で実行してください。

~~~bash
npm run lint
npm run typecheck
npm run test
npm run build
~~~

追加確認:

- CardとDetailが表示される
- Detail上部にPrimary CTAがある
- Production URLとGitHub URLが実値である
- 5画像と専用Iconが表示される
- Category / Subcategory / Concept Projectが正しい
- AI議事録作成アプリとの差がCardとDetailで理解できる
- Mobile 390pxで横overflowがない
- Keyboard操作とfocusが有効
- Console errorがない
- 既存作品にRegressionがない
- 未実装のLLM、自動送信、Database、外部Task更新を実装済みと書いていない
- Git差分が掲載に必要な範囲だけである

## Completion Report

作業完了時は、作品名、Category、Card copy、Detail sections、Production URL、GitHub URL、Icon、Screenshot 5枚、変更ファイル、Responsive、Accessibility、lint、typecheck、test、build、Link確認、既存作品Regression、未対応事項、既知の制約を報告してください。

---
