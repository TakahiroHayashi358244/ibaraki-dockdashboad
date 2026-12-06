# HFO1 ドックダッシュボード一式

茨城FC（HFO1）の入荷・配置・進捗を見るための Web ページ群。
GitHub Pages（main ブランチ）でそのまま公開している。ビルドはなく、どのページも単独の HTML。

公開URL: https://takahirohayashi358244.github.io/ibaraki-dockdashboad/<ファイル名>

## ページ一覧

| ファイル | 画面 | 使う場所 | 備考 |
|---|---|---|---|
| `index.html` | ドックダッシュボード | PC | 予約CSVの取込、ドック状況、IDX連携 |
| `plan.html` | 着車プラン | PC | 着車の計画を作る。ドックマスタへの反映（ドア番号の書換え指示） |
| `prog.html` | 進捗管理 | PC | Firebase は使わず、`indirect-relay` から読む |
| `monitor.html` | 進捗モニター | PC（大画面） | 同上 |
| `appnav.js` | PC の画面切替メニュー | PC | 各ページが読み込む。ページのURLはここで一括管理 |
| `plancore.js` | 着車プランの計算の共通部品 | PC・スマホ | HC・LH・処理能力（個人UPH／目標UPH）の数え方と、ドックマスタへの反映状況の判定。`plan.html`・`plan_v2.html`・`plan-m.html`・`m.html` が読む。**数え方を変えるときはここだけ直す** |
| `m.html` | 現場ビュー（スマホ） | スマホ | ドック状況・着車プラン・配置・オーダー・Pick状況・Pack待ち・進捗・出勤者・打刻監視・間接・TOT の10画面。ホーム画面アプリ「HFO1」 |
| `indirect-m.html` | 間接・TOT | スマホ | `m.html` の中に埋め込んで表示 |
| `plan-m.html` | 着車プランのドックマスター／配置（閲覧専用） | スマホ | `m.html` の着車プランに埋め込んで表示。`plan_v2.html` から作る（下記）。単体で開くと `m.html?v=plan` へ移る |
| `haichi-m.html` | （前のスマホ版「配置」） | — | ホーム画面に保存したURLのために残しているだけ。`m.html?v=haichi` へ移る |
| `app.webmanifest`, `icon-*.png` | ホーム画面アプリの設定 | スマホ | `m.html`・`indirect-m.html` が読む |

### テスト用（本番では使わない）

| ファイル | 内容 |
|---|---|
| `plan_v2.html` | 着車プランのテスト版。計画は `/dock/plansTest` に保存し、本番の計画・CSV・ルール・ドック反映には書き込まない（`const TEST = true`） |
| `mobile-preview.html` | スマホ・PC の画面サイズで並べて表示を確認するページ |
| `latest.json` | テスト用ブランチの最新コミット（テスト版の「最新版に更新」ボタンが読む） |
| `version.json` | 版の記録 |

## 関係するシステム

| システム | 置き場所 | 役割 |
|---|---|---|
| 配置ダッシュボード | 別リポジトリ `ibaraki-haichi-dashboard`（`index.html`、テスト版 `index_v2.html`） | 人員の配置。Firebase の一番上（`roster`・`layout`・`custom`・`floorMove`・`next/…`・`master`・`targetUPH`・`orderData`・`pickLive` など）に書く |
| Firebase Realtime Database | プロジェクト `gworker-haichi` | すべてのページの共通データ。匿名ログイン |
| `indirect-relay-hfo1` / `punch-relay-hfo1` / `radio-lending` | Cloudflare Workers（`takahiro884.workers.dev`） | 間接打刻・打刻漏れ監視・貸出管理 |
| マスタPC の Tampermonkey | マスタPC | IDX（ドア番号の書換え・状況）、C4／Rodeo（オーダー）、Picking Console、打刻画面のデータを Firebase に送る |

## Firebase のデータ（`/dock` の下）

| パス | 書く | 読む |
|---|---|---|
| `nextMaster`（翌日分CSV）・`master`（ドック表示中） | `index.html`、`plan.html`（CSV読込） | 全ページ |
| `planMasters/<日付>` | `plan.html` | `plan.html`、`m.html` |
| `plans/<日付>`（本番の計画） | `plan.html` | `index.html`、`m.html`、`plan-m.html` |
| `plansTest/<日付>` | `plan_v2.html` | `plan_v2.html` |
| `planRules`・`floors` | `plan.html`・`index.html` | 着車プラン系 |
| `doorCommands`（ドア番号の書換え指示） | `plan.html` → IDX の Tampermonkey | `plan.html`、`m.html` |
| `doorState`・`idxStatus`・`idxMaster` | IDX の Tampermonkey | `plan.html`、`m.html`、`index.html` |
| `logs`・`settings`・`placement`・`warnlabels`・`idx*` | `index.html` | `index.html` |
| `archive` | `plan.html`（古い分を移す） | `plan.html`（過去分の書き出し） |

## テスト版の進め方

1. `claude/plan-v2-mobile` ブランチで `plan_v2.html` を直す。
2. テスト用URL（raw.githack のコミット固定URL）と `mobile-preview.html` で確認する。
3. 本番に出すときは、`plan_v2.html` を `plan.html` に写し `const TEST = false` にする。
   スマホ用の `plan-m.html` は `plan_v2.html` に、ホーム画面用の `<meta>` を足して作る（ファイル名が `plan-m…` だと閲覧専用で動く）。
4. main への push は、確認が済んでから行う。
