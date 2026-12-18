// script/missions.js

/**
 * ミッション定義データ
 * id: ユニークなID（他のミッションと被らないようにする）
 * category: ミッション画面でのタブ分け（'battle'=対局, 'title'=称号, 'other'=その他）
 * title: ミッションのタイトル（表示用）
 * desc: ミッションの達成条件（表示用）
 * type: プログラム側でカウントを増やすためのキー（戦法IDや手筋ID、'win', 'play' など）
 * target: 達成に必要な回数
 * rewardType: 報酬の種類（'gold', 'item', 'title' など）
 * rewardValue: 報酬の実際の値（付与するゴールド量、アイテムID、称号名など）
 * rewardName: 画面に表示する報酬の名前
 */

const GAME_MISSIONS = [
  // ==========================================
  // ▼▼▼ 対局ミッション（category: "battle"） ▼▼▼
  // ==========================================
  {
    id: "mission_play_1",
    category: "battle",
    title: "初陣",
    desc: "対局を1回行う（勝敗問わず）",
    type: "play",
    target: 1,
    rewardType: "gold",
    rewardValue: 50
  },
  {
    id: "mission_win_1",
    category: "battle",
    title: "初勝利",
    desc: "対局で1回勝利する",
    type: "win",
    target: 1,
    rewardType: "gold",
    rewardValue: 100
  },
  {
    id: "mission_win_10",
    category: "battle",
    title: "十段への道",
    desc: "対局で累計10回勝利する",
    type: "win",
    target: 10,
    rewardType: "gold",
    rewardValue: 500
  },

  // ==========================================
  // ▼▼▼ 称号ミッション（category: "title"） ▼▼▼
  // ==========================================
  
  // --- 戦法・囲い ---
  {
    id: "title_mino_10",
    category: "title", 
    title: "美濃の守護神",
    desc: "美濃囲いを累計10回発動させる",
    type: "MINO", // formations.jsの f.id と一致
    target: 10,
    rewardType: "title",
    rewardValue: "美濃の守護神",
    rewardName: "美濃の守護神"
  },
  {
    id: "title_yagura_10",
    category: "title", 
    title: "矢倉の達人",
    desc: "矢倉囲いを累計10回発動させる",
    type: "YAGURA", // formations.jsの f.id と一致
    target: 10,
    rewardType: "title",
    rewardValue: "矢倉の達人",
    rewardName: "矢倉の達人"
  },
  {
    id: "title_anaguma_10",
    category: "title", 
    title: "絶対防壁",
    desc: "穴熊囲い（または居飛車穴熊）を累計10回発動させる",
    type: "ANAGUMA", // formations.jsの f.id と一致
    target: 10,
    rewardType: "title",
    rewardValue: "絶対防壁",
    rewardName: "絶対防壁"
  },
  {
    id: "title_naka_10",
    category: "title", 
    title: "盤上の支配者",
    desc: "中飛車を累計10回発動させる",
    type: "NAKA", // formations.jsの f.id と一致
    target: 10,
    rewardType: "title",
    rewardValue: "盤上の支配者",
    rewardName: "盤上の支配者"
  },

  // --- 手筋 ---
  {
    id: "title_fundoshi_5",
    category: "title", 
    title: "両取りの悪魔",
    desc: "手筋「ふんどしの桂」を5回決める",
    type: "FUNDOSHI", // checkTesuji内で指定した id と一致
    target: 5,
    rewardType: "title",
    rewardValue: "両取りの悪魔",
    rewardName: "両取りの悪魔"
  },
  {
    id: "title_haragin_5",
    category: "title", 
    title: "腹銀の暗殺者",
    desc: "手筋「腹銀」を5回決める",
    type: "HARAGIN", // checkTesuji内で指定した id と一致
    target: 5,
    rewardType: "title",
    rewardValue: "腹銀の暗殺者",
    rewardName: "腹銀の暗殺者"
  },
  {
    id: "title_tarefu_5",
    category: "title", 
    title: "垂れ歩の魔術師",
    desc: "手筋「垂れ歩」を5回決める",
    type: "TAREFU", // checkTesuji内で指定した id と一致
    target: 5,
    rewardType: "title",
    rewardValue: "垂れ歩の魔術師",
    rewardName: "垂れ歩の魔術師"
  },

  // ==========================================
  // ▼▼▼ その他ミッション（category: "other"） ▼▼▼
  // ==========================================
  {
    id: "mission_analysis_first",
    category: "other",
    title: "研究者",
    desc: "解析機能を初めて使う",
    type: "use_analysis",
    target: 1,
    rewardType: "item", 
    rewardValue: "board_isi",
    rewardName: "大理石の将棋盤" 
  }
];
