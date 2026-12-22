package com.shioyasoft.football;

import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;

/**
 * 下のバナー広告（Android）。iPhone の AdMobPlugin.swift と同じ名前・同じ返し方。
 * 広告の番号は android/app/build.gradle（試しのビルドはいつも Google の公式のテスト用。本物の広告を開発中に出さない）。
 */
@CapacitorPlugin(name = "AdMobPlugin")
public class AdMobPlugin extends Plugin {
    private AdView banner;

    @PluginMethod
    public void initialize(PluginCall call) {
        if (((MainActivity) getActivity()).isScreenshotMode()) {
            call.resolve(status("screenshot mode"));
            return;
        }
        // 時間がかかることがあるので、画面を止めないよう裏で（Google の案内どおり）
        new Thread(() -> MobileAds.initialize(getContext(), s -> { })).start();
        call.resolve(status("initialized"));
    }

    @PluginMethod
    public void showBannerAd(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (((MainActivity) getActivity()).isScreenshotMode()) {
                call.resolve(status("screenshot mode"));
                return;
            }
            // 画面を移るたびに呼ばれるので、もう出ていれば何もしない
            if (banner != null) {
                call.resolve(status("already showing"));
                return;
            }
            FrameLayout content = getActivity().findViewById(android.R.id.content);
            AdView ad = new AdView(getActivity());
            ad.setAdSize(AdSize.BANNER); // 320x50（下のメニューの下に 55px 空けてある）
            ad.setAdUnitId(getContext().getString(R.string.admob_banner_id));
            ad.setAdListener(new AdListener() {
                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    com.getcapacitor.Logger.warn("AdMob", "広告を読み込めませんでした: " + error.getMessage());
                }
            });
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
                    Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
            lp.bottomMargin = bottomInset(content);
            content.addView(ad, lp);
            banner = ad;
            // 画面の向きや、下のバーの種類（ジェスチャー／3つのボタン）が変わったら、置く高さを合わせ直す
            content.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> placeBanner(content));
            ad.loadAd(new AdRequest.Builder().build());
            call.resolve(status("banner showing"));
        });
    }

    @PluginMethod
    public void hideBannerAd(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            removeBanner();
            call.resolve(status("banner hidden"));
        });
    }

    private void placeBanner(View content) {
        if (banner == null) return;
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) banner.getLayoutParams();
        int bottom = bottomInset(content);
        if (lp.bottomMargin == bottom) return;
        lp.bottomMargin = bottom;
        banner.post(() -> { if (banner != null) banner.setLayoutParams(lp); });
    }

    /** 端末の下のバーの高さ。アプリの画面がバーの裏まで広がっていない端末（古い Android）では 0 */
    private int bottomInset(View content) {
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(content);
        if (insets == null) return 0;
        Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        int[] at = new int[2];
        content.getLocationInWindow(at);
        int below = content.getRootView().getHeight() - (at[1] + content.getHeight());
        return Math.max(0, bars.bottom - Math.max(0, below));
    }

    private void removeBanner() {
        if (banner == null) return;
        ViewGroup parent = (ViewGroup) banner.getParent();
        if (parent != null) parent.removeView(banner);
        banner.destroy();
        banner = null;
    }

    @Override
    protected void handleOnPause() {
        if (banner != null) banner.pause();
        super.handleOnPause();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (banner != null) banner.resume();
    }

    @Override
    protected void handleOnDestroy() {
        removeBanner();
        super.handleOnDestroy();
    }

    private static JSObject status(String s) {
        JSObject o = new JSObject();
        o.put("status", s);
        return o;
    }
}
