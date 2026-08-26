# QA / Release Gate

対象: **AI会議フォローアップエージェント**

Local実装、Vercel Production、Screenshot、Public GitHubを分離して実測値を記録したRelease台帳です。

## Release Record

| Field | Value |
| --- | --- |
| Production URL | `https://ai-meeting-follow-up-agent.vercel.app` |
| Immutable deployment | `https://ai-meeting-follow-up-agent-etiqkdrl1-shunsoco-stacks-projects.vercel.app` |
| Vercel project | `ai-meeting-follow-up-agent` |
| Vercel project ID | `prj_oWjpSaD7oC49BumZ6zxu3xSBeCQ6` |
| Vercel team | `shunsoco-stacks-projects` |
| Deployment ID | `dpl_7A6Vn21DDZkMr8mHGn7eGJ1Y3dRc` |
| Deployment created | `2026-08-26 19:50:33 +09:00` |
| Deployed source commit | `de819d68b1e2ac3a66e1c18dd412654a4265ceef` |
| GitHub URL | `https://github.com/shunsoco-stack/ai-meeting-follow-up-agent` |
| Local quality gate | PASS |
| Secret scan | PASS — Workspace 0 / Git history 0 |
| Production smoke | PASS |
| Responsive QA | PASS — 5/5 views at 390×844 |
| Screenshot capture | PASS — 5/5 |
| GitHub public release | PASS — Public / `main` |
| GitHub README images | PASS — 5/5 |
| QA operator | `Codex / shunsoco-stack` |

## 1. Local Quality Gate

~~~bash
npm install
npm run verify
npm run secret:scan
~~~

| Check | Expected | Result |
| --- | --- | --- |
| ESLint | 0 errors | PASS — 0 errors |
| Next route type generation | PASS | PASS |
| TypeScript | 0 errors | PASS — 0 errors |
| Vitest | 全test PASS | PASS — 10/10 |
| Next.js Production build | PASS | PASS — Next.js 16.3.3 |
| Workspace Secret Scan | 0 findings | PASS — 40 text files / 0 findings |
| Git history Secret Scan | 0 findings、または独立Repository作成前として明示 | PASS — 4 commits / 0 findings |

## 2. Domain Rule Acceptance

基準日: **2026-08-26 / Asia/Tokyo**

- [x] `Due Date < 基準日` かつ未完了だけを期限超過にする
- [x] 期限当日は期限超過にしない
- [x] 完了済みTaskを期限バケットから除外する
- [x] 1〜2日後を期限接近にする
- [x] 3〜7日後を今週にする
- [x] 同じTaskを複数の期限バケットへ計上しない
- [x] Due Date未設定を期限超過にせずMissing Informationへ分類する
- [x] Blockedと期限超過を別のsignalとして扱う
- [x] Statusを期限や文面から自動変更しない
- [x] Owner / Due Dateを根拠なしに補完しない
- [x] DecisionとAction Itemを別Entityとして扱う
- [x] EvidenceのSource type、locator、quoteを保持する
- [x] Action編集後もEvidence原文を保持する

## 3. Demo Regression

### Meetings

| Demo | Expected Decisions | Expected Actions | Distinctive state |
| --- | ---: | ---: | --- |
| 開発定例 | 2 | 4 | Overdue + Blocked 1 / Today 1 / Missing 1 |
| 営業会議 | 2 | 4 | Overdue 1 / Missing 2 |
| プロジェクト進捗会議 | 2 | 5 | Completed 1 / Blocked 1 / Missing 1 |

### Initial KPI

| Metric | Expected | Result |
| --- | ---: | --- |
| Meeting | 3 | PASS — 3 |
| Decision | 6 | PASS — 6 |
| Action Item | 13 | PASS — 13 |
| 未完了 | 12 | PASS — 12 |
| 期限超過 | 2 | PASS — 2 |
| 今日が期限 | 1 | PASS — 1 |
| Blocked | 2 | PASS — 2 |
| Needs Review | 4 | PASS — 4 |

### Representative Cases

- [x] 開発定例「外部APIベンダーからレート上限回答を取得」が8月25日期限・Blocked・1日超過
- [x] 営業会議「北斗商事へPilot条件の確認メール案を作成」が8月25日期限・進行中・1日超過
- [x] 開発定例「ステージングで負荷テストを実施」が8月26日期限・今日
- [x] 4件のOwnerまたはDue Date不足がReview Queueへ表示
- [x] 開発定例とプロジェクト進捗会議にBlockedが1件ずつある
- [x] プロジェクト進捗会議「結合テスト結果を承認記録へ添付」だけが完了済み

## 4. Extraction / Evidence Acceptance

- [x] Meeting Inputに会議タイトル、日時、参加者、議事録、会議メモがある
- [x] 3つのDemo meetingを選択できる
- [x] DecisionとAction Itemを別セクションで表示する
- [x] Action ItemにTask、Owner、Due Date、Status、Source、Confidence / Needs Reviewを表示する
- [x] Source操作からEvidenceを確認できる
- [x] Evidenceへ発言時刻または会議メモのlocatorがある
- [x] Missing Owner / Due Dateへ推測値を表示しない
- [x] 人が補完した値だけをTaskへ反映する
- [x] 「未定として保留」をHuman decisionとして記録できる

## 5. Follow-up / Delay Acceptance

- [x] Dashboardに未完了、期限超過、Blocked、Needs ReviewのKPIがある
- [x] 期限超過、今日、期限接近、今週、期限未設定へ分類する
- [x] Statusを未着手、進行中、完了、Blockedへ更新できる
- [x] Status変更がユーザー操作からのみ発生する
- [x] Blocked理由はEvidence原文の範囲で扱い、推測で補完しない
- [x] 関連Actionへの影響候補を表示する
- [x] 次に確認すべきことを提示する
- [x] Re-plan DraftがOwner / Due Date / Statusを変更しない
- [x] 確認事項をDraftとして提示し、既存Taskへ自動反映しない

## 6. Reminder / Continuity Acceptance

- [x] 期限接近または期限超過TaskからReminder Draftを生成できる
- [x] ReminderへOwner、Task、Due Date、Statusを表示する
- [x] Owner不明TaskではReminder生成を停止しReview Queueへ誘導する
- [x] Reminderを編集できる
- [x] ReminderがHuman Review待ちとして表示される
- [x] Reminderをコピーできる
- [x] 「自動送信されません」を表示する
- [x] メール・チャットの送信Buttonが存在しない
- [x] Agenda Draftへ前回決定事項、未完了Task、Blocker、確認事項を分離して表示する
- [x] Agenda Draft生成が既存Taskを変更しない
- [x] Agenda DraftをMarkdownとしてコピーできる

## 7. Human-in-the-loop Guardrails

- [x] AIがTaskを自動完了しない
- [x] AIがOwnerを自動変更しない
- [x] AIがDue Dateを自動変更しない
- [x] AIがStatusを自動変更しない
- [x] AIがRe-planを自動適用しない
- [x] AIがReminderを自動送信しない
- [x] AI抽出、通常コード判定、Human確定をUIで区別する
- [x] Activity Logへactor、timestamp、対象、変更内容を記録する
- [x] Activity LogでExtract / Assign / Monitor / Delay / Follow-upを確認できる

## 8. Accessibility / Responsive QA

想定Mobile viewport: 390×844

- [x] Documentに横overflowがない
- [x] DesktopのAction tableがMobileで安全な横scrollへ変わる
- [x] Mobile navigationのTouch Targetが44px以上
- [x] Native Button / Input / Selectで主要WorkflowをKeyboard操作できる
- [x] `:focus-visible` indicatorがある
- [x] Modal / Dialogを使用せず、Evidenceはinline panelで表示する
- [x] Screen切替を現在地の`aria-current`と見出しで通知する
- [x] Statusを色だけで表現しない
- [x] Evidence quoteを引用表示として読める
- [x] Form labelと補足文が入力欄に関連付く
- [x] `prefers-reduced-motion` へ対応する
- [x] Console error、Page error、Framework overlayがない

実行:

~~~bash
npm run verify:responsive -- https://ai-meeting-follow-up-agent.vercel.app
~~~

Recorded result: **PASS — input / actions / review / dashboard / continuityの5画面、390×844、overflow 0、Browser error 0、送信操作 0**

## 9. Production Smoke / Security

~~~bash
npm run verify:production -- https://ai-meeting-follow-up-agent.vercel.app
~~~

- [x] HomeがHTTP 2xx
- [x] `/api/health` がHTTP 2xx / JSON
- [x] Health identityが `ai-meeting-follow-up-agent`
- [x] Health modeがdeterministic demo
- [x] `delayDetection` がcode-only
- [x] `autoSend` がfalse
- [x] `humanReviewRequired` がtrue
- [x] `autoTaskMutation` がfalse
- [x] Manifest、Icon、Robots、Sitemapが公開される
- [x] Sitemap originがProduction URLと一致する
- [x] CSPが有効
- [x] `X-Content-Type-Options: nosniff`
- [x] Frame埋め込みを拒否する
- [x] Referrer PolicyとPermissions Policyが有効
- [x] `X-Powered-By`を公開しない
- [x] Production runtime error logが0件

Recorded result: **PASS — HTTP/metadata/security/5 direct views、Vercel runtime error 0（直近1時間）**

## 10. Production Screenshots

~~~bash
npm run capture:production -- https://ai-meeting-follow-up-agent.vercel.app
~~~

| # | File | Expected state | Result |
| ---: | --- | --- | --- |
| 1 | `01-meeting-input.png` | 必須入力＋Workflow rail | PASS — 1440×1080 |
| 2 | `02-decisions-action-items.png` | Decision / Action分離＋Evidence | PASS — 1440×1031 |
| 3 | `03-missing-owner-due-date.png` | Missing情報＋Human completion | PASS — 1440×1039 |
| 4 | `04-follow-up-dashboard.png` | KPI＋期限bucket＋Blocked impact | PASS — 1440×1087 |
| 5 | `05-reminder-next-agenda.png` | Reminder Draft＋Next Agenda | PASS — 1440×1000 |

共通確認:

- [x] 5枚すべて同じProduction deploymentから取得
- [x] 1440px幅以上でTextとTableが判読可能
- [x] Loading途中、Toast、Error overlay、focus caretが写っていない
- [x] 実在人物、実企業、Credential、個人情報がない
- [x] 専用IconがMeeting + Checklist + AI Nodesとして判読可能
- [x] 画像を5枚とも目視確認

画像寸法、容量、SHA-256は [screenshots/README.md](screenshots/README.md) へ記録します。

Recorded result: **PASS — 5/5**

## 11. Public GitHub / README Images

Public Repositoryのmain branchを対象に実行しました。

~~~bash
npm run verify:github -- https://github.com/shunsoco-stack/ai-meeting-follow-up-agent --ref main
~~~

- [x] RepositoryがPublic
- [x] README titleが正しい
- [x] READMEへ指定5画像を相対pathで埋め込んでいる
- [x] 5画像のAlt textが空ではない
- [x] Raw PNGが`image/png`を返す
- [x] Raw PNGの寸法、容量、SHA-256を確認
- [x] GitHub Rendered READMEに5画像の参照がある
- [x] 実Browserで5画像がすべてloadする

Recorded result: **PASS — Public HTTP 2xx / README reference 5/5 / Raw PNG 5/5 / Browser load 5/5**

## 12. Release Completion

1. [x] Local quality gateを完了
2. [x] Secret Scanを完了
3. [x] Vercel Productionを公開
4. [x] Production / Responsive QAを完了
5. [x] 同一Productionから5画像を取得
6. [x] 5画像を目視確認
7. [x] README、QA、Screenshot台帳、Portfolio Promptを更新
8. [x] Public GitHubへpush
9. [x] GitHub UIでREADME画像5枚のloadを確認
10. [x] URL、Deployment ID、commit、日時、hashを実測値へ置換

全項目を実測値で記録し、Release Gateを完了しました。
