// check_dictionary.js
// 選手辞書（public/japanese_players.json）が、API の実際のデータとずれていないかを調べる。
// 毎朝 local_update.sh が呼び、結果を cron_update.log に [Dict] の行で書く（朝の見回りが読む）。見つかっても処理は止めない。
//
// 1. 直近21日の試合ファイルに一度も出てこないチーム
//    → チーム名の表記ずれ・降格・取得していないリーグへの移動の可能性（2026-12-16 に7チームの表記ずれが見つかった）
// 2. チームは直近21日に3試合以上終えているのに、その試合のスタッツに一度も名前が無い選手
//    → けが・移籍（辞書が古い）・登録外の可能性（三笘・堂安・瀬古のように、今季の記録が0になっていた例）

const fs = require('fs');
const path = require('path');

const DAYS = 21;
const MIN_TEAM_MATCHES = 3;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MATCHES_DIR = path.join(PUBLIC_DIR, 'data', 'matches');
const FINISHED = ['FT', 'AET', 'PEN'];
// チーム名を直したチームは、直した翌日からしかスタッツを取っていないので、その日より前の試合は数えない
// （2026-12-16 に7チームを API の表記に修正。2027-01-07 を過ぎたら消してよい）
const TEAM_COUNT_FROM = Object.fromEntries(['OH Leuven', 'Kortrijk', 'Arouca', 'Bolton', 'Hannover 96', 'SV Darmstadt 98', 'SpVgg Greuther Fürth'].map(t => [t, '20261217']));

const dict = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'japanese_players.json'), 'utf8'));

// 日本時間の今日から DAYS 日前までのファイル名の日付
const jstNow = new Date(Date.now() + 9 * 3600 * 1000);
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const today = ymd(jstNow);
const from = ymd(new Date(jstNow.getTime() - DAYS * 24 * 3600 * 1000));

const teamsSeen = new Set();
const finishedByTeam = {};   // チーム名 → 終わった試合の fixtureId の集合
const statsDays = new Set();   // スタッツ取得が最後まで済んだ日（stats_ ファイルがある日）
const fixtureDay = {};         // fixtureId → その試合が入っているファイルの日付
const playedNames = new Set(); // スタッツに出てきた選手名（出場0分も含む＝ベンチ入り）

for (const f of fs.readdirSync(MATCHES_DIR).sort()) {
    const m = f.match(/^(matches|stats)_(\d{8})\.json$/);
    if (!m || m[2] < from || m[2] > today) continue;
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(MATCHES_DIR, f), 'utf8')); } catch (e) { continue; }
    if (m[1] === 'matches') {
        for (const x of data.response?.matches || []) {
            for (const t of [x.homeTeam.name, x.awayTeam.name]) {
                teamsSeen.add(t);
                if (dict[t] && FINISHED.includes(x.status)) { (finishedByTeam[t] = finishedByTeam[t] || new Set()).add(x.fixtureId); fixtureDay[x.fixtureId] = m[2]; }
            }
        }
    } else {
        statsDays.add(m[2]);
        for (const s of data.stats || []) playedNames.add(s.name);
    }
}

const missingTeams = Object.keys(dict).filter(t => !teamsSeen.has(t));
const noRecord = [];
for (const [team, ps] of Object.entries(dict)) {
    // スタッツの取得が済んだ日の試合だけを数える（取れていない日の分で誤って「記録なし」にしない）
    const n = [...(finishedByTeam[team] || [])].filter(id => statsDays.has(fixtureDay[id]) && fixtureDay[id] >= (TEAM_COUNT_FROM[team] || '')).length;
    if (n < MIN_TEAM_MATCHES) continue;
    for (const p of Object.values(ps)) {
        if (!playedNames.has(p.full)) noRecord.push(`${p.full}（${team}、チームは${n}試合）`);
    }
}

if (missingTeams.length === 0 && noRecord.length === 0) {
    console.log(`[Dict] 選手辞書の点検：直近${DAYS}日で、試合の見つからないチーム・記録のない選手はいませんでした。`);
} else {
    if (missingTeams.length) console.log(`[Dict][Warn] 直近${DAYS}日の試合に出てこないチーム ${missingTeams.length}：${missingTeams.join('、')}（チーム名の表記ずれ・降格・取得していないリーグの可能性）`);
    if (noRecord.length) console.log(`[Dict][Info] チームは試合をしているのに、直近${DAYS}日のスタッツに名前が無い選手 ${noRecord.length}：${noRecord.join('、')}（けが・移籍・登録外の可能性）`);
}

// 今週の日本代表のポジション適性の表（public/player_master.js）に無い選手（2026-12-18〜）
// 無いと API のポジションの仮の適性で選ばれる。本当の得意なポジションを表に足す
{
    const { PLAYER_MASTER } = require('./public/player_master.js');
    const all = Object.values(dict).flatMap(ps => Object.values(ps).filter(p => !p.flag).map(p => p.full)); // 国旗の付く選手（今は別の国の代表）は選考の対象外
    const noSuit = all.filter(n => !PLAYER_MASTER[n]);
    const stale = Object.keys(PLAYER_MASTER).filter(n => !all.includes(n));
    if (noSuit.length) console.log(`[Best11][Warn] ポジション適性の表（player_master.js）に無い選手 ${noSuit.length}：${noSuit.join('、')}（今は API のポジションの仮の適性で計算。得意なポジションを表に足す）`);
    if (stale.length) console.log(`[Best11][Info] 辞書にいないのに適性の表に残っている選手 ${stale.length}：${stale.join('、')}`);
}
