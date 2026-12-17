const fs = require('fs');
const path = require('path');

const transfersPath = path.join(__dirname, 'public', 'data', 'transfers.json');
const transferHtmlPath = path.join(__dirname, 'public', 'transfer.html');
const outputPath = path.join(__dirname, 'public', 'transfer_web.html');

if (!fs.existsSync(transfersPath) || !fs.existsSync(transferHtmlPath)) {
    console.log(`[SEO] 必要なファイルがないため、transfer_web.html の生成をスキップします。`);
    process.exit(0);
}

const transferData = JSON.parse(fs.readFileSync(transfersPath, 'utf8')).transfers || [];

let transferHtml = '';
if (transferData.length === 0) {
    transferHtml = '<p class="empty-note">該当する移籍情報はありません。</p>';
} else {
    // 移籍1件の HTML（transfer.js の transferCardHtml と同じ形。絞り込み用の data-* を付ける。2026-12-17 作り直し：箱をやめ、線で区切る）
    transferHtml = transferData.map(data => {
        const badgeClass = data.status === "確定" ? "badge-confirmed" : "badge-rumor";
        const clubsHtml = data.clubs.map(club =>
            `<li class="club-item">→ ${club.name}${club.league ? `<span class="club-league">${club.league}</span>` : ''}</li>`
        ).join('');
        const leaguesAttr = data.clubs.map(c => c.league).join(',');
        const commentHtml = data.comment ? `<div class="transfer-comment">${data.comment}</div>` : '';

        return `
            <div class="transfer-card" data-status="${data.status}" data-leagues="${leaguesAttr}" data-time="${data.lastUpdated}" data-player="${data.player}">
                <div class="card-header">
                    <span class="player-name">🇯🇵 ${data.player}</span>
                    <span class="status-badge ${badgeClass}">${data.status}</span>
                    <span class="update-time">更新 ${data.lastUpdated}</span>
                </div>
                <ul class="club-list">${clubsHtml}</ul>
                ${commentHtml}
            </div>`;
    }).join('\n');
}

let baseHtml = fs.readFileSync(transferHtmlPath, 'utf8');
const regex = /(<main id="transfer-list">)[\s\S]*?(<\/main>)/i;
baseHtml = baseHtml.replace(regex, `$1\n${transferHtml}\n$2`);

fs.writeFileSync(outputPath, baseHtml, 'utf8');
console.log(`[SEO] Web版専用の transfer_web.html を同じ階層に生成しました。`);
