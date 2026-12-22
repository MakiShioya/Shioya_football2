// engage.js：また来てもらうための仕掛け（2026-12-23〜）。
//   1. フォロー：ログインなしで、選手に印を付ける（何人でも。この端末の localStorage「shioya_follow」＝フルネームの配列）。
//      ・押せる物：data-follow="選手のフルネーム" の付いたボタン（選手ページ・選手一覧）。このファイルが中身と状態を描く
//      ・「フォロー中の選手」の欄：id="follow-box" の場所に、次の試合を近い順に出す。選手一覧では上（フォローが無い人には案内）、
//        トップでは試合の一覧の下（今日の予定の邪魔をしない。フォローが無い人には何も出さない＝data-hint="off"）（data/follow.json。毎朝 generate_player_pages.js が作る）
//      ・ログインして1人だけ選ぶ「最推し」（auth.js。名前が光る・ゴールド）とは別の物
//   2. アプリへの案内：下のメニューの下の「広告の場所」に、App Store へのリンクを1行（Web の iPhone・iPad だけ）
//   3. 計測：フォロー・カレンダー登録・アプリの案内を押した数を ga.js の shioyaTrack へ（Web の本番でだけ数える）
// 見た目はこのファイルが足す <style>（役割の色だけ）。theme.js・common.css は変えていない。
// アプリの中（page.html の枠・アプリに入った index.html）でも同じファイルが動く。保存先はアプリの中の localStorage。
(function () {
    'use strict';
    var KEY = 'shioya_follow', HINT_KEY = 'shioya_follow_hint_off';
    var PROD = 'https://football.shioya-soft.com/';
    var host = location.hostname;
    var ON_WEB = /^https?:$/.test(location.protocol) && (host === 'football.shioya-soft.com' || host === 'localhost' || host === '127.0.0.1');
    var BASE = ON_WEB ? '/' : PROD; // アプリの中では、データもページも本番から
    var STAR = '<svg class="fw-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.7 6.8 19.5l1-5.9L3.5 9.5l5.9-.8z"/></svg>';

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function track(name, params) { try { if (window.shioyaTrack) window.shioyaTrack(name, params || {}); } catch (e) { /* 計測は失敗しても何もしない */ } }
    function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できない環境では、その場だけ */ } }
    var memory = null; // 保存できない環境のための控え
    function read() {
        if (memory) return memory.slice();
        try { var a = JSON.parse(get(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; }
    }
    function write(list) { memory = list.slice(); set(KEY, JSON.stringify(list)); }
    function has(name) { return read().indexOf(name) >= 0; }
    function toggle(name) {
        var list = read(), i = list.indexOf(name);
        if (i >= 0) list.splice(i, 1); else list.push(name);
        write(list);
        return i < 0;
    }
    window.shioyaFollow = { list: read, has: has, toggle: toggle };

    // ---- 見た目 ----
    var css = ''
        + '.follow-btn{display:inline-flex;align-items:center;gap:6px;margin:8px 0 2px;padding:6px 14px;border:2px solid var(--frame);border-radius:6px;background:none;color:var(--text);font-family:inherit;font-size:.85rem;cursor:pointer;}'
        + '.follow-btn.is-on{background:var(--btn-bg);color:var(--btn-text);}'
        + '.fw-star{width:1.05em;height:1.05em;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;flex:none;}'
        + '.is-on>.fw-star{fill:currentColor;}'
        + '.follow-mini{border:0;background:none;padding:6px 6px 6px 0;margin:0;color:var(--sub);cursor:pointer;vertical-align:middle;font-size:1.05rem;line-height:1;}'
        + '.follow-mini.is-on{color:var(--mark);}'
        + '.follow-note{font-size:.72rem;color:var(--sub);margin:2px 0 0;}'
        + '#follow-box{max-width:640px;margin:0 auto;padding:0 16px;text-align:left;}'
        + '.pp-wrap #follow-box{max-width:none;padding:0;}'
        // 試合の一覧（main）の下に置いたとき：下のメニューの分の余白を、一覧からこの欄へ移す
        + 'main.fw-no-pad{padding-bottom:8px;}'
        + '#follow-box.fw-after-main:not(.fw-before-links){padding-bottom:calc(10rem + env(safe-area-inset-bottom));}'
        + '#follow-box.fw-after-main .fw-head{border-top:1px solid var(--line);padding-top:14px;}'
        + '#follow-box.fw-before-links{padding-bottom:8px;}'
        + '.site-links.fw-flush{margin-top:0;}'
        + '#follow-box .fw-head{font-size:.8rem;color:var(--sub);padding:10px 0 2px;}'
        + '#follow-box .fw-row{display:block;padding:8px 0;border-bottom:1px solid var(--line);color:var(--text);text-decoration:none;}'
        + '#follow-box .fw-name{color:var(--accent);font-size:.95rem;margin-right:8px;}'
        + '#follow-box .fw-team{font-size:.75rem;color:var(--sub);}'
        + '#follow-box .fw-next{display:block;font-size:.82rem;margin-top:2px;}'
        + '#follow-box .fw-hint{font-size:.78rem;color:var(--sub);padding:10px 0;border-bottom:1px solid var(--line);line-height:1.7;}'
        + '#follow-box .fw-hint a{color:var(--link);}'
        + '#follow-box .fw-x{border:0;background:none;color:var(--sub);font-family:inherit;font-size:.75rem;text-decoration:underline;cursor:pointer;margin-left:8px;padding:4px;}'
        + '#app-strip{position:fixed;left:0;right:0;bottom:env(safe-area-inset-bottom);height:55px;z-index:101;display:flex;align-items:center;justify-content:center;gap:10px;padding:0 12px;color:var(--band-text);text-decoration:none;}'
        + '#app-strip .as-icon{width:36px;height:36px;border-radius:8px;flex:none;}'
        + '#app-strip .as-text{display:flex;flex-direction:column;line-height:1.3;text-align:left;min-width:0;}'
        + '#app-strip .as-text b{font-weight:normal;font-size:.8rem;white-space:nowrap;}'
        + '#app-strip .as-text span{font-size:.68rem;white-space:nowrap;}'
        + '#app-strip .as-badge{height:40px;width:auto;flex:none;}'
        + '.cal-btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:12px 0 4px;}'
        + '.cal-btns a{display:inline-block;padding:6px 12px;border:2px solid var(--frame);border-radius:6px;color:var(--text);text-decoration:none;font-size:.82rem;}';
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);

    // ---- フォローのボタン ----
    function paintButtons() {
        var els = document.querySelectorAll('[data-follow]');
        for (var i = 0; i < els.length; i++) {
            var el = els[i], name = el.getAttribute('data-follow'), on = has(name);
            el.classList.toggle('is-on', on);
            el.setAttribute('aria-pressed', on ? 'true' : 'false');
            if (el.classList.contains('follow-mini')) {
                if (!el.firstChild) el.innerHTML = STAR;
                el.setAttribute('aria-label', name + (on ? 'のフォローをやめる' : 'をフォローする'));
            } else {
                el.innerHTML = STAR + '<span>' + (on ? 'フォロー中' : 'フォローする') + '</span>';
            }
            el.hidden = false;
        }
    }

    // ---- 「フォロー中の選手」の欄 ----
    var followData = null, followLoading = null;
    function loadFollowData() {
        if (followData) return Promise.resolve(followData);
        if (!followLoading) {
            followLoading = fetch(BASE + 'data/follow.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) { followData = j; return j; }).catch(function () { followLoading = null; return null; });
        }
        return followLoading;
    }
    // 試合の日（朝6時前に始まる試合は前の日の夜の試合として数える。サイト全体の決まり）
    function matchDay(ms) {
        var d = new Date(ms + 9 * 3600 * 1000);
        if (d.getUTCHours() < 6) d = new Date(d.getTime() - 24 * 3600 * 1000);
        return d.toISOString().slice(0, 10);
    }
    function nextText(n) {
        if (!n) return '次の試合は、まだ決まっていません';
        var today = matchDay(Date.now()), tomorrow = matchDay(Date.now() + 24 * 3600 * 1000);
        var when = n.ymd === today ? '今日 ' + n.time : (n.ymd === tomorrow ? '明日 ' + n.time : n.label + ' ' + n.time);
        return '次の試合 ' + when + (n.tentative ? '（予定）' : '') + ' ・ vs ' + n.opp + '（' + (n.home ? 'ホーム' : 'アウェイ') + '）・ ' + n.comp;
    }
    // 欄が試合の一覧（main）のすぐ下にあるページ（トップ）では、欄を出している間だけ、下のメニューの分の余白を欄の方に持たせる
    function fitAfterMain(box) {
        var prev = box.previousElementSibling;
        if (!prev || prev.tagName !== 'MAIN') return;
        var shown = !box.hidden;
        prev.classList.toggle('fw-no-pad', shown);
        // Web版のトップは、この後ろにリンクの一覧（.site-links。一覧の余白に食い込む形）が続く。アプリのトップは、この欄が最後
        var next = box.nextElementSibling;
        var links = next && next.classList && next.classList.contains('site-links');
        if (links) next.classList.toggle('fw-flush', shown);
        box.classList.toggle('fw-after-main', shown);
        box.classList.toggle('fw-before-links', shown && !!links);
    }
    function renderBox() {
        var box = document.getElementById('follow-box');
        if (!box) return;
        var done = function () { fitAfterMain(box); };
        var list = read();
        if (!list.length) {
            if (get(HINT_KEY) || box.getAttribute('data-hint') === 'off') { box.hidden = true; box.innerHTML = ''; done(); return; }
            box.innerHTML = '<div class="fw-hint">選手をフォローすると、その選手の次の試合がここに出ます（ログインは要りません）。'
                + '<a href="' + BASE + 'player/" data-follow-link="hint">選手一覧からえらぶ</a>'
                + '<button type="button" class="fw-x" data-follow-hint-off>この案内を閉じる</button></div>';
            box.hidden = false;
            done();
            return;
        }
        loadFollowData().then(function (data) {
            if (!data || !data.players) { box.hidden = true; done(); return; }
            var now = Date.now();
            var rows = read().map(function (name) { return { name: name, p: data.players[name] }; }).filter(function (x) { return x.p; });
            if (!rows.length) { box.hidden = true; done(); return; }
            // 始まってから3時間たった試合は「次の試合」に出さない（朝の更新までの間、終わった試合が残らないように）
            rows.forEach(function (x) { x.n = (x.p.next || []).filter(function (n) { return new Date(n.utc).getTime() > now - 3 * 3600 * 1000; })[0] || null; });
            rows.sort(function (a, b) { return (a.n ? new Date(a.n.utc).getTime() : Infinity) - (b.n ? new Date(b.n.utc).getTime() : Infinity); });
            box.innerHTML = '<div class="fw-head">フォロー中の選手</div>' + rows.map(function (x) {
                return '<a class="fw-row" href="' + BASE + 'player/' + encodeURIComponent(x.name) + '/" data-follow-link="row">'
                    + '<span class="fw-name">' + esc(x.name) + '</span><span class="fw-team">' + esc(x.p.team) + '</span>'
                    + '<span class="fw-next">' + esc(nextText(x.n)) + '</span></a>';
            }).join('');
            box.hidden = false;
            done();
        });
    }

    // ---- 押した時 ----
    document.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var f = t.closest('[data-follow]');
        if (f) {
            e.preventDefault();
            var name = f.getAttribute('data-follow');
            var on = toggle(name);
            track('follow_toggle', { player: name, state: on ? 'on' : 'off', follow_count: read().length });
            paintButtons();
            renderBox();
            return;
        }
        if (t.closest('[data-follow-hint-off]')) { set(HINT_KEY, '1'); renderBox(); return; }
        var c = t.closest('[data-cal]');
        if (c) { track('calendar_add', { kind: c.getAttribute('data-cal'), target: c.getAttribute('data-cal-name') || '' }); return; }
        var a = t.closest('[data-app-link]');
        if (a) { track('app_link_click', { place: a.getAttribute('data-app-link') || '' }); return; }
        var l = t.closest('[data-follow-link]');
        if (l) track('follow_box_click', { kind: l.getAttribute('data-follow-link') });
    });

    // ---- アプリへの案内（広告の場所。2026-12-23 塩谷さんの案） ----
    // 下のメニューの下の 55px は広告の場所（アプリでは AdMob）。Web では何も出ていないので、iPhone・iPad で見ている人に、App Store へのリンクを1行だけ置く。
    // アプリの中では出さない（そこは本物の広告の場所）。Android・パソコンでも出さない（アプリは iPhone・iPad 用）。
    // Web の広告をこの場所に出すようになったら、この案内は外す。
    var APP_STORE_URL = 'https://apps.apple.com/jp/app/id6767739486';
    var APP_BADGE = 'app-store-badge-ja.svg'; // Apple の公式のバッジ（日本語・黒）。しおやソフトのサイトと同じ画像。形・色は変えない
    function isIOS() {
        var ua = navigator.userAgent || '';
        return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // 後ろは iPad（パソコンと同じ名乗り方をする）
    }
    function appStrip() {
        if (document.getElementById('app-strip') || !document.querySelector('.bottom-menu')) return;
        var force = /[?&]appstrip=1/.test(location.search); // 手元で見た目を確かめるとき用
        if (!force && (!ON_WEB || document.documentElement.hasAttribute('data-app') || !isIOS())) return;
        var a = document.createElement('a');
        a.id = 'app-strip';
        a.href = APP_STORE_URL;
        a.setAttribute('data-app-link', 'strip');
        a.setAttribute('rel', 'noopener');
        // アプリのアイコン（うちの画像）＋名前＋ Apple の公式のバッジ（「App Store からダウンロード」。形・色は変えない。高さは Apple の決まりの下限 40px）
        a.setAttribute('aria-label', 'しおやフットボールの iPhone アプリを App Store で見る');
        a.innerHTML = '<img class="as-icon" src="' + BASE + 'apple-touch-icon.png" alt="" width="36" height="36">'
            + '<span class="as-text"><b>しおやフットボール</b><span>iPhone アプリ（無料）</span></span>'
            + '<img class="as-badge" src="' + BASE + APP_BADGE + '" alt="App Store からダウンロード" height="40">';
        document.body.appendChild(a);
    }

    function start() { paintButtons(); renderBox(); appStrip(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    // アプリの枠ページ（page.html）は、後から中身を書き込むので、その後にもう一度描く
    window.shioyaEngageRefresh = start;
})();
