#!/bin/zsh
# Google Play に上げるファイル（AAB）を作る（手順は docs/android-release.md）。
# 鍵：~/.android/shioya-football-upload.jks、パスワード：キーチェーンの「shioya-football-upload-key」（アカウント upload）
# 出来上がり：android/app/build/outputs/bundle/release/app-release.aab
set -e
cd "$(dirname "$0")/.."
if grep -qE 'resValue "string", "admob_(app|banner)_id", ""' android/app/build.gradle; then
  echo "AdMob の Android 用の番号が空です（android/app/build.gradle の release）。入れてから作り直してください。"; exit 1
fi
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
export SHIOYA_UPLOAD_KEYSTORE=$HOME/.android/shioya-football-upload.jks
export SHIOYA_UPLOAD_PASSWORD="$(security find-generic-password -s shioya-football-upload-key -a upload -w)"
npx cap sync android
cd android
./gradlew bundleRelease --console=plain
ls -la app/build/outputs/bundle/release/app-release.aab
