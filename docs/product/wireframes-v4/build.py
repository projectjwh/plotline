"""Build a standalone, offline click-through from the annotated review PDF."""
from pathlib import Path
import json
from base64 import b64encode
import pymupdf as pdf

ROOT = Path(__file__).resolve().parent
names, descriptions, desktop, menus, keys = json.loads((ROOT / 'screens.json').read_text())
screens = {}
with pdf.open(ROOT / 'Plotline-04.pdf') as document:
    assert len(document) == len(keys)
    destinations = {str(document[i].xref): k for i, k in enumerate(keys)}
    for key, page in zip(keys, document, strict=True):
        # Review controls in the last 48 points belong only to the PDF.
        width, height = int(page.rect.width), int(page.rect.height) - 48
        scale = 2 if key.startswith('m') else 1
        image = page.get_pixmap(matrix=pdf.Matrix(scale, scale),
                                clip=pdf.Rect(0, 0, width, height))
        assert (image.width, image.height) == (width * scale, height * scale)
        data = 'data:image/png;base64,' + b64encode(image.tobytes('png')).decode()
        hits = []
        for link in page.get_links():
            target = document.xref_get_key(link['xref'], 'Dest')[1].lstrip('[').split()[0]
            rect = link['from']
            dest = destinations[target]
            if rect.y0 >= height or dest == key:
                continue
            assert pdf.Rect(0, 0, width, height).contains(rect), (key, rect)
            assert dest[0] == key[0]
            label = document.xref_get_key(link['xref'], 'Contents')[1]
            hits.append([rect.x0 / width * 100, rect.y0 / height * 100,
                         rect.width / width * 100, rect.height / height * 100,
                         dest, label])
        screens[key] = dict(width=width, height=height, img=data, hit=hits)

payload = json.dumps([names, descriptions, screens, desktop, menus], separators=(',', ':'))
template = (ROOT / 'viewer.html.in').read_text()
assert template.count('DATAHERE') == 1
output = ROOT / 'Plotline-04.html'
output.write_text(template.replace('DATAHERE', payload.replace('<', r'\u003c')))
print(output.name, len(screens), 'states,', sum(len(p['hit']) for p in screens.values()), 'links')
