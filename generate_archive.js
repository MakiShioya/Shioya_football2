// generate_archive.js
// 日別の「過去の試合結果」ページ（public/archive/YYYYMMDD/）、カレンダー（archive/index.html）、sitemap.xml を作る。
// 2026-12-17〜 毎朝 local_update.sh から実行。全日付を作り直すが、中身が変わったファイルだけ書く。
// sitemap.xml の lastmod は「中身が本当に変わった日」（前回の値を引き継ぐ）。
const fs = require('fs');
const path = require('path');

// --- 1. 基本設定 ---
const BASE_DIR = path.join(__dirname, 'public'); 
const { isThinDate, applyArchiveRobots } = require('./archive_quality');

// --- 2. 辞書データ（生成スクリプト共通。site_dicts.js） ---
const { LEAGUE_INFO, COMPETITION_LABELS, TEAM_DISPLAYS } = require('./site_dicts');
// 試合の並びはトップ画面と同じ形（public/match_card.js。2026-12-17〜）
const { matchCardHtml } = require('./public/match_card');

// --- 3. ヘルパー関数 ---
function formatJST(utcDateString) {
    // 9時間足した時刻を UTC の読み方で読む（実行する端末のタイムゾーンに左右されない）
    // 日本時間の朝6時までの試合は、前の日の夜の試合として「29:00」のように書く（2026-12-17〜。サイト全体で同じ考え方）
    const real = new Date(new Date(utcDateString).getTime() + 9 * 3600 * 1000);
    const early = real.getUTCHours() < 6;
    const date = early ? new Date(real.getTime() - 24 * 3600 * 1000) : real;
    const yyyy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(date.getUTCDate()).padStart(2, '0');
    const hh = String(real.getUTCHours() + (early ? 24 : 0)).padStart(2, '0');
    const min = String(date.getUTCMinutes()).padStart(2, '0');
    return `${yyyy}/${mm}/${dd} ${hh}:${min}`;
}

const { addFlags } = require('./player_flags.js'); // 今は別の国の代表に入っている選手の国旗
function writeIfChanged(file, content) {
    if (file.endsWith('.html')) content = addFlags(content);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
    return true;
}

// 選手ページ（generate_player_pages.js が作る）がある選手は名前をリンクにする
function playerNameHtml(name) {
    return fs.existsSync(path.join(BASE_DIR, 'player', name, 'index.html'))
        ? `<a class="jp-name" href="../../player/${encodeURIComponent(name)}/">${name}</a>` : `<span class="jp-name">${name}</span>`;
}

function getTeamName(englishName) {
    return TEAM_DISPLAYS[englishName] || englishName;
}

function displayDate(dateStr) {
    if (!dateStr) return "";
    return `${dateStr.substring(0,4)}年${dateStr.substring(4,6)}月${dateStr.substring(6,8)}日`;
}

// --- 4. 全日付のパースと「有効な日付」リストの作成 ---
const MATCHES_DIR = path.join(BASE_DIR, 'data', 'matches');
const files = fs.readdirSync(MATCHES_DIR);

let validDates = [];

files.forEach(file => {
    if (file.startsWith('stats_') && file.endsWith('.json')) {
        const dateStr = file.replace('stats_', '').replace('.json', '');
        // 取得済みだが日本人の出場が0人の日は、空の stats ファイルがある。ページは作らない
        const stats = JSON.parse(fs.readFileSync(path.join(MATCHES_DIR, file), 'utf8')).stats || [];
        if (stats.length > 0) validDates.push(dateStr);
    }
});

validDates.sort();

if (validDates.length === 0) {
    console.log("対象となるデータが存在しません。処理を終了します。");
    process.exit(0);
}

// --- 5. 全日付のループ処理とHTML生成 ---
let generatedCount = 0;
let skippedCount = 0;
const changedDates = new Set();

validDates.forEach((targetDate, index) => {
    const ARCHIVE_DIR = path.join(BASE_DIR, 'archive', targetDate);
    const OUT_FILE = path.join(ARCHIVE_DIR, 'index.html');
    
    const statsPath = path.join(MATCHES_DIR, `stats_${targetDate}.json`);
    const matchesPath = path.join(MATCHES_DIR, `matches_${targetDate}.json`);

    if (!fs.existsSync(matchesPath)) return; 

    const statsData = JSON.parse(fs.readFileSync(statsPath, 'utf8')).stats;
    const matchesRaw = JSON.parse(fs.readFileSync(matchesPath, 'utf8'));
    const matchesData = matchesRaw.matches || matchesRaw.response.matches;

    const prevDate = index > 0 ? validDates[index - 1] : null;
    const nextDate = index < validDates.length - 1 ? validDates[index + 1] : null;

    const currentDisplayDate = displayDate(targetDate);

    const breadcrumbJsonLD = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "しおやフットボール TOP",
          "item": "https://football.shioya-soft.com/"
        },
        {
          "@type": "ListItem",
          "position": 2,
          "name": "試合結果アーカイブ",
          "item": "https://football.shioya-soft.com/archive/index.html"
        },
        {
          "@type": "ListItem",
          "position": 3,
          "name": `${currentDisplayDate}の試合結果`,
          "item": `https://football.shioya-soft.com/archive/${targetDate}/index.html`
        }
      ]
    };

    let htmlContent = `<!DOCTYPE html>
<html lang="ja">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, interactive-widget=resizes-content, viewport-fit=cover">
    <meta name="description" content="${currentDisplayDate}に行われた海外日本人サッカー選手の試合結果と個人成績（出場時間・評価点・得点・アシスト）の一覧です。">
    
    <meta property="og:title" content="${currentDisplayDate} 海外日本人選手 試合結果・成績 | しおやフットボール">
    <meta property="og:description" content="${currentDisplayDate}に行われた海外日本人サッカー選手の試合結果と個人成績一覧です。">
    <meta property="og:type" content="article">
    <meta property="og:url" content="https://football.shioya-soft.com/archive/${targetDate}/index.html">
    <meta name="robots" content="${isThinDate(targetDate) ? 'noindex, follow' : 'index, follow'}">
    
    <link rel="canonical" href="https://football.shioya-soft.com/archive/${targetDate}/index.html">
    
    <title>${currentDisplayDate} 海外日本人選手 試合結果・成績 | しおやフットボール</title>
    
    
    <script type="application/ld+json">
    ${JSON.stringify(breadcrumbJsonLD)}
    </script>
    
    <link rel="preload" href="../../font/split/shioya-hand.0.woff2" as="font" type="font/woff2" crossorigin>
    <script src="../../theme.js?v=2026122003"></script>
    <link rel="stylesheet" href="../../common.css?v=2026122003">

    <style>
        /* 日別ページだけのスタイル（2026-12-17 作り直し：箱をやめ、線で区切る。試合は common.css の .match-card） */
        .breadcrumb-nav { max-width: 560px; margin: 0 auto; padding: 8px 18px; font-size: 0.8rem; color: var(--sub); }
        .breadcrumb-nav a { color: var(--link); }
        .archive-header-nav { max-width: 560px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 18px 10px; border-bottom: 1px solid var(--line); }
        .nav-btn.btn-sub { width: auto; display: inline-flex; min-height: 34px; padding: 0 10px; font-size: 0.8rem; text-decoration: none; white-space: nowrap; }
        .nav-btn.disabled { color: var(--sub); pointer-events: none; }
        .date-title { margin: 0; font-size: 1.1rem; font-weight: normal; text-align: center; }
        .date-title .tz { display: block; font-size: 0.75rem; color: var(--sub); }
        /* 日本人選手の成績（試合の下に1人1行） */
        .a-players { margin-top: 3px; border-top: 1px solid var(--line); padding-top: 2px; }
        .a-player { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 1px 0; font-size: 0.8rem; }
        .a-player .jp-name { color: var(--accent); text-decoration: none; }
        .a-state { margin-left: 6px; font-size: 0.75rem; color: var(--sub); }
        .a-stats { white-space: nowrap; color: var(--sub); font-size: 0.85rem; }
        .a-ga { color: var(--good); font-weight: bold; margin-left: 4px; }
        .static-back-link { max-width: 560px; margin: 0 auto; padding: 20px 18px 40px; text-align: center; font-size: 0.95rem; }
    </style>
    <script src="/ga.js" defer></script>
</head>
<body>

    <header class="top-bar">
        <h1>過去の試合結果</h1>
    </header>

    <nav class="breadcrumb-nav" aria-label="パンくずリスト">
        <a href="../../index.html">TOP</a> ＞ <a href="../index.html">試合結果アーカイブ</a> ＞ <span>${targetDate}</span>
    </nav>

    <main id="match-list">
        <div class="archive-header-nav">
            ${prevDate ? `<a href="../${prevDate}/index.html" class="nav-btn btn-sub">前の試合日</a>` : `<span class="nav-btn btn-sub disabled">前の試合日</span>`}
            <h2 class="date-title">${currentDisplayDate}<span class="tz">時刻は日本時間</span></h2>
            ${nextDate ? `<a href="../${nextDate}/index.html" class="nav-btn btn-sub">次の試合日</a>` : `<span class="nav-btn btn-sub disabled">次の試合日</span>`}
        </div>
`;

    matchesData.forEach(match => {
        const japanesePlayersInThisMatch = statsData.filter(stat => stat.fixtureId === match.fixtureId);
        if (japanesePlayersInThisMatch.length === 0) return;

        const compCode = match.competition.code || "OTHER";
        const info = LEAGUE_INFO[compCode];
        const leagueName = info ? info.jp : ((COMPETITION_LABELS[match.competition.name] || {}).jp || match.competition.name);
        const jstTime = formatJST(match.utcDate); // 2026/12/16 29:00
        const homeName = getTeamName(match.homeTeam.name);
        const awayName = getTeamName(match.awayTeam.name);

        let state = "ns";
        if (match.status === "FT" || match.status === "AET" || match.status === "PEN") state = "finished";
        else if (match.status === "CANC" || match.status === "PST") state = "postponed";

        let playersHtml = "";
        let matchPlayerIdsStr = "";

        japanesePlayersInThisMatch.forEach(player => {
            const pName = player.name;
            matchPlayerIdsStr += pName + ",";

            // API の先発フラグ（starter）は当てにならないので、出場したかどうかだけを出す
            const statusText = player.minutes === 0 ? "出場なし" : "出場";

            let events = [];
            if (player.goals > 0) events.push(`${player.goals}G`);
            if (player.assists > 0) events.push(`${player.assists}A`);
            const eventsHtml = events.length > 0 ? `<span class="a-ga">${events.join(' ')}</span>` : '';

            playersHtml += `
                <div class="a-player" data-player-name="${pName}">
                    <div class="player-name-text">${playerNameHtml(pName)}<span class="a-state">${statusText}</span></div>
                    <div class="a-stats">${player.minutes}分 評価:${player.rating == null ? '-' : player.rating}${eventsHtml}</div>
                </div>`;
        });

        // トップと同じ対戦カード（match_card.js）。過去の結果なのでスコアは初めから見せる。
        // 最推しの判定用の data-match-players と、試合の下の日本人選手の成績を足す
        const card = matchCardHtml({
            time: jstTime.slice(5), // 12/16 29:00（ページの日付と日がずれる試合もあるので日付も書く）
            comp: (info && info.flag ? info.flag + ' ' : '') + leagueName,
            code: compCode,
            raw: { code: compCode, comp: match.competition.name, home: match.homeTeam.name, away: match.awayTeam.name },
            home: homeName, away: awayName,
            state, hs: match.score.fullTime.home, as: match.score.fullTime.away,
            revealed: true,
            cls: 'archive-match-card',
            attrs: `data-match-players="${matchPlayerIdsStr}"`,
            extra: `<div class="a-players">${playersHtml}
                </div>`
        });
        htmlContent += `
        ${card}
`;
    });

    htmlContent += `
        <div class="static-back-link">
            <a href="../../index.html">海外日本人サッカー選手 試合日程予定表トップへ戻る</a>
        </div>
    </main>

    <div class="bottom-menu">
        <a class="menu-btn btn-schedule" href="../../index.html">試合日程</a>
        <a class="menu-btn btn-results" href="../../performance.html">昨日の<br>日本人</a>
        <a class="menu-btn btn-calendar" href="../../best11.html">今週の<br>日本代表</a>
        <a class="menu-btn btn-players" href="../../player/">選手<br>一覧</a>
        <a class="menu-btn btn-transfer" href="../../transfer.html">移籍情報</a>
    </div>

    <!-- Firebase（ログインなど）：表示を先にするため、ページの最後で読み込む（2026-12-17） -->
    <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js"></script>
    <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>
    <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js"></script>
    <script src="../../auth.js?v=2026122003"></script> <!-- Firebase の初期化と、ログイン中の最推しの判定（isFavoritePlayer） -->
    <script>
        document.addEventListener("DOMContentLoaded", () => {
            fetch('../../japanese_players.json').then(res => res.json()).then(playerDict => {
                firebase.auth().onAuthStateChanged(async (user) => {
                    if (user) {
                        try {
                            const userDoc = await firebase.firestore().collection("users").doc(user.uid).get();
                            if (userDoc.exists) {
                                const favId = userDoc.data().mostFavoriteId;
                                if (!favId) return;

                                // 保存してあるフルネームを優先（キーが重なる選手がいたため。2026-12-16）
                                let favFullName = userDoc.data().mostFavoriteName || "";
                                if (favFullName === '橋岡太樹') favFullName = '橋岡大樹'; // 辞書の名前を直した分の読み替え
                                if (!favFullName) for (const team in playerDict) {
                                    if (playerDict[team][favId]) {
                                        favFullName = playerDict[team][favId].full;
                                        break;
                                    }
                                }

                                if (favFullName) {
                                    document.querySelectorAll('.archive-match-card').forEach(card => {
                                        if (card.getAttribute('data-match-players').includes(favFullName)) {
                                            card.classList.add('favorite-shine');
                                            // 最推しの選手の名前だけ色を変える（common.css の .jp-name.is-fav）
                                            card.querySelectorAll('.a-player').forEach(row => {
                                                if (row.getAttribute('data-player-name') === favFullName) row.querySelector('.jp-name').classList.add('is-fav');
                                            });
                                        }
                                    });
                                }
                            }
                        } catch(e) { console.error(e); }
                    }
                });
            });
        });
    </script>
</body>
</html>
`;

    if (writeIfChanged(OUT_FILE, htmlContent)) { generatedCount++; changedDates.add(targetDate); }
    else skippedCount++;
}); 

console.log(`[Archive] 日別ページ：書き換え ${generatedCount} 件 / 変更なし ${skippedCount} 件`);

// --- 6. カレンダーページ（archive/index.html）の自動生成 ---
console.log("カレンダー用一覧ページ (archive/index.html) を生成中...");
const playerAppearanceMap = {};

validDates.forEach(dateStr => {
    const statsPath = path.join(MATCHES_DIR, `stats_${dateStr}.json`);
    if (fs.existsSync(statsPath)) {
        try {
            const statsData = JSON.parse(fs.readFileSync(statsPath, 'utf8')).stats;
            playerAppearanceMap[dateStr] = statsData.map(p => p.name);
        } catch (e) {
            playerAppearanceMap[dateStr] = [];
        }
    }
});

const calendarHtmlPath = path.join(BASE_DIR, 'archive', 'index.html');
// 月ごとの日付リンク（カレンダーは JavaScript で描くので、Google が各日のページへたどれるように文字でも置く）
const datesByMonth = {};
[...validDates].reverse().forEach(d => (datesByMonth[d.slice(0, 6)] = datesByMonth[d.slice(0, 6)] || []).push(d));
const monthLinksHtml = Object.entries(datesByMonth).sort((a, b) => b[0].localeCompare(a[0])).map(([ym, ds]) => `
            <h3 class="month-links-h">${ym.slice(0, 4)}年${+ym.slice(4)}月</h3>
            <div class="month-links">${ds.reverse().map(d => `<a href="${d}/index.html">${+d.slice(4, 6)}/${+d.slice(6)}</a>`).join(' ')}</div>`).join('');
let calendarHtmlContent = `<!DOCTYPE html>
<html lang="ja">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, interactive-widget=resizes-content, viewport-fit=cover">
    <meta name="description" content="海外で活躍する日本人サッカー選手の過去の試合結果・成績をカレンダーから確認できます。">
    <title>海外サッカー日本人選手の過去の試合結果（日付別） | しおやフットボール</title>
    <link rel="canonical" href="https://football.shioya-soft.com/archive/">
    <script src="../theme.js?v=2026122003"></script>
    <link rel="stylesheet" href="../common.css?v=2026122003">
    <style>
        /* カレンダーだけのスタイル（2026-12-17 作り直し：箱をやめ、線で区切る） */
        .calendar-container { max-width: 560px; margin: 0 auto; padding: 14px 18px 18px; border-bottom: 1px solid var(--line); }
        .month-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 1.15rem; }
        .month-btn.btn-sub { width: auto; display: inline-flex; min-height: 34px; padding: 0 12px; font-size: 0.8rem; }
        .calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; text-align: center; }
        .day-header { color: var(--sub); font-size: 0.8rem; padding: 4px 0 6px; border-bottom: 1px solid var(--line); margin-bottom: 4px; }
        .day-cell { aspect-ratio: 1; display: flex; align-items: center; justify-content: center; position: relative; }
        .day-empty { background: none; }
        /* 日本人選手の出場があった日：数字を太く、下に印の点（押すとその日のページへ） */
        .day-active { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; position: relative; border-radius: 50%; color: var(--text); font-weight: bold; text-decoration: none; cursor: pointer; }
        .day-active::after { content: ''; position: absolute; bottom: 12%; left: 50%; width: 5px; height: 5px; margin-left: -2.5px; border-radius: 50%; background: var(--mark); }
        .day-inactive { color: var(--sub); }
        /* 最推しの選手が出場した日：印の線の丸と、最推しの色 */
        .favorite-shine-day { color: var(--fav); border: 2px solid var(--fav-line); }
        .favorite-shine-day::after { background: var(--fav-line); }
        .month-links-box h2 { font-size: 1rem; font-weight: normal; margin: 0; }
        .month-links-h { font-size: 0.9rem; font-weight: normal; color: var(--sub); margin: 12px 0 2px; }
        .month-links { font-size: 0.85rem; line-height: 2; }
        .month-links a { margin-right: 10px; white-space: nowrap; }
    </style>
    <script src="/ga.js" defer></script>
</head>
<body>
    <header class="top-bar">
        <h1>試合結果アーカイブ</h1>
    </header>
    <main>
        <div class="calendar-container">
            <div class="month-header">
                <button id="prevMonthBtn" class="month-btn btn-sub">前の月</button>
                <div id="currentMonthLabel"></div>
                <button id="nextMonthBtn" class="month-btn btn-sub">次の月</button>
            </div>
            <div class="calendar-grid" id="calendarGrid"></div>
        </div>
        <div class="calendar-container month-links-box">
            <h2>日付から探す</h2>${monthLinksHtml}
        </div>
    </main>
    <div class="bottom-menu">
        <a class="menu-btn btn-schedule" href="../index.html">試合日程</a>
        <a class="menu-btn btn-results" href="../performance.html">昨日の<br>日本人</a>
        <a class="menu-btn btn-calendar" href="../best11.html">今週の<br>日本代表</a>
        <a class="menu-btn btn-players" href="../player/">選手<br>一覧</a>
        <a class="menu-btn btn-transfer" href="../transfer.html">移籍情報</a>
    </div>
    <!-- Firebase（ログインなど）：表示を先にするため、ページの最後で読み込む（2026-12-17） -->
    <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js"></script>
    <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>
    <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js"></script>
    <script src="../auth.js?v=2026122003"></script>
    <script>
        const validDates = ${JSON.stringify(validDates)};
        const playerAppearanceMap = ${JSON.stringify(playerAppearanceMap)};
        let currentYear = 0, currentMonth = 0, favoritePlayerName = "";
        document.addEventListener("DOMContentLoaded", () => {
            if (validDates.length > 0) {
                const latestDateStr = validDates[validDates.length - 1];
                currentYear = parseInt(latestDateStr.substring(0, 4), 10);
                currentMonth = parseInt(latestDateStr.substring(4, 6), 10) - 1;
            } else {
                const today = new Date();
                currentYear = today.getFullYear(); currentMonth = today.getMonth();
            }
            document.getElementById('prevMonthBtn').addEventListener('click', () => changeMonth(-1));
            document.getElementById('nextMonthBtn').addEventListener('click', () => changeMonth(1));
            fetch('../japanese_players.json').then(res => res.json()).then(playerDict => {
                firebase.auth().onAuthStateChanged(async (user) => {
                    if (user) {
                        try {
                            const userDoc = await firebase.firestore().collection("users").doc(user.uid).get();
                            if (userDoc.exists) {
                                const favId = userDoc.data().mostFavoriteId;
                                favoritePlayerName = userDoc.data().mostFavoriteName || "";
                                if (favoritePlayerName === '橋岡太樹') favoritePlayerName = '橋岡大樹';
                                if (favId && !favoritePlayerName) {
                                    for (const team in playerDict) {
                                        if (playerDict[team][favId]) {
                                            favoritePlayerName = playerDict[team][favId].full; break;
                                        }
                                    }
                                }
                            }
                        } catch(e) { console.error(e); }
                    }
                    renderCalendar();
                });
            }).catch(() => { renderCalendar(); });
        });
        function changeMonth(offset) {
            currentMonth += offset;
            if (currentMonth < 0) { currentMonth = 11; currentYear--; }
            else if (currentMonth > 11) { currentMonth = 0; currentYear++; }
            renderCalendar();
        }
        function renderCalendar() {
            document.getElementById('currentMonthLabel').textContent = \`\${currentYear}年\${currentMonth + 1}月\`;
            const grid = document.getElementById('calendarGrid'); grid.innerHTML = '';
            const dayNames = ['日', '月', '火', '水', '木', '金', '土'];
            dayNames.forEach(day => {
                const el = document.createElement('div'); el.className = 'day-header'; el.textContent = day; grid.appendChild(el);
            });
            const firstDay = new Date(currentYear, currentMonth, 1).getDay();
            const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
            for (let i = 0; i < firstDay; i++) {
                const el = document.createElement('div'); el.className = 'day-cell day-empty'; grid.appendChild(el);
            }
            for (let day = 1; day <= daysInMonth; day++) {
                const dateStr = \`\${currentYear}\${String(currentMonth + 1).padStart(2, '0')}\${String(day).padStart(2, '0')}\`;
                const cell = document.createElement('div'); cell.className = 'day-cell';
                if (validDates.includes(dateStr)) {
                    const link = document.createElement('a'); link.href = \`\${dateStr}/index.html\`; link.className = 'day-active'; link.textContent = day;
                    if (favoritePlayerName && playerAppearanceMap[dateStr] && playerAppearanceMap[dateStr].includes(favoritePlayerName)) {
                        link.classList.add('favorite-shine-day');
                    }
                    cell.appendChild(link);
                } else {
                    const div = document.createElement('div'); div.className = 'day-inactive'; div.textContent = day; cell.appendChild(div);
                }
                grid.appendChild(cell);
            }
        }
    </script>
</body>
</html>`;
const calendarChanged = writeIfChanged(calendarHtmlPath, calendarHtmlContent);
console.log(`[Archive] カレンダー（archive/index.html）：${calendarChanged ? '書き換え' : '変更なし'}`);

// --- 7. sitemap.xml の自動同期更新 ---
// lastmod は「中身が本当に変わった日」にする（毎日すべてを今日にすると Google が日付を信用しなくなる）。
//   トップ：毎朝の試合で中身が変わるので今日
//   昨日の日本人：いちばん新しい stats ファイルの日付 ／ 今週の日本代表：いちばん新しい best11 ファイルの日付
//   移籍情報：transfers.json の最新の lastUpdated ／ アーカイブ：書き換えた日（前回の値を引き継ぐ）
const SITE = 'https://football.shioya-soft.com';
const sitemapPath = path.join(BASE_DIR, 'sitemap.xml');
const jstNow = new Date(Date.now() + 9 * 3600 * 1000);
const todayFormatted = jstNow.toISOString().split('T')[0];
const toIso = ymd => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;

const prevLastmod = {};
if (fs.existsSync(sitemapPath)) {
    const re = /<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g;
    let mm; const xml = fs.readFileSync(sitemapPath, 'utf8');
    while ((mm = re.exec(xml))) prevLastmod[mm[1]] = mm[2];
}
const keepOrToday = (loc, changed) => (changed || !prevLastmod[loc]) ? todayFormatted : prevLastmod[loc];

const latestFileDate = (dir, re) => {
    if (!fs.existsSync(dir)) return null;
    const ds = fs.readdirSync(dir).map(f => (f.match(re) || [])[1]).filter(Boolean).sort();
    return ds.length ? toIso(ds[ds.length - 1]) : null;
};
const statsLatest = latestFileDate(MATCHES_DIR, /^stats_(\d{8})\.json$/);
const best11Latest = latestFileDate(path.join(BASE_DIR, 'data', 'best11'), /^best11_(\d{8})\.json$/);
let transferLatest = null;
try {
    const ts = JSON.parse(fs.readFileSync(path.join(BASE_DIR, 'data', 'transfers.json'), 'utf8')).transfers || [];
    const ds = ts.map(t => (t.lastUpdated || '').slice(0, 10).replace(/\//g, '-')).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
    transferLatest = ds.length ? ds[ds.length - 1] : null;
} catch (e) { /* 読めなければ lastmod なし */ }

const entries = [
    { loc: `${SITE}/`, lastmod: todayFormatted, changefreq: 'daily', priority: '1.0' },
    { loc: `${SITE}/performance.html`, lastmod: statsLatest, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/best11.html`, lastmod: best11Latest, changefreq: 'weekly', priority: '0.8' },
    { loc: `${SITE}/transfer.html`, lastmod: transferLatest, changefreq: 'weekly', priority: '0.8' },
    { loc: `${SITE}/archive/`, lastmod: keepOrToday(`${SITE}/archive/`, calendarChanged), changefreq: 'daily', priority: '0.8' }
];
// 出場者のいない日（archive_quality.js）は検索に出さないので載せない
for (const date of validDates.filter(dt => !isThinDate(dt))) {
    const loc = `${SITE}/archive/${date}/index.html`;
    entries.push({ loc, lastmod: keepOrToday(loc, changedDates.has(date)), changefreq: 'monthly', priority: '0.5' });
}

const sitemapContent = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(e => `  <url>
    <loc>${e.loc}</loc>${e.lastmod ? `
    <lastmod>${e.lastmod}</lastmod>` : ''}
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;
writeIfChanged(sitemapPath, sitemapContent);
console.log(`[Archive] sitemap.xml：${entries.length} 件（日別 ${entries.length - 5} 件）`);

// 既存の日別ページの robots を付け直す（薄い日は noindex）
applyArchiveRobots();
