# Claude による方針 v1 レビュー

判定は条件付き非合意。must 2件、should 5件、nit 3件。

| 優先度 | 指摘 |
| --- | --- |
| must | 既存の在庫管理 PoC と初期化・API・ルートが重複するため、土台にするか別アプリにするかを決め、生成とモックの差を整理する。 |
| must | 「更新」の意味と、Pinia と Vue Query のページごとの分担を確認する。 |
| should | Query の再取得設定、キャッシュの保持時間と失効後の復元動作を定める。 |
| should | 商品検索を別 API にする場合は OpenAPI 契約を定める。 |
| should | 在庫 Store の結果・取得中・エラーを条件別に管理するか明記する。 |
| should | 既存計画の Node.js、Vite、Orval の採用版を参照し、互換性の扱いを明記する。 |
| should | Node テストでの Fetch URL 解決と Pinia・QueryClient の分離を明記する。 |
| nit | ブラウザ確認結果の記録項目、通信キャンセルの扱い、作業ブランチを明確にする。 |
