// script/equipments.js
// 装備品のマスターデータ

const EQUIPMENT_MASTER = {
    // ぼうし (head)
    "head_001": {
        id: "head_001",
        name: "テスト用のぼうし",
        type: "head",
        description: "将棋を始めたばかりの人が被る帽子。少しだけ考える時間が増える。",
        icon: "script/image/equip/head_001.png",
        mainEffect: { type: "time_up", value: 30 }
    },
    "head_011": {
        id: "head_011", name: "黒いニット帽", type: "head",
        description: "こみやがいつもかぶっているぼうし。",
        icon: "script/image/equip/head_011.png",
        mainEffect: { type: "time_up", value: 60 }
    },
    "head_012": {
        id: "head_012", name: "マップピンのキャップ", type: "head",
        description: "しおやがいつもかぶっているぼうし。",
        icon: "script/image/equip/head_012.png",
        mainEffect: { type: "fisher_time", value: 2 }
    },
    "head_013": {
        id: "head_013", name: "車掌のぼうし", type: "head",
        description: "キャラAが仕事でかぶっているぼうし。",
        icon: "script/image/equip/head_013.png",
        mainEffect: { type: "initial_sp", value: 50 }
    },
    "head_014": {
        id: "head_014", name: "白いニット帽", type: "head",
        description: "町田がいつもかぶっているぼうし。",
        icon: "script/image/equip/head_014.png",
        mainEffect: { type: "economist_exp", value: 2 }
    },
    "head_015": {
        id: "head_015", name: "パイロットキャップ", type: "head",
        description: "耳が冷えない、もこもこの帽子。",
        icon: "script/image/equip/head_015.png",
        mainEffect: { type: "economist_gold", value: 2 }
    },

    // ふく (body)
    "body_001": {
        id: "body_001",
        name: "テスト用のふく",
        type: "body",
        description: "動きやすい服。経験値が少し多くもらえる。",
        icon: "script/image/equip/body_001.png",
        mainEffect: { type: "exp_up", value: 1.1 }
    },
    "body_011": {
        id: "body_011", name: "黒いカーディガン", type: "body",
        description: "こみやがいつも着ているふく。",
        icon: "script/image/equip/body_011.png",
        mainEffect: { type: "time_up", value: 60 }
    },
    "body_012": {
        id: "body_012", name: "橙色のパーカー", type: "body",
        description: "しおやがいつも着ているふく。",
        icon: "script/image/equip/body_012.png",
        mainEffect: { type: "fisher_time", value: 2 }
    },
    "body_013": {
        id: "body_013", name: "車掌のふく", type: "body",
        description: "キャラAが仕事で着ているふく。",
        icon: "script/image/equip/body_013.png",
        mainEffect: { type: "initial_sp", value: 50 }
    },
    "body_014": {
        id: "body_014", name: "白いカーディガン", type: "body",
        description: "町田がいつも着ているふく。",
        icon: "script/image/equip/body_014.png",
        mainEffect: { type: "exp_up", value: 1.2 }
    },
    "body_015": {
        id: "body_015", name: "黒いコート", type: "body",
        description: "とてもあたたかいコート。",
        icon: "script/image/equip/body_015.png",
        mainEffect: { type: "gold_up", value: 1.2 }
    },

    // くつ (shoes)
    "shoes_001": {
        id: "shoes_001",
        name: "テスト用のくつ",
        type: "shoes",
        description: "足が速くなる靴。対局開始時に少しゲージが貯まっている。",
        icon: "script/image/equip/shoes_001.png",
        mainEffect: { type: "initial_sp", value: 50 }
    },
    "shoes_011": {
        id: "shoes_011", name: "緑色のくつ", type: "shoes",
        description: "こみやがいつも履いているくつ。",
        icon: "script/image/equip/shoes_011.png",
        mainEffect: { type: "time_up", value: 60 }
    },
    "shoes_012": {
        id: "shoes_012", name: "灰色のくつ", type: "shoes",
        description: "しおやがいつも履いているくつ。",
        icon: "script/image/equip/shoes_012.png",
        mainEffect: { type: "fisher_time", value: 2 }
    },
    "shoes_013": {
        id: "shoes_013", name: "かわぐつ", type: "shoes",
        description: "キャラAが仕事で履いているくつ。",
        icon: "script/image/equip/shoes_013.png",
        mainEffect: { type: "initial_sp", value: 50 }
    },
    "shoes_014": {
        id: "shoes_014", name: "橙色のくつ", type: "shoes",
        description: "町田がいつも履いているくつ。",
        icon: "script/image/equip/shoes_014.png",
        mainEffect: { type: "extra_drop", value: 1 }
    },
    "shoes_015": {
        id: "shoes_015", name: "スノーブーツ", type: "shoes",
        description: "雪の上を歩くときに必須のくつ。",
        icon: "script/image/equip/shoes_015.png",
        mainEffect: { type: "rare_drop_up", value: 0.1 }
    },

    // とくしゅ (special)
    "special_001": {
        id: "special_001",
        name: "テスト用のネックレス",
        type: "special",
        description: "金運を呼ぶ縁起物。獲得ゴールドが増える。",
        icon: "script/image/equip/special_001.png",
        mainEffect: { type: "gold_up", value: 1.2 }
    },
    "special_011": {
        id: "special_011", name: "金メダル", type: "special",
        description: "100均に売っているような、素朴な金メダル。",
        icon: "script/image/equip/special_011.png",
        mainEffect: { type: "gain_sp_G", value: 10 }
    },
    "special_012": {
        id: "special_012", name: "銀メダル", type: "special",
        description: "100均に売っているような、素朴な銀メダル。",
        icon: "script/image/equip/special_012.png",
        mainEffect: { type: "gain_sp_S", value: 5 }
    },
    "special_013": {
        id: "special_013", name: "銅メダル", type: "special",
        description: "100均に売っているような、素朴な銅メダル。",
        icon: "script/image/equip/special_013.png",
        mainEffect: { type: "gain_sp_N", value: 10 }
    },
    "special_014": {
        id: "special_014", name: "チョコレート", type: "special",
        description: "たべたら頭がよく回る、あまいチョコレート。",
        icon: "script/image/equip/special_014.png",
        mainEffect: { type: "time_up", value: 60 }
    },
    "special_015": {
        id: "special_015", name: "お茶", type: "special",
        description: "集中しているときに忘れがちな水分補給。",
        icon: "script/image/equip/special_015.png",
        mainEffect: { type: "fisher_time", value: 2 }
    },

    // --- スペシャル装備枠 ---
    "head_special_001": {
        id: "head_special_001",
        name: "しおや将棋のぼうし",
        type: "head",
        description: "【スペシャル装備】しおや将棋の帽子。スペシャル装備は1キャラにつき1つしか装備できない。",
        icon: "script/image/komiya_icon.png", 
        mainEffect: { type: "none", value: 0 } 
    },
    "body_special_001": {
        id: "body_special_001",
        name: "しおや将棋のふく",
        type: "body",
        description: "【スペシャル装備】しおや将棋の服。スペシャル装備は1キャラにつき1つしか装備できない。",
        icon: "script/image/komiya_icon.png", 
        mainEffect: { type: "none", value: 0 }
    },
    "shoes_special_001": {
        id: "shoes_special_001",
        name: "しおや将棋のくつ",
        type: "shoes",
        description: "【スペシャル装備】しおや将棋の靴。スペシャル装備は1キャラにつき1つしか装備できない。",
        icon: "script/image/komiya_icon.png", 
        mainEffect: { type: "none", value: 0 }
    },
    "special_special_001": {
        id: "special_special_001",
        name: "しおや将棋のほん",
        type: "special",
        description: "【スペシャル装備】しおや将棋の奥義が書かれているとされる本。スペシャル装備は1キャラにつき1つしか装備できない。",
        icon: "script/image/komiya_icon.png", 
        mainEffect: { type: "none", value: 0 }
    },

    // --- オンライン対戦限定ドロップ ---
    "special_101": {
        id: "special_101", name: "歩のストラップ", type: "special",
        description: "木製の小さな歩のストラップ。",
        icon: "script/image/equip/special_101.png", // 仮アイコンパス
        mainEffect: { type: "gain_time_P", value: 1 }
    },
    "special_102": {
        id: "special_102", name: "香車のストラップ", type: "special",
        description: "木製の小さな香車のストラップ。",
        icon: "script/image/equip/special_102.png",
        mainEffect: { type: "gain_time_L", value: 10 }
    },
    "special_103": {
        id: "special_103", name: "桂馬のストラップ", type: "special",
        description: "木製の小さな桂馬のストラップ。",
        icon: "script/image/equip/special_103.png",
        mainEffect: { type: "gain_time_N", value: 5 }
    },
    "special_104": {
        id: "special_104", name: "銀将のストラップ", type: "special",
        description: "木製の小さな銀のストラップ。",
        icon: "script/image/equip/special_104.png",
        mainEffect: { type: "gain_time_S", value: 2 }
    },
    "special_105": {
        id: "special_105", name: "金将のストラップ", type: "special",
        description: "木製の小さな金のストラップ。",
        icon: "script/image/equip/special_105.png",
        mainEffect: { type: "gain_time_G", value: 5 }
    },
    "special_106": {
        id: "special_106", name: "角行のストラップ", type: "special",
        description: "木製の小さな角のストラップ。",
        icon: "script/image/equip/special_106.png",
        mainEffect: { type: "gain_time_B", value: 3 }
    },
    "special_107": {
        id: "special_107", name: "飛車のストラップ", type: "special",
        description: "木製の小さな飛車のストラップ。",
        icon: "script/image/equip/special_107.png",
        mainEffect: { type: "gain_time_R", value: 3 }
    },
    "special_108": {
        id: "special_108", name: "王将のストラップ", type: "special",
        description: "木製の小さな王将のストラップ。",
        icon: "script/image/equip/special_108.png",
        mainEffect: { type: "gain_time_K", value: 3 }
    },
};

// サブ効果（レベルアップで解放される効果）の抽選プール
const SUB_EFFECT_POOL = [
    // --- 基礎ステータス系 ---
    { type: "time_up", value: 6, name: "持ち時間+20秒" },
    { type: "time_up", value: 8, name: "持ち時間+25秒" },
    { type: "time_up", value: 10, name: "持ち時間+30秒" },
    { type: "initial_sp", value: 10, name: "初期SP+15" },
    { type: "initial_sp", value: 20, name: "初期SP+20" },
     { type: "initial_sp", value: 20, name: "初期SP+25" },
    { type: "sp_rate_up", value: 1.02, name: "SP獲得量+6%" },
    { type: "sp_rate_up", value: 1.02, name: "SP獲得量+8%" },
    { type: "sp_rate_up", value: 1.05, name: "SP獲得量+10%" },
    
    // --- 報酬・ドロップ系 ---
    { type: "exp_up", value: 1.06, name: "獲得経験値+6%" },
    { type: "exp_up", value: 1.08, name: "獲得経験値+8%" },
    { type: "exp_up", value: 1.1, name: "獲得経験値+10%" },
    { type: "gold_up", value: 1.06, name: "獲得ゴールド+6%" },
    { type: "gold_up", value: 1.08, name: "獲得ゴールド+8%" },
    { type: "gold_up", value: 1.1, name: "獲得ゴールド+10%" },
    { type: "rare_drop_up", value: 0.03, name: "ドロップ昇格率+5%" },
    { type: "rare_drop_up", value: 0.05, name: "ドロップ昇格率+10%" },

    // --- 特殊能力系 ---
    { type: "skill_cost_down", value: 0.03, name: "必殺技コスト-3%" },
    { type: "skill_cost_down", value: 0.04, name: "必殺技コスト-4%" },
    { type: "skill_cost_down", value: 0.05, name: "必殺技コスト-5%" },
    { type: "fisher_sp", value: 1, name: "毎ターンSP+1" },
    { type: "fisher_time", value: 1, name: "毎ターン持ち時間+1秒" },
    { type: "counter_sp", value: 30, name: "被スキル時SP+30" },
    { type: "counter_sp", value: 40, name: "被スキル時SP+40" },
    { type: "counter_sp", value: 50, name: "被スキル時SP+50" },
    { type: "counter_time", value: 30, name: "被スキル時持ち時間+30秒" },
    { type: "counter_time", value: 40, name: "被スキル時持ち時間+40秒" },
    { type: "counter_time", value: 50, name: "被スキル時持ち時間+50秒" },

    // --- エコノミスト系（微量） ---
    { type: "economist_exp", value: 0.6, name: "残SPのEXP変換+60%" },
    { type: "economist_exp", value: 0.8, name: "残SPのEXP変換+80%" },
    { type: "economist_exp", value: 1, name: "残SPのEXP変換+100%" },
    { type: "economist_gold", value: 0.6, name: "残SPのGold変換+60%" },
    { type: "economist_gold", value: 0.8, name: "残SPのGold変換+80%" },
    { type: "economist_gold", value: 1, name: "残SPのGold変換+100%" },

    // --- 駒ゲイン系（厳選用） ---
    { type: "gain_exp_P", value: 5, name: "歩ゲイン(EXP)+5" },
    { type: "gain_exp_L", value: 50, name: "香ゲイン(EXP)+50" },
    { type: "gain_exp_N", value: 25, name: "桂ゲイン(EXP)+25" },
    { type: "gain_exp_S", value: 10, name: "銀ゲイン(EXP)+10" },
    { type: "gain_exp_G", value: 25, name: "金ゲイン(EXP)+25" },
    { type: "gain_exp_B", value: 15, name: "角ゲイン(EXP)+15" },
    { type: "gain_exp_R", value: 15, name: "飛ゲイン(EXP)+15" },
    { type: "gain_exp_K", value: 15, name: "玉ゲイン(EXP)+15" },

    { type: "gain_time_P", value: 1, name: "歩ゲイン(時間)+1秒" },
    { type: "gain_time_L", value: 5, name: "香ゲイン(時間)+5秒" },
    { type: "gain_time_N", value: 3, name: "桂ゲイン(時間)+3秒" },
    { type: "gain_time_S", value: 1, name: "銀ゲイン(時間)+1秒" },
    { type: "gain_time_G", value: 3, name: "金ゲイン(時間)+3秒" },
    { type: "gain_time_B", value: 2, name: "角ゲイン(時間)+2秒" },
    { type: "gain_time_R", value: 2, name: "飛ゲイン(時間)+2秒" },
    { type: "gain_time_K", value: 2, name: "角ゲイン(時間)+2秒" },

    { type: "gain_sp_P", value: 1, name: "歩ゲイン(SP)+1" },
    { type: "gain_sp_L", value: 10, name: "香ゲイン(SP)+10" },
    { type: "gain_sp_N", value: 5, name: "桂ゲイン(SP)+5" },
    { type: "gain_sp_S", value: 2, name: "銀ゲイン(SP)+2" },
    { type: "gain_sp_G", value: 5, name: "金ゲイン(SP)+5" },
    { type: "gain_sp_B", value: 3, name: "角ゲイン(SP)+3" },
    { type: "gain_sp_R", value: 3, name: "飛ゲイン(SP)+3" },
    { type: "gain_sp_K", value: 3, name: "玉ゲイン(SP)+3" }
];


// ▼▼▼ 追加：効果の英語名を、見やすい日本語のテキストに変換する関数 ▼▼▼
function formatMainEffect(type, value) {
    const nameMap = {
        "time_up": "持ち時間",
        "initial_sp": "初期SP",
        "sp_rate_up": "SP獲得量",
        "gold_up": "獲得ゴールド",
        "exp_up": "獲得経験値",
        "rare_drop_up": "ドロップ昇格率",
        "extra_drop": "確定ドロップ",
        "skill_cost_down": "必殺技コスト",
        "fisher_sp": "毎ターンSP",
        "fisher_time": "毎ターン持ち時間",
        "counter_sp": "被スキル時SP",
        "counter_time": "被スキル時持ち時間",
        "economist_exp": "残SPのEXP変換",
        "economist_gold": "残SPのGold変換",
        "gain_exp_P": "歩ゲイン(EXP)",
        "gain_exp_L": "香ゲイン(EXP)",
        "gain_exp_N": "桂ゲイン(EXP)",
        "gain_exp_S": "銀ゲイン(EXP)",
        "gain_exp_G": "金ゲイン(EXP)",
        "gain_exp_B": "角ゲイン(EXP)",
        "gain_exp_R": "飛車ゲイン(EXP)",
        "gain_exp_K": "玉ゲイン(EXP)",
        "gain_time_P": "歩ゲイン(時間)",
        "gain_time_L": "香ゲイン(時間)",
        "gain_time_N": "桂ゲイン(時間)",
        "gain_time_S": "銀ゲイン(時間)",
        "gain_time_G": "金ゲイン(時間)",
        "gain_time_B": "角ゲイン(時間)",
        "gain_time_R": "飛車ゲイン(時間)",
        "gain_time_K": "玉ゲイン(時間)",
        "gain_sp_P": "歩ゲイン(SP)",
        "gain_sp_L": "香ゲイン(SP)",
        "gain_sp_N": "桂ゲイン(SP)",
        "gain_sp_S": "銀ゲイン(SP)",
        "gain_sp_G": "金ゲイン(SP)",
        "gain_sp_B": "角ゲイン(SP)",
        "gain_sp_R": "飛車ゲイン(SP)",
        "gain_sp_K": "玉ゲイン(SP)"
    };

    const name = nameMap[type] || type;

    // 種類に応じて「パーセント表記」や「秒」などの単位を綺麗につける
    if (["gold_up", "exp_up", "sp_rate_up"].includes(type)) {
        return `${name} +${Math.round((value - 1) * 100)}%`;
    } else if (["rare_drop_up", "economist_exp", "economist_gold"].includes(type)) {
        return `${name} +${Math.round(value * 100)}%`;
    } else if (type === "skill_cost_down") {
        return `${name} -${Math.round(value * 100)}%`; // コストはマイナス表記
    } else if (type === "extra_drop") {
        return `${name} +${value}枠`;
    } else {
        // 通常の数値加算
        let unit = "";
        if (type.includes("time")) unit = "秒";
        return `${name} +${value}${unit}`;
    }
}
// ▲▲▲ ここまで ▲▲▲

// ▼▼▼ 追加：レベルとレアリティによる実数値の計算関数 ▼▼▼
function calculateEffectValue(type, baseValue, level, rarity, isMain) {
    const rarityMultipliers = {
        "common": 0.6,
        "uncommon": 0.7,
        "rare": 0.8,
        "epic": 0.9,
        "legend": 1.0,
        "special": 1.0 // スペシャルは補正なし(1.0)
    };
    
    const rMult = rarityMultipliers[rarity] || 0.6;
    const lMult = isMain ? (1 + level * 0.01) : 1.0; // サブ効果はレベル倍率なし

    // ① 倍率系（1.0基準）の特殊処理
    const isRatioEffect = ["sp_rate_up", "gold_up", "exp_up"].includes(type);
    let actualBase = isRatioEffect ? (baseValue - 1.0) : baseValue;

    // ② 基本計算
    let finalValue = actualBase * lMult * rMult;

    // ③ 端数処理（効果の性質に応じて丸める）
    const floatEffects = ["skill_cost_down", "rare_drop_up", "economist_exp", "economist_gold", "sp_rate_up", "gold_up", "exp_up"];
    
    if (floatEffects.includes(type)) {
        // 確率や倍率系は、キリを良くするため小数第3位で丸める (例: 0.125)
        finalValue = Math.round(finalValue * 1000) / 1000;
    } else {
        // 時間、SP、ドロップ枠などは整数に丸める
        finalValue = Math.round(finalValue);
        // ドロップ枠などが 0 になって無意味になるのを防ぐため、最低でも1は保証する（任意）
        if (type === "extra_drop" && finalValue < 1 && actualBase > 0) finalValue = 1;
    }

    // 倍率系の場合は 1.0 を足し直して返す
    return isRatioEffect ? (1.0 + finalValue) : finalValue;
}
// ▲▲▲ ここまで ▲▲▲
