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

const { LEAGUE_INFO, COMPETITION_LABELS, hasNamesakeTeam, TEAM_DISPLAYS, LEAGUE_PAGES } = require('./site_dicts');
const teamJP = name => TEAM_DISPLAYS[name] || name;
// 大会の旗と名前（app.js の competitionInfo と同じ決まり）
const competitionInfo = m => LEAGUE_INFO[m.competition.code] || COMPETITION_LABELS[m.competition.name] || { flag: '', jp: m.competition.name || '' };
// 日本人選手のいるチームの試合か（同じ名前の別の国のチームは除く。app.js の isJapaneseTeamMatch と同じ）
const isJapaneseTeamMatch = m => !hasNamesakeTeam(m) && (JP_TEAM_PLAYERS[m.homeTeam.name] !== undefined || JP_TEAM_PLAYERS[m.awayTeam.name] !== undefined);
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

// 日本人所属チームの試合（全リーグ・カップ戦）でHTMLを組み立てる。画面の最初の表示（app.js）と同じ絞り込み
const filtered = allMatches.filter(isJapaneseTeamMatch);
// 会場：今日の試合の会場が保存されていなければ、今季の日程（schedule/upcoming.json。有料版の期間に取った各チームの日程）の会場を使う。
// 試合の構造化データ（SportsEvent）は会場が必須のため
try {
    const up = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'schedule', 'upcoming.json'), 'utf8')).matches || [];
    const venueOf = new Map(up.filter(m => m.venue && m.venue.name).map(m => [m.fixtureId, m.venue]));
    for (const m of filtered) if (!(m.venue && m.venue.name) && venueOf.has(m.fixtureId)) m.venue = venueOf.get(m.fixtureId);
} catch (e) { /* 日程ファイルが無ければそのまま */ }
const { teamSlug } = require('./public/team_names.js');
// カードのチーム名（日本人のいるチームはチームのページへ）と、選手の名前（選手ページへ）のリンク
const teamLinkHtml = name => JP_TEAM_PLAYERS[name] ? `<a href="team/${teamSlug(name)}/" style="color: inherit; text-decoration: none;">${teamJP(name)}</a>` : teamJP(name);
const playerLinksOf = name => Object.values(JP_TEAM_PLAYERS[name] || {}).map(p => `<a href="player/${encodeURIComponent(p.full)}/" style="color: white;">${p.short}</a>`).join(', ');

const nowTime = new Date().getTime();

const jpDate = ymd => {
    const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)));
    return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${'日月火水木金土'[d.getUTCDay()]}）`;
};
// data-match-date：app.js が「同じ日の中身がもう入っている」と見分けるための目印
let matchHtml = `\n <h2 data-match-date="${dateStr}" style="font-size: 1.1rem; text-align: center;">今日 ${jpDate(dateStr)}の日本人選手の試合</h2>\n`;
if (filtered.length === 0) {
    matchHtml += '<p style="text-align:center; padding: 30px 16px; color: #888;">今日は、日本人選手のいるチームの試合はありません。</p>\n';
} else {
    matchHtml += filtered.map(match => {
        const info = competitionInfo(match);
        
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
        
        const homeJP = teamLinkHtml(match.homeTeam.name);
        const awayJP = teamLinkHtml(match.awayTeam.name);
        
        const homePlayers = playerLinksOf(match.homeTeam.name);
        const awayPlayers = playerLinksOf(match.awayTeam.name);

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
                    <div style="font-size: 0.72em; color: #666;">${info.jp}</div>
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
const injectedButtonHtml = `${targetTabContainer}\n            <a class="tab-btn" href="archive/index.html" style="background: #8b4513; color: #ECDBBF; text-align: center; text-decoration: none;">過去</a>`;

indexHtml = indexHtml.replace(targetTabContainer, injectedButtonHtml);

// 選手別ページ（generate_player_pages.js が作る）への入口を </main> の直後に置く
// （main の中は app.js が描き直すので、外に置く。Web版だけ）
// リーグごとの見出しをつけた選手の一覧。所属リーグは generate_player_pages.js が決めて public/data/players_by_league.json に書く
// （local_update.sh では generate_player_pages.js を先に実行する）。無ければ辞書の順に並べる
let playerGroups;
try { playerGroups = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'players_by_league.json'), 'utf8')); }
catch (e) { playerGroups = [{ label: '海外日本人選手', slug: null, players: Object.values(JP_TEAM_PLAYERS).flatMap(ps => Object.values(ps)).map(p => ({ full: p.full })) }]; }
// 名前の途中で改行しないように、1人ずつ inline-block にする
const nameLink = p => `<a href="player/${encodeURIComponent(p.full)}/" style="display: inline-block; white-space: nowrap; color: #8b4513; margin-right: 12px;">${p.full}</a>`;
const playerGroupsHtml = playerGroups.map(g => `
        <h3 style="font-size: 0.9rem; margin: 10px 0 2px; color: #432517; border-bottom: 1px dashed #d2b48c; padding-bottom: 2px;">${g.slug ? `<a href="league/${g.slug}/" style="color: #432517;">${g.label}</a>` : g.label}</h3>
        <div style="font-size: 0.85rem; line-height: 2;">
            ${g.players.map(nameLink).join('\n            ')}
        </div>`).join('');
// 昨日・明日の試合（画面のタブは JavaScript で切り替わるので、Google にも伝わるように文字でも置く）
const addDays = (ymd, n) => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + n)).toISOString().slice(0, 10).replace(/-/g, '');
const readDay = ymd => {
    try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'matches', `matches_${ymd}.json`), 'utf8')).response.matches.filter(isJapaneseTeamMatch); } catch (e) { return []; }
};
const playerLink = p => `<a href="player/${encodeURIComponent(p.full)}/" style="color: #8b4513;">${p.full}</a>`;
function dayListHtml(title, ymd, moreHtml) {
    const ms = readDay(ymd).sort((a, b) => a.utcDate.localeCompare(b.utcDate));
    if (!ms.length) return '';
    const rows = ms.map(m => {
        const t = new Date(new Date(m.utcDate).getTime() + 9 * 3600 * 1000);
        const hour = t.toISOString().slice(0, 10).replace(/-/g, '') > ymd ? t.getUTCHours() + 24 : t.getUTCHours();
        const ps = [m.homeTeam.name, m.awayTeam.name].flatMap(n => Object.values(JP_TEAM_PLAYERS[n] || {}));
        return `<li style="padding: 7px 0; border-top: 1px dashed #d2b48c;"><span style="color: #666;">${hour}:${String(t.getUTCMinutes()).padStart(2, '0')} ${competitionInfo(m).jp}</span><br><b>${teamJP(m.homeTeam.name)} 対 ${teamJP(m.awayTeam.name)}</b><br>${ps.map(playerLink).join('、')}</li>`;
    }).join('\n            ');
    return `
        <h2 style="font-size: 1rem; margin: 0 0 8px; color: #432517;">${title} ${jpDate(ymd)}の日本人選手の試合</h2>
        <ul style="list-style: none; margin: 0 0 8px; padding: 0; font-size: 0.85rem; line-height: 1.6;">
            ${rows}
        </ul>
        ${moreHtml}`;
}
const yesterday = addDays(dateStr, -1), tomorrow = addDays(dateStr, 1);
const more = (href, text) => `<div style="text-align: right; margin: 0 0 16px; font-size: 0.85rem;"><a href="${href}" style="color: #8b4513; font-weight: bold;">${text}</a></div>`;
const daysHtml = dayListHtml('明日', tomorrow, '<div style="margin-bottom: 16px;"></div>')
    + dayListHtml('昨日', yesterday, more('performance.html', '昨日の日本人選手の成績を見る').replace('margin: 0 0 16px', 'margin: 0 0 4px')
    + more('results/', '直近1週間の試合結果をまとめて見る'));

// サイトの説明と運営者の情報（検索エンジンと、初めて来た人のため。2026-12-17〜）
const playerCount = Object.values(JP_TEAM_PLAYERS).reduce((n, ps) => n + Object.keys(ps).length, 0);
const aboutHtml = `
        <h2 style="font-size: 1rem; margin: 18px 0 6px; color: #432517; border-top: 2px dashed #d2b48c; padding-top: 12px;">しおやフットボールについて</h2>
        <p style="font-size: 0.85rem; line-height: 1.7; margin: 0 0 8px;">しおやフットボールは、海外のクラブでプレーする日本人サッカー選手（${playerCount}人）の試合日程・結果・成績をまとめたサイトです。プレミアリーグ・ラ・リーガ・ブンデスリーガなどの欧州5大リーグに加え、ベルギー・オランダ・ポルトガルや2部リーグ、国内カップ戦・欧州カップ戦の試合も日本時間で掲載し、毎朝9時ごろに更新しています。選手ごとの次の試合・今季の成績・経歴、日本での視聴方法、移籍情報も確認できます。</p>
        <p style="font-size: 0.75rem; color: #666; margin: 0 0 6px;">試合・成績のデータ：API-Football（API-Sports）。配信情報は各サービスの公表内容をもとに掲載しています。</p>
        <div style="font-size: 0.8rem; line-height: 2;">
            <a href="about/" style="color: #8b4513;">このサイトについて</a>
            ／ 運営：<a href="https://shioya-soft.com/" style="color: #8b4513;">しおやソフト</a>
            ／ <a href="watch/" style="color: #8b4513;">日本で観る方法</a>
            ／ <a href="https://shioya-soft.com/football/" style="color: #8b4513;">アプリの紹介</a>
            ／ <a href="https://shioya-soft.com/terms/" style="color: #8b4513;">利用規約</a>
            ／ <a href="https://shioya-soft.com/privacy/" style="color: #8b4513;">プライバシーポリシー</a>
            ／ <a href="https://shioya-soft.com/support/" style="color: #8b4513;">お問い合わせ</a>
        </div>`;

const playerLinksHtml = `
    <section style="width: 95%; max-width: 500px; margin: -110px auto 0; background: #fff8dc; border: 3px solid #8b4513; border-radius: 12px; padding: 12px 14px; color: #333;">
        <div style="text-align: center; margin: 0 0 14px;"><a href="schedule/" style="display: inline-block; padding: 10px 16px; background: #8b4513; color: #ECDBBF; border-radius: 10px; font-weight: bold; text-decoration: none;">今週・来週の試合日程を見る（全選手）</a>
            <div style="margin-top: 8px; font-size: 0.85rem;"><a href="watch/" style="color: #8b4513; font-weight: bold;">海外サッカーを日本で観る方法（配信サービスまとめ）</a></div></div>${daysHtml}
        <h2 style="font-size: 1rem; margin: 0 0 4px; color: #432517;">リーグ別・選手別の試合日程・成績</h2>${playerGroupsHtml}
        <div style="text-align: right; margin-top: 8px;"><a href="standings/" style="color: #8b4513; font-weight: bold;">順位表（日本人選手の所属クラブは何位？）</a></div>
        <div style="text-align: right; margin-top: 4px;"><a href="europe/" style="color: #8b4513; font-weight: bold;">CL・EL・ECLの日本人選手（日程・成績）</a></div>
        <div style="text-align: right; margin-top: 4px;"><a href="ranking/" style="color: #8b4513; font-weight: bold;">日本人選手の得点・アシストランキング</a></div>
        <div style="text-align: right; margin-top: 4px;"><a href="player/" style="color: #8b4513; font-weight: bold;">海外日本人選手の一覧へ</a></div>
        ${aboutHtml}
    </section>
    <div style="height: 160px;"></div>`;
indexHtml = indexHtml.replace('</main>', `</main>${playerLinksHtml}`);

// 検索結果に出る説明文を、その日の試合が分かる形にする（毎朝変わる。2026-12-17〜）
{
    const names = [];
    for (const m of [...filtered].sort((a, b) => a.utcDate.localeCompare(b.utcDate)))
        for (const t of [m.homeTeam.name, m.awayTeam.name]) for (const p of Object.values(JP_TEAM_PLAYERS[t] || {})) if (!names.includes(p.full)) names.push(p.full);
    const todayText = filtered.length
        ? `今日${jpDate(dateStr).replace(/（.）$/, '')}は日本人選手のいるチームの試合が${filtered.length}試合（${names.slice(0, 4).join('・')}${names.length > 4 ? 'ほか' : ''}）。`
        : `今日${jpDate(dateStr).replace(/（.）$/, '')}は日本人選手のいるチームの試合はありません。`;
    const desc = `海外サッカーでプレーする日本人選手の試合日程（日本時間）・結果・成績を毎朝更新。${todayText}選手別・リーグ別・チーム別の日程や移籍情報も。`;
    indexHtml = indexHtml.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${desc}">`)
        .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${desc}">`);
}

// これからの試合を Google 向けの構造化データ（SportsEvent）として head に入れる（会場の分かっている試合だけ）
const FINISHED_CODES = ["FT", "AET", "PEN"];
const events = filtered
    .filter(m => !FINISHED_CODES.includes(m.status) && new Date(m.utcDate).getTime() > Date.now() - 2 * 3600 * 1000)
    .map(m => sportsEventLd(m, 'https://football.shioya-soft.com/', teamJP, competitionInfo(m).jp))
    .filter(Boolean);
if (events.length) {
    indexHtml = indexHtml.replace('</head>', `    <script type="application/ld+json">\n${JSON.stringify(events)}\n    </script>\n</head>`);
}

fs.writeFileSync(outputPath, indexHtml, 'utf8');
console.log(`[SEO] Web版専用の index_web.html を同じ階層に生成しました。（過去の結果ボタン追加済）`);