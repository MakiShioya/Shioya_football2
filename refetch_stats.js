// refetch_stats.js
// 欠けている今季の成績（スタッツ）を、毎朝の自動更新の「残りの枠」で少しずつ取り直す（2026-12-16 塩谷さん了承：合計約290回、5日ほど）。
// 取り直す試合の一覧は tools/refetch_queue.json（git 管理外）。終わった試合から一覧を消していき、空になったら何もしない。
//   一覧の1件：{ fixtureId, day（matches_YYYYMMDD.json の日付）, teams（日本人のいるチーム）, needResult（試合結果も古いか） }
// 1件の回数：スタッツ1回（needResult なら、先に試合結果の取り直しでもう1回）。
// 無料プランでも、試合IDを指定すれば過去の試合を取れる（2026-11-25 確認）。1分10回までなので間をあける。
// local_update.sh が fetch_data.js の後に呼ぶ。手で動かすときは API キーを読み込んでから `node refetch_stats.js`。

const fs = require('fs');
const path = require('path');
const { extractStats, extractFromFixture } = require('./player_match');

const API_KEY = process.env.API_SPORTS_KEY;
const API_BASE = 'https://v3.football.api-sports.io';
const QUEUE_FILE = path.join(__dirname, 'tools', 'refetch_queue.json');
const MATCHES_DIR = path.join(__dirname, 'public', 'data', 'matches');
// 1日の枠（100回）のうち、取り直しで使わずに残しておく回数（韓国版の分と、手で確かめる分。api_budget.js）
const { KEEP_FOR_OTHERS: KEEP_REMAINING } = require('./api_budget');
const FINISHED = ['FT', 'AET', 'PEN'];
// 1回ごとの待ち時間。無料版は1分10回までなので6.5秒。有料版なら REFETCH_WAIT_MS=300 のように短くできる
const WAIT_MS = parseInt(process.env.REFETCH_WAIT_MS, 10) || 6500;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, data) => fs.writeFileSync(f, JSON.stringify(data), 'utf8');

let remaining = null; // 今日の残り回数の見積もり

async function apiGet(pathAndQuery) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(`${API_BASE}/${pathAndQuery}`, { headers: { 'x-apisports-key': API_KEY }, signal: AbortSignal.timeout(30000) });
            // 残りは「最初に status で調べた残り − 自分で呼んだ回数」で数える（応答のヘッダーの数字はずれることがあった）。
            // status は1日の回数に数えられない（2026-12-16 確認）
            if (pathAndQuery !== 'status' && remaining !== null) remaining--;
            const data = await res.json();
            if (data.errors && Object.keys(data.errors).length > 0) throw new Error(`APIエラー ${JSON.stringify(data.errors)}`);
            return data;
        } catch (err) {
            if (String(err.message).startsWith('APIエラー') || attempt === 3) throw err;
            console.log(`  [Retry] 通信に失敗 (${attempt}/3): ${err.message}`);
            await sleep(attempt * 30000);
        }
    }
}

// 今日の残り回数を調べる（status は1日の回数に数えられない）
async function checkRemaining() {
    const data = await apiGet('status');
    const r = data.response && data.response.requests;
    if (r && typeof r.limit_day === 'number' && typeof r.current === 'number') remaining = r.limit_day - r.current;
    return remaining;
}

// 1試合を取り直す。保存したら true、取り直す必要が無くなったら 'drop'
async function refetchOne(item, dict) {
    const matchesPath = path.join(MATCHES_DIR, `matches_${item.day}.json`);
    const content = readJson(matchesPath);
    const match = (content.response.matches || []).find(m => m.fixtureId === item.fixtureId);
    if (!match) return 'drop';

    if (item.needResult) {
        const data = await apiGet(`fixtures?id=${item.fixtureId}`);
        const f = (data.response || [])[0];
        if (!f) return 'drop';
        // 延期などで別の日に行われた試合は、その日のファイルに入っているので、ここでは触らない
        const newDay = f.fixture.date.slice(0, 10).replace(/-/g, '');
        if (newDay !== item.day) { console.log(`  ${item.fixtureId} は ${newDay} に行われたので飛ばします`); return 'drop'; }
        match.status = f.fixture.status.short;
        match.utcDate = f.fixture.date;
        match.score = { fullTime: { home: f.goals.home, away: f.goals.away } };
        writeJson(matchesPath, content);
        if (!FINISHED.includes(match.status)) { console.log(`  ${item.fixtureId} は終わっていない（${match.status}）ので飛ばします`); return 'drop'; }
        await sleep(WAIT_MS); // 1分10回まで
    }

    const statsData = await apiGet(`fixtures/players?fixture=${item.fixtureId}`);
    let rows = extractStats(statsData, item.fixtureId, match.competition.code, dict);
    // 選手ごとの成績が無い試合（欧州カップの予選・一部の国内カップ）は、メンバー表と試合の出来事から行を作る（もう1回。2026-12-22〜）
    const noPlayerData = !(statsData.response || []).length;
    if (noPlayerData) {
        await sleep(WAIT_MS);
        const fx = ((await apiGet(`fixtures?id=${item.fixtureId}`)).response || [])[0];
        rows = extractFromFixture(fx, item.fixtureId, match.competition.code, dict);
    }

    // その日のスタッツに入れる（同じ試合の古い行は入れ替える）
    const statsPath = path.join(MATCHES_DIR, `stats_${item.day}.json`);
    const stats = fs.existsSync(statsPath) ? (readJson(statsPath).stats || []) : [];
    const at = stats.findIndex(s => s.fixtureId === item.fixtureId);
    // 返事が丸ごと空（選手の成績が1人も無い）のに、手元にはその試合の行があるときは、手元の行を消さない（一時的な不調で記録を失わないため。2026-12-22）
    if (noPlayerData && !rows.length && at >= 0) {
        console.log(`  [Keep] ${item.day} ${match.homeTeam.name} vs ${match.awayTeam.name}：返事が空だったので、今の記録を残します`);
        return true;
    }
    const others = stats.filter(s => s.fixtureId !== item.fixtureId);
    others.splice(at < 0 ? others.length : at, 0, ...rows);
    writeJson(statsPath, { stats: others });
    console.log(`  ${item.day} ${match.homeTeam.name} vs ${match.awayTeam.name}：${noPlayerData ? '（メンバー表から）' : ''}${rows.length ? rows.map(r => `${r.name}${r.minutes}分`).join('、') : '日本人の記録なし'}`);
    return true;
}

async function main() {
    if (!fs.existsSync(QUEUE_FILE)) return;
    let queue = readJson(QUEUE_FILE);
    if (!queue.length) { console.log('[Refetch] 取り直す試合はありません（すべて終わっています）'); return; }
    if (!API_KEY) { console.log('[Refetch][Warn] API キーが無いので取り直しません'); return; }

    const dict = readJson(path.join(__dirname, 'public', 'japanese_players.json'));
    await checkRemaining();
    const startRemaining = remaining;
    if (remaining === null) { console.log('[Refetch][Warn] 残り回数が分からないので、今日は取り直しません'); return; }
    console.log(`\n[Refetch] 今日の残り ${remaining} 回のうち、${KEEP_REMAINING} 回を残して取り直します（一覧の残り ${queue.length} 試合）`);

    let done = 0;
    while (queue.length) {
        const item = queue[0];
        const cost = item.needResult ? 3 : 2; // 成績1回＋（成績が無い試合なら）メンバー表1回
        if (remaining - cost < KEEP_REMAINING) break;
        await sleep(WAIT_MS);
        let result;
        try {
            result = await refetchOne(item, dict);
        } catch (err) {
            // 失敗した試合は一覧に残し、次の朝にもう一度（API エラーが続くと困るので、今日はここでやめる）
                console.log(`[Refetch][Warn] ${item.fixtureId} の取り直しに失敗：${err.message}。今日はここまでにします`);
            break;
        }
        if (result === true) done++;
        queue.shift();
        writeJson(QUEUE_FILE, queue); // 1件ごとに保存（途中で止まっても、やり直しが少なくて済む）
    }
    // 使った回数は、最後にもう一度 status で数え直す（応答のヘッダーの数字はずれることがある）
    try { await checkRemaining(); } catch (e) { /* 数え直せなければ、ヘッダーからの見積もりのまま */ }
    const used = startRemaining - remaining;
    console.log(`[Refetch] 今日は ${done} 試合を取り直しました（API ${used} 回、今日の残り ${remaining} 回）。一覧の残り ${queue.length} 試合${queue.length ? '' : '：すべて終わりました'}`);
}

main().catch(err => { console.log(`[Refetch][Warn] ${err.message}`); });
