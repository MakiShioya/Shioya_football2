// seo_ld.js
// Google 向けの構造化データ（JSON-LD）を作る共通の部品。
// sportsEventLd：これからの試合を「スポーツの試合（SportsEvent）」として伝える。
//   Google の決まりで会場（location）が必須なので、会場の分かっている試合（match.venue.name がある）だけ作る。
//   会場は fetch_data.js が API の返事から保存する（2026-12-17 の取得分から）。
// generate_player_pages.js・generate_web_index.js が使う。

const EVENT_STATUS = {
    PST: 'https://schema.org/EventPostponed',
    CANC: 'https://schema.org/EventCancelled',
    ABD: 'https://schema.org/EventCancelled'
};

// m：試合データ（matches_*.json の1件）、pageUrl：その試合を載せているページの URL、teamJP：チーム名の日本語表記を返す関数
function sportsEventLd(m, pageUrl, teamJP, competitionName) {
    const venue = m && m.venue;
    if (!venue || !venue.name) return null;
    const home = teamJP(m.homeTeam.name), away = teamJP(m.awayTeam.name);
    const ev = {
        '@context': 'https://schema.org',
        '@type': 'SportsEvent',
        name: `${home} vs ${away}`,
        description: `${competitionName ? competitionName + '：' : ''}${home} 対 ${away}（日本人選手が所属するチームの試合）`,
        startDate: m.utcDate,
        eventStatus: EVENT_STATUS[m.status] || 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        sport: 'サッカー',
        location: {
            '@type': 'Place',
            name: venue.name,
            address: venue.city ? { '@type': 'PostalAddress', addressLocality: venue.city } : venue.name
        },
        homeTeam: { '@type': 'SportsTeam', name: home },
        awayTeam: { '@type': 'SportsTeam', name: away },
        competitor: [{ '@type': 'SportsTeam', name: home }, { '@type': 'SportsTeam', name: away }],
        url: pageUrl
    };
    return ev;
}

module.exports = { sportsEventLd };
