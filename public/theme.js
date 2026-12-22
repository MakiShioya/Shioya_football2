// theme.js：画面の色（ライト・ダーク）・着せ替え・文字の大きさを決める（2026-12-17〜）
// どのページも <head> の中で、common.css より前にふつうの <script>（defer なし）で読み込む。
// 描く前に決めるので、ちらつかない。
//   ・shioya_mode  … 'auto'（端末に合わせる。初めの値）/ 'light' / 'dark'
//   ・shioya_theme … ショップの着せ替え（'theme-default' / 'theme-grass' / 'theme-midnight'）。
//                    いつもの色以外を着ている間は、着せ替えの色が優先
//   ・shioya_text  … 文字の大きさ 'm'（標準。初めの値）/ 'l'（大）/ 'xl'（特大）。html の文字の大きさを 100% / 115% / 130% に
//                    （2026-12-17 塩谷さん「文字を大きく見たい人のために、大きさを切り替えるボタンを」）
// 切り替えは ☰ のメニューの中。☰ の無いページ（マイページ・選手別ページなど）には、上のバーに ☰ を足し、メニューも作る。
// ☰ のメニューは「サイトの目次」も兼ねる（SITE_INDEX。2026-12-17 塩谷さんと決めた。導線の地図は docs/navigation-map.md）。
(function () {
    var root = document.documentElement;
    var KEY_MODE = 'shioya_mode';
    var KEY_THEME = 'shioya_theme';
    var KEY_TEXT = 'shioya_text';
    var THEME_NAMES = { 'theme-grass': 'スタジアム・グリーン', 'theme-midnight': 'ミッドナイト' };
    // ブラウザの上の帯（theme-color）に使う色。上のバーの帯（common.css の --band-bg）と同じ
    var BAR = { light: '#290F0E', dark: '#202020', 'theme-grass': '#576637', 'theme-midnight': '#573866' };
    var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    // サイトの目次（☰ のメニュー）。アドレスは「/」から書く（Web もアプリも public が一番上なので、どの深さのページからでも同じ）
    var SITE_INDEX = [
        ['試合', [['/', '試合日程（今日）'], ['/schedule/', '今週・来週の日程'], ['/results/', '直近1週間の結果'], ['/archive/index.html', '過去の試合']]],
        ['選手', [['/performance.html', '昨日の日本人'], ['/best11.html', '今週の日本代表'], ['/player/', '選手一覧'], ['/ranking/', '得点・アシスト'], ['/dashboard.html', 'シーズン成績'], ['/transfer.html', '移籍情報']]],
        ['大会', [['/standings/', '順位表'], ['/europe/', 'CL・EL・ECL']]],
        ['ほか', [['/watch/', '日本で観る方法'], ['/mypage.html', 'マイページ'], ['/about/', 'このサイトについて']]]
    ];
    // ---- アプリ（iOS）の中での行き先の振り分け（2026-12-18 塩谷さんと決めた「やり方B」） ----
    // アプリに入っているのは、開くたびに本番からデータを読む画面（APP_PAGES）だけ。
    // 毎朝自動で作るページ（順位表・選手一覧・選手別など）は、アプリの枠ページ page.html が本番から出来上がったページを取ってきて表示する。
    // （アプリの中の仕組みは「/standings/」を「/standings/index.html」に直してくれず、入れた中身も古くなるため）
    var IS_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    var APP_ROOT = location.protocol + '//' + location.host; // アプリの中の一番上（capacitor://localhost）
    var APP_PAGES = { '/index.html': 1, '/performance.html': 1, '/best11.html': 1, '/transfer.html': 1, '/dashboard.html': 1, '/mypage.html': 1, '/shop.html': 1, '/players.html': 1 };
    var SHELL = '/page.html';
    // 今いるページの住所（枠ページの中では、取ってきたページの住所）
    var HERE = location.pathname;
    if (location.pathname === SHELL) {
        var hp = (location.search.match(/[?&]p=([^&]*)/) || [])[1];
        if (hp) { try { HERE = decodeURIComponent(hp).split('?')[0]; } catch (e) { /* そのまま */ } }
    }
    // アプリの中での行き先。外のサイト・ファイル（画像など）は null（そのまま開く）
    function appUrl(href) {
        var u;
        try { u = new URL(href, document.baseURI); } catch (e) { return null; }
        var base;
        try { base = new URL(document.baseURI); } catch (e) { base = location; }
        // 自分のサイト：アプリの中・本番・取ってきたページの元（試すときの手元のサーバーも）
        if (!((u.protocol === location.protocol && u.host === location.host) || u.host === 'football.shioya-soft.com' || u.host === base.host)) return null;
        var path = u.pathname.replace(/_web\.html$/, '.html');
        if (path === '/') path = '/index.html';
        if (path === SHELL) return u.pathname + u.search + u.hash;
        if (APP_PAGES[path]) return path + u.search + u.hash;
        if (!/\/$|\.html$/.test(path)) return null; // ページ以外（画像・RSS など）
        return SHELL + '?p=' + encodeURIComponent(path + u.search) + u.hash;
    }
    // ページを移る（アプリでは振り分ける。同じページの中の印（#）なら、そこへ動くだけ）
    // el：押された物。アプリでは、押した印（下のメニューは「今いる画面」の塗り）を描いてから移る
    // （前の画面の写しを残して次の画面を待つので、押した反応がすぐ見えるように。2026-12-18 塩谷さん「ボタンの反応が悪くなったように感じる」）
    function go(href, el) {
        if (!IS_APP) { location.href = href; return; }
        var to = appUrl(href);
        if (!to) { location.href = href; return; }
        var hash = to.indexOf('#') >= 0 ? to.slice(to.indexOf('#')) : '';
        var u = new URL(href, document.baseURI);
        if (hash && u.pathname.replace(/index\.html$/, '') === HERE.replace(/index\.html$/, '')) {
            location.hash = hash; // 順位表の大会の切り替えなど（ページの仕組みが hashchange で動く）
            return;
        }
        if (el && el.classList) {
            if (el.classList.contains('menu-btn')) {
                var cur = document.querySelectorAll('.bottom-menu .menu-btn.is-current');
                for (var i = 0; i < cur.length; i++) cur[i].classList.remove('is-current');
                el.classList.add('is-current');
            }
        }
        // 押した瞬間に今の中身を消して（帯と下のメニューは残す）、次の画面へ。描き終わったら新しい中身を出す
        // （2026-12-18 塩谷さん「押してから0.数秒画面が変わらない」。輪と「読み込み中」はいつでもすぐ出す＝塩谷さん）
        revealed = false;
        root.classList.add('app-wait');
        setTimeout(function () { root.classList.remove('app-wait'); }, 4000); // 何かで移れなかったときの念のため
        // ロード画面が描かれたら、アプリ（ViewController.swift）にその画面の写しを重ねてもらってから移る（shioyaLeave → shioyaLeaveGo）。
        // 前は移り始めてからアプリが写しを撮っていて、押す前の画面が写り、ロード画面 → 前の画面 → 次の画面 と見えていた（2026-12-19 塩谷さん）。
        // 古いアプリ（知らせの受け口が無い）や、返事が来ないときは、そのまま移る
        requestAnimationFrame(function () { requestAnimationFrame(function () {
            var url = APP_ROOT + to, h = null;
            try { h = window.webkit.messageHandlers.shioyaLeave; } catch (e) { h = null; }
            if (!h) { location.href = url; return; }
            leaveTo = url;
            try { h.postMessage(url); } catch (e) { window.shioyaLeaveGo(); return; }
            setTimeout(window.shioyaLeaveGo, 500);
        }); });
    }
    var leaveTo = null;
    window.shioyaLeaveGo = function () { if (!leaveTo) return; var u = leaveTo; leaveTo = null; location.href = u; };
    window.shioyaGo = go;

    // ---- アプリだけの見せ方（2026-12-18 塩谷さんと決めた） ----
    // ・<html data-app="1">：検索向けの文（class="web-only"）を隠す（common.css）。上の帯の題は data-app-title の短い題に
    // ・<html class="app-wait">：中身がそろうまでロード画面（common.css）。データを読む画面（DATA_PAGES）は、
    //   各ページの JS が描き終えたら window.shioyaReady() を呼ぶ。ほかのページは字が読み込まれたら見せる。
    //   Web では何もしない（ロード画面は Google の評価に響くため）
    var DATA_PAGES = { '/': 1, '/index.html': 1, '/performance.html': 1, '/best11.html': 1, '/transfer.html': 1, '/dashboard.html': 1 };
    var revealed = false;
    // アプリ（ViewController.swift）へ「描き終わった」と知らせる：前の画面の写しを外してもらう
    function painted() { try { window.webkit.messageHandlers.shioyaPaint.postMessage('painted'); } catch (e) { /* Web では何もしない */ } }
    // 見せるのは、字が読み込まれ、長いチーム名・題の大きさを合わせ、描き終わってから（2026-12-18 塩谷さん「描画が終わってからロード画面を消す」）
    function reveal() {
        if (revealed) return;
        revealed = true;
        var fonts = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        Promise.race([fonts, new Promise(function (r) { setTimeout(r, 1000); })]).then(function () {
            if (window.fitMatchNames && document.body) window.fitMatchNames(document);
            if (document.body) fitTitle();
            requestAnimationFrame(function () {
                root.classList.remove('app-wait');
                requestAnimationFrame(function () { requestAnimationFrame(painted); });
            });
        });
    }
    window.shioyaReady = reveal;
    // Android の「戻る」（MainActivity.java が呼ぶ）：開いている窓（メニュー・ログイン・説明など）があれば、一番上の物を閉じて true を返す。
    // 名前を決める窓（initialNameModal）は、決めるまで閉じない（戻るも効かない）
    window.shioyaHandleBack = function () {
        var all = document.querySelectorAll('.modal-overlay, .auth-overlay'), open = [];
        for (var i = 0; i < all.length; i++) if (getComputedStyle(all[i]).display !== 'none') open.push(all[i]);
        if (!open.length) return false;
        var top = open[open.length - 1];
        if (top.id === 'initialNameModal') return true;
        if (top.classList.contains('modal-overlay')) top.click(); else top.style.display = 'none';
        return true;
    };
    if (IS_APP) {
        root.setAttribute('data-app', '1');
        try { root.setAttribute('data-platform', window.Capacitor.getPlatform()); } catch (e) { /* 古いアプリ */ } // 'ios' / 'android'
        if (window.shioyaShot) root.setAttribute('data-shot', '1'); // Android のストア用スクリーンショット（MainActivity.java）
        root.classList.add('app-wait');
        setTimeout(reveal, 8000); // 何かで合図が来なくても、8秒で見せる
        setTimeout(painted, 700); // 時間がかかるときは、前の画面の写しを外してロード画面を見せる
        // 新しい画面のロード画面が描かれたら、前の画面（ロード画面）の写しを外す（同じ見た目なので切れ目が見えない。2026-12-19）
        document.addEventListener('DOMContentLoaded', function () { requestAnimationFrame(function () { requestAnimationFrame(painted); }); });
    }
    function appReady() {
        if (!IS_APP) return;
        var h = document.querySelector('.top-bar h1[data-app-title]');
        if (h) { h.textContent = h.getAttribute('data-app-title'); h.removeAttribute('data-app-title'); }
        if (location.pathname === SHELL && document.getElementById('pg-msg')) return; // 枠ページは、取ってきたページを書くまで待つ
        if (DATA_PAGES[location.pathname] || revealed) return;
        reveal(); // 字の読み込みを待ってから見せる（reveal の中で待つ）
    }
    if (IS_APP) {
        document.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button) return;
            var a = e.target.closest && e.target.closest('a[href]');
            if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
            var href = a.getAttribute('href');
            if (!href || href.charAt(0) === '#' && location.pathname !== SHELL) return;
            if (href === '#') { e.preventDefault(); return; } // 押すと仕組みが動くだけのリンク（枠ページの中で本番へ移らないように）
            if (!appUrl(href)) return;
            e.preventDefault();
            go(href, a);
        });
        // iOS で押している間の見た目（:active）を効かせる
        document.addEventListener('touchstart', function () {}, { passive: true });
    }

    function samePage(a, b) {
        var norm = function (p) { return p.replace(/_web\.html$/, '.html').replace(/\/index\.html$/, '/'); };
        return norm(a) === norm(b);
    }

    function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function write(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できない環境では、その場だけ */ } }

    function getMode() {
        var m = read(KEY_MODE);
        return (m === 'light' || m === 'dark') ? m : 'auto';
    }
    function getTheme() {
        var t = read(KEY_THEME);
        return THEME_NAMES[t] ? t : 'theme-default';
    }
    function getText() {
        var t = read(KEY_TEXT);
        return (t === 'l' || t === 'xl') ? t : 'm';
    }

    function apply() {
        var mode = getMode();
        var dark = mode === 'dark' || (mode === 'auto' && mq && mq.matches);
        root.setAttribute('data-mode', dark ? 'dark' : 'light');
        var theme = getTheme();
        if (theme !== 'theme-default') root.setAttribute('data-theme', theme);
        else root.removeAttribute('data-theme');
        var text = getText();
        if (text !== 'm') root.setAttribute('data-text', text); else root.removeAttribute('data-text');

        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', BAR[theme] || (dark ? BAR.dark : BAR.light));
        refreshSwitch();
        // 文字の大きさが変わったら、長いチーム名・題の大きさを測り直す（match_card.js）
        if (window.fitMatchNames && document.body) window.fitMatchNames(document);
        if (document.body) fitTitle();
    }

    // ☰ のメニューの中の「画面の色」「文字の大きさ」の、選んでいる物に印
    function refreshSwitch() {
        var mode = getMode(), text = getText(), theme = getTheme();
        var btns = document.querySelectorAll('#modeSwitch button[data-mode]');
        for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-mode') === mode);
        var tbtns = document.querySelectorAll('#textSwitch button[data-text]');
        for (var j = 0; j < tbtns.length; j++) tbtns[j].classList.toggle('on', tbtns[j].getAttribute('data-text') === text);
        var note = document.querySelector('#modeSwitch .mode-switch-note');
        if (note) {
            note.textContent = THEME_NAMES[theme] ? '着せ替え（' + THEME_NAMES[theme] + '）を着ている間は、着せ替えの色になります。' : '';
            note.style.display = THEME_NAMES[theme] ? 'block' : 'none';
        }
    }

    // ☰ の無いページに、上のバーの ☰ とメニューを足す
    function ensureMenu() {
        if (!document.getElementById('navModal')) {
            var ov = document.createElement('div');
            ov.id = 'navModal';
            ov.className = 'modal-overlay';
            ov.innerHTML = '<div class="modal-content">'
                + '<button class="modal-close-btn" type="button" aria-label="閉じる">×</button>'
                + '<div style="font-size: 1.1rem; margin: 0.6em 0 14px;">メニュー</div>'
                + '<a href="https://shioya-soft.com/" target="_blank" rel="noopener noreferrer" class="modal-link">しおやソフト公式</a>'
                + '<a href="https://shioya-soft.com/terms.html" target="_blank" rel="noopener noreferrer" class="modal-link">利用規約</a>'
                + '<a href="https://shioya-soft.com/privacy.html" target="_blank" rel="noopener noreferrer" class="modal-link">プライバシーポリシー</a>'
                + '</div>';
            ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.modal-close-btn')) ov.style.display = 'none'; });
            document.body.appendChild(ov);
        }
        if (!window.openNavModal) window.openNavModal = function () { document.getElementById('navModal').style.display = 'flex'; };
        if (!window.closeNavModal) window.closeNavModal = function () { document.getElementById('navModal').style.display = 'none'; };

        var bar = document.querySelector('.top-bar');
        // 右上のアカウントのボタン（無いページにも足す。2026-12-18 塩谷さん「選手一覧の右上にアカウントボタンがない」）
        if (bar && !bar.querySelector('.account-icon-btn')) {
            var ab = document.createElement('button');
            ab.type = 'button';
            ab.className = 'account-icon-btn';
            ab.setAttribute('aria-label', 'アカウント');
            ab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></svg>';
            ab.addEventListener('click', function () {
                // ログインの仕組み（auth.js）のあるページではいつもの動き、無いページ（自動で作るページ）ではマイページへ
                if (typeof window.handleAccountClick === 'function') window.handleAccountClick();
                else go('/mypage.html');
            });
            bar.appendChild(ab);
        }
        if (bar && !bar.querySelector('.menu-icon-btn:not(.back-btn)')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'menu-icon-btn' + (bar.querySelector('.back-btn') ? ' menu-right' : '');
            btn.setAttribute('aria-label', 'メニュー');
            btn.textContent = '☰';
            btn.addEventListener('click', function () { window.openNavModal(); });
            bar.insertBefore(btn, bar.firstChild);
        }
    }

    // 上の帯の題：1行に入らなければ小さい字の2行に（帯の厚さはどのページも同じ）
    function fitTitle() {
        var h = document.querySelector('.top-bar h1');
        if (!h) return;
        h.classList.remove('is-long');
        var lh = parseFloat(getComputedStyle(h).lineHeight) || 20;
        if (h.scrollHeight > lh * 1.5 || h.scrollWidth > h.clientWidth + 1) h.classList.add('is-long');
    }

    function addSwitches() {
        var modal = document.querySelector('#navModal .modal-content');
        if (!modal || document.getElementById('modeSwitch')) return;
        var firstLink = modal.querySelector('.modal-link');
        var put = function (el) { if (firstLink) modal.insertBefore(el, firstLink); else modal.appendChild(el); };

        // サイトの目次（今いるページは塗る）
        var idx = document.createElement('nav');
        idx.id = 'siteIndex';
        idx.className = 'site-index';
        idx.setAttribute('aria-label', 'サイトの目次');
        var here = HERE;
        idx.innerHTML = SITE_INDEX.map(function (g) {
            return '<div class="si-group">' + g[0] + '</div><div class="si-grid">'
                + g[1].map(function (l) { return '<a href="' + l[0] + '"' + (samePage(l[0], here) ? ' class="is-here" aria-current="page"' : '') + '>' + l[1] + '</a>'; }).join('')
                + '</div>';
        }).join('');
        put(idx);

        var box = document.createElement('div');
        box.id = 'modeSwitch';
        box.className = 'mode-switch';
        box.innerHTML = '<div class="mode-switch-title">画面の色</div>'
            + '<div class="mode-switch-row">'
            + '<button type="button" data-mode="auto">端末に合わせる</button>'
            + '<button type="button" data-mode="light">ライト</button>'
            + '<button type="button" data-mode="dark">ダーク</button>'
            + '</div><div class="mode-switch-note"></div>';
        box.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-mode]');
            if (!b) return;
            write(KEY_MODE, b.getAttribute('data-mode'));
            apply();
        });
        put(box);

        var tbox = document.createElement('div');
        tbox.id = 'textSwitch';
        tbox.className = 'mode-switch';
        tbox.innerHTML = '<div class="mode-switch-title">文字の大きさ</div>'
            + '<div class="mode-switch-row text-size-row">'
            + '<button type="button" data-text="m">標準</button>'
            + '<button type="button" data-text="l">大</button>'
            + '<button type="button" data-text="xl">特大</button>'
            + '</div>';
        tbox.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-text]');
            if (!b) return;
            write(KEY_TEXT, b.getAttribute('data-text'));
            apply();
        });
        put(tbox);
        refreshSwitch();
    }

    // 下のメニューで、今いるページに印を付ける
    function markCurrentMenu() {
        var here = HERE.replace(/\/$/, '/index.html').replace(/_web\.html$/, '.html');
        var links = document.querySelectorAll('.bottom-menu a.menu-btn');
        for (var i = 0; i < links.length; i++) {
            var p = links[i].pathname.replace(/\/$/, '/index.html').replace(/_web\.html$/, '.html');
            if (p === here) links[i].classList.add('is-current');
        }
    }

    window.ShioyaTheme = {
        getMode: getMode,
        setMode: function (m) { write(KEY_MODE, m); apply(); },
        getText: getText,
        setText: function (t) { write(KEY_TEXT, t); apply(); },
        // ショップで着せ替えを選んだとき・ログインで保存された着せ替えを読んだとき
        setTheme: function (id) { write(KEY_THEME, id || 'theme-default'); apply(); },
        apply: apply
    };

    apply();
    if (mq) {
        if (mq.addEventListener) mq.addEventListener('change', apply);
        else if (mq.addListener) mq.addListener(apply);
    }
    // ほかのタブで切り替えたとき
    window.addEventListener('storage', function (e) { if (e.key === KEY_MODE || e.key === KEY_THEME || e.key === KEY_TEXT) apply(); });

    var ready = function () { appReady(); ensureMenu(); addSwitches(); markCurrentMenu(); fitTitle(); };
    window.addEventListener('resize', function () { fitTitle(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitle);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
    else ready();
})();
