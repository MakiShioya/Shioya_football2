// match_card.js：試合1件の HTML（トップの試合一覧）。2026-12-17〜
// アプリ・Web の画面（app.js）と、Web版の生成（generate_web_index.js）の両方が使う。形を変えるときはここだけ直す。
// 見た目は common.css の .match-card / .m-〜。
(function (root) {
    // o = {
    //   time: '29:00', comp: '🇪🇺 ECL',
    //   home: 'チーム名（HTML可）', away: '…', homeJp: '選手名の HTML', awayJp: '…',
    //   state: 'ns'（これから）| 'live'（試合中）| 'finished'（終了）| 'postponed'（延期・中止）,
    //   hs: 1, as: 0（スコア。無ければ null）, tv: '配信の HTML', fav: true/false
    // }
    function matchCardHtml(o) {
        var cls = ['match-card'];
        if (o.fav) cls.push('favorite-shine');
        if (o.state === 'live') cls.push('match-in-play');
        if (o.state === 'finished') cls.push('match-finished');
        var hasScore = o.state === 'live' || o.state === 'finished';
        var score = function (v) { return hasScore ? '<span class="m-score">' + (v == null ? 0 : v) + '</span>' : ''; };
        // チーム名の行：日本人選手がいれば右に名前（いなければチーム名を1行いっぱいに使う）
        var team = function (name, jp, sc) {
            return jp
                ? '<div class="m-team"><span class="m-name player-name">' + name + '</span><span class="m-jp">' + jp + '</span>' + sc + '</div>'
                : '<div class="m-team"><span class="m-name m-solo player-name">' + name + '</span>' + sc + '</div>';
        };
        var foot = '';
        if (hasScore) {
            foot = '<button type="button" class="spoiler-btn" onclick="this.closest(\'.match-card\').classList.add(\'show-score\'); this.remove();">'
                + (o.state === 'live' ? 'スコアを見る' : '終了・結果を見る') + '</button>';
        } else if (o.state === 'postponed') {
            foot = '<span class="m-state">延期・中止</span>';
        }
        return '<div class="' + cls.join(' ') + '">'
            + '<div class="m-top"><span class="m-time">' + o.time + '</span>'
            + (o.state === 'live' ? '<span class="live-badge">試合中</span>' : '')
            + '<span class="m-comp">' + o.comp + '</span></div>'
            + team(o.home, o.homeJp, score(o.hs))
            + team(o.away, o.awayJp, score(o.as))
            + ((o.tv || foot) ? '<div class="m-foot"><span class="m-tv">' + (o.tv || '') + '</span>' + foot + '</div>' : '')
            + '</div>';
    }

    // 選手名を並べる（Web はリンク、アプリは文字だけ）
    function jpNamesHtml(names, hrefs) {
        return names.map(function (n, i) {
            return hrefs && hrefs[i] ? '<a class="jp-name" href="' + hrefs[i] + '">' + n + '</a>' : '<span class="jp-name">' + n + '</span>';
        }).join('');
    }

    // 配信：無料は印を付ける
    function tvHtml(services) {
        return services.map(function (sv) {
            return sv.type === '無料' ? '<span class="free">' + sv.name + '（無料）</span>' : sv.name + '（' + sv.type + '）';
        }).join('、');
    }

    root.matchCardHtml = matchCardHtml;
    root.jpNamesHtml = jpNamesHtml;
    root.tvHtml = tvHtml;
    if (typeof module !== 'undefined' && module.exports) module.exports = { matchCardHtml: matchCardHtml, jpNamesHtml: jpNamesHtml, tvHtml: tvHtml };
})(typeof window !== 'undefined' ? window : globalThis);
