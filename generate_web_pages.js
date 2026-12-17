// generate_web_pages.js
// 「昨日の日本人」（performance.html）と「今週の日本代表」（best11.html）に、いちばん新しい中身を文字で埋め込んだ
// Web版（public/performance_web.html・public/best11_web.html）を作る。画面の JavaScript が動く前から中身があり、Google にも伝わる。
// GitHub Actions の deploy_pages.yml が、公開のたびに実行して差し替える（できたファイルは git に入れない）。
// 使うのは public/ の中のデータだけ（API は使わない）。手元で確かめるときは `node generate_web_pages.js`。
const fs = require('fs');
const path = require('path');
const { TEAM_DISPLAYS, LEAGUE_INFO, COMPETITION_LABELS } = require('./site_dicts');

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
        const comp = (LEAGUE_INFO[m.competition.code] || COMPETITION_LABELS[m.competition.name] || { jp: m.competition.name }).jp;
        return `
        <div class="report-card">
            <div class="match-info">
                <span>${teamJP(m.homeTeam.name)} vs ${teamJP(m.awayTeam.name)}（${comp}）</span>
                <span>スコア: ${m.score?.fullTime?.home ?? '-'} - ${m.score?.fullTime?.away ?? '-'}</span>
            </div>${ps.map(s => `
            <div class="player-row">
                <div class="player-header">
                    <span class="player-name">${playerHtml(s.name)}</span>
                    <span class="rating-badge">評点: ${Number(s.rating) > 0 ? s.rating : '-'}</span>
                </div>
                <div class="stat-details">${s.minutes > 0 ? `${s.minutes}分出場` : '出場なし'}${s.goals > 0 ? ` <span class="event-badge">${s.goals}ゴール</span>` : ''}${s.assists > 0 ? ` <span class="event-badge">${s.assists}アシスト</span>` : ''}</div>
            </div>`).join('')}
        </div>`;
    }).join('');

    let html = fs.readFileSync(path.join(PUBLIC_DIR, 'performance.html'), 'utf8');
    html = replaceOnce(html, '<p id="loadingText" style="text-align: center;">データを読み込み中...</p>',
        `<div data-stats-date="${day}"><h2 style="font-size: 1.1rem; text-align: center;">${jpDate(day)}の日本人選手の成績</h2>${cards}
        </div>`);
    html = replaceOnce(html, 'カレンダーから過去の日付を確認</a>', `カレンダーから過去の日付を確認</a>
        <div style="font-size: 0.85rem; line-height: 2; margin-top: 8px;">${days.slice(0, 7).map(d => `<a href="archive/${d}/index.html" style="color: inherit; margin: 0 5px; white-space: nowrap;">${+d.slice(4, 6)}/${+d.slice(6)}の結果</a>`).join(' ')}</div>`);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'performance_web.html'), html, 'utf8');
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
    const row = (pos, p, score) => `<tr style="border-top: 1px dashed #d2b48c;"><td style="padding: 6px 4px;">${pos}</td><td style="padding: 6px 4px; text-align: left;">${top > 0 && Math.abs(score - top) < 1e-9 ? '<span style="color: #d4a017;" title="今週の最高評価">★</span> ' : ''}<b>${playerHtml(p.name, 'color: #8b4513;')}</b>${teamOf[p.name] ? `<br><span style="font-size: 0.8em; color: #666;">${teamJP(teamOf[p.name])}</span>` : ''}</td><td style="padding: 6px 4px;">${score.toFixed(1)}</td></tr>`;
    const section = `
        <section style="max-width: 400px; margin: 20px auto 0; background: #fff8dc; border: 3px solid #8b4513; border-radius: 12px; padding: 12px 14px; color: #333;">
            <h2 style="font-size: 1rem; margin: 0 0 8px; color: #432517; text-align: center;">今週の日本代表 ${latest.label}のメンバー</h2>
            <p style="font-size: 0.85rem; text-align: center; margin: 0 0 8px;">フォーメーション ${data.formation}</p>
            <table style="width: 100%; border-collapse: collapse; font-size: 0.9rem; text-align: center;">
                <tr><th>位置</th><th style="text-align: left; padding-left: 4px;">選手</th><th>評点</th></tr>
                ${starters.map(p => row(String(p.posId).replace(/\d+$/, ''), p, (p.finalScore || 0) * (p.suit || 1))).join('\n                ')}
                ${subs.map(p => row('控え', p, (p.baseScore || p.finalScore || 0) * (p.suit || 1))).join('\n                ')}
            </table>
        </section>`;

    let html = fs.readFileSync(path.join(PUBLIC_DIR, 'best11.html'), 'utf8');
    const anchor = '<p style="text-align: center;">データを集計中...</p>\n        </div>';
    html = replaceOnce(html, anchor, anchor + section);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'best11_web.html'), html, 'utf8');
    console.log(`[SEO] best11_web.html を作りました（${latest.label}・${starters.length}人＋控え${subs.length}人）`);
}

let failed = false;
for (const build of [buildPerformance, buildBest11]) {
    try { build(); } catch (e) { failed = true; console.error(`[Error] ${build.name}: ${e.message}`); }
}
if (failed) process.exitCode = 1;
