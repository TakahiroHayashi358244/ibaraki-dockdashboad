# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 概要

HFO1（茨城）の入荷ドックまわりの業務用 Web 画面集。GitHub Pages（`https://takahirohayashi358244.github.io/ibaraki-dockdashboad/`）でそのまま公開している。

- ビルド・パッケージ管理・テスト・リンターは無い。各ページは **HTML 1ファイルで完結**（CSS・JS をインライン）し、push するとそのまま本番になる。
- 外部ライブラリは CDN から読む（Firebase compat 10.12.2、html2canvas、jsPDF）。
- 画面の文言・コード中のコメントはすべて日本語。利用者は現場の人なので、専門用語より「何が起きるか」が分かる言い方にする。

## ページ構成

| ファイル | 役割 |
|---|---|
| `index.html` | ドックダッシュボード（PC）。予約CSVの取込、着車・完了の管理、IDX 連携 |
| `plan.html` | 着車プラン（PC）。翌日の予約をフロア×時間×バースに割り当てる。**本番とテスト版は同じこのファイル**で、開いた場所（`TEST_HOSTS`）で切り替わる。`?view=1` で閲覧専用（`m.html` が埋め込む） |
| `plancore.js` | 着車プランの計算の共通部品（HC・LH・処理能力・ドックマスタへの反映状況）。`plan.html` と `m.html` が読む。**数え方を変えるときはここだけ直す** |
| `m.html` | 現場ビュー（スマホ・閲覧専用）。ドック状況／着車プラン／配置など10画面を1ページで切替 |
| `indirect-m.html` | 間接・TOT（スマホ）。`m.html` に埋め込む |
| `plan_v2.html` / `plan-m.html` / `haichi-m.html` | 前のURLのために残しているだけの転送ページ。中身を足さない |
| `prog.html` / `monitor.html` | 進捗管理・進捗モニター（Workers の API を読むだけ。monitor の OUT「フロア別」のオーダー数だけは、配置ダッシュボード・スマホと同じく Firebase の `rodeoOrder`（Rodeo）を先に読み、10分より古いときは Workers の `/api/orders`（C4）。Firebase は読むだけ） |
| `appnav.js` | 全アプリ共通の画面切替メニュー。各ページの `</body>` 直前で `data-app="<id>"` を付けて読み込む。アプリの URL 一覧はこのファイルの `APPS` だけで管理する |
| `version.json` | `version` / `date` / `notes`（更新内容の説明）。このリポジトリ内のページからは参照していない |

## データの流れ（複数ファイルにまたがる部分）

### Firebase Realtime Database（プロジェクト `gworker-haichi`）
匿名認証で接続する。**このプロジェクトは別リポジトリ `ibaraki-haichi-dashboard`（配置ダッシュボード）と共有**しており、ルート直下はそちらのデータ。

- 配置ダッシュボード側のデータ（読むだけ）：
  - 当日分はルート直下：`roster` / `custom` / `layout` / `floorMove` / `dayMeta`
  - 翌日分は `next/` の下：`next/roster` など、`next/meta`
  - 共通：`master`（工程マスタ）、`targetUPH`
  - 例外：着車プランの集計（右の「フロア別の配置」）で名前をほかのフロアへ動かしたときだけ、`floorMove/<人のキー>`（翌日分は `next/floorMove`）と、配置ダッシュボードの操作の記録 `opLog`（`next/opLog`）に書く（工程の `layout` は変えない。あちらの「1つ戻す」で戻せる）。テスト版は画面の中だけで書かない
- このリポジトリのデータは `dock/` の下：
  - `dock/master`：ドックで表示中の予約
  - `dock/nextMaster`：翌日分の予約CSV
  - `dock/planMasters/<日付>`：取込済みのCSVを日付ごとに保存
  - `dock/plans/<YYYY-MM-DD>`：着車プランの計画（本番）。テスト版は `dock/plansTest/`
  - `dock/planRules`：割当ルール（休憩時間もここ）
  - `dock/planMemo/<便>`：着車プランの集計のメモ欄（複数行）{t: 書いているメモ, at, d(計画日), pub: ドックへ反映したメモ, pubAt, auto}。商品（`dock/poInfo`）が届いている便はメモが空なら数が0でない商品を1商品1行（「メーカー・商品 ×数」。カッコの中を消して前から2語）で入れておく。手直しして「メモをドックへ反映」を押したときは pub に入り、ドックダッシュボードがカードのメモの「【品目】…」の行（1行ずつ）を入れ替える。押していない便も、設定の「品目を自動で入れる」（`dock/settings/autoItemMemo`、全PC共通。前の版のPCが残っていると前の版が行を消して書き換えが繰り返されるので、全PCを新しい版にしてから入れる）が入っていれば、カードが「予定」のあいだはドックダッシュボードが自動で【品目】の行を入れる（メモ欄の t、無ければ `dock/poInfo` から同じ書き方で作る。t を空にした便は入れない。着車・完了・キャンセルは触らない）。計画日が3日より前の分は本番の着車プランが開いたときに消す。テスト版は書かない
  - `dock/floors`：フロアとバースの定義
  - `dock/settings/appUpdate`：{at, by}。ドックダッシュボードの設定「全PCを最新に更新」で書く合図。開いているドックダッシュボードは、開いた後の合図なら操作していないときに最新版を読み込み直す（定期的には見に行かない）
  - `dock/archive/...`：古いデータの保管先。1日1回、最初に開いた PC が移す（消さない）
- 着車プランは計画を保存すると、自動で決まったバースも `bays` に書く。ドックダッシュボードはこれを計画バッジとして表示する。

### IDX（ドックマスタ）との連携
IDX 側の Tampermonkey スクリプトとは、Firebase を介してやり取りする。

- ページ側が `dock/idxCommands` や `dock/doorCommands` に指示を積む。
- IDX を開いた「マスターPC」が指示を1件ずつ実行し、`state`（`pending` → `running` → `done`/`error`）を書き戻す。
- 結果は `dock/idxStatus`、`dock/doorState`、`dock/idxDaily` などに届く。
- 指示には連携コード（`dock/settings/idxRev.code`）と `site: "HFO1"` を付ける。
- IDX の変更の反映（1.59.0〜は「IDXから取込」にまとめた。下の項目）：取り込んだ一覧で `dock/master` を入れ替え、2回目以降の取込では `dock/idxAdded`（`ids`＝追加／`chg`＝時刻変更／`cancel`＝一覧から消えた便）に印を付ける。消えた便は予定のままならカードを残してキャンセル（着車プランでも計算から外し灰色の点線）。着車プランはどの予約を見ていても `idxAdded` を重ねて表示する。前の `dock/idxDaily`（朝8時の一覧）と「IDX確認・追加」は使わない（IDXスクリプトは前のドックダッシュボードのために送り続ける）。 ドアは `dock/doorState`（IDXスクリプトが、いま入っているドアを送る）を使い、ドックダッシュボードは予定の便でCSVの Dock と違えばカードに変更後のドックを出し、メモの「ドック ○○」の行を書き換えて履歴を書き足す。
- IDXから取込（CSVの代わり）：ドックダッシュボード（今日の分）・着車プラン（翌日の分だけ）の「IDXから取込」→ `dock/idxImportReq` {at, date, code, site, by} → マスターPC（IDXスクリプト 1.58.0〜）が IDX の予定一覧の通信（`/v1/appointments/search/<サイト>?startDate=&endDate=`）を読み、CSVと同じ列名・書き方の表にして `dock/idxImport/<日付>` に置く → 依頼した画面が取り込む（CSVの取込と同じ処理）。自動の取込（`auto:true`、`by` に何の取込か）：0時・8時（今日の分。開いているドックダッシュボードのどれか1台が取り込む）、ドック反映を全部終えて3分後（反映した日の分。ドアの指示に `date`）〔1.59.0〜〕。23時（翌日・翌々日の分）〔1.61.0〜。前は22時に翌日分〕は画面が開いていなくても入るよう、IDXスクリプトが着車プランへ直接入れる：`dock/planMasters/<日付>`（翌日分は `dock/nextMaster` も）と取込の履歴 `dock/importLog/<日付>` を書き、`idxImport/<日付>` に `appliedAt` を付ける（画面は取り込まない）。着車プランの翌日分は、`nextMaster` が当日以前になったら（0時を過ぎたら）`planMasters/<翌日>` を使う。取り込んだ印は `dock/idxImport/<日付>/appliedAt`。**着車プランでは当日以前の分を取り込めない**（CSVも。ドックダッシュボードの取込が着車プランの当日分 `planMasters/<今日>` も入れ替えるため、ずれを防ぐ）。取込の履歴は `dock/importLog/<日付>/<時刻>`（追加・キャンセル・時刻・ドア・数量。CSVの取込はその日の最初の取込とし、前の履歴を消す）。CSV・IDX どちらの取込でも着車プランの割当は消さない。商品（FCリサーチ）の確認結果・画像は取込で消さず、取込では集めない（下の「商品」の先読み）。キャンセル済み（Status に CANCEL）の便は取り込まない（IDX の一覧には入るが CSV には出ない）。現場では当面 CSV の読込も続ける（自動取込との違いを履歴で見るため・取込漏れの予防）。
- 商品（FCリサーチ）：マスターPCが IDX の予約の情報（API）から PO を読み、FCリサーチ（`qifcr.fe.aftx.amazonoperations.app`）の商品発注書を `dock/poInfo/<Appointment Id>` に書く。IDX・FCリサーチとも読むだけ。
  - 先読み（IDX スクリプト 1.60.0〜）：今日・明日の予約（`dock/planMasters/<日付>`）の便の詳細と商品画像（ファイル名だけ）を前もって集める。自動は夜間（0〜6時。23時の取込で翌日・翌々日がそろってから）だけで、日中の取込（8時・手動・CSV・ドック反映のあと）では集めない。日中は着車プランの「詳細取得」（`dock/poJobReq`）で始める（マスターPCが忙しくなりドックダッシュボードが遅れることがある旨を確認してから）。まだ集めていない便と数量（Pallets/Cartons/Units）が変わった便だけを集める（印は `dock/poSig/<便>` {s, at, e, a:[ASIN]}）。進み具合は `dock/poJob`。便は6便・画像は48件ずつ区切って手を離す（IDX の画面のリロードでメモリを掃除できるように）。残すのは今日・明日の便の分だけ（最大2日分）。
  - 1便ずつの確認：小窓の「確認」→ `dock/poReq/<Appointment Id>`（日中もいつでも）。取込のあとのまとめての依頼（`bulk:true`）は 1.60.0〜 受けない。
  - 商品画像：先読みでファイル名を `dock/poImg/<ASIN>` に置く。押したときは在庫（BIN・数量）を読み直すため `dock/imgReq/<ASIN>` → `dock/poImg/<ASIN>`。

### Cloudflare Workers の API
`indirect-relay-hfo1.takahiro884.workers.dev` から、個人UPH・進捗・間接打刻を取得する。

- URL に付いている `k=` は**閲覧専用の鍵で、公開されることを前提にしている**（`indirect-m.html` のコメントを参照）。
- それ以外の書き込み用の鍵をページに入れてはいけない。

## 開発ルール

- **着車プランはファイルを複製しない。** テスト用ブランチ（`claude/plan-v2-mobile`）で `plan.html` を直し、テスト用URL（`https://raw.githack.com/TakahiroHayashi358244/ibaraki-dockdashboad/<コミット>/plan.html`）で確認する。`raw.githack.com`・`localhost`・`127.0.0.1` で開くとテスト版、それ以外は本番。本番に出すときはテスト用ブランチを main に取り込むだけ。
- ドックダッシュボード（`index.html`）も同じく、`raw.githack.com`・`localhost`・`127.0.0.1` で開くとテスト版（`TEST`）。Firebase の書き込み（set・update・remove・push・transaction）を止めて「済んだ」ことにするので、画面の操作はその画面の中だけで動き、自動取込などの裏の仕事（transaction で取り合う）も動かない。テスト用ブランチで直してテスト用URLで確かめる。
- テスト版は本番の `dock/plans`・`dock/nextMaster`・`dock/planRules` やドック反映に書き込まない。`TEST` フラグで分岐している箇所を壊さないこと。閲覧専用（`VIEW`）では Firebase への書き込みを止めている。例外は商品（FCリサーチ）の確認の依頼（`dock/poReq/<便>`、1便ずつ）と商品画像の依頼（`dock/imgReq/<ASIN>`）だけで、閲覧専用の着車プランと `m.html`（集計の詳細）からも出す。
- **動作確認で本番の Firebase に接続しない。** ページを開くだけでも保管処理やCSVの保存が走ることがある。ブラウザで確認するときは、Playwright で `gstatic.com/firebasejs` の読み込みを偽の `firebase` オブジェクトに差し替え、サンプルデータで開く。
- **main への push はユーザーの OK をもらってから行う。** push した時点で本番に出る。テスト用ブランチへの push はかまわない。
- 日付はローカル時刻で扱う（`ymd()` を使う。`toISOString()` は使わない）。
- HTML に値を入れるときは `esc()` を通す。
- スマホ用ページは閲覧専用。変更操作は PC 版に置く（商品の確認・画像の依頼 `dock/poReq`・`dock/imgReq` だけは例外）。
