# shogi_data（しおや将棋の表の写し）

`shogi.js` が vm で読む、しおや将棋（MakiShioya/shioya_shogi_online）の `public/script/` のファイルの写し。

- `items.js`：ショップの値段（GAME_ITEMS）・初期アイテム（DEFAULT_ITEM_IDS）
- `missions.js`：ミッション（GAME_MISSIONS）
- `equipments.js`：装備のマスター・サブ効果・効果の計算（EQUIPMENT_MASTER・SUB_EFFECT_POOL・calculateEffectValue）

**将棋側でこれらを変えたら、ここにも写し直して Functions を公開し直す。**

```bash
for f in items.js missions.js equipments.js; do cp "/Users/makishioya/Desktop/しおや将棋/public/script/$f" functions/shogi_data/; done
firebase deploy --only functions --project shioya-shogi
```

対局の報酬の式（レベル版・オンライン・CPU）、ドロップ、強化の費用は `shogi.js` の中に書いてある。
将棋側の yaneuraou_level.js・main_online_player.js・main.js・enhance.html の式を変えたら、shogi.js も直す。
