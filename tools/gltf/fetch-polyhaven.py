"""Download Poly Haven (CC0) 1k glTF models and shrink their textures. usage: fetch-polyhaven.py <out dir> <id> [<id> ...]"""
import json, os, sys, urllib.request, concurrent.futures as cf
from PIL import Image
OUT, IDS = sys.argv[1], sys.argv[2:]
UA = {'User-Agent': 'uzbek-life-asset-fetch/0.24'}
def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r, open(path, 'wb') as f: f.write(r.read())
def one(i):
    try:
        d = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{i}', headers=UA), timeout=60))
        g = d['gltf']['1k']['gltf']
        base = f'{OUT}/{i}'
        get(g['url'], f'{base}/{i}.gltf')
        for rel, inf in g.get('include', {}).items(): get(inf['url'], f'{base}/{rel}')
        for root, _, files in os.walk(base):
            for f in files:
                if f.lower().endswith(('.jpg', '.png')):
                    p = os.path.join(root, f); im = Image.open(p)
                    if max(im.size) > 512:
                        im = im.resize((512, 512), Image.LANCZOS)
                        im.save(p, quality=85) if p.lower().endswith('.jpg') else im.save(p, optimize=True)
        return i, 'ok'
    except Exception as e:
        return i, f'FAIL {e}'
with cf.ThreadPoolExecutor(6) as ex:
    for r in ex.map(one, IDS): print(*r, flush=True)
