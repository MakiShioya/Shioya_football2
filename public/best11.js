const container = document.getElementById('formation-nodes');
const select = document.getElementById('edition-select');
let currentWeeklyData = []; 
let NAME_TO_ID_MAP = {}; // 名前からIDを引くための辞書
const PLAYER_FULLS = new Set(); // 選手別ページのある選手（辞書のフルネーム）
// 最推しかどうか（auth.js の共通の判定。フルネームで比べる）
var isFav = (key, full) => (window.isFavoritePlayer ? window.isFavoritePlayer(key, full) : (!!key && key === window.currentFavoriteId));

// 評点の段階（色は best11.html の rank-*。2026-12-17 作り直しで19色に）
function getRankClass(score, isDummy) {
    if (isDummy) return 'rank-low';
    if (score >= 10) return 'rank-10';
    if (score >= 9)  return 'rank-9';
    if (score >= 8)  return 'rank-8';
    if (score >= 7)  return 'rank-7';
    if (score >= 6)  return 'rank-6';
    return 'rank-low';
}

async function loadBest11(targetFile = null) {
    const listContainer = document.getElementById('best11-list');
    try {
        const indexRes = await fetch('https://football.shioya-soft.com/data/best11/best11_index.json');
        const indexData = await indexRes.json();
        const reversedIndex = [...indexData].reverse();

        if (select.innerHTML.includes('読み込み中...') || select.options.length === 0) {
            select.innerHTML = reversedIndex.map(i => `<option value="${i.file}">${i.label}</option>`).join('');
            select.onchange = (e) => loadBest11(e.target.value);
        }

        const baseFile = targetFile || reversedIndex[0].file;
        
        const [confirmedRes, rawRes] = await Promise.all([
            fetch(`https://football.shioya-soft.com/data/best11/Confirmed_${baseFile}`),
            fetch(`https://football.shioya-soft.com/data/best11/${baseFile}`)
        ]);

        const data = await confirmedRes.json();
        const rawPlayersObj = await rawRes.json();
        
        const starterNames = data.list.map(s => s.name);
        const subMembers = (rawPlayersObj.list || [])
            .filter(p => !starterNames.includes(p.name) && !p.isDummy)
            .sort((a, b) => (b.baseScore || b.finalScore) - (a.baseScore || a.finalScore))
            .slice(0, 7);

        currentWeeklyData = [...data.list, ...subMembers];

        // 今週いちばん評価の高い選手（スタメン・控えの全員から。同点なら全員）に星の印を付ける（2026-12-17〜）
        const shownScore = (p, isSub) => p.isDummy ? 0 : (isSub ? (p.baseScore || p.finalScore || 0) : (p.finalScore || 0)) * (p.suit || 1.0);
        const topScore = Math.max(0, ...data.list.map(p => shownScore(p, false)), ...subMembers.map(p => shownScore(p, true)));
        const isTop = (p, isSub) => topScore > 0 && Math.abs(shownScore(p, isSub) - topScore) < 1e-9;
        const TOP_STAR = '<span class="top-star" title="今週の最高評価" aria-label="今週の最高評価">★</span>';

        // 1. ピッチ（スタメン）の描画
        // 2行目は best11.html に最初からある（高さを変えない＝がたつかない。2026-12-18）
        const fEl = document.getElementById('b11-formation');
        if (fEl) fEl.textContent = `フォーメーション ${data.formation}`;
        container.innerHTML = data.list.map((p, index) => {
            const score = p.finalScore || 0;
            const displayScore = p.isDummy ? 0 : score * (p.suit || 1.0);
            const ratingDisplay = p.isDummy ? "-" : displayScore.toFixed(1);
            const rankClass = getRankClass(displayScore, p.isDummy);

            // ★ 最推し判定
            const playerId = NAME_TO_ID_MAP[p.name];
            const isFavorite = isFav(playerId, p.name);
            const shineClass = isFavorite ? 'favorite-shine' : '';

            return `
                <div class="player-node ${shineClass}" style="top: ${p.top}%; left: ${p.left}%;" onclick="showPlayerDetail(${index})">
                    ${isTop(p, false) ? TOP_STAR : ''}<div class="rating-icon ${rankClass}">${ratingDisplay}</div>
                    <div class="player-name-label">${p.name}</div>
                </div>
            `;
        }).join('');

        // 2. 控え選手リストの描画
        if (subMembers.length > 0) {
            listContainer.innerHTML = `
                <div class="sub-members-section">
                    <h2 class="sub-members-title">控え選手（ベンチ入り）</h2>
                    <div class="sub-list">
                        ${subMembers.map((m, i) => {
                            const score = m.baseScore || m.finalScore || 0;
                            const displayScore = score * (m.suit || 1.0);
                            const rankClass = getRankClass(displayScore, false);
                            const globalIndex = data.list.length + i;
                            
                            // ★ 控え選手ループ内でも判定を行う
                            const playerId = NAME_TO_ID_MAP[m.name];
                            const isFavoriteSub = isFav(playerId, m.name);
                            
                            return `
                                <div class="sub-item ${isFavoriteSub ? 'favorite-shine' : ''}" onclick="showPlayerDetail(${globalIndex})">
                                    ${isTop(m, true) ? TOP_STAR : ''}<span class="player-name">${m.name}</span><span class="sub-rating ${rankClass}">${displayScore.toFixed(1)}</span>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else {
            listContainer.innerHTML = '';
        }

    } catch (error) {
        console.error("表示エラー:", error);
        container.innerHTML = '<p class="empty-note">データ集計中です。</p>';
        listContainer.innerHTML = ''; 
    } finally {
        if (window.shioyaReady) window.shioyaReady(); // アプリのロード画面を閉じる（theme.js）
    }
}

// 詳細ポップアップ、閉じる処理などは変更なし
function showPlayerDetail(index) {
    const p = currentWeeklyData[index];
    if (!p || p.isDummy) return;
    const modal = document.getElementById('playerDetailModal');
    const content = document.getElementById('player-detail-body');
    const score = p.finalScore || p.baseScore || 0;
    const suitVal = p.suit || 1.0;
    const leagueMult = (score / p.originalRating).toFixed(2);
    const totalEval = (score * suitVal).toFixed(1);
    content.innerHTML = `
        <div class="detail-header">
            <div class="detail-name">${p.name}</div>
            <div class="detail-label">総合評価点</div>
            <div class="total-score-box">${totalEval}</div>
        </div>
        <table class="score-table">
            <tr><th>元の評価点</th><td>${p.originalRating.toFixed(2)}</td></tr>
            <tr><th>リーグ係数</th><td>× ${leagueMult}</td></tr>
            <tr><th>ポジション係数</th><td>× ${suitVal.toFixed(2)}</td></tr>
        </table>
        ${PLAYER_FULLS.has(p.name)
            ? `<a class="btn-main detail-link" href="/player/${encodeURIComponent(p.name)}/">選手のページへ（日程・成績）</a>` : ''}
    `;
    modal.style.display = 'flex';
}

function closePlayerDetailModal() {
    document.getElementById('playerDetailModal').style.display = 'none';
}

// --- ここから差し替え ---
window.addEventListener('DOMContentLoaded', async () => {
    try {
        const cacheBuster = new Date().getTime();
        const res = await fetch(`https://football.shioya-soft.com/japanese_players.json?t=${cacheBuster}`);
        if (res.ok) {
            const rawData = await res.json();
            for (const team in rawData) {
                for (const [id, pInfo] of Object.entries(rawData[team])) {
                    NAME_TO_ID_MAP[pInfo.full] = id;
                    PLAYER_FULLS.add(pInfo.full);
                    NAME_TO_ID_MAP[pInfo.short] = id;
                }
            }
        }
    } catch (e) {
        console.error("選手辞書の読み込みに失敗しました", e);
    }
    
    // ログインの確認を待たずに表示し、ログイン中なら最推しが分かったあとに描き直す（選んでいる号はそのまま）
    await loadBest11();
    firebase.auth().onAuthStateChanged((user) => {
        // auth.js の処理（FirestoreからのID取得）が終わるのを少しだけ待つ
        if (user) setTimeout(() => loadBest11(select.value || null), 500);
    });
});
// --- ここまで ---
// ヘルプモーダルを開く処理
function openHelpModal() {
    const modal = document.getElementById('helpModal');
    if (modal) modal.style.display = 'flex';
}

// ヘルプモーダルを閉じる処理
function closeHelpModal() {
    const modal = document.getElementById('helpModal');
    if (modal) modal.style.display = 'none';
}
