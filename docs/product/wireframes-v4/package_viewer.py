"""Package the standalone viewer into a local index and separate screen assets."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
assets = ROOT / 'assets'
assets.mkdir(exist_ok=True)
html = (ROOT / 'Plotline-04.html').read_text()
before, data = html.split('defaults]=', 1)
payload, after = data.split(';\nconst $', 1)
names, descriptions, screens, order, menu = json.loads(payload)
bundles = {}
for key, screen in screens.items():
    i = int(key[1:])
    if i in (0, 1, 2, 3, 4, 9, 60, 61, 62, 63, 64, 65):
        group = 'titles'
    elif i in (5, 11) or 48 <= i < 60:
        group = 'explore'
    elif i in (6, 12, 13, 14, 23, 24, 25) or i >= 66:
        group = 'community'
    elif 36 <= i <= 47:
        group = 'rankings'
    elif i >= 26 or i == 10:
        group = 'home'
    else:
        group = 'tools'
    device = 'desktop' if key[0] == 'd' else 'phone'
    bundles.setdefault(device + '-' + group, {})[key] = screen.pop('img')

tags = ['<script>const frames = {};</script>']
for stem, images in sorted(bundles.items()):
    path = 'assets/' + stem + '.js'
    (ROOT / path).write_text('Object.assign(frames,' + json.dumps(images, indent=2) + ');\n')
    tags.append('<script src="' + path + '"></script>')
metadata = json.dumps([names, descriptions, screens, order, menu], separators=(',', ':'))
index = before.replace('<script>', '\n'.join(tags) + '\n<script>') + 'defaults]=' + metadata
index += ';\nconst $' + after.replace('pic.src=s.img', 'pic.src=frames[k]')
(ROOT / 'index.html').write_text(index)
