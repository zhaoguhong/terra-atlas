"""Compute two shaded relief maps from locked Terrarium height samples.

Rebuild only when changing the cartography. Use Python, numpy, scipy, Pillow
(with WebP), rasterio, shapely and pyproj. Normal web builds ship cached maps.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
import subprocess
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, median_filter
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from shapely.geometry import shape, box
from shapely import transform
from pyproj import Transformer

TILE_URL = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'
LOCK = Path('data/reading/explore/terrain-tiles.json')
OUTPUT = Path('public/explore-data/terrain')
LOCKED = json.loads(LOCK.read_text()) if LOCK.exists() else {}
EXISTING = json.loads(Path('data/reading/province-relief-tiles.json').read_text())
LOCKED = LOCKED | {k:v for k,v in EXISTING.items() if k not in LOCKED}
FILES = {}
DATA = {}
R = 6378137
M = math.pi * R
PROJECT = Transformer.from_crs(4326, 3857, always_xy=True).transform


def world(lon, lat):
    return (lon + 180) / 360, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2


def tile(name):
    path = Path('data/raw/province-relief') / name
    if not path.exists():
        path = Path('data/raw/exploration-dem') / name
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        subprocess.run(['curl','-fsSL','--retry','3', TILE_URL+name, '-o',str(path)],check=True)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if name in LOCKED and digest != LOCKED[name]:
        raise ValueError(f'Tile changed: {name}')
    FILES[name] = digest
    c = np.asarray(Image.open(path), dtype=np.float32)
    if c.shape[0:2] != (256,256):
        raise ValueError(f'Unexpected resolution: {name}')
    return c[:,:,0]*256+c[:,:,1]+c[:,:,2]/256-32768


def grid(zoom, west, north, east, south):
    n = 2**zoom
    left, top = [math.floor(k*n*256) for k in world(west,north)]
    right, bottom = [math.ceil(k*n*256) for k in world(east,south)]
    x0, y0 = left//256, top//256
    xs = range(x0, (right-1)//256+1)
    ys = range(y0, (bottom-1)//256+1)
    names = [f'{zoom}/{x}/{y}.png' for y in ys for x in xs]
    with ThreadPoolExecutor(4) as pool:
        data = list(pool.map(tile, names))
    mosaic = np.vstack([np.hstack(data[i:i+len(xs)]) for i in range(0,len(data),len(xs))])
    geo = [v/(256*n) for v in [left, top, right, bottom]]
    return mosaic[top-y0*256:bottom-y0*256, left-x0*256:right-x0*256], geo


def relief(h, stops, contrast):
    # North-west light. Add a soft ambient shadow where the surrounding
    # terrain rises above a valley. Colour is interpolated from measured height.
    base = np.array([a for a,b in stops])
    palette = np.array([list(bytes.fromhex(b)) for a,b in stops])
    colors = np.stack([np.interp(h, base, channel) for channel in palette.T], axis=2)
    dy, dx = np.gradient(gaussian_filter(h,0.7))
    dy *= contrast
    dx *= contrast
    lighting = (.70 + .47*dx + .54*dy)/np.sqrt(1+dx*dx+dy*dy)
    ambient = np.clip((h-gaussian_filter(h,11))*contrast/14, -.32, .24)
    shades = np.clip((lighting-.7)*.78+ambient, -.72,.5)[:,:,None]
    c = np.where(shades>0, colors+(255-colors)*shades,colors+shades*(colors-[7,28,37]))
    return np.uint8(np.clip(c,0,255))


def save(filename, arr, width, quality):
    image = Image.fromarray(arr)
    if width:
        image = image.resize((width, round(arr.shape[0]*width/arr.shape[1])), Image.Resampling.LANCZOS)
    path = OUTPUT / filename
    image.save(path, quality=quality,method=6)
    print(filename, image.size, path.stat().st_size)
    DATA[filename] = {'width':image.width, 'height':image.height,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}


def mountain():
    h, frame = grid(9,105.26,35.18,110.09,31.90)
    # One isolated spike above the Hanzhong plain is greatly amplified in oblique view.
    median = median_filter(h,3)
    h = np.where(abs(median-h)>1300,median,h)
    c = relief(h,[(0,'245850'),(380,'51856f'),(820,'80a585'),(1250,'95ad81'),
                 (1880,'c3be85'),(2630,'e9c48e'),(3100,'f0dac1'),(3660,'f4f0dc')],.0076)
    # Orthographic oblique projection with exaggerated vertical scale.
    left,top,right,bottom = frame
    k = .786
    v = .027
    width = h.shape[1]
    height = round(width*.535)
    def project(points):
        x,y = world(*points)
        px = (x-left)/(right-left)*width
        py = (y-top)/(bottom-top)*h.shape[0]
        z = map_coordinates(h,[[py],[px]],order=1)[0]
        return [round(px,1), round(py*k-v*float(z),1)]
    track = json.loads(Path('src/data/qinling-route.json').read_text())
    path = [project((p['lon'],p['lat'])) for p in track['samples']]
    perspective = np.zeros((height,width,3),np.uint8)
    cols = np.arange(width)
    last = np.full(width, -1)
    for row in range(h.shape[0]):
        depth = np.rint(row*k-h[row]*v).astype(int)
        for i in range(max(1,int((depth-last).max()))):
            yy = depth-i
            mask = (yy>=0)&(yy<height)&((yy>last)|(i==0))
            if mask.any():
                perspective[yy[mask],cols[mask]]=c[row,mask]
        last=depth
    if not np.all(perspective.any(axis=2)):
        raise ValueError('Incomplete oblique projection')
    save('divide.webp', perspective, 1190, 79)
    points = [path[i] for i in [0,track['divideIndex'],len(path)-1]]
    DATA['divide.webp'].update({'extent':frame,'scale':[k,v],'projectedSize':[width,height],'landmarks':points})
    # Keep only visible bends for the illustrative overview line.
    from shapely.geometry import LineString
    simplified = LineString(path).simplify(3.5)
    DATA['divide.webp']['trace'] = [[x,y] for x,y in simplified.coords]


def river():
    h, frame = grid(7,89,36.8,124.5,24.4)
    c = relief(h,[(0,'a9be99'),(150,'b5c79e'),(350,'cbd0a8'),(680,'c1c39b'),(1100,'bab78e'),
                   (1900,'c3ad8b'),(3200,'ccb28f'),(4400,'dfcbb4'),(5500,'eee7d7'),(6650,'ffffff')], .0027)
    x0,y0,x1,y1 = frame
    viewport = box(88,24,125,37)
    affine = from_bounds((2*x0-1)*M,(1-2*y1)*M,(2*x1-1)*M,(1-2*y0)*M, h.shape[1],h.shape[0])
    def mask(name):
        features = json.loads(Path('public/data/'+name+'.geojson').read_text())['features']
        clipped = [shape(f['geometry']).intersection(viewport) for f in features]
        return rasterize([(transform(g, PROJECT, interleaved=False),1) for g in clipped if not g.is_empty],
                         out_shape=h.shape,transform=affine,fill=0)
    # Open sea comes from published land polygons, not a zero-elevation rule.
    water = (mask('land')==0)|(mask('lakes')==1)
    c[water] = [126,172,181]
    save('yangtze.webp', c, None, 80)
    DATA['yangtze.webp']['extent'] = frame


OUTPUT.mkdir(exist_ok=True,parents=True)
mountain()
river()
LOCK.write_text(json.dumps(dict(sorted(FILES.items())),indent=2)+'\n')
manifest = {
    'inputs': {'tiles':TILE_URL, 'tileVersion':'Mapzen / Tilezen Terrarium',
               'tileLock':'data/reading/explore/terrain-tiles.json','projection':'EPSG:3857',
               'sourceFiles':{path:hashlib.sha256(Path(path).read_bytes()).hexdigest() for path in
                              ['public/data/land.geojson','public/data/lakes.geojson','src/data/qinling-route.json',str(LOCK)]}},
    'credit':'Mapzen / Tilezen (USGS 等) · Natural Earth',
    'license':'各高程来源的署名与使用条件见 Mapzen 说明。Natural Earth 公有领域。',
    'processing':'秦岭封面以第 9 级高程作斜视投影，单个像元与周围 3 × 3 中位数相差超过 1,300 米时以中位数消除孤立尖峰，夸大地形起伏，线取西安至汉中剖面。长江底图使用第 7 级高程和 Natural Earth 陆地与湖泊轮廓。两图均按海拔设色，模拟西北来光。',
    'sources':[{'title':'Mapzen Terrain Tiles','url':'https://registry.opendata.aws/terrain-tiles/'},
               {'title':'Mapzen · 高程资料署名','url':'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'},
               {'title':'Natural Earth · 陆地与湖泊','url':'https://www.naturalearthdata.com/'}],
    'maps':DATA
}
Path('data/reading/explore/terrain.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
