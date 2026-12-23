// check_font_chars.js
// 軽量化したフォント（public/font/shioya-hand.woff2）に入っていない文字が、サイトに出ていないかを調べる。
// 毎朝 local_update.sh が呼び、結果を cron_update.log に1行書く。見つかっても処理は止めない。
//
// 警告の対象：元の瀬戸フォントには有るのに、軽量版に無い文字（＝作り直せば瀬戸フォントで出せる字）。
// 元の瀬戸フォントにも無い字（特殊な漢字・国旗の絵文字など）は、作り直しても変わらないので数えない。
// 警告が出たら、docs/worklog.md「2026-12-16 表示の改善」の手順でフォントを作り直し、
// tools/font_chars/subset.txt も作り直す。

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const subset = new Set(fs.readFileSync(path.join(ROOT, 'tools', 'font_chars', 'subset.txt'), 'utf8'));
const original = new Set(fs.readFileSync(path.join(ROOT, 'tools', 'font_chars', 'original.txt'), 'utf8'));

const found = new Map(); // 文字 → 最初に見つかった場所

function scanText(text, where) {
    for (const ch of text) {
        if (ch.codePointAt(0) < 0x20) continue;
        if (subset.has(ch) || !original.has(ch)) continue;
        if (!found.has(ch)) found.set(ch, where);
    }
}

function scanFile(file) {
    try {
        let text = fs.readFileSync(file, 'utf8');
        // HTML の構造化データ（JSON-LD）は画面に出ないので調べない（会場名などに特殊な文字が入る）
        if (file.endsWith('.html')) text = text.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
        // 配信サービスの動画の題名（yt-title）は端末の字で出すので調べない（2026-12-17〜）
        if (file.endsWith('.html')) text = text.replace(/<span class="yt-title">[\s\S]*?<\/span>/g, '');
        scanText(text, path.relative(ROOT, file));
    } catch (e) { /* 読めないファイルは飛ばす */ }
}

function walk(dir, exts) {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) walk(full, exts);
        else if (exts.some(e => name.endsWith(e))) scanFile(full);
    }
}

// 1. ページとプログラム（public 直下、選手・リーグ別ページ。アーカイブは過去分で変わらないので除く）
for (const name of fs.readdirSync(PUBLIC_DIR)) {
    if (name === 'team_names.js') continue; // 左側（API の表記）は画面に出ないので、下で日本語の側だけ調べる
    if (/\.(html|js|css)$/.test(name)) scanFile(path.join(PUBLIC_DIR, name));
}
walk(path.join(PUBLIC_DIR, 'player'), ['.html']);
walk(path.join(PUBLIC_DIR, 'league'), ['.html']);
walk(path.join(PUBLIC_DIR, 'schedule'), ['.html']);
walk(path.join(PUBLIC_DIR, 'team'), ['.html']);
walk(path.join(PUBLIC_DIR, 'watch'), ['.html']);
walk(path.join(PUBLIC_DIR, 'about'), ['.html']);
walk(path.join(PUBLIC_DIR, 'ranking'), ['.html']);
walk(path.join(PUBLIC_DIR, 'europe'), ['.html']);
walk(path.join(PUBLIC_DIR, 'standings'), ['.html']);
walk(path.join(PUBLIC_DIR, 'results'), ['.html']);

// チーム名・大会名の表は、画面に出る日本語の側だけ
const { TEAM_NAMES_JA, COMPETITION_LABELS } = require('./public/team_names.js');
scanText(Object.values(TEAM_NAMES_JA).join('') + Object.values(COMPETITION_LABELS).map(c => c.jp).join(''), 'public/team_names.js');

// 2. 手で編集するデータ
// 選手辞書は、名前（値）だけ。左側のチーム名（API の表記。FK Košice など）は画面に出ない
for (const team of Object.values(JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'japanese_players.json'), 'utf8')))) for (const v of Object.values(team)) scanText(`${v.full}${v.short}`, 'public/japanese_players.json');
scanFile(path.join(PUBLIC_DIR, 'data', 'transfers.json'));

// 3. 画面にそのまま出る API の名前（日本人選手のいるチームの試合のチーム名・大会名。直近の試合ファイル）
const dict = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'japanese_players.json'), 'utf8'));
const matchesDir = path.join(PUBLIC_DIR, 'data', 'matches');
const recent = fs.readdirSync(matchesDir).filter(f => /^matches_\d{8}\.json$/.test(f)).sort().slice(-3);
for (const f of recent) {
    try {
        for (const m of JSON.parse(fs.readFileSync(path.join(matchesDir, f), 'utf8')).response?.matches || []) {
            if (!dict[m.homeTeam.name] && !dict[m.awayTeam.name]) continue;
            scanText([TEAM_NAMES_JA[m.homeTeam.name] || m.homeTeam.name, TEAM_NAMES_JA[m.awayTeam.name] || m.awayTeam.name, (COMPETITION_LABELS[m.competition?.name] || {}).jp || m.competition?.name || ''].join(' '), `data/matches/${f}`);
        }
    } catch (e) { /* 読めないファイルは飛ばす */ }
}

if (found.size === 0) {
    console.log('[Font] 軽量フォントに無い文字は見つかりませんでした。');
} else {
    const list = [...found].slice(0, 20).map(([ch, where]) => `${ch}（${where}）`).join('、');
    console.log(`[Font][Warn] 軽量フォントに無い文字が ${found.size} 字あります：${list}`);
    console.log('[Font][Warn] フォントの作り直し手順は docs/worklog.md「2026-12-16 表示の改善」を参照してください。');
}
