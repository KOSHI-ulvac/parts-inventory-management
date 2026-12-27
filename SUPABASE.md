# Supabase 接続版（部品マスター）

既存のプロトタイプに、Supabase Auth でログインし public.parts を直接操作する画面を追加した差分です。
以前の GitHub リポジトリを維持し、この ZIP を展開して中身をリポジトリ直下にアップロードしてください。既存 README、設計資料、app/layout.tsx、app/globals.css、lib/inventory.ts などは削除しません。

## 環境変数
v0 または Vercel の環境変数設定に下記を登録し、再ビルドしてください。値は Supabase Dashboard の Connect または API Keys から取得します。
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY（publishable key。legacy anon key を使う場合は NEXT_PUBLIC_SUPABASE_ANON_KEY でも動作）

データベースパスワード、秘密鍵、service_role キー、ログインパスワードを GitHub にコミットしないでください。
Next.js の NEXT_PUBLIC_ 環境変数はブラウザから参照できるため、公開可能なキーのみ使用します。

## Supabase で事前に作成・確認するもの
- departments / users / parts / inventories / stock_histories / transfer_requests の6テーブル。
- public.users.auth_user_id と auth.users.id の対応、role = 'admin' の管理者。
- RLSを有効化。public.users の「Read own user」は自分の行の読み取りのみ、parts の「Admin parts CRUD」は認証済み管理者のみ操作可能。
- 8件の部品サンプルデータ。

## 確認手順
1. v0 のプレビューでダッシュボードを開き、「部品マスター（DB）」を選択（または /supabase-parts）。
2. Supabase Auth で作成した自分の管理者のメール・パスワードでログイン。
3. Supabase 接続済みと部品8件が表示されることを確認。
4. PT-TEST-001 / テスト部品 / TEST-01 を登録。
5. 更新、再読み込み、画面の更新後の永続化を確認。
6. テスト用部品だけを削除。

実装先:
- lib/supabase.ts — Supabase クライアント
- lib/supabase-parts.ts — parts の CRUD
- app/supabase-parts/page.tsx — Auth ログインと CRUD の画面
- app/page.tsx — デモ画面からのリンク
- tests/supabase-parts.test.mjs — HTTP モックを使った CRUD のテスト

## 実装範囲
DB 接続は部品マスターのみです。デモダッシュボード、在庫、入出庫、移動依頼、デモユーザー管理は従来の localStorage データで、DB と同期しません。
実行確認には対象プロジェクトの公開キーおよび管理者本人のログインが必要です。提供時点のビルド／7件のテストは通過しましたが、実プロジェクトへの通信は未検証です。
