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
    "ECL": { flag: "🇪🇺", jp: "ECL" }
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

const TEAM_DISPLAYS = {
    "Arsenal": "アーセナル", "Aston Villa": "アストン・ヴィラ", "Bournemouth": "ボーンマス", 
    "Brentford": "ブレントフォード", "Brighton": "ブライトン", "Chelsea": "チェルシー", 
    "Crystal Palace": "クリスタル・パレス", "Everton": "エヴァートン", "Fulham": "フラム", 
    "Ipswich": "イプスウィッチ", "Leicester": "レスター", "Liverpool": "リヴァプール", 
    "Manchester City": "マンチェスター・C", "Manchester United": "マンチェスター・U", 
    "Newcastle": "ニューカッスル", "Nottingham Forest": "N・フォレスト", "Tottenham": "トッテナム", 
    "West Ham": "ウェストハム", "Wolves": "ウルヴズ", "Blackburn": "ブラックバーン", 
    "Burnley": "バーンリー", "Coventry": "コヴェントリー", "Derby": "ダービー", 
    "Leeds": "リーズ", "Luton": "ルートン", "Middlesbrough": "ミドルズブラ", 
    "Millwall": "ミルウォール", "Norwich": "ノリッジ", "Oxford": "オックスフォード", 
    "Plymouth": "プリマス", "Portsmouth": "ポーツマス", "Preston": "プレストン", 
    "QPR": "QPR", "Sheffield Utd": "シェフィールド・U", "Sheffield Wed": "シェフィールド・W", 
    "Stoke City": "ストーク", "Sunderland": "サンダーランド", "Swansea": "スウォンジー", 
    "Watford": "ワトフォード", "West Brom": "WBA", "Bristol City": "ブリストル・C", 
    "Hull City": "ハル・シティ", "Southampton": "サウサンプトン", "Cardiff": "カーディフ", 
    "Birmingham": "バーミンガム", "Alaves": "アラベス", "Athletic Club": "ビルバオ", 
    "Atletico Madrid": "アトレティコ", "Barcelona": "バルセロナ", "Celta Vigo": "セルタ", 
    "Espanyol": "エスパニョール", "Getafe": "ヘタフェ", "Girona": "ジローナ", 
    "Las Palmas": "ラス・パルマス", "Leganes": "レガネス", "Mallorca": "マジョルカ", 
    "Osasuna": "オサスナ", "Rayo Vallecano": "ラージョ", "Real Betis": "ベティス", 
    "Real Madrid": "レアル・マドリード", "Real Sociedad": "レアル・ソシエダ", "Sevilla": "セビージャ", 
    "Valencia": "バレンシア", "Valladolid": "バジャドリード", "Villarreal": "ビジャレアル", 
    "oviedo": "オビエド", "Bayern München": "バイエルン", "Borussia Dortmund": "ドルトムント", "FC Schalke 04": "シャルケ",
    "RB Leipzig": "ライプツィヒ", "VfB Stuttgart": "シュトゥットガルト", "1899 Hoffenheim": "ホッフェンハイム", 
    "Bayer Leverkusen": "レヴァークーゼン", "Eintracht Frankfurt": "フランクフルト", "SC Freiburg": "フライブルク", 
    "FC Augsburg": "アウクスブルク", "FSV Mainz 05": "マインツ", "Borussia Mönchengladbach": "ボルシアMG", 
    "Werder Bremen": "ブレーメン", "Union Berlin": "ウニオン・ベルリン", "FC Koln": "ケルン", 
    "Hamburger SV": "ハンブルガーSV", "FC St. Pauli": "ザンクトパウリ", "VfL Wolfsburg": "ヴォルフスブルク", 
    "1. FC Heidenheim": "ハイデンハイム", "VfL Bochum": "ボーフム", "Fortuna Dusseldorf": "デュッセルドルフ", 
    "Darmstadt 98": "ダルムシュタット", "Atalanta": "アタランタ", "Bologna": "ボローニャ", 
    "Cagliari": "カリアリ", "Como": "コモ", "Empoli": "エンポリ", "Fiorentina": "フィオレンティーナ", 
    "Genoa": "ジェノア", "Inter": "インテル", "Juventus": "ユヴェントス", "Lazio": "ラツィオ", 
    "Lecce": "レッチェ", "AC Milan": "ミラン", "Monza": "モンツァ", "Napoli": "ナポリ", 
    "Parma": "パルマ", "AS Roma": "ローマ", "Torino": "トリノ", "Udinese": "ウディネーゼ", 
    "Venezia": "ヴェネツィア", "Hellas Verona": "ヴェローナ", "Angers": "アンジェ", "Auxerre": "オセール", 
    "Stade Brestois 29": "ブレスト", "Le Havre": "ル・アーヴル", "Lens": "ランス", "Lille": "リール", 
    "Lyon": "リヨン", "Marseille": "マルセイユ", "Monaco": "モナコ", "Montpellier": "モンペリエ", 
    "Nantes": "ナント", "Nice": "ニース", "Paris Saint Germain": "パリSG", "Reims": "スタッド・ランス", 
    "Rennes": "レンヌ", "Saint Etienne": "サンテティエンヌ", "Strasbourg": "ストラスブール", 
    "Toulouse": "トゥールーズ", "Metz": "メス", "SL Benfica": "ベンフィカ", "Boavista FC": "ボアヴィスタ", 
    "SC Braga": "ブラガ", "Casa Pia": "カーザ・ピア", "Estoril": "エストリル", 
    "CF Estrela da Amadora": "エストレラ", "FC Famalicão": "ファマリカン", "SC Farense": "ファレンセ", 
    "FC Porto": "ポルト", "Gil Vicente": "ジル・ヴィセンテ", "Moreirense FC": "モレイレンセ", 
    "CD Nacional": "ナシオナル", "Rio Ave": "リオ・アヴェ", "CD Santa Clara": "サンタ・クララ", 
    "Sporting CP": "スポルティング", "Vitória SC": "ヴィトーリア", "AVS Futebol SAD": "AVS", 
    "FC Arouca": "アロウカ", "AFC Ajax": "アヤックス", "Almere City FC": "アルメレ・シティ", 
    "AZ Alkmaar": "AZ", "Feyenoord": "フェイエノールト", "Fortuna Sittard": "フォルトゥナ", 
    "GO Ahead Eagles": "ゴー・アヘッド", "FC Groningen": "フローニンゲン", "Heerenveen": "ヘーレンフェーン", 
    "Heracles": "ヘラクレス", "NAC Breda": "NAC", "NEC Nijmegen": "NEC", "PEC Zwolle": "ズヴォレ", 
    "PSV Eindhoven": "PSV", "Waalwijk": "RKC", "Sparta Rotterdam": "スパルタ", "Twente": "トゥウェンテ", 
    "FC Utrecht": "ユヒト", "Willem II": "ヴィレムII", "Anderlecht": "アンデルレヒト", 
    "Antwerp": "アントワープ", "Cercle Brugge KSV": "セルクル・ブルッヘ", 
    "Sporting du Pays de Charleroi": "シャルルロワ", "Club Brugge KV": "クラブ・ブルッヘ", 
    "Dender": "デンデル", "Genk": "ヘンク", "Gent": "ヘント", 
    "KV Kortrijk": "コルトレイク", "KV Mechelen": "メヘレン", "Oud-Heverlee Leuven": "OHルーヴェン", 
    "St. Truiden": "シント＝トロイデン", "Standard de Liège": "S・リエージュ", 
    "Union St. Gilloise": "サン＝ジロワーズ", "KVC Westerlo": "ウェステルロー", 
    "SV Zulte Waregem": "ズルテ・ワレヘム", "Albirex Niigata": "新潟", "Avispa Fukuoka": "福岡", 
    "Cerezo Osaka": "C大阪", "Consadole Sapporo": "札幌", "FC Tokyo": "FC東京", 
    "Gamba Osaka": "G大阪", "Jubilo Iwata": "磐田", "Kashima": "鹿島", 
    "Kashiwa Reysol": "柏", "Kawasaki Frontale": "川崎F", "Kyoto Sanga": "京都", 
    "Machida Zelvia": "町田", "Nagoya Grampus": "名古屋", "Sagan Tosu": "鳥栖", 
    "Sanfrecce Hiroshima": "広島", "Shonan Bellmare": "湘南", "Tokyo Verdy": "東京V", 
    "Urawa Red Diamonds": "浦和", "Vissel Kobe": "神戸", "Yokohama F. Marinos": "横浜FM", 
    "Celtic": "セルティック", "1. FC Köln": "ケルン",
    // API の表記に合わせて追加（2026-12-16）
    "OH Leuven": "OHルーヴェン", "Kortrijk": "コルトレイク", "Arouca": "アロウカ", "Bolton": "ボルトン",
    "Hannover 96": "ハノーファー", "SV Darmstadt 98": "ダルムシュタット", "SpVgg Greuther Fürth": "グロイター・フュルト",
    "Holstein Kiel": "キール", "Bolton Wanderers": "ボルトン", "Charleroi": "シャルルロワ",
    "Hannover": "ハノーファー", "Greuther Fürth": "グロイター・フュルト", "Karlsruher SC" : "カールスルーエ"
};

let JAPANESE_PLAYERS = {};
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
let targetDate = new Date();

const TODAY = new Date();
TODAY.setHours(TODAY.getHours() - 6); 

function updateDateUI() {
    const y = targetDate.getFullYear();
    const m = targetDate.getMonth() + 1;
    const d = targetDate.getDate();
    const displayEl = document.getElementById('date-display');
    if (displayEl) {
        displayEl.innerText = `${y}年${m}月${d}日`;
    }
}

function getFormattedDateForAPI() {
    const y = targetDate.getFullYear();
    const m = String(targetDate.getMonth() + 1).padStart(2, '0');
    const d = String(targetDate.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
}

function selectTab(offset, tabId) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    
    targetDate = new Date(TODAY);
    targetDate.setDate(TODAY.getDate() + offset);
    
    updateDateUI();
    loadMatches();
}

async function loadMatches() {
    const container = document.getElementById('match-list');
    container.innerHTML = '<p style="text-align: center; color: #ECDBBF; margin-top: 40px; font-size: 1.1rem; font-weight: bold;">試合情報を読み込み中...</p>';
    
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
        const homeName = match.homeTeam.name;
        const awayName = match.awayTeam.name;
        const matchCompCode = match.competition.code; 

        if (selectedLeague !== "all") {
            const targetCode = COMPETITION_CODES[selectedLeague];
            if (matchCompCode !== targetCode) return false;
        }

        if (isMajorLeagueOnly) {
            if (!MAJOR_LEAGUE_CODES.includes(matchCompCode)) return false;
        }

        if (isJapaneseOnly) {
            const hasJapaneseHome = JAPANESE_PLAYERS[homeName] !== undefined;
            const hasJapaneseAway = JAPANESE_PLAYERS[awayName] !== undefined;
            return hasJapaneseHome || hasJapaneseAway;
        }
        return true;
    });

    if (filtered.length === 0) {
        // 空のときは、理由と次の行き先を出す（「五大」で隠れている日本人の試合があれば数を出す）
        const isJpMatch = m => JAPANESE_PLAYERS[m.homeTeam.name] !== undefined || JAPANESE_PLAYERS[m.awayTeam.name] !== undefined;
        const hiddenJp = (isMajorLeagueOnly && selectedLeague === "all") ? allMatches.filter(isJpMatch).length : 0;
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

    container.innerHTML = filtered.map(match => {
        const compCode = match.competition.code;
        const info = LEAGUE_INFO[compCode] || { flag: "🏳️" };

        const dateObj = new Date(match.utcDate);
        const matchStartTime = dateObj.getTime();
        const elapsedMinutes = (nowTime - matchStartTime) / (1000 * 60);

        let displayHour = dateObj.getHours();
        const displayMinute = String(dateObj.getMinutes()).padStart(2, '0');
        
        if (dateObj.getDate() !== targetDate.getDate() && dateObj.getTime() > targetDate.getTime()) {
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

        const homeData = JAPANESE_PLAYERS[homeNameRaw] || { ids: [], names: [] };
        const awayData = JAPANESE_PLAYERS[awayNameRaw] || { ids: [], names: [] };

        const isFavInHome = homeData.ids.includes(window.currentFavoriteId);
        const isFavInAway = awayData.ids.includes(window.currentFavoriteId);
        const isFavoriteMatch = isFavInHome || isFavInAway;

        let cardClasses = ['match-card'];
        if (isFavoriteMatch) cardClasses.push('favorite-shine');
        if (isMatchInProgress) cardClasses.push('match-in-play');
        else if (isMatchFinished) cardClasses.push('match-finished');

        const homeJP = TEAM_DISPLAYS[homeNameRaw] || homeNameRaw;
        const awayJP = TEAM_DISPLAYS[awayNameRaw] || awayNameRaw;

        // チーム名から国旗を削除
        const displayHomeName = homeJP;
        const displayAwayName = awayJP;

        const homePlayersStr = homeData.names.join(', ');
        const awayPlayersStr = awayData.names.join(', ');
        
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
                    names: Object.values(playersObj).map(p => p.short)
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