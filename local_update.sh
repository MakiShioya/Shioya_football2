#!/bin/bash

# 1. Shioya_football2 ディレクトリに移動
cd ~/Shioya_football2

# 実行の区切り（朝の見回りが「いちばん新しい実行」を見つけるための目印。消さない）
echo ""
echo "===== 自動更新 開始 $(date '+%Y-%m-%d %H:%M') ====="

# 2. 環境変数の設定 (Node.jsやGitのコマンドを見つけるため)
export PATH=$PATH:/usr/local/bin:/opt/homebrew/bin:/Users/$USER/.nvm/versions/node/$(node -v 2>/dev/null)/bin

# 3. APIキーの設定
# APIキーは git 管理外のファイルから読み込む（公開リポジトリにキーを書かないため）
KEY_FILE="$HOME/.config/shioya_football/api_sports.env"
if [ ! -r "$KEY_FILE" ]; then
    echo "[Error] APIキーのファイルが見つかりません: $KEY_FILE"
    exit 1
fi
set -a; source "$KEY_FILE"; set +a
if [ -z "$API_SPORTS_KEY" ] || [ "$API_SPORTS_KEY" = "ここに新しいキー" ]; then
    echo "[Error] $KEY_FILE に APIキーが設定されていません"
    exit 1
fi

# 4. ネットにつながるまで待つ（スリープから起きた直後は Wi-Fi がまだのことがある。最大5分）
#    キーを付けずにつなぐだけなので、API の回数は使わない
for i in $(seq 1 30); do
    if curl -s -o /dev/null --max-time 5 https://v3.football.api-sports.io/; then
        break
    fi
    echo "[Wait] ネット接続を待っています ($i/30)"
    sleep 10
done

# 5. データ取得スクリプトの実行（取りこぼした日の取り直しも含む）
node fetch_data.js || echo "[Warn] データ取得の一部に失敗しました（翌朝に取り直します）"
# 欠けている今季の成績を、残りの枠で少しずつ取り直す（一覧 tools/refetch_queue.json が空になったら何もしない。2026-12-16〜）
node refetch_stats.js || echo "[Warn] 成績の取り直しに失敗しました"
# 今季残りの日程：有料版の期間（〜2027-01-16）は、日本人のいるチームごとの全試合を毎朝取り直す（約55回。無料版に戻ると何もしない）
node fetch_season_data.js schedule || echo "[Warn] 今季の日程の取得に失敗しました"
# けが・離脱の記録（選手ページの「けが・離脱の状況」）：有料版の間は毎朝、全員分を取り直す（約90回。無料版に戻ると何もしない。2026-12-22〜）
node fetch_season_data.js sidelined || echo "[Warn] けがの記録の取得に失敗しました"
# 無料版に戻った後（2027-01-16〜）：これからの試合の日時を、試合番号を指定して確かめる（1日20回まで。有料版の間は何もしない。2026-12-22〜）
# 結果は data_raw/schedule_overrides.json。すぐ下の build_schedule.js と、韓国版が読む
node confirm_schedule.js || echo "[Warn] 日程の確かめに失敗しました"
# 取った日程と前日〜翌日の試合から、これからの日程 public/data/schedule/upcoming.json を作る（API は使わない）
node build_schedule.js || echo "[Warn] 日程のまとめに失敗しました"
# カレンダー登録用のファイル（public/cal/…ics。選手ごと・チームごと）を、上で作った日程から作る（API は使わない。2026-12-23〜）
node generate_calendars.js || echo "[Warn] カレンダー用のファイルの作成に失敗しました"
# 無料中継をサッカーキングの放送予定のページから取り込む（broadcasts.json の byMatch。2026-12-19〜）
node fetch_free_broadcasts.js || echo "[Warn] 無料中継の取り込みに失敗しました"

# 順位表の計算（public/data/standings/）。有料版の間は全試合と公式の順位を取り直して照合（44回）、無料版では抜けた試合だけ試合番号で取り直す（2026-12-17〜）
node update_standings.js || echo "[Warn] 順位表の計算に失敗しました"
# YouTube の公式チャンネル（DAZN・WOWOW・U-NEXT）の、日本人選手の動画（public/data/videos.json。RSS だけでキー不要。2026-12-17〜）
node fetch_videos.js || echo "[Warn] 動画の取得に失敗しました"

# 週間ベスト11（public/data/best11/）：火曜の朝に、その週の号を作る（もう出ていれば何もしない。火曜に作れなかったら次の朝に作る。API は使わない。2026-12-22〜）
# 前は GitHub Actions の定時実行だったが、半日ほど遅れて火曜の朝に出ていなかった
node generate_best11.js || echo "[Warn] 週間ベスト11の作成に失敗しました"

# 6. Web版SEO用のHTMLファイルを自動生成
# 選手ごとのページ（public/player/）・リーグ別ページ（public/league/）・今週の試合日程（public/schedule/）と sitemap_players.xml
# トップが使う public/data/players_by_league.json もここで作るので、トップより先に実行する
node generate_player_pages.js || echo "[Warn] 選手ページの生成に失敗しました"
node generate_web_index.js
node generate_web_transfer.js
# 日別の「過去の試合結果」ページ（public/archive/）・カレンダー・sitemap.xml（中身が変わったものだけ書く）
node generate_archive.js || echo "[Warn] 過去の結果ページの生成に失敗しました"
# 軽量フォントに無い文字が出ていないか（見つかったらログに警告。処理は止めない）
node check_font_chars.js || echo "[Warn] フォントの文字チェックに失敗しました"
# 選手辞書が API のデータとずれていないか（[Dict] の行。朝の見回りが読む）
node check_dictionary.js || echo "[Warn] 選手辞書の点検に失敗しました"
# まだ載せていない海外組がいないか、JFA の代表の招集名簿と突き合わせる（[New] の行。約30秒。API は使わない。朝の見回りが読む。2026-12-24〜）
node check_new_players.js || echo "[Warn] 新しい選手の確認に失敗しました"

# 7. GitHubへのプッシュ処理 (public/index_web.html を追加)
git add public/data/matches/ public/data/best11/ public/data/schedule/ public/cal/ public/schedule/ public/team/ public/watch/ public/about/ public/ranking/ public/europe/ public/results/ public/standings/ public/data/standings/ public/data/players_by_league.json public/data/players_index.json public/data/transfers.json public/data/broadcasts.json public/index_web.html public/transfer_web.html public/player/ public/league/ public/sitemap_players.xml public/feed.xml public/data/videos.json public/archive/ public/sitemap.xml

# 変更があった場合のみコミットとプッシュを行う
if ! git diff --staged --quiet; then
    git commit -m "Auto-update matches data and index_web.html from local Mac"
    # 失敗したら（ネットの不調・Actions の push と重なった等）最大3回まで、間をあけてやり直す
    for i in 1 2 3; do
        if git pull --rebase origin main && git push origin main; then
            echo "[Push] 成功しました（$i 回目）"
            break
        fi
        git rebase --abort 2>/dev/null
        if [ "$i" = 3 ]; then
            echo "[Error] push に3回失敗しました"
        else
            echo "[Retry] push に失敗。60秒後にやり直します ($i/3)"
            sleep 60
        fi
    done
else
    echo "変更がないためプッシュをスキップしました。"
fi

echo "===== 自動更新 終了 $(date '+%Y-%m-%d %H:%M') ====="
