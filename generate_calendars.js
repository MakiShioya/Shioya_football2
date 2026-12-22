// generate_calendars.js
// カレンダー登録用のファイル（.ics）を作る（2026-12-23〜。毎朝 local_update.sh から、build_schedule.js の後。API は使わない）。
//   public/cal/p/<API の選手番号>.ics  … その選手のチームのこれからの試合（選手ページの「カレンダーに登録」）
//   public/cal/team/<チームのスラッグ>.ics … そのチームのこれからの試合（チームのページ）
//   public/cal/all.ics                 … 日本人選手のいるチームの全試合（中身が変わったかどうかの控えも兼ねる）
// 利用者はこの住所を「購読」する（webcal://）。こちらのファイルが変わると、利用者のカレンダーも半日〜1日で変わる。
// 住所は英数字だけにする（日本語の住所は Google カレンダーや webcal で壊れやすい。選手番号なら移籍しても同じ住所）。
//
// 決まり：
//   ・時刻は UTC のまま書く（カレンダーが端末の時刻に直す）。説明の欄に、サイトと同じ書き方の日本時間（朝6時前は前日の 24 時台）を添える
//   ・試合の長さは2時間
//   ・UID は試合番号。中身が変わった試合だけ LAST-MODIFIED と SEQUENCE を進める（毎朝ぜんぶ書き換えると、全ファイルが毎日差分になる）。
//     前の値は public/cal/all.ics から読む（別の控えのファイルは持たない）
//   ・時刻が仮の試合（upcoming.json の tentative）は STATUS:TENTATIVE、題の頭に「（予定）」
//   ・結果（スコア）は入れない

const fs = require('fs');
const path = require('path');
const { LEAGUE_INFO, COMPETITION_LABELS, TEAM_DISPLAYS, COMPETITION_NAME_TO_KEY } = require('./site_dicts');
const { teamSlug } = require('./public/team_names.js');

const PUBLIC_DIR = path.join(__dirname, 'public');
const CAL_DIR = path.join(PUBLIC_DIR, 'cal');
const SITE = 'https://football.shioya-soft.com';
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const teamJP = name => TEAM_DISPLAYS[name] || name;
const compJP = (code, name) => (code && code !== 'OTHER' && LEAGUE_INFO[code]) ? LEAGUE_INFO[code].jp
    : ((COMPETITION_LABELS[name] || {}).jp || (LEAGUE_INFO[COMPETITION_NAME_TO_KEY[name]] || {}).jp || name || '');

const p2 = n => String(n).padStart(2, '0');
const icsTime = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`; };
// 日本時間（サイトと同じ書き方）。朝6時前は「1/3(日) 25:15（4日 午前1:15）」
function jstText(utc) {
    const real = new Date(new Date(utc).getTime() + 9 * 3600 * 1000);
    const early = real.getUTCHours() < 6;
    const d = early ? new Date(real.getTime() - 24 * 3600 * 1000) : real;
    const h = early ? real.getUTCHours() + 24 : real.getUTCHours();
    const base = `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]}) ${p2(h)}:${p2(real.getUTCMinutes())}`;
    return early ? `${base}（${real.getUTCDate()}日 午前${real.getUTCHours()}:${p2(real.getUTCMinutes())}）` : base;
}
// 文字の逃がし方（RFC 5545）と、75 バイトでの折り返し
const escText = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
    const out = [];
    let cur = '', bytes = 0;
    for (const ch of line) {
        const b = Buffer.byteLength(ch, 'utf8');
        if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
        cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join('\r\n ');
}

// ---------- データ ----------
const dict = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'japanese_players.json'), 'utf8'));
const upcoming = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'schedule', 'upcoming.json'), 'utf8')).matches || [];

// 前の all.ics から、試合ごとの「中身の印・SEQUENCE・LAST-MODIFIED」を読む
const prev = new Map();
try {
    const text = fs.readFileSync(path.join(CAL_DIR, 'all.ics'), 'utf8').replace(/\r\n /g, '');
    for (const block of text.split('BEGIN:VEVENT').slice(1)) {
        const get = k => (block.match(new RegExp(`^${k}:(.*)$`, 'm')) || [])[1];
        const uid = get('UID');
        if (uid) prev.set(uid, { hash: get('X-SHIOYA-HASH'), seq: parseInt(get('SEQUENCE') || '0', 10), modified: get('LAST-MODIFIED') });
    }
} catch (e) { /* 初めて作るとき */ }

const nowStamp = icsTime(Date.now());
// 試合1件 → VEVENT。names＝その試合に関係する日本人選手（説明の欄に書く）
function eventOf(m) {
    const start = new Date(m.utcDate).getTime();
    const home = teamJP(m.homeTeam.name), away = teamJP(m.awayTeam.name), comp = compJP(m.competition?.code, m.competition?.name);
    const players = [m.homeTeam.name, m.awayTeam.name].flatMap(t => Object.values(dict[t] || {}).map(p => p.full));
    const summary = `${m.tentative ? '（予定）' : ''}${home} vs ${away}（${comp}）`;
    const desc = [
        `日本時間 ${jstText(m.utcDate)}${m.tentative ? '　※時刻は予定です。リーグの発表で変わることがあります' : ''}`,
        players.length ? `日本人選手：${players.join('、')}` : '',
        `しおやフットボール ${SITE}/`
    ].filter(Boolean).join('\n');
    const location = m.venue && m.venue.name ? [m.venue.name, m.venue.city].filter(Boolean).join(', ') : '';
    const uid = `fixture-${m.fixtureId}@football.shioya-soft.com`;
    // 中身の印（これが変わった時だけ SEQUENCE と LAST-MODIFIED を進める）
    const hash = require('crypto').createHash('sha1').update([m.utcDate, summary, desc, location].join('|')).digest('hex').slice(0, 12);
    const old = prev.get(uid);
    const same = old && old.hash === hash;
    const seq = old ? (same ? old.seq : old.seq + 1) : 0;
    const modified = same && old.modified ? old.modified : nowStamp;
    return [
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${modified}`,
        `LAST-MODIFIED:${modified}`,
        `SEQUENCE:${seq}`,
        `DTSTART:${icsTime(start)}`,
        `DTEND:${icsTime(start + 2 * 3600 * 1000)}`,
        `SUMMARY:${escText(summary)}`,
        `DESCRIPTION:${escText(desc)}`,
        ...(location ? [`LOCATION:${escText(location)}`] : []),
        `STATUS:${m.tentative ? 'TENTATIVE' : 'CONFIRMED'}`,
        'TRANSP:TRANSPARENT',
        `X-SHIOYA-HASH:${hash}`,
        'END:VEVENT'
    ];
}
const eventCache = new Map();
const eventLines = m => { if (!eventCache.has(m.fixtureId)) eventCache.set(m.fixtureId, eventOf(m)); return eventCache.get(m.fixtureId); };

function calendar(name, description, matches) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Shioya Soft//Shioya Football//JA',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        `X-WR-CALNAME:${escText(name)}`,
        `X-WR-CALDESC:${escText(description)}`,
        'X-WR-TIMEZONE:Asia/Tokyo',
        'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
        'X-PUBLISHED-TTL:PT12H',
        ...matches.flatMap(eventLines),
        'END:VCALENDAR'
    ];
    return lines.map(fold).join('\r\n') + '\r\n';
}

let written = 0, total = 0;
const keep = new Set();
function write(rel, content) {
    const f = path.join(CAL_DIR, rel);
    keep.add(f);
    total++;
    if (fs.existsSync(f) && fs.readFileSync(f, 'utf8') === content) return;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content, 'utf8');
    written++;
}

const ofTeam = team => upcoming.filter(m => m.homeTeam.name === team || m.awayTeam.name === team);
for (const [team, players] of Object.entries(dict)) {
    const matches = ofTeam(team);
    write(`team/${teamSlug(team)}.ics`, calendar(`${teamJP(team)}の試合日程`, `${teamJP(team)}のこれからの試合（しおやフットボール）。時刻が変わると自動で直ります。`, matches));
    for (const p of Object.values(players)) {
        if (!p.id) continue;
        write(`p/${p.id}.ics`, calendar(`${p.full}の試合日程`, `${p.full}（${teamJP(team)}）のこれからの試合（しおやフットボール）。時刻が変わると自動で直ります。`, matches));
    }
}
write('all.ics', calendar('海外日本人選手の試合日程', '海外でプレーする日本人選手のいるチームの、これからの試合（しおやフットボール）。', upcoming));

// 名簿から外れた選手・チームのファイルは消す（空のカレンダーにしてから消す方が親切だが、まずは単純に）
let removed = 0;
for (const sub of ['p', 'team']) {
    const dir = path.join(CAL_DIR, sub);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (!keep.has(path.join(dir, f))) { fs.unlinkSync(path.join(dir, f)); removed++; }
}
const changed = [...eventCache.values()].filter(l => l.some(x => x === `LAST-MODIFIED:${nowStamp}`)).length;
console.log(`[Calendar] カレンダー登録用のファイル ${total} 件（書き換え ${written}、削除 ${removed}）。試合 ${upcoming.length} 件のうち、中身が変わった試合 ${changed}`);
