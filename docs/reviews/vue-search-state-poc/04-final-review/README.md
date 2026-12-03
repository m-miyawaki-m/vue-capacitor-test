# Claude による実装前レビュー

Axios、Orval 生成の Vue Query と Zod、Prism の固定応答を含む最新版に同意。must 0件。

実装では Vite のプロキシを使い、Vitest からは Node の Axios HTTP アダプターで Prism に接続する。条件の切り替えと再検索には異なる応答例を選ぶ。Prism の起動・終了、キャッシュ失効テスト、Node 22 と Prism の採用版を検証結果に記録する。

既存の在庫 PoC の通信・モック方式を見直すかは、比較後に判断する。
