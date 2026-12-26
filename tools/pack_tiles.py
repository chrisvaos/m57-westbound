"""Pack the per-tile terrain files into a few route-ordered JSON packs.
usage: pack_tiles.py <dir with t_*.json/jpg, f_*.jpg, far.json> <output dir>"""
import base64, json, pathlib, sys
src, out = map(pathlib.Path, sys.argv[1:3]); out.mkdir(parents=True, exist_ok=True)
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
key = lambda p: tuple(map(int, p.stem[2:].split('_')))
idx, n = {}, 0
for kind, per in (('t', 5), ('f', 5)):
    ps = sorted(src.glob(f'{kind}_*.jpg'), key=key)
    for a in range(0, len(ps), per):
        d = {}
        for p in ps[a:a + per]:
            d[p.stem] = {'jpg': b64(p)}
            if kind == 't': d[p.stem]['d'] = json.loads(p.with_suffix('.json').read_text())
            idx[p.stem] = n
        (out / f'p{n}.json').write_text(json.dumps(d, separators=(',', ':'))); n += 1
far = json.loads((src / 'far.json').read_text()); far['packs'] = idx
(out / 'far.json').write_text(json.dumps(far, separators=(',', ':')))
print(n, 'packs', sum(p.stat().st_size for p in out.glob('p*.json')) // 1024, 'KiB')
