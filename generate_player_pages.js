// generate_player_pages.js
// 選手ごとのページ（検索で「選手名 試合日程」などから来てもらう入口）を毎朝作る。
//   public/player/<選手名>/index.html … 1人1ページ（今日・明日の試合、今季成績、試合ごとの記録）
//   public/player/index.html          … 選手一覧（リーグ別）
//   public/league/<slug>/index.html   … リーグ別ページ（今日・明日の試合、今季成績の表、直近7日の結果）
//   public/europe/index.html          … 欧州カップ戦（CL・EL・ECL）の日本人選手
//   public/results/index.html         … 直近1週間の試合結果
//   public/standings/                … 順位表（一覧と大会ごと。数字は update_standings.js）
//   public/sitemap_players.xml        … 上のページのサイトマップ（robots.txt から参照）
// 対象は public/japanese_players.json に載っている選手。辞書から外れた選手のページは消す。
// データは public/data/matches/ の matches_*.json / stats_*.json だけを使う（API は使わない）。

const fs = require('fs');
const path = require('path');
const { LEAGUE_NAME_BY_ID, LEAGUE_INFO, COMPETITION_LABELS, hasNamesakeTeam, TEAM_DISPLAYS, LEAGUE_PAGES, COMPETITION_NAME_TO_KEY } = require('./site_dicts');
const { sportsEventLd } = require('./seo_ld');
const { careerHtml, sidelinedOf } = require('./player_career');
const { readingOf } = require('./kana_reading'); // 50音順の読み（2026-12-18〜）
const { shortServiceList } = require('./public/match_card.js'); // 配信サービスの短い名前（画面のカードと共通。2026-12-19〜）

// ★ シーズン期間（aggregate_season_stats.js の先頭と合わせる。新シーズンは両方を直す）
const SEASON_START_DATE = '2026-08-01';
const SEASON_END_DATE   = '2027-07-01';
const SEASON_LABEL = '2026-27';

const SITE = 'https://football.shioya-soft.com';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MATCHES_DIR = path.join(PUBLIC_DIR, 'data', 'matches');
const PLAYER_DIR = path.join(PUBLIC_DIR, 'player');

// 一覧ページでのリーグの並び順と見出し
const LEAGUE_ORDER = [
    ['PL', 'プレミアリーグ（イングランド）'], ['PD', 'ラ・リーガ（スペイン）'], ['BL1', 'ブンデスリーガ（ドイツ）'],
    ['SA1', 'セリエA（イタリア）'], ['FL1', 'リーグ・アン（フランス）'], ['ELC', 'チャンピオンシップ（イングランド2部）'],
    ['PPL', 'プリメイラ・リーガ（ポルトガル）'], ['DED', 'エールディヴィジ（オランダ）'], ['BSA', 'ジュピラー・プロ・リーグ（ベルギー）'],
    ['SPL', 'スコティッシュ・プレミアシップ（スコットランド）'],
    // 2部など（API のリーグコードは OTHER。大会名で見分ける）
    ['BL2', '2. ブンデスリーガ（ドイツ2部）'], ['SD', 'セグンダ・ディビシオン（スペイン2部）'], ['EL1', 'リーグ・ワン（イングランド3部）'],
    ['SB', 'セリエB（イタリア2部）'], ['FL2', 'リーグ・ドゥ（フランス2部）'], ['BE2', 'チャレンジャー・プロ・リーグ（ベルギー2部）'],
    ['DSL', 'スーペルリーガ（デンマーク）'], ['SSL', 'スーパーリーグ（スイス）'], ['ABL', 'ブンデスリーガ（オーストリア）'],
    ['J1', 'Jリーグ']
];
const MAIN_LEAGUES = LEAGUE_ORDER.map(l => l[0]);

// 順位表（update_standings.js が作る。まだ無ければ、順位の欄とページを出さない）
const { STANDINGS, POINT_ADJUST, STANDINGS_PAGES } = require('./standings_config');
const STND_FILE = path.join(__dirname, 'public', 'data', 'standings', 'standings.json');
const STND = fs.existsSync(STND_FILE) ? JSON.parse(fs.readFileSync(STND_FILE, 'utf8')) : {};
const standingsInfo = code => STANDINGS_PAGES[code] || LEAGUE_PAGES[code];
const standingsUrl = code => `https://football.shioya-soft.com/standings/${standingsInfo(code).slug}/`;
// そのチームの、国内リーグでの今の順位（{ code, row }）。分からなければ null
const leagueRankOf = (team, code) => { const row = code && STND[code] && STND[code].rows.find(r => r.team === team); return row && row.p > 0 ? { code, row } : null; };
// 選手・チームのページに出す1行（どちらも depth 2）
const rankLineHtml = (team, code) => { const r = leagueRankOf(team, code); return r ? `<div class="pp-sub">いまの順位：<a href="../../standings/${standingsInfo(code).slug}/">${standingsInfo(code).name} ${r.row.rank}位</a>（${r.row.p}試合・勝点${r.row.pts}）</div>` : ''; };

const FINISHED = ['FT', 'AET', 'PEN'];
const CANCELLED = ['PST', 'CANC', 'ABD', 'AWD', 'WO'];
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

// ---------- 小さな道具 ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const teamJP = name => TEAM_DISPLAYS[name] || name;
const compJP = (code, name) => (code && code !== 'OTHER' && LEAGUE_INFO[code]) ? LEAGUE_INFO[code].jp
    : ((COMPETITION_LABELS[name] || {}).jp || (LEAGUE_INFO[COMPETITION_NAME_TO_KEY[name]] || {}).jp || name || ''); // 大会名→リーグキー（日本人チームの試合だけなので、同じ名前の他国のリーグとは混ざらない）
const playerUrl = full => `${SITE}/player/${encodeURIComponent(full)}/`;

function jst(utc) {
    const d = new Date(new Date(utc).getTime() + 9 * 3600 * 1000);
    const p = n => String(n).padStart(2, '0');
    return {
        ymd: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
        label: `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`,
        time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`,
        year: d.getUTCFullYear()
    };
}

// 試合の日時（2026-12-17〜、塩谷さんの方針）：日本時間の朝6時までに始まる試合は「前の日の夜の試合」として扱う。
// 日付は前の日にし、時刻は「29:00」のように24を足して書く（例：12/18(金) 05:00 → 12/17(木) 29:00）。形は jst() と同じ。
// ヨーロッパの夜の試合が、日本の朝の更新の時点では「昨日の試合」になるため。試合以外の日付（誕生日・更新日など）は jst() のまま
function mjst(utc) {
    const real = new Date(new Date(utc).getTime() + 9 * 3600 * 1000);
    const d = real.getUTCHours() < 6 ? new Date(real.getTime() - 24 * 3600 * 1000) : real;
    const p = n => String(n).padStart(2, '0');
    const h = real.getUTCHours() < 6 ? real.getUTCHours() + 24 : real.getUTCHours();
    return {
        ymd: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
        label: `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`,
        time: `${p(h)}:${p(real.getUTCMinutes())}`,
        year: d.getUTCFullYear()
    };
}

const { FLAG_OF, NAT_OF, addFlags } = require('./player_flags.js'); // 今は別の国の代表に入っている選手の国旗
function writeIfChanged(file, content) {
    if (file.endsWith('.html')) content = addFlags(content);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
    return true;
}

// ---------- データ読み込み ----------
const dict = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'japanese_players.json'), 'utf8'));
const players = []; // { full, short, team }
for (const [team, ps] of Object.entries(dict)) {
    for (const p of Object.values(ps)) players.push({ full: p.full, short: p.short, team, id: p.id || null });
}

const matchLookup = {};
const matchFiles = fs.readdirSync(MATCHES_DIR).filter(f => /^matches_\d{8}\.json$/.test(f)).sort();
for (const f of matchFiles) {
    try {
        const ms = JSON.parse(fs.readFileSync(path.join(MATCHES_DIR, f), 'utf8')).response?.matches || [];
        const day = f.slice(8, 16);
        for (const m of ms) if (!hasNamesakeTeam(m)) matchLookup[m.fixtureId] = { ...m, _day: day }; // _day＝過去の結果ページ（archive/YYYYMMDD）の日付
    } catch (e) { console.log(`[Player] ${f} を読めませんでした（飛ばします）`); }
}

// 選手名 → その選手の今季の出場記録
const records = {};
for (const f of fs.readdirSync(MATCHES_DIR).filter(f => /^stats_\d{8}\.json$/.test(f))) {
    let stats;
    try { stats = JSON.parse(fs.readFileSync(path.join(MATCHES_DIR, f), 'utf8')).stats || []; } catch (e) { continue; }
    for (const s of stats) {
        const m = matchLookup[s.fixtureId];
        if (!m || !m.utcDate) continue;
        const day = m.utcDate.substring(0, 10);
        if (day < SEASON_START_DATE || day > SEASON_END_DATE) continue;
        (records[s.name] = records[s.name] || {})[s.fixtureId] = { stat: s, match: m }; // 同じ試合の重複は1件に
    }
}

// その選手が最後に試合のメンバー（出場かベンチ）に入った日（UTC の日付）。けがの「離脱中」の判定に使う（player_career.js）
const lastSeenYmd = p => Object.values(records[p.full] || {}).reduce((d, r) => { const x = r.match.utcDate.substring(0, 10); return x > d ? x : d; }, '');

// 今から先の試合。public/data/schedule/upcoming.json（build_schedule.js が作る今季残りの日程）があればそれを、
// 無ければ保存してある前日〜翌日の試合を使う。tentative＝開始時刻がまだ仮（表示に「予定」と添える）
const nowMs = Date.now();
const SCHEDULE_FILE = path.join(PUBLIC_DIR, 'data', 'schedule', 'upcoming.json');
const upcomingAll = (fs.existsSync(SCHEDULE_FILE) ? JSON.parse(fs.readFileSync(SCHEDULE_FILE, 'utf8')).matches : Object.values(matchLookup))
    .filter(m => new Date(m.utcDate).getTime() > nowMs - 2 * 3600 * 1000 && !FINISHED.includes(m.status) && !CANCELLED.includes(m.status) && !hasNamesakeTeam(m))
    .sort((a, b) => a.utcDate.localeCompare(b.utcDate));
const NEXT_DETAIL = 3;   // 選手ページで詳しく出す試合の数（残りは「今後の日程」の表）
const LD_EVENTS = 5;     // 構造化データにする試合の数（ページが重くならないように）
const timeText = m => `${mjst(m.utcDate).time}${m.tentative ? '（予定）' : ''}`;
const TENTATIVE_NOTE = '「予定」の時刻は仮のもので、リーグの発表で変わることがあります。';

// 試合 → リーグ別ページのキー（国内リーグでなければ null）
const leagueKeyOfMatch = m => {
    const code = m.competition?.code;
    if (code && code !== 'OTHER' && MAIN_LEAGUES.includes(code)) return code;
    return COMPETITION_NAME_TO_KEY[m.competition?.name] || null;
};
// チーム → 所属リーグ（今季そのチームがいちばん多く戦っているリーグ）。
// 選手本人の出場記録ではなくチームの試合で決めるので、けがで出場0の選手も正しいリーグに入る
const teamLeague = {};
{
    const count = {};
    for (const m of Object.values(matchLookup)) {
        if (!m.utcDate || m.utcDate.substring(0, 10) < SEASON_START_DATE) continue;
        const key = leagueKeyOfMatch(m);
        if (!key) continue;
        for (const t of [m.homeTeam.name, m.awayTeam.name]) {
            if (!dict[t]) continue;
            (count[t] = count[t] || {})[key] = (count[t][key] || 0) + 1;
        }
    }
    for (const [t, c] of Object.entries(count)) teamLeague[t] = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
}

// ---------- 日本での配信（public/data/broadcasts.json。手で編集するデータ） ----------
let BROADCASTS = { byCode: {}, byName: {}, note: '' };
try { BROADCASTS = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'broadcasts.json'), 'utf8')); } catch (e) { console.log('[Player] broadcasts.json を読めませんでした（視聴方法は出しません）'); }
const ENGLAND = ['PL', 'ELC'];
// 試合（とその試合の日本人のいるチーム）→ 配信の項目
function competitionBroadcast(m, team) {
    const code = m.competition?.code;
    if (code && code !== 'OTHER' && BROADCASTS.byCode[code]) return BROADCASTS.byCode[code];
    const e = BROADCASTS.byName[m.competition?.name];
    if (!e) return null;
    if (e.englandOnly && !ENGLAND.includes(teamLeague[team])) return null; // League Cup は他国の大会も同じ名前
    return e;
}
// 1試合ごとの配信（無料中継など）。日本時間の日付＋チーム2つ（順不同）で探す
function matchBroadcast(m) {
    const day = new Date(new Date(m.utcDate).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    return (BROADCASTS.byMatch || []).find(b => b.date === day && b.teams.includes(m.homeTeam.name) && b.teams.includes(m.awayTeam.name)) || null;
}
// その試合の配信：1試合ごとの分を先に、続けて大会の分（同じサービスは重ねない）
function broadcastFor(m, team) {
    const one = matchBroadcast(m), comp = competitionBroadcast(m, team);
    if (!one && !comp) return null;
    const services = [...(one ? one.services : [])];
    for (const sv of (comp ? comp.services : [])) if (!services.some(x => x.name === sv.name)) services.push(sv);
    return { name: comp ? comp.name : '', services };
}
const servicesText = e => e.services.map(sv => `${sv.name}（${sv.type}）`).join('、');
// 「視聴：」の行用（無料は赤い太字で目立たせる。中で esc 済み）
// 配信サービスの名前に公式サイトのリンクを付ける。広告（アフィリエイト）のリンクが登録されていれば、そちらを「（広告）」と書いて使う
// （ステルスマーケティングの規制のため、広告と分かるように書く。broadcasts.json の serviceLinks。2026-12-17〜）
const serviceLink = (name, label = name) => {
    const L = (BROADCASTS.serviceLinks || {})[name];
    if (L && L.affiliateUrl) return `<a href="${esc(L.affiliateUrl)}" target="_blank" rel="sponsored noopener">${esc(label)}（広告）</a>`;
    if (L && L.url) return `<a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
    return esc(label);
};
// 「視聴：」の行は短く：名前は U-NEXT・DAZN などに、有料・一部無料は名前だけ、無料の試合だけ「ABEMA 無料」と強調。同じ名前は1つに（2026-12-19 塩谷さん。
// 「海外サッカーを日本で観る方法」の表などはサービス名・料金を正しく書くため今まで通り）
const servicesHtml = e => shortServiceList(e.services).map(sv => { const l = serviceLink(sv.from, sv.name);
    return sv.type === '無料' ? `<b class="free">${l} 無料</b>` : l; }).join('、');
// 日本での配信を確かめられなかったリーグの、公式サイトへのリンク（broadcasts.json の officialLinks。2026-12-17〜）
const officialLinkHtml = code => { const o = (BROADCASTS.officialLinks || {})[code]; return o && o.url ? `<div class="pp-line">リーグ公式：<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.label)}</a></div>` : ''; };
// 出典のリンク（broadcasts.json の source）
const sourceHtml = e => e && e.source && e.source.url ? `<div class="pp-line" style="font-size:0.8rem;">出典：<a href="${esc(e.source.url)}" target="_blank" rel="noopener">${esc(e.source.label)}</a></div>` : '';
// 視聴方法の表（大会ごと）
function broadcastTableHtml(entries) {
    if (!entries.length) return '';
    return entries.map(e => `
            <div class="pp-match">
                <div class="pp-match-head">${esc(e.name)}</div>
                ${e.services.map(sv => `<div class="pp-line"><b>${serviceLink(sv.name)}</b>：${esc(sv.type)}${sv.price ? `（${esc(sv.price)}）` : ''}${sv.note ? ` ・ ${esc(sv.note)}` : ''}</div>`).join('')}${sourceHtml(e)}
            </div>`).join('') + `
            <div class="pp-note">${esc(BROADCASTS.note || '')}（${esc(BROADCASTS.checked || '')} 時点）</div>
            <div class="pp-note web-only"><a href="../../watch/">ほかのリーグ・大会も含めた「海外サッカーを日本で観る方法」</a></div>`;
}
// チームが今季戦っている大会の配信の項目（リーグ → 欧州カップ → 国内カップの順。重複なし）
function teamBroadcasts(team) {
    const seen = new Map();
    const ms = Object.values(matchLookup).filter(m => m.utcDate && m.utcDate.substring(0, 10) >= SEASON_START_DATE && (m.homeTeam.name === team || m.awayTeam.name === team));
    const order = e => (Object.values(BROADCASTS.byCode).indexOf(e) >= 0 ? 0 : 1);
    for (const m of ms) { const e = competitionBroadcast(m, team); if (e && !seen.has(e.name)) seen.set(e.name, e); }
    const lg = teamLeague[team] && BROADCASTS.byCode[teamLeague[team]];
    const list = [...seen.values()].sort((a, b) => order(a) - order(b));
    if (lg) { const i = list.indexOf(lg); if (i > 0) { list.splice(i, 1); list.unshift(lg); } }
    return list;
}

// ---------- 昨シーズン（2025-26）の成績とプロフィール ----------
// data_raw/players_2025/<選手番号>.json（fetch_season_data.js lastseason が有料版の期間に保存。非公開）から作る。無ければ出さない
const LAST_SEASON_LABEL = '2025-26';
// 暦年（2月〜12月）で行う日本の大会。API の「2025年シーズン」は 2025-26 ではなく 2025年の1年分になる
const JAPAN_COMPS = ['J1リーグ', 'J2リーグ', 'ルヴァンカップ', 'スーパーカップ（日本）'];
const POSITION_JP = { Goalkeeper: 'GK', Defender: 'DF', Midfielder: 'MF', Attacker: 'FW', Forward: 'FW' };
function lastSeasonOf(p) {
    if (!p.id) return null;
    // 昨季のデータが無い選手（今季に入ってから海外へ来た選手など）は、今季のデータからプロフィールだけ作る
    let f = path.join(__dirname, 'data_raw', 'players_2025', `${p.id}.json`), profileOnly = false;
    if (!fs.existsSync(f)) { f = path.join(__dirname, 'data_raw', 'players_2026', `${p.id}.json`); profileOnly = true; }
    if (!fs.existsSync(f)) return null;
    const r = (JSON.parse(fs.readFileSync(f, 'utf8')).response || [])[0];
    if (!r) return null;
    // 昨季の返事に名前や生年月日が入っていない選手（高岡伶颯）は、今季の返事から補う
    if (!r.player.lastname || !(r.player.birth && r.player.birth.date)) {
        try {
            const now = JSON.parse(fs.readFileSync(path.join(__dirname, 'data_raw', 'players_2026', `${p.id}.json`), 'utf8')).response[0];
            if (now && now.player.lastname) r.player = now.player;
        } catch (e) { /* 無ければそのまま */ }
    }
    const compName = l => LEAGUE_NAME_BY_ID[l.id] || (/E-1/.test(l.name || '') ? 'E-1選手権' : null) || (COMPETITION_LABELS[l.name] || {}).jp || l.name;
    const rows = (profileOnly ? [] : (r.statistics || []))
        .filter(s => s.league && s.league.id !== 667 && !/^(England|Germany|Denmark) U\d+$/.test(s.team.name) && (s.games.appearences || 0) > 0) // 667＝クラブの親善試合。イングランドの年代別代表（ローリングス・ルーク）はクラブの成績に数えない
        .map(s => ({ comp: compName(s.league), team: teamJP(s.team.name), national: /^Japan/.test(s.team.name),
            apps: s.games.appearences || 0, minutes: s.games.minutes || 0, goals: s.goals.total || 0, assists: s.goals.assists || 0, position: s.games.position }))
        .sort((a, b) => (a.national - b.national) || b.apps - a.apps);
    const club = rows.filter(x => !x.national).reduce((t, x) => ({ apps: t.apps + x.apps, goals: t.goals + x.goals, assists: t.assists + x.assists, minutes: t.minutes + x.minutes }), { apps: 0, goals: 0, assists: 0, minutes: 0 });
    const posCount = {};
    for (const s of r.statistics || []) if (s.games.position) posCount[s.games.position] = (posCount[s.games.position] || 0) + (s.games.appearences || 0) + 0.1;
    const pos = Object.entries(posCount).sort((a, b) => b[1] - a[1])[0];
    // 背番号と今のポジションは、今季の登録選手の一覧（data_raw/squads/<チーム番号>.json）から
    let number = null, nowPos = null;
    try {
        const ids = JSON.parse(fs.readFileSync(path.join(__dirname, 'data_raw', 'player_ids.json'), 'utf8'));
        const me = Object.values(ids).find(v => v.id === p.id);
        const sq = me && JSON.parse(fs.readFileSync(path.join(__dirname, 'data_raw', 'squads', `${me.teamId}.json`), 'utf8')).response[0];
        const x = sq && sq.players.find(y => y.id === p.id);
        // 移籍した直後（登録一覧が前のクラブのまま）は、前のクラブの背番号を出さない（2026-12-30〜）
        if (x) { number = me.team === p.team ? x.number || null : null; nowPos = POSITION_JP[x.position] || null; }
    } catch (e) { /* 一覧が無ければ出さない */ }
    return { profileOnly, rows, club, roman: [r.player.firstname, r.player.lastname].filter(Boolean).join(' '), first: r.player.firstname || '', family: r.player.lastname || '', birth: r.player.birth && r.player.birth.date, height: parseInt(r.player.height, 10) || null, weight: parseInt(r.player.weight, 10) || null,
        number, position: nowPos || (pos ? POSITION_JP[pos[0]] : null) };
}
// 生年月日 → 「1998年6月16日」と年齢（年齢は日本時間の今日で数える）
function birthInfo(date) {
    if (!date) return null;
    const [y, m, d] = date.split('-').map(Number);
    const t = new Date(Date.now() + 9 * 3600 * 1000);
    let age = t.getUTCFullYear() - y;
    if (t.getUTCMonth() + 1 < m || (t.getUTCMonth() + 1 === m && t.getUTCDate() < d)) age--;
    return { text: `${y}年${m}月${d}日`, age };
}

// 選手の紹介文（public/data/player_notes.json。手で編集。公式発表で確かめたことだけを、出典つきで書く。2026-12-23〜）。
// 紹介文のある選手は、今季の出場が無くても中身があるので検索に出す。
//   number   … 背番号（API の登録一覧が誤っているときだけ書く）
//   seasonLead … 今季の記録がまだ無い選手の、冒頭の今季の文（いつの時点かも書く。記録が付いたら自動でふつうの文に戻る）
//   profile … API に登録情報の無い選手の { birth, height, weight, position }（公式の数字）
//   nextNote … 「次の試合」の下の注意 { text, until }（until の日を過ぎたら自動で消える）
//   statsNote … 今季の成績の欄に足す注記（どの試合が入っていないか）
//   hideStats … 元データに選手ごとの記録が無いリーグの選手。0 が並ぶと出ていないように見えるので、成績の数字と試合ごとの記録を出さない（記録が付いたら自動で出る）
//   youthOnly … 過去のシーズンが下部組織の試合だけの選手。API には一部の試合しか無く、少なく見えるので、過去のシーズンの成績を出さない
const PLAYER_NOTES = (() => { try { return JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'player_notes.json'), 'utf8')).players || {}; } catch (e) { console.log(`[Page][Warn] 選手の紹介文を読めませんでした：${e.message}`); return {}; } })();

// ---------- 1人分の集計 ----------
function buildPlayer(p) {
    const recs = Object.values(records[p.full] || {}).sort((a, b) => b.match.utcDate.localeCompare(a.match.utcDate));
    const total = { apps: 0, minutes: 0, goals: 0, assists: 0, ratingSum: 0, ratingCount: 0 };
    const leagueCount = {};
    for (const { stat } of recs) {
        const min = parseInt(stat.minutes || 0);
        if (min > 0) total.apps++;
        total.minutes += min;
        total.goals += parseInt(stat.goals || 0);
        total.assists += parseInt(stat.assists || 0);
        const r = parseFloat(stat.rating);
        if (!isNaN(r) && r > 0) { total.ratingSum += r; total.ratingCount++; }
        if (MAIN_LEAGUES.includes(stat.compCode)) leagueCount[stat.compCode] = (leagueCount[stat.compCode] || 0) + 1;
    }
    // 所属リーグ：チームの試合から決めたもの → なければ本人が今季いちばん多く出ている国内リーグ → 今日・明日の試合
    let league = teamLeague[p.team] || Object.entries(leagueCount).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const upcoming = upcomingAll.filter(m => m.homeTeam.name === p.team || m.awayTeam.name === p.team);
    if (!league) league = upcoming.map(m => m.competition.code).find(c => MAIN_LEAGUES.includes(c)) || null;
    const lastDay = recs[0] ? recs[0].match.utcDate.substring(0, 10) : null;
    return { ...p, recs, total, league, upcoming, lastDay, last: withNoteProfile(p, lastSeasonOf(p)) };
}

// 紹介文の profile（公式の数字）で、API に無い登録情報を補う
function withNoteProfile(p, last) {
    const f = PLAYER_NOTES[p.full]?.profile;
    if (!f) return last;
    return { profileOnly: true, rows: [], club: { apps: 0, goals: 0, assists: 0, minutes: 0 }, roman: '', first: '', family: '', number: null, ...(last || {}), ...f, fromNote: !!f.birth };
}
const built = players.map(buildPlayer);
// 今季まだ1分も出ていない選手のページは中身が薄いので、検索に出さない（出場したら自動で戻る）
// 英語名の不一致で、2026-12-15 までの出場記録が欠けている選手（名前の照合は 2026-12-16 に修正済み）。
// 取り直し（refetch_stats.js）の一覧 tools/refetch_queue.json に、その選手のチームの試合が残っている間は
// 「記録を取り込み中」と書き、出場0だった3人のページは検索にも出さない。取り直しが終われば自動で外れる
const PARTIAL_LIST = ['堂安律', '齋藤俊輔', '伊藤洋輝', '伊東純也', '伊藤涼太郎'];
const HIDDEN_LIST = ['堂安律', '齋藤俊輔', '伊藤洋輝'];
const pendingTeams = new Set();
try { for (const q of JSON.parse(fs.readFileSync(path.join(__dirname, 'tools', 'refetch_queue.json'), 'utf8'))) q.teams.forEach(t => pendingTeams.add(t)); } catch (e) { /* 一覧が無い＝取り直しは終わっている */ }
const PARTIAL_RECORDS = built.filter(p => PARTIAL_LIST.includes(p.full) && pendingTeams.has(p.team)).map(p => p.full);
const HIDDEN_UNTIL_REFETCH = PARTIAL_RECORDS.filter(n => HIDDEN_LIST.includes(n));
// 今季の出場が無い選手のページは検索に出さない（中身が薄いため）。ただし、名前でよく検索される選手で、けがの状況・次の試合・昨季の成績・経歴が
// そろっているページは出す（「三笘薫 試合出てない」などの検索に答える。2026-12-23）
const INDEX_ANYWAY = ['三笘薫', '遠藤航'];
function notesHtml(p) {
    const n = PLAYER_NOTES[p.full];
    if (!n) return '';
    const [y, m, d] = n.checked.split('-').map(Number);
    return `
        <section class="pp-card">
            <h2>${esc(p.full)}とは</h2>
            <p class="pp-lead">${esc(n.lead)}</p>${n.items.map(([k, v]) => `
            <p class="pp-lead"><b>${esc(k)}</b><br>${esc(v)}</p>`).join('')}
            <div class="pp-note">${y}年${m}月${d}日に確認。出典：${n.sources.map(([label, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`).join('、')}</div>
        </section>
`;
}
// アルファベットの名前（選手ページの名前の下と JSON-LD。2026-12-23〜）。API の firstname・lastname から。長音の記号は外す（Dōan → Doan）。
// API に無い選手・ふだんの表記と違う選手だけ、公式の表記を確かめて ROMAN_FIX に書く
const ROMAN_FIX = { 'ンワディケ・ウチェブライアン世雄': 'Brian Nwadike', '長田澪': 'Mio Backhaus', 'トビアス・ストーム': 'Tobias Storm', '安部大晴': 'Taisei Abe', '高橋仁胡': 'Niko Takahashi', '山本天翔': 'Takato Yamamoto', '村松秀司': 'Shuji Muramatsu' };
const romanOf = p => ROMAN_FIX[p.full] || String(p.last?.roman || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const alternateNames = p => [...new Set([...(PLAYER_NOTES[p.full]?.aliases || []), romanOf(p)].filter(Boolean))];
const isThin = p => (p.total.apps === 0 && !INDEX_ANYWAY.includes(p.full) && !PLAYER_NOTES[p.full]) || HIDDEN_UNTIL_REFETCH.includes(p.full);
const teammatesOf = p => built.filter(o => o.team === p.team && o.full !== p.full);

// ---------- HTML ----------
// 2026-12-17 作り直し：箱（カード）をやめ、まとまりは線（var(--line)）と余白で区切る。色はすべて common.css の役割の色
const STYLE = `
        body { padding-bottom: 40px; }
        .breadcrumb-nav { max-width: 560px; margin: 10px auto 0; padding: 0 16px; font-size: 0.8rem; color: var(--sub); }
        .breadcrumb-nav a { color: var(--sub); text-decoration: underline; }
        .pp-wrap { max-width: 560px; margin: 0 auto; padding-left: 16px; padding-right: 16px; color: var(--text); }
        .pp-card { padding: 16px 0; border-bottom: 1px solid var(--line); }
        .pp-card h2 { font-size: 1.05rem; font-weight: normal; margin: 0 0 8px; color: var(--text); }
        .pp-profile { text-align: center; }
        .pp-name { font-size: 1.5rem; font-weight: bold; margin: 4px 0; }
        .pp-sub { font-size: 0.95rem; color: var(--sub); }
        .pp-lead { font-size: 0.85rem; margin: 10px 0 0; line-height: 1.7; text-align: left; }
        .pp-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px 8px; text-align: center; }
        .pp-stat b { display: block; font-size: 1.35rem; }
        .pp-stat span { font-size: 0.75rem; color: var(--sub); }
        .pp-match { border-top: 1px solid var(--line); padding: 10px 0; font-size: 0.9rem; }
        .pp-match:first-of-type { border-top: none; }
        .pp-match-head { font-size: 0.78rem; color: var(--sub); }
        .pp-match-main { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 3px; }
        .pp-score { font-weight: bold; white-space: nowrap; }
        .pp-line { font-size: 0.82rem; margin-top: 3px; }
        .badge { font-size: 0.72em; padding: 0 5px; border: 1px solid var(--line); border-radius: 4px; margin-right: 4px; color: var(--sub); white-space: nowrap; }
        .b-start { color: var(--text); }
        .b-goal { color: var(--good); border-color: var(--good); }
        .b-ast { color: var(--accent); border-color: var(--accent); }
        .pp-empty { color: var(--sub); font-size: 0.9rem; text-align: center; padding: 10px 0; }
        .pp-links a { display: inline-block; margin: 4px 14px 4px 0; }
        .pp-league { margin-top: 12px; }
        .pp-league h3 { font-size: 0.95rem; font-weight: normal; margin: 0 0 2px; color: var(--sub); }
        .pp-note { font-size: 0.75rem; color: var(--sub); text-align: center; margin: 10px 0; line-height: 1.6; }
        .pp-back { text-align: center; margin: 20px 0; }
        .pp-table-wrap { overflow-x: auto; }
        .pp-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
        .pp-table th { color: var(--sub); font-weight: normal; font-size: 0.8rem; padding: 6px 4px; border-bottom: 1px solid var(--line); }
        .pp-table td { padding: 6px 4px; text-align: center; border-bottom: 1px solid var(--line); }
        .pp-table tbody tr:last-child td { border-bottom: none; }
        .pp-table .pl { text-align: left; }
        .pp-table td.pl span { font-size: 0.75rem; color: var(--sub); }
        .pp-sub a, .pp-league h3 a { color: inherit; }
        .pp-prof { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 6px; margin-top: 14px; text-align: center; }
        .pp-prof span { display: block; font-size: 0.7rem; color: var(--sub); }
        .pp-prof b { font-size: 0.85rem; font-weight: normal; }
        .pp-wrap a.jp { color: var(--accent); }
        .pp-wrap .pp-dim, .pp-wrap a.pp-dim { color: var(--sub); font-weight: normal; }
        .pp-wrap .free { color: var(--good); }
        /* 並べ替え・絞り込み・リーグの切り替え（選手一覧・今週の試合日程・順位表の一覧） */
        .pl-sort button, .sf-bar button, .st-bar a {
            font: inherit; font-size: 0.8rem; padding: 3px 9px; border-radius: 6px; cursor: pointer; text-decoration: none;
            border: 2px solid var(--frame); background: none; color: var(--text);
        }
        /* 選んでいる物は塗る（トップの日付のタブと同じ形。2026-12-17） */
        .pl-sort button.on, .sf-bar button.on, .st-bar a.on { background: var(--chip-bg); color: var(--chip-text); border-color: var(--frame); }`;

// appH1：アプリで出すときの短い題（検索向けの言葉を省く。theme.js が差し替える。2026-12-18 塩谷さんと決めた）
// iPhone アプリ（App Store）へのリンク（ページの下）。Safari の「アプリで開く」の帯（Smart App Banner）は、実機で出ず、出ても予定の上に入るので使わない（2026-12-23）
const APP_STORE_ID = '6767739486';
const APP_STORE_URL = `https://apps.apple.com/jp/app/id${APP_STORE_ID}`;
// カレンダー登録（generate_calendars.js が作る public/cal/…ics を購読する。2026-12-23〜）。kind＝'p/<選手番号>' か 'team/<チームのスラッグ>'
// Google の住所（render?cid=webcal://…）は Google の文書に無い形（広く使われている。変わったら直す）
function calButtons(kind, name) {
    const ics = `football.shioya-soft.com/cal/${kind}.ics`;
    return `
            <div class="cal-btns web-only">
                <a href="webcal://${ics}" data-cal="apple" data-cal-name="${esc(name)}">カレンダーに登録（iPhone・Mac）</a>
                <a href="https://calendar.google.com/calendar/render?cid=webcal://${ics}" target="_blank" rel="noopener" data-cal="google" data-cal-name="${esc(name)}">Google カレンダーに登録</a>
            </div>
            <div class="pp-note web-only">登録すると、これからの試合がカレンダーに入ります。試合の時刻が変わったときも、カレンダーの方が自動で直ります（反映まで半日〜1日ほど）。</div>`;
}
function pageShell({ title, description, canonical, depth, h1, appH1, breadcrumbHtml, jsonLd, body, noindex = false }) {
    const up = '../'.repeat(depth);
    return `<!DOCTYPE html>
<html lang="ja">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${canonical}">
    <meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow'}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${SITE}/ogp.png">
    <meta property="og:site_name" content="しおやフットボール">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">
    ${JSON.stringify(jsonLd)}
    </script>
    <link rel="icon" href="/favicon.ico" sizes="48x48">
    <link rel="icon" type="image/png" href="/favicon-192.png" sizes="192x192">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="manifest" href="/manifest.webmanifest">
    <meta name="theme-color" content="#D5CBB7">
    <link rel="alternate" type="application/rss+xml" title="しおやフットボール｜海外日本人選手のゴール・アシスト" href="${SITE}/feed.xml">
    <link rel="preload" href="${up}font/split/shioya-hand.0.woff2" as="font" type="font/woff2" crossorigin>
    <script src="${up}theme.js?v=2026122306"></script>
    <link rel="stylesheet" href="${up}common.css?v=2026122306">
    <style>${STYLE}
    </style>
    <script src="/ga.js" defer></script>
    <script src="${up}engage.js?v=2026122304" defer></script>
</head>
<body>
    <header class="top-bar">
        <h1${appH1 ? ` data-app-title="${appH1}"` : ''}>${h1}</h1>
    </header>
    <nav class="breadcrumb-nav web-only" aria-label="パンくずリスト">${breadcrumbHtml}</nav>
    <main class="pp-wrap">
${body}
        <div class="pp-back web-only"><a href="${up}index.html">今日の日本人選手の試合日程を見る</a></div>
        <div class="pp-note web-only"><a href="${up}results/">直近1週間の結果</a> ／ <a href="${up}standings/">順位表</a> ／ <a href="${up}europe/">CL・ELの日本人</a> ／ <a href="${up}ranking/">得点ランキング</a> ／ <a href="${up}about/">このサイトについて</a> ／ <a href="${up}watch/">日本で観る方法</a> ／ <a href="${APP_STORE_URL}" data-app-link="footer" rel="noopener">iPhone アプリ</a> ／ 運営：<a href="https://shioya-soft.com/">しおやソフト</a></div>
    </main>
    <!-- 下部メニュー（ほかのページと同じ） -->
    <div class="bottom-menu">
        <a class="menu-btn btn-schedule" href="${up}index.html">試合日程</a>
        <a class="menu-btn btn-results" href="${up}performance.html">昨日の<br>日本人</a>
        <a class="menu-btn btn-calendar" href="${up}best11.html">今週の<br>日本代表</a>
        <a class="menu-btn btn-players" href="${up}player/">選手<br>一覧</a>
        <a class="menu-btn btn-transfer" href="${up}transfer.html">移籍情報</a>
    </div>
</body>
</html>
`;
}

// これからの試合の構造化データ（会場の分かっている試合だけ）
const eventsLd = (matches, pageUrl) => matches.map(m => sportsEventLd(m, pageUrl, teamJP, compJP(m.competition?.code, m.competition?.name))).filter(Boolean);

const archiveLink = day => (day && fs.existsSync(path.join(PUBLIC_DIR, 'archive', day, 'index.html')))
    ? ` ・ <a href="../../archive/${day}/index.html">この日の結果一覧</a>` : '';

// 直近の試合を1文で（「選手名 結果」「選手名 昨日」などの検索向け）
function latestSentence(p) {
    const r = p.recs[0];
    if (!r) return '';
    const m = r.match, st = r.stat, t = mjst(m.utcDate);
    const isHome = m.homeTeam.name === p.team, isAway = m.awayTeam.name === p.team;
    const opp = isHome ? teamJP(m.awayTeam.name) : isAway ? teamJP(m.homeTeam.name) : `${teamJP(m.homeTeam.name)}対${teamJP(m.awayTeam.name)}`;
    const h = m.score?.fullTime?.home, a = m.score?.fullTime?.away;
    const score = (h === null || h === undefined) ? '' : (isAway ? `${a}-${h}` : `${h}-${a}`);
    const min = parseInt(st.minutes || 0), g = parseInt(st.goals || 0), as = parseInt(st.assists || 0), rt = parseFloat(st.rating);
    let what;
    if (min === 0) what = 'ベンチ入りしましたが、出場はありませんでした';
    else {
        const parts = [`${min}分出場`];
        if (g > 0) parts.push(`${g}ゴール`);
        if (as > 0) parts.push(`${as}アシスト`);
        if (!isNaN(rt) && rt > 0) parts.push(`評価点${rt.toFixed(1)}`);
        what = parts.join('・') + 'でした';
    }
    const side = isHome ? 'ホーム' : isAway ? 'アウェイ' : '';
    return `直近の試合は${t.year}年${t.label.replace('/', '月').replace('(', '日(')}の${compJP(st.compCode, m.competition?.name)}、${opp}戦${side ? `（${side}${score ? '、' + score : ''}）` : ''}で、${what}。`;
}

// 次の試合を1文で（「選手名 次の試合」などの検索向け）
function nextSentence(p) {
    const m = p.upcoming[0];
    if (!m) return '';
    const t = mjst(m.utcDate), home = m.homeTeam.name === p.team;
    return `次の試合は${t.label.replace('/', '月').replace('(', '日(')}の${compJP(m.competition?.code, m.competition?.name)}、${teamJP(home ? m.awayTeam.name : m.homeTeam.name)}戦（${home ? 'ホーム' : 'アウェイ'}）で、日本時間${t.time}キックオフ${m.tentative ? '予定' : ''}です。`;
}

const mdJP = t => t.label.replace(/\(.\)/, '').replace(/^(\d+)\/(\d+)$/, '$1月$2日');
// 検索結果に出る説明文（毎朝変わる）：次の試合・直近の試合・今季の数字を短く（2026-12-17〜）
function descriptionOf(p, tJP, lgJP) {
    const parts = [`${p.full}（${tJP}${lgJP ? '・' + lgJP.replace(/（.*）/, '') : ''}）の試合日程・結果・成績。`];
    const m = p.upcoming[0];
    if (m) {
        const t = mjst(m.utcDate), home = m.homeTeam.name === p.team;
        parts.push(`次の試合は${mdJP(t)}の${compJP(m.competition?.code, m.competition?.name)}・${teamJP(home ? m.awayTeam.name : m.homeTeam.name)}戦（日本時間${t.time}${m.tentative ? '予定' : ''}）。`);
    }
    const r = p.recs[0];
    if (r) {
        const t = mjst(r.match.utcDate), home = r.match.homeTeam.name === p.team, isTeam = home || r.match.awayTeam.name === p.team;
        const min = parseInt(r.stat.minutes || 0), g = parseInt(r.stat.goals || 0), as = parseInt(r.stat.assists || 0);
        const opp = isTeam ? `${teamJP(home ? r.match.awayTeam.name : r.match.homeTeam.name)}戦` : `${teamJP(r.match.homeTeam.name)}対${teamJP(r.match.awayTeam.name)}戦`; // 移籍前のクラブの試合は両チームを書く
        parts.push(`直近は${mdJP(t)}の${opp}で${min > 0 ? `${min}分出場${g ? `・${g}ゴール` : ''}${as ? `・${as}アシスト` : ''}` : '出場なし'}。`);
    }
    if (p.total.apps > 0) parts.push(`${SEASON_LABEL}シーズンは${p.total.apps}試合${p.total.goals}ゴール${p.total.assists}アシスト。`);
    return parts.join('');
}

function matchRow(rec, p) {
    const { stat, match: m } = rec;
    const t = mjst(m.utcDate);
    const isHome = m.homeTeam.name === p.team;
    const isAway = m.awayTeam.name === p.team;
    const h = m.score?.fullTime?.home, a = m.score?.fullTime?.away;
    const score = (h === null || h === undefined) ? '-' : `${h} - ${a}`;
    let vs;
    if (isHome) vs = `vs ${esc(teamJP(m.awayTeam.name))}（ホーム）`;
    else if (isAway) vs = `vs ${esc(teamJP(m.homeTeam.name))}（アウェイ）`;
    else vs = `${esc(teamJP(m.homeTeam.name))} vs ${esc(teamJP(m.awayTeam.name))}`;
    const min = parseInt(stat.minutes || 0);
    // ※ API の先発フラグ（starter）は当てにならない（数分の出場でも先発になる）ので使わない
    const role = min === 0 ? '<span class="badge b-none">出場なし</span>' : '<span class="badge b-start">出場</span>';
    const g = parseInt(stat.goals || 0), as = parseInt(stat.assists || 0);
    const r = parseFloat(stat.rating);
    const parts = [role];
    if (min > 0) parts.push(`${min}分`);
    if (g > 0) parts.push(`<span class="badge b-goal">${g}ゴール</span>`);
    if (as > 0) parts.push(`<span class="badge b-ast">${as}アシスト</span>`);
    if (!isNaN(r) && r > 0) parts.push(`評価点 ${r.toFixed(1)}`);
    return `
            <div class="pp-match">
                <div class="pp-match-head">${t.year}/${t.label} ${t.time} ・ ${esc(compJP(stat.compCode, m.competition?.name))}${archiveLink(m._day)}</div>
                <div class="pp-match-main"><span class="pp-vs">${vs}</span><span class="pp-score">${score}</span></div>
                <div class="pp-line">${parts.join(' ')}</div>
            </div>`;
}

function upcomingRow(m, p) {
    const t = mjst(m.utcDate);
    const isHome = m.homeTeam.name === p.team;
    const opp = teamJP(isHome ? m.awayTeam.name : m.homeTeam.name);
    return `
            <div class="pp-match">
                <div class="pp-match-head">${esc(compJP(m.competition?.code, m.competition?.name))}</div>
                <div class="pp-match-main"><span class="pp-vs">vs ${esc(opp)}（${isHome ? 'ホーム' : 'アウェイ'}）</span><span class="pp-score">${t.label} ${timeText(m)}</span></div>${broadcastFor(m, p.team) ? `
                <div class="pp-line">視聴：${servicesHtml(broadcastFor(m, p.team))}</div>` : ''}
            </div>`;
}

// 月ごとの成績と、出場した試合のチームの勝敗（PK戦は引き分けに数える。今のチームでの試合だけ）
function monthlyHtml(p) {
    const played = p.recs.filter(r => parseInt(r.stat.minutes || 0) > 0);
    if (!played.length || PARTIAL_RECORDS.includes(p.full)) return '';
    const w = { w: 0, d: 0, l: 0 }, months = new Map();
    for (const { stat, match: m } of played) {
        const h = m.score?.fullTime?.home, a = m.score?.fullTime?.away, home = m.homeTeam.name === p.team;
        if ((home || m.awayTeam.name === p.team) && h !== null && h !== undefined && FINISHED.includes(m.status)) {
            const diff = home ? h - a : a - h;
            w[diff > 0 ? 'w' : diff < 0 ? 'l' : 'd']++;
        }
        const k = mjst(m.utcDate).ymd.slice(0, 7);
        const t = months.get(k) || { apps: 0, minutes: 0, goals: 0, assists: 0, sum: 0, n: 0 };
        const r = parseFloat(stat.rating);
        t.apps++; t.minutes += parseInt(stat.minutes || 0); t.goals += parseInt(stat.goals || 0); t.assists += parseInt(stat.assists || 0);
        if (!isNaN(r) && r > 0) { t.sum += r; t.n++; }
        months.set(k, t);
    }
    const n = w.w + w.d + w.l;
    return `
        <section class="pp-card">
            <h2>${esc(p.short)}の月ごとの成績</h2>
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th>月</th><th>出場</th><th>G</th><th>A</th><th>分</th><th>評価</th></tr></thead>
                    <tbody>${[...months.keys()].sort().reverse().map(k => { const t = months.get(k); return `
                    <tr><td>${+k.slice(0, 4)}年${+k.slice(5, 7)}月</td><td>${t.apps}</td><td>${t.goals}</td><td>${t.assists}</td><td>${t.minutes}</td><td>${t.n ? (t.sum / t.n).toFixed(2) : '-'}</td></tr>`; }).join('')}
                    </tbody>
                </table>
            </div>${n ? `
            <p class="pp-lead">${esc(p.full)}が出場した${esc(teamJP(p.team))}の${n}試合のチームの成績は、${w.w}勝${w.d}分${w.l}敗です（PK戦は引き分けに数えています）。</p>` : ''}
        </section>`;
}

function playerPage(p) {
    const tJP = teamJP(p.team);
    const lgJP = p.league ? (LEAGUE_ORDER.find(l => l[0] === p.league)?.[1] || '') : '';
    const T = p.total;
    const avg = T.ratingCount ? (T.ratingSum / T.ratingCount).toFixed(2) : '-';
    const canonical = playerUrl(p.full);
    // 検索結果で中身が分かるように、題名にも今季の数字を入れる（記録の欠けている選手・出場0の選手は入れない）
    const titleStats = T.apps > 0 && !PARTIAL_RECORDS.includes(p.full) ? `今季${T.apps}試合${T.goals > 0 ? `${T.goals}ゴール` : ''}${T.assists > 0 ? `${T.assists}アシスト` : ''}${T.goals + T.assists === 0 ? '出場' : ''}` : '';
    // けがなどで離脱中なら、題名・説明・冒頭の文で先に伝える（「次の試合」は所属チームの試合なので、出場すると受け取られないように。2026-12-23）
    const out = p.id ? sidelinedOf(p.id, jst(new Date().toISOString()).ymd, lastSeenYmd(p)).current : null;
    const outSince = out ? (() => { const [y, mo, d] = out.start.split('-').map(Number); return `${y}年${mo}月${d}日`; })() : '';
    const outSentence = out ? `${out.type ? `${out.type}で、` : ''}${outSince}から離脱中です（API-Sports の記録）。` : '';
    // 題名にはサイト名を付けない（検索結果ではサイト名が別に出る。長くて後ろが切れるため。2026-12-23）。「次の試合」は検索の候補に出る言葉
    const title = `${p.full}の試合日程・次の試合・成績${titleStats ? `｜${titleStats}` : (out ? '｜離脱中' : '')}（${tJP}）`;
    const description = `${PLAYER_NOTES[p.full]?.desc || ''}${out ? `${p.full}は、${outSentence}` : ''}${descriptionOf(p, tJP, lgJP)}`;

    const lead = T.apps > 0
        ? `${SEASON_LABEL}シーズンは${T.apps}試合に出場し、${T.goals}ゴール・${T.assists}アシスト、出場時間は合計${T.minutes}分です。`
        : PLAYER_NOTES[p.full]?.seasonLead || `${SEASON_LABEL}シーズンの出場記録はまだありません。`;

    const upcomingHtml = p.upcoming.length
        ? p.upcoming.slice(0, NEXT_DETAIL).map(m => upcomingRow(m, p)).join('')
        : `<div class="pp-empty">今季の残りの試合予定は、まだ分かっていません。</div>`;
    const rest = p.upcoming.slice(NEXT_DETAIL);
    const restHtml = rest.length ? `
        <section class="pp-card">
            <h2>${esc(p.short)}（${esc(tJP)}）の今後の日程</h2>
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th>日付</th><th>時刻</th><th class="pl">対戦相手</th><th>大会</th></tr></thead>
                    <tbody>${rest.map(m => {
                        const t = mjst(m.utcDate), home = m.homeTeam.name === p.team;
                        return `
                    <tr><td>${t.label}</td><td>${t.time}${m.tentative ? '<br><span class="pp-dim" style="font-size:0.75rem;">予定</span>' : ''}</td><td class="pl">${esc(teamJP(home ? m.awayTeam.name : m.homeTeam.name))}<br><span>${home ? 'ホーム' : 'アウェイ'}</span></td><td>${esc(compJP(m.competition?.code, m.competition?.name))}</td></tr>`;
                    }).join('')}
                    </tbody>
                </table>
            </div>
            <div class="pp-note">日本時間。${rest.some(m => m.tentative) ? TENTATIVE_NOTE : ''}</div>
        </section>` : '';

    // プロフィール・昨シーズンの成績（data_raw にある選手だけ）
    const L = p.last;
    const B = L && birthInfo(L.birth);
    const profItems = L ? [
        ['生年月日', B && B.text], ['年齢', B && `${B.age}歳`], ['ポジション', L.position],
        ['身長', L.height && `${L.height}cm`], ['体重', L.weight && `${L.weight}kg`], ['背番号', PLAYER_NOTES[p.full]?.number || L.number]
    ].filter(x => x[1]) : [];
    const profileHtml = profItems.length ? `
            <div class="pp-prof">${profItems.map(([k, v, sub]) => `<div><span>${k}</span><b>${esc(v)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`).join('')}</div>
            <div class="pp-note" style="margin:6px 0 0;">${L.fromNote ? '生年月日・身長・体重は JFA・クラブ・Jリーグの公式の情報。' : 'プロフィールは API-Sports の登録情報（背番号・ポジションは今季の登録）。'}</div>` : '';
    const nn = PLAYER_NOTES[p.full]?.nextNote, nextNote = nn && jst(new Date().toISOString()).ymd <= nn.until ? nn.text : '';
    const youthOnly = !!PLAYER_NOTES[p.full]?.youthOnly;
    const hideStats = !!PLAYER_NOTES[p.full]?.hideStats && !p.recs.length;
    const lastSentence = L && !youthOnly && L.club.apps > 0 ? `昨シーズン（${LAST_SEASON_LABEL}）は、クラブの公式戦${L.club.apps}試合に出場し、${L.club.goals}ゴール・${L.club.assists}アシストでした。` : '';
    const lastHtml = (L && !L.profileOnly && !youthOnly) ? `<section class="pp-card">
            <h2>昨シーズン（${LAST_SEASON_LABEL}）の成績</h2>${L.rows.length ? `
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th class="pl">大会</th><th>出場</th><th>G</th><th>A</th><th>分</th></tr></thead>
                    <tbody>${L.rows.map(x => `
                    <tr><td class="pl">${esc(x.comp)}<br><span>${esc(x.team)}</span></td><td>${x.apps}</td><td>${x.goals}</td><td>${x.assists}</td><td>${x.minutes}</td></tr>`).join('')}${L.club.apps > 0 ? `
                    <tr><td class="pl"><b>クラブの合計</b></td><td><b>${L.club.apps}</b></td><td><b>${L.club.goals}</b></td><td><b>${L.club.assists}</b></td><td><b>${L.club.minutes}</b></td></tr>` : ''}
                    </tbody>
                </table>
            </div>
            <div class="pp-note">クラブの親善試合を除く公式戦。日本代表の試合は合計に含めていません。${L.rows.some(x => JAPAN_COMPS.includes(x.comp)) ? 'Jリーグの大会は2025年シーズン（1年分）の数字です。' : ''}API-Sports の数値。</div>` : `
            <div class="pp-empty">昨シーズンの公式戦の出場記録はありません。</div>`}
        </section>` : '';

    const recsHtml = p.recs.length
        ? p.recs.map(r => matchRow(r, p)).join('')
        : `<div class="pp-empty">今季の記録はまだありません。</div>`;

    const mates = teammatesOf(p);
    const matesHtml = mates.length ? `
        <section class="pp-card">
            <h2>${esc(tJP)}のほかの日本人選手</h2>
            <div class="pp-links">${mates.map(o => `<a class="jp" href="../${encodeURIComponent(o.full)}/">${esc(o.full)}</a>`).join('')}</div>
            <div class="pp-note"><a href="../../team/${teamSlug(p.team)}/">${esc(tJP)}の日本人選手の日程・結果をまとめて見る</a></div>
        </section>` : '';

    const sameLeague = p.league ? built.filter(o => o.league === p.league && o.team !== p.team) : [];
    const leagueHtml = sameLeague.length ? `
        <section class="pp-card">
            <h2>${esc(lgJP.replace(/（.*）/, ''))}でプレーする日本人選手</h2>
            <div class="pp-links">${sameLeague.map(o => `<a class="jp" href="../${encodeURIComponent(o.full)}/">${esc(o.full)}</a>`).join('')}</div>
        </section>` : '';

    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name">${esc(p.full)}</div>${romanOf(p) ? `
            <div class="pp-roman" lang="en" style="font-size:0.95rem; margin:0 0 6px;">${esc(romanOf(p))}</div>` : ''}
            <div class="pp-sub"><a href="../../team/${teamSlug(p.team)}/">${esc(tJP)}</a>${lgJP ? ' ／ ' + (LEAGUE_PAGES[p.league] ? `<a href="../../league/${LEAGUE_PAGES[p.league].slug}/">${esc(lgJP)}</a>` : esc(lgJP)) : ''}</div>${rankLineHtml(p.team, p.league)}${profileHtml}
            <p class="pp-lead web-only">${PARTIAL_RECORDS.includes(p.full) ? `${SEASON_LABEL}シーズンの途中までの出場記録を取り込み中です。下の成績は一部の試合だけの合計です。` : lead}${outSentence ? ` ${esc(outSentence)}` : ''}${latestSentence(p) ? ' ' + esc(latestSentence(p)) : ''}${nextSentence(p) ? ' ' + esc(nextSentence(p)) : ''}${lastSentence ? ' ' + esc(lastSentence) : ''}</p>
        </section>

        <section class="pp-card">
            <h2>${esc(p.short)}の次の試合（日本時間）</h2>${upcomingHtml}${p.upcoming.slice(0, NEXT_DETAIL).some(m => m.tentative) ? `
            <div class="pp-note">${TENTATIVE_NOTE}</div>` : ''}${nextNote ? `
            <p class="pp-lead">${esc(nextNote)}</p>` : ''}${p.id && p.upcoming.length ? calButtons(`p/${p.id}`, p.full) : ''}
            <div class="pp-note web-only"><a href="../../schedule/">海外日本人選手の今週の試合日程（全選手）</a></div>
        </section>
${notesHtml(p)}${restHtml}
${teamBroadcasts(p.team).length ? `
        <section class="pp-card">
            <h2>${esc(p.short)}（${esc(tJP)}）の試合を日本で観るには</h2>${broadcastTableHtml(teamBroadcasts(p.team))}
        </section>
` : ''}
        <section class="pp-card">
            <h2>${SEASON_LABEL}シーズンの成績</h2>${hideStats ? `
            <div class="pp-empty">${esc(PLAYER_NOTES[p.full].statsNote || '')}</div>` : `
            <div class="pp-stats">
                <div class="pp-stat"><b>${T.apps}</b><span>出場</span></div>
                <div class="pp-stat"><b>${T.goals}</b><span>ゴール</span></div>
                <div class="pp-stat"><b>${T.assists}</b><span>アシスト</span></div>
                <div class="pp-stat"><b>${T.goals + T.assists}</b><span>得点関与</span></div>
                <div class="pp-stat"><b>${T.minutes}</b><span>出場時間(分)</span></div>
                <div class="pp-stat"><b>${avg}</b><span>平均評価点</span></div>
            </div>
            <div class="pp-note">${PLAYER_NOTES[p.full]?.statsNote ? esc(PLAYER_NOTES[p.full].statsNote) : ''}リーグ戦・カップ戦・欧州大会の合計。評価点は API-Sports の数値。${Object.values(records[p.full] || {}).some(r => r.stat.src === 'lineup') ? '一部のカップ戦・予選は選手ごとの成績が無いため、出場時間はメンバー表と交代の記録から数えています（その試合の評価点はありません）。' : ''}</div>`}
        </section>

        ${videoSection(`${esc(p.short)}の公式ハイライト動画`, VIDEOS.filter(v => v.players.includes(p.full)), 3)}
        ${monthlyHtml(p)}${lastHtml}${careerHtml(p, { todayYmd: jst(new Date().toISOString()).ymd, lastSeasonYear: 2025, playerName: p.short, lastSeenYmd: lastSeenYmd(p), hideSeasons: youthOnly }).html}
        ${hideStats ? '' : `<section class="pp-card">
            <h2>試合ごとの記録（新しい順）</h2>${recsHtml}
        </section>`}
${matesHtml}${leagueHtml}
        <div class="pp-back"><a href="../">海外日本人選手の一覧へ</a></div>`;

    const jsonLd = [
        {
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '海外日本人選手一覧', item: `${SITE}/player/` },
                { '@type': 'ListItem', position: 3, name: p.full, item: canonical }
            ]
        },
        {
            '@context': 'https://schema.org', '@type': 'Person', name: p.full, ...(alternateNames(p).length ? { alternateName: alternateNames(p) } : {}), nationality: NAT_OF[p.full] || 'Japan',
            ...(p.last && p.last.birth ? { birthDate: p.last.birth } : {}),
            ...(p.last && p.last.height ? { height: { '@type': 'QuantitativeValue', value: p.last.height, unitCode: 'CMT' } } : {}),
            jobTitle: 'サッカー選手', affiliation: { '@type': 'SportsTeam', name: tJP, sport: 'サッカー' }, url: canonical
        },
        ...eventsLd(p.upcoming.slice(0, LD_EVENTS), canonical)
    ];

    return pageShell({
        title, description, canonical, depth: 2,
        h1: `${esc(p.full)}の<br>試合日程・結果・成績`,
        appH1: esc(p.full),
        breadcrumbHtml: `<a href="../../index.html">TOP</a> ＞ <a href="../">海外日本人選手一覧</a> ＞ <span>${esc(p.full)}</span>`,
        jsonLd, body,
        noindex: isThin(p)
    });
}

function indexPage() {
    const groups = LEAGUE_ORDER.map(([code, label]) => [LEAGUE_PAGES[code] ? `<a href="../league/${LEAGUE_PAGES[code].slug}/">${esc(label)}</a>` : esc(label), built.filter(p => p.league === code)]);
    groups.push(['その他のリーグ', built.filter(p => !p.league)]);
    const lgShort = p => p.league ? leagueLabel(p.league).replace(/（.*）$/, '') : 'その他';
    // リーグ別の人数（多い順）。説明文と、上の一覧に使う
    const byLeague = LEAGUE_ORDER.map(([c]) => [c, built.filter(p => p.league === c).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    const countText = byLeague.slice(0, 4).map(([c, n]) => `${(LEAGUE_PAGES[c]?.name || leagueLabel(c)).replace(/（.*）$/, '')}${n}人`).join('・');
    const ageOf = p => { const b = p.last && p.last.birth; if (!b) return ''; const t = jst(new Date().toISOString()).ymd; return parseInt(t.slice(0, 4)) - parseInt(b.slice(0, 4)) - (t.slice(5) < b.slice(5) ? 1 : 0); };
    // リーグで絞り込む選択肢（2026-12-18）：多い順ではなく LEAGUE_ORDER の順、人数つき。呼び方は順位表のボタンと同じ
    const lgName = c => STANDINGS_BUTTON[c] || (LEAGUE_PAGES[c]?.name) || leagueLabel(c).replace(/（.*）$/, '') || c;
    const otherCount = built.filter(p => !p.league).length;
    const lgOptions = LEAGUE_ORDER.map(([c]) => [c, built.filter(p => p.league === c).length]).filter(x => x[1])
        .map(([c, n]) => `<option value="${c}">${esc(lgName(c))}（${n}）</option>`).join('') + (otherCount ? `<option value="other">その他（${otherCount}）</option>` : '');
    // 並べ替え・検索の表（2026-12-17〜。ブラウザの中で並べ替えるだけ）
    const rows = [...built].sort((a, b) => (b.total.goals + b.total.assists) - (a.total.goals + a.total.assists) || b.total.minutes - a.total.minutes).map(p => {
        const T = p.total, key = Object.entries(dict[p.team] || {}).find(([, v]) => v.full === p.full)?.[0] || '';
        const search = [p.full, p.short, p.last?.roman || '', key, teamJP(p.team), p.team, lgShort(p), readingOf({ full: p.full, first: p.last?.first, last: p.last?.family, key }).replace(/ /g, '')].join(' ').toLowerCase();
        return `
                    <tr class="pl-row" data-lg="${p.league || 'other'}" data-s="${esc(search.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC'))}" data-ga="${T.goals + T.assists}" data-g="${T.goals}" data-a="${T.assists}" data-m="${T.minutes}" data-p="${T.apps}" data-age="${ageOf(p)}"><td class="pl"><a class="jp" href="${encodeURIComponent(p.full)}/">${esc(p.full)}</a><br><span>${esc(teamJP(p.team))}・${esc(lgShort(p))}</span></td><td>${T.apps}</td><td>${T.goals}</td><td>${T.assists}</td><td>${T.minutes}</td><td>${ageOf(p)}</td></tr>`;
    }).join('');
    const tableHtml = `
        <style>
            .pl-tools input { width: 100%; box-sizing: border-box; font: inherit; font-size: max(16px, 1rem); padding: 8px 10px; border: 2px solid var(--frame); border-radius: 6px; background: var(--bg); color: var(--text); }
            /* リーグの絞り込みと並べ替え（2026-12-18 塩谷さん：並べ替えはボタンの羅列ではなくプルダウンに） */
            .pl-sort { display: flex; gap: 6px; margin: 8px 0; }
            .pl-sort select { flex: 1 1 0; min-width: 0; font: inherit; font-size: 0.85rem; padding: 5px 4px; border: 2px solid var(--frame); border-radius: 6px; background: var(--bg); color: var(--text); }
            .pl-row[hidden], #pl-empty[hidden] { display: none !important; }
            .pl-table td, .pl-table th { padding: 6px 3px; }
        </style>
        <section class="pp-card">
            <h2>名前で探す・リーグで絞る・並べ替え</h2>
            <div class="pl-tools"><input type="search" id="pl-q" placeholder="選手名・クラブ名（ローマ字でも）" aria-label="選手名・クラブ名で探す"></div>
            <div class="pl-sort">
                <select id="pl-lg" aria-label="リーグで絞り込む"><option value="">すべてのリーグ（${built.length}）</option>${lgOptions}</select>
                <select id="pl-order" aria-label="並べ替え"><option value="ga">得点関与が多い順</option><option value="g">ゴールが多い順</option><option value="a">アシストが多い順</option><option value="m">出場時間が長い順</option><option value="p">試合数が多い順</option><option value="age" data-asc="1">若い順</option></select>
            </div>
            <div class="pp-table-wrap">
                <table class="pp-table pl-table">
                    <thead><tr><th class="pl">選手</th><th>試合</th><th>G</th><th>A</th><th>分</th><th>年齢</th></tr></thead>
                    <tbody id="pl-body">${rows}
                    </tbody>
                </table>
            </div>
            <div class="pp-empty" id="pl-empty" hidden>見つかりませんでした。</div>
            <div class="pp-note">${SEASON_LABEL}シーズンのリーグ戦・カップ戦・欧州大会の合計。${Object.keys(FLAG_OF).length ? '名前の前に国旗のある選手は、日本にルーツがあり、今はその国の年代別代表に入っている選手です。' : ''}</div>
        </section>
    <script>
    (function () {
        var body = document.getElementById('pl-body'), q = document.getElementById('pl-q'), empty = document.getElementById('pl-empty');
        var lg = document.getElementById('pl-lg'), order = document.getElementById('pl-order');
        var rows = Array.prototype.slice.call(body.querySelectorAll('.pl-row'));
        // 並べ替え（プルダウン）
        function sortRows() {
            var opt = order.options[order.selectedIndex], k = opt.value, asc = opt.getAttribute('data-asc') === '1';
            rows.sort(function (x, y) {
                var vx = parseFloat(x.getAttribute('data-' + k)), vy = parseFloat(y.getAttribute('data-' + k));
                if (isNaN(vx)) return 1; if (isNaN(vy)) return -1;
                return asc ? vx - vy : vy - vx;
            });
            rows.forEach(function (r) { body.appendChild(r); });
        }
        // 名前で探す＋リーグで絞る
        function filterRows() {
            var t = q.value.trim().toLowerCase(), l = lg.value, n = 0;
            // カタカナで打っても読み（ひらがな）で見つかるように（2026-12-18）
            var th = t.replace(/[\u30a1-\u30f6]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); }).replace(/\s+/g, '');
            rows.forEach(function (r) {
                var s = r.getAttribute('data-s');
                var show = (!t || s.indexOf(t) >= 0 || (th && s.indexOf(th) >= 0)) && (!l || r.getAttribute('data-lg') === l);
                r.hidden = !show; if (show) n++;
            });
            empty.hidden = n > 0;
        }
        order.addEventListener('change', sortRows);
        lg.addEventListener('change', filterRows);
        q.addEventListener('input', filterRows);
    })();
    </script>`;
    const body = `
        <!-- 選手一覧の上の説明文は無し（2026-12-18 塩谷さん「全部いらない」） -->
${tableHtml}
        <section class="pp-card web-only">
            <h2>リーグ別の日本人選手</h2>
            ${groups.filter(g => g[1].length).map(([label, ps]) => `
            <div class="pp-league">
                <h3>${label}（${ps.length}人）</h3>
                <div class="pp-links">${ps.map(p => `<a class="jp" href="${encodeURIComponent(p.full)}/">${esc(p.full)}<span class="pp-dim">（${esc(teamJP(p.team))}）</span></a>`).join('')}</div>
            </div>`).join('')}
        </section>`;
    const canonical = `${SITE}/player/`;
    return pageShell({
        title: `海外サッカー 日本人選手一覧 ${built.length}人｜所属クラブ・成績・試合日程 | しおやフットボール`,
        description: `海外でプレーする日本人サッカー選手${built.length}人の一覧（${countText}など）。所属クラブ、${SEASON_LABEL}シーズンの出場・ゴール・アシスト、次の試合日程（日本時間）を毎日更新。名前で探したり、成績で並べ替えたりできます。`,
        canonical, depth: 1,
        h1: '海外日本人サッカー選手一覧',
        appH1: '選手一覧',
        breadcrumbHtml: `<a href="../index.html">TOP</a> ＞ <span>海外日本人選手一覧</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '海外日本人選手一覧', item: canonical }
            ]
        }, {
            '@context': 'https://schema.org', '@type': 'ItemList', name: '海外日本人サッカー選手一覧', numberOfItems: built.length,
            itemListElement: built.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.full, url: playerUrl(p.full) }))
        }],
        body
    });
}

// ---------- リーグ別ページ（public/league/<slug>/） ----------
// 「プレミアリーグ 日本人 試合日程」などの検索の入口。日本人選手が1人以上いるリーグだけ作る
const LEAGUE_DIR = path.join(PUBLIC_DIR, 'league');
// LEAGUE_PAGES（リーグの URL 用の名前と表示名）は site_dicts.js にある
const leagueUrl = code => `${SITE}/league/${LEAGUE_PAGES[code].slug}/`;
const leagueCodesWithPlayers = Object.keys(LEAGUE_PAGES).filter(c => built.some(p => p.league === c));
const leagueLabel = code => LEAGUE_ORDER.find(l => l[0] === code)?.[1] || LEAGUE_PAGES[code]?.name || '';
const isThinLeague = code => !built.some(p => p.league === code && p.total.apps > 0);
const RECENT_DAYS = 7;
const LEAGUE_DAYS = 14; // リーグ別ページに出す日程の日数

// API の集計による、リーグごとの日本国籍の選手の数（今季と昨季。fetch_season_data.js nationality / lastnationality で保存した16リーグ）
const NAT_LEAGUE_CODE = { 39: 'PL', 40: 'ELC', 140: 'PD', 141: 'SD', 78: 'BL1', 79: 'BL2', 135: 'SA1', 61: 'FL1', 62: 'FL2', 88: 'DED', 94: 'PPL', 144: 'BSA', 179: 'SPL', 218: 'ABL', 207: 'SSL', 119: 'DSL' };
function japaneseCountByLeague(dir) {
    const full = path.join(__dirname, 'data_raw', dir);
    if (!fs.existsSync(full)) return null;
    const ids = {}; let fetched = null;
    for (const f of fs.readdirSync(full).filter(f => f.endsWith('.json'))) {
        const lid = f.split('_')[0];
        const j = JSON.parse(fs.readFileSync(path.join(full, f), 'utf8'));
        if (!fetched || j.fetchedAt > fetched) fetched = j.fetchedAt;
        for (const r of j.response || []) if (r.player && r.player.nationality === 'Japan') (ids[lid] = ids[lid] || new Set()).add(r.player.id);
    }
    const out = {};
    for (const lid of Object.keys(NAT_LEAGUE_CODE)) out[NAT_LEAGUE_CODE[lid]] = ids[lid] ? ids[lid].size : 0;
    return { counts: out, fetched };
}
const NAT_NOW = japaneseCountByLeague('players_league');
const NAT_LAST = japaneseCountByLeague(`players_league_2025`);
function japaneseRankSentence(code) {
    if (!NAT_NOW || !(code in NAT_NOW.counts)) return '';
    const n = NAT_NOW.counts[code];
    const rank = 1 + Object.values(NAT_NOW.counts).filter(x => x > n).length;
    const total = Object.keys(NAT_NOW.counts).length;
    const d = new Date(NAT_NOW.fetched);
    let t = `API-Football の集計では、今季（${SEASON_LABEL}）このリーグの試合に登録された日本国籍の選手は${n}人で、集計した欧州${total}リーグの中で${rank === 1 ? '最も多い' : `${rank}番目に多い`}リーグです`;
    // 昨季の数は、昨季の名簿を最後まで取れたリーグだけ比べる（0人は取りこぼしと区別できないので比べない）
    if (NAT_LAST && NAT_LAST.counts[code] > 0) {
        const last = NAT_LAST.counts[code], diff = n - last;
        t += `。昨季（2025-26）の${last}人から${diff > 0 ? `${diff}人増えました` : diff < 0 ? `${-diff}人減りました` : '変わっていません'}`;
    }
    return t + `（${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月時点）。`;
}
// 今季の開幕日と最終節の予定日（日本人のいるチームのこのリーグの試合から）
function seasonSpanSentence(code) {
    const ms = Object.values(matchLookup).concat(upcomingAll)
        .filter(m => m.utcDate && m.utcDate.substring(0, 10) >= SEASON_START_DATE && leagueKeyOfMatch(m) === code)
        .map(m => m.utcDate).sort();
    if (ms.length < 2) return '';
    const a = mjst(ms[0]), b = mjst(ms[ms.length - 1]);
    const md = t => `${t.year}年${t.label.replace(/\(.\)/, '').replace('/', '月')}日`;
    return `今季は${md(a)}に開幕し、分かっている日程では${md(b)}まで試合があります。`;
}

function leaguePage(code) {
    const L = LEAGUE_PAGES[code];
    const label = leagueLabel(code); // 例：プレミアリーグ（イングランド）
    const ps = built.filter(p => p.league === code)
        .sort((a, b) => (b.total.goals + b.total.assists) - (a.total.goals + a.total.assists) || b.total.minutes - a.total.minutes);
    const canonical = leagueUrl(code);
    const teams = new Set(ps.map(p => p.team));

    // 今後2週間の、このリーグの日本人所属チームの試合
    const upcoming = upcomingAll.filter(m => leagueKeyOfMatch(m) === code && (teams.has(m.homeTeam.name) || teams.has(m.awayTeam.name))
        && new Date(m.utcDate).getTime() < nowMs + LEAGUE_DAYS * 24 * 3600 * 1000);
    const namesOf = team => ps.filter(p => p.team === team).map(p => `<a class="jp" href="../../player/${encodeURIComponent(p.full)}/">${esc(p.short)}</a>`).join('・');
    const upcomingHtml = upcoming.length ? upcoming.map(m => {
        const t = mjst(m.utcDate);
        const hn = namesOf(m.homeTeam.name), an = namesOf(m.awayTeam.name);
        return `
            <div class="pp-match">
                <div class="pp-match-head">${t.label} ${timeText(m)}（日本時間）</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(teamJP(m.homeTeam.name))} vs ${esc(teamJP(m.awayTeam.name))}</span></div>
                <div class="pp-line">日本人：${[hn, an].filter(Boolean).join('、')}</div>${broadcastFor(m, teams.has(m.homeTeam.name) ? m.homeTeam.name : m.awayTeam.name) ? `
                <div class="pp-line">視聴：${servicesHtml(broadcastFor(m, teams.has(m.homeTeam.name) ? m.homeTeam.name : m.awayTeam.name))}</div>` : ''}
            </div>`;
    }).join('') + (upcoming.some(m => m.tentative) ? `<div class="pp-note">${TENTATIVE_NOTE}</div>` : '') : `<div class="pp-empty">今後2週間、このリーグで日本人選手のいるチームの試合はありません。</div>`;

    // 今季成績の表（全大会の合計。選手ページと同じ数字）
    const rows = ps.map(p => {
        const T = p.total;
        const avg = T.ratingCount ? (T.ratingSum / T.ratingCount).toFixed(2) : '-';
        return `
                    <tr><td class="pl"><a class="jp" href="../../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a><br><span>${esc(teamJP(p.team))}</span></td><td>${T.apps}</td><td>${T.goals}</td><td>${T.assists}</td><td>${T.minutes}</td><td>${avg}</td></tr>`;
    }).join('');

    // 直近7日の、このリーグでの日本人選手の結果（試合ごと）
    const cutoff = nowMs - RECENT_DAYS * 24 * 3600 * 1000;
    const byFixture = {};
    for (const p of ps) for (const r of p.recs) {
        if (leagueKeyOfMatch(r.match) !== code || new Date(r.match.utcDate).getTime() < cutoff) continue;
        (byFixture[r.match.fixtureId] = byFixture[r.match.fixtureId] || { match: r.match, list: [] }).list.push({ p, stat: r.stat });
    }
    const recent = Object.values(byFixture).sort((a, b) => b.match.utcDate.localeCompare(a.match.utcDate));
    const recentHtml = recent.length ? recent.map(({ match: m, list }) => {
        const t = mjst(m.utcDate);
        const h = m.score?.fullTime?.home, a = m.score?.fullTime?.away;
        const lines = list.map(({ p, stat }) => {
            const min = parseInt(stat.minutes || 0), g = parseInt(stat.goals || 0), as = parseInt(stat.assists || 0), r = parseFloat(stat.rating);
            const parts = [min > 0 ? `${min}分` : '出場なし'];
            if (g > 0) parts.push(`<span class="badge b-goal">${g}ゴール</span>`);
            if (as > 0) parts.push(`<span class="badge b-ast">${as}アシスト</span>`);
            if (!isNaN(r) && r > 0) parts.push(`評価点 ${r.toFixed(1)}`);
            return `<div class="pp-line"><a class="jp" href="../../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a>：${parts.join(' ')}</div>`;
        }).join('');
        return `
            <div class="pp-match">
                <div class="pp-match-head">${t.year}/${t.label} ${t.time}</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(teamJP(m.homeTeam.name))} vs ${esc(teamJP(m.awayTeam.name))}</span><span class="pp-score">${h ?? '-'} - ${a ?? '-'}</span></div>
                ${lines}
            </div>`;
    }).join('') : `<div class="pp-empty">直近${RECENT_DAYS}日間の記録はありません。</div>`;

    const others = leagueCodesWithPlayers.filter(c => c !== code);
    const playing = ps.filter(p => p.total.apps > 0).length;
    const top = ps.find(p => p.total.goals + p.total.assists > 0);
    // アプリでは最初の1文だけ（残りは検索向けなので Web だけ。2026-12-18）
    const leadKeep = `${label}でプレーする日本人選手は、当サイトの掲載で${ps.length}人（${SEASON_LABEL}シーズンに出場したのは${playing}人、${teams.size}クラブ）です。`;
    const lead = leadKeep
        + japaneseRankSentence(code) + seasonSpanSentence(code)
        + (top ? `得点関与がいちばん多いのは${top.full}（${top.total.goals}ゴール・${top.total.assists}アシスト）。` : '')
        + (BROADCASTS.byCode[code] ? `日本では${servicesText(BROADCASTS.byCode[code])}で視聴できます。` : '')
        + `今後2週間の試合日程（日本時間）と、各選手の今季成績・直近の結果を毎日更新しています。`;

    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">${esc(L.name)}の日本人選手</div>
            <p class="pp-lead">${esc(leadKeep)}<span class="web-only">${esc(lead.slice(leadKeep.length))}</span></p>
        </section>
${STND[code] ? `
        <section class="pp-card">
            <h2>日本人所属クラブのいまの順位</h2>
            ${STND[code].rows.filter(r => teams.has(r.team)).map(r => `<div class="pp-match"><div class="pp-match-main"><span class="pp-vs">${r.rank}位 <a href="../../team/${teamSlug(r.team)}/">${esc(teamJP(r.team))}</a></span><span class="pp-score">勝点${r.pts}</span></div></div>`).join('')}
            <div class="pp-note"><a href="../../standings/${standingsInfo(code).slug}/">${esc(L.name)}の順位表（全${STND[code].rows.length}クラブ）</a></div>
        </section>
` : ''}
        <section class="pp-card">
            <h2>今後2週間の試合（日本時間）</h2>${upcomingHtml}
            <div class="pp-note web-only"><a href="../../schedule/">海外日本人選手の今週の試合日程（全リーグ）</a></div>
        </section>
${BROADCASTS.byCode[code] ? `
        <section class="pp-card">
            <h2>${esc(L.name)}を日本で観るには（${esc(BROADCASTS.season || '')}）</h2>${broadcastTableHtml([BROADCASTS.byCode[code]])}
        </section>
` : officialLinkHtml(code) ? `
        <section class="pp-card">
            <h2>${esc(L.name)}を日本で観るには</h2>
            <div class="pp-empty">日本での配信は確認できていません。</div>${officialLinkHtml(code)}
        </section>
` : ''}

        <section class="pp-card">
            <h2>${SEASON_LABEL}シーズンの成績</h2>
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th class="pl">選手</th><th>出場</th><th>G</th><th>A</th><th>分</th><th>評価</th></tr></thead>
                    <tbody>${rows}
                    </tbody>
                </table>
            </div>
            <div class="pp-note">得点関与（ゴール＋アシスト）の多い順。リーグ戦・カップ戦・欧州大会の合計。評価点は API-Sports の数値。</div>
        </section>

        <section class="pp-card">
            <h2>直近${RECENT_DAYS}日間の結果（${esc(L.name)}）</h2>${recentHtml}
        </section>

        <section class="pp-card">
            <h2>${esc(L.name)}の日本人所属チーム</h2>
            <div class="pp-links">${[...teams].map(t => `<a href="../../team/${teamSlug(t)}/">${esc(teamJP(t))}</a>`).join('')}</div>
        </section>

        ${others.length ? `<section class="pp-card">
            <h2>ほかのリーグの日本人選手</h2>
            <div class="pp-links">${others.map(c => `<a href="../${LEAGUE_PAGES[c].slug}/">${esc(LEAGUE_PAGES[c].name)}</a>`).join('')}</div>
        </section>` : ''}
        <div class="pp-back"><a href="../../player/">海外日本人選手の一覧へ</a></div>`;

    return pageShell({
        title: `${label}の日本人選手一覧 ${SEASON_LABEL}（${ps.length}人）｜試合日程・成績`,
        description: `${label}でプレーする日本人サッカー選手${ps.length}人の試合日程（日本時間）と、${SEASON_LABEL}シーズンの出場・ゴール・アシスト・評価点、直近の結果。毎日更新。`,
        canonical, depth: 2,
        h1: `${esc(L.name)}の日本人選手の<br>試合日程・成績`,
        appH1: esc(L.name),
        breadcrumbHtml: `<a href="../../index.html">TOP</a> ＞ <a href="../../player/">海外日本人選手一覧</a> ＞ <span>${esc(L.name)}</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '海外日本人選手一覧', item: `${SITE}/player/` },
                { '@type': 'ListItem', position: 3, name: `${L.name}の日本人選手`, item: canonical }
            ]
        }, ...eventsLd(upcoming.slice(0, 10), canonical)],
        body,
        noindex: isThinLeague(code)
    });
}

// ---------- 海外サッカーを日本で観る方法（public/watch/） ----------
// 「プレミアリーグ 見る方法」「ブンデス 配信」などの検索の入口（2026-12-17〜）。データは public/data/broadcasts.json（手で編集・確認済み）
function watchPage() {
    // 表示名：五大リーグは国名を外し、それ以外は国名つき（オーストリアのブンデスリーガなど、同じ名前があるため）
    const short = r => ['PL', 'PD', 'BL1', 'SA1', 'FL1'].includes(r.key) ? r.label.replace(/（.*）/, '') : r.label;
    const canonical = `${SITE}/watch/`;
    const playerLinks = ps => ps.map(p => `<a class="jp" href="../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a>`).join('');
    // 対象の大会：日本人のいるリーグ（並び順は LEAGUE_ORDER）、欧州カップ、国内カップ
    const rows = [];
    for (const [code, label] of LEAGUE_ORDER) {
        const ps = built.filter(p => p.league === code);
        if (!ps.length) continue;
        rows.push({ key: code, label, entry: BROADCASTS.byCode[code] || null, players: ps, leaguePage: leagueCodesWithPlayers.includes(code) ? LEAGUE_PAGES[code].slug : null });
    }
    const teamsIn = test => new Set(Object.values(matchLookup).concat(upcomingAll)
        .filter(m => m.utcDate && m.utcDate.substring(0, 10) >= SEASON_START_DATE && test(m))
        .flatMap(m => [m.homeTeam.name, m.awayTeam.name]).filter(t => dict[t]));
    for (const [code, label] of [['CL', 'UEFAチャンピオンズリーグ'], ['EL', 'UEFAヨーロッパリーグ'], ['ECL', 'UEFAカンファレンスリーグ']]) {
        const ts = teamsIn(m => m.competition?.code === code);
        const ps = built.filter(p => ts.has(p.team));
        if (ps.length) rows.push({ key: code, label, entry: BROADCASTS.byCode[code] || null, players: ps });
    }
    for (const [name, e] of Object.entries(BROADCASTS.byName || {})) {
        const ts = teamsIn(m => m.competition?.name === name && (!e.englandOnly || ENGLAND.includes(teamLeague[dict[m.homeTeam.name] ? m.homeTeam.name : m.awayTeam.name])));
        const ps = built.filter(p => ts.has(p.team) && (!e.englandOnly || ENGLAND.includes(p.league)));
        if (ps.length) rows.push({ key: name, label: e.name, entry: e, players: ps });
    }
    const svcText = e => e ? e.services.map(sv => `${serviceLink(sv.name)}（${esc(sv.type)}）`).join('<br>') : '<span class="pp-dim">確認できていません</span>';
    const tableHtml = `
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th class="pl">リーグ・大会</th><th class="pl">観られるサービス</th><th style="white-space:nowrap;">日本人</th></tr></thead>
                    <tbody>${rows.map(r => `
                    <tr><td class="pl"><a href="#w-${encodeURIComponent(r.key)}">${esc(short(r))}</a></td><td class="pl" style="font-size:0.8rem;">${svcText(r.entry)}</td><td style="white-space:nowrap;">${r.players.length}人</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>`;

    // サービス別
    const bySvc = new Map();
    for (const r of rows) for (const sv of (r.entry ? r.entry.services : [])) {
        const x = bySvc.get(sv.name) || { name: sv.name, price: null, comps: [], free: sv.type !== '有料' };
        if (sv.price && !x.price) x.price = sv.price;
        if (!x.comps.includes(short(r))) x.comps.push(short(r));
        bySvc.set(sv.name, x);
    }
    const svcHtml = [...bySvc.values()].sort((a, b) => b.comps.length - a.comps.length).map(x => `
            <div class="pp-match">
                <div class="pp-match-head">${x.price ? esc(x.price) : (x.free ? '一部の試合は無料' : '料金は各サービスでご確認ください')}</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(x.name)}</span></div>
                <div class="pp-line">観られる大会：${x.comps.map(esc).join('、')}</div>
            </div>`).join('');

    // これからの無料中継（1試合ごとの配信）
    const todayYmd = jst(new Date().toISOString()).ymd;
    const freeMatches = (BROADCASTS.byMatch || []).filter(b => b.date >= todayYmd && b.services.some(sv => sv.type === '無料'));
    const freeHtml = freeMatches.length ? freeMatches.map(b => {
        const m = upcomingAll.find(x => b.teams.includes(x.homeTeam.name) && b.teams.includes(x.awayTeam.name));
        const ps = built.filter(p => b.teams.includes(p.team));
        const [y, mo, d] = b.date.split('-').map(Number);
        return `
            <div class="pp-match">
                <div class="pp-match-head">${m ? `${mdJP(mjst(m.utcDate))} ${mjst(m.utcDate).time}${m.tentative ? '（予定）' : ''}` : `${mo}月${d}日`}（日本時間） ・ ${b.services.filter(sv => sv.type === '無料').map(sv => `<b class="free">${esc(sv.name)}（無料）</b>`).join('、')}</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(teamJP(m ? m.homeTeam.name : b.teams[0]))} vs ${esc(teamJP(m ? m.awayTeam.name : b.teams[1]))}</span></div>
                ${ps.length ? `<div class="pp-line">日本人選手：${playerLinks(ps).replace(/<\/a><a/g, '</a>、<a')}</div>` : ''}
            </div>`;
    }).join('') : `<div class="pp-empty">今のところ、分かっている無料中継はありません。</div>`;

    // 大会ごとの詳しい説明
    const detailHtml = rows.map(r => `
        <section class="pp-card" id="w-${esc(r.key)}">
            <h2>${esc(short(r))}を日本で観るには</h2>
            ${r.entry ? broadcastTableHtml([r.entry]).replace(/<div class="pp-note">[\s\S]*?<\/div>\s*$/, '') : `<div class="pp-empty">日本での配信は確認できていません。配信が分かりしだい載せます。</div>${officialLinkHtml(r.key)}`}
            <div class="pp-line" style="margin-top:8px;">${esc(short(r))}でプレーする日本人選手（${r.players.length}人）：</div>
            <div class="pp-links">${playerLinks(r.players)}</div>${r.leaguePage ? `
            <div class="pp-note"><a href="../league/${r.leaguePage}/">${esc(short(r))}の日本人選手の試合日程・成績</a></div>` : ''}
        </section>`).join('');

    const nCovered = rows.filter(r => r.entry).length;
    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">海外サッカーを日本で観る方法</div>
            <!-- 説明文は無し（2026-12-18 塩谷さん「いらない」） -->
            <div class="pp-note">${esc(BROADCASTS.note || '')}</div>
        </section>

        <section class="pp-card">
            <h2>リーグ・大会ごとの配信サービス一覧</h2>${tableHtml}
            <div class="pp-note">「日本人」は、そのリーグ・大会でプレーする（今季その大会に出ているチームに所属する）日本人選手の人数。${rows.length}の大会のうち${nCovered}で配信を確認しています。</div>
        </section>

        <section class="pp-card">
            <h2>これからの無料中継</h2>${freeHtml}
        </section>

        <section class="pp-card">
            <h2>配信サービスごとに観られる大会</h2>${svcHtml}
        </section>
${detailHtml}
        <section class="pp-card">
            <h2>試合日程もあわせて</h2>
            <div class="pp-links"><a href="../schedule/">今週の試合日程（全選手）</a><a href="../player/">海外日本人選手一覧</a><a href="../index.html">今日の試合</a></div>
        </section>`;

    return pageShell({
        title: `海外サッカーを日本で観る方法｜リーグ別の配信サービスまとめ（${BROADCASTS.season || ''}） | しおやフットボール`,
        description: `プレミアリーグ・ラ・リーガ・ブンデスリーガ・チャンピオンズリーグなど、日本人選手がプレーする海外サッカーのリーグ・大会を日本で観られる配信サービス（U-NEXT・DAZN・WOWOW・ABEMA など）と無料中継をまとめました。${BROADCASTS.checked || ''} 時点。`,
        canonical, depth: 1,
        h1: '海外サッカーを<br>日本で観る方法',
        appH1: '日本で観る方法',
        breadcrumbHtml: `<a href="../index.html">TOP</a> ＞ <span>日本で観る方法</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '海外サッカーを日本で観る方法', item: canonical }
            ]
        }, { '@context': 'https://schema.org', '@type': 'WebPage', name: '海外サッカーを日本で観る方法', url: canonical, dateModified: BROADCASTS.checked || undefined, inLanguage: 'ja' }],
        body
    });
}

// ---------- このサイトについて（public/about/） ----------
// サイトの目的・掲載の範囲・更新のしかた・データの出どころ・運営者（2026-12-17〜）
function aboutPage() {
    const canonical = `${SITE}/about/`;
    const leagues = LEAGUE_ORDER.filter(([c]) => built.some(p => p.league === c));
    const teams = new Set(built.map(p => p.team));
    const sec = (h, inner) => `
        <section class="pp-card">
            <h2>${h}</h2>${inner}
        </section>`;
    const p = t => `<p class="pp-lead" style="margin-top:0;">${t}</p>`;
    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">このサイトについて</div>
            ${p(`しおやフットボールは、海外のクラブでプレーする日本人サッカー選手の試合日程・結果・成績をまとめたサイトです。「応援している選手の次の試合はいつ？」「昨日は何分出た？」にすぐ答えられることを目指して、毎朝自動で更新しています。`)}
        </section>
${sec('掲載している範囲', p(`日本人選手${built.length}人（${teams.size}クラブ、${leagues.length}リーグ）の、リーグ戦・国内カップ戦・欧州カップ戦の試合を掲載しています（2026年12月時点）。リーグは${leagues.map(([, l]) => esc(l.replace(/（.*）/, ''))).join('、')}です。選手の一覧は<a href="../player/">海外日本人選手一覧</a>で見られます。`))}
${sec('更新のしかた', p(`毎朝9時ごろに、前日・当日・翌日の試合と、終わった試合の日本人選手の成績（出場時間・ゴール・アシスト・評価点）を取り込み、すべてのページを作り直しています。試合の時刻はすべて日本時間です。数週間より先の試合は、リーグの発表前の仮の時刻のことがあり、その場合は「予定」と書いています。`))}
${sec('データの出どころと注意点', p(`試合・成績・選手のプロフィール・経歴のデータは、サッカーのデータサービス API-Football（API-Sports）から取得しています。評価点は同サービスの数値です。データの都合で、一部の試合の記録が欠けたり、ほかのサイトと数字が異なったりすることがあります。お気づきの点は下のお問い合わせからお知らせください。`))}
${sec('移籍情報・配信情報について', p(`<a href="../transfer.html">移籍情報</a>は、クラブの公式発表や報道を管理人が確認して、手作業で載せています。<a href="../watch/">日本で観る方法</a>の配信情報は、各配信サービスの公表内容をもとに確認した日付とあわせて載せています。放送・配信の予定は変わることがあるため、最新の情報は各サービスでご確認ください。`))}
${sec('広告について', p(`このサイトには、Google AdSense の広告が表示されます。また、配信サービスへのリンクのうち「（広告）」と書いてあるものは、広告（アフィリエイト）のリンクです。リンク先で申し込みがあると、運営者に報酬が支払われることがあります。掲載する内容（試合日程・成績・配信の情報）は、広告の有無で変えていません。`))}
${sec('アプリ版', p(`同じ内容を iPhone アプリ「しおやフットボール」でも見られます。アプリでは、お気に入りの選手を登録して、その選手の試合を目立たせることもできます。詳しくは<a href="https://shioya-soft.com/football/">アプリの紹介ページ</a>をご覧ください。`)).replace('<section class="pp-card">', '<section class="pp-card web-only">')}
${sec('運営者・お問い合わせ', p(`運営：<a href="https://shioya-soft.com/">しおやソフト</a><br>お問い合わせ：<a href="https://shioya-soft.com/support/">サポートページ</a><br><a href="https://shioya-soft.com/terms/">利用規約</a> ／ <a href="https://shioya-soft.com/privacy/">プライバシーポリシー</a>`))}`;
    return pageShell({
        title: 'このサイトについて | しおやフットボール',
        description: `しおやフットボールは、海外のクラブでプレーする日本人サッカー選手${built.length}人の試合日程（日本時間）・結果・成績を毎朝更新しているサイトです。掲載の範囲、更新のしかた、データの出どころ、運営者について。`,
        canonical, depth: 1,
        h1: 'このサイトについて',
        breadcrumbHtml: `<a href="../index.html">TOP</a> ＞ <span>このサイトについて</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: 'このサイトについて', item: canonical }
            ]
        }, { '@context': 'https://schema.org', '@type': 'AboutPage', name: 'このサイトについて', url: canonical, inLanguage: 'ja',
            publisher: { '@type': 'Organization', name: 'しおやソフト', url: 'https://shioya-soft.com/' } }],
        body
    });
}

// ---------- 今週の試合日程（public/schedule/） ----------
// 「海外 日本人 今週の試合」などの検索の入口。今日から2週間の、日本人選手のいるチームの試合を日ごとに並べる
const SCHEDULE_DAYS = 14;
// 日本時間の朝6時より前の試合は、前の日の夜の試合として扱い、時刻は「26:30」のように書く（トップと同じ）
function eveOf(utc) {
    const t = mjst(utc), d = new Date(t.ymd + 'T00:00:00Z');
    return { ymd: t.ymd, time: t.time.replace(/^0/, ''), label: `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${WEEKDAYS[d.getUTCDay()]}）` };
}
function schedulePage() {
    const todayKey = eveOf(new Date().toISOString()).ymd;
    const endKey = new Date(Date.parse(todayKey) + SCHEDULE_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const ms = upcomingAll.filter(m => { const k = eveOf(m.utcDate).ymd; return k >= todayKey && k < endKey; });
    const byDay = {};
    for (const m of ms) (byDay[eveOf(m.utcDate).ymd] = byDay[eveOf(m.utcDate).ymd] || []).push(m);
    const weekEnd = new Date(Date.parse(todayKey) + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const playersOf = team => built.filter(p => p.team === team);
    // 絞り込みのキー：欧州カップ＝uefa、国内リーグ＝リーグのコード、そのほか（国内カップ戦など）＝cup
    const keyOf = m => { const k = matchKey(m); return ['CL', 'EL', 'ECL'].includes(k) ? 'uefa' : LEAGUE_ORDER.some(l => l[0] === k) ? k : 'cup'; };
    // 今週末＝最初の7日の、金・土・日の夜（朝6時までは前の夜）の試合
    const isWeekend = m => { const k = eveOf(m.utcDate).ymd; return k < weekEnd && [0, 5, 6].includes(new Date(k + 'T00:00:00Z').getUTCDay()); };
    const card = m => {
        const e = eveOf(m.utcDate);
        const jp = [...playersOf(m.homeTeam.name), ...playersOf(m.awayTeam.name)];
        const bTeam = dict[m.homeTeam.name] ? m.homeTeam.name : m.awayTeam.name;
        const b = broadcastFor(m, bTeam);
        return `
            <div class="pp-match sf-item" data-k="${keyOf(m)}"${isWeekend(m) ? ' data-we="1"' : ''}>
                <div class="pp-match-head">${e.time}${m.tentative ? '（予定）' : ''} ・ ${esc(compJP(m.competition?.code, m.competition?.name))}</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(teamJP(m.homeTeam.name))} vs ${esc(teamJP(m.awayTeam.name))}</span></div>
                <div class="pp-line">日本人選手：${jp.map(p => `<a class="jp" href="../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a>`).join('、')}</div>${b ? `
                <div class="pp-line">視聴：${servicesHtml(b)}</div>` : ''}
            </div>`;
    };
    const daySections = (from, to) => Object.keys(byDay).filter(k => k >= from && k < to).sort().map(k => `
        <section class="pp-card sf-day">
            <h2>${eveOf(byDay[k][0].utcDate).label}</h2>${byDay[k].map(card).join('')}
        </section>`).join('');
    const thisWeek = daySections(todayKey, weekEnd), nextWeek = daySections(weekEnd, endKey);
    const label = k => `${+k.slice(5, 7)}月${+k.slice(8, 10)}日`;
    const lastDay = new Date(Date.parse(weekEnd) - 24 * 3600 * 1000).toISOString().slice(0, 10);
    const weekCount = ms.filter(m => eveOf(m.utcDate).ymd < weekEnd).length;
    const canonical = `${SITE}/schedule/`;
    // 絞り込みのボタン（ブラウザの中で表示を切り替えるだけ。2026-12-17〜）
    const keysHere = new Set(ms.map(keyOf));
    const filters = [['all', 'すべて'], ...(ms.some(isWeekend) ? [['we', '今週末']] : []), ...(keysHere.has('uefa') ? [['uefa', 'CL・EL・ECL']] : []),
        ...LEAGUE_ORDER.filter(([c]) => keysHere.has(c)).map(([c, l]) => [c, { PL: 'プレミア', PD: 'ラ・リーガ', BL1: 'ブンデス', SA1: 'セリエA', FL1: 'リーグ・アン', ELC: 'イングランド2部', PPL: 'ポルトガル', DED: 'オランダ', BSA: 'ベルギー', SPL: 'スコットランド', BL2: 'ドイツ2部', SD: 'スペイン2部', EL1: 'イングランド3部', SB: 'イタリア2部', FL2: 'フランス2部', BE2: 'ベルギー2部', DSL: 'デンマーク', SSL: 'スイス', ABL: 'オーストリア', J1: 'Jリーグ' }[c] || l.replace(/（.*）/, '')]), ...(keysHere.has('cup') ? [['cup', '国内カップ戦など']] : [])];
    const filterHtml = `
        <style>
            .sf-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
            .sf-item[hidden], .sf-day[hidden], #sf-next[hidden], #sf-empty[hidden] { display: none !important; }
        </style>
        <div class="sf-bar" role="group" aria-label="試合の絞り込み">${filters.map(([k, l], i) => `<button type="button" data-f="${k}"${i === 0 ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${esc(l)}</button>`).join('')}</div>
        <div class="pp-empty" id="sf-empty" hidden>この条件の試合はありません。</div>`;
    const filterJs = `
    <script>
    (function () {
        var btns = document.querySelectorAll('.sf-bar button');
        btns.forEach(function (b) {
            b.addEventListener('click', function () {
                var f = b.getAttribute('data-f'), n = 0;
                btns.forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
                document.querySelectorAll('.sf-day').forEach(function (day) {
                    var m = 0;
                    day.querySelectorAll('.sf-item').forEach(function (it) {
                        var show = f === 'all' || (f === 'we' ? it.getAttribute('data-we') === '1' : it.getAttribute('data-k') === f);
                        it.hidden = !show; if (show) m++;
                    });
                    day.hidden = m === 0; n += m;
                });
                var nx = document.getElementById('sf-next'); if (nx) nx.hidden = !Array.prototype.some.call(document.querySelectorAll('.sf-day.sf-next'), function (d) { return !d.hidden; });
                document.getElementById('sf-empty').hidden = n > 0;
            });
        });
    })();
    </script>`;
    // 説明は「今週の試合は○試合です。」だけ（2026-12-18 塩谷さん「冗長」）
    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">今週の試合日程</div>
            <p class="pp-lead">今週の試合は${weekCount}試合です。</p>
            ${ms.length ? filterHtml : ''}
        </section>
${thisWeek || '<section class="pp-card"><div class="pp-empty">今週の試合予定はありません。</div></section>'}
${nextWeek ? `
        <section class="pp-card pp-profile" id="sf-next"><div class="pp-name" style="font-size:1.15rem;">来週の試合日程</div></section>
${nextWeek.replace(/class="pp-card sf-day"/g, 'class="pp-card sf-day sf-next"')}` : ''}
        <section class="pp-card">
            <h2>リーグ別・選手別の日程</h2>
            <div class="pp-links">${leagueCodesWithPlayers.map(c => `<a href="../league/${LEAGUE_PAGES[c].slug}/">${esc(LEAGUE_PAGES[c].name)}</a>`).join('')}<a href="../player/">海外日本人選手一覧</a></div>
        </section>${filterJs}`;
    return pageShell({
        title: '海外日本人選手の今週の試合日程（日本時間） | しおやフットボール',
        description: `海外サッカーでプレーする日本人選手の今週（${label(todayKey)}〜${label(lastDay)}）の試合は${weekCount}試合。来週までの日程（日本時間）、リーグ戦・カップ戦・欧州大会の対戦カード、キックオフ時刻、所属する日本人選手、日本での視聴方法を毎朝更新。`,
        canonical, depth: 1,
        h1: '海外日本人選手の<br>今週の試合日程',
        appH1: '今週・来週の日程',
        breadcrumbHtml: `<a href="../index.html">TOP</a> ＞ <span>今週の試合日程</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '今週の試合日程', item: canonical }
            ]
        }, ...eventsLd(ms.slice(0, 10), canonical)],
        body,
        noindex: ms.length === 0
    });
}

// ---------- チームごとのページ（public/team/<slug>/） ----------
// 「クラブ名 日本人」などの検索の入口（2026-12-17〜）。日本人選手のいるチームだけ作る
const TEAM_DIR = path.join(PUBLIC_DIR, 'team');
const { teamSlug } = require('./public/team_names.js'); // チームのページの slug（画面の app.js と共通）
const teamsWithPlayers = [...new Set(built.map(p => p.team))];
const teamUrl = team => `${SITE}/team/${teamSlug(team)}/`;
const isThinTeam = team => !built.some(p => p.team === team && !isThin(p)); // 検索に出す選手が1人もいないチーム

function teamPage(team) {
    const tJP = teamJP(team);
    const ps = built.filter(p => p.team === team)
        .sort((a, b) => (b.total.goals + b.total.assists) - (a.total.goals + a.total.assists) || b.total.minutes - a.total.minutes);
    const code = teamLeague[team];
    const lgLabel = code ? leagueLabel(code) : '';
    const canonical = teamUrl(team);
    const upcoming = upcomingAll.filter(m => m.homeTeam.name === team || m.awayTeam.name === team).slice(0, 8);
    const recent = Object.values(matchLookup)
        .filter(m => (m.homeTeam.name === team || m.awayTeam.name === team) && FINISHED.includes(m.status) && m.competition?.name !== 'Friendlies Clubs'
            && m.utcDate && m.utcDate.substring(0, 10) >= SEASON_START_DATE)
        .sort((a, b) => b.utcDate.localeCompare(a.utcDate)).slice(0, 8);
    const names = ps.map(p => p.full).join('・');

    const upcomingHtml = upcoming.length ? upcoming.map(m => {
        const t = mjst(m.utcDate), home = m.homeTeam.name === team;
        const b = broadcastFor(m, team);
        return `
            <div class="pp-match">
                <div class="pp-match-head">${esc(compJP(m.competition?.code, m.competition?.name))}</div>
                <div class="pp-match-main"><span class="pp-vs">vs ${esc(teamJP(home ? m.awayTeam.name : m.homeTeam.name))}（${home ? 'ホーム' : 'アウェイ'}）</span><span class="pp-score">${t.label} ${timeText(m)}</span></div>${b ? `
                <div class="pp-line">視聴：${servicesHtml(b)}</div>` : ''}
            </div>`;
    }).join('') + (upcoming.some(m => m.tentative) ? `<div class="pp-note">${TENTATIVE_NOTE}</div>` : '') : `<div class="pp-empty">今季の残りの試合予定は、まだ分かっていません。</div>`;

    const recentHtml = recent.length ? recent.map(m => {
        const t = mjst(m.utcDate), home = m.homeTeam.name === team;
        const h = m.score?.fullTime?.home, a = m.score?.fullTime?.away;
        const lines = ps.map(p => {
            const r = (records[p.full] || {})[m.fixtureId];
            if (!r) return '';
            const st = r.stat, min = parseInt(st.minutes || 0), g = parseInt(st.goals || 0), as = parseInt(st.assists || 0);
            const parts = [min > 0 ? `${min}分` : '出場なし'];
            if (g > 0) parts.push(`<span class="badge b-goal">${g}ゴール</span>`);
            if (as > 0) parts.push(`<span class="badge b-ast">${as}アシスト</span>`);
            return `<div class="pp-line"><a class="jp" href="../../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a>：${parts.join(' ')}</div>`;
        }).join('');
        return `
            <div class="pp-match">
                <div class="pp-match-head">${t.year}/${t.label} ・ ${esc(compJP(m.competition?.code, m.competition?.name))}${archiveLink(m._day)}</div>
                <div class="pp-match-main"><span class="pp-vs">vs ${esc(teamJP(home ? m.awayTeam.name : m.homeTeam.name))}（${home ? 'ホーム' : 'アウェイ'}）</span><span class="pp-score">${h ?? '-'} - ${a ?? '-'}</span></div>
                ${lines}
            </div>`;
    }).join('') : `<div class="pp-empty">今季の記録はまだありません。</div>`;

    const rows = ps.map(p => {
        const T = p.total, avg = T.ratingCount ? (T.ratingSum / T.ratingCount).toFixed(2) : '-';
        const pos = p.last && p.last.position ? `<br><span>${esc(p.last.position)}</span>` : '';
        return `
                    <tr><td class="pl"><a class="jp" href="../../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a>${pos}</td><td>${T.apps}</td><td>${T.goals}</td><td>${T.assists}</td><td>${T.minutes}</td><td>${avg}</td></tr>`;
    }).join('');

    const others = teamsWithPlayers.filter(t => t !== team && teamLeague[t] && teamLeague[t] === code);
    const next = upcoming[0];
    const leadWeb = `日本時間の試合日程と、日本人選手の今季成績・直近の結果を毎日更新しています。`; // 検索向け（Web だけ）
    const lead = `${tJP}${lgLabel ? `（${lgLabel}）` : ''}に所属する日本人選手は${ps.length}人です（${names}）。`
        + (next ? `次の試合は${mdJP(mjst(next.utcDate))}の${compJP(next.competition?.code, next.competition?.name)}、${teamJP(next.homeTeam.name === team ? next.awayTeam.name : next.homeTeam.name)}戦で、日本時間${mjst(next.utcDate).time}キックオフ${next.tentative ? '予定' : ''}です。` : '')
        + leadWeb;
    const tb = teamBroadcasts(team);

    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">${esc(tJP)}の日本人選手</div>
            ${code && LEAGUE_PAGES[code] && leagueCodesWithPlayers.includes(code) ? `<div class="pp-sub"><a href="../../league/${LEAGUE_PAGES[code].slug}/">${esc(lgLabel)}</a></div>` : (lgLabel ? `<div class="pp-sub">${esc(lgLabel)}</div>` : '')}${rankLineHtml(team, code)}
            <p class="pp-lead">${esc(lead.slice(0, lead.length - leadWeb.length))}<span class="web-only">${esc(leadWeb)}</span></p>
        </section>

        <section class="pp-card">
            <h2>${esc(tJP)}の日本人選手の今季成績（${SEASON_LABEL}）</h2>
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th class="pl">選手</th><th>出場</th><th>G</th><th>A</th><th>分</th><th>評価</th></tr></thead>
                    <tbody>${rows}
                    </tbody>
                </table>
            </div>
            <div class="pp-note">リーグ戦・カップ戦・欧州大会の合計。評価点は API-Sports の数値。</div>
        </section>

        <section class="pp-card">
            <h2>${esc(tJP)}の次の試合（日本時間）</h2>${upcomingHtml}${calButtons(`team/${teamSlug(team)}`, tJP)}
            <div class="pp-note web-only"><a href="../../schedule/">海外日本人選手の今週の試合日程（全チーム）</a></div>
        </section>
${tb.length ? `
        <section class="pp-card">
            <h2>${esc(tJP)}の試合を日本で観るには</h2>${broadcastTableHtml(tb)}
        </section>
` : ''}
        <section class="pp-card">
            <h2>${esc(tJP)}の直近の結果と日本人選手の出場</h2>${recentHtml}
        </section>
${others.length ? `
        <section class="pp-card">
            <h2>${esc(lgLabel.replace(/（.*）/, ''))}のほかの日本人所属チーム</h2>
            <div class="pp-links">${others.map(t => `<a href="../${teamSlug(t)}/">${esc(teamJP(t))}</a>`).join('')}</div>
        </section>` : ''}
        <div class="pp-back"><a href="../../player/">海外日本人選手の一覧へ</a></div>`;

    const desc = `${tJP}に所属する日本人選手（${names}）の試合日程（日本時間）・結果・今季成績。`
        + (next ? `次の試合は${mdJP(mjst(next.utcDate))}の${teamJP(next.homeTeam.name === team ? next.awayTeam.name : next.homeTeam.name)}戦。` : '') + '毎日更新。';
    return pageShell({
        title: `${tJP}の日本人選手 試合日程・結果 | しおやフットボール`,
        description: desc, canonical, depth: 2,
        h1: `${esc(tJP)}の日本人選手の<br>試合日程・結果`,
        appH1: esc(tJP),
        breadcrumbHtml: `<a href="../../index.html">TOP</a> ＞ <a href="../../player/">海外日本人選手一覧</a> ＞ <span>${esc(tJP)}</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '海外日本人選手一覧', item: `${SITE}/player/` },
                { '@type': 'ListItem', position: 3, name: `${tJP}の日本人選手`, item: canonical }
            ]
        }, {
            '@context': 'https://schema.org', '@type': 'SportsTeam', name: tJP, sport: 'サッカー', url: canonical,
            athlete: ps.map(p => ({ '@type': 'Person', name: p.full, url: playerUrl(p.full) }))
        }, ...eventsLd(upcoming.slice(0, 5), canonical)],
        body,
        noindex: isThinTeam(team)
    });
}

// ---------- 得点・アシストランキング（public/ranking/。2026-12-17〜） ----------
// 「海外組 得点ランキング」「日本人 アシスト ランキング」などの検索の入口。
// 選手ページと同じ数字（今季の公式戦すべて＝リーグ戦・国内カップ戦・欧州カップ戦の合計）で並べる
const RANK_MAX = 20;          // 1つの表に出す順位（同じ順位の人はまとめて出す）
const PER90_MIN_MINUTES = 450; // 90分あたりの表に載せる最低の出場時間（5試合分。途中出場の数分だけで上に来ないように）
const RATING_MIN_APPS = 5;    // 平均評価点の表に載せる最低の出場試合数（1試合だけの高い点が上に来ないように）
function rankRows(list, valueOf, fmt = v => v) {
    // 同じ数字は同じ順位（1, 2, 2, 4…）。同じ数字の中では出場時間の短い順（効率の良い順）
    const sorted = list.filter(p => valueOf(p) > 0).sort((a, b) => valueOf(b) - valueOf(a) || a.total.minutes - b.total.minutes);
    const out = [];
    let rank = 0;
    sorted.forEach((p, i) => {
        if (i === 0 || valueOf(p) !== valueOf(sorted[i - 1])) rank = i + 1;
        if (rank <= RANK_MAX) out.push({ p, rank, value: fmt(valueOf(p)) });
    });
    // 最後の順位に同じ数字の選手が大勢いて表が長くなるときは、その順位をまとめて「ほか○人」にする
    let rest = null;
    if (out.length > RANK_MAX) {
        const lastRank = out[out.length - 1].rank;
        const tail = out.filter(r => r.rank === lastRank);
        if (lastRank > 1) { rest = { count: tail.length, value: tail[0].value }; out.splice(out.length - tail.length); }
    }
    out.rest = rest;
    return out;
}
const avgRating = p => p.total.ratingCount ? p.total.ratingSum / p.total.ratingCount : 0;
function rankingPage() {
    const canonical = `${SITE}/ranking/`;
    const ps = built.filter(p => p.total.apps > 0);
    const asOf = mdJP(jst(new Date().toISOString()));
    const lgShort = p => p.league ? leagueLabel(p.league).replace(/（.*）$/, '') : '';
    const tables = [
        { id: 'goals', h: 'ゴール数ランキング', col: 'ゴール', unit: 'ゴール', rows: rankRows(ps, p => p.total.goals) },
        { id: 'assists', h: 'アシスト数ランキング', col: 'アシスト', unit: 'アシスト', rows: rankRows(ps, p => p.total.assists) },
        { id: 'involve', h: '得点関与（ゴール＋アシスト）ランキング', col: '得点関与', unit: '', pre: '得点関与', rows: rankRows(ps, p => p.total.goals + p.total.assists) },
        { id: 'per90', h: `90分あたりの得点関与ランキング（${PER90_MIN_MINUTES}分以上出場）`, col: '90分あたり', unit: '', rows: rankRows(ps.filter(p => p.total.minutes >= PER90_MIN_MINUTES), p => Math.round((p.total.goals + p.total.assists) * 9000 / p.total.minutes) / 100, v => v.toFixed(2)) },
        { id: 'minutes', h: '出場時間ランキング', col: '出場(分)', unit: '分', rows: rankRows(ps, p => p.total.minutes) },
        { id: 'rating', h: `平均評価点ランキング（${RATING_MIN_APPS}試合以上出場）`, col: '平均評価点', unit: '', rows: rankRows(ps.filter(p => p.total.apps >= RATING_MIN_APPS), avgRating, v => v.toFixed(2)) }
    ];
    const tableHtml = t => t.rows.length ? `
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <tr><th style="white-space:nowrap;">順位</th><th>選手</th><th style="white-space:nowrap;">${t.col}</th><th style="white-space:nowrap;">試合</th></tr>${t.rows.map(({ p, rank, value }) => `
                    <tr><td>${rank}</td><td class="pl"><a class="jp" href="../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a><br><span><a href="../team/${teamSlug(p.team)}/" class="pp-dim">${esc(teamJP(p.team))}</a>${lgShort(p) ? `（${esc(lgShort(p))}）` : ''}</span></td><td><b>${value}</b></td><td>${p.total.apps}</td></tr>`).join('')}
                </table>
            </div>${t.rows.rest ? `
            <div class="pp-note">ほかに${t.rows.rest.count}人が${t.pre || ''}${t.rows.rest.value}${t.unit}です。</div>` : ''}` : `<div class="pp-empty">まだ記録がありません。</div>`;
    const top = t => t.rows.filter(r => r.rank === 1);
    const names = t => top(t).map(r => `${r.p.full}（${teamJP(r.p.team)}）`).join('と');
    const [G, A, I] = tables; // 先頭の3つ（ゴール・アシスト・得点関与）
    // 説明は1文だけ（2026-12-18 塩谷さん「冗長」）
    const lead = '公式戦（リーグ戦・国内カップ戦・欧州カップ戦の合計）の成績ランキングです。';
    const partialNote = PARTIAL_RECORDS.length ? `<div class="pp-note">${esc(PARTIAL_RECORDS.join('・'))}選手は、データの取り込み中のため、今季の記録の一部がまだ入っていません。</div>` : '';
    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">${SEASON_LABEL}シーズンのランキング</div>
            <p class="pp-lead">${esc(lead)}</p>
            <div class="pp-links">${tables.map(t => `<a href="#${t.id}">${esc(t.h.replace(/ランキング.*$/, ''))}</a>`).join('')}</div>
        </section>
${tables.map(t => `
        <section class="pp-card" id="${t.id}">
            <h2>${esc(t.h)}</h2>${tableHtml(t)}
        </section>`).join('')}
        <section class="pp-card">
            <h2>このランキングについて</h2>
            <div class="pp-note" style="margin-top:0;">試合の記録は API-Football（API-Sports）のデータで、当サイトに掲載している日本人選手${built.length}人が対象です。同じ数字の選手は同じ順位とし、出場時間の短い順に並べています。評価点は同サービスの数値です。リーグごとの成績は<a href="../player/">選手一覧</a>から各リーグのページで、並べ替えのできる表は<a href="../dashboard.html">シーズン成績</a>で見られます。</div>${partialNote}
        </section>`;
    const itemList = (t, name) => ({
        '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: t.rows.length,
        itemListElement: t.rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.p.full, url: playerUrl(r.p.full) }))
    });
    return pageShell({
        title: `海外日本人選手 得点・アシストランキング ${SEASON_LABEL} | しおやフットボール`,
        description: `海外でプレーする日本人サッカー選手の${SEASON_LABEL}シーズンのゴール・アシスト・得点関与・出場時間・平均評価点のランキング。`
            + (top(G).length ? `${asOf}時点の得点王は${top(G).map(r => r.p.full).join('・')}（${G.rows[0].value}ゴール）。` : '') + '毎朝更新。',
        canonical, depth: 1,
        h1: '海外日本人選手の<br>得点・アシストランキング',
        appH1: '得点・アシスト',
        breadcrumbHtml: `<a href="../index.html">TOP</a> ＞ <span>得点・アシストランキング</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '得点・アシストランキング', item: canonical }
            ]
        }, itemList(G, `海外日本人選手 ゴール数ランキング ${SEASON_LABEL}`), itemList(A, `海外日本人選手 アシスト数ランキング ${SEASON_LABEL}`)],
        body
    });
}

// ---------- 順位表（public/standings/。2026-12-17〜。数字は update_standings.js が全試合の結果から計算したもの） ----------
const standingsCodes = [...LEAGUE_ORDER.map(l => l[0]), 'CL', 'EL', 'ECL'].filter(c => STND[c] && STND[c].rows.some(r => built.some(p => p.team === r.team)));
const STANDINGS_DAYS = 14; // 順位表のページに出す「これからの試合」の範囲
// 順位表の一覧のボタンの名前（2026-12-18 塩谷さん）：五大リーグは正式名、ほかは知名度が低いので「国名＋何部」
// （イングランドは長いので「英」）、欧州カップは CL・EL・ECL。下の見出しは正式名（standingsInfo の name）のまま
const STANDINGS_BUTTON = {
    ELC: '英２部', EL1: '英３部', BL2: 'ドイツ２部', SD: 'スペイン２部', SB: 'イタリア２部', FL2: 'フランス２部',
    PPL: 'ポルトガル１部', DED: 'オランダ１部', BSA: 'ベルギー１部', BE2: 'ベルギー２部', SPL: 'スコットランド１部',
    DSL: 'デンマーク１部', SSL: 'スイス１部', ABL: 'オーストリア１部', CL: 'CL', EL: 'EL', ECL: 'ECL'
};
const standingsButtonName = c => STANDINGS_BUTTON[c] || standingsInfo(c).name;
// 対戦カードを押したときの行き先（public/data/standings/links.json。2026-12-18 塩谷さん「対戦カードを押すと各リーグの順位表に」）。
// 大会のコード（OTHER なら大会名から）で順位表を選び、ホームかアウェイがその表にいるときだけ飛ぶ（match_card.js が読む）
writeIfChanged(path.join(__dirname, 'public', 'data', 'standings', 'links.json'), JSON.stringify({
    slugs: Object.fromEntries(standingsCodes.map(c => [c, standingsInfo(c).slug])),
    nameToCode: COMPETITION_NAME_TO_KEY,
    teams: Object.fromEntries(standingsCodes.map(c => [c, STND[c].rows.map(r => r.team)]))
}));
const formHtml = form => form.map(x => x === 'W' ? '<b class="fw">○</b>' : x === 'D' ? '<b class="fd">△</b>' : '<b class="fl">●</b>').join('');
const signed = n => n > 0 ? `+${n}` : `${n}`;
const moveHtml = r => !r.prev || r.prev === r.rank ? '' : r.prev > r.rank ? `<span class="mu">↑${r.prev - r.rank}</span>` : `<span class="md">↓${r.rank - r.prev}</span>`;
const zoneOf = (code, rank) => (STANDINGS[code].zones || []).find(z => rank >= z[0] && rank <= z[1]);
const playersOf = team => built.filter(p => p.team === team);
const matchKey = m => m.competition?.code && m.competition.code !== 'OTHER' ? m.competition.code : leagueKeyOfMatch(m);
// 出場枠の色は、19色のうちライト（1番の地）でもダーク（2番の地）でも見える中間の濃さの色から選ぶ（2026-12-17 作り直し）
// 日本人選手の所属クラブは、行の地の色ではなく、クラブ名の前の小さな四角（--accent）と太字・選手名の色で示す
const STANDINGS_STYLE = `<style>
        .st-table td, .st-table th { padding: 6px 2px; white-space: nowrap; }
        .st-table td.pl { white-space: normal; min-width: 5.5em; }
        .st-table tr.jp td.pl > a:first-child { color: var(--text); font-weight: bold; }
        .st-table tr.jp td.pl > a:first-child::before { content: ''; display: inline-block; width: 0.55em; height: 0.55em; margin-right: 5px; background: var(--accent); vertical-align: 0.1em; }
        .st-table .rk { border-left: 5px solid transparent; font-weight: bold; }
        .st-table .pt { font-weight: bold; }
        .st-table .fw { color: var(--good); } .st-table .fd { color: var(--sub); } .st-table .fl { color: var(--c7); }
        .st-table .mu, .st-table .md { display: block; font-size: 0.65rem; font-weight: normal; } .st-table .mu { color: var(--good); } .st-table .md { color: var(--c7); }
        html[data-theme="theme-grass"] .st-table .fl, html[data-theme="theme-grass"] .st-table .md { color: var(--c12); }
        .st-table .st-plain { color: var(--text); font-weight: normal; }
        .z-cl { border-left-color: var(--c11) !important; } .z-cl2 { border-left-color: var(--c5) !important; } .z-el { border-left-color: var(--c18) !important; } .z-ecl { border-left-color: var(--c8) !important; }
        .z-up { border-left-color: var(--c11) !important; } .z-po { border-left-color: var(--c18) !important; } .z-low { border-left-color: var(--c14) !important; } .z-downpo { border-left-color: var(--c9) !important; } .z-down { border-left-color: var(--c7) !important; }
        .st-key { display: inline-block; border-left: 5px solid; padding-left: 5px; margin: 0 10px 4px 0; font-size: 0.75rem; color: var(--sub); }
        .st-scroll a { scroll-margin-top: 80px; }
    </style>`;
const jpClubSentence = (code, list) => list.map(r => `${teamJP(r.team)}（${playersOf(r.team).map(p => p.full).join('・')}）が${r.rank}位`).join('、');

// 全クラブの順位表の行（日本人の所属クラブに印と選手名）。up はページの深さ（'../../' か '../'）
function fullRowsHtml(code, up) {
    return STND[code].rows.map(r => {
        const z = zoneOf(code, r.rank), ps = playersOf(r.team);
        const name = ps.length ? `<a href="${up}team/${teamSlug(r.team)}/">${esc(teamJP(r.team))}</a><br><span>${ps.map(p => `<a class="jp" href="${up}player/${encodeURIComponent(p.full)}/" style="font-weight:normal;">${esc(p.full)}</a>`).join('・')}</span>` : `<b class="st-plain" style="font-weight:normal;">${esc(teamJP(r.team))}</b>`;
        return `
                    <tr${ps.length ? ' class="jp"' : ''}><td class="rk${z ? ` z-${z[2]}` : ''}">${r.rank}${moveHtml(r)}</td><td class="pl">${name}</td><td>${r.p}</td><td class="pt">${r.pts}${r.adjust ? '※' : ''}</td><td>${r.w}-${r.d}-${r.l}</td><td>${signed(r.gf - r.ga)}</td><td>${formHtml(r.form)}</td></tr>`;
    }).join('');
}
const zonesOf = code => [...new Map((STANDINGS[code].zones || []).map(z => [z[2], z])).values()];
const adjustsOf = code => Object.entries(POINT_ADJUST[code] || {}).filter(([id]) => STND[code].rows.some(r => r.id === +id)).map(([, j]) => j.note);

function standingsPage(code) {
    const S = STND[code], info = standingsInfo(code), euro = ['CL', 'EL', 'ECL'].includes(code);
    const label = euro ? info.name : leagueLabel(code) || info.name;
    const canonical = standingsUrl(code);
    const jpRows = S.rows.filter(r => playersOf(r.team).length);
    const rankBy = new Map(S.rows.map(r => [r.team, r.rank]));
    const lastDay = mdJP(mjst(S.last)), top = S.rows[0];
    const jpCount = jpRows.reduce((n, r) => n + playersOf(r.team).length, 0);
    const lead = `${SEASON_LABEL}シーズンの${label}${euro ? 'のリーグフェーズ' : ''}の順位表です（日本時間${lastDay}までの試合の結果）。首位は${teamJP(top.team)}（勝点${top.pts}）。`
        + `日本人選手の所属クラブは${jpRows.length}つで、${jpClubSentence(code, jpRows.slice(0, 5))}${jpRows.length > 5 ? 'など' : ''}です。`
        + (euro ? '8位までがベスト16に進み、9位から24位はプレーオフを戦います。' : '') + '毎朝更新。';
    const rows = fullRowsHtml(code, '../../');
    const zones = [...new Map((STANDINGS[code].zones || []).map(z => [z[2], z])).values()];
    const adjusts = Object.entries(POINT_ADJUST[code] || {}).filter(([id]) => S.rows.some(r => r.id === +id)).map(([, j]) => j.note);
    const next = upcomingAll.filter(m => matchKey(m) === code && rankBy.has(m.homeTeam.name) && rankBy.has(m.awayTeam.name) && (playersOf(m.homeTeam.name).length || playersOf(m.awayTeam.name).length)
        && new Date(m.utcDate).getTime() < nowMs + STANDINGS_DAYS * 86400000);
    const withRank = t => `${esc(teamJP(t))}（${rankBy.get(t)}位）`;
    const body = `${STANDINGS_STYLE}
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">${esc(info.name)}の順位表</div>
            <p class="pp-lead web-only">${esc(lead)}</p>
        </section>

        <section class="pp-card">
            <h2>${esc(info.name)} 順位表（${SEASON_LABEL}）</h2>
            <div class="pp-table-wrap">
                <table class="pp-table st-table">
                    <thead><tr><th>順</th><th class="pl">クラブ</th><th>試</th><th>点</th><th>勝-分-敗</th><th>差</th><th>直近5試合</th></tr></thead>
                    <tbody>${rows}
                    </tbody>
                </table>
            </div>
            <div style="margin-top:10px;">${zones.map(z => `<span class="st-key z-${z[2]}">${esc(z[3])}</span>`).join('')}</div>
            <div class="pp-note" style="text-align:left;">クラブ名の前に四角の印が付いた行が日本人選手の所属クラブ。点＝勝点、差＝得失点差。直近5試合は右がいちばん新しい結果（○勝ち・△引き分け・●負け）。↑↓は1週間前の順位との差。${euro || !zones.length ? '' : '出場枠や昇降格の範囲は目安で、カップ戦の結果などで変わることがあります。'}${adjusts.length ? `<br>※ ${adjusts.map(esc).join('。')}。` : ''}${S.missing ? `<br>結果を取り込み中の試合が${S.missing}試合あります。` : ''}</div>
        </section>
${next.length ? `
        <section class="pp-card">
            <h2>日本人所属クラブのこれからの試合（日本時間）</h2>${next.slice(0, 10).map(m => `
            <div class="pp-match">
                <div class="pp-match-head">${mjst(m.utcDate).label} ${timeText(m)}</div>
                <div class="pp-match-main"><span class="pp-vs">${withRank(m.homeTeam.name)} vs ${withRank(m.awayTeam.name)}</span></div>
                <div class="pp-line">日本人選手：${[...playersOf(m.homeTeam.name), ...playersOf(m.awayTeam.name)].map(p => `<a class="jp" href="../../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a>`).join('、')}</div>
            </div>`).join('')}${next.slice(0, 10).some(m => m.tentative) ? `
            <div class="pp-note">${TENTATIVE_NOTE}</div>` : ''}${BROADCASTS.byCode[code] ? `
            <div class="pp-line">視聴：${servicesHtml(BROADCASTS.byCode[code])}</div>` : ''}
        </section>` : ''}
        <section class="pp-card">
            <h2>ほかの順位表・関連ページ</h2>
            <div class="pp-links">${euro ? '<a href="../../europe/">CL・EL・ECLの日本人選手</a>' : leagueCodesWithPlayers.includes(code) ? `<a href="../../league/${LEAGUE_PAGES[code].slug}/">${esc(info.name)}の日本人選手</a>` : ''}${standingsCodes.filter(c => c !== code).map(c => `<a href="../${standingsInfo(c).slug}/">${esc(standingsInfo(c).name)}</a>`).join('')}</div>
        </section>
        <div class="pp-back"><a href="../">順位表の一覧へ</a></div>`;
    return pageShell({
        title: `${info.name}順位表 ${SEASON_LABEL}｜日本人選手の所属クラブの順位`,
        description: `${label}の${SEASON_LABEL}シーズンの順位表（${lastDay}までの結果）。日本人選手${jpCount}人の所属クラブに印を付け、${jpRows.slice(0, 3).map(r => `${teamJP(r.team)}${r.rank}位`).join('、')}など、勝点・得失点差・直近5試合・先週からの動きを毎朝更新。`,
        canonical, depth: 2,
        h1: `${esc(info.name)}の<br>順位表 ${SEASON_LABEL}`,
        appH1: `${esc(info.name)} 順位表`,
        breadcrumbHtml: `<a href="../../index.html">TOP</a> ＞ <a href="../">順位表</a> ＞ <span>${esc(info.name)}</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '順位表', item: `${SITE}/standings/` },
                { '@type': 'ListItem', position: 3, name: `${info.name}の順位表`, item: canonical }
            ]
        }, ...eventsLd(next.slice(0, 10), canonical)],
        body
    });
}

// 順位表の一覧：日本人選手の所属クラブだけを、リーグごとに並べる
function standingsIndexPage() {
    const canonical = `${SITE}/standings/`;
    const domestic = standingsCodes.filter(c => !['CL', 'EL', 'ECL'].includes(c));
    const clubs = domestic.flatMap(c => STND[c].rows.filter(r => playersOf(r.team).length).map(r => ({ ...r, code: c })));
    const firsts = clubs.filter(r => r.rank === 1);
    const last = domestic.map(c => STND[c].last).sort().pop();
    // リーグごとに全クラブの順位表。上のボタンで切り替える（最初はプレミアリーグ。#premier-league のように URL の # でも開ける。2026-12-17〜）
    const card = (c, i) => {
        const S = STND[c], info = standingsInfo(c), jp = S.rows.filter(r => playersOf(r.team).length), zs = zonesOf(c), adj = adjustsOf(c);
        return `
        <section class="pp-card st-league" id="${info.slug}" data-lg="${info.slug}"${i ? ' hidden' : ''}>
            <h2>${esc(info.name)}</h2>
            <div class="pp-note" style="text-align:left; margin-top:0;">${esc(info.name)}には現在${jp.length}つのクラブに日本人が所属しています。</div>
            <div class="pp-table-wrap">
                <table class="pp-table st-table">
                    <thead><tr><th>順</th><th class="pl">クラブ</th><th>試</th><th>点</th><th>勝-分-敗</th><th>差</th><th>直近5試合</th></tr></thead>
                    <tbody>${fullRowsHtml(c, '../')}
                    </tbody>
                </table>
            </div>
            <div style="margin-top:10px;">${zs.map(z => `<span class="st-key z-${z[2]}">${esc(z[3])}</span>`).join('')}</div>${adj.length ? `
            <div class="pp-note" style="text-align:left;">※ ${adj.map(esc).join('。')}。</div>` : ''}
            <div class="pp-note"><a href="${info.slug}/">${esc(info.name)}の順位表のページ（日本人所属クラブのこれからの試合も）</a></div>
        </section>`;
    };
    // 上の説明文は無し（2026-12-18 塩谷さん「この説明は冗長。全ていらない」）
    const body = `${STANDINGS_STYLE}
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">海外サッカー 順位表</div>
            <div class="sf-bar st-bar" role="group" aria-label="リーグを選ぶ">${standingsCodes.map((c, i) => `<a href="#${standingsInfo(c).slug}" data-lg="${standingsInfo(c).slug}"${i ? '' : ' class="on"'}>${esc(standingsButtonName(c))}</a>`).join('')}</div>
        </section>
        <style>
            .st-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
            .st-league[hidden] { display: none !important; }
            .st-league { scroll-margin-top: 90px; }
        </style>
${standingsCodes.map(card).join('')}
    <script>
    (function () {
        var tabs = document.querySelectorAll('.st-bar a'), cards = document.querySelectorAll('.st-league');
        function show(slug, scroll) {
            var ok = false;
            cards.forEach(function (c) { var m = c.getAttribute('data-lg') === slug; c.hidden = !m; if (m) ok = true; });
            if (!ok) return;
            tabs.forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-lg') === slug); });
            if (scroll) document.getElementById(slug).scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        tabs.forEach(function (t) { t.addEventListener('click', function (e) { e.preventDefault(); show(t.getAttribute('data-lg'), true); history.replaceState(null, '', '#' + t.getAttribute('data-lg')); }); });
        if (location.hash) show(location.hash.slice(1), false);
        window.addEventListener('hashchange', function () { show(location.hash.slice(1), true); });
    })();
    </script>
        <section class="pp-card">
            <h2>このページについて</h2>
            <div class="pp-note" style="margin-top:0; text-align:left;">点＝勝点、差＝得失点差。直近5試合は右がいちばん新しい結果（○勝ち・△引き分け・●負け）。↑↓は1週間前の順位との差。※は、処分などで勝点が変わっているクラブ（理由は各リーグの順位表に書いています）。順位は、API-Football（API-Sports）の試合結果から当サイトが計算しています。</div>
        </section>`;
    return pageShell({
        title: `海外サッカー順位表 ${SEASON_LABEL}｜プレミア・ラ・リーガ・ブンデスほか${standingsCodes.length}大会（日本人所属クラブに印） | しおやフットボール`,
        description: `海外サッカー${standingsCodes.length}大会の${SEASON_LABEL}シーズンの順位表（全クラブ）。勝点・勝敗・得失点差・直近5試合・先週からの順位の動きを毎朝更新。日本人選手の所属クラブ（${clubs.length}クラブ）には印と選手名。プレミアリーグ、ラ・リーガ、ブンデスリーガ、ベルギー、オランダ、CL・EL・ECLなど。`,
        canonical, depth: 1,
        h1: `海外サッカー順位表<br>${SEASON_LABEL}`,
        appH1: '順位表',
        breadcrumbHtml: '<a href="../index.html">TOP</a> ＞ <span>順位表</span>',
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '順位表', item: canonical }
            ]
        }, {
            '@context': 'https://schema.org', '@type': 'ItemList', name: '海外サッカーの順位表', numberOfItems: standingsCodes.length,
            itemListElement: standingsCodes.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: `${standingsInfo(c).name}の順位表`, url: standingsUrl(c) }))
        }],
        body
    });
}

// ---------- 公式ハイライト動画（fetch_videos.js が作る public/data/videos.json。2026-12-17〜） ----------
// 埋め込まず、サムネイルと題名を出して YouTube へリンクする。題名は配信サービスの物なので、
// 軽量フォントではなく端末の字で出す（yt-title。check_font_chars.js は数えない）。国旗以外の絵文字は消す（サイトに絵文字を出さない決まり）
const VIDEOS = (() => { try { return JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'videos.json'), 'utf8')).videos || []; } catch (e) { return []; } })();
const cleanTitle = t => t.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/\s{2,}/g, ' ').trim();
const VIDEO_STYLE = `<style>
        .yt-list { display: grid; gap: 10px; }
        .yt-card { display: flex; gap: 10px; text-decoration: none; color: var(--text); align-items: flex-start; }
        .yt-card img { width: 128px; height: 72px; object-fit: cover; border-radius: 6px; flex: none; background: var(--line); }
        .yt-title { font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif; font-size: 0.82rem; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
        .yt-meta { display: block; font-size: 0.72rem; color: var(--sub); margin-top: 2px; }
    </style>`;
const videoCards = (vs, max) => vs.slice(0, max).map(v => `
            <a class="yt-card" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">
                ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" decoding="async" width="128" height="72">` : ''}
                <span><span class="yt-title">${esc(cleanTitle(v.title))}</span><span class="yt-meta">YouTube・${esc(v.channel)}・${mdJP(jst(v.published))}</span></span>
            </a>`).join('');
const videoSection = (heading, vs, max) => vs.length ? `${VIDEO_STYLE}
        <section class="pp-card">
            <h2>${heading}</h2>
            <div class="yt-list">${videoCards(vs, max)}
            </div>
            <div class="pp-note">日本で放映権を持つ配信サービスの YouTube 公式チャンネルの動画です。押すと YouTube で開きます。</div>
        </section>` : '';

// ---------- 試合ごとの日本人選手の記録（欧州カップのページと、直近の試合結果のページで使う） ----------
// 試合番号 → [{ p, stat }]（出場時間の長い順）
const statsByFixture = {};
for (const p of built) for (const { stat } of p.recs) (statsByFixture[stat.fixtureId] = statsByFixture[stat.fixtureId] || []).push({ p, stat });
for (const l of Object.values(statsByFixture)) l.sort((a, b) => parseInt(b.stat.minutes || 0) - parseInt(a.stat.minutes || 0));
// 今季の、日本人選手のいるチームの終わった試合（新しい順）
const finishedAll = Object.values(matchLookup)
    .filter(m => m.utcDate && m.utcDate.substring(0, 10) >= SEASON_START_DATE && FINISHED.includes(m.status) && (dict[m.homeTeam.name] || dict[m.awayTeam.name]) && m.competition?.name !== 'Friendlies Clubs')
    .sort((a, b) => b.utcDate.localeCompare(a.utcDate));
const statLine = ({ p, stat }) => {
    const min = parseInt(stat.minutes || 0), g = parseInt(stat.goals || 0), as = parseInt(stat.assists || 0), r = parseFloat(stat.rating);
    const name = `<a class="jp" href="../player/${encodeURIComponent(p.full)}/" style="font-weight:bold;">${esc(p.full)}</a>`;
    if (min === 0) return `<div class="pp-line">${name} 出場なし</div>`;
    return `<div class="pp-line">${name} ${min}分${g > 0 ? ` <span class="badge b-goal">${g}ゴール</span>` : ''}${as > 0 ? ` <span class="badge b-ast">${as}アシスト</span>` : ''}${!isNaN(r) && r > 0 ? ` 評価点 ${r.toFixed(1)}` : ''}</div>`;
};
const scoreText = m => {
    const h = m.score?.fullTime?.home, a = m.score?.fullTime?.away;
    return (h === null || h === undefined) ? '-' : `${h} - ${a}${m.status === 'PEN' ? '（PK戦）' : m.status === 'AET' ? '（延長）' : ''}`;
};
const resultCard = (m, head) => `
            <div class="pp-match">
                <div class="pp-match-head">${head}</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(teamJP(m.homeTeam.name))} vs ${esc(teamJP(m.awayTeam.name))}</span><span class="pp-score">${scoreText(m)}</span></div>
                ${(statsByFixture[m.fixtureId] || []).map(statLine).join('') || '<div class="pp-line">日本人選手の出場記録はありません。</div>'}
            </div>`;

// ---------- 欧州カップ（CL・EL・ECL）の日本人選手（public/europe/。2026-12-17〜） ----------
// 「チャンピオンズリーグ 日本人選手」などの検索の入口。今あるデータだけで作る
const EURO_MAIN_FROM = '2026-09-01'; // この日より前の試合は予選・プレーオフ。★ 新シーズンに直す
const EURO_COMPS = [['CL', 'UEFAチャンピオンズリーグ', 'チャンピオンズリーグ（CL）'], ['EL', 'UEFAヨーロッパリーグ', 'ヨーロッパリーグ（EL）'], ['ECL', 'UEFAカンファレンスリーグ', 'カンファレンスリーグ（ECL）']];
function europePage() {
    const canonical = `${SITE}/europe/`;
    const asOf = mdJP(jst(new Date().toISOString()));
    const comps = EURO_COMPS.map(([code, full, label]) => {
        const main = [...Object.values(matchLookup), ...upcomingAll].filter(m => m.competition?.code === code && m.utcDate && m.utcDate.substring(0, 10) >= EURO_MAIN_FROM && m.utcDate.substring(0, 10) <= SEASON_END_DATE);
        const teams = new Set(main.flatMap(m => [m.homeTeam.name, m.awayTeam.name]).filter(t => dict[t]));
        const members = built.filter(p => teams.has(p.team));
        // 本大会の成績（予選・プレーオフは入れない）
        const rows = built.map(p => {
            const rs = p.recs.filter(r => r.stat.compCode === code && r.match.utcDate.substring(0, 10) >= EURO_MAIN_FROM);
            const t = { p, apps: 0, minutes: 0, goals: 0, assists: 0, sum: 0, n: 0 };
            for (const { stat } of rs) {
                const min = parseInt(stat.minutes || 0), r = parseFloat(stat.rating);
                if (min > 0) t.apps++;
                t.minutes += min; t.goals += parseInt(stat.goals || 0); t.assists += parseInt(stat.assists || 0);
                if (!isNaN(r) && r > 0) { t.sum += r; t.n++; }
            }
            return t;
        }).filter(t => t.apps > 0 || members.includes(t.p))
            .sort((a, b) => (b.goals + b.assists) - (a.goals + a.assists) || b.goals - a.goals || b.minutes - a.minutes);
        return { code, full, label, members, rows,
            next: upcomingAll.filter(m => m.competition?.code === code && (dict[m.homeTeam.name] || dict[m.awayTeam.name])),
            recent: finishedAll.filter(m => m.competition?.code === code && m.utcDate.substring(0, 10) >= EURO_MAIN_FROM) };
    });
    const active = comps.filter(c => c.members.length);
    const jpOf = m => built.filter(p => p.team === m.homeTeam.name || p.team === m.awayTeam.name);
    // 次の試合：大会ごとに、いちばん近い試合から4日以内（＝次の節）
    const nextRound = c => { if (!c.next.length) return []; const end = new Date(c.next[0].utcDate).getTime() + 4 * 86400000; return c.next.filter(m => new Date(m.utcDate).getTime() <= end); };
    const recentRound = c => { if (!c.recent.length) return []; const from = new Date(c.recent[0].utcDate).getTime() - 4 * 86400000; return c.recent.filter(m => new Date(m.utcDate).getTime() >= from); };
    const scorers = comps.flatMap(c => c.rows.filter(r => r.goals > 0).map(r => ({ ...r, code: c.code }))).sort((a, b) => b.goals - a.goals);
    const countText = active.map(c => `${c.code}に${c.members.length}人`).join('、');
    // 説明は1文だけ（2026-12-18 塩谷さん：括弧の中とその後ろはいらない）
    const lead = `${SEASON_LABEL}シーズンの欧州カップ戦の本大会に出ているクラブには、${countText}の日本人選手が所属しています。`;
    const compHtml = active.map(c => {
        const b = BROADCASTS.byCode[c.code], nx = nextRound(c), rc = recentRound(c);
        return `
        <section class="pp-card" id="${c.code.toLowerCase()}">
            <h2>${esc(c.label)}の日本人選手</h2>
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th class="pl">選手</th><th>出場</th><th>G</th><th>A</th><th>分</th><th>評価</th></tr></thead>
                    <tbody>${c.rows.map(r => `
                    <tr><td class="pl"><a class="jp" href="../player/${encodeURIComponent(r.p.full)}/">${esc(r.p.full)}</a><br><span>${esc(teamJP(r.p.team))}</span></td><td>${r.apps}</td><td>${r.goals}</td><td>${r.assists}</td><td>${r.minutes}</td><td>${r.n ? (r.sum / r.n).toFixed(2) : '-'}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>${STND[c.code] ? `
            <div class="pp-note"><a href="../standings/${standingsInfo(c.code).slug}/">${esc(c.label)}の順位表</a></div>` : ''}
        </section>
        <section class="pp-card">
            <h2>${c.code}の次の試合（日本時間）</h2>${nx.map(m => `
            <div class="pp-match">
                <div class="pp-match-head">${mjst(m.utcDate).label} ${timeText(m)}</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(teamJP(m.homeTeam.name))} vs ${esc(teamJP(m.awayTeam.name))}</span></div>
                <div class="pp-line">日本人選手：${jpOf(m).map(p => `<a class="jp" href="../player/${encodeURIComponent(p.full)}/">${esc(p.full)}</a>`).join('、')}</div>
            </div>`).join('') || '<div class="pp-empty">次の試合は、まだ決まっていません。</div>'}${nx.some(m => m.tentative) ? `
            <div class="pp-note">${TENTATIVE_NOTE}</div>` : ''}${b ? `
            <div class="pp-line">視聴：${servicesHtml(b)}</div>` : ''}
        </section>${rc.length ? `
        <section class="pp-card">
            <h2>${c.code}の直近の結果</h2>${rc.map(m => resultCard(m, `${mjst(m.utcDate).label} ${mjst(m.utcDate).time}`)).join('')}
        </section>` : ''}`;
    }).join('');
    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">欧州カップ戦の日本人選手</div>
            <p class="pp-lead">${esc(lead)}</p>
            <div class="pp-links">${active.map(c => `<a href="#${c.code.toLowerCase()}">${esc(c.label)}</a>`).join('')}</div>
        </section>
${compHtml}
        <section class="pp-card">
            <h2>このページについて</h2>
            <div class="pp-note" style="margin-top:0; text-align:left;">成績は本大会（リーグフェーズ以降）の合計で、8月までの予選・プレーオフは含みません。出場0の選手は、クラブは本大会に出ていて、本人の出場記録がまだない選手です。記録は API-Football（API-Sports）のデータです。配信の詳しい内容は<a href="../watch/">海外サッカーを日本で観る方法</a>へ。</div>
        </section>`;
    return pageShell({
        title: `チャンピオンズリーグの日本人選手 ${SEASON_LABEL}｜CL・EL・ECLの日程と成績 | しおやフットボール`,
        description: `${SEASON_LABEL}シーズンのチャンピオンズリーグ（CL）・ヨーロッパリーグ（EL）・カンファレンスリーグ（ECL）に出ている日本人選手の一覧（${active.map(c => `${c.code} ${c.members.length}人`).join('・')}）。次の試合の日本時間、出場・ゴール・アシスト、直近の結果、視聴方法を毎朝更新。`,
        canonical, depth: 1,
        h1: 'CL・EL・ECLの<br>日本人選手',
        appH1: 'CL・EL・ECL',
        breadcrumbHtml: `<a href="../index.html">TOP</a> ＞ <span>欧州カップ戦の日本人選手</span>`,
        jsonLd: [{
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '欧州カップ戦の日本人選手', item: canonical }
            ]
        }, ...eventsLd(active.flatMap(nextRound).slice(0, 10), canonical)],
        body,
        noindex: !active.length
    });
}

// ---------- 直近1週間の試合結果（public/results/。2026-12-17〜） ----------
// 「海外組 日本人 試合結果」などの検索の入口。1日ごとのページ（archive/）と違い、1週間のゴール・アシストと全選手の出場をまとめて見られる
const RESULT_DAYS = 7;
function resultsPage() {
    const canonical = `${SITE}/results/`;
    const todayKey = eveOf(new Date().toISOString()).ymd;
    const shift = (k, d) => new Date(Date.parse(k) + d * 86400000).toISOString().slice(0, 10);
    // 区切りは「夜」ごと（朝6時まで前の日）。今日の夜の試合がもう終わっていれば、それも入れる
    const ms = finishedAll.filter(m => eveOf(m.utcDate).ymd >= shift(todayKey, -RESULT_DAYS));
    const byDay = {};
    for (const m of ms) (byDay[eveOf(m.utcDate).ymd] = byDay[eveOf(m.utcDate).ymd] || []).push(m);
    const days = Object.keys(byDay).sort().reverse();
    const label = k => `${+k.slice(5, 7)}月${+k.slice(8, 10)}日`;
    const span = days.length ? `${label(days[days.length - 1])}〜${label(days[0])}` : '';
    // 1週間の合計（選手ごと）
    const week = new Map();
    for (const m of ms) for (const { p, stat } of statsByFixture[m.fixtureId] || []) {
        const t = week.get(p.full) || { p, apps: 0, minutes: 0, goals: 0, assists: 0, best: 0 };
        const min = parseInt(stat.minutes || 0), r = parseFloat(stat.rating);
        if (min > 0) t.apps++;
        t.minutes += min; t.goals += parseInt(stat.goals || 0); t.assists += parseInt(stat.assists || 0);
        if (!isNaN(r) && min >= 45) t.best = Math.max(t.best, r);
        week.set(p.full, t);
    }
    const all = [...week.values()], played = all.filter(t => t.apps > 0);
    const contrib = played.filter(t => t.goals + t.assists > 0).sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.minutes - b.minutes);
    const top = played.filter(t => t.best > 0).sort((a, b) => b.best - a.best).slice(0, 5);
    const ga = t => [t.goals ? `${t.goals}ゴール` : '', t.assists ? `${t.assists}アシスト` : ''].filter(Boolean).join('・');
    const row = (t, right) => `
            <div class="pp-match"><div class="pp-match-main"><span class="pp-vs"><a class="jp" href="../player/${encodeURIComponent(t.p.full)}/">${esc(t.p.full)}</a><span class="pp-dim" style="font-size:0.8rem;">（${esc(teamJP(t.p.team))}）</span></span><span class="pp-score">${right}</span></div></div>`;
    const goalTotal = contrib.reduce((n, t) => n + t.goals, 0), assistTotal = contrib.reduce((n, t) => n + t.assists, 0);
    const lead = ms.length ? `${span}は、海外でプレーする日本人選手の所属チームの試合が${ms.length}試合あり、${played.length}人が出場しました。日本人選手の成績は合計${goalTotal}ゴール・${assistTotal}アシスト${contrib.length ? `で、${contrib.slice(0, 4).map(t => `${t.p.full}が${ga(t)}`).join('、')}${contrib.length > 4 ? 'など' : ''}` : ''}です。深夜・早朝の試合は、前の日の夜の試合としてまとめています。毎朝更新。` : 'この1週間は、海外でプレーする日本人選手の所属チームの試合がありませんでした。';
    const body = `
        <section class="pp-card pp-profile">
            <div class="pp-name" style="font-size:1.3rem;">直近1週間の試合結果</div>
            <p class="pp-lead">${esc(lead)}</p>
            <div class="pp-links">${days.map(k => `<a href="#d${k.replace(/-/g, '')}">${label(k)}</a>`).join('')}</div>
        </section>${contrib.length ? `
        <section class="pp-card">
            <h2>この1週間のゴール・アシスト</h2>${contrib.map(t => row(t, ga(t))).join('')}
        </section>` : ''}${top.length ? `
        <section class="pp-card">
            <h2>評価点の高かった選手</h2>${top.map(t => row(t, t.best.toFixed(1))).join('')}
            <div class="pp-note">45分以上出場した試合の、いちばん高い評価点（API-Sports の数値）。</div>
        </section>` : ''}
${days.map(k => `
        <section class="pp-card" id="d${k.replace(/-/g, '')}">
            <h2>${eveOf(byDay[k][0].utcDate).label}の結果</h2>${byDay[k].sort((a, b) => a.utcDate.localeCompare(b.utcDate)).map(m => resultCard(m, `${eveOf(m.utcDate).time} ・ ${esc(compJP(m.competition?.code, m.competition?.name))}`)).join('')}
        </section>`).join('')}
${videoSection('この1週間の公式ハイライト動画', VIDEOS.filter(v => Date.parse(v.published) >= Date.now() - 7 * 86400000), 8)}
        <section class="pp-card">
            <h2>ほかの日の結果・これからの試合</h2>
            <div class="pp-links"><a href="../archive/index.html">過去の試合結果カレンダー</a><a href="../schedule/">今週の試合日程</a><a href="../ranking/">得点・アシストランキング</a><a href="../europe/">CL・EL・ECLの日本人選手</a></div>
        </section>`;
    return pageShell({
        title: `海外日本人選手の試合結果${span ? `（${span}）` : ''}ゴール・出場時間まとめ | しおやフットボール`,
        description: `海外サッカーの日本人選手の試合結果まとめ。${span ? `${span}は${ms.length}試合に${played.length}人が出場し、合計${goalTotal}ゴール・${assistTotal}アシスト。` : ''}${contrib.length ? `${contrib.slice(0, 3).map(t => `${t.p.full}（${ga(t)}）`).join('、')}ほか、` : ''}全選手の出場時間・評価点を毎朝更新。`,
        canonical, depth: 1,
        h1: '海外日本人選手の<br>直近1週間の試合結果',
        appH1: '直近1週間の結果',
        breadcrumbHtml: `<a href="../index.html">TOP</a> ＞ <span>直近1週間の試合結果</span>`,
        jsonLd: {
            '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'しおやフットボール', item: `${SITE}/` },
                { '@type': 'ListItem', position: 2, name: '直近1週間の試合結果', item: canonical }
            ]
        },
        body,
        noindex: ms.length === 0
    });
}

// ---------- 書き出し ----------
fs.mkdirSync(PLAYER_DIR, { recursive: true });
let changed = 0;
const sitemapEntries = [];

// 前回の lastmod を引き継ぐ（中身が変わったページだけ今日の日付にする）
const sitemapPath = path.join(PUBLIC_DIR, 'sitemap_players.xml');
const prevLastmod = {};
if (fs.existsSync(sitemapPath)) {
    const re = /<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g;
    let mm; const xml = fs.readFileSync(sitemapPath, 'utf8');
    while ((mm = re.exec(xml))) prevLastmod[mm[1]] = mm[2];
}
const today = jst(new Date().toISOString()).ymd;

for (const p of built) {
    const file = path.join(PLAYER_DIR, p.full, 'index.html');
    const did = writeIfChanged(file, playerPage(p));
    if (did) changed++;
    const loc = playerUrl(p.full);
    if (isThin(p)) continue; // 検索に出さないページはサイトマップにも載せない
    sitemapEntries.push({ loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
const idxChanged = writeIfChanged(path.join(PLAYER_DIR, 'index.html'), indexPage());

// お気に入りの選手選び（players.html）用の一覧（2026-12-18〜）：辞書の全選手の読み（50音順用）・所属・リーグ・今季の成績
// アプリも Web も本番のこのファイルを読む（アプリに入れた辞書は古くなるため）
(function writePlayersIndex() {
    const lgName = c => STANDINGS_BUTTON[c] || (LEAGUE_PAGES[c]?.name) || leagueLabel(c).replace(/（.*）$/, '') || c;
    const ageOf = p => { const b = p.last && p.last.birth; if (!b) return null; const t = jst(new Date().toISOString()).ymd; return parseInt(t.slice(0, 4)) - parseInt(b.slice(0, 4)) - (t.slice(5) < b.slice(5) ? 1 : 0); };
    const order = new Map(LEAGUE_ORDER.map(([c], i) => [c, i]));
    const players = built.map(p => {
        const key = Object.entries(dict[p.team] || {}).find(([, v]) => v.full === p.full)?.[0] || '';
        return {
            key, full: p.full, short: p.short, ...(FLAG_OF[p.full] ? { flag: FLAG_OF[p.full] } : {}), team: p.team, teamJP: teamJP(p.team),
            lg: p.league || 'other', lgOrder: p.league && order.has(p.league) ? order.get(p.league) : 99,
            reading: readingOf({ full: p.full, first: p.last?.first, last: p.last?.family, key }),
            roman: p.last?.roman || '', ga: p.total.goals + p.total.assists, age: ageOf(p),
            pos: p.last?.position || null  // API のポジション（GK/DF/MF/FW）。今週の日本代表で適性の表に無い選手の仮の適性に使う
        };
    });
    const leagues = LEAGUE_ORDER.map(([c]) => [c, lgName(c), players.filter(x => x.lg === c).length]).filter(x => x[2]);
    const other = players.filter(x => x.lg === 'other').length;
    if (other) leagues.push(['other', 'その他', other]);
    writeIfChanged(path.join(PUBLIC_DIR, 'data', 'players_index.json'), JSON.stringify({ leagues, players }));
})();
const idxLoc = `${SITE}/player/`;
sitemapEntries.unshift({ loc: idxLoc, lastmod: idxChanged || !prevLastmod[idxLoc] ? today : prevLastmod[idxLoc] });

// 辞書から外れた選手のページを消す
const keep = new Set(built.map(p => p.full));
let removed = 0;
// 名前の表記を直した選手の、古い住所 → 新しい住所（古い住所で検索やリンクから来た人を送る。2026-12-23）
const RENAMED_PLAYERS = { '橋岡太樹': '橋岡大樹' };
for (const [from, to] of Object.entries(RENAMED_PLAYERS)) {
    if (!keep.has(to) || keep.has(from)) continue;
    const url = playerUrl(to);
    // すぐに移る meta refresh と canonical（GitHub Pages では本物の転送ができないため。Google はこれを転送として扱う）
    writeIfChanged(path.join(PLAYER_DIR, from, 'index.html'), `<!DOCTYPE html>
<html lang="ja"><head><meta charset="UTF-8"><title>${esc(to)}のページへ移ります</title>
<link rel="canonical" href="${url}"><meta http-equiv="refresh" content="0; url=../${encodeURIComponent(to)}/"></head>
<body><a href="../${encodeURIComponent(to)}/">${esc(to)}のページへ</a></body></html>
`);
    keep.add(from);
}
for (const name of fs.readdirSync(PLAYER_DIR)) {
    const full = path.join(PLAYER_DIR, name);
    if (fs.statSync(full).isDirectory() && !keep.has(name)) {
        fs.rmSync(full, { recursive: true, force: true });
        removed++;
    }
}

// リーグ別ページ
fs.mkdirSync(LEAGUE_DIR, { recursive: true });
let leagueChanged = 0;
for (const code of leagueCodesWithPlayers) {
    const did = writeIfChanged(path.join(LEAGUE_DIR, LEAGUE_PAGES[code].slug, 'index.html'), leaguePage(code));
    if (did) leagueChanged++;
    if (isThinLeague(code)) continue;
    const loc = leagueUrl(code);
    sitemapEntries.push({ loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
// チームごとのページ
fs.mkdirSync(TEAM_DIR, { recursive: true });
let teamChanged = 0;
for (const team of teamsWithPlayers) {
    const did = writeIfChanged(path.join(TEAM_DIR, teamSlug(team), 'index.html'), teamPage(team));
    if (did) teamChanged++;
    if (isThinTeam(team)) continue;
    const loc = teamUrl(team);
    sitemapEntries.push({ loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
// 日本人選手がいなくなったチームのページを消す
{
    const keepTeam = new Set(teamsWithPlayers.map(teamSlug));
    for (const name of fs.readdirSync(TEAM_DIR)) {
        const full = path.join(TEAM_DIR, name);
        if (fs.statSync(full).isDirectory() && !keepTeam.has(name)) fs.rmSync(full, { recursive: true, force: true });
    }
}
// このサイトについて
{
    const did = writeIfChanged(path.join(PUBLIC_DIR, 'about', 'index.html'), aboutPage());
    const loc = `${SITE}/about/`;
    sitemapEntries.push({ loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
// 得点・アシストランキング
{
    const did = writeIfChanged(path.join(PUBLIC_DIR, 'ranking', 'index.html'), rankingPage());
    const loc = `${SITE}/ranking/`;
    sitemapEntries.splice(1, 0, { loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
// 欧州カップの日本人選手・直近1週間の試合結果
for (const [dir, make] of [['europe', europePage], ['results', resultsPage]]) {
    const did = writeIfChanged(path.join(PUBLIC_DIR, dir, 'index.html'), make());
    const loc = `${SITE}/${dir}/`;
    sitemapEntries.splice(1, 0, { loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
// 順位表（一覧と、大会ごと）。日本人選手がいなくなった大会のページは消す
if (standingsCodes.length) {
    const ST_DIR = path.join(PUBLIC_DIR, 'standings');
    const put = (file, html, loc, at) => { const did = writeIfChanged(file, html); const e = { loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] }; if (at) sitemapEntries.splice(at, 0, e); else sitemapEntries.push(e); };
    put(path.join(ST_DIR, 'index.html'), standingsIndexPage(), `${SITE}/standings/`, 1);
    for (const c of standingsCodes) put(path.join(ST_DIR, standingsInfo(c).slug, 'index.html'), standingsPage(c), standingsUrl(c));
    const keep = new Set(standingsCodes.map(c => standingsInfo(c).slug));
    for (const name of fs.readdirSync(ST_DIR)) { const full = path.join(ST_DIR, name); if (fs.statSync(full).isDirectory() && !keep.has(name)) fs.rmSync(full, { recursive: true, force: true }); }
}
// RSS（海外日本人選手のゴール・アシスト。直近14日。2026-12-17〜）
{
    const FEED_DAYS = 14;
    const since = Date.now() - FEED_DAYS * 86400000;
    const xmlEsc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const items = [];
    for (const p of built) for (const { stat, match: m } of p.recs) {
        const g = parseInt(stat.goals || 0), a = parseInt(stat.assists || 0);
        if (g + a === 0 || !FINISHED.includes(m.status) || Date.parse(m.utcDate) < since) continue;
        const ga = [g ? `${g}ゴール` : '', a ? `${a}アシスト` : ''].filter(Boolean).join('・');
        const score = `${teamJP(m.homeTeam.name)} ${m.score.fullTime.home}-${m.score.fullTime.away} ${teamJP(m.awayTeam.name)}`;
        // 公開時刻：キックオフから2時間後（試合が終わったころ）
        const pub = new Date(Date.parse(m.utcDate) + 2 * 3600000);
        items.push({ pub, title: `${p.full}が${ga}（${score}・${compJP(m.competition?.code, m.competition?.name)}）`,
            link: playerUrl(p.full), guid: `${m.fixtureId}-${p.full}`,
            desc: `${p.full}（${teamJP(p.team)}）が${mdJP(mjst(m.utcDate))}の${compJP(m.competition?.code, m.competition?.name)}、${score}で${parseInt(stat.minutes || 0)}分出場し、${ga}。` });
    }
    items.sort((x, y) => y.pub - x.pub);
    const latest = items[0] ? items[0].pub : new Date(Date.parse(SEASON_START_DATE));
    const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>しおやフットボール｜海外日本人選手のゴール・アシスト</title>
  <link>${SITE}/</link>
  <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>
  <description>海外でプレーする日本人サッカー選手のゴール・アシストを、試合ごとにお知らせします（直近${FEED_DAYS}日）。毎朝更新。</description>
  <language>ja</language>
  <lastBuildDate>${latest.toUTCString()}</lastBuildDate>
${items.map(i => `  <item>
    <title>${xmlEsc(i.title)}</title>
    <link>${i.link}</link>
    <guid isPermaLink="false">${xmlEsc(i.guid)}</guid>
    <pubDate>${i.pub.toUTCString()}</pubDate>
    <description>${xmlEsc(i.desc)}</description>
  </item>`).join('\n')}
</channel>
</rss>
`;
    writeIfChanged(path.join(PUBLIC_DIR, 'feed.xml'), feed);
}
// 日本で観る方法
{
    const did = writeIfChanged(path.join(PUBLIC_DIR, 'watch', 'index.html'), watchPage());
    const loc = `${SITE}/watch/`;
    sitemapEntries.splice(1, 0, { loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
// 今週の試合日程
{
    const did = writeIfChanged(path.join(PUBLIC_DIR, 'schedule', 'index.html'), schedulePage());
    const loc = `${SITE}/schedule/`;
    sitemapEntries.splice(1, 0, { loc, lastmod: did || !prevLastmod[loc] ? today : prevLastmod[loc] });
}
// 日本人選手がいなくなったリーグのページを消す
const keepLeague = new Set(leagueCodesWithPlayers.map(c => LEAGUE_PAGES[c].slug));
for (const name of fs.readdirSync(LEAGUE_DIR)) {
    const full = path.join(LEAGUE_DIR, name);
    if (fs.statSync(full).isDirectory() && !keepLeague.has(name)) fs.rmSync(full, { recursive: true, force: true });
}

// トップ（generate_web_index.js）の「選手別の試合日程・成績」の欄に使う、リーグ別の選手一覧
{
    const groups = LEAGUE_ORDER.map(([code, label]) => ({ code, label, slug: leagueCodesWithPlayers.includes(code) ? LEAGUE_PAGES[code].slug : null, players: built.filter(p => p.league === code) }));
    groups.push({ code: null, label: 'その他のリーグ', slug: null, players: built.filter(p => !p.league) });
    const out = groups.filter(g => g.players.length).map(g => ({ ...g, players: g.players.map(p => ({ full: p.full, team: teamJP(p.team) })) }));
    writeIfChanged(path.join(PUBLIC_DIR, 'data', 'players_by_league.json'), JSON.stringify(out));
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries.map(e => `  <url>
    <loc>${e.loc}</loc>
    <lastmod>${e.lastmod}</lastmod>
  </url>`).join('\n')}
</urlset>
`;
writeIfChanged(sitemapPath, sitemap);

console.log(`[Player] 選手ページ ${built.length}人分（更新 ${changed}、削除 ${removed}）、リーグ別ページ ${leagueCodesWithPlayers.length}件（更新 ${leagueChanged}）、チーム別ページ ${teamsWithPlayers.length}件（更新 ${teamChanged}）、一覧・sitemap_players.xml を生成しました。`);
