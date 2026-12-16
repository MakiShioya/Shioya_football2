# tools/build_font_slices.py
# 軽量フォント（瀬戸フォントを約7,500字に絞ったもの）を、小さなファイルに分けて public/font/split/ に作る（2026-12-17）。
# ブラウザは CSS の unicode-range を見て、ページに出てくる字が入っているファイルだけを読み込む。
#
#   0番        ：英数字・記号・ひらがな・カタカナと、サイトの多くのページで使う字（最初に読み込む。HTML で先読みを指定）
#   1〜番      ：サイトで使うほかの字を、使うページの多い順に約80字ずつ
#   残りの番号 ：今はサイトで使っていない字（tools/font_chars/subset.txt にある字の残り）を、文字コード順に約300字ずつ
#
# 使い方（fonttools と brotli の入った Python で）：
#   python tools/build_font_slices.py
# できるもの：public/font/split/shioya-hand.<番号>.woff2、public/common.css の FONT-SLICES の間の @font-face（書き換え）
# 文字を足すときは、先に tools/font_chars/subset.txt を直してから実行する（その字は「残り」のどこかに入る）。

import os, re, collections, glob
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
SRC = os.path.join(PUB, 'font', 'setofont.ttf')          # 元の瀬戸フォント
NAMES_FROM = os.path.join(PUB, 'font', 'shioya-hand.woff2')  # 名前の欄（ShioyaHand・ライセンス）をここから引き継ぐ
OUT_DIR = os.path.join(PUB, 'font', 'split')
CSS = os.path.join(PUB, 'common.css')
CORE_MIN_SHARE = 0.25   # これ以上の割合のページで使う字は 0番に入れる
SITE_SLICE = 80
REST_SLICE = 300

allchars = set(open(os.path.join(ROOT, 'tools', 'font_chars', 'subset.txt'), encoding='utf8').read())
allchars = {c for c in allchars if ord(c) >= 0x20}

# サイトのページ（html と js。データと構造化データは除く）で、字ごとに「使っているページの数」を数える
freq = collections.Counter(); pages = 0
for d, _, fs in os.walk(PUB):
    if any(x in d for x in ('/data', '/font', '/img')): continue
    for f in fs:
        if not f.endswith(('.html', '.js')): continue
        t = open(os.path.join(d, f), encoding='utf8', errors='ignore').read()
        t = re.sub(r'<script type="application/ld\+json">.*?</script>', '', t, flags=re.S)
        freq.update(set(t) & allchars); pages += 1

def is_basic(c):
    o = ord(c)
    return o < 0x250 or 0x2000 <= o <= 0x206F or 0x3000 <= o <= 0x30FF or 0xFF00 <= o <= 0xFFEF
core = {c for c in allchars if is_basic(c) or freq[c] >= pages * CORE_MIN_SHARE}
site = sorted((c for c in freq if c not in core), key=lambda c: (-freq[c], ord(c)))
rest = sorted((c for c in allchars if c not in core and c not in freq), key=ord)
slices = [sorted(core, key=ord)]
slices += [site[i:i + SITE_SLICE] for i in range(0, len(site), SITE_SLICE)]
slices += [rest[i:i + REST_SLICE] for i in range(0, len(rest), REST_SLICE)]

os.makedirs(OUT_DIR, exist_ok=True)
for f in glob.glob(os.path.join(OUT_DIR, 'shioya-hand.*.woff2')): os.remove(f)
names = TTFont(NAMES_FROM)['name']
opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.hinting = False; opts.desubroutinize = True
opts.notdef_outline = False; opts.recalc_bounds = True

def ranges(chars):
    cps = sorted(ord(c) for c in chars); out = []; s = p = cps[0]
    for x in cps[1:]:
        if x == p + 1: p = x; continue
        out.append((s, p)); s = p = x
    out.append((s, p))
    return ', '.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in out)

faces = []; total = 0
for i, chars in enumerate(slices):
    font = subset.load_font(SRC, opts)
    sub = subset.Subsetter(opts); sub.populate(text=''.join(chars)); sub.subset(font)
    font['name'] = names
    path = os.path.join(OUT_DIR, f'shioya-hand.{i}.woff2')
    subset.save_font(font, path, opts)
    size = os.path.getsize(path); total += size
    faces.append(f"@font-face {{ font-family: 'SetoFont'; src: url('font/split/shioya-hand.{i}.woff2') format('woff2'); font-display: block; unicode-range: {ranges(chars)}; }}")
    print(f'{i:2d}: {len(chars):4d}字 {size // 1024:4d}KB')

block = '/* FONT-SLICES-BEGIN（tools/build_font_slices.py が書き換える。手で直さない） */\n' + '\n'.join(faces) + '\n/* FONT-SLICES-END */'
css = open(CSS, encoding='utf8').read()
if 'FONT-SLICES-BEGIN' in css:
    css = re.sub(r'/\* FONT-SLICES-BEGIN.*?FONT-SLICES-END \*/', lambda m: block, css, flags=re.S)
else:
    css = re.sub(r"@font-face \{[^}]*shioya-hand\.woff2[^}]*\}", lambda m: block, css, count=1, flags=re.S)
open(CSS, 'w', encoding='utf8').write(css)
print(f'ファイル {len(slices)} 個、合計 {total // 1024}KB。0番（最初に読み込む分）は {os.path.getsize(os.path.join(OUT_DIR, "shioya-hand.0.woff2")) // 1024}KB')
