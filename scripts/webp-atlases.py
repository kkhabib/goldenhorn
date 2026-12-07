# Convert baked sprite atlases to WebP (much smaller download) and point the JSON at them.
import json, glob, os, sys
from PIL import Image
d = sys.argv[1]
for j in sorted(glob.glob(os.path.join(d, 'atlas*.json'))):
    meta = json.load(open(j)); png = os.path.join(d, meta['meta']['image'].replace('.webp', '.png'))
    if not os.path.exists(png): continue
    webp = png[:-4] + '.webp'
    Image.open(png).save(webp, 'WEBP', quality=88, method=6, alpha_quality=90)
    os.remove(png)
    meta['meta']['image'] = os.path.basename(webp)
    json.dump(meta, open(j, 'w'))
    print(os.path.basename(webp), os.path.getsize(webp) // 1024, 'KB')
