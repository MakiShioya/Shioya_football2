// ga.js：アクセス解析（Google アナリティクス 4）。2026-12-17〜
// Web（football.shioya-soft.com）でだけ動く。iOS アプリ（Capacitor。同じ public/ を使う）の中や手元の確認では何もしない
//   （アプリでは計測しない：App Store の「プライバシーの詳細」を変えずに済むように）。
// 測定 ID（G- で始まる）は、塩谷さんが GA4 で作ったものを下の GA_ID に入れる。空のあいだは何もしない。
// プライバシーポリシー（shioya-soft.com/privacy/ の 4.）に Google アナリティクスの利用は書いてある。
// イベントの入口（2026-12-23〜）。engage.js などが shioyaTrack('follow_toggle', {…}) のように呼ぶ。本番の Web 以外では何もしない。
//   今のイベント：follow_toggle（player・state・follow_count）、follow_box_click（kind）、calendar_add（kind＝apple/google、target）、app_link_click（place）
//   GA4 のレポートでパラメータごとに見るには、管理画面で「カスタム ディメンション」に登録する（塩谷さんの操作）
window.shioyaTrack = function (name, params) { if (window.gtag) window.gtag('event', name, params || {}); };
(function () {
    var GA_ID = 'G-B610Q9LJS6'; // GA4 のプロパティ「しおやフットボール」・ストリーム「しおやフットボール Web」（2026-12-17 塩谷さんが作成）
    if (!GA_ID || location.hostname !== 'football.shioya-soft.com') return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
})();
