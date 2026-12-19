const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");
admin.initializeApp();

// 【値段表】値段はアプリから受け取らず、必ずここで決める（改ざんされた値段でゴールドが増えるのを防ぐ）
// フットボールのショップ（shop.html）。テーマとアイコンを ownedThemes でまとめて管理している
const FOOTBALL_SHOP_PRICES = {
    "theme-grass": 1000,
    "theme-midnight": 2000,
    "icon-shioya": 500,
    "icon-happa": 500,
    "icon-machida": 500
};
// しおやミュージック（shioya_music の mypage.html）のゴールドで買えるもの
const MUSIC_SHOP_PRICES = {
    icon: {
        "icon-komiya": 30000,
        "icon-shioya": 30000,
        "icon-happa": 30000,
        "icon-machida": 30000
    },
    theme: {
        "theme-forest": 10000,
        "theme-night": 10000,
        "theme-passion": 10000,
        "theme-midnight": 10000
    }
};

// 【最推し設定】アプリから呼び出す命令（第2世代）
exports.setMostFavoritePlayer = onCall({ region: "asia-northeast1" }, async (request) => {
    // ログイン確認（第2世代では request.auth に入っています）
    if (!request.auth) {
        throw new HttpsError("unauthenticated", "ログインが必要です。");
    }

    const uid = request.auth.uid;
    // 送られてきたデータは request.data に入っています
    const { playerId, playerName } = request.data;
    const userRef = admin.firestore().collection("users").doc(uid);

    return admin.firestore().runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists) {
            throw new HttpsError("not-found", "ユーザーが見つかりません。");
        }

        const userData = userDoc.data();
        
        // 初回は0G、2回目以降は100G
        const cost = userData.mostFavoriteId ? 100 : 0;

        if (userData.gold < cost) {
            throw new HttpsError("failed-precondition", "ポイントが足りません。");
        }

        transaction.update(userRef, {
            mostFavoriteId: playerId,
            mostFavoriteName: playerName,
            gold: admin.firestore.FieldValue.increment(-cost)
        });

        return { success: true, cost: cost };
    });
});

// 【ログインボーナス】予定表を確認した時に100G付与（第2世代）
exports.claimDailyBonus = onCall({ region: "asia-northeast1" }, async (request) => {
    // 1. ログイン確認
    if (!request.auth) {
        throw new HttpsError("unauthenticated", "ログインが必要です。");
    }

    const uid = request.auth.uid;
    const userRef = admin.firestore().collection("users").doc(uid);

    return admin.firestore().runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists) {
            throw new HttpsError("not-found", "ユーザーが見つかりません。");
        }

        const userData = userDoc.data();
        
        // 2. 日付の判定（日本時間の今日を取得）
        const now = new Date();
        const todayStr = now.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' });

        // 既に今日受け取っているなら何もせず返す
        if (userData.lastBonusDate === todayStr) {
            return { success: false, message: "本日分は受取済みです。" };
        }

        // 3. 銀行員の記帳（ポイント加算と日付更新）
        transaction.update(userRef, {
            gold: admin.firestore.FieldValue.increment(100),
            lastBonusDate: todayStr
        });

        return { 
            success: true, 
            added: 100, 
            newGold: (userData.gold || 0) + 100 
        };
    });
});

// functions/index.js に追記

// 【ショップ】テーマを購入する（第2世代）
exports.purchaseTheme = onCall({ region: "asia-northeast1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "ログインが必要です。");

    const uid = request.auth.uid;
    const { themeId } = request.data || {};
    if (typeof themeId !== "string" || !Object.prototype.hasOwnProperty.call(FOOTBALL_SHOP_PRICES, themeId)) {
        throw new HttpsError("invalid-argument", "存在しない商品です。");
    }
    const price = FOOTBALL_SHOP_PRICES[themeId]; // アプリから送られた price は使わない
    const userRef = admin.firestore().collection("users").doc(uid);

    return admin.firestore().runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists) throw new HttpsError("not-found", "ユーザーが見つかりません。");

        const userData = userDoc.data();
        const owned = userData.ownedThemes || [];

        // 既に持っているか、お金が足りるかチェック
        if (owned.includes(themeId)) {
            return { success: false, message: "既に所有しています。" };
        }
        if ((userData.gold || 0) < price) {
            return { success: false, message: "ゴールドが足りません。" };
        }

        // 銀行員の処理：Goldを減らし、所持リストに追加
        transaction.update(userRef, {
            gold: admin.firestore.FieldValue.increment(-price),
            ownedThemes: admin.firestore.FieldValue.arrayUnion(themeId)
        });

        return { success: true, newGold: (userData.gold || 0) - price };
    });
});

// functions/index.js に追加

// 【ミュージック用ショップ】アイテム購入処理（統合版）
exports.purchaseMusicIcon = onCall({ region: "asia-northeast1" }, async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "ログインが必要です。");

    const uid = request.auth.uid;
    // アプリ側から送られてくる名前（itemId, itemType）に合わせる
    const { itemId, itemType } = request.data || {};
    const catalog = MUSIC_SHOP_PRICES[itemType === "icon" ? "icon" : itemType === "theme" ? "theme" : ""];
    if (!catalog || typeof itemId !== "string" || !Object.prototype.hasOwnProperty.call(catalog, itemId)) {
        throw new HttpsError("invalid-argument", "存在しない商品です。");
    }
    const price = catalog[itemId]; // アプリから送られた price は使わない
    const userRef = admin.firestore().collection("users").doc(uid);

    return admin.firestore().runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists) throw new HttpsError("not-found", "ユーザーが見つかりません。");

        const userData = userDoc.data();
        
        // アイコンなら ownedMusicIcons、テーマなら ownedMusicThemes の箱を確認
        const fieldName = (itemType === 'icon') ? 'ownedMusicIcons' : 'ownedMusicThemes';
        const owned = userData[fieldName] || [];

        if (owned.includes(itemId)) {
            return { success: false, message: "既に所有しています。" };
        }
        
        // ゴールド（int64）が足りるかチェック
        const currentGold = userData.gold || 0;
        if (currentGold < price) {
            return { success: false, message: "ゴールドが足りません。" };
        }

        // 銀行員の更新処理
        transaction.update(userRef, {
            gold: admin.firestore.FieldValue.increment(-price), // ゴールドを減らす
            [fieldName]: admin.firestore.FieldValue.arrayUnion(itemId) // 適切な箱にアイテムを追加
        });

        return { success: true, newGold: currentGold - price };
    });
});

// 【ミュージック用】再生時間に応じたゴールド付与（上限3600G/日）
exports.addMusicGold = onCall({ region: "asia-northeast1" }, async (request) => {
    // 1. ログイン確認
    if (!request.auth) throw new HttpsError("unauthenticated", "ログインが必要です。");

    const uid = request.auth.uid;
    const { seconds } = request.data || {}; // フロントから送られてくる秒数(1秒=1G)
    
    // 2. 異常値（チート）弾き：60秒ごとに送る設計なので、余裕を見て一度に100秒以上来たらエラー
    //    数値以外（文字列など）が来るとゴールドが NaN で壊れるので、整数かどうかも確認する
    if (!Number.isInteger(seconds) || seconds <= 0 || seconds > 100) {
        throw new HttpsError("invalid-argument", "無効なリクエストです。");
    }

    const userRef = admin.firestore().collection("users").doc(uid);

    return admin.firestore().runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists) throw new HttpsError("not-found", "ユーザーが見つかりません。");

        const userData = userDoc.data();
        
        // 3. 日付の判定（日本時間の今日を取得）
        const now = new Date();
        const todayStr = now.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' });

        let todayGold = userData.todayMusicGold || 0;
        let lastDate = userData.lastMusicGoldDate || "";

        // 日付が変わっていたら本日の獲得をリセット
        if (lastDate !== todayStr) {
            todayGold = 0;
            lastDate = todayStr;
        }

        // 4. 上限チェック
        const MAX_DAILY_GOLD = 3600;
        if (todayGold >= MAX_DAILY_GOLD) {
            return { success: false, message: "本日の獲得上限に達しています。", currentGold: userData.gold };
        }

        // 5. 追加可能なゴールドを計算 (残りの枠か、リクエストされた秒数か、少ない方を採用)
        const remainingCapacity = MAX_DAILY_GOLD - todayGold;
        const goldToAdd = Math.min(remainingCapacity, seconds);

        // 6. 銀行員の記帳
        transaction.update(userRef, {
            gold: admin.firestore.FieldValue.increment(goldToAdd),
            todayMusicGold: todayGold + goldToAdd,
            lastMusicGoldDate: todayStr
        });

        return { 
            success: true, 
            added: goldToAdd, 
            totalToday: todayGold + goldToAdd,
            newGold: (userData.gold || 0) + goldToAdd 
        };
    });
});

// 【メールアドレスを users に残さない】（2026-11-25）
// users の文書はログインしている人なら誰でも読めるので、メールアドレスを置かない。
// メールアドレスは Firebase Authentication 側にあるので、ログイン・退会には影響しない。
// 古いバージョンのアプリ（フットボール・将棋・ミュージック）は登録時に email を書くので、書かれたらすぐ消す。
exports.removeStoredEmail = onDocumentWritten({ document: "users/{uid}", region: "asia-northeast1" }, async (event) => {
    const after = event.data && event.data.after;
    if (!after || !after.exists) return;
    if (after.get("email") === undefined) return;
    await after.ref.update({ email: admin.firestore.FieldValue.delete() });
});

// 【Apple でサインインの連携解除】退会のときにアプリから呼ぶ（第2世代）
// Apple の決まり（2022-06〜）：Apple でサインインできるアプリは、退会のときに Apple のトークンを取り消す（revoke）。
// アプリは退会の直前にもう一度 Apple でサインインし、その時にもらう authorizationCode（5分だけ・1回だけ有効）を渡す。
// ここで Apple の秘密の鍵（.p8。Secret Manager の APPLE_SIGNIN_PRIVATE_KEY）で client_secret を作り、
// code → refresh_token に換えてから取り消す。鍵の中身はコードにもファイルにも書かない。
const crypto = require("crypto");
const { defineSecret } = require("firebase-functions/params");
const APPLE_SIGNIN_PRIVATE_KEY = defineSecret("APPLE_SIGNIN_PRIVATE_KEY");
const APPLE_TEAM_ID = "MT5W977FX5";
const APPLE_SIGNIN_KEY_ID = "X35ZCN75B5"; // Apple Developer の Keys で作った鍵の Key ID（名札。秘密ではない）
// 取り消しを受け付けるアプリ（Apple の client_id ＝ バンドル ID）。鍵の Primary App ID と同じグループのアプリだけが使える
const APPLE_CLIENT_IDS = ["com.shioyasoft.music", "com.shioyasoft.music.signin"];
// Web の画面でログインした Services ID は、/auth/token にログインのときと同じ redirect_uri が要る（Android 版ミュージック）
const APPLE_REDIRECT_URIS = { "com.shioyasoft.music.signin": "https://music.shioya-soft.com/apple-callback.html" };

function base64url(buf) {
    return Buffer.from(buf).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function appleClientSecret(clientId) {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: "ES256", kid: APPLE_SIGNIN_KEY_ID }));
    const payload = base64url(JSON.stringify({
        iss: APPLE_TEAM_ID, iat: now, exp: now + 300,
        aud: "https://appleid.apple.com", sub: clientId
    }));
    const signature = crypto.sign("sha256", Buffer.from(`${header}.${payload}`), {
        key: APPLE_SIGNIN_PRIVATE_KEY.value(), dsaEncoding: "ieee-p1363"
    });
    return `${header}.${payload}.${base64url(signature)}`;
}

async function applePost(path, params) {
    const res = await fetch(`https://appleid.apple.com${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(params).toString()
    });
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch (e) { json = { raw: text.slice(0, 200) }; }
    return { ok: res.ok, status: res.status, json };
}

exports.revokeAppleToken = onCall({ region: "asia-northeast1", secrets: [APPLE_SIGNIN_PRIVATE_KEY] }, async (request) => {
    if (!request.auth) {
        throw new HttpsError("unauthenticated", "ログインが必要です");
    }
    const { authorizationCode, clientId } = request.data || {};
    if (typeof authorizationCode !== "string" || authorizationCode.length < 10 || authorizationCode.length > 2000) {
        throw new HttpsError("invalid-argument", "authorizationCode がありません");
    }
    if (!APPLE_CLIENT_IDS.includes(clientId)) {
        throw new HttpsError("invalid-argument", "このアプリは対応していません");
    }
    // Apple でサインインしている人だけ
    const userRecord = await admin.auth().getUser(request.auth.uid);
    if (!userRecord.providerData.some(p => p.providerId === "apple.com")) {
        throw new HttpsError("failed-precondition", "Apple でサインインしていないアカウントです");
    }

    const clientSecret = appleClientSecret(clientId);
    const tokenRes = await applePost("/auth/token", {
        client_id: clientId, client_secret: clientSecret,
        code: authorizationCode, grant_type: "authorization_code",
        ...(APPLE_REDIRECT_URIS[clientId] ? { redirect_uri: APPLE_REDIRECT_URIS[clientId] } : {})
    });
    if (!tokenRes.ok) {
        console.error("Apple /auth/token failed", tokenRes.status, tokenRes.json.error);
        throw new HttpsError("failed-precondition", `Apple のトークンを取れませんでした（${tokenRes.json.error || tokenRes.status}）`);
    }
    const token = tokenRes.json.refresh_token || tokenRes.json.access_token;
    const hint = tokenRes.json.refresh_token ? "refresh_token" : "access_token";
    const revokeRes = await applePost("/auth/revoke", {
        client_id: clientId, client_secret: clientSecret, token, token_type_hint: hint
    });
    if (!revokeRes.ok) {
        console.error("Apple /auth/revoke failed", revokeRes.status, revokeRes.json.error);
        throw new HttpsError("internal", `Apple の連携を解除できませんでした（${revokeRes.json.error || revokeRes.status}）`);
    }
    console.log(`Apple の連携を解除しました uid=${request.auth.uid} client=${clientId}`);
    return { success: true };
});

// しおや将棋（ゴールド・持ち物・ライフ・ミッション）とミュージックの有料テーマ（2026-12-19〜）
Object.assign(exports, require("./shogi"), require("./music"));
