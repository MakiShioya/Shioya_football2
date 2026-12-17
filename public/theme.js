// theme.js：画面の色（ライト・ダーク）と着せ替えを決める（2026-12-17〜）
// どのページも <head> の中で、common.css より前にふつうの <script>（defer なし）で読み込む。
// 描く前に色を決めるので、ちらつかない。
//   ・shioya_mode  … 'auto'（端末に合わせる。初めの値）/ 'light' / 'dark'。☰ のメニューで切り替える
//   ・shioya_theme … ショップの着せ替え（'theme-default' / 'theme-grass' / 'theme-midnight'）。
//                    いつもの色以外を着ている間は、着せ替えの色が優先
(function () {
    var root = document.documentElement;
    var KEY_MODE = 'shioya_mode';
    var KEY_THEME = 'shioya_theme';
    var THEME_NAMES = { 'theme-grass': 'スタジアム・グリーン', 'theme-midnight': 'ミッドナイト' };
    // ブラウザの上の帯（theme-color）に使う地の色。common.css の値と同じ
    var BAR = { light: '#D5CBB7', dark: '#290F0E', 'theme-grass': '#7E9963', 'theme-midnight': '#202020' };
    var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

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

    function apply() {
        var mode = getMode();
        var dark = mode === 'dark' || (mode === 'auto' && mq && mq.matches);
        root.setAttribute('data-mode', dark ? 'dark' : 'light');
        var theme = getTheme();
        if (theme !== 'theme-default') root.setAttribute('data-theme', theme);
        else root.removeAttribute('data-theme');

        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', BAR[theme] || (dark ? BAR.dark : BAR.light));
        refreshSwitch();
    }

    // ☰ のメニューの中の「画面の色」
    function refreshSwitch() {
        var box = document.getElementById('modeSwitch');
        if (!box) return;
        var mode = getMode();
        var btns = box.querySelectorAll('button[data-mode]');
        for (var i = 0; i < btns.length; i++) {
            btns[i].classList.toggle('on', btns[i].getAttribute('data-mode') === mode);
        }
        var note = box.querySelector('.mode-switch-note');
        var theme = getTheme();
        if (note) {
            note.textContent = THEME_NAMES[theme] ? '着せ替え（' + THEME_NAMES[theme] + '）を着ている間は、着せ替えの色になります。' : '';
            note.style.display = THEME_NAMES[theme] ? 'block' : 'none';
        }
    }

    function addSwitch() {
        var modal = document.querySelector('#navModal .modal-content');
        if (!modal || document.getElementById('modeSwitch')) return;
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
        var firstLink = modal.querySelector('.modal-link');
        if (firstLink) modal.insertBefore(box, firstLink); else modal.appendChild(box);
        refreshSwitch();
    }

    // 下のメニューで、今いるページに印を付ける
    function markCurrentMenu() {
        var here = location.pathname.replace(/\/$/, '/index.html').replace(/_web\.html$/, '.html');
        var links = document.querySelectorAll('.bottom-menu a.menu-btn');
        for (var i = 0; i < links.length; i++) {
            var p = links[i].pathname.replace(/\/$/, '/index.html').replace(/_web\.html$/, '.html');
            if (p === here) links[i].classList.add('is-current');
        }
    }

    window.ShioyaTheme = {
        getMode: getMode,
        setMode: function (m) { write(KEY_MODE, m); apply(); },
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
    window.addEventListener('storage', function (e) { if (e.key === KEY_MODE || e.key === KEY_THEME) apply(); });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { addSwitch(); markCurrentMenu(); });
    } else { addSwitch(); markCurrentMenu(); }
})();
