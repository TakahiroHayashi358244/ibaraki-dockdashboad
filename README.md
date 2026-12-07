# HFO1 ドックダッシュボード一式

茨城FC（HFO1）の入荷・配置・進捗を見るための Web ページ群。
GitHub Pages（main ブランチ）でそのまま公開している。ビルドはなく、どのページも単独の HTML。

公開URL: https://takahirohayashi358244.github.io/ibaraki-dockdashboad/<ファイル名>

## ページ一覧

| ファイル | 画面 | 使う場所 | 備考 |
|---|---|---|---|
| `index.html` | ドックダッシュボード | PC | 予約CSVの取込、ドック状況、IDX連携 |
| `plan.html` | 着車プラン | PC | 着車の計画を作る。ドックマスタへの反映（ドア番号の書換え指示）。**本番とテスト版は同じこのファイル**（下記「テスト版の進め方」）。`?view=1` を付けると閲覧専用（スマホの現場ビューが埋め込む） |
| `prog.html` | 進捗管理 | PC | Firebase は使わず、`indirect-relay` から読む |
| `monitor.html` | 進捗モニター | PC（大画面） | 同上 |
| `appnav.js` | PC の画面切替メニュー | PC | 各ページが読み込む。ページのURLはここで一括管理 |
| `plancore.js` | 着車プランの計算の共通部品 | PC・スマホ | HC・LH・処理能力（個人UPH／目標UPH）の数え方と、ドックマスタへの反映状況の判定。`plan.html`・`m.html` が読む。**数え方を変えるときはここだけ直す** |
| `m.html` | 現場ビュー（スマホ） | スマホ | ドック状況・着車プラン・配置・オーダー・Pick状況・Pack待ち・進捗・出勤者・打刻監視・間接・TOT の10画面。ホーム画面アプリ「HFO1」 |
| `indirect-m.html` | 間接・TOT | スマホ | `m.html` の中に埋め込んで表示 |
| `plan-m.html` | （前のスマホ版「着車プラン」） | — | 前のURLのために残しているだけ。`m.html?v=plan`（埋め込みのときは `plan.html?view=1`）へ移る |
| `haichi-m.html` | （前のスマホ版「配置」） | — | ホーム画面に保存したURLのために残しているだけ。`m.html?v=haichi` へ移る |
| `app.webmanifest`, `icon-*.png` | ホーム画面アプリの設定 | スマホ | `m.html`・`indirect-m.html` が読む |

### テスト用（本番では使わない）

| ファイル | 内容 |
|---|---|
| `plan_v2.html` | （前のテスト版）。前のURLのために残しているだけ。`plan.html` へ移る |
| `mobile-preview.html` | スマホ・PC の画面サイズで並べて表示を確認するページ |
| `latest.json` | テスト用ブランチの最新コミット（テスト版の「最新版に更新」ボタンが読む） |
| `version.json` | 版の記録 |

## 関係するシステム

| システム | 置き場所 | 役割 |
|---|---|---|
| 配置ダッシュボード | 別リポジトリ `ibaraki-haichi-dashboard`（`index.html`。本番とテスト版は同じこのファイルで、着車プランと同じく開いた場所で切り替わる） | 人員の配置。Firebase の一番上（`roster`・`layout`・`custom`・`floorMove`・`next/…`・`master`・`targetUPH`・`orderData`・`pickLive` など）に書く |
| Firebase Realtime Database | プロジェクト `gworker-haichi` | すべてのページの共通データ。匿名ログイン |
| `indirect-relay-hfo1` / `punch-relay-hfo1` / `radio-lending` | Cloudflare Workers（`takahiro884.workers.dev`） | 間接打刻・打刻漏れ監視・貸出管理 |
| マスタPC の Tampermonkey | マスタPC | IDX（ドア番号の書換え・状況）、C4／Rodeo（オーダー）、Picking Console、打刻画面のデータを Firebase に送る |

## Firebase のデータ（`/dock` の下）

| パス | 書く | 読む |
|---|---|---|
| `nextMaster`（翌日分CSV）・`master`（ドック表示中） | `index.html`、`plan.html`（CSV読込） | 全ページ |
| `planMasters/<日付>` | `plan.html` | `plan.html`、`m.html` |
| `plans/<日付>`（本番の計画） | `plan.html`（本番） | `index.html`、`m.html`、`plan.html?view=1` |
| `plansTest/<日付>` | `plan.html`（テスト版） | `plan.html`（テスト版） |
| `planRules`・`floors` | `plan.html`・`index.html` | 着車プラン系 |
| `doorCommands`（ドア番号の書換え指示） | `plan.html` → IDX の Tampermonkey | `plan.html`、`m.html` |
| `doorState`・`idxStatus`・`idxMaster` | IDX の Tampermonkey | `plan.html`、`m.html`、`index.html` |
| `logs`・`settings`・`placement`・`warnlabels`・`idx*` | `index.html` | `index.html` |
| `archive` | `plan.html`（古い分を移す） | `plan.html`（過去分の書き出し） |
| `poReq/<Appointment Id>`（商品確認の依頼） | `plan.html`（小窓の「確認」・CSV取り込み時に全便）・`index.html`（CSV取り込み時に全便） | IDX の Tampermonkey（マスターPC、1.55.0〜） |
| `imgReq/<ASIN>`・`poImg/<ASIN>`（商品画像） | `plan.html`（小窓で商品を押したとき） | IDX の Tampermonkey（マスターPC、1.55.0〜）が画像のファイル名を書く |
| `poInfo/<Appointment Id>`（POと商品発注書の表） | IDX の Tampermonkey（FCリサーチを読む） | `plan.html`（小窓の「商品（FCリサーチ）」） |

## テスト版の進め方

本番とテスト版は同じ `plan.html`。**開いた場所で自動的に切り替わる**（`plan.html` の `TEST_HOSTS`。配置ダッシュボードの `index.html` も同じ決め方）。

| 開いた場所 | 動き |
|---|---|
| テスト用のアドレス（`raw.githack.com`・`localhost`） | テスト版：計画は `/dock/plansTest`。本番の計画・CSV・ルール・ドック反映には書き込まない。上に紫の「テスト版」の帯。最初に開いた日は本番の計画を写して始める |
| それ以外（GitHub Pages など） | 本番：計画は `/dock/plans`。ドック反映あり。テスト版の帯なし |

1. `claude/plan-v2-mobile` ブランチで直す（ファイルのコピーは作らない）。
2. テスト用URL（`https://raw.githack.com/TakahiroHayashi358244/ibaraki-dockdashboad/<コミット>/plan.html`）と `mobile-preview.html` で確認する。
3. 本番に出すときは、テスト用ブランチを main に取り込むだけ（書き換えは不要）。
4. main への push は、確認が済んでから行う。
