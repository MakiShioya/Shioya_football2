package com.shioyasoft.football;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.BridgeActivity;

import java.util.Collections;

/** しおやフットボール（Android）の入り口。iPhone の ViewController.swift に当たる（2026-12-23〜） */
public class MainActivity extends BridgeActivity {

    /** ストア用のスクリーンショットを撮るとき（adb の --ez screenshotMode true。ふつうの起動では付かない）は広告を出さない */
    private boolean screenshotMode;

    boolean isScreenshotMode() {
        return screenshotMode;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        screenshotMode = getIntent() != null && getIntent().getBooleanExtra("screenshotMode", false);
        registerPlugin(AuthPlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        registerPlugin(AdMobPlugin.class);
        registerPlugin(AppIconPlugin.class);
        super.onCreate(savedInstanceState);

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            // 起動の絵と同じ茶色を、画面が描かれる前の地の色に（白い一瞬を出さない）
            webView.setBackgroundColor(Color.parseColor("#422415"));
            // 文字の大きさは ☰ の「文字の大きさ」で選ぶ（iPhone 版と同じ）。端末の設定を重ねて崩れないように
            webView.getSettings().setTextZoom(100);
            if (screenshotMode && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(webView, "window.shioyaShot = true;", Collections.singleton("*"));
                webView.reload();
            }
        }
        lightBarIcons();

        // 「戻る」：1. 開いている窓を閉じる（theme.js の shioyaHandleBack） 2. 前の画面へ 3. 一番前の画面ならアプリを裏へ
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) {
                    moveTaskToBack(true);
                    return;
                }
                wv.evaluateJavascript(
                        "(window.shioyaHandleBack && window.shioyaHandleBack()) ? 'closed' : 'none'",
                        result -> {
                            if ("\"closed\"".equals(result)) return;
                            if (wv.canGoBack()) wv.goBack();
                            else moveTaskToBack(true);
                        });
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        lightBarIcons();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        lightBarIcons();
    }

    /** 上の帯・下のメニューはどの色のときも暗いので、時計・電池・戻るボタンはいつも明るい色に（Capacitor は端末のライト／ダークで変えてしまう） */
    private void lightBarIcons() {
        getWindow().getDecorView().post(() -> {
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            c.setAppearanceLightStatusBars(false);
            c.setAppearanceLightNavigationBars(false);
        });
    }
}
