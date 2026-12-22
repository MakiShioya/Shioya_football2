// Android 用のアイコン4種・起動の絵・ストア用の 512px のアイコンを、iPhone 版の絵から作る（2026-12-23〜）
// node tools/build_android_icons.js（sharp は @capacitor/assets に付いてくる）
const fs = require('fs'), path = require('path'), sharp = require('sharp');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const SETS = path.join(ROOT, 'ios/App/App/Assets.xcassets');
const ICONS = {
    ic_launcher: path.join(SETS, 'AppIcon.appiconset/AppIcon-512@2x.png'),
    ic_launcher_shioya: path.join(SETS, 'ShioyaIcon.appiconset/shioya-icon.png'),
    ic_launcher_happa: path.join(SETS, 'HappaIcon.appiconset/happa-icon.png'),
    ic_launcher_machida: path.join(SETS, 'MachidaIcon.appiconset/machida-icon.png'),
};
const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const put = (dir, name) => { fs.mkdirSync(path.join(RES, dir), { recursive: true }); return path.join(RES, dir, name); };
(async () => {
    for (const [name, src] of Object.entries(ICONS)) {
        for (const [d, k] of Object.entries(DPI)) {
            // Android 7 まで：角丸の四角（48dp）
            const s = 48 * k, r = Math.round(s * 0.2);
            const mask = Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${r}"/></svg>`);
            await sharp(await sharp(src).resize(s, s).ensureAlpha().toBuffer()).composite([{ input: mask, blend: 'dest-in' }]).png().toFile(put('mipmap-' + d, name + '.png'));
            // Android 8 から：108dp の絵の真ん中 72dp が見え、端末ごとの形に切り抜かれる。外側（動かしたときだけ見える）は折り返した絵で埋める
            const inner = 72 * k, pad = 18 * k;
            await sharp(await sharp(src).resize(inner, inner).toBuffer()).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'mirror' }).png().toFile(put('mipmap-' + d, name + '_foreground.png'));
        }
        fs.writeFileSync(put('mipmap-anydpi-v26', name + '.xml'), `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/${name}_foreground"/>
</adaptive-icon>
`);
    }
    // 起動の絵：288dp の枠の中の、丸 192dp が見える。ロゴがその中に入る大きさに切り出す
    const c = 1500, off = Math.round((2732 - c) / 2);
    await sharp(path.join(ROOT, 'assets/splash.png')).extract({ left: off, top: off, width: c, height: c }).resize(1152, 1152).png().toFile(put('drawable-xxxhdpi', 'splash_logo.png'));
    const gp = path.join(ROOT, 'docs/googleplay'); fs.mkdirSync(gp, { recursive: true });
    await sharp(ICONS.ic_launcher).resize(512, 512).png().toFile(path.join(gp, 'icon-512.png'));
    console.log('できました');
})();
