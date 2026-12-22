// tools/build_app_bundle.js：アプリ（iOS・Android）に入れる Web のファイルを、要る物だけにする（2026-12-18〜）
// `npx cap copy ios` / `npx cap sync ios` の後に自動で動く（package.json の capacitor:copy:after / capacitor:sync:after）。
// 対象は ios/App/App/public（Capacitor が public から写した物。git 管理外）。public そのものは触らない。
//
// アプリは「開くたびに本番からデータを読む画面」（APP_PAGES）だけを持ち、ほかのページ（順位表・選手別など）は
// page.html が本番から取ってくる（2026-12-18 やり方B）。試合のデータも本番から読む。
// なので、過去の試合のデータ・自動で作るページ・使っていないフォントなどはアプリに入れない（前は 96MB あった）。
// 残した画面が読むファイルが全部そろっているかも確かめ、欠けていたら止める。
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const platform = process.env.CAPACITOR_PLATFORM_NAME;
// iOS と Android のどちらに写したか（2026-12-23〜 Android も）。手で動かすときは node tools/build_app_bundle.js android
const target = process.argv[2] || platform || 'ios';
const DIRS = { ios: ['ios', 'App', 'App', 'public'], android: ['android', 'app', 'src', 'main', 'assets', 'public'] };
if (!DIRS[target]) process.exit(0);
const ROOT = path.join(__dirname, '..', ...DIRS[target]);
if (!fs.existsSync(ROOT)) { console.error(`[app-bundle] ${DIRS[target].join('/')} がありません`); process.exit(1); }

// 残す物（public からの住所）。フォルダは中身ごと
const KEEP = [
    // 画面
    'index.html', 'performance.html', 'best11.html', 'transfer.html', 'dashboard.html', 'mypage.html', 'shop.html', 'players.html', 'page.html',
    // 画面の JS・CSS
    'theme.js', 'common.css', 'app.js', 'auth.js', 'match_card.js', 'team_names.js', 'best11.js', 'formations.js', 'player_master.js',
    'dashboard.js', 'performance.js', 'transfer.js', 'players.js', 'ga.js', 'engage.js',
    // 字（分割した軽いフォントだけ）と、そのライセンス
    'font/split', 'font/OFL.txt',
    // ショップの絵（下で小さくする）
    'img',
    // 試合のカードを押したときの順位表の行き先（match_card.js がアプリの中から読む）
    'data/standings/links.json',
    // 小さいアイコン類（index.html の head が指す）
    'favicon.ico', 'favicon-192.png', 'apple-touch-icon.png', 'manifest.webmanifest',
    // Capacitor の設定（cap copy が書く）
    'cordova.js', 'cordova_plugins.js'
];
const keepSet = new Set(KEEP);
const isKept = rel => keepSet.has(rel) || KEEP.some(k => rel.startsWith(k + '/'));
const isAncestorOfKept = rel => KEEP.some(k => k.startsWith(rel + '/'));

const before = sizeOf(ROOT);
let removed = 0;
function prune(dir, rel) {
    for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name), r = rel ? rel + '/' + name : name;
        const st = fs.lstatSync(full);
        if (isKept(r)) continue;
        if (st.isDirectory() && isAncestorOfKept(r)) { prune(full, r); continue; }
        fs.rmSync(full, { recursive: true, force: true });
        removed++;
    }
}
prune(ROOT, '');

// ショップの絵：画面では小さく出すだけなので 256px に（元は 1024px・約1MB）
const imgDir = path.join(ROOT, 'img');
if (fs.existsSync(imgDir)) {
    for (const f of fs.readdirSync(imgDir).filter(f => /\.png$/i.test(f))) {
        try { execFileSync('sips', ['-Z', '256', path.join(imgDir, f)], { stdio: 'ignore' }); } catch (e) { /* sips が無ければそのまま */ }
    }
}

// 確かめ：残した画面と CSS が読むアプリの中のファイルが、全部あるか
const missing = [];
const exists = p => fs.existsSync(path.join(ROOT, p.replace(/^\//, '').split(/[?#]/)[0]));
for (const page of KEEP.filter(k => k.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    const refs = [...html.matchAll(/<(?:script|img)[^>]+src="([^"]+)"|<link[^>]+href="([^"]+)"/g)].map(m => m[1] || m[2]);
    for (const ref of refs) {
        if (/^(https?:)?\/\//.test(ref) || ref.includes("'")) continue; // 外のサイト・JS の中で組み立てる住所
        if (!exists(ref)) missing.push(`${page} → ${ref}`);
    }
}
const css = fs.readFileSync(path.join(ROOT, 'common.css'), 'utf8');
for (const m of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) if (!/^(data:|https?:)/.test(m[1]) && !exists(m[1])) missing.push(`common.css → ${m[1]}`);
for (const m of fs.readFileSync(path.join(ROOT, 'match_card.js'), 'utf8').matchAll(/fetch\('(\/[^']+)'/g)) if (!exists(m[1])) missing.push(`match_card.js → ${m[1]}`);
if (missing.length) {
    console.error('[app-bundle] アプリの中に無いファイルを読もうとしています：\n  ' + missing.join('\n  '));
    process.exit(1);
}

const after = sizeOf(ROOT);
console.log(`[app-bundle] アプリに入れる Web のファイル：${mb(before)} → ${mb(after)}（${removed} 件を外した。読むファイルはそろっている）`);

function sizeOf(p) {
    const st = fs.lstatSync(p);
    if (!st.isDirectory()) return st.size;
    return fs.readdirSync(p).reduce((n, f) => n + sizeOf(path.join(p, f)), 0);
}
function mb(n) { return (n / 1024 / 1024).toFixed(1) + 'MB'; }
