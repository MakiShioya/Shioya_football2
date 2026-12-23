// check_new_players.js（2026-12-24〜）
// まだ載せていない海外組の選手を見つける。JFA の代表の招集名簿（A代表・U-15〜U-23）を読み、所属が「クラブ／国」の選手で、
// 選手辞書（public/japanese_players.json）に無い人を cron_update.log に [New][Warn] で書く（朝の見回りが読む）。API は使わない。
// 自動では載せない：名簿の所属は招集の時点のもので、もう日本に戻っていることがある。今の所属を公式発表で確かめてから辞書に足す。
// 載せないと決めた選手は data_raw/new_player_checked.json（git 管理外）に { "名前": { "club": "名簿の所属", "note": "理由", "date": "確かめた日" } } と書く。
// 名簿の所属がそこから変わったら、もう一度知らせる。
// 他の国の代表に入っている選手（長田澪の型）は名簿に出ないので、週1回の定期実行（Claude）がニュースで探す。
const fs = require('fs');
const path = require('path');

const WAIT_MS = 400; // 1ページごとに間をあける
const CHECKED = path.join(__dirname, 'data_raw', 'new_player_checked.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 名簿とこちらで「姓 名」の順・空白・中黒が違っても合うように、文字を並べ替えて比べる（ローリングス ルーク＝ローリングス・ルーク）
const key = s => s.normalize('NFKC').replace(/[\s・（）()]/g, '').split('').sort().join('');

async function get(url) {
    for (let i = 0; i < 2; i++) {
        try {
            const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
            if (r.ok) return await r.text();
            if (r.status === 404) return '';
        } catch (e) { /* もう一度 */ }
        await sleep(1500);
    }
    return null;
}

(async () => {
    const dict = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'japanese_players.json'), 'utf8'));
    const have = new Set(Object.values(dict).flatMap(t => Object.values(t)).map(p => key(p.full)));
    let checked = {};
    try { checked = JSON.parse(fs.readFileSync(CHECKED, 'utf8')); } catch (e) { /* 無ければ空 */ }
    const checkedBy = new Map(Object.entries(checked).map(([n, v]) => [key(n), v]));

    const now = new Date(Date.now() + 9 * 3600 * 1000), y = now.getUTCFullYear();
    // 年のはじめは新しい年の名簿がまだ少ないので、3月までは前の年の分も読む
    const years = now.getUTCMonth() < 3 ? [y, y - 1] : [y];
    const tops = ['https://www.jfa.jp/samuraiblue/', ...years.flatMap(yy => [23, 22, 21, 20, 19, 18, 17, 16, 15].map(a => `https://www.jfa.jp/national_team/u${a}_${yy}/`))];

    const found = new Map();
    let pages = 0, members = 0, failed = 0;
    for (const top of tops) {
        const html = await get(top);
        await sleep(WAIT_MS);
        if (html === null) { failed++; continue; }
        // 大会・活動ごとのページ（…/u19_2026/20261112/ など）
        const dirs = new Set();
        for (const m of html.matchAll(/href="([^"#]+)"/g)) {
            let u; try { u = new URL(m[1], top).href; } catch (e) { continue; }
            if (!u.startsWith(top)) continue;
            const d = u.slice(top.length).match(/^([^/]+)\//);
            if (d && !/^(news|css|js|img|images|member|schedule)$/.test(d[1])) dirs.add(top + d[1] + '/');
        }
        for (const d of dirs) {
            const raw = await get(d + 'member.html');
            const t = raw && raw.replace(/<!--[\s\S]*?-->/g, ''); // 画面に出ないコメントに、選ばれていない選手の消し残しがある
            await sleep(WAIT_MS);
            if (t === null) { failed++; continue; }
            const list = [...t.matchAll(/<span class="name">([^<]*)<\/span>\s*<span class="status">([^<]*)<\/span>/g)];
            if (list.length) pages++;
            for (const [, rawName, club] of list) {
                members++;
                if (!club.includes('／')) continue; // 国内のクラブ・学校
                const name = rawName.replace(/^[\d\s　]+/, '').replace(/　/g, ' ').trim();
                const k = key(name);
                if (have.has(k)) continue;
                const o = found.get(k) || { name, clubs: new Set(), where: new Set() };
                o.clubs.add(club.trim()); o.where.add(d.replace('https://www.jfa.jp/', '').replace('national_team/', '').replace(/\/$/, ''));
                found.set(k, o);
            }
        }
    }
    if (!members) { console.log('[New][Warn] JFA の名簿を1人も読めませんでした（ページの形が変わったか、つながらない）。check_new_players.js を確かめる'); return; }
    // 確かめ済みの選手は、名簿の所属が前と同じなら知らせない
    const fresh = [...found].filter(([k, o]) => { const c = checkedBy.get(k); return !c || [...o.clubs].some(x => ![].concat(c.club).includes(x)); }).map(([, o]) => o);
    console.log(`[New] JFA の名簿 ${pages}ページ・のべ${members}人を見ました。載せていない海外組は${fresh.length}人（確かめ済み ${found.size - fresh.length}人）${failed ? `。読めなかったページ ${failed}` : ''}`);
    for (const o of fresh) console.log(`[New][Warn] 載せていない海外組：${o.name}（${[...o.clubs].join('、')}。${[...o.where].join('、')}）`);
})();
