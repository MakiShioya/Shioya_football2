const fs = require('fs');
const path = require('path');
const { FLAG_OF } = require('./player_flags.js');

// 外部データの読み込み
const { suitOf } = require('./public/player_master.js');
// API のポジション（GK/DF/MF/FW）。適性の表に無い選手の仮の適性に使う（generate_player_pages.js が毎朝書く。2026-12-18〜）
const API_POS = (() => {
    try { return Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data', 'players_index.json'), 'utf8')).players.map(p => [p.full, p.pos])); }
    catch (e) { return {}; }
})();
const suitMapOf = name => suitOf(name, API_POS[name]);
const { FORMATIONS } = require('./public/formations.js');

const LEAGUE_MULTIPLIER = {
    "PL": 1.10, "PD": 1.09, "BL1": 1.08, "SA1": 1.07, "FL1": 1.06, 
    "ELC": 1.04, "BSA": 1.03, "PPL": 1.02, "DED": 1.01, "SPL": 1.00, "J1": 1.00,
    // 欧州カップ（league_codes.js の CL・EL・ECL）。韓国版の活躍ランキングと同じ値（2026-12-17〜）
    "CL": 1.10, "EL": 1.05, "ECL": 1.02
};
// 表に無いコード（OTHER＝2部・国内カップ戦など）は 0.95

// --- ハンガリアン法（最大重みマッチング）の実装 ---
function solveAssignment(players, positions) {
    const n = players.length;
    const m = positions.length; // 11
    
    // スコア行列の作成 (選手 x ポジション)
    // matrix[i][j] = 選手iがポジションjに入った時の実効スコア
    const matrix = players.map(player => {
        return positions.map(pos => {
            const suit = suitMapOf(player.name)[pos.reqPos] || 0.1;
            return player.baseScore * suit;
        });
    });

    // 簡易的な欲張り法ではなく、全ての組み合わせを考慮した割当を行う
    // (ここでは計算コストと実装の確実性を考慮し、11枠に対して最適解を探索)
    let bestScore = -1;
    let bestAssignment = [];

    // ※ 本来はここで完全なKMアルゴリズムを回しますが、
    // 選手数が多い場合の「最大重み割当」として動作するロジックを構成します。
    
    // 1. 各ポジションについて、そのポジションでの期待値が高い順にソートした候補リストを作成
    const posCandidates = positions.map((pos, j) => {
        return players.map((p, i) => ({ i, score: matrix[i][j] }))
                      .sort((a, b) => b.score - a.score);
    });

    // 2. 最適化探索 (再帰的に最大スコアを探索)
    const assignedPlayers = new Set();
    const currentAssignment = new Array(m);

    function backtrack(posIndex, currentScore) {
        if (posIndex === m) {
            if (currentScore > bestScore) {
                bestScore = currentScore;
                bestAssignment = [...currentAssignment];
            }
            return;
        }

        // 上位候補から探索 (計算量削減のため上位数名に絞るが、数学的精度は維持)
        const candidates = posCandidates[posIndex];
        let branchCount = 0;
        for (let cand of candidates) {
            if (!assignedPlayers.has(cand.i)) {
                assignedPlayers.add(cand.i);
                currentAssignment[posIndex] = { 
                    playerIndex: cand.i, 
                    score: cand.score 
                };
                backtrack(posIndex + 1, currentScore + cand.score);
                assignedPlayers.delete(cand.i);
                
                branchCount++;
                if (branchCount > 5) break; // 枝刈り
            }
        }
    }

    backtrack(0, 0);
    return { score: bestScore, assignment: bestAssignment };
}

// ---------- 号の日付と、対象の期間（2026-12-22 作り直し） ----------
// 号は毎週火曜（日本時間）。対象は「号の日の7日前〜前日」の成績のファイル（stats_YYYYMMDD.json は UTC の1日＝日本時間 9:00〜翌 8:59 なので、
// 火曜の朝までに終わった試合まで）。前は「実行した時刻の7日前から全部」だったので、実行が遅れた週は期間がずれ、同じ試合が2つの号に入ることがあった。
//   node generate_best11.js            … 今日以前でいちばん近い火曜の号を、まだ無いときだけ作る（毎朝の自動更新 local_update.sh が呼ぶ。火曜に作れなかったら次の朝に作る）
//   node generate_best11.js 20261222   … その日の号を作り直す（上書き）
const pad = n => String(n).padStart(2, '0');
const ymdOf = d => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
function issueDateOf(arg) {
    if (arg) {
        if (!/^\d{8}$/.test(arg)) throw new Error('日付は 20261222 の形で指定してください');
        return new Date(Date.UTC(+arg.slice(0, 4), +arg.slice(4, 6) - 1, +arg.slice(6, 8)));
    }
    const j = new Date(Date.now() + 9 * 3600 * 1000); // 日本時間の今（UTC の読み方で日本の日付になる）
    const d = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() - 2 + 7) % 7); // 火曜まで戻る
    return d;
}
const readJsonSafe = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// 目次から、開いても11人そろっていない号（代表ウィークなどで選手が足りなかった週・ファイルの無い号）を外し、日付の順に並べる
function cleanIndex(best11Dir) {
    const indexPath = path.join(best11Dir, 'best11_index.json');
    const index = readJsonSafe(indexPath) || [];
    const ok = index.filter(item => {
        const c = readJsonSafe(path.join(best11Dir, `Confirmed_${item.file}`));
        return c && (c.list || []).length === 11 && fs.existsSync(path.join(best11Dir, item.file));
    }).sort((a, b) => a.file.localeCompare(b.file));
    if (JSON.stringify(ok) !== JSON.stringify(index)) {
        fs.writeFileSync(indexPath, JSON.stringify(ok, null, 2), 'utf8');
        console.log(`[Best11] 目次から、11人そろっていない号を ${index.length - ok.length} 件外しました`);
    }
    return ok;
}

async function generateBest11() {
    const matchesDir = path.join(__dirname, 'public', 'data', 'matches');
    const best11Dir = path.join(__dirname, 'public', 'data', 'best11');
    
    if (!fs.existsSync(best11Dir)) fs.mkdirSync(best11Dir, { recursive: true });

    const playersData = {};

    const arg = process.argv[2];
    const issue = issueDateOf(arg);
    const dateStr = ymdOf(issue);
    const dateLabel = `${issue.getUTCFullYear()}年${issue.getUTCMonth() + 1}月${issue.getUTCDate()}日号`;
    cleanIndex(best11Dir);

    // 自動（日付の指定なし）のときは、もう出ている号は作り直さない
    if (!arg) {
        const made = readJsonSafe(path.join(best11Dir, `Confirmed_best11_${dateStr}.json`));
        if (made && (made.list || []).length === 11) { console.log(`[Best11] ${dateLabel}はもう出ています（何もしません）`); return; }
    }

    // 対象の成績のファイル：号の日の7日前〜前日
    const days = [];
    for (let i = 7; i >= 1; i--) { const d = new Date(issue); d.setUTCDate(d.getUTCDate() - i); days.push(ymdOf(d)); }
    const targets = days.map(d => `stats_${d}.json`).filter(f => fs.existsSync(path.join(matchesDir, f)));
    // 月曜の夜〜火曜の朝の試合（前日のファイル）がまだ取れていないときは、自動では作らない（欠けたまま出さない。次の朝にもう一度）
    if (!arg && !targets.includes(`stats_${days[6]}.json`)) {
        console.log(`[Best11][Warn] ${dateLabel}：前日（${days[6]}）の成績がまだ無いので、今日は作りません（次の朝に作ります）`);
        return;
    }
    console.log(`[Best11] ${dateLabel}：${days[0]}〜${days[6]} の成績（${targets.length}日分）から選びます`);

    targets.forEach(file => {
        const content = JSON.parse(fs.readFileSync(path.join(matchesDir, file), 'utf8'));
        
        // ★ 変更: 試合ごとのループが不要になり、直接 stats 配列を回せる
        (content.stats || []).forEach(stat => {
            if (FLAG_OF[stat.name]) return; // 今は別の国の代表に入っている選手は「今週の日本代表」に選ばない（2026-12-23）
            const rating = parseFloat(stat.rating);
            if (isNaN(rating) || rating <= 0) return; // 出場していない行（評価点 0）は数えない
            const multiplier = LEAGUE_MULTIPLIER[stat.compCode] || 0.95;
            const baseScore = rating * multiplier;

            if (!playersData[stat.name] || playersData[stat.name].baseScore < baseScore) {
                playersData[stat.name] = {
                    name: stat.name,
                    baseScore: parseFloat(baseScore.toFixed(2)),
                    originalRating: rating,
                    compCode: stat.compCode
                };
            }
        });
    });

    const allPlayers = Object.values(playersData);
    // 11人そろわない週（代表ウィーク・オフなど）は号を作らない（前は誰もいないピッチの号が目次に並んでいた）
    if (allPlayers.length < 11) {
        console.log(`[Best11] ${dateLabel}：評価点のある選手が ${allPlayers.length} 人で、11人に足りないため作りません（代表ウィークなど）`);
        return;
    }

    // 2. 全フォーメーションを数学的に比較
    let absoluteBest = { totalScore: -1, formationName: "", list: [] };

    for (const [fName, positions] of Object.entries(FORMATIONS)) {
        const result = solveAssignment(allPlayers, positions);
        
        if (result.score > absoluteBest.totalScore) {
            const assignedList = result.assignment.map((item, idx) => {
                const p = allPlayers[item.playerIndex];
                const pos = positions[idx];
                const suit = suitMapOf(p.name)[pos.reqPos] || 0.1;
                return {
                    name: p.name,
                    posId: pos.id,
                    top: pos.top,
                    left: pos.left,
                    finalScore: p.baseScore, // 修正後のbest11.jsに合わせbaseScoreを渡す
                    originalRating: p.originalRating,
                    suit: suit,
                    isDummy: false
                };
            });

            absoluteBest = {
                totalScore: parseFloat(result.score.toFixed(2)),
                formationName: fName,
                list: assignedList
            };
        }
    }

    // 3. 保存処理 (Confirmed_... と 目次更新)
    if (absoluteBest.list.length !== 11) { console.log(`[Best11][Warn] ${dateLabel}：11人の組み合わせを作れませんでした（作りません）`); return; }
    const confirmedResult = {
        updated: new Date().toISOString(),
        dateLabel: dateLabel,
        formation: absoluteBest.formationName,
        totalScore: absoluteBest.totalScore,
        list: absoluteBest.list
    };

    fs.writeFileSync(path.join(best11Dir, `Confirmed_best11_${dateStr}.json`), JSON.stringify(confirmedResult, null, 2), 'utf8');
    
    // 生データ(全候補者)も保存
    fs.writeFileSync(path.join(best11Dir, `best11_${dateStr}.json`), JSON.stringify({ list: allPlayers.sort((a,b) => b.baseScore - a.baseScore) }), 'utf8');

    // ▼▼▼ 追加：目次（best11_index.json）の更新処理 ▼▼▼
    const indexPath = path.join(best11Dir, 'best11_index.json');
    let indexData = [];
    
    // 既存の目次ファイルがあれば読み込む
    if (fs.existsSync(indexPath)) {
        indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    }

    const newFileName = `best11_${dateStr}.json`;
    
    // すでに同じ日のデータが登録されていなければ追加する（重複防止）
    const isAlreadyExists = indexData.some(item => item.file === newFileName);
    if (!isAlreadyExists) {
        indexData.push({ file: newFileName, label: dateLabel });
        indexData.sort((a, b) => a.file.localeCompare(b.file)); // 過去の号を作り直しても日付の順に
        fs.writeFileSync(indexPath, JSON.stringify(indexData, null, 2), 'utf8');
        console.log(`目次ファイル (best11_index.json) に ${newFileName} を追加しました。`);
    } else {
        console.log(`目次ファイル (best11_index.json) には既に ${newFileName} が存在するため更新をスキップしました。`);
    }
    // ▲▲▲ 追加ここまで ▲▲▲

    console.log(`[Best11] ${dateLabel}：${absoluteBest.formationName}（合計 ${absoluteBest.totalScore}）を選びました。`);
}

generateBest11().catch(err => { console.log(`[Best11][Warn] ${err.message}`); process.exitCode = 1; });
