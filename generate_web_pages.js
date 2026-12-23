// generate_web_pages.js
// 「昨日の日本人」（performance.html）と「今週の日本代表」（best11.html）に、いちばん新しい中身を文字で埋め込んだ
// Web版（public/performance_web.html・public/best11_web.html）を作る。画面の JavaScript が動く前から中身があり、Google にも伝わる。
// GitHub Actions の deploy_pages.yml が、公開のたびに実行して差し替える（できたファイルは git に入れない）。
// 使うのは public/ の中のデータだけ（API は使わない）。手元で確かめるときは `node generate_web_pages.js`。
const fs = require('fs');
const path = require('path');
const { TEAM_DISPLAYS, LEAGUE_INFO, COMPETITION_LABELS } = require('./site_dicts');

const { addFlags } = require('./player_flags.js');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MATCHES_DIR = path.join(PUBLIC_DIR, 'data', 'matches');
const BEST11_DIR = path.join(PUBLIC_DIR, 'data', 'best11');
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const teamJP = n => TEAM_DISPLAYS[n] || n;
const playerHtml = (name, style = 'color: inherit;') => fs.existsSync(path.join(PUBLIC_DIR, 'player', name, 'index.html'))
    ? `<a href="player/${encodeURIComponent(name)}/" style="${style}">${name}</a>` : name;
const jpDate = ymd => {
    const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)));
    return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${'日月火水木金土'[d.getUTCDay()]}）`;
};
// 評点の段階（画面の performance.js・best11.js と同じ。色は各ページの rank-*。2026-12-17 作り直し）
const rankClass = v => v >= 10 ? 'rank-10' : v >= 9 ? 'rank-9' : v >= 8 ? 'rank-8' : v >= 7 ? 'rank-7' : v >= 6 ? 'rank-6' : 'rank-low';
// 目印の文字列が見つからないまま公開しないように、無ければ止める（公開側は元のページのまま出す）
function replaceOnce(html, from, to) {
    if (html.split(from).length !== 2) throw new Error(`差し込む場所が見つかりません: ${from.slice(0, 60)}`);
    return html.replace(from, () => to);
}

// ---------- 昨日の日本人 ----------
function buildPerformance() {
    // 「昨日」＝今から6時間引いた日の前日（performance.js と同じ数え方）。日本人の出場が無い日は、直近の出場のあった日を出す
    const limit = new Date(Date.now() + (9 - 6 - 24) * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
    const days = fs.readdirSync(MATCHES_DIR).map(f => (f.match(/^stats_(\d{8})\.json$/) || [])[1])
        .filter(d => d && d <= limit && fs.existsSync(path.join(MATCHES_DIR, `matches_${d}.json`))).sort().reverse()
        .filter((d, i) => i < 30 && (readJson(path.join(MATCHES_DIR, `stats_${d}.json`)).stats || []).length > 0);
    const day = days[0];
    if (!day) return;
    const matches = {};
    for (const m of readJson(path.join(MATCHES_DIR, `matches_${day}.json`)).response.matches) matches[m.fixtureId] = m;
    const byMatch = {};
    for (const s of readJson(path.join(MATCHES_DIR, `stats_${day}.json`)).stats) if (matches[s.fixtureId]) (byMatch[s.fixtureId] = byMatch[s.fixtureId] || []).push(s);

    const cards = Object.entries(byMatch).map(([id, ps]) => {
        const m = matches[id];
        // 試合の行の頭に大会の国旗と大会名（performance.js と同じ形。2026-12-18）
        const ci = LEAGUE_INFO[m.competition.code] || COMPETITION_LABELS[m.competition.name] || { jp: m.competition.name };
        const comp = `${ci.flag ? ci.flag + ' ' : ''}${ci.jp}`;
        return `
        <div class="report-card">
            <div class="match-comp">${comp}</div>
            <div class="match-info">
                <span>${teamJP(m.homeTeam.name)} vs ${teamJP(m.awayTeam.name)}</span>
                <span>スコア: ${m.score?.fullTime?.home ?? '-'} - ${m.score?.fullTime?.away ?? '-'}</span>
            </div>${ps.map(s => `
            <div class="player-row">
                <div class="player-header">
                    <span class="player-name">${playerHtml(s.name)}</span>
                    ${Number(s.rating) > 0 ? `<span class="rating-badge ${rankClass(Number(s.rating))}">評点 ${s.rating}</span>` : '<span class="rating-badge rating-none">評点 -</span>'}
                </div>
                <div class="stat-details">${s.minutes > 0 ? `${s.minutes}分出場` : '出場なし'}${s.goals > 0 ? `<span class="event-badge">${s.goals}ゴール</span>` : ''}${s.assists > 0 ? `<span class="event-badge">${s.assists}アシスト</span>` : ''}</div>
            </div>`).join('')}
        </div>`;
    }).join('');

    let html = fs.readFileSync(path.join(PUBLIC_DIR, 'performance.html'), 'utf8');
    html = replaceOnce(html, '<p id="loadingText" class="empty-note">データを読み込み中...</p>',
        `<div data-stats-date="${day}"><h2 class="perf-day">${jpDate(day)}の日本人選手の成績</h2>${cards}
        </div>`);
    html = replaceOnce(html, 'カレンダーから過去の日付を確認</a>', `カレンダーから過去の日付を確認</a>
        <div class="archive-day-links">${days.slice(0, 7).map(d => `<a href="archive/${d}/index.html">${+d.slice(4, 6)}/${+d.slice(6)}の結果</a>`).join(' ')}</div>`);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'performance_web.html'), addFlags(html), 'utf8');
    console.log(`[SEO] performance_web.html を作りました（${day}・${Object.keys(byMatch).length}試合）`);
}

// ---------- 今週の日本代表 ----------
function buildBest11() {
    const index = readJson(path.join(BEST11_DIR, 'best11_index.json'));
    const latest = index[index.length - 1];
    const data = readJson(path.join(BEST11_DIR, `Confirmed_${latest.file}`));
    const starters = data.list.filter(p => !p.isDummy);
    const names = starters.map(p => p.name);
    const subs = (readJson(path.join(BEST11_DIR, latest.file)).list || []).filter(p => !names.includes(p.name) && !p.isDummy)
        .sort((a, b) => (b.baseScore || b.finalScore) - (a.baseScore || a.finalScore)).slice(0, 7);
    const teamOf = {};
    for (const [team, ps] of Object.entries(readJson(path.join(PUBLIC_DIR, 'japanese_players.json')))) for (const p of Object.values(ps)) teamOf[p.full] = team;

    // 今週いちばん評価の高い選手（全員の中で。同点なら全員）に ★（画面の best11.js と同じ）
    const top = Math.max(0, ...starters.map(p => (p.finalScore || 0) * (p.suit || 1)), ...subs.map(p => (p.baseScore || p.finalScore || 0) * (p.suit || 1)));
    // 見た目は best11.html の b11-*（2026-12-17 作り直し：箱をやめ、線で区切る）
    const row = (pos, p, score) => `<tr><td>${pos}</td><td class="b11-player">${top > 0 && Math.abs(score - top) < 1e-9 ? '<span class="top-star" title="今週の最高評価">★</span>' : ''}<b class="b11-name">${playerHtml(p.name)}</b>${teamOf[p.name] ? `<br><span class="b11-team">${teamJP(teamOf[p.name])}</span>` : ''}</td><td><span class="sub-rating ${rankClass(score)}">${score.toFixed(1)}</span></td></tr>`;
    const section = `
        <section class="b11-members">
            <h2>今週の日本代表 ${latest.label}のメンバー</h2>
            <p class="b11-formation">フォーメーション ${data.formation}</p>
            <table class="b11-table">
                <tr><th>位置</th><th style="text-align: left;">選手</th><th>評点</th></tr>
                ${starters.map(p => row(String(p.posId).replace(/\d+$/, ''), p, (p.finalScore || 0) * (p.suit || 1))).join('\n                ')}
                ${subs.map(p => row('控え', p, (p.baseScore || p.finalScore || 0) * (p.suit || 1))).join('\n                ')}
            </table>
        </section>`;

    let html = fs.readFileSync(path.join(PUBLIC_DIR, 'best11.html'), 'utf8');
    // 上の帯の2行目（フォーメーション）も最初から入れておく（読み込み後に変わらない＝がたつかない。2026-12-18）
    html = replaceOnce(html, '<span id="b11-formation" style="font-size: 0.7em;">フォーメーション</span>', `<span id="b11-formation" style="font-size: 0.7em;">フォーメーション ${data.formation}</span>`);
    const anchor = '<p class="empty-note">データを集計中...</p>\n        </div>';
    html = replaceOnce(html, anchor, anchor + section);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'best11_web.html'), addFlags(html), 'utf8');
    console.log(`[SEO] best11_web.html を作りました（${latest.label}・${starters.length}人＋控え${subs.length}人）`);
}

let failed = false;
for (const build of [buildPerformance, buildBest11]) {
    try { build(); } catch (e) { failed = true; console.error(`[Error] ${build.name}: ${e.message}`); }
}
if (failed) process.exitCode = 1;
