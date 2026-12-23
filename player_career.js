// player_career.js
// 選手ページの「経歴（移籍の履歴）」「シーズンごとの成績」「タイトル」「けが・離脱の状況」を作る部品（2026-12-16）。
// データは data_raw/（fetch_season_data.js career が有料版の期間に保存。非公開）。無い選手は何も出さない。
// generate_player_pages.js が使う。API は使わない。

const fs = require('fs');
const path = require('path');
const { LEAGUE_NAME_BY_ID } = require('./site_dicts');
const { TEAM_NAMES_JA, COMPETITION_LABELS } = require('./public/team_names.js');

const RAW = path.join(__dirname, 'data_raw');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const teamJP = n => TEAM_NAMES_JA[n] || n;
const readRaw = (dir, id) => { try { return JSON.parse(fs.readFileSync(path.join(RAW, dir, `${id}.json`), 'utf8')); } catch (e) { return null; } };
const ymdJP = d => { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return `${y}年${m}月${dd}日`; };
const ymJP = d => { if (!d) return ''; const [y, m] = d.split('-').map(Number); return `${y}年${m}月`; };

// ---------- 移籍の形 ----------
function transferType(t) {
    if (!t || t === 'N/A' || t === '-') return '';
    // 「€ 7.5M」→「750万ユーロ」、「€ 500K」→「50万ユーロ」（記号の € は軽量フォントに無く、日本語の方が読みやすい）
    const m = t.match(/^([€$£])\s*([\d.,]+)\s*([MK])?/i);
    if (m) {
        const cur = { '€': 'ユーロ', '$': 'ドル', '£': 'ポンド' }[m[1]];
        let v = parseFloat(m[2].replace(',', '.'));
        const man = m[3] && m[3].toUpperCase() === 'M' ? v * 100 : m[3] && m[3].toUpperCase() === 'K' ? v / 10 : v / 10000;
        const txt = man >= 1 ? `${Number(man.toFixed(1))}万` : `${Math.round(man * 10000)}`;
        return `完全移籍（移籍金 ${txt}${cur}）`;
    }
    const k = t.toLowerCase();
    if (k === 'loan') return '期限付き移籍';
    if (k.includes('back from loan') || k.includes('return from loan') || k.includes('loan end')) return '期限付き移籍から復帰';
    if (k.startsWith('free')) return 'フリー移籍';
    if (k === 'transfer') return '完全移籍';
    return t;
}
function transfersOf(id) {
    const r = readRaw('transfers', id);
    const list = (r && r.response && r.response[0] && r.response[0].transfers) || [];
    // 無所属の期間は、選手本人の名前（例：Tomiyasu Takehiro）がチーム名として入っている
    const last = ((r && r.response && r.response[0] && r.response[0].player && r.response[0].player.name) || '').split(' ').pop();
    const club = n => (last && last.length > 2 && n.includes(last)) ? '無所属' : teamJP(n);
    const seen = new Set();
    return list
        .filter(x => x.date && x.teams && x.teams.in && x.teams.out && x.teams.in.name && x.teams.out.name && x.teams.in.name !== x.teams.out.name) // 片方のチーム名が空の行がある（永田滉太朗の2023年）
        .sort((a, b) => b.date.localeCompare(a.date))
        // 同じ移籍が数日ずれて2回入っていることがあるので、同じチームの組み合わせは30日以内なら1つにする
        .filter(x => {
            const k = `${x.teams.out.name}|${x.teams.in.name}`;
            const t = Date.parse(x.date);
            if ([...seen].some(([kk, tt]) => kk === k && Math.abs(tt - t) < 30 * 864e5)) return false;
            seen.add([k, t]); return true;
        })
        .map(x => ({ date: x.date, from: club(x.teams.out.name), to: club(x.teams.in.name), type: transferType(x.type) }));
}

// ---------- タイトル ----------
// トロフィーの返事には大会の番号が無いので、大会名（＋国）で表示名を決める。無ければ英語のまま
const TROPHY_NAMES = {
    'Emperor Cup|Japan': '天皇杯', 'Super Cup|Japan': 'スーパーカップ（日本）', 'J1 League|Japan': 'J1リーグ', 'J2 League|Japan': 'J2リーグ',
    'J3 League|Japan': 'J3リーグ', 'J-League Cup|Japan': 'ルヴァンカップ', 'AFC Champions League|Asia': 'AFCチャンピオンズリーグ',
    'AFC Champions League Elite|Asia': 'AFCチャンピオンズリーグ', 'EAFF E-1 Football Championship|Asia': 'E-1選手権', 'Asian Cup|Asia': 'アジアカップ',
    'AFC U23 Asian Cup|Asia': 'AFC U23アジアカップ', 'AFC U20 Asian Cup|Asia': 'AFC U20アジアカップ', 'Asian Games|Asia': 'アジア競技大会',
    'Premier League|England': 'プレミアリーグ', 'FA Cup|England': 'FAカップ', 'League Cup|England': 'EFLカップ', 'Community Shield|England': 'コミュニティ・シールド',
    'Championship|England': 'チャンピオンシップ', 'La Liga|Spain': 'ラ・リーガ', 'Copa del Rey|Spain': 'コパ・デル・レイ', 'Super Cup|Spain': 'スーペルコパ',
    'Bundesliga|Germany': 'ブンデスリーガ', '2. Bundesliga|Germany': '2. ブンデスリーガ', 'DFB Pokal|Germany': 'DFBポカール', 'Super Cup|Germany': 'DFLスーパーカップ',
    'Serie A|Italy': 'セリエA', 'Coppa Italia|Italy': 'コッパ・イタリア', 'Ligue 1|France': 'リーグ・アン', 'Coupe de France|France': 'クープ・ドゥ・フランス',
    'Eredivisie|Netherlands': 'エールディヴィジ', 'KNVB Beker|Netherlands': 'KNVBカップ', 'Super Cup|Netherlands': 'ヨハン・クライフ・スハール',
    'Primeira Liga|Portugal': 'プリメイラ・リーガ', 'Taça de Portugal|Portugal': 'ポルトガルカップ', 'Jupiler Pro League|Belgium': 'ジュピラー・プロ・リーグ',
    'Cup|Belgium': 'ベルギーカップ', 'Super Cup|Belgium': 'ベルギー・スーパーカップ', 'Premiership|Scotland': 'スコティッシュ・プレミアシップ',
    'FA Cup|Scotland': 'スコティッシュ・カップ', 'League Cup|Scotland': 'スコティッシュ・リーグカップ', 'Bundesliga|Austria': 'オーストリア・ブンデスリーガ',
    'Cup|Austria': 'オーストリアカップ', 'Super League|Switzerland': 'スイス・スーパーリーグ', 'Superliga|Denmark': 'デンマーク・スーペルリーガ',
    'UEFA Champions League|World': 'UEFAチャンピオンズリーグ', 'UEFA Europa League|World': 'UEFAヨーロッパリーグ', 'UEFA Europa League|Europe': 'UEFAヨーロッパリーグ',
    'UEFA Europa Conference League|World': 'UEFAカンファレンスリーグ', 'UEFA Super Cup|World': 'UEFAスーパーカップ', 'FIFA Club World Cup|World': 'FIFAクラブワールドカップ',
    'Scottish Cup|Scotland': 'スコティッシュ・カップ', 'AFC Asian Cup|Asia': 'アジアカップ', 'First Division A|Belgium': 'ジュピラー・プロ・リーグ',
    'Super Cup|Portugal': 'ポルトガル・スーパーカップ', 'Taça da Liga|Portugal': 'ポルトガル・リーグカップ', 'UEFA Super Cup|Europe': 'UEFAスーパーカップ',
    'UEFA Champions League|Europe': 'UEFAチャンピオンズリーグ', 'UEFA U21 Championship|Europe': 'U-21欧州選手権', 'Trophée des Champions|France': 'トロフェ・デ・シャンピオン',
    'Virsliga|Latvia': 'ラトビア1部', 'Cup|Croatia': 'クロアチアカップ', 'HNL|Croatia': 'クロアチア1部', '2. Liga|Austria': 'オーストリア2部',
    'Super Cup|Poland': 'ポーランド・スーパーカップ', 'Cup|Poland': 'ポーランドカップ', 'Schweizer Pokal|Switzerland': 'スイスカップ', 'Challenge League|Switzerland': 'スイス2部',
    'League One|England': 'リーグ・ワン', 'EFL Trophy|England': 'EFLトロフィー', 'Qatar Cup|Qatar': 'カタールカップ', 'Stars League|Qatar': 'カタール・スターズリーグ',
    'FIFA Intercontinental Cup|World': 'FIFAインターコンチネンタルカップ', 'Svenska Cupen|Sweden': 'スウェーデンカップ', 'AFC U17 Asian Cup|Asia': 'AFC U17アジアカップ'
};
// 上の表に無い大会（プレシーズンの親善大会、キリンカップ、地域カップ、ユースのリーグなど）は「主なタイトル」に出さない
const PLACE_JP = { 'Winner': '優勝', '2nd Place': '準優勝' };
function trophiesOf(id) {
    const r = readRaw('trophies', id);
    const list = (r && r.response) || [];
    const withSeason = new Set(list.filter(x => x.season).map(x => `${x.league}|${x.country}|${x.place}`));
    const seen = new Set();
    return list
        .filter(x => PLACE_JP[x.place])
        .filter(x => x.season || !withSeason.has(`${x.league}|${x.country}|${x.place}`)) // 同じ大会の「年が空の行」は重なりなので外す
        .filter(x => TROPHY_NAMES[`${x.league}|${x.country}`])
        .map(x => ({
            name: TROPHY_NAMES[`${x.league}|${x.country}`],
            season: x.season ? String(x.season).replace(/^(\d{4})\/\d{2}(\d{2})$/, '$1-$2') : '',
            place: PLACE_JP[x.place]
        }))
        .filter(x => { const k = `${x.name}|${x.season}|${x.place}`; if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((a, b) => (a.place === '優勝' ? 0 : 1) - (b.place === '優勝' ? 0 : 1) || b.season.localeCompare(a.season));
}

// ---------- けが・離脱 ----------
// けが・病気ではない理由（代表の活動・出場停止・登録外など）は出さない。
// 「Inactive」「Off The Roster」は登録外、「Tired」は休養（2026-12-22：これらが「けがで離脱中」と出ていた）
const SIDELINE_SKIP = /international duty|red card|yellow card|suspend|coach'?s decision|rest|personal reasons|birth of child|family|inactive|off the roster|tired/i;
const INJURY_JP = [
    [/hamstring/i, 'ハムストリングのけが'], [/knee|cruciate|acl|meniscus/i, 'ひざのけが'], [/ankle/i, '足首のけが'], [/thigh/i, '太ももの負傷'],
    [/calf/i, 'ふくらはぎのけが'], [/groin|adductor/i, '股関節・内転筋のけが'], [/hip/i, '股関節のけが'], [/back|lumbar/i, '背中・腰のけが'],
    [/foot|toe|metatars/i, '足のけが'], [/shoulder/i, '肩のけが'], [/head|concussion/i, '頭部のけが'], [/muscle|muscular/i, '筋肉系のけが'],
    [/achilles/i, 'アキレス腱のけが'], [/rib/i, '肋骨のけが'], [/hand|wrist|finger/i, '手のけが'], [/illness|virus|flu|covid/i, '体調不良'],
    [/surgery/i, '手術'], [/eye/i, '目のけが'], [/contusion|bruise/i, '打撲'], [/health/i, '体調不良'], [/injury|knock|wound/i, 'けが']
];
// どの型にも合わない種別（Unknown など）は、けがと決めつけず、理由を書かない（空の文字）
const injuryJP = t => (INJURY_JP.find(([re]) => re.test(t || '')) || [null, ''])[1];
// 今まさに離脱中のもの（終わりの日が無い、または今日より後）と、直近の離脱。
// lastSeenYmd＝その選手が最後に試合のメンバー（出場かベンチ）に入った日。離脱の始まりより後にメンバーに入っていれば、
// もう戻っているので「離脱中」としない（API は終わりの日を入れないままの記録が多く、戻った選手が離脱中と出ていた。2026-12-22）
function sidelinedOf(id, todayYmd, lastSeenYmd) {
    const r = readRaw('sidelined', id);
    const list = ((r && r.response) || []).filter(x => x.start && !SIDELINE_SKIP.test(x.type || '')).sort((a, b) => b.start.localeCompare(a.start));
    const fetched = r && r.fetchedAt ? r.fetchedAt.slice(0, 10) : null;
    const back = x => !!lastSeenYmd && lastSeenYmd > x.start;
    const current = list.find(x => x.start <= todayYmd && (!x.end || x.end >= todayYmd) && !back(x));
    return {
        fetched,
        current: current ? { type: injuryJP(current.type), start: current.start, end: current.end } : null,
        recent: list.slice(0, 5).map(x => ({ type: injuryJP(x.type), start: x.start, end: x.end }))
    };
}

// ---------- シーズンごとの成績（クラブ） ----------
// players_<年>/<番号>.json の大会ごとの行を、シーズン×チームでまとめる。日本の大会は暦年なので「2024年」、ほかは「2024-25」
// 元データの誤りと分かった行（選手番号|年|チーム）。
// 永田滉太朗：FCポルトへの移籍は2025年7月（横浜FCの発表）なのに、2023・2024年にポルトBの同じ数字の行がある
const SEASON_ROW_SKIP = new Set(['370138|2023|FC Porto B', '370138|2024|FC Porto B']);
function seasonsOf(id, untilYear) {
    const rows = [];
    for (let y = untilYear; y >= 2015; y--) {
        const r = readRaw(`players_${y}`, id);
        const st = (r && r.response && r.response[0] && r.response[0].statistics) || [];
        const byTeam = new Map();
        for (const s of st) {
            // クラブの親善試合・日本代表（年代別を含む）・チームの分からない行は除く
            if (!s.team || !s.team.name || !s.league || s.league.id === 667 || /Japan|^(Germany|England|Denmark) U\d/.test(s.team.name)) continue;
            const apps = s.games.appearences || 0;
            if (!apps || SEASON_ROW_SKIP.has(`${id}|${y}|${s.team.name}`)) continue;
            const k = s.team.name;
            const t = byTeam.get(k) || { team: teamJP(k), japan: false, apps: 0, goals: 0, assists: 0, minutes: 0, league: null, leagueApps: -1 };
            t.apps += apps; t.goals += s.goals.total || 0; t.assists += s.goals.assists || 0; t.minutes += s.games.minutes || 0;
            if (s.league.country === 'Japan') t.japan = true;
            // 主な大会＝いちばん多く出た大会（リーグ戦が多い）
            if (apps > t.leagueApps) { t.leagueApps = apps; t.league = LEAGUE_NAME_BY_ID[s.league.id] || (COMPETITION_LABELS[s.league.name] || {}).jp || s.league.name; }
            byTeam.set(k, t);
        }
        for (const t of byTeam.values()) rows.push({ ...t, season: t.japan ? `${y}年` : `${y}-${String(y + 1).slice(2)}`, year: y });
    }
    return rows;
}

// ---------- HTML ----------
function careerHtml(p, opts) {
    if (!p.id) return { html: '', firstClub: null };
    const { todayYmd, lastSeasonYear, playerName, lastSeenYmd, hideSeasons = false } = opts;
    const parts = [];

    const sd = sidelinedOf(p.id, todayYmd, lastSeenYmd);
    if (sd.current) {
        parts.push(`
        <section class="pp-card">
            <h2>けが・離脱の状況</h2>
            <div class="pp-line">${sd.current.type ? `<b>${esc(sd.current.type)}</b>で離脱中` : '<b>離脱中</b>'}（${esc(ymdJP(sd.current.start))}から${sd.current.end ? `、${esc(ymdJP(sd.current.end))}ごろまでの見込み` : ''}）</div>
            <div class="pp-note">API-Sports の情報（${esc(ymdJP(sd.fetched))} 時点）。最新の状況はクラブの発表をご確認ください。</div>
        </section>`);
    }

    const seasons = hideSeasons ? [] : seasonsOf(p.id, lastSeasonYear); // 下部組織の記録しか無い選手は出さない（API の記録が一部だけのため）
    if (seasons.length) {
        parts.push(`
        <section class="pp-card">
            <h2>${esc(playerName)}のシーズンごとの成績（クラブ）</h2>
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th>シーズン</th><th class="pl">チーム</th><th>出場</th><th>G</th><th>A</th></tr></thead>
                    <tbody>${seasons.map(x => `
                    <tr><td>${esc(x.season)}</td><td class="pl">${esc(x.team)}<br><span>${esc(x.league || '')}</span></td><td>${x.apps}</td><td>${x.goals}</td><td>${x.assists}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
            <div class="pp-note">クラブの公式戦（リーグ戦・カップ戦・国際大会）の合計。日本の大会は暦年（1年分）。API-Sports の数値で、古いシーズンは記録の無い試合もあります。</div>
        </section>`);
    }

    const tr = transfersOf(p.id);
    if (tr.length) {
        parts.push(`
        <section class="pp-card">
            <h2>${esc(playerName)}の経歴（移籍の履歴）</h2>${tr.map(x => `
            <div class="pp-match">
                <div class="pp-match-head">${esc(ymdJP(x.date))}${x.type ? ` ・ ${esc(x.type)}` : ''}</div>
                <div class="pp-match-main"><span class="pp-vs">${esc(x.from)} → ${esc(x.to)}</span></div>
            </div>`).join('')}
            <div class="pp-note">API-Sports の情報。期限付き移籍からの買い取りなどは、表記が実際と異なることがあります。</div>
        </section>`);
    }

    const tp = trophiesOf(p.id);
    if (tp.length) {
        parts.push(`
        <section class="pp-card">
            <h2>${esc(playerName)}の主なタイトル</h2>
            <div class="pp-table-wrap">
                <table class="pp-table">
                    <thead><tr><th>シーズン</th><th class="pl">大会</th><th>成績</th></tr></thead>
                    <tbody>${tp.map(x => `
                    <tr><td>${esc(x.season || '-')}</td><td class="pl">${esc(x.name)}</td><td>${esc(x.place)}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
            <div class="pp-note">所属チーム・代表として獲得したもの。API-Sports の情報。</div>
        </section>`);
    }

    const oldest = tr.length ? tr[tr.length - 1] : null;
    return { html: parts.join(''), firstClub: oldest ? oldest.from : null, injured: sd.current };
}

module.exports = { careerHtml, transfersOf, trophiesOf, seasonsOf, sidelinedOf };
