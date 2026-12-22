// engage.js：カレンダー登録・アプリへの案内と、その計測（2026-12-23〜）。
//   1. アプリへの案内：下のメニューの下の「広告の場所」に、アイコン・名前・App Store のバッジ（Web の iPhone・iPad だけ）
//   2. カレンダー登録のボタン（data-cal。選手ページ・チームのページ。中身は generate_player_pages.js の calButtons）の見た目
//   3. 計測：カレンダー登録・アプリの案内を押した数を ga.js の shioyaTrack へ（Web の本番でだけ数える）
// 見た目はこのファイルが足す <style>（役割の色だけ）。theme.js・common.css は変えていない。
// 選手の「フォロー」（ログインなしの印）も一度入れたが、「お気に入り」と紛らわしく、必要な根拠も無いので外した（2026-12-23 塩谷さんと決めた）。
(function () {
    'use strict';
    var PROD = 'https://football.shioya-soft.com/';
    var host = location.hostname;
    var ON_WEB = /^https?:$/.test(location.protocol) && (host === 'football.shioya-soft.com' || host === 'localhost' || host === '127.0.0.1');
    var BASE = ON_WEB ? '/' : PROD; // アプリの中では、画像も本番から

    function track(name, params) { try { if (window.shioyaTrack) window.shioyaTrack(name, params || {}); } catch (e) { /* 計測は失敗しても何もしない */ } }
    // 外した「フォロー」の保存を片付ける
    try { localStorage.removeItem('shioya_follow'); localStorage.removeItem('shioya_follow_hint_off'); } catch (e) { /* 保存できない環境 */ }

    // ---- 見た目 ----
    var css = ''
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

    // ---- 押した時の計測 ----
    document.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var c = t.closest('[data-cal]');
        if (c) { track('calendar_add', { kind: c.getAttribute('data-cal'), target: c.getAttribute('data-cal-name') || '' }); return; }
        var a = t.closest('[data-app-link]');
        if (a) track('app_link_click', { place: a.getAttribute('data-app-link') || '' });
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

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', appStrip); else appStrip();
})();
