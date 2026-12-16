// site_dicts.js
// 生成スクリプト共通の辞書（リーグ表示・チーム名の日本語表記・主要リーグ）
// generate_web_index.js と generate_player_pages.js が読み込む。チーム名を足すときは public/team_names.js を直す。

const LEAGUE_INFO = {
    "PL":  { flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", jp: "プレミア" },
    "PD":  { flag: "🇪🇸", jp: "ラ・リーガ" },
    "BL1": { flag: "🇩🇪", jp: "ブンデス" },
    "SA1": { flag: "🇮🇹", jp: "セリエA" },
    "FL1": { flag: "🇫🇷", jp: "リーグアン" },
    "ELC": { flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿❷", jp: "英2部" },
    "PPL": { flag: "🇵🇹", jp: "ポルトガル" },
    "DED": { flag: "🇳🇱", jp: "オランダ" },
    "BSA": { flag: "🇧🇪", jp: "ベルギー" },
    "J1":  { flag: "🇯🇵", jp: "Jリーグ" },
    "SPL": { flag: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", jp: "スコットランド" },
    "CL":  { flag: "🇪🇺", jp: "CL" },
    "EL":  { flag: "🇪🇺", jp: "EL" },
    "ECL": { flag: "🇪🇺", jp: "ECL" },
    "DSL": { flag: "🇩🇰", jp: "デンマーク" },
    "SSL": { flag: "🇨🇭", jp: "スイス" },
    "ABL": { flag: "🇦🇹", jp: "オーストリア" }
};

const MAJOR_LEAGUE_CODES = ["PL", "PD", "BL1", "SA1", "FL1", "CL", "EL", "ECL"]; 

// チーム名・大会名の日本語表記は、画面と共通の public/team_names.js にある
const { TEAM_NAMES_JA: TEAM_DISPLAYS, COMPETITION_LABELS, hasNamesakeTeam } = require('./public/team_names.js');

// リーグ別ページ（public/league/<slug>/）の URL 用の名前と表示名
const LEAGUE_PAGES = {
    PL:  { slug: 'premier-league',       name: 'プレミアリーグ' },
    PD:  { slug: 'la-liga',              name: 'ラ・リーガ' },
    BL1: { slug: 'bundesliga',           name: 'ブンデスリーガ' },
    SA1: { slug: 'serie-a',              name: 'セリエA' },
    FL1: { slug: 'ligue-1',              name: 'リーグ・アン' },
    ELC: { slug: 'championship',         name: 'チャンピオンシップ' },
    PPL: { slug: 'primeira-liga',        name: 'プリメイラ・リーガ' },
    DED: { slug: 'eredivisie',           name: 'エールディヴィジ' },
    BSA: { slug: 'jupiler-pro-league',   name: 'ジュピラー・プロ・リーグ' },
    SPL: { slug: 'scottish-premiership', name: 'スコティッシュ・プレミアシップ' },
    // 以下は API のリーグコードが OTHER のリーグ（大会名で見分ける。COMPETITION_NAME_TO_KEY）
    BL2: { slug: '2-bundesliga',         name: '2. ブンデスリーガ' },
    SD:  { slug: 'segunda-division',     name: 'セグンダ・ディビシオン' },
    EL1: { slug: 'league-one',           name: 'リーグ・ワン' },
    SB:  { slug: 'serie-b',              name: 'セリエB' },
    FL2: { slug: 'ligue-2',              name: 'リーグ・ドゥ' },
    BE2: { slug: 'challenger-pro-league', name: 'チャレンジャー・プロ・リーグ' }
};

// API のリーグコードが OTHER の大会を、大会名からリーグ別ページのキーに対応させる
const COMPETITION_NAME_TO_KEY = {
    '2. Bundesliga': 'BL2', 'Segunda División': 'SD', 'League One': 'EL1',
    'Serie B': 'SB', 'Ligue 2': 'FL2', 'Challenger Pro League': 'BE2',
    // 2026-12-16 までに保存した試合は、デンマーク・スイス・オーストリアのリーグもコードが OTHER（日本人のいるチームの試合だけで使うので、同じ名前の他国のリーグとは混ざらない）
    'Superliga': 'DSL', 'Super League': 'SSL', 'Bundesliga': 'ABL'
};

module.exports = { COMPETITION_LABELS, hasNamesakeTeam, LEAGUE_INFO, MAJOR_LEAGUE_CODES, TEAM_DISPLAYS, LEAGUE_PAGES, COMPETITION_NAME_TO_KEY };
