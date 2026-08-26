# Production Screenshot Ledger

AI会議フォローアップエージェントのポートフォリオ用画像について、撮影元、撮影条件、寸法、容量、SHA-256、目視確認、GitHub表示確認を記録する台帳です。

## Capture Identity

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
| Captured at | `2026-08-26 19:51:12 +09:00` |
| Operator | `Codex / shunsoco-stack` |
| Capture status | PASS — 5/5 |
| GitHub image verification | PENDING — 0/5 |

Placeholderは撮影・検証後の実測値だけで置換します。異なるdeploymentから取得した画像を混在させません。

## Capture Environment

- Viewport: 1440×1000
- Device scale factor: 1
- Full-page PNG
- Light color scheme
- Locale: ja-JP
- Timezone: Asia/Tokyo
- Reduced motion: reduce
- Animation: disabled
- Caret: hidden

## Expected Files

| # | File | Suggested production state | Dimensions | Bytes | SHA-256 | Visual |
| ---: | --- | --- | --- | ---: | --- | --- |
| 1 | `01-meeting-input.png` | `/?view=input` | 1440×1080 | 239073 | `ad93e87a7c7203c0e584bb6c06736ad8f48dc457e7105dfa5784ce174f37fa4c` | PASS |
| 2 | `02-decisions-action-items.png` | `/?view=actions` | 1440×1031 | 285309 | `0c4d7fe69756051fddf7527d582aead3efe64ad9a426a7b6bf78a1442d86868d` | PASS |
| 3 | `03-missing-owner-due-date.png` | `/?view=review` | 1440×1039 | 272822 | `ace9246be767182c7468e26f1d0f905437a40b959aafdcd01c8c272924cf57ab` | PASS |
| 4 | `04-follow-up-dashboard.png` | `/?view=dashboard` | 1440×1087 | 337570 | `46d1c370ab2f1ff78350eaba499e9ac7065e9d396f10211eee5ac390beb24f35` | PASS |
| 5 | `05-reminder-next-agenda.png` | `/?view=continuity` | 1440×1000 | 263946 | `1e9347903b59dc46aea3de222fdbdbc7af67a24168ccaa561f6a5b788382b3c8` | PASS |

撮影scriptがより具体的なMeeting selectorやUI操作を使う場合は、実際のqueryと操作手順へ更新してください。

## Capture Commands

~~~bash
npm run verify:production -- https://ai-meeting-follow-up-agent.vercel.app
npm run verify:responsive -- https://ai-meeting-follow-up-agent.vercel.app
npm run capture:production -- https://ai-meeting-follow-up-agent.vercel.app
~~~

5枚すべて成功した場合だけ一時Directoryから正式ファイルへ置換し、途中成功した画像を混在させない方針です。

## Visual Review

### 1. Meeting Input

- [x] 会議タイトル、日時、参加者、議事録、会議メモが見える
- [x] Demo meeting selectorが見える
- [x] Agent Workflowが見える
- [x] 「担当者・期限を推測しない」方針が見える

### 2. Decisions / Action Items

- [x] DecisionとAction Itemが明確に分かれている
- [x] Task / Owner / Due Date / Status / Source / Confidenceが読める
- [x] Evidenceの発言時刻と引用が見える
- [x] AI抽出とHuman確認状態を区別できる

### 3. Missing Owner / Due Date

- [x] Owner不明とDue Date不明が明示されている
- [x] AIが推測値を入力していない
- [x] Evidenceを見ながら人が補完できる
- [x] 確定と保留のHuman actionが分かる

### 4. Follow-up Dashboard

- [x] 未完了、期限超過、Blocked、Needs ReviewのKPIが見える
- [x] 期限超過、今日、期限接近、今週、期限未設定を確認できる
- [x] Blocked impactと次の確認事項が見える
- [x] 会議横断のExecution管理だと伝わる

### 5. Reminder / Next Agenda

- [x] Reminderの宛先、件名、本文、根拠Taskが見える
- [x] 「自動送信されません」が見える
- [x] 送信Buttonがない
- [x] Agendaに前回決定事項、未完了Task、Blocker、確認事項が見える

## Common Review

- [x] 5枚すべて同一Deployment ID
- [x] Loading途中、Error overlay、Toast、focus caretなし
- [x] Console / Page errorなし
- [x] 実在人物、実企業、Credential、個人情報なし
- [x] Text、Table、Card、Drawerの欠けなし
- [x] Horizontal overflowなし
- [x] 専用IconがMeeting + Checklist + AI Nodesとして判読可能
- [x] 状態が色だけに依存していない
- [x] 5枚すべて目視PASS

## GitHub Verification

Public GitHubへREADMEとPNG 5枚をpushした後に実行します。

~~~bash
npm run verify:github -- https://github.com/<owner>/ai-meeting-follow-up-agent --ref main
~~~

| Check | Status |
| --- | --- |
| Public Repository HTTP 2xx | PENDING |
| README title | PENDING |
| Relative image paths 5/5 | PENDING |
| Non-empty Alt text 5/5 | PENDING |
| Raw PNG Content-Type | PENDING |
| PNG dimensions / bytes / SHA-256 | PENDING |
| GitHub Rendered README references | PENDING |
| Browser image load 5/5 | PENDING |

## Replacement Policy

UI、Demo Data、Domain Rule、Guardrail、Production deploymentのいずれかが変わった場合は、同じ新しいdeploymentから5枚すべてを再取得します。

- Local-only画像をProduction画像として扱わない
- 異なるdeploymentの画像を混在させない
- 仮画像を残さない
- AI生成の偽UI画像へ置換しない
- hash、寸法、撮影日時を古いまま残さない
- GitHub UIで再度5画像のloadを確認する
