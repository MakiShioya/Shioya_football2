// kana_reading.js：選手の名前のローマ字（API-Sports の firstname / lastname）から、50音順に並べるための読み（ひらがな）を作る（2026-12-18〜）
// お気に入りの選手選び（players.html）と選手一覧の検索で使う。
// ・ヘボン式のローマ字をひらがなに直すだけなので、長い音を書かない名前（ohashi＝おおはし など）は「おはし」になる。並べ替えの目安としては十分
// ・名前がカタカナの選手（外国にルーツのある選手など）は、ローマ字ではなく画面の名前から読みを作る（READING_FIX）
const TABLE = {
    kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ', shi: 'し', cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', chi: 'ち',
    tsu: 'つ', nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ', hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ', mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
    rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ', gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ', bya: 'びゃ', byu: 'びゅ', byo: 'びょ', pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
    ja: 'じゃ', ju: 'じゅ', jo: 'じょ', ji: 'じ', zi: 'じ', je: 'じぇ', fu: 'ふ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
    ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ', sa: 'さ', su: 'す', se: 'せ', so: 'そ', ta: 'た', te: 'て', to: 'と',
    na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の', ha: 'は', hi: 'ひ', he: 'へ', ho: 'ほ', ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
    ya: 'や', yu: 'ゆ', yo: 'よ', ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ', wa: 'わ', wo: 'を',
    ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご', za: 'ざ', zu: 'ず', ze: 'ぜ', zo: 'ぞ', da: 'だ', de: 'で', do: 'ど',
    ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ', pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ', di: 'ぢ', du: 'づ',
    a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お'
};
// 長音の記号つき（ō など）は「う」を足す
const MACRON = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ei', 'ō': 'ou', 'â': 'aa', 'î': 'ii', 'û': 'uu', 'ê': 'ei', 'ô': 'ou' };

function romajiToHiragana(word) {
    let s = String(word || '').toLowerCase().replace(/[āīūēōâîûêô]/g, c => MACRON[c]).replace(/l/g, 'r').replace(/[^a-z]/g, ''); // l は日本語では r（Leo＝れお）
    let out = '';
    while (s) {
        // 促音（っ）：同じ子音が2つ続く（n は除く）。tch も「っち」
        if (s.length > 1 && s[0] === s[1] && !'aiueon'.includes(s[0])) { out += 'っ'; s = s.slice(1); continue; }
        if (s.startsWith('tch')) { out += 'っ'; s = s.slice(1); continue; }
        // ん：n の後が母音でない（最後の n・子音の前）。名前では「ny」は「んや」が多い（junya＝じゅんや）ので y の前も「ん」
        if (s[0] === 'n' && (s.length === 1 || !'aiueo'.includes(s[1]))) { out += 'ん'; s = s.slice(s[1] === 'n' && !'aiueo'.includes(s[2] || '') ? 2 : 1); continue; }
        let hit = false;
        for (const len of [3, 2, 1]) {
            const k = s.slice(0, len);
            if (TABLE[k]) { out += TABLE[k]; s = s.slice(len); hit = true; break; }
        }
        if (!hit) { out += TABLE[s[0] + 'u'] || ''; s = s.slice(1); } // 母音の無い子音（外国の名前の一部）は「う」の段で読む（Nelson＝ねるそん）
    }
    return out;
}

const kataToHira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

// 名前がカタカナで、ローマ字から作ると外れる選手（画面の名前から、姓・名の順で）
const READING_FIX = {
    'ハーフナー・ニッキ': 'はーふなー にっき',
    'チェイス・アンリ': 'ちぇいす あんり',
    'ニック・シュミット': 'しゅみっと にっく',
    '山本天翔': 'やまもと たかと',
    '村松秀司': 'むらまつ しゅうじ',
    '長田澪': 'ばっくはうす みお', // 「長田」の読みは公式の資料が見つからない（ながた・おさだ）ので、登録名の方で並べる
    'トビアス・ストーム': 'すとーむ とびあす',
    '碇明日麻': 'いかり あすま',
    'ンワディケ・ウチェブライアン世雄': 'んわでぃけ うちぇぶらいあんせお',
    'ローリングス・ルーク': 'ろーりんぐす るーく',
    'アペルカンプ真大': 'あぺるかんぷ しんた'
};

// 読み：姓（lastname の最初の語）＋ 名（firstname の最初の語）。API の名前が無ければ辞書のキー（ローマ字の姓）から
function readingOf({ full, first, last, key }) {
    if (READING_FIX[full]) return READING_FIX[full];
    const family = String(last || '').trim().split(/\s+/)[0] || String(key || '').trim().split(/\s+/)[0];
    const given = String(first || '').trim().split(/\s+/)[0] || '';
    return [romajiToHiragana(family), romajiToHiragana(given)].filter(Boolean).join(' ');
}

module.exports = { romajiToHiragana, kataToHira, readingOf, READING_FIX };
