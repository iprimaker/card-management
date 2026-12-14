# v182r2 登録情報取得と診断分類の修正

2026年12月15日。

## 変更

- 登録情報APIが毎回実行していたカード・コーデ・部位の件数集計を、運営DB内の非公開キャッシュへ移した。カードとバースのリビジョンを照合し、変更時だけ再計算する。初回の同時アクセスはトランザクション単位のアドバイザリロックでまとめる。
- 公開APIの名称・権限・履歴の順序・ページング・返却項目と3秒のDBタイムアウトは維持する。キャッシュ関数は内部キャッシュを更新するためVOLATILE。もとの公開ラッパーもVOLATILEで、既存のPOST呼び出しを維持する。
- キャッシュ表はcard_private内、RLS有効、anon/authenticatedへの直接参照・関数実行権限なし。利用者の所持記録やQRデータには触れない。
- 診断の読み取り一覧にcard_album_registration_feed、card_qr_limit_notices、card_contact_repliesを追加した。POSTでの読み取りを保存失敗と誤分類する問題を修正する。実際の保存APIの分類は維持する。
- ビルド識別子と公開build.jsonをv182r2へ更新し、一般ページ・閲覧ページのnetwork.jsとdiagnostics.jsのキャッシュ識別子を更新した。

## DB適用

運営DBで `cache_registration_feed_counts` マイグレーション適用済み。

- 適用SQL：db/registration-feed-counts-cache.sql
- ロールバック：db/registration-feed-counts-cache-rollback.sql
- DBテスト：tests/registration-feed-cache-db.sql

## 検証

- 修正前と修正後の先頭50件・次の50件・無効カーソルのJSON応答が完全一致。
- カード／バースの両リビジョンでキャッシュを再計算し、件数が一致することを確認。テストのリビジョン変更はロールバック済み。
- 温かいキャッシュで再集計しないこと、件数、ページ上限、NULL・0指定、非公開権限を確認。
- DB内の同一呼び出し1回ずつの実測は修正前607.379ms、修正後5.775ms。後者はキャッシュ有効時であり、初回の再集計・通信時間や将来の負荷に対する保証ではない。
- tests/diagnostics-read-classification.cjsでfetch／SDK両経路の読み取りと実際の書き込みを検証、10シナリオ合格。
- tests/error-recovery.cjsの18シナリオ合格。
- 変更JSの構文確認、git diff --checkに合格。
- セキュリティ検査のWARN件数に増加なし。RLS有効・ポリシーなしのINFOは非公開キャッシュ表の1件だけ増加する。これは直接アクセスを許可しない意図どおりの状態。

ブラウザー回帰テスト（起動・通知・バージョン表示）は環境のChromium本体が存在せず起動できなかった。Playwrightのブラウザー取得も配信先から403で拒否され、今回の環境では未実施。テスト失敗をアプリの回帰と扱わない一方、画面試験済みとも記載しない。

旧ログのruntimeエラーや複数JSの同時読み込み失敗は、原因を特定できる情報が足りず、今回の修正で解消したとは断定しない。過去の診断記録は変更しない。
