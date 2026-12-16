// generate_web_index.js
const fs = require('fs');
const path = require('path');

// 今日の日付文字列を取得 (JST)
const d = new Date();
d.setUTCHours(d.getUTCHours() + 9);
const dateStr = d.toISOString().split('T')[0].replace(/-/g, '');

const matchesPath = path.join(__dirname, 'public', 'data', 'matches', `matches_${dateStr}.json`);
const indexPath = path.join(__dirname, 'public', 'index.html');
const outputPath = path.join(__dirname, 'public', 'index_web.html');
const playerDictionaryPath = path.join(__dirname, 'public', 'japanese_players.json');

if (!fs.existsSync(matchesPath) || !fs.existsSync(indexPath)) {
    console.log(`[SEO] 必要なファイルがないため、index_web.html の生成をスキップします。`);
    process.exit(0);
}

const allMatches = JSON.parse(fs.readFileSync(matchesPath, 'utf8')).response.matches || [];
const JP_TEAM_PLAYERS = JSON.parse(fs.readFileSync(playerDictionaryPath, 'utf8'));

const { LEAGUE_INFO, MAJOR_LEAGUE_CODES, TEAM_DISPLAYS, LEAGUE_PAGES } = require('./site_dicts');
const { sportsEventLd } = require('./seo_ld');
// 日本での配信（app.js の broadcastLine と同じ決まり）
let BROADCASTS = null;
try { BROADCASTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'broadcasts.json'), 'utf8')); } catch (e) { BROADCASTS = null; }
function broadcastLine(match) {
    if (!BROADCASTS) return '';
    const code = match.competition && match.competition.code;
    let e = (code && code !== 'OTHER') ? BROADCASTS.byCode[code] : null;
    if (!e) {
        const b = BROADCASTS.byName[match.competition && match.competition.name];
        if (b && !b.englandOnly) e = b; // League Cup は他国の大会も同じ名前なので、トップでは出さない
    }
    // 1試合ごとの配信（無料中継など）：日本時間の日付＋チーム2つ（順不同）
    const day = new Date(new Date(match.utcDate).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const one = (BROADCASTS.byMatch || []).find(b => b.date === day && b.teams.includes(match.homeTeam.name) && b.teams.includes(match.awayTeam.name));
    const services = one ? [...one.services] : [];
    for (const sv of (e ? e.services : [])) if (!services.some(x => x.name === sv.name)) services.push(sv);
    if (!services.length) return '';
    const text = services.map(sv => sv.type === '無料' ? `<b style="color:#d32f2f;">${sv.name}（無料）</b>` : `${sv.name}（${sv.type}）`).join('、');
    return `<div style="font-size: 0.75em; color: #666; margin-top: 8px; text-align: center;">視聴：${text}</div>`;
}

// 五大リーグ＆日本人所属チームの試合のみに絞り込んでHTMLを組み立てる
const filtered = allMatches.filter(match => {
    if (!MAJOR_LEAGUE_CODES.includes(match.competition.code)) return false;
    return JP_TEAM_PLAYERS[match.homeTeam.name] !== undefined || JP_TEAM_PLAYERS[match.awayTeam.name] !== undefined;
});

const nowTime = new Date().getTime();

let matchHtml = '\n <h2>今日の試合一覧</h2>\n';
if (filtered.length === 0) {
    matchHtml += '<p style="text-align:center; padding: 40px; color: #888;">該当する試合予定はありません。</p>\n';
} else {
    matchHtml += filtered.map(match => {
        const info = LEAGUE_INFO[match.competition.code] || { flag: "🏳️" };
        
        // タイムゾーン（JST）の計算
        const dateObj = new Date(match.utcDate);
        const matchStartTime = dateObj.getTime();
        const elapsedMinutes = (nowTime - matchStartTime) / (1000 * 60);

        const jstTime = new Date(dateObj.getTime() + 9 * 60 * 60 * 1000);
        
        let displayHour = jstTime.getUTCHours();
        const displayMinute = String(jstTime.getUTCMinutes()).padStart(2, '0');
        
        const todayObj = new Date();
        todayObj.setUTCHours(todayObj.getUTCHours() + 9);
        
        if (jstTime.getUTCDate() !== todayObj.getUTCDate() && jstTime.getTime() > todayObj.getTime()) {
            displayHour += 24;
        }
        let timeStr = `${displayHour}:${displayMinute} (日本時間)`;

        const finishedCodes = ["FT", "AET", "PEN"];
        const inPlayCodes = ["1H", "2H", "HT", "ET", "BT", "P", "SUSP", "INT", "LIVE"];
        const postponedCodes = ["PST", "CANC", "ABD", "AWD", "WO"];

        // 試合進行中・終了の判定
        let isMatchInProgress = false;
        let isMatchFinished = false;

        if (finishedCodes.includes(match.status) || elapsedMinutes >= 120) {
            isMatchFinished = true;
        } else if (inPlayCodes.includes(match.status) || (elapsedMinutes >= 0 && elapsedMinutes < 120)) {
            isMatchInProgress = true;
        }

        if (isMatchInProgress) {
            timeStr += ` <span style="color: #d32f2f; font-weight: bold;">試合中</span>`;
        }
        
        const homeJP = TEAM_DISPLAYS[match.homeTeam.name] || match.homeTeam.name;
        const awayJP = TEAM_DISPLAYS[match.awayTeam.name] || match.awayTeam.name;
        
        const homePlayers = Object.values(JP_TEAM_PLAYERS[match.homeTeam.name] || {}).map(p => p.short).join(', ');
        const awayPlayers = Object.values(JP_TEAM_PLAYERS[match.awayTeam.name] || {}).map(p => p.short).join(', ');

        const homeBadge = homePlayers ? `<div style="font-size: 0.75em; color: white; background: #0046A7; padding: 3px 8px; border-radius: 10px; margin-top: 8px; display: inline-block;">${homePlayers}</div>` : '';
        const awayBadge = awayPlayers ? `<div style="font-size: 0.75em; color: white; background: #0046A7; padding: 3px 8px; border-radius: 10px; margin-top: 8px; display: inline-block;">${awayPlayers}</div>` : '';

        const hScore = match.score?.fullTime?.home;
        const aScore = match.score?.fullTime?.away;
        const status = match.status;

        let scoreDisplay = "";
        if (status === "NS" || status === "TBD" || (hScore === null && !isMatchFinished && !isMatchInProgress)) {
            scoreDisplay = `<div style="font-size: 1.3em; font-weight: 900; color: #432517;">VS</div>`;
        } else {
            let statusJp = "試合中";
            if (isMatchFinished) statusJp = "終了";
            else if (postponedCodes.includes(status)) statusJp = "延期・中止";

            scoreDisplay = `
                <div class="spoiler-btn" onclick="this.style.display='none'; this.nextElementSibling.style.display='block';">
                    ${statusJp}<br><span>結果を見る</span>
                </div>
                <div class="actual-score">
                    ${hScore ?? 0} - ${aScore ?? 0}
                </div>`;
        }

        let cardClasses = ['match-card'];
        if (isMatchInProgress) cardClasses.push('match-in-play');
        else if (isMatchFinished) cardClasses.push('match-finished');

        return `
            <div class="${cardClasses.join(' ')}">
                <div style="position: relative; margin-bottom: 10px; text-align: center;">
                    <span style="position: absolute; left: 0; top: 50%; transform: translateY(-50%); font-size: 1.1rem;">${info.flag}</span>
                    <span style="font-size: 0.85em; color: #666; font-weight: bold;">${timeStr}</span>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div style="width: 38%; text-align: center;">
                        <div class="player-name" style="font-weight: bold; font-size: 1rem; line-height: 1.4;">${homeJP}</div>
                        ${homeBadge}
                    </div>
                    <div style="width: 24%; text-align: center; margin-top: 5px; display: flex; justify-content: center; align-items: center;">
                        ${scoreDisplay}
                    </div>
                    <div style="width: 38%; text-align: center;">
                        <div class="player-name" style="font-weight: bold; font-size: 1rem; line-height: 1.4;">${awayJP}</div>
                        ${awayBadge}
                    </div>
                </div>
                ${broadcastLine(match)}
            </div>`;
    }).join('\n');
}

// 元の index.html を読み込んで <main id="match-list"> の中身を書き換えて index_web.html として保存する
let indexHtml = fs.readFileSync(indexPath, 'utf8');
const regex = /(<main id="match-list">)[\s\S]*?(<\/main>)/i;
indexHtml = indexHtml.replace(regex, `$1${matchHtml}$2`);

// 改行タグ（<br>）と行高（line-height）を追加
indexHtml = indexHtml.replace(
    '<h1>予定確認</h1>',
    '<h1 style="font-size: 1.2rem; line-height: 1.4;">海外サッカー 日本人選手<br>試合日程・結果</h1>'
);

// タブコンテナの左側に「過去の結果」ボタンをインジェクションする処理
const targetTabContainer = '<div class="tab-container" style="margin-bottom: 12px;">';
const injectedButtonHtml = `${targetTabContainer}\n            <button class="tab-btn" onclick="location.href='archive/index.html'" style="background: #8b4513; color: #ECDBBF;">過去</button>`;

indexHtml = indexHtml.replace(targetTabContainer, injectedButtonHtml);

// 選手別ページ（generate_player_pages.js が作る）への入口を </main> の直後に置く
// （main の中は app.js が描き直すので、外に置く。Web版だけ）
const allPlayerNames = [];
for (const ps of Object.values(JP_TEAM_PLAYERS)) for (const p of Object.values(ps)) allPlayerNames.push(p.full);
// リーグ別ページ（generate_player_pages.js が作ったものだけ）へのリンク
const leagueLinks = Object.values(LEAGUE_PAGES)
    .filter(l => fs.existsSync(path.join(__dirname, 'public', 'league', l.slug, 'index.html')))
    .map(l => `<a href="league/${l.slug}/" style="color: #8b4513; font-weight: bold; margin-right: 10px;">${l.name}</a>`).join('\n            ');
const playerLinksHtml = `
    <section style="width: 95%; max-width: 500px; margin: -110px auto 0; background: #fff8dc; border: 3px solid #8b4513; border-radius: 12px; padding: 12px 14px; color: #333;">
        <h2 style="font-size: 1rem; margin: 0 0 8px; color: #432517;">リーグ別の日本人選手</h2>
        <div style="font-size: 0.85rem; line-height: 2; margin-bottom: 10px;">
            ${leagueLinks}
        </div>
        <h2 style="font-size: 1rem; margin: 0 0 8px; color: #432517;">選手別の試合日程・成績</h2>
        <div style="font-size: 0.85rem; line-height: 2;">
            ${allPlayerNames.map(n => `<a href="player/${encodeURIComponent(n)}/" style="color: #8b4513; margin-right: 10px;">${n}</a>`).join('\n            ')}
        </div>
        <div style="text-align: right; margin-top: 6px;"><a href="player/" style="color: #8b4513; font-weight: bold;">リーグ別の選手一覧へ</a></div>
    </section>
    <div style="height: 160px;"></div>`;
indexHtml = indexHtml.replace('</main>', `</main>${playerLinksHtml}`);

// これからの試合を Google 向けの構造化データ（SportsEvent）として head に入れる（会場の分かっている試合だけ）
const FINISHED_CODES = ["FT", "AET", "PEN"];
const events = filtered
    .filter(m => !FINISHED_CODES.includes(m.status) && new Date(m.utcDate).getTime() > Date.now() - 2 * 3600 * 1000)
    .map(m => sportsEventLd(m, 'https://football.shioya-soft.com/', n => TEAM_DISPLAYS[n] || n, (LEAGUE_INFO[m.competition.code] || {}).jp || m.competition.name))
    .filter(Boolean);
if (events.length) {
    indexHtml = indexHtml.replace('</head>', `    <script type="application/ld+json">\n${JSON.stringify(events)}\n    </script>\n</head>`);
}

fs.writeFileSync(outputPath, indexHtml, 'utf8');
console.log(`[SEO] Web版専用の index_web.html を同じ階層に生成しました。（過去の結果ボタン追加済）`);