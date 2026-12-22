// fetch_season_data.js
// API-Football の有料版（Pro、2026-12-16〜2027-01-16）でしか取れないデータを取って、返事をそのまま data_raw/（git 管理外・非公開）に保存する。
// 表示用のファイルは、別のスクリプトがここから作る（作り直しのたびに API を使わずに済むように）。
//
// 使い方（API キーを読み込んでから）：
//   node fetch_season_data.js schedule     … 日本人のいるチームごとの今季の全試合（チーム数と同じ回数）。毎朝の自動更新でも呼ぶ
//   node fetch_season_data.js squads       … チームの登録選手 → 選手番号（data_raw/player_ids.json）
//   node fetch_season_data.js lastseason   … 選手ごとの昨シーズン（2025-26）の成績（squads の後）
//   node fetch_season_data.js nationality  … 主なリーグの今季の選手を国籍つきで取り、辞書に無い日本人選手を探す
//   node fetch_season_data.js career       … 選手ごとの移籍の履歴・タイトル・けがの履歴・出場したシーズンの一覧と各シーズンの成績・今季の API 上の合計
//                                            （2026-12-16。選手ページの「経歴」「シーズンごとの成績」「タイトル」などに使う。取ったものは取り直さない）
//   node fetch_season_data.js sidelined    … けが・離脱の記録だけを全員分取り直す（約90回。毎朝の自動更新でも呼ぶ。2026-12-22〜）
// 無料版に戻ると、シーズン指定は 2022〜2024 年しか取れない。その場合は何もせずに終わる（エラーにしない）。

const fs = require('fs');
const path = require('path');
const { matchesPlayer } = require('./player_match');
const { NAMESAKE_TEAM_IDS } = require('./public/team_names.js');

const API_KEY = process.env.API_SPORTS_KEY;
const API_BASE = 'https://v3.football.api-sports.io';
const SEASON = 2026;        // 2026-27 シーズン（API は始まった年で呼ぶ）
const LAST_SEASON = 2025;
const KEEP_REMAINING = 15;  // 1日の枠のうち、使わずに残す回数
const RAW_DIR = path.join(__dirname, 'data_raw');
const MATCHES_DIR = path.join(__dirname, 'public', 'data', 'matches');
const dict = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'japanese_players.json'), 'utf8'));

// 名簿の漏れ探しで見るリーグ（API のリーグ番号）
const NATIONALITY_LEAGUES = {
    39: 'プレミアリーグ', 40: 'チャンピオンシップ', 140: 'ラ・リーガ', 141: 'スペイン2部', 78: 'ブンデスリーガ', 79: 'ドイツ2部',
    135: 'セリエA', 61: 'リーグ・アン', 62: 'フランス2部', 88: 'エールディヴィジ', 94: 'プリメイラ・リーガ', 144: 'ベルギー1部',
    179: 'スコットランド', 218: 'オーストリア', 207: 'スイス', 119: 'デンマーク'
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const save = (rel, data) => { const f = path.join(RAW_DIR, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(data), 'utf8'); };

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
            await sleep(Math.ceil(60000 / perMinute * 1.2)); // 1分あたりの上限に余裕をもたせる
            return data;
        } catch (err) {
            if (String(err.message).startsWith('APIエラー') || attempt === 3) throw err;
            console.log(`  [Retry] 通信に失敗 (${attempt}/3): ${err.message}`);
            await sleep(attempt * 20000);
        }
    }
}

// 残り回数と、有料版が有効かを調べる（status は1日の回数に数えられない）
async function checkStatus() {
    const s = (await apiGet('status')).response;
    remaining = s.requests.limit_day - s.requests.current;
    return s.subscription;
}
const canSpend = n => remaining !== null && remaining - n >= KEEP_REMAINING;

// 日本人のいるチーム → API のチーム番号（保存してある試合から。同じ名前の別の国のチームは除く）
function teamIds() {
    const ids = {};
    for (const f of fs.readdirSync(MATCHES_DIR).filter(f => /^matches_\d{8}\.json$/.test(f)).sort()) {
        for (const m of readJson(path.join(MATCHES_DIR, f)).response.matches || []) {
            for (const t of [m.homeTeam, m.awayTeam]) if (dict[t.name] && t.id && !NAMESAKE_TEAM_IDS.includes(t.id)) ids[t.name] = t.id;
        }
    }
    // 試合がまだ保存されていない新しいチームは、名簿の漏れ探し（nationality）で分かった番号を使う
    const extra = path.join(RAW_DIR, 'japanese_by_league.json');
    if (fs.existsSync(extra)) for (const p of readJson(extra)) if (p.team && p.teamId && dict[p.team] && !ids[p.team]) ids[p.team] = p.teamId;
    return ids;
}

async function schedule() {
    const ids = teamIds();
    const missing = Object.keys(dict).filter(t => !ids[t]);
    if (missing.length) console.log(`[Season] チーム番号が分からないチーム（試合が保存されていない）：${missing.join('、')}`);
    const teams = Object.entries(ids);
    if (!canSpend(teams.length)) { console.log(`[Season] 残り回数が足りないので、日程は取りません（残り ${remaining}）`); return; }
    let n = 0;
    for (const [name, id] of teams) {
        const data = await apiGet(`fixtures?team=${id}&season=${SEASON}`);
        save(`fixtures_team/${id}.json`, { team: name, fetchedAt: new Date().toISOString(), response: data.response });
        n += (data.response || []).length;
    }
    console.log(`[Season] 日程：${teams.length}チーム、のべ ${n} 試合を保存しました`);
}

async function squads() {
    const ids = teamIds();
    if (!canSpend(Object.keys(ids).length)) { console.log(`[Season] 残り回数が足りないので、登録選手は取りません（残り ${remaining}）`); return; }
    const result = {}, problems = [];
    for (const [team, tid] of Object.entries(ids)) {
        const data = await apiGet(`players/squads?team=${tid}`);
        save(`squads/${tid}.json`, { team, fetchedAt: new Date().toISOString(), response: data.response });
        const list = (data.response && data.response[0] && data.response[0].players) || [];
        for (const [key, p] of Object.entries(dict[team])) {
            // 選手番号が分かっている選手は番号で、分からない選手だけ名前で探す（キーは最推しの保存用で、名前と一致しないことがある）
            const hits = p.id ? list.filter(x => x.id === p.id) : list.filter(x => matchesPlayer(x.name, key, p));
            if (hits.length === 1) result[p.full] = { id: hits[0].id, apiName: hits[0].name, team, teamId: tid };
            else problems.push(`${p.full}（${team}）：${hits.length ? hits.map(h => `${h.name}[${h.id}]`).join('・') : '登録選手に見当たらない'}`);
        }
    }
    save('player_ids.json', result);
    console.log(`[Season] 選手番号：${Object.keys(result).length}人分を保存しました`);
    if (problems.length) console.log(`[Season] 確認が要る選手 ${problems.length}人：\n  ${problems.join('\n  ')}`);
}

async function lastseason() {
    const f = path.join(RAW_DIR, 'player_ids.json');
    if (!fs.existsSync(f)) { console.log('[Season] 先に squads を実行してください'); return; }
    const ids = readJson(f);
    const todo = Object.entries(ids).filter(([, v]) => !fs.existsSync(path.join(RAW_DIR, `players_${LAST_SEASON}`, `${v.id}.json`)));
    if (!canSpend(todo.length)) { console.log(`[Season] 残り回数が足りないので、昨季の成績は取りません（残り ${remaining}）`); return; }
    for (const [full, v] of todo) {
        const data = await apiGet(`players?id=${v.id}&season=${LAST_SEASON}`);
        save(`players_${LAST_SEASON}/${v.id}.json`, { full, fetchedAt: new Date().toISOString(), response: data.response });
    }
    console.log(`[Season] 昨季（${LAST_SEASON}-${String(LAST_SEASON + 1).slice(2)}）の成績：${todo.length}人分を保存しました`);
}

// 選手番号のある選手（辞書の id）。data_raw/player_ids.json に無い選手（藤本寛也など）も含める
function dictPlayerIds() {
    const out = [];
    for (const team of Object.values(dict)) for (const p of Object.values(team)) if (p.id) out.push({ full: p.full, id: p.id });
    return out;
}
const CAREER_FROM = 2015; // 何年のシーズンまでさかのぼるか（それより前は取らない）

async function career() {
    const players = dictPlayerIds();
    const one = async (dir, q, full, id) => {
        const f = path.join(RAW_DIR, dir, `${id}.json`);
        if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
        if (!canSpend(1)) throw new Error('今日の残り回数が少ないので止めます');
        const data = await apiGet(q);
        const out = { full, fetchedAt: new Date().toISOString(), response: data.response };
        save(`${dir}/${id}.json`, out);
        return out;
    };
    let seasonsCalls = 0;
    for (const { full, id } of players) {
        await one('transfers', `transfers?player=${id}`, full, id);
        await one('trophies', `trophies?player=${id}`, full, id);
        await one('sidelined', `sidelined?player=${id}`, full, id);
        const seasons = (await one('seasons', `players/seasons?player=${id}`, full, id)).response || [];
        // 取ってあるシーズンは飛ばす（2025 は lastseason で取った分があればそれを使い、無い選手だけ取る）
        for (const y of seasons.filter(y => y >= CAREER_FROM).sort()) {
            const f = path.join(RAW_DIR, `players_${y}`, `${id}.json`);
            if (fs.existsSync(f)) continue;
            if (!canSpend(1)) throw new Error('今日の残り回数が少ないので止めます');
            const data = await apiGet(`players?id=${id}&season=${y}`);
            save(`players_${y}/${id}.json`, { full, fetchedAt: new Date().toISOString(), response: data.response });
            seasonsCalls++;
        }
    }
    console.log(`[Season] 経歴など：${players.length}人分（シーズンごとの成績 ${seasonsCalls}回を含む）`);
}

// けが・離脱の記録だけを全員分取り直す（選手ページの「けが・離脱の状況」。約90回。有料版の間は毎朝。2026-12-22〜）。
// career は取ってある選手を飛ばすので、12/16 に取ったきりになっていた。取れなかった選手は前の記録を残す
async function sidelined() {
    const players = dictPlayerIds();
    let ok = 0;
    for (const { full, id } of players) {
        if (!canSpend(1)) { console.log('[Season][Warn] 今日の残り回数が少ないので、けがの記録の取り直しを止めます'); break; }
        try {
            const data = await apiGet(`sidelined?player=${id}`);
            save(`sidelined/${id}.json`, { full, fetchedAt: new Date().toISOString(), response: data.response });
            ok++;
        } catch (err) { console.log(`[Season][Warn] ${full} のけがの記録を取れませんでした：${err.message}`); }
    }
    console.log(`[Season] けが・離脱の記録：${ok}/${players.length}人分を取り直しました`);
}

// 昨季（2025-26）の同じ16リーグの選手（国籍つき）。リーグ別ページの「昨季より○人増えた」に使う（2026-12-17〜）。取ったページは取り直さない
async function lastnationality() {
    let calls = 0;
    for (const lid of Object.keys(NATIONALITY_LEAGUES)) {
        let page = 1, total = 1;
        while (page <= total) {
            const rel = `players_league_${LAST_SEASON}/${lid}_${page}.json`;
            const f = path.join(RAW_DIR, rel);
            let j;
            if (fs.existsSync(f)) j = readJson(f);
            else {
                if (calls >= 800 || !canSpend(1)) { console.log(`[Season] 昨季の名簿を ${lid} の ${page} ページ目で止めました`); return; }
                const data = await apiGet(`players?league=${lid}&season=${LAST_SEASON}&page=${page}`);
                calls++;
                j = { league: NATIONALITY_LEAGUES[lid], fetchedAt: new Date().toISOString(), paging: data.paging, response: data.response };
                save(rel, j);
            }
            total = (j.paging && j.paging.total) || 1;
            page++;
        }
    }
    console.log(`[Season] 昨季の16リーグの選手：${calls}回`);
}

async function nationality() {
    const LIMIT = 800; // 見込み（約600回）を大きく超えそうなら、途中でやめて相談する
    const found = [];
    let calls = 0;
    for (const [lid, lname] of Object.entries(NATIONALITY_LEAGUES)) {
        let page = 1, total = 1;
        while (page <= total) {
            if (calls >= LIMIT || !canSpend(1)) { console.log(`[Season] 名簿の漏れ探しを ${lname} の ${page} ページ目で止めました（${calls}回）`); save('japanese_by_league.json', found); return report(found); }
            const data = await apiGet(`players?league=${lid}&season=${SEASON}&page=${page}`);
            calls++;
            save(`players_league/${lid}_${page}.json`, { league: lname, fetchedAt: new Date().toISOString(), paging: data.paging, response: data.response });
            total = (data.paging && data.paging.total) || 1;
            for (const r of data.response || []) {
                if (r.player.nationality !== 'Japan') continue;
                const st = (r.statistics || []).find(s => s.league && s.league.id === Number(lid)) || (r.statistics || [])[0] || {};
                found.push({ id: r.player.id, name: r.player.name, firstname: r.player.firstname, lastname: r.player.lastname,
                    team: st.team && st.team.name, teamId: st.team && st.team.id, league: lname, apps: st.games && st.games.appearences });
            }
            page++;
        }
    }
    save('japanese_by_league.json', found);
    console.log(`[Season] 名簿の漏れ探し：${calls}回`);
    report(found);
}

function report(found) {
    const known = new Set();
    const idsFile = path.join(RAW_DIR, 'player_ids.json');
    if (fs.existsSync(idsFile)) for (const v of Object.values(readJson(idsFile))) known.add(v.id);
    const missing = found.filter(p => !known.has(p.id));
    console.log(`[Season] 日本国籍の選手 ${found.length}人、うち選手番号が辞書と結びついていない ${missing.length}人：`);
    for (const p of missing) console.log(`  ${p.name}（${p.firstname} ${p.lastname}）[${p.id}] ${p.team}・${p.league}・出場${p.apps ?? '-'}`);
}

async function main() {
    const mode = process.argv[2];
    const run = { schedule, squads, lastseason, nationality, lastnationality, career, sidelined }[mode];
    if (!run) { console.log('使い方：node fetch_season_data.js schedule|squads|lastseason|nationality|lastnationality|career|sidelined'); return; }
    if (!API_KEY) { console.log('[Season][Warn] API キーがありません'); return; }
    const sub = await checkStatus();
    if (!sub || sub.plan === 'Free' || !sub.active) { console.log(`[Season] 有料版ではない（${sub && sub.plan}）ので、何もしません`); return; }
    const start = remaining;
    await run();
    try { await checkStatus(); } catch (e) { /* 数え直せなければ見積もりのまま */ }
    // status の数字は少し遅れて増えるので、使った回数は自分で数えたものを出す
    console.log(`[Season] ${mode}：API ${used} 回（今日の残り およそ ${Math.min(remaining, start - used)} 回）`);
}

main().catch(err => { console.log(`[Season][Warn] ${err.message}`); process.exitCode = 1; });
