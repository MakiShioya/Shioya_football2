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
    return tvHtml(services); // match_card.js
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

let isFirstLoad = true;
async function loadMatches() {
    const container = document.getElementById('match-list');
    // Web版で最初から入っている「今日の試合」が同じ日のものなら、読み込み中も消さずに見せておく
    const embedded = container.querySelector('[data-match-date]');
    if (isFirstLoad) {
        // 最初の読み込みでは中身を消さず、描き直しでページが縮んで下がずれないよう、今の高さを保つ
        // （がたつき＝CLS を抑える。2026-12-18。Web版の朝6〜9時は、入っている中身が前の日のまま描き直されるため）
        container.style.minHeight = container.offsetHeight + 'px';
        isFirstLoad = false;
    } else {
        container.style.minHeight = '';
        if (!embedded || embedded.dataset.matchDate !== getFormattedDateForAPI()) {
            container.innerHTML = '<p class="empty-note">試合情報を読み込み中...</p>';
        }
    }
    
    try {
        const dateStr = getFormattedDateForAPI();
        const cacheBuster = new Date().getTime();
        const response = await fetch(`https://football.shioya-soft.com/data/matches/matches_${dateStr}.json?t=${cacheBuster}`);
        
        if (!response.ok) {
            container.innerHTML = '<p class="empty-note">試合データがありません。</p>';
            allMatches = [];
            return;
        }

        const data = await response.json();
        if (!data.status || !data.response.matches) {
            container.innerHTML = '<p class="empty-note">試合データがありません。</p>';
            return;
        }

        allMatches = data.response.matches;
        renderMatches();
    } catch (error) {
        console.error('Display Error:', error);
        container.innerHTML = '<p class="empty-note is-error">データの取得に失敗しました。</p>';
    } finally {
        if (window.shioyaReady) window.shioyaReady(); // アプリのロード画面を閉じる（theme.js）
    }
}

function renderMatches() {
    const container = document.getElementById('match-list');
    const selectedLeague = document.getElementById('league-filter').value;
    const isJapaneseOnly = document.getElementById('japanese-filter').checked;
    const isMajorLeagueOnly = document.getElementById('major-league-filter').checked;
    try { localStorage.setItem('shioya_match_filters', JSON.stringify({ league: selectedLeague, jp: isJapaneseOnly, major: isMajorLeagueOnly })); } catch (e) {}
    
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
        const btn = 'display:inline-flex; width:auto; margin:14px auto 0;';
        const activeTab = document.querySelector('.tab-btn.active');
        const nextTab = activeTab && activeTab.id === 'tab-yesterday' ? ['tab-today', 0, '今日'] : ['tab-tomorrow', 1, '明日'];
        let html = '<div class="empty-note">';
        if (hiddenJp > 0) {
            html += `<p style="margin:0;">五大リーグ・欧州大会の日本人選手の試合はありません。</p>`
                 + `<p style="margin:6px 0 0;">ほかのリーグに日本人選手の試合が${hiddenJp}試合あります。</p>`
                 + `<button class="btn-main" style="${btn}" onclick="document.getElementById('major-league-filter').checked=false; renderMatches();">ほかのリーグも表示する</button>`;
        } else {
            html += `<p style="margin:0;">この日は、条件に合う試合はありません。</p>`;
            if (!activeTab || activeTab.id !== 'tab-tomorrow') {
                html += `<button class="btn-main" style="${btn}" onclick="selectTab(${nextTab[1]}, '${nextTab[0]}')">${nextTab[2]}の試合を見る</button>`;
            }
        }
        container.innerHTML = html + '</div>';
        return;
    }

    const nowTime = new Date().getTime();

    // 見出し（Web版に最初から入っている見出しと同じ形）
    const dayWord = { 'tab-yesterday': '昨日', 'tab-today': '今日', 'tab-tomorrow': '明日' }[(document.querySelector('.tab-btn.active') || {}).id] || '';
    const heading = `<h2 data-match-date="${getFormattedDateForAPI()}" class="match-day">${dayWord} ${targetDate.getUTCMonth() + 1}月${targetDate.getUTCDate()}日（${'日月火水木金土'[targetDate.getUTCDay()]}）の${isJapaneseOnly ? '日本人選手の' : ''}試合<span class="tz">時刻は日本時間</span></h2>`;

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
        const timeStr = `${displayHour}:${displayMinute}`;

        const inPlayCodes = ["1H", "2H", "HT", "ET", "BT", "P", "SUSP", "INT", "LIVE"];
        const finishedCodes = ["FT", "AET", "PEN"];
        const postponedCodes = ["PST", "CANC", "ABD", "AWD", "WO"];

        const status = match.status;
        let state = 'ns';
        if (postponedCodes.includes(status)) state = 'postponed';
        else if (finishedCodes.includes(status) || elapsedMinutes >= 120) state = 'finished';
        else if (inPlayCodes.includes(status) || (elapsedMinutes >= 0 && elapsedMinutes < 120)) state = 'live';
        // 始まる前の印のまま時間が過ぎた試合（スコアが無い）は、「これから」のまま出す
        const hScore = match.score?.fullTime?.home;
        const aScore = match.score?.fullTime?.away;
        // 始まる前の印のまま時間が過ぎた試合（スコアが無い＝結果がまだ届いていない）は「終了」とだけ出す（2026-12-20。前は「これから」のまま）
        if ((status === 'NS' || status === 'TBD') && hScore == null && state === 'finished') state = 'ended';

        const homeNameRaw = match.homeTeam.name;
        const awayNameRaw = match.awayTeam.name;

        const homeData = JAPANESE_PLAYERS[homeNameRaw] || { ids: [], names: [], fulls: [] };
        const awayData = JAPANESE_PLAYERS[awayNameRaw] || { ids: [], names: [], fulls: [] };

        const isFavInHome = homeData.ids.some((k, i) => isFav(k, homeData.fulls[i]));
        const isFavInAway = awayData.ids.some((k, i) => isFav(k, awayData.fulls[i]));

        const homeJP = TEAM_DISPLAYS[homeNameRaw] || homeNameRaw;
        const awayJP = TEAM_DISPLAYS[awayNameRaw] || awayNameRaw;

        // 日本人のいるチームの名前をチームのページへ、選手の名前を選手ページへのリンクにする
        // （アプリでも。2026-12-18〜 アプリでは theme.js が枠ページ page.html に振り分け、本番の最新のページを見せる）
        const teamLink = (raw, jp) => (JAPANESE_PLAYERS[raw] && window.teamSlug) ? `<a href="team/${window.teamSlug(raw)}/">${jp}</a>` : jp;
        const jpOf = (d, raw) => jpNamesHtml(d.names, d.fulls.map(f => `player/${encodeURIComponent(f)}/`), window.teamSlug ? `team/${window.teamSlug(raw)}/` : null);

        return matchCardHtml({
            time: timeStr,
            comp: `${info.flag} ${info.jp}`,
            code: match.competition && match.competition.code,
            raw: { code: match.competition && match.competition.code, comp: match.competition && match.competition.name, home: homeNameRaw, away: awayNameRaw },
            home: teamLink(homeNameRaw, homeJP),
            away: teamLink(awayNameRaw, awayJP),
            homeJp: jpOf(homeData, homeNameRaw),
            awayJp: jpOf(awayData, awayNameRaw),
            state, hs: hScore, as: aScore,
            tv: broadcastLine(match),
            fav: isFavInHome || isFavInAway
        });
    }).join('');
    if (window.fitMatchNames) window.fitMatchNames(container); // 長いチーム名を入る大きさに（match_card.js）
    if (window.markStandingsLinks) window.markStandingsLinks(container); // カードを押すと順位表へ（match_card.js）
}

window.addEventListener('DOMContentLoaded', async () => {
    // トップ以外のページ（app.js の辞書だけ使うページ）では何もしない（前は見つからない要素でエラーが出ていた。2026-12-18）
    if (!document.getElementById('match-list')) return;
    // アプリでは初めから「五大リーグ」に絞る（2026-12-19 塩谷さん。Web は今まで通り全部）
    if (document.documentElement.hasAttribute('data-app')) document.getElementById('major-league-filter').checked = true;
    // 絞り込みは端末に覚えておき、ほかのページから戻っても同じにする（2026-12-19 塩谷さん）
    try {
        const f = JSON.parse(localStorage.getItem('shioya_match_filters') || 'null');
        if (f) {
            const sel = document.getElementById('league-filter');
            if (typeof f.league === 'string' && [...sel.options].some(op => op.value === f.league)) sel.value = f.league;
            if (typeof f.jp === 'boolean') document.getElementById('japanese-filter').checked = f.jp;
            if (typeof f.major === 'boolean') document.getElementById('major-league-filter').checked = f.major;
        }
    } catch (e) {}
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
                    names: Object.values(playersObj).map(p => (p.flag ? p.flag + ' ' : '') + p.short), // flag：今は別の国の代表に入っている選手だけ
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