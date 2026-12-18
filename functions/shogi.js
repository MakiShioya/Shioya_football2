// しおや将棋：ゴールド・持ち物・ライフ・ミッションなどをサーバーで扱う処理（2026-12-19〜）
//
// それまでは将棋のアプリが users/{uid} のゴールドや装備を直接書いていた（ずるができた）。
// Firestore のルールでそれらの項目をアプリから書けなくし、ここ（Admin SDK）だけが書く。
//
// 報酬の表は将棋のリポジトリ（MakiShioya/shioya_shogi_online）の public/script/ から写したもの：
//   shogi_data/items.js（ショップの値段）、missions.js（ミッション）、equipments.js（装備の効果）
//   将棋側で表を変えたら、ここにも写し直すこと（shogi_data/README.md）。
// 対局の報酬の式は yaneuraou_level.js・main_online_player.js・main.js、強化は enhance.html と同じにしてある。

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const vm = require("vm");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const REGION = "asia-northeast1";
const { FieldValue, Timestamp } = require("firebase-admin/firestore");

// ---- 将棋の表を読む（ブラウザ用のファイルをそのまま使う） ----
const DATA = (() => {
    const ctx = { console };
    vm.createContext(ctx);
    for (const f of ["items.js", "missions.js", "equipments.js"]) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, "shogi_data", f), "utf8"), ctx, { filename: f });
    }
    return vm.runInContext(
        "({ GAME_ITEMS, DEFAULT_ITEM_IDS, GAME_MISSIONS, EQUIPMENT_MASTER, SUB_EFFECT_POOL, calculateEffectValue })", ctx);
})();

const MAX_LIFE = 3;
const MAX_LEVEL = 50;                 // レベル版 Lv1〜50（yaneuraou_level.js の LEVEL_CONFIG）
const MAX_SKILL_POINT = 1000;         // 必殺技ゲージの上限
const MAX_BONUS_EXP = 5000;           // 対局中にたまる「ゲイン EXP」の上限
const MIN_GAME_MS = 30 * 1000;        // これより短い対局は報酬なし（塩谷さんと決めた）
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const CHAR_IDS = ["default", "char_a", "char_b", "char_d"];
const GEAR_TYPES = ["head", "body", "shoes", "special"];
// 1日の上限（日本時間で数える。塩谷さんと決めた）
const DAILY_LIMITS = { level: 50, cpu: 100, online: 30, formation: 200, tesuji: 200, ad_life: 5 };
const MODES = ["level", "online", "cpu", "yaneuraou", "pvp_local"];
const RARITY_DATA = { // enhance.html と同じ
    common: { max: 25, next: "uncommon", baseExp: 100 },
    uncommon: { max: 50, next: "rare", baseExp: 300 },
    rare: { max: 75, next: "epic", baseExp: 800 },
    epic: { max: 100, next: "legend", baseExp: 2000 },
    legend: { max: 125, next: null, baseExp: 5000 },
    special: { max: 1, next: null, baseExp: 0 }
};
const SUB_EFFECT_LEVELS = [25, 50, 75, 100, 125];

function db() { return admin.firestore(); }
function userRef(uid) { return db().collection("users").doc(uid); }
function requireUid(request) {
    if (!request.auth) throw new HttpsError("unauthenticated", "ログインが必要です");
    return request.auth.uid;
}
function todayJst() { // "YYYY-MM-DD"（auth.js の getTodayString と同じ形）
    const d = new Date(Date.now() + 9 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
}
function randomPick(arr) { return arr[crypto.randomInt(arr.length)]; }
function rand() { return crypto.randomInt(1000000) / 1000000; }
function newUid(prefix) { return `${prefix}${Date.now()}_${crypto.randomBytes(4).toString("hex")}`; }

function isPremiumActive(data) { // auth.js の isPremiumActive と同じ
    if (!data || data.isPremium !== true) return false;
    const exp = data.premiumExpiresAt;
    if (!exp) return true;
    const ms = typeof exp.toMillis === "function" ? exp.toMillis() : Number(exp);
    return !(ms > 0) || ms > Date.now();
}

function emptyGears() {
    const g = {};
    for (const c of CHAR_IDS) g[c] = { head: null, body: null, shoes: null, special: null };
    return g;
}

// 将棋に必要な項目のうち、無い物（新規・フットボールやミュージックから来た人）を補う
function shogiDefaults(data, isNew) {
    const u = {};
    if (isNew || data.gold === undefined) u.gold = 100;
    if (data.win === undefined) u.win = 0;
    if (data.lose === undefined) u.lose = 0;
    if (data.draw === undefined) u.draw = 0;
    if (data.achievements === undefined) u.achievements = {};
    if (data.mailbox === undefined) u.mailbox = [];
    if (data.missions === undefined) u.missions = {};
    if (data.life === undefined) u.life = MAX_LIFE;
    if (data.last_life_date === undefined) u.last_life_date = todayJst();
    const inv = Array.isArray(data.inventory) ? data.inventory : null;
    const missing = DATA.DEFAULT_ITEM_IDS.filter(id => !inv || !inv.includes(id));
    if (!inv) u.inventory = [...DATA.DEFAULT_ITEM_IDS];
    else if (missing.length) u.inventory = FieldValue.arrayUnion(...missing);
    if (data.equipment_inventory === undefined) u.equipment_inventory = [];
    if (data.equipped_gears === undefined) u.equipped_gears = emptyGears();
    return u;
}

// 1日の回数（users の shogiDaily に { date, counts } で持つ）
function dailyCounts(data) {
    const d = data.shogiDaily;
    return (d && d.date === todayJst()) ? { ...(d.counts || {}) } : {};
}

// 装備の効果を合計する（yaneuraou_level.js の applyEquipmentBonuses / addBonus と同じ）
function equipmentBonuses(data, charId) {
    const b = { gold_up: 1.0, exp_up: 1.0, rare_drop_up: 0, extra_drop: 0, economist_exp: 0, economist_gold: 0 };
    const gears = (data.equipped_gears || {})[charId];
    const inv = data.equipment_inventory || [];
    if (!gears) return b;
    for (const type of GEAR_TYPES) {
        const uid = gears[type];
        if (!uid) continue;
        const item = inv.find(i => i.uid === uid); // 持っていない装備は効果なし
        const master = item && DATA.EQUIPMENT_MASTER[item.masterId];
        if (!master) continue;
        const rarity = item.rarity || "common";
        const level = item.level || 1;
        const add = (t, v) => {
            if (["gold_up", "exp_up"].includes(t)) b[t] += (v - 1.0);
            else if (b[t] !== undefined) b[t] += v;
        };
        add(master.mainEffect.type, DATA.calculateEffectValue(master.mainEffect.type, master.mainEffect.value, level, rarity, true));
        for (const e of (item.subEffects || [])) {
            add(e.type, DATA.calculateEffectValue(e.type, e.value, level, rarity, false));
        }
    }
    return b;
}

// 付けている装備に経験値を足す（レベルアップ・25/50/75/100/125 でサブ効果）
function growEquippedGear(data, charId, finalExp, maxLevelMap) {
    const inv = (data.equipment_inventory || []).map(i => ({ ...i }));
    const gears = (data.equipped_gears || {})[charId];
    const expGains = [];
    if (!gears || finalExp <= 0) return { inv, expGains };
    for (const type of GEAR_TYPES) {
        const uid = gears[type];
        if (!uid) continue;
        const idx = inv.findIndex(i => i.uid === uid);
        if (idx === -1) continue;
        const item = inv[idx];
        if (!DATA.EQUIPMENT_MASTER[item.masterId]) continue;
        const maxLvl = maxLevelMap[item.rarity || "common"];
        if (!(item.level < maxLvl)) continue;
        const oldLevel = item.level;
        item.exp = (item.exp || 0) + finalExp;
        let req = item.level * 100;
        while (item.exp >= req && item.level < maxLvl) {
            item.exp -= req;
            item.level++;
            if (SUB_EFFECT_LEVELS.includes(item.level)) {
                item.subEffects = [...(item.subEffects || []), randomPick(DATA.SUB_EFFECT_POOL)];
            }
            req = item.level * 100;
        }
        if (item.level === maxLvl) item.exp = 0;
        expGains.push({ masterId: item.masterId, rarity: item.rarity || "common", oldLevel,
            level: item.level, exp: item.exp, subEffects: item.subEffects || [] });
    }
    return { inv, expGains };
}

function newGear(masterId, rarity, prefix) {
    return { uid: newUid(prefix), masterId, rarity, level: 1, exp: 0, subEffects: [randomPick(DATA.SUB_EFFECT_POOL)] };
}

// レベル版のドロップ（yaneuraou_level.js と同じ）
function levelDrops(cpuLevel, bonus) {
    const pool = ["head", "body", "shoes", "special"].flatMap(t => [11, 12, 13, 14, 15].map(n => `${t}_0${n}`));
    const M = 1 + (cpuLevel * cpuLevel / 100);
    const countOf = (pct) => Math.floor(pct / 100) + (rand() * 100 < (pct % 100) ? 1 : 0);
    const counts = { common: countOf(20 * M), uncommon: countOf(10 * M), epic: countOf(5 * M), legend: countOf(1 * M) };
    const extra = 1 + Math.round(bonus.extra_drop || 0);
    if (cpuLevel <= 10) counts.common += extra;
    else if (cpuLevel <= 30) counts.uncommon += extra;
    else if (cpuLevel <= 40) counts.epic += extra;
    else counts.legend += extra;
    const up = { common: "uncommon", uncommon: "epic", epic: "legend" };
    const drops = [];
    for (const [rarity, n] of Object.entries(counts)) {
        for (let i = 0; i < n; i++) {
            let r = rarity;
            if (bonus.rare_drop_up > 0 && rand() < bonus.rare_drop_up && up[r]) r = up[r];
            drops.push(newGear(randomPick(pool), r, "eq_"));
        }
    }
    return drops;
}

// オンライン限定装備のドロップ（main_online_player.js と同じ。毎局1個）
function onlineDrop() {
    const pool = [101, 102, 103, 104, 105, 106, 107, 108].map(n => `special_${n}`);
    const x = rand() * 100;
    const rarity = x < 10 ? "epic" : x < 30 ? "rare" : x < 60 ? "uncommon" : "common";
    return newGear(randomPick(pool), rarity, "on_eq_");
}

// ミッションの進み具合（mission_manager.js の updateMissionProgress と同じ）
function advanceMissions(missions, type, amount) {
    const m = { ...(missions || {}) };
    let changed = false;
    for (const def of DATA.GAME_MISSIONS) {
        if (def.type !== type) continue;
        const cur = { progress: 0, collected: false, ...(m[def.id] || {}) };
        if (cur.collected || cur.progress >= def.target) continue;
        cur.progress = Math.min(def.target, cur.progress + amount);
        m[def.id] = cur;
        changed = true;
    }
    return { missions: m, changed };
}

function cleanKifuRecord(rec, mode, result) {
    const r = rec && typeof rec === "object" ? rec : {};
    const kifu = Array.isArray(r.kifuData) ? r.kifuData.slice(0, 2000).map(x => String(x).slice(0, 200)) : [];
    return {
        date: new Date(),
        opponent: String(r.opponent || "").slice(0, 60),
        moves: Math.max(0, Math.min(2000, Number(r.moves) || 0)),
        result,
        mode: String(r.mode || mode).slice(0, 20),
        kifuData: kifu,
        createdAt: FieldValue.serverTimestamp()
    };
}

// =========================================================
// 1. 将棋の初期データ（新規登録・足りない項目の補い）
// =========================================================
exports.shogiEnsureProfile = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const name = typeof request.data?.name === "string" ? request.data.name.trim().slice(0, 8) : "";
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        if (!snap.exists) {
            const u = shogiDefaults({}, true);
            u.name = name || "新規ユーザー";
            u.createdAt = FieldValue.serverTimestamp();
            t.set(userRef(uid), u);
            return { created: true };
        }
        const u = shogiDefaults(snap.data(), false);
        if (Object.keys(u).length) t.update(userRef(uid), u);
        return { created: false, filled: Object.keys(u) };
    });
});

// =========================================================
// 2. ライフ：毎日の回復（日本時間で日付が変わったら3に戻す）
// =========================================================
exports.shogiCheckLife = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        if (!snap.exists) throw new HttpsError("not-found", "ユーザーがありません");
        const data = snap.data();
        const today = todayJst();
        if (data.life === undefined || data.last_life_date !== today) {
            t.update(userRef(uid), { life: MAX_LIFE, last_life_date: today });
            return { life: MAX_LIFE, recovered: true };
        }
        return { life: data.life, recovered: false };
    });
});

// 広告を見た時のライフ回復（+1。1日5回まで。広告を本当に見たかは確かめられないので回数で抑える）
exports.shogiRecoverLifeByAd = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        if (!snap.exists) throw new HttpsError("not-found", "ユーザーがありません");
        const data = snap.data();
        const counts = dailyCounts(data);
        if ((counts.ad_life || 0) >= DAILY_LIMITS.ad_life) return { success: false, reason: "DAILY_LIMIT" };
        const life = data.life !== undefined ? data.life : MAX_LIFE;
        if (life >= MAX_LIFE) return { success: false, reason: "FULL" };
        counts.ad_life = (counts.ad_life || 0) + 1;
        t.update(userRef(uid), { life: life + 1, shogiDaily: { date: todayJst(), counts } });
        return { success: true, life: life + 1 };
    });
});

// =========================================================
// 3. 対局の開始：ライフを使い（レベル版・オンライン。会員は使わない）、整理券を出す
// =========================================================
exports.shogiStartGame = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const mode = request.data?.mode;
    if (!MODES.includes(mode)) throw new HttpsError("invalid-argument", "対局の種類が正しくありません");
    let level = null;
    if (mode === "level") {
        level = Number(request.data?.level);
        if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) {
            throw new HttpsError("invalid-argument", "レベルが正しくありません");
        }
    }
    const usesLife = (mode === "level" || mode === "online");
    const sessionRef = db().collection("shogi_sessions").doc();
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        if (!snap.exists) throw new HttpsError("not-found", "ユーザーがありません");
        const data = snap.data();
        let life = data.life !== undefined ? data.life : MAX_LIFE;
        let firstConsumeToday = false;
        if (usesLife && !isPremiumActive(data)) {
            const today = todayJst();
            if (data.last_life_date !== today) life = MAX_LIFE;
            if (life <= 0) return { success: false, reason: "NO_LIFE", life: 0 };
            firstConsumeToday = (life === MAX_LIFE);
            life -= 1;
            t.update(userRef(uid), { life, last_life_date: today });
        }
        t.set(sessionRef, {
            uid, mode, level, used: false,
            createdAt: FieldValue.serverTimestamp(), createdAtMs: Date.now()
        });
        return { success: true, token: sessionRef.id, life, firstConsumeToday };
    });
});

// =========================================================
// 4. 対局の結果：勝敗・ゴールド・経験値・装備の成長・ドロップ・ミッションをサーバーで計算する
// =========================================================
exports.shogiFinishGame = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const d = request.data || {};
    const result = d.result;
    if (!["WIN", "LOSE", "DRAW"].includes(result)) throw new HttpsError("invalid-argument", "勝敗が正しくありません");
    if (typeof d.token !== "string" || !d.token) throw new HttpsError("invalid-argument", "整理券がありません");
    const charId = CHAR_IDS.includes(d.charId) ? d.charId : "default";
    const bonusExpIn = Math.max(0, Math.min(MAX_BONUS_EXP, Math.floor(Number(d.earnedBonusExp) || 0)));
    const spIn = Math.max(0, Math.min(MAX_SKILL_POINT, Math.floor(Number(d.skillPoint) || 0)));
    const sessionRef = db().collection("shogi_sessions").doc(d.token);

    return db().runTransaction(async (t) => {
        const [sSnap, uSnap] = await Promise.all([t.get(sessionRef), t.get(userRef(uid))]);
        if (!sSnap.exists || sSnap.get("uid") !== uid) throw new HttpsError("permission-denied", "整理券が正しくありません");
        if (!uSnap.exists) throw new HttpsError("not-found", "ユーザーがありません");
        const s = sSnap.data();
        if (s.used) throw new HttpsError("already-exists", "この対局の結果はもう保存されています");
        const age = Date.now() - (s.createdAtMs || 0);
        if (age > SESSION_TTL_MS) throw new HttpsError("deadline-exceeded", "整理券の期限が切れています");

        const data = uSnap.data();
        const mode = s.mode;
        const isWin = result === "WIN";
        const counts = dailyCounts(data);
        const limitKey = { level: "level", online: "online", cpu: "cpu" }[mode];
        let rewarded = age >= MIN_GAME_MS;
        let reason = rewarded ? null : "TOO_SHORT";
        if (rewarded && limitKey && (counts[limitKey] || 0) >= DAILY_LIMITS[limitKey]) { rewarded = false; reason = "DAILY_LIMIT"; }

        let gold = 0, exp = 0, drops = [], expGains = [];
        let inv = data.equipment_inventory || [];
        const bonus = equipmentBonuses(data, charId);

        if (rewarded && mode === "level") {
            const lv = s.level;
            exp = Math.floor((isWin ? lv * 100 : 30) * bonus.exp_up) + bonusExpIn;
            gold = Math.floor((isWin ? lv * 100 : 20) * bonus.gold_up);
            if (isWin && spIn > 0) {
                exp += Math.floor(spIn * bonus.economist_exp);
                gold += Math.floor(spIn * bonus.economist_gold);
            }
            const grown = growEquippedGear(data, charId, exp, { common: 25, uncommon: 50, rare: 75, epic: 100, legend: 125 });
            inv = grown.inv; expGains = grown.expGains;
            if (isWin) { drops = levelDrops(lv, bonus); inv = [...inv, ...drops]; }
        } else if (rewarded && mode === "online") {
            const base = isWin ? 5000 : (result === "LOSE" ? 2000 : 1000);
            exp = Math.floor(base * bonus.exp_up) + bonusExpIn;
            gold = Math.floor(base * bonus.gold_up);
            if (isWin && spIn > 0) {
                exp += Math.floor(spIn * bonus.economist_exp);
                gold += Math.floor(spIn * bonus.economist_gold);
            }
            const grown = growEquippedGear(data, charId, exp, { common: 25, uncommon: 50, rare: 75, epic: 100, legend: 125, special: 1 });
            inv = grown.inv; expGains = grown.expGains;
            drops = [onlineDrop()]; inv = [...inv, ...drops];
        } else if (rewarded && mode === "cpu") {
            gold = isWin ? 30 : 5;
        }

        const updates = {
            win: FieldValue.increment(result === "WIN" ? 1 : 0),
            lose: FieldValue.increment(result === "LOSE" ? 1 : 0),
            draw: FieldValue.increment(result === "DRAW" ? 1 : 0)
        };
        if (gold) updates.gold = FieldValue.increment(gold);
        if (inv !== (data.equipment_inventory || [])) updates.equipment_inventory = inv;
        // ミッション（1台で友達対戦は数えない。今までと同じ）
        if (mode !== "pvp_local" && rewarded) {
            let m = advanceMissions(data.missions, "play", 1);
            if (isWin) m = advanceMissions(m.missions, "win", 1);
            if (m.changed) updates.missions = m.missions;
        }
        if (rewarded && limitKey) {
            counts[limitKey] = (counts[limitKey] || 0) + 1;
            updates.shogiDaily = { date: todayJst(), counts };
        }
        t.update(userRef(uid), updates);
        t.set(userRef(uid).collection("games").doc(), cleanKifuRecord(d.record, mode, result));
        t.update(sessionRef, { used: true, result, finishedAt: FieldValue.serverTimestamp() });
        return { success: true, rewarded, reason, gold, exp, drops, expGains };
    });
});

// =========================================================
// 5. 戦法・手筋の記録（コレクションの回数とミッション）
// =========================================================
exports.shogiRecordPattern = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const kind = request.data?.kind;
    const id = request.data?.id;
    if (!["formation", "tesuji"].includes(kind)) throw new HttpsError("invalid-argument", "種類が正しくありません");
    if (typeof id !== "string" || !/^[A-Za-z0-9_\-]{1,40}$/.test(id)) throw new HttpsError("invalid-argument", "ID が正しくありません");
    const token = request.data?.token;
    if (typeof token !== "string" || !token) throw new HttpsError("invalid-argument", "整理券がありません");
    const sessionRef = db().collection("shogi_sessions").doc(token);
    return db().runTransaction(async (t) => {
        const [sSnap, uSnap] = await Promise.all([t.get(sessionRef), t.get(userRef(uid))]);
        if (!sSnap.exists || sSnap.get("uid") !== uid) throw new HttpsError("permission-denied", "整理券が正しくありません");
        if (Date.now() - (sSnap.get("createdAtMs") || 0) > SESSION_TTL_MS) return { success: false, reason: "EXPIRED" };
        const data = uSnap.data() || {};
        const counts = dailyCounts(data);
        if ((counts[kind] || 0) >= DAILY_LIMITS[kind]) return { success: false, reason: "DAILY_LIMIT" };
        counts[kind] = (counts[kind] || 0) + 1;
        const field = kind === "formation" ? "collection_formation" : "collection_tesuji";
        const updates = { [`${field}.${id}`]: FieldValue.increment(1), shogiDaily: { date: todayJst(), counts } };
        const m = advanceMissions(data.missions, id, 1);
        if (m.changed) updates.missions = m.missions;
        t.update(userRef(uid), updates);
        return { success: true };
    });
});

// =========================================================
// 6. ミッションの報酬（受け取り箱に入れる）／受け取り箱の報酬を受け取る
// =========================================================
exports.shogiClaimMission = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const missionId = request.data?.missionId;
    const def = DATA.GAME_MISSIONS.find(m => m.id === missionId);
    if (!def) throw new HttpsError("invalid-argument", "ミッションがありません");
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        const data = snap.data() || {};
        const missions = { ...(data.missions || {}) };
        const cur = missions[missionId];
        if (!cur || cur.progress < def.target || cur.collected) return { success: false, reason: "NOT_CLAIMABLE" };
        missions[missionId] = { ...cur, collected: true };
        let rewardName = def.rewardName || "アイテム";
        if (def.rewardType === "gold") rewardName = `${def.rewardValue} G`;
        else if (def.rewardType === "title") rewardName = `称号「${def.rewardName}」`;
        const mail = {
            id: newUid("mail_"),
            subject: `ミッション達成：${def.title}`,
            body: `ミッション「${def.title}」を達成しました！\n報酬を受け取ってください。\n\n内容：${def.desc}`,
            date: new Date(),
            reward: { type: def.rewardType, value: def.rewardValue, name: rewardName }
        };
        t.update(userRef(uid), { missions, mailbox: [...(data.mailbox || []), mail] });
        return { success: true };
    });
});

exports.shogiClaimMail = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const mailId = request.data?.mailId;
    if (typeof mailId !== "string") throw new HttpsError("invalid-argument", "メールの ID がありません");
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        const data = snap.data() || {};
        const mailbox = (data.mailbox || []).map(m => ({ ...m }));
        const idx = mailbox.findIndex(m => m.id === mailId);
        if (idx === -1) return { success: false, reason: "NOT_FOUND" };
        if (mailbox[idx].claimed) return { success: false, reason: "ALREADY_CLAIMED" };
        const reward = mailbox[idx].reward || {}; // 受け取り箱はサーバーだけが書くので、中身は信用できる
        const updates = {};
        if (reward.type === "gold") updates.gold = FieldValue.increment(Number(reward.value) || 0);
        else if (reward.type === "item" && !(data.inventory || []).includes(reward.value)) updates.inventory = FieldValue.arrayUnion(reward.value);
        else if (reward.type === "title" && !(data.titles || []).includes(reward.value)) updates.titles = FieldValue.arrayUnion(reward.value);
        mailbox[idx].claimed = true;
        updates.mailbox = mailbox;
        t.update(userRef(uid), updates);
        return { success: true, reward };
    });
});

// =========================================================
// 7. ショップ（ゴールドで買う）
// =========================================================
exports.shogiBuyItem = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const item = DATA.GAME_ITEMS.find(i => i.id === request.data?.itemId);
    if (!item || item.isIAP || !(item.price > 0)) throw new HttpsError("invalid-argument", "このアイテムは買えません");
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        const data = snap.data() || {};
        if ((data.inventory || []).includes(item.id)) return { success: false, reason: "ALREADY_OWNED" };
        if ((data.gold || 0) < item.price) return { success: false, reason: "NOT_ENOUGH_GOLD" };
        t.update(userRef(uid), { gold: FieldValue.increment(-item.price), inventory: FieldValue.arrayUnion(item.id) });
        return { success: true, price: item.price };
    });
});

// =========================================================
// 8. 装備の強化・進化（enhance.html と同じ計算。費用もサーバーで計算する）
// =========================================================
function equippedUidsOf(data) {
    const s = new Set();
    for (const g of Object.values(data.equipped_gears || {})) for (const uid of Object.values(g || {})) if (uid) s.add(uid);
    return s;
}
function gainExpOf(m) { return RARITY_DATA[m.rarity || "common"].baseExp + Math.floor(((m.level || 1) * 100 + (m.exp || 0)) * 0.5); }

exports.shogiEnhance = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const baseUid = request.data?.baseUid;
    const materialUids = request.data?.materialUids;
    if (typeof baseUid !== "string" || !Array.isArray(materialUids) || materialUids.length === 0 || materialUids.length > 50) {
        throw new HttpsError("invalid-argument", "素材の指定が正しくありません");
    }
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        const data = snap.data() || {};
        let inv = (data.equipment_inventory || []).map(i => ({ ...i }));
        const base = inv.find(i => i.uid === baseUid);
        if (!base) return { success: false, reason: "NO_BASE" };
        const equipped = equippedUidsOf(data);
        const mats = [...new Set(materialUids)].map(id => inv.find(i => i.uid === id));
        if (mats.some(m => !m || m.uid === baseUid || equipped.has(m.uid))) return { success: false, reason: "BAD_MATERIAL" };
        if (mats.some(m => m.masterId === base.masterId && m.rarity === base.rarity)) return { success: false, reason: "EVOLVE_MATERIAL" };
        const cost = mats.reduce((sum, m) => sum + gainExpOf(m), 0);
        if ((data.gold || 0) < cost) return { success: false, reason: "NOT_ENOUGH_GOLD", cost };
        const r = RARITY_DATA[base.rarity || "common"];
        inv = inv.filter(i => !materialUids.includes(i.uid));
        const b = inv.find(i => i.uid === baseUid);
        b.exp = (b.exp || 0) + cost;
        let req = b.level * 100;
        while (b.exp >= req && b.level < r.max) {
            b.exp -= req;
            b.level++;
            if (SUB_EFFECT_LEVELS.includes(b.level)) b.subEffects = [...(b.subEffects || []), randomPick(DATA.SUB_EFFECT_POOL)];
            req = b.level * 100;
        }
        if (b.level >= r.max) { b.level = r.max; b.exp = 0; }
        t.update(userRef(uid), { equipment_inventory: inv, gold: FieldValue.increment(-cost) });
        return { success: true, cost, item: b };
    });
});

exports.shogiEvolve = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const { baseUid, materialUid } = request.data || {};
    if (typeof baseUid !== "string" || typeof materialUid !== "string" || baseUid === materialUid) {
        throw new HttpsError("invalid-argument", "素材の指定が正しくありません");
    }
    return db().runTransaction(async (t) => {
        const snap = await t.get(userRef(uid));
        const data = snap.data() || {};
        let inv = (data.equipment_inventory || []).map(i => ({ ...i }));
        const base = inv.find(i => i.uid === baseUid);
        const mat = inv.find(i => i.uid === materialUid);
        if (!base || !mat || equippedUidsOf(data).has(materialUid)) return { success: false, reason: "BAD_MATERIAL" };
        if (mat.masterId !== base.masterId || mat.rarity !== base.rarity) return { success: false, reason: "NOT_SAME" };
        const next = RARITY_DATA[base.rarity || "common"].next;
        if (!next) return { success: false, reason: "MAX_RARITY" };
        const cost = RARITY_DATA[next].baseExp;
        if ((data.gold || 0) < cost) return { success: false, reason: "NOT_ENOUGH_GOLD", cost };
        inv = inv.filter(i => i.uid !== materialUid);
        inv.find(i => i.uid === baseUid).rarity = next;
        t.update(userRef(uid), { equipment_inventory: inv, gold: FieldValue.increment(-cost) });
        return { success: true, cost, rarity: next };
    });
});

// =========================================================
// 9. 有料会員（ゴールド会員証。StoreKit 2 のサブスク）をサーバーで確かめる
// =========================================================
// アプリ（StoreKitPlugin）は、今有効な購入の「Apple が署名した購入情報（JWS）」を送る。
// ここで、署名が Apple のルート証明書（certs/AppleRootCA-G3.cer。apple.com から取得、
// SHA-256 指紋 63:34:3A:BF:…:91:79）につながるか・中身が将棋の会員証で期限内かを確かめてから書く。
const PREMIUM_BUNDLE_ID = "com.shioyasoft.shogi";
const PREMIUM_PRODUCT_IDS = ["kissa.shioya.premium.1month"];
const APPLE_ROOT_G3 = new crypto.X509Certificate(fs.readFileSync(path.join(__dirname, "certs", "AppleRootCA-G3.cer")));
// Apple の決まりの OID（葉：App Store の購入の署名用、中間：Apple WWDR）
const OID_LEAF = Buffer.from("060a2a864886f76364060b01", "hex");      // 1.2.840.113635.100.6.11.1
const OID_INTERMEDIATE = Buffer.from("060a2a864886f76364060201", "hex"); // 1.2.840.113635.100.6.2.1

function b64urlDecode(s) { return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64"); }

function verifyAppleJws(jws) {
    const parts = String(jws).split(".");
    if (parts.length !== 3) throw new Error("形が違う");
    const header = JSON.parse(b64urlDecode(parts[0]).toString("utf8"));
    if (header.alg !== "ES256" || !Array.isArray(header.x5c) || header.x5c.length < 3) throw new Error("ヘッダーが違う");
    const [leaf, inter, root] = header.x5c.slice(0, 3).map(c => new crypto.X509Certificate(Buffer.from(c, "base64")));
    if (!root.raw.equals(APPLE_ROOT_G3.raw)) throw new Error("ルート証明書が Apple のものではない");
    if (!inter.verify(root.publicKey) || !leaf.verify(inter.publicKey)) throw new Error("証明書のつながりが正しくない");
    if (!leaf.raw.includes(OID_LEAF) || !inter.raw.includes(OID_INTERMEDIATE)) throw new Error("App Store の署名用の証明書ではない");
    const now = Date.now();
    for (const c of [leaf, inter]) {
        if (Date.parse(c.validFrom) > now || Date.parse(c.validTo) < now) throw new Error("証明書の期限外");
    }
    const ok = crypto.verify("sha256", Buffer.from(`${parts[0]}.${parts[1]}`), { key: leaf.publicKey, dsaEncoding: "ieee-p1363" }, b64urlDecode(parts[2]));
    if (!ok) throw new Error("署名が正しくない");
    return JSON.parse(b64urlDecode(parts[1]).toString("utf8"));
}

exports.shogiSyncPremium = onCall({ region: REGION }, async (request) => {
    const uid = requireUid(request);
    const jws = request.data?.jws;
    // 購入情報が無い＝今は会員でない（アプリが「有効な購入なし」と言っている）
    if (!jws) {
        const snap = await userRef(uid).get();
        const data = snap.data() || {};
        if (data.isPremium === true || data.premiumExpiresAt) {
            await userRef(uid).update({ isPremium: false, premiumExpiresAt: FieldValue.delete() });
        }
        return { success: true, active: false };
    }
    let tx;
    try {
        tx = verifyAppleJws(jws);
    } catch (e) {
        console.warn("shogiSyncPremium: 署名の確認に失敗", uid, e.message);
        throw new HttpsError("permission-denied", "購入情報を確かめられませんでした");
    }
    if (tx.bundleId !== PREMIUM_BUNDLE_ID || !PREMIUM_PRODUCT_IDS.includes(tx.productId)) {
        throw new HttpsError("permission-denied", "この購入情報は会員証ではありません");
    }
    const expiresMs = Number(tx.expiresDate) || 0;
    const active = !tx.revocationDate && expiresMs > Date.now();
    // 同じ購入を別のアカウントで使い回せないように、最初に使ったアカウントを覚える
    const ownerRef = db().collection("shogi_premium_owners").doc(String(tx.originalTransactionId));
    return db().runTransaction(async (t) => {
        const owner = await t.get(ownerRef);
        if (owner.exists && owner.get("uid") !== uid) {
            throw new HttpsError("permission-denied", "この購入は別のアカウントで使われています");
        }
        if (!owner.exists) t.set(ownerRef, { uid, productId: tx.productId, environment: tx.environment || null, createdAt: FieldValue.serverTimestamp() });
        t.update(userRef(uid), active
            ? { isPremium: true, premiumExpiresAt: Timestamp.fromMillis(expiresMs) }
            : { isPremium: false, premiumExpiresAt: FieldValue.delete() });
        return { success: true, active, expiresAt: active ? expiresMs : null, environment: tx.environment || null };
    });
});

// 試験用に中身を出す（数え上げられない項目なので、Functions としては公開されない）
Object.defineProperty(exports, "_test", { enumerable: false, value: { DATA, equipmentBonuses, growEquippedGear, levelDrops, onlineDrop, advanceMissions, shogiDefaults, gainExpOf, RARITY_DATA, verifyAppleJws } });
