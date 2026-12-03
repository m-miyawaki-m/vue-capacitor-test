# 在庫 API の書き込み契約レビュー

対象は [PR #4](https://github.com/m-miyawaki-m/vue-capacitor-test/pull/4) の契約追加。must 0件。

- 既存の在庫検索 GET を維持し、登録 POST、全置換 PUT、差分更新 PATCH、削除 DELETE を追加した。
- PATCH は商品名・数量のいずれかを必要とする。空・null・未知キーを拒否する。商品コードは URL で識別し、書き込み本文の差分には含めない。
- 商品コードを URL にエンコードする生成設定を確認した。パスに正規化されるドット単体のコードは、新規登録と個別書き込みの契約で除外する。
- Orval が生成した Axios 関数と Vue Query mutation の送信、および Prism の固定応答を含むテスト57件が通った。
- Prism は書き込み先の状態を保持しない。編集画面と永続化はこの変更の対象外。
