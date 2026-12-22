// build_schedule.js
// これからの試合日程を public/data/schedule/upcoming.json にまとめる（毎朝 local_update.sh から。API は使わない）。
//   もと1：data_raw/fixtures_team/*.json … fetch_season_data.js schedule が有料版の期間（〜2027-01-16）に毎朝取る、チームごとの今季全試合
//   もと2：data_raw/league_fixtures/*.json … update_standings.js が持つ、リーグ全体の全試合（22大会）。もと1に無いチームの試合を足す
//          （有料版が終わった後に名簿へ足したチーム・移籍先のチーム）。節ごとの「時刻がまだ仮か」の判定にも使う
//   もと3：data_raw/schedule_overrides.json … confirm_schedule.js が、試合番号を指定して確かめた日時（無料版に戻った後の主な直し）
//   もと4：public/data/matches/matches_*.json … fetch_data.js が毎朝取る前日〜翌日の分（いちばん新しいので、同じ試合は上書きする）
// 有料版が終わったあとも、もと1・2は最後に取った時点の写しとして使い続け、もと3・4で直していく（2026-12-22 作り直し）。
//
// 時刻が仮のこと（tentative＝画面に「予定」と出す）：
//   ・API の状態が TBD（時刻未定）
//   ・その試合を最後に確かめたのが、キックオフの14日より前で、かつ「その節の試合の7割以上が同じ時刻」（リーグがまだ時刻を割り振っていない仮置き）
//     節の情報が無い試合（国内カップなど）は、14日より前に確かめたきりなら仮
//   ・試合番号で確かめた時刻が、節の仮置きの時刻と違っていれば、決まったものとして扱う
// 前は「いちばん古い写しを取った日から10日より先は仮」だったので、名簿から外れたチームの古い写しが1つあるだけで、ほぼ全部が「予定」になっていた。

const fs = require('fs');
const path = require('path');
const { mapLeagueIdToCode, competitionName } = require('./league_codes');
const { hasNamesakeTeam } = require('./public/team_names.js');

const RAW_DIR = path.join(__dirname, 'data_raw', 'fixtures_team');
const LEAGUE_DIR = path.join(__dirname, 'data_raw', 'league_fixtures');
const OVERRIDES_FILE = path.join(__dirname, 'data_raw', 'schedule_overrides.json');
const MATCHES_DIR = path.join(__dirname, 'public', 'data', 'matches');
const OUT_FILE = path.join(__dirname, 'public', 'data', 'schedule', 'upcoming.json');
const DAY = 24 * 3600 * 1000;
const CONFIRM_DAYS = 14;      // キックオフのこの日数以内に確かめてあれば、時刻は決まったものとする
const PLACEHOLDER_SHARE = 0.7; // 節の試合のうち、同じ時刻の試合がこの割合以上なら「仮置き」
const DONE = ['FT', 'AET', 'PEN', 'PST', 'CANC', 'ABD', 'AWD', 'WO'];
const FINAL = ['FT', 'AET', 'PEN', 'CANC', 'ABD', 'AWD', 'WO']; // もう動かない状態（PST＝延期は、後で日が決まる）

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const readJsonSafe = f => { try { return readJson(f); } catch (e) { return null; } };
function loadOverrides() {
    const o = readJsonSafe(OVERRIDES_FILE) || {};
    return { meta: o.meta || {}, fixtures: o.fixtures || {} };
}

// これからの試合をまとめる。opts.now＝今の時刻（試すとき用）、opts.copyAgeDays＝写しを「この日数だけ前に取った」ことにする（試すとき用）
function buildUpcoming(opts = {}) {
    const now = opts.now || Date.now();
    const copyShift = (opts.copyAgeDays || 0) * DAY;
    const dict = readJson(path.join(__dirname, 'public', 'japanese_players.json'));
    const isJapaneseMatch = m => !hasNamesakeTeam(m) && (dict[m.homeTeam.name] || dict[m.awayTeam.name]);
    const byId = new Map();
    const past = new Map();      // キックオフを過ぎたのに、終わった記録の無い試合（延期で動いたかもしれない）。confirm_schedule.js が使う
    const leagueNames = {};      // リーグ番号 → 大会名（もと2には名前が無いので、もと1から覚える）
    let oldestFetch = null;
    const upcoming = (kick, status) => kick >= now - 3 * 3600 * 1000 && !DONE.includes(status);
    // 終わった記録は無いが、日付は過ぎた・延期になった試合を覚える（45日前まで）
    const notePast = (m, kick) => {
        if (FINAL.includes(m.status) || kick < now - 45 * DAY) return;
        if (kick < now - 6 * 3600 * 1000 || m.status === 'PST') past.set(m.fixtureId, m);
    };

    // もと1：チームごとの今季全試合（名簿にいるチームの写しだけ。外れたチームの古い写しは数えない）
    if (fs.existsSync(RAW_DIR)) {
        for (const f of fs.readdirSync(RAW_DIR).filter(f => /^\d+\.json$/.test(f))) {
            const j = readJsonSafe(path.join(RAW_DIR, f));
            if (!j) continue;
            for (const x of j.response || []) if (x.league && x.league.id && !leagueNames[x.league.id]) leagueNames[x.league.id] = competitionName(x.league);
            if (!dict[j.team]) continue;
            const fetched = new Date(j.fetchedAt).getTime() - copyShift;
            if (!oldestFetch || fetched < oldestFetch) oldestFetch = fetched;
            for (const x of j.response || []) {
                if (x.league.name === 'Friendlies Clubs') continue;
                const kick = new Date(x.fixture.date).getTime();
                const m = {
                    fixtureId: x.fixture.id,
                    utcDate: x.fixture.date,
                    competition: { code: mapLeagueIdToCode(x.league.id), name: competitionName(x.league) },
                    round: x.league.round || null,
                    homeTeam: { name: x.teams.home.name, id: x.teams.home.id },
                    awayTeam: { name: x.teams.away.name, id: x.teams.away.id },
                    status: x.fixture.status.short,
                    venue: { name: x.fixture.venue?.name || null, city: x.fixture.venue?.city || null },
                    _leagueId: x.league.id, _lastCheck: fetched, _source: 'team'
                };
                if (!isJapaneseMatch(m)) continue;
                if (!upcoming(kick, m.status)) { notePast(m, kick); continue; }
                const prev = byId.get(m.fixtureId);
                if (!prev || prev._lastCheck < fetched) byId.set(m.fixtureId, m);
            }
        }
    }

    // もと2：リーグ全体の全試合。節ごとの時刻の散らばり（仮置きかどうか）を数え、もと1に無いチームの試合を足す
    const roundShare = new Map(); // 「リーグ番号|節」→ { share: いちばん多い時刻の割合, time: その時刻 }
    if (fs.existsSync(LEAGUE_DIR)) {
        for (const f of fs.readdirSync(LEAGUE_DIR).filter(f => f.endsWith('.json'))) {
            const L = readJsonSafe(path.join(LEAGUE_DIR, f));
            if (!L || !L.league) continue;
            const fetched = new Date(L.fetchedAt).getTime() - copyShift;
            const rounds = {};
            for (const x of L.fixtures || []) if (x.round) (rounds[x.round] = rounds[x.round] || []).push(x);
            for (const [round, list] of Object.entries(rounds)) {
                if (list.length < 4) continue;
                const count = {};
                for (const x of list) count[x.date] = (count[x.date] || 0) + 1;
                const [time, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
                roundShare.set(`${L.league}|${round}`, { share: n / list.length, time: new Date(time).getTime() });
            }
            for (const x of L.fixtures || []) {
                if (byId.has(x.id) || past.has(x.id)) continue;
                const kick = new Date(x.date).getTime();
                const m = {
                    fixtureId: x.id,
                    utcDate: x.date,
                    competition: { code: mapLeagueIdToCode(L.league), name: leagueNames[L.league] || null },
                    round: x.round || null,
                    homeTeam: { name: x.home.name, id: x.home.id },
                    awayTeam: { name: x.away.name, id: x.away.id },
                    status: x.status,
                    venue: { name: null, city: null },
                    _leagueId: L.league, _lastCheck: x.checkedAt ? new Date(x.checkedAt).getTime() : fetched, _source: 'league'
                };
                if (!m.competition.name || !isJapaneseMatch(m)) continue;
                if (!upcoming(kick, m.status)) { notePast(m, kick); continue; }
                byId.set(m.fixtureId, m);
            }
        }
    }

    // もと3：試合番号で確かめた日時（confirm_schedule.js）。写しより後に確かめた分だけ使う
    const overrides = loadOverrides();
    for (const [id, o] of Object.entries(overrides.fixtures)) {
        const fixtureId = Number(id);
        const checked = new Date(o.checkedAt).getTime();
        const prev = byId.get(fixtureId) || past.get(fixtureId);
        if (!prev || !o.utcDate || checked <= prev._lastCheck) continue;
        const m = {
            ...prev, utcDate: o.utcDate, status: o.status, round: o.round || prev.round,
            venue: (o.venue && o.venue.name) ? o.venue : prev.venue,
            _lastCheck: checked, _source: 'id', _checkedById: true
        };
        const kick = new Date(m.utcDate).getTime();
        byId.delete(fixtureId); past.delete(fixtureId);
        if (upcoming(kick, m.status)) byId.set(fixtureId, m); else notePast(m, kick);
    }

    // もと4：毎朝取る前日〜翌日の分で上書き（終わった・延期になった試合は外す）
    const dailyFiles = fs.readdirSync(MATCHES_DIR).filter(f => /^matches_\d{8}\.json$/.test(f)).sort();
    for (const f of dailyFiles.slice(-4)) {
        for (const m of readJson(path.join(MATCHES_DIR, f)).response.matches || []) {
            if (!isJapaneseMatch(m) || m.competition.name === 'Friendlies Clubs') continue;
            const kick = new Date(m.utcDate).getTime();
            const prev = byId.get(m.fixtureId) || past.get(m.fixtureId) || {};
            const { score, leagueId, ...rest } = m;
            const merged = { ...prev, ...rest, round: m.round || prev.round || null, _leagueId: leagueId || prev._leagueId, _lastCheck: now, _source: 'daily', _daily: true };
            byId.delete(m.fixtureId); past.delete(m.fixtureId);
            if (upcoming(kick, m.status)) byId.set(m.fixtureId, merged); else notePast(merged, kick);
        }
    }
    // 過ぎた試合のうち、毎朝の一覧（覚えている45日分）に「終わった」記録がある物は、もう確かめなくてよい
    for (const f of dailyFiles.slice(-48)) {
        if (!past.size) break;
        for (const m of readJson(path.join(MATCHES_DIR, f)).response.matches || []) if (past.has(m.fixtureId) && FINAL.includes(m.status)) past.delete(m.fixtureId);
    }

    // 時刻が仮かどうか
    for (const m of byId.values()) {
        const kick = new Date(m.utcDate).getTime();
        const r = m._leagueId && m.round ? roundShare.get(`${m._leagueId}|${m.round}`) : null;
        const placeholder = r ? r.share >= PLACEHOLDER_SHARE : true;
        const movedOffPlaceholder = m._checkedById && r && r.share >= PLACEHOLDER_SHARE && kick !== r.time;
        m.tentative = m.status === 'TBD' || (!m._daily && !movedOffPlaceholder && kick - m._lastCheck > CONFIRM_DAYS * DAY && placeholder);
    }

    const matches = [...byId.values()].sort((a, b) => a.utcDate.localeCompare(b.utcDate) || a.fixtureId - b.fixtureId);
    return { now, matches, past: [...past.values()], oldestFetch, overrides };
}

function main() {
    const { now, matches: full, oldestFetch } = buildUpcoming();
    // 画面に要る欄だけを書く（_ で始まる欄は内部用）
    const matches = full.map(m => Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith('_') && k !== 'score')));
    const out = {
        generatedAt: new Date(now).toISOString(),
        // チームごとの日程を最後に取った日時（名簿にいるチームのうち、いちばん古い写し）。有料版が終わると、この日付のまま変わらなくなる
        seasonDataFetchedAt: oldestFetch ? new Date(oldestFetch).toISOString() : null,
        matches
    };
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    const text = JSON.stringify(out);
    // 中身（generatedAt 以外）が同じなら書かない（毎朝むだな差分を作らない）
    const same = fs.existsSync(OUT_FILE) && (() => { const o = readJson(OUT_FILE); return JSON.stringify({ ...o, generatedAt: null }) === JSON.stringify({ ...out, generatedAt: null }); })();
    if (!same) fs.writeFileSync(OUT_FILE, text, 'utf8');
    const bySource = s => full.filter(m => m._source === s).length;
    console.log(`[Schedule] これからの日本人選手の試合 ${matches.length}試合（うち時刻が予定 ${matches.filter(m => m.tentative).length}。リーグ全体の日程から足した ${bySource('league')}、試合番号で確かめた ${bySource('id')}）${same ? '：変更なし' : 'を書きました'}`);
}

if (require.main === module) main();
module.exports = { buildUpcoming, loadOverrides, OVERRIDES_FILE, DONE, FINAL, DAY };
