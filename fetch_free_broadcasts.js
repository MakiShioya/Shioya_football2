// 無料中継の自動の取り込み（2026-12-19〜、塩谷さん「サッカーキングのページを読みましょう」）
//
// サッカーキングの「放送・配信情報【随時更新】」のページ（リーグごと）を1日1回読み、
// 「ABEMA（無料）」のように無料と書かれた試合を、public/data/broadcasts.json の byMatch に書き足す。
// ・ABEMA の番組表は直接読まない（abema.tv はプログラムからの読み込みを断っていて、利用規約の禁止事項にも触れるおそれがあるため）。
// ・使うのは「何日の、どのチームの試合が、どこで無料か」という事実だけ。記事の文章は写さない。
// ・robots.txt の Crawl-delay: 10 を守り、ページの間を11秒空ける。
// ・日本人のいるチームの試合（public/data/schedule/upcoming.json）と、日本時間の時刻（前後3時間）＋チーム名で照合する。
// ・自分で足した分（auto: true）だけを直したり消したりする。手で書いた分には触らない。
// ・ページに試合が1つも無いときは何も消さない。そのリーグの試合が QUIET_DAYS 日以内にあれば [Free][Warn]（ページの形が変わったかもしれない）、
//   無ければ中断中とみなして警告にせず [Free][Info] だけ書く（2026-12-26 塩谷さん。年末年始に毎朝警告が出たため）。
// 結果は cron_update.log に [Free] の行で残る（朝の見回りが読む）。
const fs = require('fs');
const path = require('path');
const https = require('https');
const { TEAM_NAMES_JA } = require('./public/team_names.js');

const PAGES = [
    { label: 'ブンデスリーガ', code: 'BL1', url: 'https://www.soccer-king.jp/news/world/ger/fixed/2053663.html' },
    { label: 'プレミアリーグ', code: 'PL', url: 'https://www.soccer-king.jp/news/world/eng/fixed/2050664.html' },
    { label: 'ラ・リーガ', code: 'PD', url: 'https://www.soccer-king.jp/news/world/esp/fixed/2053628.html' },
    { label: 'リーグ・アン', code: 'FL1', url: 'https://www.soccer-king.jp/news/world/fra/fixed/2205671.html' },
];
const BROADCASTS_FILE = path.join(__dirname, 'public/data/broadcasts.json');
const UPCOMING_FILE = path.join(__dirname, 'public/data/schedule/upcoming.json');
const SOURCE = 'サッカーキングの放送・配信情報（自動）';
const QUIET_DAYS = 3; // ページが空のとき、この日数の中に試合が無いリーグは警告にしない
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
        const teamRaw = [...p.matchAll(/<div class="sk-team">[\s\S]*?<span>([\s\S]*?)<\/span>/g)].map(m => text(m[1]));
        const teams = teamRaw.map(t => t.replace(/🇯🇵/g, '').trim());
        const jpTeams = teams.filter((t, i) => /🇯🇵/.test(teamRaw[i])); // サッカーキングが 🇯🇵 を付けたチーム
        const jp = jpTeams.length > 0;
        if (!date[1] || !time[1] || teams.length !== 2) continue;
        const free = [];
        for (const m of p.matchAll(/<a [^>]*class="sk-watch-btn([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
            const label = text(m[2]);
            if (/is-free/.test(m[1]) || /無料/.test(label)) {
                const name = label.replace(/[（(]\s*無料\s*[)）]/g, '').replace(/無料/g, '').trim();
                if (name && !free.includes(name)) free.push(name);
            }
        }
        cards.push({ month: +date[1], day: +date[2], hour: +time[1], min: +time[2], teams, free, jp, jpTeams });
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
// サッカーキングとこのサイトでチーム名の書き方が違うもの（サッカーキングの書き方 → このサイトの書き方）。
// [Free][Warn] で「チーム名が合いません」と出て、同じチームだと確かめられたらここに足す
// サッカーキングが 🇯🇵 を付けるが、このサイトの辞書には入れないチーム（理由の分かっているもの）。
// ここにあるチームだけに 🇯🇵 が付いた試合は、日程に見つからなくても知らせない
const SK_JP_KNOWN = {
    'ドルトムント': 'ユースチームの山本選手（トップチームの選手ではない。2026-12-19 塩谷さん）',
    'トッテナム・ホットスパー': '高井幸大の保有元（このサイトではシントトロイデンの選手。2026-12-19）',
};
const SK_ALIASES = {
    'フルアム': 'フラム',
    'マンチェスター・シティ': 'マンチェスター・C',
    'マンチェスター・ユナイテッド': 'マンチェスター・U',
};
function sameTeam(skName, apiName) {
    skName = SK_ALIASES[skName] || skName;
    const a = norm(skName), b = norm(TEAM_NAMES_JA[apiName] || apiName);
    if (!a || !b) return false;
    return a === b || (a.length >= 3 && b.includes(a)) || (b.length >= 3 && a.includes(b));
}
// 照合：{ f: 試合, hits: 合ったチームの数(0〜2), timeOk: 時刻が前後3時間に入るか }
// ・時刻が合い、チームが2つとも合う → そのまま使う
// ・時刻が合い、チームが1つだけ合う → 使うが、もう1つのチーム名が合わないと知らせる
// ・チームは合うのに時刻が合わない（前後3日の中に同じチームの試合がある）→ 使わずに知らせる
const teamHits = (c, f) => {
    const straight = (sameTeam(c.teams[0], f.homeTeam.name) ? 1 : 0) + (sameTeam(c.teams[1], f.awayTeam.name) ? 1 : 0);
    const cross = (sameTeam(c.teams[0], f.awayTeam.name) ? 1 : 0) + (sameTeam(c.teams[1], f.homeTeam.name) ? 1 : 0);
    return Math.max(straight, cross);
};
function findFixture(c, fixtures, now) {
    const t = cardUtc(c, now);
    let best = null;
    for (const f of fixtures) {
        const diff = Math.abs(new Date(f.utcDate).getTime() - t);
        if (diff > 3 * 86400000) continue;
        const hits = teamHits(c, f);
        if (!hits) continue;
        const cand = { f, hits, timeOk: diff <= 3 * 3600 * 1000, diff };
        const score = x => (x.timeOk ? 10 : 0) + x.hits;
        if (!best || score(cand) > score(best) || (score(cand) === score(best) && cand.diff < best.diff)) best = cand;
    }
    return best;
}
const jstDay = utc => new Date(new Date(utc).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

// そのリーグの、これからのいちばん早い試合（日本人のいるチームの試合。始まって3時間以内の試合も含む）。無ければ null
function nextFixtureUtc(fixtures, code, now) {
    const ts = fixtures.filter(f => f.competition && f.competition.code === code)
        .map(f => new Date(f.utcDate).getTime()).filter(t => t > now.getTime() - 3 * 3600 * 1000);
    return ts.length ? new Date(Math.min(...ts)).toISOString() : null;
}

(async () => {
    const now = new Date();
    const todayJst = jstDay(now);
    const B = JSON.parse(fs.readFileSync(BROADCASTS_FILE, 'utf8'));
    const fixtures = JSON.parse(fs.readFileSync(UPCOMING_FILE, 'utf8')).matches || [];
    B.byMatch = B.byMatch || [];
    const before = JSON.stringify(B.byMatch);
    const seenPaid = []; // ページにあって無料ではない試合（自動で足した無料を取り消すため）
    let readOk = 0;
    let quiet = 0; // 中断中で、ページに試合が無いリーグの数

    for (let i = 0; i < PAGES.length; i++) {
        if (i) await sleep(11000); // Crawl-delay: 10
        const pg = PAGES[i];
        let cards;
        try { cards = parseCards(await get(pg.url)); }
        catch (e) { console.log(`[Free][Warn] ${pg.label}のページを読めませんでした（${e.message}）`); continue; }
        if (!cards.length && fixtures.length) {
            // 日程が丸ごと空（取得の失敗）のときは中断中と決めつけず、下の警告を出す
            const next = nextFixtureUtc(fixtures, pg.code, now);
            if (!next || new Date(next).getTime() - now.getTime() > QUIET_DAYS * 86400000) {
                quiet++;
                console.log(`[Free][Info] ${pg.label}は${QUIET_DAYS}日以内に試合がなく、ページにもまだ載っていません（次の試合：${next ? jstDay(next) : '日程になし'}）`);
                continue;
            }
        }
        if (!cards.length) { console.log(`[Free][Warn] ${pg.label}のページに試合が見つかりません（ページの形が変わったかもしれません）: ${pg.url}`); continue; }
        readOk++;
        for (const c of cards) {
            const r = findFixture(c, fixtures, now);
            const f = r && r.timeOk ? r.f : null;
            if (!c.free.length) { if (f && r.hits === 2) seenPaid.push(f); continue; }
            const future = cardUtc(c, now) > now.getTime();
            const skLabel = `${c.month}/${c.day} ${c.hour}:${String(c.min).padStart(2, '0')} ${c.teams.join(' 対 ')}（${c.free.join('、')}）`;
            const ours = x => `${jstDay(x.utcDate)} ${new Date(new Date(x.utcDate).getTime() + 9 * 3600 * 1000).toISOString().slice(11, 16)} ${TEAM_NAMES_JA[x.homeTeam.name] || x.homeTeam.name} 対 ${TEAM_NAMES_JA[x.awayTeam.name] || x.awayTeam.name}`;
            if (!f) {
                if (!future) continue;
                if (r) console.log(`[Free][Warn] 無料の試合の時刻が日程と合いません（載せていません）：サッカーキング ${skLabel} ／ 日程 ${ours(r.f)}`);
                // チームが1つも合わない：🇯🇵 の付いた試合なら、チーム名の表記ずれか辞書にいない日本人選手のチーム。
                // 🇯🇵 の無い試合は日本人のいない試合なので、日程に無くて当たり前（知らせない）
                else if (c.jpTeams.some(t => !SK_JP_KNOWN[t])) console.log(`[Free][Warn] 日本人のいる無料の試合が日程に見つかりません（チーム名の表記ずれ、または辞書にいない選手のチーム。載せていません）：サッカーキング ${skLabel}`);
                continue;
            }
            if (r.hits === 1 && future) console.log(`[Free][Warn] 無料の試合の片方のチーム名が日程と合いません（時刻ともう片方は合ったので載せました。確かめてください）：サッカーキング ${skLabel} ／ 日程 ${ours(f)}`);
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
        console.log(`[Free] 無料中継の変更はありません（読めたページ ${readOk}/${PAGES.length}${quiet ? `、中断中 ${quiet}` : ''}）`);
    }
})().catch(e => { console.log('[Free][Warn] 無料中継の取り込みに失敗しました: ' + e.message); });
