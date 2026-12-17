// fetch_videos.js
// 日本の放映権を持つ配信サービスの YouTube 公式チャンネルから、日本人選手の名前が題名にある動画を拾い、
// public/data/videos.json に足していく（2026-12-17〜）。選手ページに「公式ハイライト動画」として出す。
//
// - 取るのは各チャンネルの公開 RSS（https://www.youtube.com/feeds/videos.xml?channel_id=…。キー不要。新しい15本）だけ。
//   毎朝取るので、1日に15本より多く出るチャンネルでも、だいたい拾える。API-Football は使わない。
// - ページには動画を埋め込まない（YouTube のプレーヤーを埋め込むと、開発者向けポリシーで「子ども向け動画か」の確認などが要るため）。
//   サムネイル・題名・チャンネル名を出し、押すと YouTube で開く。サムネイルと埋め込みの可否は oEmbed（キー不要）で取る。
// - 古い動画は KEEP_DAYS 日で消す。取れなかった日は前のまま（エラーにしない）。
// local_update.sh が generate_player_pages.js の前に呼ぶ。
const fs = require('fs');
const path = require('path');

const CHANNELS = [
    // 2026-12-17 に @ハンドルのページから番号を確認。日本で放映権を持つ配信サービスの公式チャンネルだけ
    { id: 'UCoFLB_Gw_AoxUuuzKjXrc_Q', name: 'DAZN Japan' },
    { id: 'UCJQj2lbG_3w8UrncJd7JZXw', name: 'WOWOWサッカー official' },
    { id: 'UCMjvvElkdLRTgcTKklAUkSw', name: 'U-NEXT フットボール' }
];
const OUT = path.join(__dirname, 'public', 'data', 'videos.json');
const KEEP_DAYS = 45;
const UA = 'Mozilla/5.0 (compatible; shioya-football/1.0; +https://football.shioya-soft.com/about/)';

const dict = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'japanese_players.json'), 'utf8'));
const players = [];
for (const team of Object.values(dict)) for (const p of Object.values(team)) players.push(p.full);
// 題名の空白を取ってから、フルネームで探す（「久保 建英」も「久保建英」も拾う。名字だけでは探さない＝同じ名字の取り違えを防ぐ）
const playersIn = title => { const t = title.replace(/[\s　・]/g, ''); return players.filter(n => t.includes(n.replace(/[\s・]/g, ''))); };

const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
async function get(url) {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res;
}

async function main() {
    const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { videos: [] };
    const byId = new Map(old.videos.map(v => [v.id, v]));
    let added = 0, failed = 0;
    for (const ch of CHANNELS) {
        let xml;
        try { xml = await (await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`)).text(); }
        catch (e) { failed++; console.log(`[Video][Warn] ${ch.name} の RSS を取れませんでした：${e.message}`); continue; }
        for (const entry of xml.split('<entry>').slice(1)) {
            const id = (entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
            const title = unxml((entry.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
            const published = (entry.match(/<published>([^<]+)<\/published>/) || [])[1];
            if (!id || byId.has(id)) continue;
            const ps = playersIn(title);
            if (!ps.length) continue;
            // oEmbed：サムネイルの URL。取れない動画（非公開・削除など）は載せない
            let thumb = null;
            try { thumb = (await (await get(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`)).json()).thumbnail_url || null; }
            catch (e) { continue; }
            byId.set(id, { id, title, channel: ch.name, channelId: ch.id, published, players: ps, thumb });
            added++;
        }
    }
    const since = Date.now() - KEEP_DAYS * 86400000;
    const videos = [...byId.values()].filter(v => Date.parse(v.published) >= since).sort((a, b) => b.published.localeCompare(a.published));
    const text = JSON.stringify({ updated: new Date().toISOString().slice(0, 10), channels: CHANNELS, videos }, null, 1);
    if (added || videos.length !== old.videos.length || !fs.existsSync(OUT)) fs.writeFileSync(OUT, text, 'utf8');
    console.log(`[Video] 公式チャンネルの動画：新しく ${added} 本、保存 ${videos.length} 本${failed ? `（取れなかったチャンネル ${failed}）` : ''}`);
}
main().catch(e => { console.log(`[Video][Warn] ${e.message}`); });
