// アプリ全体でデータを保持するための変数
let allStats = [];      
let currentStats = [];  
let sortCol = 'goals';  
let sortAsc = false;    
let NAME_TO_ID_MAP = {}; // 名前からIDを引くための辞書を追加
// 選手ごとの日本語のクラブ名・いまのリーグ（generate_player_pages.js が毎朝書く players_index.json。2026-12-18〜）
// season_stats.json のリーグは途中で移籍した選手で前のクラブのリーグになることがあり、2部などは OTHER のため、表示と絞り込みはこちらを使う
let PLAYER_INFO = {};
// 最推しかどうか（auth.js の共通の判定。フルネームで比べる）
var isFav = (key, full) => (window.isFavoritePlayer ? window.isFavoritePlayer(key, full) : (!!key && key === window.currentFavoriteId));

// 1. 初回読み込み処理
const FLAG_OF = {}; // 国旗を付ける選手（今は別の国の代表に入っている選手だけ。選手辞書の flag）
const flagName = name => (FLAG_OF[name] ? FLAG_OF[name] + ' ' : '') + name;
async function loadDashboard() {
    try {
        // 選手名簿（辞書）を先に読み込む
        const cacheBuster = new Date().getTime();
        const resDict = await fetch(`https://football.shioya-soft.com/japanese_players.json?t=${cacheBuster}`);
        if (resDict.ok) {
            const rawDict = await resDict.json();
            for (const team in rawDict) {
                for (const [id, pInfo] of Object.entries(rawDict[team])) {
                    if (pInfo.flag) FLAG_OF[pInfo.full] = pInfo.flag;
                    NAME_TO_ID_MAP[pInfo.full] = id;
                    NAME_TO_ID_MAP[pInfo.short] = id;
                }
            }
        }

        try {
            const resIdx = await fetch(`https://football.shioya-soft.com/data/players_index.json?t=${cacheBuster}`);
            if (resIdx.ok) {
                const idx = await resIdx.json();
                const lgName = {};
                (idx.leagues || []).forEach(([code, name]) => { lgName[code] = name; });
                (idx.players || []).forEach(p => { PLAYER_INFO[p.full] = { teamJP: p.teamJP, lg: p.lg, lgName: lgName[p.lg] || '' }; });
            }
        } catch (e) { /* 読めなければ、season_stats.json の英語の名前のまま */ }
        const response = await fetch('https://football.shioya-soft.com/data/season/season_stats.json');
        if (!response.ok) throw new Error('データが見つかりません');
        
        const data = await response.json();
        allStats = data.players || [];
        currentStats = [...allStats]; 

        setupFilters();
        renderDashboard();
    } catch (error) {
        console.error(error);
        document.getElementById('leaders-container').innerHTML = 
            '<p class="empty-note">データがありません。</p>';
    } finally {
        if (window.shioyaReady) window.shioyaReady(); // アプリのロード画面を閉じる（theme.js）
    }
}

// 2. リーグ絞り込みボタンの設定（変更なし）
function setupFilters() {
    const buttons = document.querySelectorAll('.filter-btn');
    buttons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            buttons.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            const targetLeague = e.target.getAttribute('data-league');
            if (targetLeague === 'ALL') {
                currentStats = [...allStats];
            } else {
                currentStats = allStats.filter(p => leagueOf(p) === targetLeague);
            }
            renderDashboard();
        });
    });
}

// 選手のいまのリーグ（記号）と、画面に出す「クラブ・リーグ」
const leagueOf = p => (PLAYER_INFO[p.name] && PLAYER_INFO[p.name].lg) || p.leagueCode;
const clubOf = p => {
    const i = PLAYER_INFO[p.name];
    if (i) return [i.teamJP, i.lgName].filter(Boolean).join('・');
    return (window.TEAM_NAMES_JA && TEAM_NAMES_JA[p.team]) || p.team;
};

// 3. 画面全体の再描画（変更なし）
function renderDashboard() {
    renderLeaders();
    sortData(sortCol, true); 
}

// 4. リーダーボードの描画（最推し判定を追加）
function renderLeaders() {
    const container = document.getElementById('leaders-container');
    if (currentStats.length === 0) {
        container.innerHTML = '<p class="empty-note">所属選手が見つかりません。</p>';
        return;
    }

    const topScorer = currentStats.reduce((max, p) => parseInt(p.goals) > parseInt(max.goals) ? p : max, currentStats[0]);
    const topAssist = currentStats.reduce((max, p) => parseInt(p.assists) > parseInt(max.assists) ? p : max, currentStats[0]);
    const topRating = currentStats.reduce((max, p) => parseFloat(p.rating) > parseFloat(max.rating) ? p : max, currentStats[0]);
    const topMinutes = currentStats.reduce((max, p) => parseInt(p.minutes) > parseInt(max.minutes) ? p : max, currentStats[0]);

    // 判定用関数
    const getShineClass = (name) => {
        const pId = NAME_TO_ID_MAP[name];
        return isFav(pId, name) ? 'favorite-shine' : '';
    };

    // 2026-12-17 作り直し：箱（カード）と絵文字をやめ、1行ずつ線で区切る
    const row = (title, p, stat, unit) => `
        <div class="leader-row ${getShineClass(p.name)}">
            <div class="leader-title">${title}</div>
            <div class="leader-main">
                <span class="leader-name player-name">${flagName(p.name)}</span>
                <span class="leader-sub">${clubOf(p)}</span>
            </div>
            <div class="leader-stat">${stat}${unit ? `<span class="leader-unit">${unit}</span>` : ''}</div>
        </div>`;

    container.innerHTML =
        row('得点王', topScorer, topScorer.goals, '得点') +
        row('アシスト王', topAssist, topAssist.assists, 'アシスト') +
        row('MVP（平均評点）', topRating, topRating.rating, '') +
        row('鉄人（出場時間）', topMinutes, topMinutes.minutes, '分');
}

// 5. テーブルのソート機能（変更なし）
window.sortData = function(column, keepDirection = false) {
    if (!keepDirection) {
        if (sortCol === column) {
            sortAsc = !sortAsc;
        } else {
            sortCol = column;
            sortAsc = false;
        }
    }
    currentStats.sort((a, b) => {
        let valA = a[column];
        let valB = b[column];
        if (column === 'rating') {
            valA = parseFloat(valA);
            valB = parseFloat(valB);
        } else if (['goals', 'assists', 'minutes'].includes(column)) {
            valA = parseInt(valA);
            valB = parseInt(valB);
        }
        if (valA < valB) return sortAsc ? -1 : 1;
        if (valA > valB) return sortAsc ? 1 : -1;
        return 0;
    });
    renderTable();
    markSortColumn();
};

// 並べ替えている列に印（▼ 多い順・▲ 少ない順）。2026-12-17
function markSortColumn() {
    document.querySelectorAll('.stats-table th[data-col]').forEach(th => {
        const on = th.getAttribute('data-col') === sortCol;
        th.classList.toggle('sorted', on);
        const mark = th.querySelector('.sort-mark');
        if (mark) mark.textContent = on ? (sortAsc ? '▲' : '▼') : '';
    });
}

// 6. テーブルの描画（行の最推し判定を追加）
// 6. テーブルの描画（dashboard.js の下の方）
function renderTable() {
    const tbody = document.getElementById('stats-tbody');
    if (currentStats.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-note">データがありません。</td></tr>';
        return;
    }

    tbody.innerHTML = currentStats.map(p => {
        const pId = NAME_TO_ID_MAP[p.name];
        const isFavRow = isFav(pId, p.name);
        
        // テーブル行専用のクラス（色と線は common.css の .favorite-row）
        const rowClass = isFavRow ? 'favorite-row' : '';

        return `
            <tr class="${rowClass}">
                <td class="player-cell">
                    ${flagName(p.name)}
                    <div class="team-league">${clubOf(p)}</div>
                </td>
                <td class="num-strong">${p.goals}</td>
                <td class="num-strong">${p.assists}</td>
                <td>${p.rating}</td>
                <td>${p.minutes}</td>
            </tr>
        `;
    }).join('');
}

// 起動処理（Auth監視を入れてタイミングを合わせる）
window.addEventListener('DOMContentLoaded', () => {
    firebase.auth().onAuthStateChanged((user) => {
        // IDが確定するのを待ってからロード開始
        setTimeout(() => {
            loadDashboard();
        }, 500);
    });
});