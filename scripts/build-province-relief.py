"""Rebuild province reading maps from locked Mapzen elevation tiles. Run from repo root."""
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import io
import json
import math
from pathlib import Path
import subprocess
from xml.sax.saxutils import escape

import numpy as np
from PIL import Image, ImageDraw
import rasterio
from shapely.geometry import shape

BOUNDARIES = Path('public/data/learning-provinces.geojson')
BINDINGS = json.loads(Path('src/data/feature-bindings.json').read_text())
FEATURES = {f['properties']['id']: f for f in json.loads(BOUNDARIES.read_text())['features']}
STOPS = next(t for t in json.loads(Path('data/reading/topic-inputs.json').read_text()) if t['id'] == 'china-provinces')['stops']
LOCK = Path('data/reading/province-relief-tiles.json')
CACHE = Path('data/raw/province-relief')
COASTS = {'hong-kong': ['N21E111','N21E114'], 'macao': ['N21E111'], 'shanghai': ['N30E120']}
WORLD_COVER = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
WATER = {kind: json.loads(Path(f'public/data/{kind}.geojson').read_text())['features'] for kind in ['rivers','lakes']}
RECIPE = Path('data/reading/province-relief-build.json')
TILES = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'
WIDTH, HEIGHT = 840, 500
LEVELS = [0, 30, 200, 500, 1000, 2000, 3500, 5000, 7000]
COLORS = ['#96b78b', '#adc797', '#c4d3a3', '#dad6a7', '#debf91', '#c89e79', '#b48977', '#c8b7ad', '#f1ebe5']


def mercator(lon, lat):
    return (lon + 180) / 360, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2


def frame(geom, width, height):
    west, south, east, north = geom.bounds
    x0, y0 = mercator(west, north)
    x1, y1 = mercator(east, south)
    step = 1.15 * max((x1-x0)/width, (y1-y0)/height)
    return (x0+x1-step*width)/2, (y0+y1-step*height)/2, step


def map_tasks():
    for place in STOPS:
        feature, = [FEATURES[k] for k in BINDINGS[place]]
        geom = shape(feature['geometry'])
        # Both frames use the actual polygons. The inset retains outlying islands.
        frames = [(geom, WIDTH, HEIGHT)]
        if place == 'hainan-province':
            frames = [(max(geom.geoms, key=lambda p: p.area), WIDTH, HEIGHT), (geom, 176, 196)]
        for outline, w, h in frames:
            left, top, step = frame(outline, w, h)
            zoom = min(12, math.ceil(math.log2(1 / (256 * step))))
            n = 2**zoom
            tiles = [(zoom, x, y) for x in range(int(left*n), int((left+w*step)*n)+1)
                     for y in range(int(top*n), int((top+h*step)*n)+1)]
            yield place, feature, geom, w, h, left, top, step, tiles


def key(tile):
    return '/'.join(map(str, tile)) + '.png'


def fetch(tile):
    name = key(tile)
    path = CACHE / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix('.part')
        subprocess.run(['curl', '-fsSL', '--retry', '3', '--max-time', '45', '-o', str(temp), TILES+name], check=True)
        Image.open(temp).verify()
        temp.replace(path)
    return name, hashlib.sha256(path.read_bytes()).hexdigest()


def coast_mask(place, left, top, step, w, h):
    lon = (left+(np.arange(w)+0.5)*step)*360-180
    lat = np.degrees(np.arctan(np.sinh(np.pi*(1-2*(top+(np.arange(h)+0.5)*step)))))
    water = np.zeros((h,w),dtype=bool)
    for cell in COASTS[place]:
        with rasterio.open(CACHE/'coasts'/f'{cell}.tif') as ds:
            cols = (lon>=ds.bounds.left)&(lon<ds.bounds.right)
            rows = (lat>ds.bounds.bottom)&(lat<=ds.bounds.top)
            if not rows.any() or not cols.any():
                continue
            xx = ((lon[cols]-ds.bounds.left)/ds.res[0]).astype(int)
            yy = ((ds.bounds.top-lat[rows])/ds.res[1]).astype(int)
            window = rasterio.windows.Window(xx.min(), yy.min(), xx.max()-xx.min()+1, yy.max()-yy.min()+1)
            values = ds.read(1, window=window)
            water[np.ix_(rows,cols)] = values[np.ix_(yy-yy.min(),xx-xx.min())]==80
    return water


def water_paths(geom, point):
    west,south,east,north = geom.bounds
    paths = []
    ids = {kind: [] for kind in WATER}
    for kind, features in WATER.items():
        for feature in features:
            props = feature['properties']
            x0,y0,x1,y1 = props['bbox']
            if x1<west or x0>east or y1<south or y0>north or props['rank']>6:
                continue
            clipped = shape(feature['geometry']).intersection(geom)
            if clipped.is_empty:
                continue
            pieces = clipped.geoms if hasattr(clipped,'geoms') else [clipped]
            for piece in pieces:
                if piece.geom_type != ('Polygon' if kind=='lakes' else 'LineString'):
                    continue
                rings = [piece.exterior,*piece.interiors] if kind=='lakes' else [piece]
                d = ''
                for ring in rings:
                    coords = [point(x,y) for x,y in ring.coords]
                    if len(coords)<2:
                        continue
                    d += 'M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in coords)+('Z' if kind=='lakes' else '')
                if kind=='lakes':
                    paths.append(f'<path d="{d}" fill="#89b9c9" fill-rule="evenodd"/>')
                else:
                    paths.append(f'<path d="{d}" fill="none" stroke="#5d97ac" stroke-width="1.05"/>')
                ids[kind].append(props['id'])
    return ''.join(paths), {k: sorted(set(v)) for k,v in ids.items()}


def render(task, labels):
    place, feature, geom, w, h, left, top, step, tiles = task
    zoom = tiles[0][0]
    size = 256 * 2**zoom
    xs = ((left + (np.arange(w)+0.5)*step)*size).astype(int)
    ys = ((top + (np.arange(h)+0.5)*step)*size).astype(int)
    heights = np.empty((h,w))
    for z,x,y in tiles:
        cols, rows = xs//256 == x, ys//256 == y
        rgb = np.asarray(Image.open(CACHE / key((z,x,y))).convert('RGB'), dtype=float)
        elev = rgb[:,:,0]*256 + rgb[:,:,1] + rgb[:,:,2]/256 - 32768
        heights[np.ix_(rows,cols)] = elev[np.ix_(ys[rows]%256,xs[cols]%256)]

    def point(x, y):
        mx, my = mercator(x,y)
        return (mx-left)/step, (my-top)/step

    mask = Image.new('L',(w,h))
    pen = ImageDraw.Draw(mask)
    paths = []
    for poly in ([geom] if geom.geom_type=='Polygon' else geom.geoms):
        for i, ring in enumerate([poly.exterior,*poly.interiors]):
            pts = [point(x,y) for x,y in ring.coords]
            pen.polygon(pts,fill=255 if i==0 else 0)
            paths.append('M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts)+'Z')
    colors = np.array([tuple(bytes.fromhex(c[1:])) for c in COLORS])
    rgb = np.stack([np.interp(heights,LEVELS,colors[:,i]) for i in range(3)],axis=2)
    mid_lat = (geom.bounds[1]+geom.bounds[3])/2
    meters = step*40075017*math.cos(math.radians(mid_lat))
    dy, dx = np.gradient(heights, meters)
    shade = np.clip(1+1.1*(dx-dy),0.64,1.16)
    rgb *= shade[:,:,None]
    outside = np.asarray(mask)==0
    rgb[outside] = rgb[outside]*0.28 + np.array([237,234,222])*0.72
    rgb[(heights<=0)&outside] = [201,222,226]
    outline = f'<path d="{"".join(paths)}" fill="none" stroke="#425b52" stroke-width="1.4"/>'
    hydro, ids = '', {}
    if place in COASTS:
        # On local coastal frames the generalized boundary cuts across headlands.
        # Use observed water for the shore; show surrounding relief continuously.
        rgb = np.stack([np.interp(heights,LEVELS,colors[:,i]) for i in range(3)],axis=2) * shade[:,:,None]
        if place=='shanghai':
            rgb[outside] = rgb[outside]*0.4 + np.array([237,234,222])*0.6
        rgb[coast_mask(place,left,top,step,w,h)] = [175,208,217]
        outline = ''
    elif w == WIDTH:
        hydro, ids = water_paths(geom,point)
    out = io.BytesIO()
    Image.fromarray(np.uint8(np.clip(rgb,0,255))).save(out,format='WEBP',quality=80,method=6)
    data = base64.b64encode(out.getvalue()).decode()
    body = f'<image width="{w}" height="{h}" href="data:image/webp;base64,{data}"/>'+outline+hydro
    if w == WIDTH:
        for lon, lat, label, *offset in labels:
            x,y = point(lon,lat)
            if offset:
                baseline = y + offset[0]
                end = baseline - 19 if offset[0]>0 else baseline + 3
                body += f'<path d="M{x:.1f},{y:.1f} V{end:.1f}" fill="none" stroke="#435d53"/><circle cx="{x:.1f}" cy="{y:.1f}" r="1.7" fill="#435d53"/>'
                y = baseline
            body += f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="middle" fill="#223e36" stroke="#fffaf0" stroke-width="4" paint-order="stroke" font-size="21">{escape(label)}</text>'
        bar = max(v for v in [0.5,1,2,5,10,20,50,100,200,500] if v*1000/meters < w*0.22)
        length = bar*1000/meters
        body += f'<g transform="translate(20 {h-20})"><rect x="-7" y="-27" width="{max(68,length+14):.1f}" height="37" rx="3" fill="#faf8f1" opacity=".9"/><text y="-8" font-size="16">{bar:g} km</text><path d="M0,-4 V0 H{length:.1f} v-4" fill="none" stroke="#253f37" stroke-width="2"/></g>'
        body += '<text x="814" y="34" text-anchor="end" font-size="18" fill="#253f37" stroke="#faf8f1" stroke-width="3" paint-order="stroke">↑ 北</text>'
    return body, ids


def main():
    tasks = list(map_tasks())
    unique = sorted({tile for *_, tiles in tasks for tile in tiles})
    with ThreadPoolExecutor(max_workers=10) as pool:
        hashes = dict(pool.map(fetch, unique))
    if LOCK.exists() and json.loads(LOCK.read_text()) != hashes:
        raise ValueError('Elevation input differs from the published tile lock')
    LOCK.write_text(json.dumps(hashes,indent=2)+'\n')
    coasts = {}
    for cell in sorted({cell for cells in COASTS.values() for cell in cells}):
        path = CACHE/'coasts'/f'{cell}.tif'
        if not path.exists():
            path.parent.mkdir(parents=True,exist_ok=True)
            url = WORLD_COVER+f'ESA_WorldCover_10m_2021_v200_{cell}_Map.tif'
            tmp = path.with_suffix('.part')
            subprocess.run(['curl','-fsSL','--retry','3','-o',str(tmp),url], check=True)
            tmp.replace(path)
        with path.open('rb') as source:
            coasts[cell] = hashlib.file_digest(source,'sha256').hexdigest()
    if RECIPE.exists() and json.loads(RECIPE.read_text())['coasts'] != coasts:
        raise ValueError('WorldCover input differs from published version')
    figures = {}
    labels = json.loads(Path('data/reading/province-relief-labels.json').read_text())
    for place in STOPS:
        items = [task for task in tasks if task[0] == place]
        body, hydro = render(items[0], labels[place])
        if len(items)>1:
            body += '<svg x="648" y="272" width="176" height="218" viewBox="0 0 176 218" style="overflow:hidden"><rect width="176" height="218" fill="#faf8f1"/><svg width="176" height="196" overflow="hidden">'+render(items[1],[])[0]+'</svg><text x="88" y="212" text-anchor="middle" font-size="14">资料收录岛屿</text></svg>'
        legend = '<text x="20" y="539" font-size="19">海拔（米）</text>'
        for i, (level, color) in enumerate(zip(LEVELS, COLORS)):
            x = 126 + i*79
            legend += f'<rect x="{x}" y="515" width="78" height="11" fill="{color}"/><text x="{x}" y="551" font-size="16">{'≤0' if i==0 else level}</text>'
        title = items[0][1]['properties']['name']+'地形图'
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 564" width="840" height="564" font-family="sans-serif"><title>{title}</title><rect width="840" height="564" fill="#faf8f1"/><svg width="840" height="500" overflow="hidden">{body}</svg>{legend}</svg>'
        path = Path(f'public/media/reading/relief-{place}.svg')
        path.write_text(svg)
        figures[place] = {'sha256':hashlib.sha256(path.read_bytes()).hexdigest(), 'zoom':[t[-1][0][0] for t in items],
                          'tiles':sorted({key(tile) for task in items for tile in task[-1]}), 'water':hydro, 'coasts':COASTS.get(place,[])}
    inputs = [Path(__file__).relative_to(Path.cwd()), BOUNDARIES, LOCK, Path('data/reading/province-relief-labels.json'),
              Path('src/data/feature-bindings.json'), *(Path(f'public/data/{k}.geojson') for k in WATER)]
    RECIPE.write_text(json.dumps({'inputs': {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in inputs},
                                  'coasts':coasts,'figures':figures},indent=2)+'\n')
    print(f'Built {len(STOPS)} maps from {len(unique)} elevation tiles.')


if __name__ == '__main__':
    main()
