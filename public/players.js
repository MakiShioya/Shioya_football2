let currentFavoriteId = null; // 現在の最推し選手のIDを保持する変数
let currentFavoriteName = null; // 最推し選手のフルネーム（判定はこちらを優先。キーが重なる選手がいたため。2026-12-16）

// 1. 選手の一覧の読み込みと表示（2026-12-18 作り直し：名前で探す・リーグで絞る・並べ替え）
// 一覧は generate_player_pages.js が毎朝書く data/players_index.json（読み＝50音順用・日本語のクラブ名・リーグ・今季の得点関与・年齢）。
// アプリでは本番のファイルを読む（アプリに入れたファイルは古くなるため）。読めなければ選手辞書から作る（並べ替えは辞書の順）
const PICK_IS_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const PICK_BASE = PICK_IS_APP ? 'https://football.shioya-soft.com/' : '';
let PICK_PLAYERS = null, PICK_LEAGUES = {};
const toHira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const escHtml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

async function fetchPickPlayers() {
    try {
        const r = await fetch(`${PICK_BASE}data/players_index.json?t=${Date.now()}`);
        if (r.ok) {
            const d = await r.json();
            const sel = document.getElementById('pick-lg');
            sel.options[0].textContent = `すべてのリーグ（${d.players.length}）`;
            d.leagues.forEach(([code, name, n]) => {
                PICK_LEAGUES[code] = name;
                const o = document.createElement('option'); o.value = code; o.textContent = `${name}（${n}）`; sel.appendChild(o);
            });
            return d.players;
        }
    } catch (e) { /* 下の辞書から作る */ }
    const r = await fetch(`${PICK_BASE}japanese_players.json?t=${Date.now()}`);
    const data = await r.json();
    const out = [];
    for (const club in data) for (const key in data[club]) {
        const p = data[club][key];
        out.push({ key, full: p.full, short: p.short, flag: p.flag, team: club, teamJP: club, lg: '', lgOrder: 99, reading: '', roman: key, ga: 0, age: null });
    }
    return out;
}

async function loadPlayers() {
    const container = document.getElementById('player-list');
    try {
        if (!PICK_PLAYERS) PICK_PLAYERS = await fetchPickPlayers();
        renderPlayers();
    } catch (error) {
        console.error("データの読み込み失敗:", error);
        container.innerHTML = '<p class="empty-note is-error">選手の一覧を読み込めませんでした。</p>';
    }
}

function renderPlayers() {
    const container = document.getElementById('player-list');
    const q = document.getElementById('pick-q').value.trim().toLowerCase();
    const qh = toHira(q).replace(/\s+/g, '');
    const lg = document.getElementById('pick-lg').value;
    const order = document.getElementById('pick-order').value;
    const favName = currentFavoriteName && ((window.FAVORITE_NAME_FIX || {})[currentFavoriteName] || currentFavoriteName);
    const kana = (a, b) => (a.reading ? 0 : 1) - (b.reading ? 0 : 1) || a.reading.localeCompare(b.reading, 'ja');
    const sorters = {
        kana: kana,
        'kana-desc': (a, b) => (a.reading ? 0 : 1) - (b.reading ? 0 : 1) || b.reading.localeCompare(a.reading, 'ja'),
        league: (a, b) => a.lgOrder - b.lgOrder || a.teamJP.localeCompare(b.teamJP, 'ja') || kana(a, b),
        ga: (a, b) => b.ga - a.ga || kana(a, b),
        age: (a, b) => (a.age == null ? 999 : a.age) - (b.age == null ? 999 : b.age) || kana(a, b)
    };
    const list = PICK_PLAYERS.filter(p => {
        if (lg && p.lg !== lg) return false;
        if (!q) return true;
        const hay = [p.full, p.short, p.teamJP, p.team, p.roman, p.key].join(' ').toLowerCase();
        return hay.indexOf(q) >= 0 || (qh && p.reading.replace(/\s+/g, '').indexOf(qh) >= 0);
    }).sort(sorters[order] || kana);

    document.getElementById('pick-count').textContent = `${list.length}人`;
    if (!list.length) { container.innerHTML = '<p class="empty-note">見つかりませんでした。</p>'; return; }
    container.innerHTML = list.map(p => {
        const isFavorite = favName ? (p.full === favName) : (p.key === currentFavoriteId);
        const club = [p.teamJP, PICK_LEAGUES[p.lg]].filter(Boolean).join('・');
        // 最推しなら共通の印（common.css の .favorite-shine：左の線と名前の色）。2026-12-17
        return `<div class="player-card ${isFavorite ? 'favorite-shine' : ''}">
                    <div>
                        <div class="club-name">${escHtml(club)}</div>
                        <div class="player-name">${p.flag ? p.flag + ' ' : ''}${escHtml(p.full)}</div>
                    </div>
                    ${isFavorite ? '<button class="fav-button current-btn">設定中</button>'
                        : `<button class="fav-button" data-key="${escHtml(p.key)}" data-name="${escHtml(p.full)}">お気に入りに設定</button>`}
                </div>`;
    }).join('');
}

document.addEventListener('DOMContentLoaded', () => {
    ['pick-q', 'pick-lg', 'pick-order'].forEach(id => {
        const el = document.getElementById(id);
        el.addEventListener(id === 'pick-q' ? 'input' : 'change', () => { if (PICK_PLAYERS) renderPlayers(); });
    });
    document.getElementById('player-list').addEventListener('click', e => {
        const b = e.target.closest('.fav-button[data-key]');
        if (b) setFavorite(b.getAttribute('data-key'), b.getAttribute('data-name'));
    });
});

// 2. 最推し設定（Functionsの呼び出し）
async function setFavorite(playerId, playerName) {
    if (!confirm(`${playerName}選手を「お気に入り」に設定しますか？\n（2回目以降の変更は100G必要です）`)) return;

    // 処理中はボタンを連打できないようにする工夫を入れるのもありですが、今回はFunctions呼び出しを待機
    const setMostFavoritePlayer = firebase.app().functions('asia-northeast1').httpsCallable('setMostFavoritePlayer');

    try {
        const result = await setMostFavoritePlayer({ 
            playerId: playerId, 
            playerName: playerName 
        });

        if (result.data.success) {
            alert(`設定完了！消費ポイント: ${result.data.cost}G`);
            
            // 成功したらIDを更新して、画面を再描画（リロードなしで即座に色が変わる）
            currentFavoriteId = playerId;
            currentFavoriteName = playerName;
            loadPlayers(); 
        }
    } catch (error) {
        alert("エラー: " + error.message);
    }
}

// 3. 初期化とユーザー情報の取得
firebase.auth().onAuthStateChanged(async (user) => {
    if (user) {
        try {
            // Firestoreから現在のユーザーデータを取得して、今の最推しIDを把握する
            const doc = await firebase.firestore().collection("users").doc(user.uid).get();
            if (doc.exists && doc.data().mostFavoriteId) {
                currentFavoriteId = doc.data().mostFavoriteId;
                currentFavoriteName = doc.data().mostFavoriteName || null;
            }
        } catch (error) {
            console.error("ユーザー情報の取得エラー:", error);
        }
        
        // データの取得が終わってから選手一覧を描画する
        loadPlayers();
    } else {
        document.getElementById('player-list').innerHTML = '<p class="empty-note">ログインしてください。</p>';
    }
});