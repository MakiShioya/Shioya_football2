// build_schedule.js
// これからの試合日程を public/data/schedule/upcoming.json にまとめる（毎朝 local_update.sh から。API は使わない）。
//   もと1：data_raw/fixtures_team/*.json … fetch_season_data.js schedule が有料版の期間（〜2027-01-16）に毎朝取る、チームごとの今季全試合
//   もと2：public/data/matches/matches_*.json … fetch_data.js が毎朝取る前日〜翌日の分（こちらの方が新しいので、同じ試合は上書きする）
// 有料版が終わったあとも、もと1は最後に取った時点の写しとして使い続ける。
// 時刻が仮のこと：リーグは数週間前まで開始時刻を決めないので、「データを取った日から10日より先」の試合は tentative（予定）とする。

const fs = require('fs');
const path = require('path');
const { mapLeagueIdToCode, competitionName } = require('./league_codes');
const { hasNamesakeTeam } = require('./public/team_names.js');

const RAW_DIR = path.join(__dirname, 'data_raw', 'fixtures_team');
const MATCHES_DIR = path.join(__dirname, 'public', 'data', 'matches');
const OUT_FILE = path.join(__dirname, 'public', 'data', 'schedule', 'upcoming.json');
const TENTATIVE_DAYS = 10;
const DONE = ['FT', 'AET', 'PEN', 'PST', 'CANC', 'ABD', 'AWD', 'WO'];
const dict = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'japanese_players.json'), 'utf8'));

const now = Date.now();
const isJapaneseMatch = m => !hasNamesakeTeam(m) && (dict[m.homeTeam.name] || dict[m.awayTeam.name]);
const byId = new Map();
let oldestFetch = null;

// もと1：チームごとの今季全試合
if (fs.existsSync(RAW_DIR)) {
    for (const f of fs.readdirSync(RAW_DIR).filter(f => f.endsWith('.json'))) {
        const j = JSON.parse(fs.readFileSync(path.join(RAW_DIR, f), 'utf8'));
        const fetched = new Date(j.fetchedAt).getTime();
        if (!oldestFetch || fetched < oldestFetch) oldestFetch = fetched;
        for (const x of j.response || []) {
            const kick = new Date(x.fixture.date).getTime();
            if (kick < now - 3 * 3600 * 1000 || DONE.includes(x.fixture.status.short)) continue;
            if (x.league.name === 'Friendlies Clubs') continue;
            const m = {
                fixtureId: x.fixture.id,
                utcDate: x.fixture.date,
                competition: { code: mapLeagueIdToCode(x.league.id), name: competitionName(x.league) },
                round: x.league.round || null,
                homeTeam: { name: x.teams.home.name, id: x.teams.home.id },
                awayTeam: { name: x.teams.away.name, id: x.teams.away.id },
                status: x.fixture.status.short,
                venue: { name: x.fixture.venue?.name || null, city: x.fixture.venue?.city || null },
                tentative: x.fixture.status.short === 'TBD' || kick - fetched > TENTATIVE_DAYS * 24 * 3600 * 1000
            };
            if (!isJapaneseMatch(m)) continue;
            const prev = byId.get(m.fixtureId);
            if (!prev || prev._fetched < fetched) byId.set(m.fixtureId, { ...m, _fetched: fetched });
        }
    }
}

// もと2：毎朝取る前日〜翌日の分で上書き（終わった・延期になった試合は外す）
for (const f of fs.readdirSync(MATCHES_DIR).filter(f => /^matches_\d{8}\.json$/.test(f)).sort().slice(-4)) {
    for (const m of JSON.parse(fs.readFileSync(path.join(MATCHES_DIR, f), 'utf8')).response.matches || []) {
        if (!isJapaneseMatch(m) || m.competition.name === 'Friendlies Clubs') continue;
        const kick = new Date(m.utcDate).getTime();
        if (DONE.includes(m.status) || kick < now - 3 * 3600 * 1000) { byId.delete(m.fixtureId); continue; }
        const prev = byId.get(m.fixtureId) || {};
        byId.set(m.fixtureId, { ...prev, ...m, round: prev.round || null, tentative: false, _fetched: now });
    }
}

const matches = [...byId.values()].map(({ _fetched, score, ...m }) => m).sort((a, b) => a.utcDate.localeCompare(b.utcDate) || a.fixtureId - b.fixtureId);
const out = {
    generatedAt: new Date(now).toISOString(),
    // チームごとの日程を最後に取った日時（いちばん古いチーム）。有料版が終わると、この日付のまま変わらなくなる
    seasonDataFetchedAt: oldestFetch ? new Date(oldestFetch).toISOString() : null,
    matches
};
fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
const text = JSON.stringify(out);
// 中身（generatedAt 以外）が同じなら書かない（毎朝むだな差分を作らない）
const same = fs.existsSync(OUT_FILE) && (() => { const o = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8')); return JSON.stringify({ ...o, generatedAt: null }) === JSON.stringify({ ...out, generatedAt: null }); })();
if (!same) fs.writeFileSync(OUT_FILE, text, 'utf8');
console.log(`[Schedule] これからの日本人選手の試合 ${matches.length}試合（うち時刻が予定 ${matches.filter(m => m.tentative).length}）${same ? '：変更なし' : 'を書きました'}`);
