# Firebase フレンド機能の設定

このブランチでは、v2 カード帳に Firebase Authentication / Cloud Firestore を使うフレンド機能を追加しています。

## Firebase コンソールで必要な設定

1. Authentication > ログイン方法で「メール / パスワード」と「Google」を有効にする。
2. Authentication > 設定 > 承認済みドメインに `yuuya0428.github.io` を追加する。
3. プロジェクトの設定 > 全般 > マイアプリ > Webアプリ > SDK の設定と構成から、Webアプリの `firebaseConfig` を確認する。
4. `v2/firebase-config.js` のプレースホルダーを、コンソールに表示された値で置き換える。
5. Firestore Database > ルールで `firebase/firestore.rules` の内容を公開する。

## 公開前の確認

- `firebase-config.js` にサービスアカウントJSONや秘密鍵を絶対に置かない。
- メールアドレスはプロフィールに保存・公開しない。
- プロフィールとカードコレクションは公開読み取り。書き込みは本人のUIDに限定。
- フレンド申請と交換相談は当事者だけが読み取れる。
- 交換相談は記録のみ。カード所持数を変更する処理は実装していない。
- Firestoreルール公開後、テスト用アカウント2つで登録、検索、申請、承認、カード閲覧、交換相談を確認してから本番へ反映する。

## 注意

Firestore のルールは Firebase コンソールから公開する必要があります。このリポジトリへのコミットだけでは Firebase 側のルールは変更されません。
