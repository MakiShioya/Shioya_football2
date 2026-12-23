// player_flags.js：国旗を付ける選手（日本にルーツがあり、今は別の国の代表に入っている選手。2026-12-23 塩谷さん）。
// 選手辞書（public/japanese_players.json）の "flag"（国旗）と "nat"（英語の国名）が元。日本代表を選んだら、この2つを消すだけで普通の選手に戻る。
// 名前（full）は記録・住所・お気に入りの目印なので、国旗は足さない。出来上がった HTML の、選手ページへのリンクの文字の前にだけ足す。
const fs = require('fs');
const path = require('path');

const dict = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'japanese_players.json'), 'utf8'));
const FLAGGED = Object.values(dict).flatMap(ps => Object.values(ps)).filter(p => p.flag);
const FLAG_OF = Object.fromEntries(FLAGGED.map(p => [p.full, p.flag]));
const NAT_OF = Object.fromEntries(FLAGGED.map(p => [p.full, p.nat]));
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function addFlags(html) {
    let out = html;
    for (const p of FLAGGED) {
        // 選手ページへのリンク（選手ページの中では ../名前/、一覧では 名前/）で、中の文字が名前で始まるもの（長い名前から先に見る）
        out = out.replace(new RegExp(`(<a [^>]*href="(?:[^"]*/)?${re(encodeURIComponent(p.full))}/"[^>]*>)(${re(p.full)}|${re(p.short)})`, 'g'), `$1${p.flag} $2`);
        // 選手ページの大きな名前
        out = out.replace(`<div class="pp-name">${p.full}</div>`, `<div class="pp-name">${p.flag} ${p.full}</div>`);
    }
    return out;
}

module.exports = { FLAG_OF, NAT_OF, addFlags };
