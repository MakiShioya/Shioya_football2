// standings_config.js
// 順位表を作る大会の設定（2026-12-17〜。update_standings.js と generate_player_pages.js が使う）
//   id    … API のリーグ番号
//   stage … 順位表に入れる試合の round の始まり（予選や、シーズン後半の上位・下位グループは入れない）
//   tie   … 勝点が同じときの決め方：gd＝得失点差→総得点／h2h＝直接対決（その組の試合が全部終わったとき）→得失点差／h2hp＝直接対決（終わった分だけで）→得失点差／wins＝勝利数→得失点差／played＝試合数の少ない順→得失点差
//           2026-12-17 に API の公式の順位と並びを照合して決めた
//   zones … [何位から, 何位まで, 色の種類, 表示名]。出場枠はカップ戦の優勝チームなどで変わるので、目安として出す。★ 新シーズンに見直す
const STANDINGS_SEASON = 2026;
const STANDINGS = {
    PL: { id: 39, stage: 'Regular Season', tie: 'gd', zones: [[1, 4, 'cl', 'CL出場圏'], [5, 5, 'el', 'EL出場圏'], [18, 20, 'down', '降格圏']] },
    PD: { id: 140, stage: 'Regular Season', tie: 'h2h', zones: [[1, 4, 'cl', 'CL出場圏'], [5, 5, 'el', 'EL出場圏'], [6, 6, 'ecl', 'ECL出場圏'], [18, 20, 'down', '降格圏']] },
    BL1: { id: 78, stage: 'Regular Season', tie: 'gd', zones: [[1, 4, 'cl', 'CL出場圏'], [5, 5, 'el', 'EL出場圏'], [6, 6, 'ecl', 'ECL出場圏'], [16, 16, 'downpo', '残留プレーオフ'], [17, 18, 'down', '降格圏']] },
    SA1: { id: 135, stage: 'Regular Season', tie: 'h2h', zones: [[1, 4, 'cl', 'CL出場圏'], [5, 5, 'el', 'EL出場圏'], [6, 6, 'ecl', 'ECL出場圏'], [18, 20, 'down', '降格圏']] },
    FL1: { id: 61, stage: 'Regular Season', tie: 'gd', zones: [[1, 3, 'cl', 'CL出場圏'], [4, 4, 'cl2', 'CL予選出場圏'], [5, 5, 'el', 'EL出場圏'], [6, 6, 'ecl', 'ECL出場圏'], [16, 16, 'downpo', '残留プレーオフ'], [17, 18, 'down', '降格圏']] },
    ELC: { id: 40, stage: 'Regular Season', tie: 'gd', zones: [[1, 2, 'up', '自動昇格圏'], [3, 8, 'po', '昇格プレーオフ'], [22, 24, 'down', '降格圏']] },
    PPL: { id: 94, stage: 'Regular Season', tie: 'h2h', zones: [[1, 2, 'cl', 'CL出場圏'], [3, 3, 'cl2', 'CL予選出場圏'], [4, 4, 'el', 'EL出場圏'], [5, 5, 'ecl', 'ECL出場圏'], [16, 16, 'downpo', '残留プレーオフ'], [17, 18, 'down', '降格圏']] },
    DED: { id: 88, stage: 'Regular Season', tie: 'played', zones: [[1, 1, 'cl', 'CL出場圏'], [2, 2, 'cl2', 'CL予選出場圏'], [3, 3, 'el', 'EL出場圏'], [4, 7, 'ecl', 'ECL出場圏'], [16, 16, 'downpo', '残留プレーオフ'], [17, 18, 'down', '降格圏']] },
    BSA: { id: 144, stage: 'Regular Season', tie: 'wins', zones: [[1, 1, 'cl', 'CL出場圏'], [2, 2, 'cl2', 'CL予選出場圏'], [3, 3, 'el', 'EL出場圏'], [4, 4, 'ecl', 'ECL出場圏'], [17, 18, 'down', '降格圏']] },
    SPL: { id: 179, stage: 'Regular Season', tie: 'gd', zones: [[1, 6, 'up', '上位グループ'], [7, 12, 'low', '下位グループ']] },
    BL2: { id: 79, stage: 'Regular Season', tie: 'gd', zones: [[1, 2, 'up', '自動昇格圏'], [3, 3, 'po', '昇格プレーオフ'], [16, 16, 'downpo', '残留プレーオフ'], [17, 18, 'down', '降格圏']] },
    SD: { id: 141, stage: 'Regular Season', tie: 'h2h', zones: [[1, 2, 'up', '自動昇格圏'], [3, 6, 'po', '昇格プレーオフ'], [19, 22, 'down', '降格圏']] },
    EL1: { id: 41, stage: 'Regular Season', tie: 'gd', zones: [[1, 2, 'up', '自動昇格圏'], [3, 6, 'po', '昇格プレーオフ'], [21, 24, 'down', '降格圏']] },
    SB: { id: 136, stage: 'Regular Season', tie: 'h2hp', zones: [[1, 2, 'up', '自動昇格圏'], [3, 8, 'po', '昇格プレーオフ'], [16, 17, 'downpo', '残留プレーオフ'], [18, 20, 'down', '降格圏']] },
    FL2: { id: 62, stage: 'Regular Season', tie: 'gd', zones: [[1, 2, 'up', '自動昇格圏'], [3, 5, 'po', '昇格プレーオフ'], [16, 16, 'downpo', '残留プレーオフ'], [17, 18, 'down', '降格圏']] },
    BE2: { id: 145, stage: 'Regular Season', tie: 'wins', zones: [[1, 1, 'up', '自動昇格圏'], [2, 5, 'po', '昇格プレーオフ'], [14, 15, 'down', '降格圏']] },
    DSL: { id: 119, stage: 'Regular Season', tie: 'gd', zones: [[1, 6, 'up', '上位グループ'], [7, 12, 'low', '下位グループ']] },
    SSL: { id: 207, stage: 'Regular Season', tie: 'gd', zones: [[1, 6, 'up', '上位グループ'], [7, 12, 'low', '下位グループ']] },
    ABL: { id: 218, stage: 'Regular Season', tie: 'gd', zones: [[1, 6, 'up', '上位グループ'], [7, 12, 'low', '下位グループ']] },
    CL: { id: 2, stage: 'League Stage', tie: 'gd', zones: [[1, 8, 'up', 'ベスト16に進む'], [9, 24, 'po', 'プレーオフに進む']] },
    EL: { id: 3, stage: 'League Stage', tie: 'gd', zones: [[1, 8, 'up', 'ベスト16に進む'], [9, 24, 'po', 'プレーオフに進む']] },
    ECL: { id: 848, stage: 'League Stage', tie: 'gd', zones: [[1, 8, 'up', 'ベスト16に進む'], [9, 24, 'po', 'プレーオフに進む']] },
};
// 勝点の調整（減点など）。試合の結果からは分からないので手で書く。有料版の間は、公式の順位との照合でずれると cron_update.log に [Standings][Warn] が出る
//   { リーグ: { チーム番号: { pts: 足す点（減点はマイナス）, note: 表の下に出す説明 } } }
const POINT_ADJUST = {
    ELC: { 41: { pts: -4, note: 'サウサンプトンは、規則違反の処分で勝点4の減点' } },           // 2026-05 の裁定（他クラブの練習の無断撮影）
    SB:  { 863: { pts: -4, note: 'ユヴェ・スタビアは、処分で勝点4の減点' } },                   // 2026-09-24 までに計4点
    BSA: { 554: { pts: -1, note: 'アンデルレヒトは、12月1日の裁定で勝点1を取り消し' } }         // クラブ・ブルッヘ戦。相手側が不服を申し立てたとの報道あり＝変わるかもしれない
};
// リーグ別ページ（site_dicts.js の LEAGUE_PAGES）に無い大会の、順位表のページの URL と名前
const STANDINGS_PAGES = {
    DSL: { slug: 'danish-superliga', name: 'デンマーク・スーペルリーガ' },
    SSL: { slug: 'swiss-super-league', name: 'スイス・スーパーリーグ' },
    ABL: { slug: 'austrian-bundesliga', name: 'オーストリア・ブンデスリーガ' },
    CL:  { slug: 'champions-league', name: 'チャンピオンズリーグ' },
    EL:  { slug: 'europa-league', name: 'ヨーロッパリーグ' },
    ECL: { slug: 'conference-league', name: 'カンファレンスリーグ' }
};
module.exports = { STANDINGS_SEASON, STANDINGS, POINT_ADJUST, STANDINGS_PAGES };
