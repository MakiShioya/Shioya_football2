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

// 辞書の選手番号（API の player.id）→ 選手。辞書ごとに1回だけ作る
const idMaps = new WeakMap();
function idMapOf(dict) {
    if (!idMaps.has(dict)) {
        const m = new Map();
        for (const team of Object.values(dict)) for (const p of Object.values(team)) if (p.id) m.set(p.id, p);
        idMaps.set(dict, m);
    }
    return idMaps.get(dict);
}

// fixtures/players の応答から、辞書（dict）にいる日本人選手の行だけを取り出す。
// fetch_data.js（毎朝）・refetch_stats.js（取り直し）・fetch_history.js が使う。
//   1. 選手番号（辞書の id）があれば番号で照合する（2026-12-16〜）。名前の表記の違いに左右されず、
//      辞書のチームとは別のチームで出た試合（トップチームとBチームなど）も拾える
//   2. 番号の無い選手（今季の登録が無かった選手）だけ、これまでどおり名前で照合する
function extractStats(statsData, fixtureId, compCode, dict) {
    const result = [];
    const byId = idMapOf(dict);
    const done = new Set();
    const push = (playerObj, s) => {
        if (done.has(playerObj.full)) return;
        done.add(playerObj.full);
        result.push({
            fixtureId: fixtureId,
            compCode: compCode,
            name: playerObj.full,
            minutes: s.games.minutes || 0,
            rating: s.games.rating || "-",
            starter: s.games.substitute === false,
            goals: s.goals.total || 0,
            assists: s.goals.assists || 0
        });
    };
    for (const teamStats of (statsData.response || [])) {
        const targetPlayers = dict[teamStats.team.name] || {};
        for (const p of teamStats.players) {
            const s = p.statistics[0];
            const hit = byId.get(p.player.id);
            if (hit) { push(hit, s); continue; }
            for (const [engKey, playerObj] of Object.entries(targetPlayers)) {
                if (!playerObj.id && matchesPlayer(p.player.name, engKey, playerObj)) push(playerObj, s);
            }
        }
    }
    return result;
}

module.exports = { matchesPlayer, extractStats };
