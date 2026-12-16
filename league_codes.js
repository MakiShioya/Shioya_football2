// league_codes.js
// API-Football のリーグ番号 → このサイトのリーグコード（public/data の competition.code）。
// fetch_data.js・fetch_history.js・build_schedule.js が使う。新しいリーグはここに足す（app.js などの LEAGUE_INFO にも）。
const LEAGUE_ID_TO_CODE = {
    39: "PL", 40: "ELC", 140: "PD", 78: "BL1", 135: "SA1",
    61: "FL1", 94: "PPL", 88: "DED", 144: "BSA", 98: "J1", 179: "SPL",
    2: "CL",  // Champions League
    3: "EL",  // Europa League
    848: "ECL", // Conference League
    119: "DSL", // デンマーク・スーペルリーガ（2026-12-16 追加）
    207: "SSL", // スイス・スーパーリーグ
    218: "ABL"  // オーストリア・ブンデスリーガ
};
const mapLeagueIdToCode = id => LEAGUE_ID_TO_CODE[id] || "OTHER";
module.exports = { LEAGUE_ID_TO_CODE, mapLeagueIdToCode };
