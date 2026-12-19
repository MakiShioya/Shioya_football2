// match_card.js：試合1件の HTML（対戦カード）。2026-12-17〜
// アプリ・Web の画面（app.js）、Web版の生成（generate_web_index.js）、日別アーカイブ（generate_archive.js）が使う。形を変えるときはここだけ直す。
// 見た目は common.css の .match-card / .m-〜。
// 形（2026-12-17 塩谷さんと決めた「案A2」。見本は docs/ui-mock/density2.html）：
//   ┃ 29:00 🇪🇺 ECL              WOWOW ← 左の縦の帯は大会の種類の色（欧州＝6、リーグ＝3、カップなど＝4）
//   ┃   カウノ・ジャルギリス  [VS]  フライブルク    ← チーム名は左右それぞれの半分の真ん中。VS の列は幅が決まっている
//   ┃                          [唯人][後藤][山本] ← 日本人選手の名札は、そのチームの下に
//   長いチーム名は、入る大きさまで字を小さくする。10px より小さくなるなら2行にする（fitMatchNames。文字を大きくしているときは、その大きさの 72% が境目）。
(function (root) {
    var EURO = { CL: 1, EL: 1, ECL: 1 };
    // 大会の種類：欧州カップ／リーグ戦（コードのある大会）／それ以外（国内カップ・ユースなど）
    function compKind(code) {
        if (EURO[code]) return 'eu';
        if (code && code !== 'OTHER') return 'lg';
        return 'cup';
    }

    // チーム名を「・」「＝」の後ろで区切った塊にする（2行になるとき、言葉の途中ではなく区切りで折り返すように）。
    // リンク（<a>…</a>）の中の文字にも効くよう、タグの外の文字だけを区切る（古い iPhone でも動くよう、後読みの正規表現は使わない）
    function segName(html) {
        return String(html).replace(/(^|>)([^<]+)/g, function (m, p, t) {
            return p + t.replace(/([・＝])/g, '$1\n').split('\n').map(function (x) { return '<span class="seg">' + x + '</span>'; }).join('');
        });
    }

    // o = {
    //   time: '29:00', comp: '🇪🇺 ECL', code: 'ECL'（大会のコード。色の帯に使う）,
    //   home: 'チーム名（HTML可）', away: '…', homeJp: '名札の HTML', awayJp: '…',
    //   state: 'ns'（これから）| 'live'（試合中）| 'finished'（終了）| 'ended'（終わったが結果がまだ無い）| 'postponed'（延期・中止）,
    //   hs: 1, as: 0（スコア。無ければ null）, tv: '配信の HTML', fav: true/false,
    //   revealed: true（スコアを初めから見せる。日別アーカイブなど）,
    //   cls: '外側に足す class', attrs: '外側のタグに足す属性', extra: 'カードの最後に足す HTML',
    //   raw: { code, comp, home, away }（API のままの大会コード・大会名・チーム名。押すと順位表へ飛ぶのに使う）
    // }
    function matchCardHtml(o) {
        var cls = ['match-card'];
        if (o.fav) cls.push('favorite-shine');
        if (o.state === 'live') cls.push('match-in-play');
        if (o.state === 'finished' || o.state === 'ended') cls.push('match-finished');
        if (o.revealed) cls.push('show-score');
        if (o.cls) cls.push(o.cls);
        // 試合中はスコアを出さない（データは毎朝1回の取得で、試合中の点は分からない。0-0 と出てしまうため。2026-12-19）
        var hasScore = o.state === 'finished';

        var center;
        if (hasScore) {
            center = '<span class="m-chip m-score">' + (o.hs == null ? 0 : o.hs) + ' - ' + (o.as == null ? 0 : o.as) + '</span>'
                + (o.revealed ? '' : '<button type="button" class="spoiler-btn" onclick="this.closest(\'.match-card\').classList.add(\'show-score\');">'
                    + '結果</button>');
        } else if (o.state === 'live') {
            // 試合中は VS の場所に「試合中」の印（2026-12-19 塩谷さん）
            center = '<span class="live-badge">試合中</span>';
        } else if (o.state === 'ended') {
            // 時刻からは終わっているが、結果がまだ届いていない試合（データは毎朝1回の取得）
            center = '<span class="m-state">終了</span>';
        } else if (o.state === 'postponed') {
            center = '<span class="m-state">延期</span>';
        } else {
            center = '<span class="m-chip">VS</span>';
        }
        var q = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); };
        var raw = o.raw ? ' data-code="' + q(o.raw.code) + '" data-comp="' + q(o.raw.comp) + '" data-home="' + q(o.raw.home) + '" data-away="' + q(o.raw.away) + '"' : '';
        return '<div class="' + cls.join(' ') + '"' + raw + (o.attrs ? ' ' + o.attrs : '') + '>'
            + '<div class="m-strip m-' + compKind(o.code) + '"></div>'
            + '<div class="m-in">'
            + '<div class="m-top"><span class="m-time">' + o.time + '</span>'
            + '<span class="m-comp">' + o.comp + '</span>'
            + (o.tv ? '<span class="m-tv">' + o.tv + '</span>' : '') + '</div>'
            + '<div class="m-row"><span class="m-name player-name">' + segName(o.home) + '</span>'
            + '<span class="m-center">' + center + '</span>'
            + '<span class="m-name player-name">' + segName(o.away) + '</span></div>'
            + ((o.homeJp || o.awayJp) ? '<div class="m-pls"><div class="m-jp">' + (o.homeJp || '') + '</div><div></div><div class="m-jp">' + (o.awayJp || '') + '</div></div>' : '')
            + (o.extra || '')
            + '</div></div>';
    }

    // 日本人選手の名札（Web はリンク、アプリは文字だけ）。4人以上なら2人＋「ほか○人」（moreHref があればリンク）
    function jpNamesHtml(names, hrefs, moreHref) {
        var shown = names.length > 3 ? 2 : names.length;
        var html = names.slice(0, shown).map(function (n, i) {
            return hrefs && hrefs[i] ? '<a class="jp-name" href="' + hrefs[i] + '">' + n + '</a>' : '<span class="jp-name">' + n + '</span>';
        }).join('');
        if (names.length > shown) {
            var more = 'ほか' + (names.length - shown) + '人';
            html += moreHref ? '<a class="jp-name jp-more" href="' + moreHref + '">' + more + '</a>' : '<span class="jp-name jp-more">' + more + '</span>';
        }
        return html;
    }

    // 配信サービスの短い名前（場所を取らないように。「U-NEXT サッカーパック」→ U-NEXT。2026-12-19 塩谷さん）
    // 「ABEMA de DAZN」は ABEMA と DAZN の2つとして数える（ABEMA・ABEMA de DAZN → ABEMA、DAZN／ABEMA de DAZN・DAZN → ABEMA、DAZN）
    function shortServices(name) {
        if (/^ABEMA de DAZN/.test(name)) return ['ABEMA', 'DAZN'];
        if (/^U-NEXT/.test(name)) return ['U-NEXT'];
        if (/DAZN/.test(name)) return ['DAZN'];
        if (/^WOWOW/.test(name)) return ['WOWOW'];
        if (/^Lemino/.test(name)) return ['Lemino'];
        return [name];
    }
    // 短い名前の一覧 [{name, type, from}]：同じ名前は1つにし、無料 ＞ 一部無料 ＞ 有料 の順で無料寄りの種類を残す
    var FREE_RANK = { '無料': 2, '一部無料': 1 };
    function shortServiceList(services) {
        var out = [], at = {};
        services.forEach(function (sv) {
            shortServices(sv.name).forEach(function (n) {
                if (at[n] === undefined) { at[n] = out.length; out.push({ name: n, type: sv.type, from: sv.name }); }
                else if ((FREE_RANK[sv.type] || 0) > (FREE_RANK[out[at[n]].type] || 0)) { out[at[n]].type = sv.type; out[at[n]].from = sv.name; }
            });
        });
        return out;
    }
    // 配信：有料・一部無料は名前だけ。無料の試合だけ強調して「ABEMA 無料」と書く（2026-12-19 塩谷さん）
    function tvHtml(services) {
        return shortServiceList(services).map(function (sv) {
            return sv.type === '無料' ? '<span class="free">' + sv.name + ' 無料</span>' : sv.name;
        }).join('、');
    }

    // 長いチーム名：入る大きさまで字を小さくし、10px より小さくなるなら2行にする（2行でも入らなければ 10px まで小さく）
    function fitMatchNames(scope) {
        if (typeof document === 'undefined') return;
        var els = (scope || document).querySelectorAll('.match-card .m-name');
        for (var i = 0; i < els.length; i++) {
            var e = els[i];
            e.classList.remove('two-line');
            e.style.fontSize = '';
            if (!e.clientWidth) continue; // 見えていない
            var base = parseFloat(getComputedStyle(e).fontSize), size = base;
            // 2行にする境目：標準の字（14px）では 10px（塩谷さんの決めた値）。文字を大きくしている人には、その大きさの 72% で
            // （大きく見たい人のチーム名が小さくなりすぎないように）
            var min = Math.max(10, base * 0.72);
            while (e.scrollWidth > e.clientWidth + 0.5 && size > min) { size -= 0.5; e.style.fontSize = size + 'px'; }
            if (e.scrollWidth > e.clientWidth + 0.5) {
                e.classList.add('two-line');
                size = base; e.style.fontSize = '';
                while ((e.scrollWidth > e.clientWidth + 0.5 || e.scrollHeight > e.clientHeight + 0.5) && size > min) { size -= 0.5; e.style.fontSize = size + 'px'; }
            }
        }
    }

    // 対戦カードを押すと、その大会の順位表へ（2026-12-18）。行き先は public/data/standings/links.json
    // （generate_player_pages.js が書く）。順位表のある大会で、どちらかのチームがその表にいるときだけ。
    // カードの中のリンク（チーム・選手）とボタン（結果を見る）は、今までどおりそれぞれの動き
    var linksPromise = null;
    function loadLinks() {
        if (!linksPromise) {
            linksPromise = fetch('/data/standings/links.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
        }
        return linksPromise;
    }
    function markStandingsLinks(scope) {
        if (typeof document === 'undefined') return;
        var cards = (scope || document).querySelectorAll('.match-card[data-home]');
        if (!cards.length) return;
        loadLinks().then(function (L) {
            if (!L) return;
            for (var i = 0; i < cards.length; i++) {
                var c = cards[i], d = c.dataset;
                var code = (d.code && d.code !== 'OTHER') ? d.code : (L.nameToCode || {})[d.comp];
                var teams = code && L.teams && L.teams[code];
                if (code && L.slugs[code] && teams && (teams.indexOf(d.home) >= 0 || teams.indexOf(d.away) >= 0)) {
                    c.setAttribute('data-href', '/standings/#' + L.slugs[code]);
                    c.classList.add('has-standings');
                }
            }
        });
    }
    if (typeof document !== 'undefined') {
        document.addEventListener('click', function (e) {
            var card = e.target.closest && e.target.closest('.match-card.has-standings');
            if (!card || e.target.closest('a, button')) return;
            var to = card.getAttribute('data-href');
            if (window.shioyaGo) window.shioyaGo(to, card); else location.href = to; // アプリでは theme.js が行き先を振り分ける
        });
    }

    root.matchCardHtml = matchCardHtml;
    root.markStandingsLinks = markStandingsLinks;
    root.jpNamesHtml = jpNamesHtml;
    root.tvHtml = tvHtml;
    root.fitMatchNames = fitMatchNames;
    if (typeof module !== 'undefined' && module.exports) module.exports = { matchCardHtml: matchCardHtml, jpNamesHtml: jpNamesHtml, tvHtml: tvHtml, shortServiceList: shortServiceList, compKind: compKind };

    // ブラウザでは、最初から入っている試合（Web版・日別アーカイブ）にも当てる。字が読み込まれた後・画面の幅が変わった後にも
    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
        var run = function () { fitMatchNames(document); markStandingsLinks(document); };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
        var timer = null;
        window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(run, 150); });
    }
})(typeof window !== 'undefined' ? window : globalThis);
