// confirm_schedule.js
// 無料版に戻った後（2027-01-16〜）、これからの試合の日時を「試合番号を1つずつ指定して」確かめる（2026-12-22〜）。
// 有料版の間は、毎朝チームごとの全日程を取り直しているので何もしない。
//
// なぜ要るか：無料版は、日付の指定が前日〜翌日だけ・シーズンの指定は不可。手元の日程は有料版の最後の日（1/16）の写しのままになり、
//   先の節の時刻は「仮置き」のまま、延期もわからない。試合番号の指定（fixtures?id=）は無料版でも使える（2026-11-25 に過去の試合で確認）。
//   先の試合を番号で取れるかは、無料版に戻るまで試せない。取れなかったら警告を書いて3日休む（むだに回数を使わない）。
// できない事：番号を持っていない「新しい試合」（カップ戦の次の回、欧州カップの決勝トーナメント、プレーオフ）は見つけられない。
//   それらは、毎朝の前日〜翌日の一覧（fetch_data.js）に出た時点で載る＝前日の朝。
//
// 確かめる順（1日の上限 api_budget.js の SCHEDULE_FREE_DAILY 回まで。残りは次の朝）：
//   1. 延期の試合（新しい日を知る。5日おき）
//   2. その日、時刻が変わった試合と同じ節の、まだ仮の試合（リーグが時刻を割り振ったしるし）
//   3. 14日以内に入った試合で、14日以内になってから一度も確かめていない物（近い順）
//   4. 4日以内に入った試合で、4日以内になってから確かめていない物（直前の変更。近い順）
//   5. 日付を過ぎたのに、終わった記録が無い試合（朝の更新が抜けた日・別の日に動いた試合。5日おき）
//   6. 余ったら、35日先までの仮の試合（10日おき。近い順）
//   2日以内の試合は、毎朝の一覧に出るので確かめない。
// 結果は data_raw/schedule_overrides.json（git 管理外）に書き、build_schedule.js が写しの上に重ねる。韓国版（../Shioya_football_kr）も同じファイルを読む。
// 韓国版だけにいるチームの試合は、韓国版が書く一覧（../Shioya_football_kr/data_raw/schedule_watch.json）から読んで、一緒に確かめる。
//
// 使い方（API キーを読み込んでから）：node confirm_schedule.js
//   SCHEDULE_DRY=1        … API を使わず、今日確かめる予定の一覧だけ出す
//   SCHEDULE_AS_FREE=1    … 有料版でも無料版として動かす（試すとき用）
//   SCHEDULE_LIMIT=5      … 1日の上限を変える（試すとき用）
//   SCHEDULE_MOCK=ファイル … API を呼ばず、そのファイルの関数が作った返事を使う（試すとき用。試した後は data_raw/schedule_overrides.json を元に戻す）
//   SCHEDULE_COPY_AGE=30  … 写しを30日前に取ったことにする（試すとき用。有料版の間は写しが毎朝新しく、確かめる物が無いため）

const fs = require('fs');
const path = require('path');
const { buildUpcoming, OVERRIDES_FILE, DONE, DAY } = require('./build_schedule');
const { KEEP_FOR_OTHERS, SCHEDULE_FREE_DAILY } = require('./api_budget');

const API_KEY = process.env.API_SPORTS_KEY;
const API_BASE = 'https://v3.football.api-sports.io';
const KR_WATCH = path.join(__dirname, '..', 'Shioya_football_kr', 'data_raw', 'schedule_watch.json');
const DRY = !!process.env.SCHEDULE_DRY;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJsonSafe = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

let perMinute = 10;
// SCHEDULE_MOCK＝API の代わりに返事を作るファイル（試すとき用。q を受けて返事を返す関数を module.exports にする）
const MOCK = process.env.SCHEDULE_MOCK ? require(path.resolve(process.env.SCHEDULE_MOCK)) : null;
async function apiGet(q) {
    if (MOCK) return MOCK(q);
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(`${API_BASE}/${q}`, { headers: { 'x-apisports-key': API_KEY }, signal: AbortSignal.timeout(30000) });
            const pm = parseInt(res.headers.get('x-ratelimit-limit'), 10);
            if (!isNaN(pm) && pm > 0) perMinute = pm;
            const data = await res.json();
            await sleep(Math.ceil(60000 / perMinute * 1.2)); // 1分あたりの上限に余裕をもたせる（無料版は1分10回）
            return data;
        } catch (err) {
            if (attempt === 3) throw err;
            await sleep(attempt * 20000);
        }
    }
}

// 日本時間の「12/30 20:30」
const jstText = iso => { const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };

// 確かめる候補（日本版の日程＋韓国版だけの試合）
function candidates(now) {
    const copyAgeDays = parseInt(process.env.SCHEDULE_COPY_AGE, 10) || 0;
    const { matches, past, overrides } = buildUpcoming({ now, copyAgeDays });
    const list = new Map();
    const add = (m, isPast) => list.set(m.fixtureId, {
        id: m.fixtureId, kick: new Date(m.utcDate).getTime(), utcDate: m.utcDate, status: m.status, lastCheck: m._lastCheck,
        tentative: !!m.tentative, roundKey: m._leagueId && m.round ? `${m._leagueId}|${m.round}` : null, past: !!isPast,
        label: `${m.competition.name} ${m.homeTeam.name} vs ${m.awayTeam.name}`
    });
    for (const m of matches) if (!m._daily) add(m, false);
    for (const m of past) add(m, true);
    // 韓国版だけの試合（韓国版の build_site.js が毎朝書く）
    const kr = readJsonSafe(KR_WATCH);
    let krOnly = 0;
    for (const x of (kr && kr.fixtures) || []) {
        if (list.has(x.id) || matches.some(m => m.fixtureId === x.id)) continue;
        const o = overrides.fixtures[x.id];
        const kick = new Date(o && o.utcDate ? o.utcDate : x.utc).getTime();
        const lastCheck = Math.max(new Date(x.lastCheck).getTime() - copyAgeDays * DAY, o ? new Date(o.checkedAt).getTime() : 0);
        const status = o ? o.status : x.status;
        const isPast = kick < now - 6 * 3600 * 1000 || status === 'PST';
        if (isPast && (kick < now - 45 * DAY || (DONE.includes(status) && status !== 'PST'))) continue;
        list.set(x.id, { id: x.id, kick, utcDate: o && o.utcDate ? o.utcDate : x.utc, status, lastCheck, tentative: status === 'TBD' || kick - lastCheck > 14 * DAY,
            roundKey: x.leagueId && x.round ? `${x.leagueId}|${x.round}` : null, past: isPast, label: `${x.label}（韓国版）` });
        krOnly++;
    }
    // 返事が空だった試合は、5日は確かめ直さない
    for (const [id, o] of Object.entries(overrides.fixtures)) if (o.missing && now - new Date(o.checkedAt).getTime() < 5 * DAY) list.delete(Number(id));
    return { list: [...list.values()], overrides, krOnly };
}

// 今日確かめる試合を、順番に並べる
function plan(list, now, boosted) {
    const days = c => (c.kick - now) / DAY;
    const stage = c => {
        // 延期の試合は最優先（新しい日を知る）。日付を過ぎたのに記録が無いだけの試合（朝の更新が抜けた日など）は後回し
        if (c.past) return now - c.lastCheck > 5 * DAY ? (c.status === 'PST' ? 1 : 5) : 0;
        const d = days(c);
        if (d < 2 || d > 35) return 0;
        if (c.roundKey && boosted.has(c.roundKey) && c.tentative && now - c.lastCheck > 12 * 3600 * 1000) return 2;
        if (d <= 14 && c.lastCheck < c.kick - 14 * DAY) return 3;
        if (d <= 4 && c.lastCheck < c.kick - 4 * DAY) return 4;
        if (d > 14 && c.tentative && now - c.lastCheck > 10 * DAY) return 6;
        return 0;
    };
    return list.map(c => ({ ...c, stage: stage(c) })).filter(c => c.stage)
        .sort((a, b) => a.stage - b.stage || (a.past ? b.kick - a.kick : a.kick - b.kick) || a.id - b.id);
}

async function main() {
    const now = Date.now();
    const { list, overrides, krOnly } = candidates(now);
    const boosted = new Set();
    const todo = plan(list, now, boosted);
    const summaryOf = t => { const n = s => t.filter(c => c.stage === s).length; return `延期 ${n(1)}、14日以内 ${n(2) + n(3)}、4日以内 ${n(4)}、過ぎたのに記録なし ${n(5)}、先の仮の試合 ${n(6)}`; };
    const summary = summaryOf(todo);

    if (DRY) {
        console.log(`[Confirm] 確かめる候補 ${todo.length}試合（${summary}）。候補のうち韓国版だけの試合 ${krOnly}`);
        for (const c of todo.slice(0, parseInt(process.env.SCHEDULE_LIMIT, 10) || SCHEDULE_FREE_DAILY)) console.log(`  段階${c.stage} ${jstText(c.utcDate)} ${c.label}${c.tentative ? '（予定）' : ''}`);
        return;
    }
    if (!API_KEY && !MOCK) { console.log('[Confirm][Warn] API キーが無いので確かめません'); return; }

    const s = (await apiGet('status')).response || {};
    const free = !!process.env.SCHEDULE_AS_FREE || !s.subscription || s.subscription.plan === 'Free' || !s.subscription.active;
    if (!free) { console.log('[Confirm] 有料版の間は、毎朝の全日程の取得があるので、試合番号での確かめはしません'); return; }
    if (!todo.length) { console.log('[Confirm] 今日、試合番号で確かめる試合はありません'); return; }
    if (overrides.meta.blockedUntil && new Date(overrides.meta.blockedUntil).getTime() > now) {
        console.log(`[Confirm][Warn] 試合番号での確かめは ${overrides.meta.blockedUntil.slice(0, 10)} まで休みます（${overrides.meta.blockedReason || '前回、取れませんでした'}）。待っている試合 ${todo.length}`);
        return;
    }
    let remaining = s.requests ? s.requests.limit_day - s.requests.current : null;
    if (remaining === null) { console.log('[Confirm][Warn] 残り回数が分からないので、今日は確かめません'); return; }
    const limit = parseInt(process.env.SCHEDULE_LIMIT, 10) || SCHEDULE_FREE_DAILY;
    let budget = Math.max(0, Math.min(limit, remaining - KEEP_FOR_OTHERS));

    const save = () => { fs.mkdirSync(path.dirname(OVERRIDES_FILE), { recursive: true }); fs.writeFileSync(OVERRIDES_FILE, JSON.stringify(overrides), 'utf8'); };
    const block = reason => {
        overrides.meta.blockedUntil = new Date(now + 3 * DAY).toISOString();
        overrides.meta.blockedReason = reason;
        console.log(`[Confirm][Warn] 試合番号で先の試合を取れませんでした（${reason}）。3日休んで、もう一度試します。それまでは、前日の朝の一覧で直ります`);
    };

    let checked = 0, moved = 0, off = 0, empty = 0;
    const done = new Set();
    while (budget > 0) {
        const c = plan(list.filter(x => !done.has(x.id)), now, boosted)[0];
        if (!c) break;
        done.add(c.id);
        let data;
        try { data = await apiGet(`fixtures?id=${c.id}`); } catch (e) { console.log(`[Confirm][Warn] 通信に失敗しました：${e.message}。今日はここまでにします`); break; }
        budget--;
        if (data.errors && Object.keys(data.errors).length > 0) { block(JSON.stringify(data.errors).slice(0, 200)); break; }
        const f = (data.response || [])[0];
        if (!f) {
            // 番号の試合が返ってこない。最初から続けて2回なら、無料版の制限とみて休む（日程は消さない）
            empty++;
            if (empty >= 2 && checked === 0) { block('返事が空でした'); break; }
            overrides.fixtures[c.id] = { missing: true, checkedAt: new Date().toISOString() }; // 5日は確かめ直さない（日程はそのまま）
            save();
            continue;
        }
        checked++;
        const before = { utcDate: c.utcDate, status: c.status };
        overrides.fixtures[c.id] = {
            utcDate: f.fixture.date, status: f.fixture.status.short, round: f.league.round || null, leagueId: f.league.id,
            venue: { name: f.fixture.venue?.name || null, city: f.fixture.venue?.city || null },
            checkedAt: new Date().toISOString(),
            ...(before.utcDate !== f.fixture.date ? { prevUtcDate: before.utcDate } : {})
        };
        const timeChanged = new Date(before.utcDate).getTime() !== new Date(f.fixture.date).getTime();
        if (['PST', 'CANC', 'ABD'].includes(f.fixture.status.short) && before.status !== f.fixture.status.short) {
            off++;
            console.log(`  ${c.label}：${jstText(before.utcDate)} の試合は ${f.fixture.status.short === 'PST' ? '延期' : '中止'}（${f.fixture.status.short}）`);
        } else if (timeChanged) {
            moved++;
            console.log(`  ${c.label}：${jstText(before.utcDate)} → ${jstText(f.fixture.date)}（日本時間）`);
            if (c.roundKey && c.tentative) boosted.add(c.roundKey); // 同じ節のほかの試合も、時刻が決まった見込み
        }
        // 次に選ぶときのために、候補の方も新しくする
        Object.assign(c, { lastCheck: Date.now(), utcDate: f.fixture.date, kick: new Date(f.fixture.date).getTime(), status: f.fixture.status.short });
        delete overrides.meta.blockedUntil; delete overrides.meta.blockedReason;
        save();
    }
    // 古い記録は消す（過ぎた試合を覚えている45日より長く残す。早く消すと、写しの古い日付を見て、また確かめに行ってしまう）
    for (const [id, o] of Object.entries(overrides.fixtures)) if (o.missing ? now - new Date(o.checkedAt).getTime() > 30 * DAY : (new Date(o.utcDate).getTime() < now - 50 * DAY && o.status !== 'PST')) delete overrides.fixtures[id];
    overrides.meta.lastRun = new Date().toISOString();
    save();
    const waiting = plan(list.filter(x => !done.has(x.id)), now, boosted);
    console.log(`[Confirm] 試合番号で確かめた試合 ${checked}（日時が変わった ${moved}、延期・中止 ${off}、返事なし ${empty}）。今日の上限 ${limit} 回。まだ待っている試合 ${waiting.length}（${summaryOf(waiting)}）。候補のうち韓国版だけの試合 ${krOnly}`);
}

main().catch(err => { console.log(`[Confirm][Warn] ${err.message}`); });
