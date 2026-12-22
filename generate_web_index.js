// generate_web_index.js
const fs = require('fs');
const path = require('path');

// 今日の日付文字列を取得 (JST)。朝6時前は前の日（app.js の TODAY と同じ決まり。ずれると、開いた後に別の日の試合で描き直されて画面がずれる。2026-12-18）
const d = new Date(Date.now() + (9 - 6) * 3600 * 1000);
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
// 試合1件の形（app.js と同じ部品）
const { matchCardHtml, jpNamesHtml, tvHtml } = require('./public/match_card.js');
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
    return tvHtml(services);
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
const teamLinkHtml = name => JP_TEAM_PLAYERS[name] ? `<a href="team/${teamSlug(name)}/">${teamJP(name)}</a>` : teamJP(name);
const playerLinksOf = name => { const ps = Object.values(JP_TEAM_PLAYERS[name] || {}); return ps.length ? jpNamesHtml(ps.map(p => p.short), ps.map(p => `player/${encodeURIComponent(p.full)}/`), `team/${teamSlug(name)}/`) : ''; };

const nowTime = new Date().getTime();

const jpDate = ymd => {
    const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)));
    return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${'日月火水木金土'[d.getUTCDay()]}）`;
};
// data-match-date：app.js が「同じ日の中身がもう入っている」と見分けるための目印
let matchHtml = `\n <h2 data-match-date="${dateStr}" class="match-day">今日 ${jpDate(dateStr)}の日本人選手の試合<span class="tz">時刻は日本時間</span></h2>\n`;
if (filtered.length === 0) {
    matchHtml += '<p class="empty-note">今日は、日本人選手のいるチームの試合はありません。</p>\n';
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
        
        // 日本時間で次の日にまたぐ試合は「26:00」のように書く（app.js と同じ：試合の日がこのページの日より後なら +24）
        if (jstTime.toISOString().slice(0, 10).replace(/-/g, '') > dateStr) {
            displayHour += 24;
        }
        const timeStr = `${displayHour}:${displayMinute}`;

        const finishedCodes = ["FT", "AET", "PEN"];
        const inPlayCodes = ["1H", "2H", "HT", "ET", "BT", "P", "SUSP", "INT", "LIVE"];
        const postponedCodes = ["PST", "CANC", "ABD", "AWD", "WO"];

        // 試合の状態（app.js と同じ決まり）
        const status = match.status;
        const hScore = match.score?.fullTime?.home;
        const aScore = match.score?.fullTime?.away;
        let state = 'ns';
        if (postponedCodes.includes(status)) state = 'postponed';
        else if (finishedCodes.includes(status) || elapsedMinutes >= 120) state = 'finished';
        else if (inPlayCodes.includes(status) || (elapsedMinutes >= 0 && elapsedMinutes < 120)) state = 'live';
        // 始まる前の印のまま時間が過ぎた試合（スコアが無い＝結果がまだ届いていない）は「終了」とだけ出す（2026-12-20。前は「これから」のまま）
        if ((status === 'NS' || status === 'TBD') && hScore == null && state === 'finished') state = 'ended';

        return matchCardHtml({
            time: timeStr,
            comp: `${info.flag} ${info.jp}`,
            code: match.competition && match.competition.code,
            raw: { code: match.competition && match.competition.code, comp: match.competition && match.competition.name, home: match.homeTeam.name, away: match.awayTeam.name },
            home: teamLinkHtml(match.homeTeam.name),
            away: teamLinkHtml(match.awayTeam.name),
            homeJp: playerLinksOf(match.homeTeam.name),
            awayJp: playerLinksOf(match.awayTeam.name),
            state, hs: hScore, as: aScore,
            tv: broadcastLine(match)
        });
    }).join('\n');
}

// 元の index.html を読み込んで <main id="match-list"> の中身を書き換えて index_web.html として保存する
let indexHtml = fs.readFileSync(indexPath, 'utf8');
const regex = /(<main id="match-list">)[\s\S]*?(<\/main>)/i;
indexHtml = indexHtml.replace(regex, `$1${matchHtml}$2`);

// 改行タグ（<br>）と行高（line-height）を追加
indexHtml = indexHtml.replace(
    '<h1>予定確認</h1>',
    '<h1><span>海外サッカー</span> <span>日本人選手</span> <span>試合日程・結果</span></h1>'
);

// タブコンテナの左側に「過去の結果」ボタンをインジェクションする処理
const targetTabContainer = '<div class="tab-container">';
const injectedButtonHtml = `${targetTabContainer}\n            <a class="tab-btn" href="archive/index.html">過去</a>`;

indexHtml = indexHtml.replace(targetTabContainer, injectedButtonHtml);

// 選手別ページ（generate_player_pages.js が作る）への入口を </main> の直後に置く
// （main の中は app.js が描き直すので、外に置く。Web版だけ）
// リーグごとの見出しをつけた選手の一覧。所属リーグは generate_player_pages.js が決めて public/data/players_by_league.json に書く
// （local_update.sh では generate_player_pages.js を先に実行する）。無ければ辞書の順に並べる
let playerGroups;
try { playerGroups = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'players_by_league.json'), 'utf8')); }
catch (e) { playerGroups = [{ label: '海外日本人選手', slug: null, players: Object.values(JP_TEAM_PLAYERS).flatMap(ps => Object.values(ps)).map(p => ({ full: p.full })) }]; }
// 名前の途中で改行しないように、1人ずつ inline-block にする
const nameLink = p => `<a class="sl-name" href="player/${encodeURIComponent(p.full)}/">${p.full}</a>`;
const playerGroupsHtml = playerGroups.map(g => `
        <h3 class="sl-h3">${g.slug ? `<a href="league/${g.slug}/">${g.label}</a>` : g.label}</h3>
        <div class="sl-names">
            ${g.players.map(nameLink).join('\n            ')}
        </div>`).join('');
// 昨日・明日の試合（画面のタブは JavaScript で切り替わるので、Google にも伝わるように文字でも置く）
const addDays = (ymd, n) => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + n)).toISOString().slice(0, 10).replace(/-/g, '');
const readDay = ymd => {
    try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'matches', `matches_${ymd}.json`), 'utf8')).response.matches.filter(isJapaneseTeamMatch); } catch (e) { return []; }
};
const playerLink = p => `<a href="player/${encodeURIComponent(p.full)}/">${p.full}</a>`;
function dayListHtml(title, ymd, moreHtml, list) {
    const ms = (list || readDay(ymd)).sort((a, b) => a.utcDate.localeCompare(b.utcDate));
    if (!ms.length) return '';
    const rows = ms.map(m => {
        const t = new Date(new Date(m.utcDate).getTime() + 9 * 3600 * 1000);
        const hour = t.toISOString().slice(0, 10).replace(/-/g, '') > ymd ? t.getUTCHours() + 24 : t.getUTCHours();
        const ps = [m.homeTeam.name, m.awayTeam.name].flatMap(n => Object.values(JP_TEAM_PLAYERS[n] || {}));
        return `<li><span class="sl-sub">${hour}:${String(t.getUTCMinutes()).padStart(2, '0')} ${competitionInfo(m).jp}</span><br><b>${teamJP(m.homeTeam.name)} 対 ${teamJP(m.awayTeam.name)}</b><br>${ps.map(playerLink).join('、')}</li>`;
    }).join('\n            ');
    return `
        <h2 class="sl-h2">${title} ${jpDate(ymd)}の日本人選手の試合</h2>
        <ul class="sl-list">
            ${rows}
        </ul>
        ${moreHtml}`;
}
const yesterday = addDays(dateStr, -1), tomorrow = addDays(dateStr, 1);
const more = (href, text) => `<div class="sl-more"><a href="${href}">${text}</a></div>`;
// 次の試合日：明日に試合が無いとき、その先でいちばん近い試合日の全試合を出す（schedule/upcoming.json から。2026-12-23）
// 試合の無い日のトップに、これからの試合が1つも載っていなかった（「海外サッカー 日本人 日程」で探す人が見たいのは、これからの試合）
const eveningDay = utc => { const t = new Date(new Date(utc).getTime() + 9 * 3600 * 1000); if (t.getUTCHours() < 6) t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10).replace(/-/g, ''); };
const nextDay = (() => {
    if (readDay(tomorrow).length) return null;
    try {
        const ms = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'schedule', 'upcoming.json'), 'utf8')).matches.filter(m => eveningDay(m.utcDate) > dateStr); // 明日の一覧の取得に失敗した日も、明日の試合を飛ばさない
        if (!ms.length) return null;
        const day = ms.map(m => eveningDay(m.utcDate)).sort()[0];
        return { day, list: ms.filter(m => eveningDay(m.utcDate) === day) };
    } catch (e) { return null; }
})();
const daysHtml = dayListHtml('明日', tomorrow, '')
    + (nextDay ? dayListHtml('次は', nextDay.day, more('schedule/', 'その先の試合日程を見る'), nextDay.list) : '')
    + dayListHtml('昨日', yesterday, more('performance.html', '昨日の日本人選手の成績を見る')
    + more('results/', '直近1週間の試合結果をまとめて見る'));

// サイトの説明と運営者の情報（検索エンジンと、初めて来た人のため。2026-12-17〜）
const playerCount = Object.values(JP_TEAM_PLAYERS).reduce((n, ps) => n + Object.keys(ps).length, 0);
const aboutHtml = `
        <h2 class="sl-h2 sl-about">しおやフットボールについて</h2>
        <p class="sl-p">しおやフットボールは、海外のクラブでプレーする日本人サッカー選手（${playerCount}人）の試合日程・結果・成績をまとめたサイトです。プレミアリーグ・ラ・リーガ・ブンデスリーガなどの欧州5大リーグに加え、ベルギー・オランダ・ポルトガルや2部リーグ、国内カップ戦・欧州カップ戦の試合も日本時間で掲載し、毎朝9時ごろに更新しています。選手ごとの次の試合・今季の成績・経歴、日本での視聴方法、移籍情報も確認できます。</p>
        <p class="sl-note">試合・成績のデータ：API-Football（API-Sports）。配信情報は各サービスの公表内容をもとに掲載しています。</p>
        <div class="sl-foot">
            <a href="about/">このサイトについて</a>
            ／ 運営：<a href="https://shioya-soft.com/">しおやソフト</a>
            ／ <a href="watch/">日本で観る方法</a>
            ／ <a href="https://shioya-soft.com/football/">アプリの紹介</a>
            ／ <a href="https://shioya-soft.com/terms/">利用規約</a>
            ／ <a href="https://shioya-soft.com/privacy/">プライバシーポリシー</a>
            ／ <a href="https://shioya-soft.com/support/">お問い合わせ</a>
        </div>`;

const playerLinksHtml = `
    <section class="site-links">
        <div class="sl-top"><a class="btn-main" href="schedule/">今週・来週の試合日程（全選手）</a>
            <div class="sl-more"><a href="watch/">海外サッカーを日本で観る方法（配信サービスまとめ）</a></div></div>${daysHtml}
        <h2 class="sl-h2">リーグ別・選手別の試合日程・成績</h2>${playerGroupsHtml}
        <div class="sl-more"><a href="standings/">順位表（日本人選手の所属クラブは何位？）</a></div>
        <div class="sl-more"><a href="europe/">CL・EL・ECLの日本人選手（日程・成績）</a></div>
        <div class="sl-more"><a href="ranking/">日本人選手の得点・アシストランキング</a></div>
        <div class="sl-more"><a href="player/">海外日本人選手の一覧へ</a></div>
        ${aboutHtml}
    </section>
    <div style="height: 160px;"></div>`;
// 「フォロー中の選手」の欄（index.html の </main> のすぐ後ろの #follow-box。engage.js が描く）があれば、その後ろに置く
// （並びは：今日の試合 → フォロー中の選手 → リンクの一覧。2026-12-23）
const FOLLOW_BOX_RE = /(<\/main>[\s\S]{0,600}?<div id="follow-box"[^>]*><\/div>)/;
if (FOLLOW_BOX_RE.test(indexHtml)) indexHtml = indexHtml.replace(FOLLOW_BOX_RE, `$1${playerLinksHtml}`);
else indexHtml = indexHtml.replace('</main>', `</main>${playerLinksHtml}`);

// 検索結果に出る説明文を、その日の試合が分かる形にする（毎朝変わる。2026-12-17〜）
{
    const names = [];
    for (const m of [...filtered].sort((a, b) => a.utcDate.localeCompare(b.utcDate)))
        for (const t of [m.homeTeam.name, m.awayTeam.name]) for (const p of Object.values(JP_TEAM_PLAYERS[t] || {})) if (!names.includes(p.full)) names.push(p.full);
    const todayText = filtered.length
        ? `今日${jpDate(dateStr).replace(/（.）$/, '')}は日本人選手のいるチームの試合が${filtered.length}試合（${names.slice(0, 4).join('・')}${names.length > 4 ? 'ほか' : ''}）。`
        : `今日${jpDate(dateStr).replace(/（.）$/, '')}は日本人選手のいるチームの試合はありません。${nextDay ? `次は${jpDate(nextDay.day)}に${nextDay.list.length}試合。` : ''}`;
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