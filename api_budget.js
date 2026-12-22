// api_budget.js
// API-Football の無料版（1日100回。日本時間 9:00 ごろに戻る）を、日本版と韓国版（../Shioya_football_kr）で分け合うための決まり（2026-12-17〜）。
// 同じキーを使う。日本版は 09:01、韓国版は 09:30 に動く。
//
// 1日の見積もり（2026-08〜12 の実績から）：
//   日本版 fetch_data.js … 試合一覧3回＋前日の日本人の試合の成績（平均約9回・多い日31回）＝ 多い日 34回。これは毎日必ず要る
//   韓国版 fetch_stats.js … 無料版では1日最大8回（韓国版は10回を残して止まる）
//   手で確かめる分 … 15回
// 日本版の「後に回せる取得」（成績の取り直し refetch_stats.js・順位表の取り直し update_standings.js・取りこぼしの取り直し）は、
// 残りが KEEP_FOR_OTHERS を切ったら止めて、次の朝に回す。これで、日本版の多い日（34回）でも韓国版の分が必ず残る。
// 選手を増やして日本版の成績の回数が増えたら、この見積もりも見直す。
const KR_DAILY_MAX = 8;   // 韓国版が無料版で1日に使う上限（韓国版 tools/fetch_stats.js の FREE_LIMIT）
const KR_KEEP = 10;       // 韓国版が残す回数（同 FREE_KEEP）
const MANUAL = 15;        // 手で確かめる分
const KEEP_FOR_OTHERS = KR_DAILY_MAX + KR_KEEP + MANUAL; // 33
// 順位表の取り直しに、無料版で1日に使ってよい上限。上の KEEP_FOR_OTHERS を残して止まるので、日本版の多い日（34回）でも
// 34＋30＝64回で、残り36回（韓国版の8回と、韓国版が残す10回、手で確かめる15回）が守られる。
// 朝の更新が1回抜けた週末の日は、日本人のいる大会だけで約65〜70試合。Football-Data.org を使えば API-Football に残るのは20〜26試合なので、1日で戻る
const STANDINGS_FREE_DAILY = 30;
// これからの試合の日時を、試合番号で確かめる回数（confirm_schedule.js。無料版で1日に使ってよい上限。2026-12-22〜）。
// 1試合を「14日以内に入った時」と「4日以内に入った時」の2回確かめると、日本版＋韓国版で週およそ150回＝1日およそ21回の見込み。
// 順位表の取り直し（上の30回）より先に動く。日本版の多い日（34回）でも 34＋20＝54回で、順位表には KEEP_FOR_OTHERS を残して13回が回る
const SCHEDULE_FREE_DAILY = 20;
module.exports = { KEEP_FOR_OTHERS, STANDINGS_FREE_DAILY, SCHEDULE_FREE_DAILY };
