const LEAGUE_INFO = {
    "PL":  { flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", jp: "プレミア" },
    "PD":  { flag: "🇪🇸", jp: "ラ・リーガ" },
    "BL1": { flag: "🇩🇪", jp: "ブンデス" },
    "SA1": { flag: "🇮🇹", jp: "セリエA" },
    "FL1": { flag: "🇫🇷", jp: "リーグアン" },
    "ELC": { flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿❷", jp: "英2部" },
    "PPL": { flag: "🇵🇹", jp: "ポルトガル" },
    "DED": { flag: "🇳🇱", jp: "オランダ" },
    "BSA": { flag: "🇧🇪", jp: "ベルギー" },
    "J1":  { flag: "🇯🇵", jp: "Jリーグ" },
    "SPL": { flag: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", jp: "スコットランド" },
    "CL":  { flag: "🇪🇺", jp: "CL" },
    "EL":  { flag: "🇪🇺", jp: "EL" },
    "ECL": { flag: "🇪🇺", jp: "ECL" },
    "DSL": { flag: "🇩🇰", jp: "デンマーク" },
    "SSL": { flag: "🇨🇭", jp: "スイス" },
    "ABL": { flag: "🇦🇹", jp: "オーストリア" }
};

const COMPETITION_CODES = {
    "premier_league": "PL",
    "laliga": "PD",
    "bundesliga": "BL1",
    "serie_a": "SA1",
    "ligue_1": "FL1",
    "championship": "ELC",
    "belgium": "BSA",     
    "portugal": "PPL",
    "netherlands": "DED",
    "j_league": "J1"
};

const MAJOR_LEAGUE_CODES = ["PL", "PD", "BL1", "SA1", "FL1", "CL", "EL", "ECL"]; 

// チーム名・大会名の日本語表記は team_names.js（app.js より前に読み込む）
const TEAM_DISPLAYS = window.TEAM_NAMES_JA || {};
const OTHER_COMPETITIONS = window.COMPETITION_LABELS || {};

// 大会の旗と名前（国内カップ・2部などは team_names.js の表から。どちらにも無ければ API の大会名）
function competitionInfo(match) {
    const c = match.competition || {};
    return LEAGUE_INFO[c.code] || OTHER_COMPETITIONS[c.name] || { flag: "", jp: c.name || "" };
}

// 最推しかどうか（auth.js の共通の判定。フルネームで比べる）
var isFav = (key, full) => (window.isFavoritePlayer ? window.isFavoritePlayer(key, full) : (!!key && key === window.currentFavoriteId));

let JAPANESE_PLAYERS = {};
// iPhone アプリ（Capacitor）の中か。アプリの中では選手・チームのページへのリンクを出さない
const IS_WEB = !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
// 日本人選手のいるチームの試合か（同じ名前の別の国のチームは除く）
function isJapaneseTeamMatch(match) {
    if (window.hasNamesakeTeam && window.hasNamesakeTeam(match)) return false;
    return JAPANESE_PLAYERS[match.homeTeam.name] !== undefined || JAPANESE_PLAYERS[match.awayTeam.name] !== undefined;
}
// 日本での配信（data/broadcasts.json）。読めなければ視聴の行は出さない
let BROADCASTS = null;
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
let allMatches = [];
// 日付と時刻は、見ている端末の時間帯ではなく、いつも日本時間で計算する（海外の端末や Google の読み取りでもずれないように）。
// 「日本時間の値を UTC の欄に入れた Date」を使い、読むときは getUTC〜 で読む。
const JST_MS = 9 * 3600 * 1000;
const toJst = d => new Date(d.getTime() + JST_MS);
// 「今日」は日本時間の朝6時に切り替える（深夜の試合を前の日の扱いにするため）
const TODAY = new Date(Date.now() + JST_MS - 6 * 3600 * 1000);
let targetDate = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth(), TODAY.getUTCDate()));

function updateDateUI() {
    const y = targetDate.getUTCFullYear();
    const m = targetDate.getUTCMonth() + 1;
    const d = targetDate.getUTCDate();
    const displayEl = document.getElementById('date-display');
    if (displayEl) {
        displayEl.innerText = `${y}年${m}月${d}日`;
    }
}

function getFormattedDateForAPI() {
    const y = targetDate.getUTCFullYear();
    const m = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(targetDate.getUTCDate()).padStart(2, '0');
    return `${y}${m}${d}`;
}

function selectTab(offset, tabId) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    
    targetDate = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth(), TODAY.getUTCDate() + offset));
    
    updateDateUI();
    loadMatches();
}

async function loadMatches() {
    const container = document.getElementById('match-list');
    // Web版で最初から入っている「今日の試合」が同じ日のものなら、読み込み中も消さずに見せておく
    const embedded = container.querySelector('[data-match-date]');
    if (!embedded || embedded.dataset.matchDate !== getFormattedDateForAPI()) {
        container.innerHTML = '<p style="text-align: center; color: #ECDBBF; margin-top: 40px; font-size: 1.1rem; font-weight: bold;">試合情報を読み込み中...</p>';
    }
    
    try {
        const dateStr = getFormattedDateForAPI();
        const cacheBuster = new Date().getTime();
        const response = await fetch(`https://football.shioya-soft.com/data/matches/matches_${dateStr}.json?t=${cacheBuster}`);
        
        if (!response.ok) {
            container.innerHTML = '<p style="text-align:center; padding: 40px; color: #888;">試合データがありません。</p>';
            allMatches = [];
            return;
        }

        const data = await response.json();
        if (!data.status || !data.response.matches) {
            container.innerHTML = '<p style="text-align:center; padding: 40px; color: #888;">試合データがありません。</p>';
            return;
        }

        allMatches = data.response.matches;
        renderMatches();
    } catch (error) {
        console.error('Display Error:', error);
        container.innerHTML = '<p style="text-align:center; color: red; padding: 40px;">データの取得に失敗しました。</p>';
    }
}

function renderMatches() {
    const container = document.getElementById('match-list');
    const selectedLeague = document.getElementById('league-filter').value;
    const isJapaneseOnly = document.getElementById('japanese-filter').checked;
    const isMajorLeagueOnly = document.getElementById('major-league-filter').checked;
    
    const filtered = allMatches.filter(match => {
        const matchCompCode = match.competition.code; 

        if (selectedLeague !== "all") {
            const targetCode = COMPETITION_CODES[selectedLeague];
            if (matchCompCode !== targetCode) return false;
        }

        if (isMajorLeagueOnly) {
            if (!MAJOR_LEAGUE_CODES.includes(matchCompCode)) return false;
        }

        return isJapaneseOnly ? isJapaneseTeamMatch(match) : true;
    });

    if (filtered.length === 0) {
        // 空のときは、理由と次の行き先を出す（「五大」で隠れている日本人の試合があれば数を出す）
        const hiddenJp = (isMajorLeagueOnly && selectedLeague === "all") ? allMatches.filter(isJapaneseTeamMatch).length : 0;
        const btn = 'display:inline-block; margin-top:14px; padding:10px 18px; border:none; border-radius:10px; background:#8b4513; color:#ECDBBF; font-weight:bold; font-size:0.95rem; cursor:pointer; font-family:inherit;';
        const activeTab = document.querySelector('.tab-btn.active');
        const nextTab = activeTab && activeTab.id === 'tab-yesterday' ? ['tab-today', 0, '今日'] : ['tab-tomorrow', 1, '明日'];
        let html = '<div style="text-align:center; padding: 30px 16px; color: #888;">';
        if (hiddenJp > 0) {
            html += `<p style="margin:0;">五大リーグ・欧州大会の日本人選手の試合はありません。</p>`
                 + `<p style="margin:6px 0 0;">ほかのリーグに日本人選手の試合が${hiddenJp}試合あります。</p>`
                 + `<button style="${btn}" onclick="document.getElementById('major-league-filter').checked=false; renderMatches();">ほかのリーグも表示する</button>`;
        } else {
            html += `<p style="margin:0;">この日は、条件に合う試合はありません。</p>`;
            if (!activeTab || activeTab.id !== 'tab-tomorrow') {
                html += `<button style="${btn}" onclick="selectTab(${nextTab[1]}, '${nextTab[0]}')">${nextTab[2]}の試合を見る</button>`;
            }
        }
        container.innerHTML = html + '</div>';
        return;
    }

    const nowTime = new Date().getTime();

    // 見出し（Web版に最初から入っている見出しと同じ形）
    const dayWord = { 'tab-yesterday': '昨日', 'tab-today': '今日', 'tab-tomorrow': '明日' }[(document.querySelector('.tab-btn.active') || {}).id] || '';
    const heading = `<h2 data-match-date="${getFormattedDateForAPI()}" style="font-size: 1.1rem; text-align: center;">${dayWord} ${targetDate.getUTCMonth() + 1}月${targetDate.getUTCDate()}日（${'日月火水木金土'[targetDate.getUTCDay()]}）の${isJapaneseOnly ? '日本人選手の' : ''}試合</h2>`;

    container.innerHTML = heading + filtered.map(match => {
        const info = competitionInfo(match);

        const dateObj = new Date(match.utcDate);
        const matchStartTime = dateObj.getTime();
        const elapsedMinutes = (nowTime - matchStartTime) / (1000 * 60);

        const kickoff = toJst(dateObj); // 日本時間
        let displayHour = kickoff.getUTCHours();
        const displayMinute = String(kickoff.getUTCMinutes()).padStart(2, '0');
        // 日本時間で次の日にまたぐ試合は「26:00」のように書く
        if (Date.UTC(kickoff.getUTCFullYear(), kickoff.getUTCMonth(), kickoff.getUTCDate()) > targetDate.getTime()) {
            displayHour += 24;
        }
        let timeDisplayStr = `${displayHour}:${displayMinute} (日本時間)`;

        const inPlayCodes = ["1H", "2H", "HT", "ET", "BT", "P", "SUSP", "INT", "LIVE"];
        const finishedCodes = ["FT", "AET", "PEN"];
        const postponedCodes = ["PST", "CANC", "ABD", "AWD", "WO"];

        let isMatchInProgress = false;
        let isMatchFinished = false;

        if (finishedCodes.includes(match.status) || elapsedMinutes >= 120) {
            isMatchFinished = true;
        } else if (inPlayCodes.includes(match.status) || (elapsedMinutes >= 0 && elapsedMinutes < 120)) {
            isMatchInProgress = true;
        }

        if (isMatchInProgress) {
            timeDisplayStr += ` <span style="color: #d32f2f; font-weight: bold;">試合中</span>`;
        }

        const homeNameRaw = match.homeTeam.name;
        const awayNameRaw = match.awayTeam.name;

        const homeData = JAPANESE_PLAYERS[homeNameRaw] || { ids: [], names: [], fulls: [] };
        const awayData = JAPANESE_PLAYERS[awayNameRaw] || { ids: [], names: [], fulls: [] };

        const isFavInHome = homeData.ids.some((k, i) => isFav(k, homeData.fulls[i]));
        const isFavInAway = awayData.ids.some((k, i) => isFav(k, awayData.fulls[i]));
        const isFavoriteMatch = isFavInHome || isFavInAway;

        let cardClasses = ['match-card'];
        if (isFavoriteMatch) cardClasses.push('favorite-shine');
        if (isMatchInProgress) cardClasses.push('match-in-play');
        else if (isMatchFinished) cardClasses.push('match-finished');

        const homeJP = TEAM_DISPLAYS[homeNameRaw] || homeNameRaw;
        const awayJP = TEAM_DISPLAYS[awayNameRaw] || awayNameRaw;

        // チーム名から国旗を削除
        // Web 版では、日本人のいるチームの名前をチームのページへ、選手の名前を選手ページへのリンクにする（アプリの中ではリンクにしない）
        const teamLink = (raw, jp) => (IS_WEB && JAPANESE_PLAYERS[raw] && window.teamSlug) ? `<a href="team/${window.teamSlug(raw)}/" style="color: inherit; text-decoration: none;">${jp}</a>` : jp;
        const displayHomeName = teamLink(homeNameRaw, homeJP);
        const displayAwayName = teamLink(awayNameRaw, awayJP);

        const playersStr = d => d.names.map((n, i) => IS_WEB ? `<a href="player/${encodeURIComponent(d.fulls[i])}/" style="color: white;">${n}</a>` : n).join(', ');
        const homePlayersStr = playersStr(homeData);
        const awayPlayersStr = playersStr(awayData);
        
        const homeBadge = homePlayersStr ? `<div style="font-size: 0.75em; color: white; background: #0046A7; padding: 3px 8px; border-radius: 10px; margin-top: 8px; display: inline-block;">${homePlayersStr}</div>` : '';
        const awayBadge = awayPlayersStr ? `<div style="font-size: 0.75em; color: white; background: #0046A7; padding: 3px 8px; border-radius: 10px; margin-top: 8px; display: inline-block;">${awayPlayersStr}</div>` : '';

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
                </div>
            `;
        }

        return `
            <div class="${cardClasses.join(' ')}">
                <div style="position: relative; margin-bottom: 10px; text-align: center;">
                    <span style="position: absolute; left: 0; top: 50%; transform: translateY(-50%); font-size: 1.1rem;">${info.flag}</span>
                    <span style="font-size: 0.85em; color: #666; font-weight: bold;">${timeDisplayStr}</span>
                    <div style="font-size: 0.72em; color: #666;">${info.jp}</div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div style="width: 38%; text-align: center;">
                        <div class="player-name" style="font-weight: bold; font-size: 1rem; line-height: 1.4;">${displayHomeName}</div>
                        ${homeBadge}
                    </div>
                    <div style="width: 24%; text-align: center; margin-top: 5px; display: flex; justify-content: center; align-items: center;">
                        ${scoreDisplay}
                    </div>
                    <div style="width: 38%; text-align: center;">
                        <div class="player-name" style="font-weight: bold; font-size: 1rem; line-height: 1.4;">${displayAwayName}</div>
                        ${awayBadge}
                    </div>
                </div>
                ${broadcastLine(match)}
            </div>
        `;
    }).join('');
}

window.addEventListener('DOMContentLoaded', async () => {
    // 1. フィルターのイベント登録（最優先でUIを動かせる状態にする）
    document.getElementById('league-filter').addEventListener('change', renderMatches);
    document.getElementById('japanese-filter').addEventListener('change', renderMatches);
    document.getElementById('major-league-filter').addEventListener('change', renderMatches);

    // 配信の表は待たずに読み込み、届いたら描き直す
    fetch(`https://football.shioya-soft.com/data/broadcasts.json?t=${new Date().getTime()}`)
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d) { BROADCASTS = d; if (allMatches.length) renderMatches(); } })
        .catch(() => {});

    // 2. 選手辞書を読み込みつつ、即座に試合一覧を描画（ログイン待機ゼロ）
    try {
        const cacheBuster = new Date().getTime();
        const res = await fetch(`https://football.shioya-soft.com/japanese_players.json?t=${cacheBuster}`);
        if (res.ok) {
            const rawData = await res.json();
            for (const [team, playersObj] of Object.entries(rawData)) {
                JAPANESE_PLAYERS[team] = {
                    ids: Object.keys(playersObj),
                    names: Object.values(playersObj).map(p => p.short),
                    fulls: Object.values(playersObj).map(p => p.full)
                };
            }
        }
    } catch (e) {
        console.error("選手辞書の読み込みに失敗しました", e);
    }

    // ★ ここで即座に描画する（Firebaseの応答を一切待たない）
    selectTab(0, 'tab-today');

    // 3. ログイン状態の確認・最推し情報の取得・ボーナス処理はすべて裏（バックグラウンド）で実行
    firebase.auth().onAuthStateChanged(async (user) => {
        if (user) {
            try {
                // 最推しIDを取得
                const userDoc = await firebase.firestore().collection("users").doc(user.uid).get();
                if (userDoc.exists) {
                    window.currentFavoriteId = userDoc.data().mostFavoriteId;
                    window.currentFavoriteName = userDoc.data().mostFavoriteName || null;
                    // ★ 最推しIDが取れたら、既に表示されている試合一覧に推しエフェクトを即反映
                    renderMatches();
                }

                // デイリーボーナスの処理（非同期で裏実行）
                const claimDailyBonus = firebase.app().functions('asia-northeast1').httpsCallable('claimDailyBonus');
                claimDailyBonus().then(bonusResult => {
                    if (bonusResult.data.success) {
                        alert("予定表の確認ありがとうございます！100G獲得しました。");
                        const goldDisplay = document.getElementById('userGoldDisplay');
                        if (goldDisplay) {
                            goldDisplay.innerText = bonusResult.data.newGold;
                        }
                    }
                }).catch(err => {
                    console.error("ボーナス取得エラー:", err);
                });

            } catch (error) {
                console.error("ユーザーデータ取得エラー:", error);
            }
        }
    });
});