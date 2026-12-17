let appTransferData = [];
const APP_PLAYER_FULLS = new Set();

// 5大リーグの定義
const BIG_FIVE_LEAGUES = ["プレミア", "ラ・リーガ", "ブンデス", "セリエA", "リーグアン"];

document.addEventListener('DOMContentLoaded', async () => {
    const isApp = window.Capacitor !== undefined || window.location.protocol === 'file:';

    if (isApp) {
        // ① iOSアプリ環境
        await loadTransferDataForApp();
        
        document.getElementById('status-filter').addEventListener('change', renderTransfersForApp);
        document.getElementById('league-filter').addEventListener('change', renderTransfersForApp);
        document.getElementById('player-search').addEventListener('input', renderTransfersForApp);
        document.getElementById('sort-order').addEventListener('change', renderTransfersForApp);
    } else {
        // ② Web環境
        document.getElementById('status-filter').addEventListener('change', filterAndSortWebCards);
        document.getElementById('league-filter').addEventListener('change', filterAndSortWebCards);
        document.getElementById('player-search').addEventListener('input', filterAndSortWebCards);
        document.getElementById('sort-order').addEventListener('change', filterAndSortWebCards);
        
        filterAndSortWebCards();
    }
});

// iOSアプリ用：データをインターネットから取得
async function loadTransferDataForApp() {
    try {
        const [response, dictRes] = await Promise.all([
            fetch('https://football.shioya-soft.com/data/transfers.json'),
            fetch(`https://football.shioya-soft.com/japanese_players.json?t=${Date.now()}`).catch(() => null)
        ]);
        const data = await response.json();
        appTransferData = data.transfers || [];
        // 選手別ページのある選手（辞書の選手）は名前をリンクに（Web版 generate_web_transfer.js と同じ。2026-12-18〜 アプリでも）
        try {
            const dict = dictRes && dictRes.ok ? await dictRes.json() : {};
            for (const team of Object.values(dict)) for (const p of Object.values(team)) APP_PLAYER_FULLS.add(p.full);
        } catch (e) { /* 辞書が読めなければ、リンクを付けないだけ */ }
        renderTransfersForApp();
    } catch (error) {
        console.error("移籍データの取得に失敗しました:", error);
        document.getElementById('transfer-list').innerHTML = '<p class="empty-note is-error">データの読み込みに失敗しました。</p>';
    } finally {
        if (window.shioyaReady) window.shioyaReady(); // アプリのロード画面を閉じる（theme.js）
    }
}

// iOSアプリ用：動的レンダリング
function renderTransfersForApp() {
    const container = document.getElementById('transfer-list');
    const statusFilter = document.getElementById('status-filter').value;
    const leagueFilter = document.getElementById('league-filter').value;
    const searchQuery = document.getElementById('player-search').value.trim().toLowerCase();
    const sortOrder = document.getElementById('sort-order').value;

    let filtered = appTransferData.filter(data => {
        if (statusFilter !== "all" && data.status !== statusFilter) return false;
        
        // リーグ絞り込み（5大リーグ判定対応）
        if (leagueFilter !== "all") {
            if (leagueFilter === "5大リーグ") {
                const hasBigFive = data.clubs.some(club => BIG_FIVE_LEAGUES.includes(club.league));
                if (!hasBigFive) return false;
            } else {
                const hasTargetLeague = data.clubs.some(club => club.league === leagueFilter);
                if (!hasTargetLeague) return false;
            }
        }

        if (searchQuery !== "" && !data.player.toLowerCase().includes(searchQuery)) return false;
        return true;
    });

    filtered.sort((a, b) => {
        const timeA = new Date(a.lastUpdated).getTime();
        const timeB = new Date(b.lastUpdated).getTime();
        return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });

    if (filtered.length === 0) {
        container.innerHTML = '<p class="empty-note">該当する移籍情報はありません。</p>';
        return;
    }

    container.innerHTML = filtered.map(data => transferCardHtml(data)).join('');
}

// 移籍1件の HTML（generate_web_transfer.js の Web版と同じ形。2026-12-17 作り直し：箱をやめ、線で区切る）
function transferCardHtml(data) {
    const badgeClass = data.status === "確定" ? "badge-confirmed" : "badge-rumor";
    const clubsHtml = data.clubs.map(club =>
        `<li class="club-item">→ ${club.name}${club.league ? `<span class="club-league">${club.league}</span>` : ''}</li>`
    ).join('');
    const commentHtml = data.comment ? `<div class="transfer-comment">${data.comment}</div>` : '';
    return `
            <div class="transfer-card">
                <div class="card-header">
                    <span class="player-name">${APP_PLAYER_FULLS.has(data.player) ? `<a href="player/${encodeURIComponent(data.player)}/">${data.player}</a>` : data.player}</span>
                    <span class="status-badge ${badgeClass}">${data.status}</span>
                    <span class="update-time">更新 ${data.lastUpdated}</span>
                </div>
                <ul class="club-list">${clubsHtml}</ul>
                ${commentHtml}
            </div>`;
}

// Web環境用：カードの絞り込み・検索・並び替え制御
function filterAndSortWebCards() {
    const statusFilter = document.getElementById('status-filter').value;
    const leagueFilter = document.getElementById('league-filter').value;
    const searchQuery = document.getElementById('player-search').value.trim().toLowerCase();
    const sortOrder = document.getElementById('sort-order').value;
    
    const container = document.getElementById('transfer-list');
    const cards = Array.from(document.querySelectorAll('.transfer-card'));
    
    let visibleCount = 0;

    cards.forEach(card => {
        const cardStatus = card.getAttribute('data-status');
        const cardLeagues = card.getAttribute('data-leagues') ? card.getAttribute('data-leagues').split(',') : [];
        const cardPlayer = card.getAttribute('data-player') ? card.getAttribute('data-player').toLowerCase() : '';

        const matchStatus = (statusFilter === "all" || cardStatus === statusFilter);
        
        // 5大リーグ対応のWeb版判定
        let matchLeague = false;
        if (leagueFilter === "all") {
            matchLeague = true;
        } else if (leagueFilter === "5大リーグ") {
            matchLeague = cardLeagues.some(l => BIG_FIVE_LEAGUES.includes(l));
        } else {
            matchLeague = cardLeagues.includes(leagueFilter);
        }

        const matchSearch = (searchQuery === "" || cardPlayer.includes(searchQuery));

        if (matchStatus && matchLeague && matchSearch) {
            card.style.display = 'block';
            visibleCount++;
        } else {
            card.style.display = 'none';
        }
    });

    cards.sort((a, b) => {
        const timeA = new Date(a.getAttribute('data-time')).getTime();
        const timeB = new Date(b.getAttribute('data-time')).getTime();
        return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });

    cards.forEach(card => container.appendChild(card));

    let noMatchMessage = document.getElementById('web-no-match-message');
    if (visibleCount === 0) {
        if (!noMatchMessage) {
            noMatchMessage = document.createElement('p');
            noMatchMessage.id = 'web-no-match-message';
            noMatchMessage.className = 'empty-note';
            noMatchMessage.innerText = '該当する移籍情報はありません。';
            container.appendChild(noMatchMessage);
        } else {
            noMatchMessage.style.display = 'block';
            container.appendChild(noMatchMessage);
        }
    } else if (noMatchMessage) {
        noMatchMessage.style.display = 'none';
    }
}