# Pack the free CC0 sprites (OpenGameArt: feudalwars buildings, rubberduck isometric plants)
# into an extra Pixi atlas, scaled to our 64x32 tile grid with ground-contact anchors.
import json, sys, os
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]
S = 2  # texture pixels per iso pixel
F = os.path.join(SRC, 'feudalwars'); P = os.path.join(SRC, 'plants', 'isometric tiles')
# name, file, width of the solid (non-shadow) part in iso px, kind
items = [
  ('fhouse_0', f'{F}/house1_1.png', 118, 'b'), ('fhouse_1', f'{F}/house1b.png', 118, 'b'), ('fhouse_2', f'{F}/house1c.png', 118, 'b'),
  ('wtowerA_0', f'{F}/watchtower_wooden_full_size.png', 62, 'b'), ('wtowerB_0', f'{F}/watchtower_lvl2-exp_full_size.png', 62, 'b'),
  ('barracks_0', f'{F}/barracks_1.png', 186, 'b'), ('archery_0', f'{F}/archery_range.png', 186, 'b'), ('stable_0', f'{F}/stable_0.png', 186, 'b'),
  ('smith_0', f'{F}/blacksmith_0.png', 186, 'b'), ('castle_0', f'{F}/castle_7.png', 250, 'b'),
]
for i in (1, 2, 3): items.append((f'pf_{i-1}', f'{P}/pine-none0{i}.png', 40, 't'))
for i in (1, 2, 3): items.append((f'bt_{i-1}', f'{P}/bigtree0{i}.png', 70, 't'))
for i in (1, 2, 3, 4, 5): items.append((f'bsh_{i-1}', f'{P}/bush0{i}.png', 26, 't'))
frames = {}; ims = []
for name, f, wiso, kind in items:
    im = Image.open(f).convert('RGBA'); a = np.array(im)
    rgb = a[..., :3].astype(int).sum(-1); solid = (a[..., 3] > 200) & (rgb > 120)  # not shadow
    if solid.sum() < 50: solid = a[..., 3] > 230
    ys, xs = np.nonzero(solid)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    k = wiso * S / (x1 - x0 + 1)
    # crop to everything visible (shadow included)
    vis = a[..., 3] > 8; vy, vx = np.nonzero(vis)
    cx0, cx1, cy0, cy1 = vx.min(), vx.max() + 1, vy.min(), vy.max() + 1
    im = im.crop((cx0, cy0, cx1, cy1))
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    if kind == 't':
        band = solid[y1 - 3:y1 + 1]; bx = np.nonzero(band.any(0))[0]
        ax, ay = bx.mean(), y1 - 1
    else:
        ax, ay = (x0 + x1) / 2, y1 - (x1 - x0) / 4 - (x1 - x0) * 0.02
    frames[name] = (im, ((ax - cx0) * k / im.width, (ay - cy0) * k / im.height))
# shelf pack
W = 2048; x = y = rh = 0; pos = {}
for n, (im, _) in sorted(frames.items(), key=lambda t: -t[1][0].height):
    if x + im.width > W: x = 0; y += rh + 2; rh = 0
    pos[n] = (x, y); x += im.width + 2; rh = max(rh, im.height)
H = 1 << (y + rh).bit_length()
sheet = Image.new('RGBA', (W, H))
js = {'frames': {}, 'meta': {'image': 'atlas9.webp', 'format': 'RGBA8888', 'size': {'w': W, 'h': H}, 'scale': S}}
for n, (im, (axr, ayr)) in frames.items():
    px, py = pos[n]; sheet.alpha_composite(im, (px, py))
    js['frames'][n] = {'frame': {'x': px, 'y': py, 'w': im.width, 'h': im.height}, 'sourceSize': {'w': im.width, 'h': im.height},
                       'spriteSourceSize': {'x': 0, 'y': 0, 'w': im.width, 'h': im.height}, 'anchor': {'x': axr, 'y': ayr}}
sheet.save(os.path.join(OUT, 'atlas9.webp'), 'WEBP', quality=90, method=6, alpha_quality=92)
json.dump(js, open(os.path.join(OUT, 'atlas9.json'), 'w'))
print(W, H, len(frames))
