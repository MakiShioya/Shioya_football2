// archive_quality.js
// 日別アーカイブ（public/archive/YYYYMMDD/）のうち、中身の薄い日を検索に出さないための共通処理。
// 「薄い日」＝その日の日本人選手が1人も出場していない（全員0分）日。
// generate_archive.js が最後に applyArchiveRobots() を呼ぶ。単独でも次のように実行できる：
//   node -e "require('./archive_quality').applyArchiveRobots()"

const fs = require('fs');
const path = require('path');

const BASE_DIR = path.join(__dirname, 'public');
const MATCHES_DIR = path.join(BASE_DIR, 'data', 'matches');
const ARCHIVE_DIR = path.join(BASE_DIR, 'archive');
const SITEMAP_PATH = path.join(BASE_DIR, 'sitemap.xml');

function isThinArchiveDay(stats) {
    return !(stats || []).some(s => parseInt(s.minutes || 0) > 0);
}

function isThinDate(dateStr) {
    const p = path.join(MATCHES_DIR, `stats_${dateStr}.json`);
    if (!fs.existsSync(p)) return true;
    try { return isThinArchiveDay(JSON.parse(fs.readFileSync(p, 'utf8')).stats); } catch (e) { return false; }
}

// 既存の日別ページの robots を付け直し、薄い日をサイトマップから外す。何度実行しても同じ結果になる
function applyArchiveRobots() {
    const thin = new Set();
    let changed = 0;
    for (const d of fs.readdirSync(ARCHIVE_DIR)) {
        if (!/^\d{8}$/.test(d)) continue;
        const file = path.join(ARCHIVE_DIR, d, 'index.html');
        if (!fs.existsSync(file)) continue;
        const isThin = isThinDate(d);
        if (isThin) thin.add(d);
        const html = fs.readFileSync(file, 'utf8');
        const next = html.replace(/<meta name="robots" content="[^"]*">/, `<meta name="robots" content="${isThin ? 'noindex, follow' : 'index, follow'}">`);
        if (next !== html) { fs.writeFileSync(file, next, 'utf8'); changed++; }
    }

    if (fs.existsSync(SITEMAP_PATH)) {
        const xml = fs.readFileSync(SITEMAP_PATH, 'utf8');
        const next = xml.replace(/\s*<url>\s*<loc>https:\/\/football\.shioya-soft\.com\/archive\/(\d{8})\/index\.html<\/loc>[\s\S]*?<\/url>/g,
            (block, d) => thin.has(d) ? '' : block);
        if (next !== xml) fs.writeFileSync(SITEMAP_PATH, next, 'utf8');
    }

    console.log(`[Archive] 出場者のいない日 ${thin.size} 件を noindex に（書き換え ${changed} 件）、サイトマップからも外しました。`);
    return thin;
}

module.exports = { isThinArchiveDay, isThinDate, applyArchiveRobots };
