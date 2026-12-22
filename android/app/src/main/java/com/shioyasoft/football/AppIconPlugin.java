package com.shioyasoft.football;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * アプリのアイコンの着替え（Android）。iPhone の AppIconPlugin.swift と同じ名前・同じ呼び方。
 * Android には着替えの仕組みが無いので、アイコンの違う入り口（AndroidManifest.xml の activity-alias）を4つ用意し、1つだけ有効にする。
 * 使っている間に切り替えるとアプリが閉じる端末があるので、選んだ物を覚えておき、アプリが裏に回ったときに切り替える。
 */
@CapacitorPlugin(name = "AppIconPlugin")
public class AppIconPlugin extends Plugin {
    private static final String[] NAMES = { "default", "ShioyaIcon", "HappaIcon", "MachidaIcon" };
    private static final String[] ALIASES = { "IconKomiya", "IconShioya", "IconHappa", "IconMachida" };

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("app_icon", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void changeIcon(PluginCall call) {
        String name = call.getString("iconName");
        for (String n : NAMES) {
            if (n.equals(name)) {
                prefs().edit().putString("wanted", name).apply();
                JSObject ret = new JSObject();
                ret.put("status", "success");
                ret.put("icon", name);
                call.resolve(ret);
                return;
            }
        }
        call.reject("アイコン名が正しくありません");
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        String wanted = prefs().getString("wanted", null);
        if (wanted == null) return;
        PackageManager pm = getContext().getPackageManager();
        String pkg = getContext().getPackageName();
        // 先に新しい入り口を有効にしてから、ほかを無効に（入り口が1つも無い瞬間を作らない）
        for (int pass = 0; pass < 2; pass++) {
            for (int i = 0; i < NAMES.length; i++) {
                boolean on = NAMES[i].equals(wanted);
                if (on != (pass == 0)) continue;
                ComponentName c = new ComponentName(pkg, "com.shioyasoft.football." + ALIASES[i]);
                int state = on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
                if (pm.getComponentEnabledSetting(c) != state) pm.setComponentEnabledSetting(c, state, PackageManager.DONT_KILL_APP);
            }
        }
        prefs().edit().remove("wanted").apply();
    }
}
