let NAME_TO_ID_MAP = {}; // 名前からIDを引くための辞書
const FLAG_OF = {}; // 国旗を付ける選手（今は別の国の代表に入っている選手だけ。選手辞書の flag）
// 最推しかどうか（auth.js の共通の判定。フルネームで比べる）
var isFav = (key, full) => (window.isFavoritePlayer ? window.isFavoritePlayer(key, full) : (!!key && key === window.currentFavoriteId));

// チーム名の日本語表記（team_names.js）。載っていない名前は API の表記のまま
const teamJP = name => (window.TEAM_NAMES_JA || {})[name] || name;
// 選手ページへのリンク（Web版だけ。アプリの中では名前だけ）
const IS_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const flagName = name => (FLAG_OF[name] ? FLAG_OF[name] + ' ' : '') + name;
const playerNameHtml = name => (!IS_APP && NAME_TO_ID_MAP[name]) ? `<a href="player/${encodeURIComponent(name)}/" style="color: inherit;">${flagName(name)}</a>` : flagName(name);

// 評点の段階（best11.js の getRankClass と同じ段階。色は performance.html の rank-*。2026-12-17 作り直し）
function rankClass(score) {
    if (score >= 10) return 'rank-10';
    if (score >= 9)  return 'rank-9';
    if (score >= 8)  return 'rank-8';
    if (score >= 7)  return 'rank-7';
    if (score >= 6)  return 'rank-6';
    return 'rank-low';
}
const ratingHtml = r => Number(r) > 0
    ? `<span class="rating-badge ${rankClass(Number(r))}">評点 ${r}</span>`
    : '<span class="rating-badge rating-none">評点 -</span>';

// Web版に最初から入っている「直近の成績」（generate_web_pages.js）。昨日の分が無い日は、案内の下に残しておく
let EMBEDDED_RECENT = '';
window.addEventListener('DOMContentLoaded', () => {
    const el = document.querySelector('#performance-list [data-stats-date]');
    if (el) EMBEDDED_RECENT = el.outerHTML;
});

// データが無いときに、理由が分かる文を返す
async function emptyMessage(matchesRes, rawDict, statsExists) {
    const p = text => `<p style="text-align:center; padding: ${EMBEDDED_RECENT ? '15px 20px' : '40px 20px'}; line-height: 1.7;">${text}</p>${EMBEDDED_RECENT}`;
    const jstHour = (new Date().getUTCHours() + 9) % 24;
    if (!statsExists && jstHour >= 6 && jstHour < 9) {
        return p('昨日の試合のデータは、毎朝9時ごろに更新します。<br>しばらくしてからもう一度ご覧ください。');
    }
    let jpMatches = null;
    if (matchesRes.ok) {
        try {
            const data = await matchesRes.json();
            const list = data.response?.matches || [];
            jpMatches = list.filter(m => !(window.hasNamesakeTeam && window.hasNamesakeTeam(m))).filter(m => rawDict[m.homeTeam?.name] || rawDict[m.awayTeam?.name]).length;
        } catch (e) { jpMatches = null; }
    }
    if (jpMatches === 0) return p('昨日は、日本人選手が所属するチームの試合はありませんでした。');
    if (statsExists) return p('昨日の試合に出場した日本人選手はいませんでした。');
    return p('昨日の試合のデータを準備中です。<br>取得できなかった場合は、翌朝の更新で取り直します。');
}

async function loadPerformance() {
    const container = document.getElementById('performance-list');
    
    // 日本時間で計算する（端末の時間帯に左右されないように）。朝6時に切り替わる「今日」の前日
    const targetDate = new Date(Date.now() + 9 * 3600 * 1000 - 6 * 3600 * 1000);
    targetDate.setUTCDate(targetDate.getUTCDate() - 1);

    const y = targetDate.getUTCFullYear();
    const m = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(targetDate.getUTCDate()).padStart(2, '0');
    const dateStr = `${y}${m}${d}`;

    try {
        const cacheBuster = new Date().getTime();
        
        // 1. 選手名簿とデータを並列で取得
        const [dictRes, matchesRes, statsRes] = await Promise.all([
            fetch(`https://football.shioya-soft.com/japanese_players.json?t=${cacheBuster}`),
            fetch(`https://football.shioya-soft.com/data/matches/matches_${dateStr}.json?t=${cacheBuster}`),
            fetch(`https://football.shioya-soft.com/data/matches/stats_${dateStr}.json?t=${cacheBuster}`)
        ]);

        // 【修正ポイント】辞書の作成（変数のタイポを修正しました）
        let rawDict = {};
        if (dictRes.ok) {
            rawDict = await dictRes.json();
            for (const team in rawDict) {
                // ここが rawDict になっている必要があります
                for (const [id, pInfo] of Object.entries(rawDict[team])) {
                    if (pInfo.flag) FLAG_OF[pInfo.full] = pInfo.flag;
                    NAME_TO_ID_MAP[pInfo.full] = id;
                    NAME_TO_ID_MAP[pInfo.short] = id;
                }
            }
        }
        
        if (!statsRes.ok) {
            container.innerHTML = await emptyMessage(matchesRes, rawDict, false);
            return;
        }

        const statsData = await statsRes.json();
        const statsList = statsData.stats || [];

        if (statsList.length === 0) {
            container.innerHTML = await emptyMessage(matchesRes, rawDict, true);
            return;
        }

        let matchesMap = {};
        if (matchesRes.ok) {
            const matchesData = await matchesRes.json();
            const rawMatches = matchesData.response.matches || matchesData.response || [];
            rawMatches.forEach(m => {
                matchesMap[m.fixtureId || m.fixture?.id] = m;
            });
        }

        const reportByMatch = {};
        statsList.forEach(s => {
            if (!reportByMatch[s.fixtureId]) {
                reportByMatch[s.fixtureId] = {
                    info: matchesMap[s.fixtureId] || null,
                    players: []
                };
            }
            reportByMatch[s.fixtureId].players.push(s);
        });

        // 試合の行の頭に大会の国旗（欧州カップは EU の旗）と大会名（2026-12-18 塩谷さん：選手名の前の日本の国旗は自明なのでやめ、使うなら大会の旗）
        const compLabel = m => {
            if (!m || !m.competition || typeof competitionInfo !== 'function') return '';
            const ci = competitionInfo(m);
            return ci && ci.jp ? `<div class="match-comp">${ci.flag ? ci.flag + ' ' : ''}${ci.jp}</div>` : '';
        };
        const heading = `<h2 class="perf-day">${targetDate.getUTCMonth() + 1}月${targetDate.getUTCDate()}日（${'日月火水木金土'[targetDate.getUTCDay()]}）の日本人選手の成績</h2>`;
        container.innerHTML = heading + Object.keys(reportByMatch).map(fId => {
            const item = reportByMatch[fId];
            const match = item.info;

            // 判定：この試合に最推し選手が含まれているか？
            const hasFavorite = item.players.some(s => {
                const pId = NAME_TO_ID_MAP[s.name];
                return isFav(pId, s.name);
            });
            
            const matchHeader = match ? `${compLabel(match)}
                <div class="match-info">
                    <span>${teamJP(match.homeTeam?.name || match.teams?.home?.name || 'Home')} vs ${teamJP(match.awayTeam?.name || match.teams?.away?.name || 'Away')}</span>
                    <span>スコア: ${match.score?.fullTime?.home ?? '-'} - ${match.score?.fullTime?.away ?? '-'}</span>
                </div>
            ` : `<div class="match-info">試合情報取得中 (ID: ${fId})</div>`;

            const playersHtml = item.players.map(s => {
                const events = [];
                if (s.goals > 0) events.push(`<span class="event-badge">${s.goals}ゴール</span>`);
                if (s.assists > 0) events.push(`<span class="event-badge">${s.assists}アシスト</span>`);
                
                // 個別の選手行の判定
                const pId = NAME_TO_ID_MAP[s.name];
                const shineClass = isFav(pId, s.name) ? 'favorite-shine' : '';

                return `
                    <div class="player-row ${shineClass}">
                        <div class="player-header">
                            <span class="player-name">${playerNameHtml(s.name)}</span>
                            ${ratingHtml(s.rating)}
                        </div>
                        <div class="stat-details">
                            ${s.minutes > 0 ? `${s.minutes}分出場` : '出場なし'}${events.join('')}
                        </div>
                    </div>
                `;
            }).join('');

            return `
                <div class="report-card ${hasFavorite ? 'favorite-match-border' : ''}">
                    ${matchHeader}
                    ${playersHtml}
                </div>
            `;
        }).join('');

    } catch (error) {
        console.error("Fatal Error:", error);
        container.innerHTML = '<p class="empty-note is-error">データの表示中にエラーが発生しました。</p>';
    } finally {
        if (window.shioyaReady) window.shioyaReady(); // アプリのロード画面を閉じる（theme.js）
    }
}

// 起動処理
window.addEventListener('DOMContentLoaded', () => {
    // ログインの確認を待たずに表示し、ログイン中なら最推しが分かったあとに描き直す
    loadPerformance();
    firebase.auth().onAuthStateChanged((user) => {
        if (user) setTimeout(loadPerformance, 500);
    });
});