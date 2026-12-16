// player_match.js
// 選手辞書（public/japanese_players.json）の選手と、API の選手名を照らし合わせる共通の部品。
// fetch_data.js・fetch_history.js が使う。
//
// API の名前は同じ選手でも表記が揺れる（2026-12-16 に確認：「R. Dōan」「H. Ito」「Junya Ito」「Shunsuke Saito」）。
//   ・長音やアクセントの記号は落として比べる（Dōan → Doan）
//   ・名前の途中の一部ではなく、単語として一致したときだけ同じとみなす
//   ・辞書のキーは「最推し」の保存に使われているので変えない。API の表記がキーと違う選手は
//     辞書に "apiNames": ["Ito"] のように足す（キーと apiNames のどれかに一致すればよい）

const normalize = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function matchesPlayer(apiName, engKey, playerObj) {
    const name = normalize(apiName);
    return [engKey, ...((playerObj && playerObj.apiNames) || [])].some(key =>
        new RegExp(`(^|[^A-Za-z])${escapeRe(normalize(key))}($|[^A-Za-z])`).test(name));
}

module.exports = { matchesPlayer };
