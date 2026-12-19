// 無料中継の自動の取り込み（2026-12-19〜、塩谷さん「サッカーキングのページを読みましょう」）
//
// サッカーキングの「放送・配信情報【随時更新】」のページ（リーグごと）を1日1回読み、
// 「ABEMA（無料）」のように無料と書かれた試合を、public/data/broadcasts.json の byMatch に書き足す。
// ・ABEMA の番組表は直接読まない（abema.tv はプログラムからの読み込みを断っていて、利用規約の禁止事項にも触れるおそれがあるため）。
// ・使うのは「何日の、どのチームの試合が、どこで無料か」という事実だけ。記事の文章は写さない。
// ・robots.txt の Crawl-delay: 10 を守り、ページの間を11秒空ける。
// ・日本人のいるチームの試合（public/data/schedule/upcoming.json）と、日本時間の時刻（前後3時間）＋チーム名で照合する。
// ・自分で足した分（auto: true）だけを直したり消したりする。手で書いた分には触らない。
// ・ページの形が変わって試合が1つも読めないときは、[Free][Warn] を書いて何も消さない。
// 結果は cron_update.log に [Free] の行で残る（朝の見回りが読む）。
const fs = require('fs');
const path = require('path');
const https = require('https');
const { TEAM_NAMES_JA } = require('./public/team_names.js');

const PAGES = [
    { label: 'ブンデスリーガ', url: 'https://www.soccer-king.jp/news/world/ger/fixed/2053663.html' },
    { label: 'プレミアリーグ', url: 'https://www.soccer-king.jp/news/world/eng/fixed/2050664.html' },
    { label: 'ラ・リーガ', url: 'https://www.soccer-king.jp/news/world/esp/fixed/2053628.html' },
    { label: 'リーグ・アン', url: 'https://www.soccer-king.jp/news/world/fra/fixed/2205671.html' },
];
const BROADCASTS_FILE = path.join(__dirname, 'public/data/broadcasts.json');
const UPCOMING_FILE = path.join(__dirname, 'public/data/schedule/upcoming.json');
const SOURCE = 'サッカーキングの放送・配信情報（自動）';
const KEEP_DAYS = 14; // 自動で足した分は、試合の日から14日たったら消す

const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(url, depth = 0) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; free-broadcast-check)' }, timeout: 30000 }, res => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 5) {
                res.resume();
                return resolve(get(new URL(res.headers.location, url).href, depth + 1));
            }
            if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
            let s = ''; res.setEncoding('utf8');
            res.on('data', d => s += d); res.on('end', () => resolve(s));
        }).on('error', reject).on('timeout', function () { this.destroy(new Error('timeout')); });
    });
}
const text = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#0?38;/g, '&').replace(/&nbsp;/g, ' ').trim();

// ページから試合のカードを取り出す：{ md: '12/19', time: '26:30', teams: [名前2つ], free: [サービス名…] }
function parseCards(html) {
    const parts = html.split(/<div class="sk-match-card[ "]/).slice(1);
    const cards = [];
    for (const p of parts) {
        const date = (p.match(/class="sk-date">\s*(\d{1,2})\/(\d{1,2})/) || []);
        const time = (p.match(/class="sk-time">\s*(\d{1,2}):(\d{2})/) || []);
        const jp = /🇯🇵/.test(p.split('sk-match-footer')[0]);
        const teams = [...p.matchAll(/<div class="sk-team">[\s\S]*?<span>([\s\S]*?)<\/span>/g)].map(m => text(m[1]).replace(/🇯🇵/g, '').trim());
        if (!date[1] || !time[1] || teams.length !== 2) continue;
        const free = [];
        for (const m of p.matchAll(/<a [^>]*class="sk-watch-btn([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
            const label = text(m[2]);
            if (/is-free/.test(m[1]) || /無料/.test(label)) {
                const name = label.replace(/[（(]\s*無料\s*[)）]/g, '').replace(/無料/g, '').trim();
                if (name && !free.includes(name)) free.push(name);
            }
        }
        cards.push({ month: +date[1], day: +date[2], hour: +time[1], min: +time[2], teams, free, jp });
    }
    return cards;
}

// カードの日本時間 → UTC のミリ秒（「26:30」は翌日の2:30。年は今日にいちばん近い年）
function cardUtc(c, now) {
    let best = null;
    for (const y of [now.getUTCFullYear() - 1, now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
        const t = Date.UTC(y, c.month - 1, c.day, c.hour - 9, c.min);
        if (best === null || Math.abs(t - now) < Math.abs(best - now)) best = t;
    }
    return best;
}

// チーム名の照合用：中黒・空白を消し、ヴァ→バ などをそろえる
const norm = s => String(s || '').replace(/[・･\s　=＝.]/g, '')
    .replace(/ヴァ/g, 'バ').replace(/ヴィ/g, 'ビ').replace(/ヴェ/g, 'ベ').replace(/ヴォ/g, 'ボ').replace(/ヴ/g, 'ブ');
function sameTeam(skName, apiName) {
    const a = norm(skName), b = norm(TEAM_NAMES_JA[apiName] || apiName);
    if (!a || !b) return false;
    return a === b || (a.length >= 3 && b.includes(a)) || (b.length >= 3 && a.includes(b));
}
function findFixture(c, fixtures, now) {
    const t = cardUtc(c, now);
    return fixtures.find(f => Math.abs(new Date(f.utcDate).getTime() - t) <= 3 * 3600 * 1000
        && (sameTeam(c.teams[0], f.homeTeam.name) || sameTeam(c.teams[1], f.awayTeam.name)
            || sameTeam(c.teams[0], f.awayTeam.name) || sameTeam(c.teams[1], f.homeTeam.name))) || null;
}
const jstDay = utc => new Date(new Date(utc).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

(async () => {
    const now = new Date();
    const todayJst = jstDay(now);
    const B = JSON.parse(fs.readFileSync(BROADCASTS_FILE, 'utf8'));
    const fixtures = JSON.parse(fs.readFileSync(UPCOMING_FILE, 'utf8')).matches || [];
    B.byMatch = B.byMatch || [];
    const before = JSON.stringify(B.byMatch);
    const seenPaid = []; // ページにあって無料ではない試合（自動で足した無料を取り消すため）
    let readOk = 0;

    for (let i = 0; i < PAGES.length; i++) {
        if (i) await sleep(11000); // Crawl-delay: 10
        const pg = PAGES[i];
        let cards;
        try { cards = parseCards(await get(pg.url)); }
        catch (e) { console.log(`[Free][Warn] ${pg.label}のページを読めませんでした（${e.message}）`); continue; }
        if (!cards.length) { console.log(`[Free][Warn] ${pg.label}のページに試合が見つかりません（ページの形が変わったかもしれません）: ${pg.url}`); continue; }
        readOk++;
        for (const c of cards) {
            const f = findFixture(c, fixtures, now);
            if (!c.free.length) { if (f) seenPaid.push(f); continue; }
            if (!f) {
                // 日本人のいない試合なら照合できなくて当たり前。🇯🇵 の付いた、これからの試合だけ知らせる（チーム名の表記ずれなど）
                if (c.jp && cardUtc(c, now) > now.getTime()) console.log(`[Free][Warn] 無料の試合を日程と照合できませんでした：${c.month}/${c.day} ${c.hour}:${String(c.min).padStart(2, '0')} ${c.teams.join(' 対 ')}（${c.free.join('、')}）`);
                continue;
            }
            const date = jstDay(f.utcDate);
            if (date < todayJst) continue;
            const teams = [f.homeTeam.name, f.awayTeam.name];
            let e = B.byMatch.find(b => b.date === date && teams.every(t => b.teams.includes(t)));
            if (!e) {
                e = { date, teams, services: [], source: SOURCE, auto: true };
                B.byMatch.push(e);
            }
            for (const name of c.free) {
                if (e.services.some(s => s.name === name)) continue;
                e.services.push({ name, type: '無料' });
                console.log(`[Free] 無料中継を追加：${date} ${TEAM_NAMES_JA[teams[0]] || teams[0]} 対 ${TEAM_NAMES_JA[teams[1]] || teams[1]}（${name}）`);
            }
        }
    }

    // 自動で足した分のうち、ページで無料でなくなった試合は取り消す（読めたページがあるときだけ）
    if (readOk) {
        B.byMatch = B.byMatch.filter(b => {
            if (!b.auto || b.date < todayJst) return true;
            const paid = seenPaid.find(f => jstDay(f.utcDate) === b.date && b.teams.includes(f.homeTeam.name) && b.teams.includes(f.awayTeam.name));
            if (paid) { console.log(`[Free] 無料ではなくなった試合を取り消し：${b.date} ${b.teams.join(' 対 ')}`); return false; }
            return true;
        });
    }
    // 古い自動の分を消す
    const limit = jstDay(now.getTime() - KEEP_DAYS * 86400000);
    B.byMatch = B.byMatch.filter(b => !(b.auto && b.date < limit));
    B.byMatch.sort((a, b) => a.date.localeCompare(b.date));

    if (JSON.stringify(B.byMatch) !== before) {
        fs.writeFileSync(BROADCASTS_FILE, JSON.stringify(B, null, 2) + '\n');
        console.log(`[Free] broadcasts.json を更新しました（1試合ごとの配信 ${B.byMatch.length} 件）`);
    } else {
        console.log(`[Free] 無料中継の変更はありません（読めたページ ${readOk}/${PAGES.length}）`);
    }
})().catch(e => { console.log('[Free][Warn] 無料中継の取り込みに失敗しました: ' + e.message); });
