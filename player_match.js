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

// 選手ごとの成績（fixtures/players）が無い試合のための代わり（2026-12-22〜）。
// 欧州カップの予選や一部の国内カップは、API に選手ごとの成績が無い（返事が空）が、メンバー表と試合の出来事はある。
// fixtures?id= の返事1件（fixture＝response[0]。lineups と events が入っている）から、辞書の選手の行を作る。
//   出場時間：先発は開始から、途中出場は入った時間から、交代・退場で下がった時間（無ければ試合終了）まで。延長のあった試合（AET・PEN）は120分まで。
//             アディショナルタイムは数えない（API の成績の「分」もほぼ同じ数え方）
//   得点：出来事の Goal（オウンゴール・失敗した PK・PK 戦は除く）。アシスト：その得点の assist
//   評価点：無い（"-"）。行には src: "lineup" を付ける
// メンバー表が無い試合は、空の配列を返す。
function extractFromFixture(fixture, fixtureId, compCode, dict) {
    const result = [];
    if (!fixture || !Array.isArray(fixture.lineups) || fixture.lineups.length === 0) return result;
    const byId = idMapOf(dict);
    const events = (fixture.events || []).slice().sort((a, b) => (a.time.elapsed - b.time.elapsed) || ((a.time.extra || 0) - (b.time.extra || 0)));
    const st = fixture.fixture && fixture.fixture.status ? fixture.fixture.status.short : 'FT';
    const end = (st === 'AET' || st === 'PEN') ? 120 : 90;
    const done = new Set();
    for (const lu of fixture.lineups) {
        const starters = (lu.startXI || []).map(x => x.player), bench = (lu.substitutes || []).map(x => x.player);
        if (!starters.length) continue; // 先発の分からないメンバー表は使わない
        const targetPlayers = dict[lu.team.name] || {};
        // 辞書の選手を探す（番号 → 名前の順。extractStats と同じ考え方）
        const hits = [];
        for (const pl of [...starters, ...bench]) {
            if (!pl) continue;
            let obj = pl.id ? byId.get(pl.id) : null;
            if (!obj) for (const [engKey, o] of Object.entries(targetPlayers)) if (!o.id && matchesPlayer(pl.name, engKey, o)) { obj = o; break; }
            if (obj && !done.has(obj.full)) { done.add(obj.full); hits.push({ obj, id: pl.id, name: pl.name }); }
        }
        if (!hits.length) continue;
        // ピッチにいる選手をたどって、入った時間・下がった時間を決める。
        // 交代の出来事は「player」と「assist」のどちらが入る選手かが大会によって違うので、ピッチにいる方を「下がる選手」とみなす
        const on = new Map(starters.filter(Boolean).map(pl => [pl.id, 0])), off = new Map();
        for (const e of events) {
            if (!e.team || e.team.id !== lu.team.id) continue;
            const t = Math.min(e.time.elapsed, end);
            if (e.type === 'subst') {
                const a = e.player && e.player.id, b = e.assist && e.assist.id;
                const aOn = on.has(a) && !off.has(a), bOn = on.has(b) && !off.has(b);
                if (aOn && !bOn && b) { off.set(a, t); on.set(b, t); }
                else if (bOn && !aOn && a) { off.set(b, t); on.set(a, t); }
            } else if (e.type === 'Card' && /red|second yellow/i.test(e.detail || '')) {
                const a = e.player && e.player.id;
                if (on.has(a) && !off.has(a)) off.set(a, t);
            }
        }
        for (const h of hits) {
            const played = on.has(h.id);
            const minutes = played ? Math.max(1, (off.has(h.id) ? off.get(h.id) : end) - on.get(h.id)) : 0;
            const goalEvents = events.filter(e => e.type === 'Goal' && !/own goal|missed/i.test(e.detail || '') && !/shootout/i.test(e.comments || ''));
            result.push({
                fixtureId: fixtureId,
                compCode: compCode,
                name: h.obj.full,
                minutes,
                rating: "-",
                starter: starters.some(pl => pl && pl.id === h.id),
                goals: goalEvents.filter(e => e.player && e.player.id === h.id).length,
                assists: goalEvents.filter(e => e.assist && e.assist.id === h.id).length,
                src: 'lineup'
            });
        }
    }
    return result;
}

module.exports = { matchesPlayer, extractStats, extractFromFixture };
