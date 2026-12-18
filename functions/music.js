// しおやミュージック：有料テーマ（App Store で買う）をサーバーで確かめてから持ち物に入れる（2026-12-19〜）
//
// それまではアプリが ownedMusicThemes に直接書いていた（買っていなくても書けた）。
// RevenueCat に「この人（App User ID ＝ Firebase の uid）の今有効な権利」を問い合わせ、
// 有効なテーマだけを足す。RevenueCat の GET /v1/subscribers は、アプリに入っている公開用の
// キー（appl_…。shioya_music の public/js/config.js と同じ）で読める。秘密のキーは使わない。

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const { FieldValue } = require("firebase-admin/firestore");

const REGION = "asia-northeast1";
const REVENUECAT_PUBLIC_KEY = "appl_jPLIIyMeOuayweKuXRIjYYOAjlV";
// テーマの ID → RevenueCat の Entitlement の ID（mypage.html と同じ決まり：theme-premium-X → entitlement_X）
const PREMIUM_THEMES = ["theme-premium-komiya", "theme-premium-shioya", "theme-premium-happa", "theme-premium-machida"];

async function activeEntitlements(uid) {
    const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`, {
        headers: { Authorization: `Bearer ${REVENUECAT_PUBLIC_KEY}`, "X-Platform": "ios", "Content-Type": "application/json" }
    });
    if (!res.ok) throw new HttpsError("unavailable", `RevenueCat に問い合わせられませんでした（${res.status}）`);
    const json = await res.json();
    const ents = (json.subscriber && json.subscriber.entitlements) || {};
    const now = Date.now();
    return Object.entries(ents)
        .filter(([, e]) => !e.expires_date || Date.parse(e.expires_date) > now)
        .map(([id]) => id);
}

exports.musicSyncPremiumThemes = onCall({ region: REGION }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "ログインが必要です");
    const uid = request.auth.uid;
    const active = new Set(await activeEntitlements(uid));
    const themes = PREMIUM_THEMES.filter(id => active.has(id.replace("theme-premium-", "entitlement_")));
    if (themes.length > 0) {
        await admin.firestore().collection("users").doc(uid).update({
            ownedMusicThemes: FieldValue.arrayUnion(...themes)
        });
    }
    return { success: true, themes };
});
