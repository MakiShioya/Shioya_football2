// update_standings.js
// リーグの順位表を、全試合の結果から自分で計算して public/data/standings/standings.json に書く（2026-12-17〜）。
// 設定は standings_config.js。local_update.sh が fetch_data.js の後、generate_player_pages.js の前に呼ぶ。
//
// もとのデータ：
//   1. data_raw/league_fixtures/<リーグ>.json（git 管理外）… シーズンの全試合の番号・日時・結果。有料版の間は毎朝取り直す（1大会1回）
//   2. public/data/matches/matches_*.json … fetch_data.js が毎朝取る前日〜翌日の分。1 に反映する（無料版に戻った後の主な元）
//   3. 朝の更新が抜けた日などで結果が入っていない試合は、試合番号で1つずつ取り直す（無料版でも取れる。1分10回まで）
// 有料版の間は公式の順位（standings）とも照合し、ずれを [Standings][Warn] で書く。
//
// 使い方（API キーを読み込んでから）：node update_standings.js
//   STANDINGS_OFFLINE=1 … API を使わずに計算だけする
//   STANDINGS_AS_FREE=1 … 有料版でも無料版として動かす（試すとき用）

const fs = require('fs');
const path = require('path');
const { STANDINGS_SEASON, STANDINGS, POINT_ADJUST } = require('./standings_config');

const API_KEY = process.env.API_SPORTS_KEY;
const API_BASE = 'https://v3.football.api-sports.io';
const RAW_DIR = path.join(__dirname, 'data_raw');
const FIX_DIR = path.join(RAW_DIR, 'league_fixtures');
const MATCHES_DIR = path.join(__dirname, 'public', 'data', 'matches');
const OUT_FILE = path.join(__dirname, 'public', 'data', 'standings', 'standings.json');
// 無料版で、韓国版と手作業の分を残して止める（api_budget.js）。有料版では1日7,500回あるので、この上限は気にしなくてよい
const { KEEP_FOR_OTHERS, STANDINGS_FREE_DAILY } = require('./api_budget');
const DONE = ['FT', 'AET', 'PEN', 'AWD', 'WO'];   // 結果の決まった試合（AWD・WO は没収試合など）
const DEAD = ['CANC', 'ABD'];
const DAY = 86400000;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d), 'utf8'); };

let remaining = null, used = 0, perMinute = 10;
async function apiGet(q) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(`${API_BASE}/${q}`, { headers: { 'x-apisports-key': API_KEY }, signal: AbortSignal.timeout(30000) });
            const pm = parseInt(res.headers.get('x-ratelimit-limit'), 10);
            if (!isNaN(pm) && pm > 0) perMinute = pm;
            if (q !== 'status') { used++; if (remaining !== null) remaining--; }
            const data = await res.json();
            if (data.errors && Object.keys(data.errors).length > 0) throw new Error(`APIエラー ${JSON.stringify(data.errors)}`);
            await sleep(Math.ceil(60000 / perMinute * 1.2));
            return data;
        } catch (err) {
            if (String(err.message).startsWith('APIエラー') || attempt === 3) throw err;
            await sleep(attempt * 20000);
        }
    }
}

const rowOf = i => ({ id: i.fixture.id, date: i.fixture.date, status: i.fixture.status.short, round: i.league.round,
    home: { id: i.teams.home.id, name: i.teams.home.name }, away: { id: i.teams.away.id, name: i.teams.away.name }, h: i.goals.home, a: i.goals.away });
const fixFile = code => path.join(FIX_DIR, `${code}.json`);

// 有料版の間：シーズンの全試合と公式の順位を取り直す（1大会2回）
async function refreshAll() {
    const official = {};
    for (const [code, c] of Object.entries(STANDINGS)) {
        try {
            const f = await apiGet(`fixtures?league=${c.id}&season=${STANDINGS_SEASON}`);
            if ((f.response || []).length) writeJson(fixFile(code), { league: c.id, season: STANDINGS_SEASON, fetchedAt: new Date().toISOString(), fixtures: f.response.map(rowOf) });
            const s = await apiGet(`standings?league=${c.id}&season=${STANDINGS_SEASON}`);
            if ((s.response || []).length) { official[code] = s.response[0].league.standings.flat(); writeJson(path.join(RAW_DIR, 'standings', `${code}.json`), s); }
        } catch (e) { console.log(`[Standings][Warn] ${code} を取れませんでした：${e.message}`); }
    }
    return official;
}

// 毎朝の前日〜翌日の試合を、全試合の一覧に反映する。新しい試合（シーズン後半のグループ分けの後など）は足す
function overlay(leagues) {
    const byId = new Map(), codeOfLeague = {};
    for (const [code, L] of Object.entries(leagues)) { codeOfLeague[STANDINGS[code].id] = code; for (const f of L.fixtures) byId.set(f.id, { f, L }); }
    let updated = 0, added = 0;
    for (const file of fs.readdirSync(MATCHES_DIR).filter(f => /^matches_\d{8}\.json$/.test(f)).sort()) {
        const ds = file.slice(8, 16), day = Date.parse(`${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6)}T00:00:00Z`);
        for (const m of readJson(path.join(MATCHES_DIR, file)).response?.matches || []) {
            const hit = byId.get(m.fixtureId);
            if (hit) {
                // 一覧を取った後の日の分だけ使う。前の日の分は、まだ結果の無い試合に結果があるときだけ
                const newer = day >= Date.parse(hit.L.fetchedAt) - 2 * DAY;
                if (DONE.includes(m.status) && (newer || !DONE.includes(hit.f.status))) {
                    if (hit.f.status !== m.status || hit.f.h !== m.score.fullTime.home || hit.f.a !== m.score.fullTime.away) updated++;
                    Object.assign(hit.f, { date: m.utcDate, status: m.status, h: m.score.fullTime.home, a: m.score.fullTime.away });
                } else if (newer && !DONE.includes(hit.f.status)) Object.assign(hit.f, { date: m.utcDate, status: m.status });
            } else if (m.leagueId && m.round && codeOfLeague[m.leagueId] && day >= Date.parse(leagues[codeOfLeague[m.leagueId]].fetchedAt) - 2 * DAY) {
                const f = { id: m.fixtureId, date: m.utcDate, status: m.status, round: m.round, home: m.homeTeam, away: m.awayTeam, h: m.score.fullTime.home, a: m.score.fullTime.away };
                const L = leagues[codeOfLeague[m.leagueId]];
                L.fixtures.push(f); byId.set(f.id, { f, L }); added++;
            }
        }
    }
    return { updated, added };
}

const inStage = (code, f) => String(f.round || '').startsWith(STANDINGS[code].stage);
// 終わっているはずなのに結果の無い試合（キックオフから4時間以上）
const pendingOf = (code, L) => L.fixtures.filter(f => inStage(code, f) && !DONE.includes(f.status) && !DEAD.includes(f.status) && Date.parse(f.date) < Date.now() - 4 * 3600000);

// 無料版のとき：結果の無い試合を、試合番号で1つずつ取り直す（1日 STANDINGS_FREE_DAILY 回まで。残りは次の朝）。
// 日本人選手のいない大会（順位表のページを作らない）は取り直さない。延期（PST）の試合は、日が決まるまで5日おきに確かめる
async function heal(leagues) {
    const list = Object.entries(leagues).flatMap(([code, L]) => pendingOf(code, L).map(f => ({ code, f })))
        .filter(({ f }) => !f.checkedAt || f.status !== 'PST' || Date.now() - Date.parse(f.checkedAt) > 5 * DAY);
    // 日本人選手のいるチームの多い大会から埋める（選手のいない大会は後回し）
    const dict = readJson(path.join(__dirname, 'public', 'japanese_players.json'));
    const jpTeams = {};
    for (const [code, L] of Object.entries(leagues)) jpTeams[code] = new Set(L.fixtures.filter(f => inStage(code, f)).flatMap(f => [f.home.name, f.away.name]).filter(t => dict[t])).size;
    const todo = list.filter(x => jpTeams[x.code] > 0).sort((x, y) => jpTeams[y.code] - jpTeams[x.code]);
    const budget = Math.max(0, Math.min(STANDINGS_FREE_DAILY, remaining - KEEP_FOR_OTHERS));
    let n = 0;
    for (const { f } of todo.slice(0, budget)) {
        try {
            const i = ((await apiGet(`fixtures?id=${f.id}`)).response || [])[0];
            if (i) Object.assign(f, rowOf(i));
            f.checkedAt = new Date().toISOString();
            if (DONE.includes(f.status)) n++;
        } catch (e) { console.log(`[Standings][Warn] 試合 ${f.id} を取り直せませんでした：${e.message}`); break; }
    }
    if (todo.length) console.log(`[Standings] 結果の無い試合 ${todo.length}件のうち ${n}件を取り直しました（今日の上限 ${budget}回。残りは次の朝）`);
}

// ---------- 順位の計算 ----------
function table(code, fixtures, until = Infinity) {
    const c = STANDINGS[code], T = new Map();
    const get = t => { if (!T.has(t.id)) T.set(t.id, { id: t.id, team: t.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }); return T.get(t.id); };
    const ms = fixtures.filter(f => inStage(code, f)).sort((a, b) => a.date.localeCompare(b.date));
    const done = [];
    for (const f of ms) {
        const H = get(f.home), A = get(f.away);
        if (!DONE.includes(f.status) || f.h === null || f.a === null || Date.parse(f.date) > until) continue;
        done.push(f);
        H.p++; A.p++; H.gf += f.h; H.ga += f.a; A.gf += f.a; A.ga += f.h;
        const r = Math.sign(f.h - f.a);
        if (r > 0) { H.w++; A.l++; H.pts += 3; } else if (r < 0) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; }
        H.form.push(r > 0 ? 'W' : r < 0 ? 'L' : 'D'); A.form.push(r < 0 ? 'W' : r > 0 ? 'L' : 'D');
    }
    for (const [id, j] of Object.entries(POINT_ADJUST[code] || {})) if (T.has(+id)) { T.get(+id).pts += j.pts; T.get(+id).adjust = j.pts; }
    const gd = x => x.gf - x.ga, rows = [...T.values()];
    // 得失点差も総得点も同じときの最後の決め手：2チームの直接対決の勝ち越し
    const duel = (a, b) => done.reduce((n, f) => f.home.id === a.id && f.away.id === b.id ? n - Math.sign(f.h - f.a) : f.home.id === b.id && f.away.id === a.id ? n + Math.sign(f.h - f.a) : n, 0);
    const base = (a, b) => gd(b) - gd(a) || b.gf - a.gf || (c.tie === 'gd' && /^Regular/.test(c.stage) ? duel(a, b) : 0) || b.w - a.w || a.team.localeCompare(b.team);
    // 直接対決：勝点が同じチームどうしの試合が（ホーム・アウェイとも）全部終わっているときだけ使う
    const mini = new Map();
    if (c.tie === 'h2h' || c.tie === 'h2hp') {
        const groups = {};
        for (const r of rows) (groups[r.pts] = groups[r.pts] || []).push(r);
        for (const g of Object.values(groups)) {
            if (g.length < 2) continue;
            const ids = new Set(g.map(r => r.id)), between = done.filter(f => ids.has(f.home.id) && ids.has(f.away.id));
            if (c.tie === 'h2h' && between.length < g.length * (g.length - 1)) continue;
            for (const r of g) mini.set(r.id, { pts: 0, gd: 0 });
            for (const f of between) { const H = mini.get(f.home.id), A = mini.get(f.away.id), s = f.h - f.a; H.gd += s; A.gd -= s; if (s > 0) H.pts += 3; else if (s < 0) A.pts += 3; else { H.pts++; A.pts++; } }
        }
    }
    rows.sort((a, b) => b.pts - a.pts
        || (mini.size && mini.has(a.id) && mini.has(b.id) ? mini.get(b.id).pts - mini.get(a.id).pts || mini.get(b.id).gd - mini.get(a.id).gd : 0)
        || (c.tie === 'wins' ? b.w - a.w : 0) || (c.tie === 'played' ? a.p - b.p : 0) || base(a, b));
    rows.forEach((r, i) => { r.rank = i + 1; r.form = r.form.slice(-5); });
    return { rows, done };
}

// 公式の順位と比べる（試合数・勝点・得点・失点・並び）
function compare(code, rows, official) {
    const by = new Map(official.map(r => [r.team.id, r])), diff = [], order = [];
    for (const r of rows) {
        const o = by.get(r.id);
        if (!o) { diff.push(`${r.team}（公式に無い）`); continue; }
        if (o.all.played !== r.p || o.points !== r.pts || o.all.goals.for !== r.gf || o.all.goals.against !== r.ga)
            diff.push(`${r.team} 公式${o.all.played}試合${o.points}点${o.all.goals.for}-${o.all.goals.against}・計算${r.p}試合${r.pts}点${r.gf}-${r.ga}`);
        else if (o.rank !== r.rank) order.push(`${r.team} 公式${o.rank}位・計算${r.rank}位`);
    }
    return { diff, order };
}

async function main() {
    let official = {}, free = true;
    const offline = !!process.env.STANDINGS_OFFLINE || !API_KEY;
    if (!offline) {
        const s = (await apiGet('status')).response;
        remaining = s.requests.limit_day - s.requests.current;
        free = !!process.env.STANDINGS_AS_FREE || !s.subscription || s.subscription.plan === 'Free' || !s.subscription.active;
        if (!free && remaining > 200) official = await refreshAll();
    }
    const leagues = {};
    for (const code of Object.keys(STANDINGS)) if (fs.existsSync(fixFile(code))) leagues[code] = readJson(fixFile(code));
    const o = overlay(leagues);
    if (!offline && free) await heal(leagues);
    // 無料版では、反映した結果を一覧に残しておく（fetchedAt は最初に取った日のまま）
    if (free && !offline) for (const [code, L] of Object.entries(leagues)) writeJson(fixFile(code), L);

    const out = {};
    let same = 0, total = 0;
    for (const [code, L] of Object.entries(leagues)) {
        const { rows, done } = table(code, L.fixtures);
        if (!done.length) continue;
        const before = new Map(table(code, L.fixtures, Date.now() - 7 * DAY).rows.map(r => [r.id, r]));
        for (const r of rows) { const b = before.get(r.id); r.prev = b && b.p > 0 ? b.rank : null; }
        const pend = pendingOf(code, L);
        out[code] = { last: done[done.length - 1].date, played: done.length, total: L.fixtures.filter(f => inStage(code, f)).length, missing: pend.filter(f => f.status !== 'PST').length, rows };
        if (out[code].missing) console.log(`[Standings][Warn] ${code}：結果の無い試合が ${out[code].missing}件あります（${pend.slice(0, 3).map(f => `${f.date.slice(0, 10)} ${f.home.name}-${f.away.name}`).join('、')}）`);
        if (official[code]) {
            const { diff, order } = compare(code, rows, official[code]);
            total += rows.length; same += rows.length - diff.length - order.length;
            if (diff.length) console.log(`[Standings][Warn] ${code}：公式の順位表と数字が違います：${diff.slice(0, 5).join(' / ')}`);
            if (order.length) console.log(`[Standings][Info] ${code}：公式と並びだけ違います：${order.slice(0, 6).join(' / ')}`);
        }
    }
    const text = JSON.stringify(out);
    if (!fs.existsSync(OUT_FILE) || fs.readFileSync(OUT_FILE, 'utf8') !== text) { fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true }); fs.writeFileSync(OUT_FILE, text, 'utf8'); }
    console.log(`[Standings] ${Object.keys(out).length}大会の順位を計算しました（結果の反映 ${o.updated}、追加 ${o.added}、API ${used}回${total ? `、公式と一致 ${same}/${total}チーム` : ''}）`);
}
module.exports = { table, compare };
if (require.main === module) main().catch(err => { console.log(`[Standings][Warn] ${err.message}`); process.exitCode = 1; });
