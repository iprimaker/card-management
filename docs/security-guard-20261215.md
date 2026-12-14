# セーブコードID変更の停止判定修正

2026年12月15日、登録者DB main／Aに適用済み。

`card_save_code_id(uuid,text)` は本人確認後に `card_album_assert_available()` を呼び、メンテナンス時のID変更を拒否する。他のQR更新APIと利用可否判定を揃えた。本人のuser_id条件、暗号化処理、関数所有者、EXECUTE権限は維持した。フロントエンドの変更とビルド番号更新はない。

適用SQLは `db/save-code-id-maintenance-guard.sql`。両DBで `guard_save_code_id_during_maintenance` のマイグレーションを適用した。

## 検証

両DBで `tests/save-code-id-maintenance-db.sql` を実行し、次をすべて確認した。

- 未ログインを拒否する。
- メンテナンス中は `42501 / CARD_ALBUM_MAINTENANCE` を返す。
- 通常時は不正な入力と存在しない対象を従来どおり拒否する。
- テストで一時変更した利用可否設定はサブトランザクション内でロールバックされ、元の行と完全一致する。
- 終了後のmain／AはいずれもメンテナンスOFF、利用可能。
- EXECUTE権限はpostgres／service_role／authenticatedのみを維持し、anonには付与していない。
- 変更後のセキュリティアドバイザーで警告の増加なし。

テストは実在しない利用者・対象IDを用い、利用者のQR内容は読み取らず、QRレコードを追加・変更していない。本人の既存IDを正常更新する実ログイン試験は未実施。

## パスワード対策の確認

運営DB、main、Aの所属組織はいずれもFreeプランだった。Supabase標準の漏えい済みパスワード保護はPro以上で提供されるため、今回は有効化していない。プラン変更や課金操作は行っていない。

公式仕様：https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

暗号鍵のDB外への分離とフレーム埋め込み防止は今回の変更対象外。
