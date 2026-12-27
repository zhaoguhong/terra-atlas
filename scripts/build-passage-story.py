#!/usr/bin/env python3
"""Rebuild the passage comparison maps from the project's locked data.

Run from the repository root with the geographic data environment.
The two extra Natural Earth files and Terrarium tiles are cached in
data/raw/passage. Pass --fetch on the first run. No browser-time downloads
from upstream providers are required.
"""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
import json
import math
import time

import numpy as np
from PIL import Image, ImageFilter
from pyproj import Geod
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_bounds
import shapely as sh
from shapely.geometry import LineString, Point, box, shape

DATA = Path("data/reading/explore")
OUT = Path("public/explore-data/passage")
SOURCES = DATA / "passage-sources.json"
GEOMETRY = DATA / "passage-routes.json"
CANAL_SOURCE = Path("data/raw/ne_10m_rivers_lake_centerlines.geojson")
LAKES = Path("data/raw/ne_10m_lakes.geojson")
BACKDROP = Path("data/raw/NE1_50M_SR.zip")
EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
EARTH_MIRROR = "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/"
TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"
LOCAL = {
    CANAL_SOURCE: "bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a",
    LAKES: "2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9",
    BACKDROP: "ae930744c0cf3d10e73c292726b74c81a40490a75829f8299dec9069e5d0e934",
}
EXTRA = {
    "ne_10m_land.geojson": "1ac90796408bc6ad6911d69448485d3c4dbf2190370080368a09976e1c9f7416",
    "ne_10m_ports.geojson": "c5a5028f5187a5e1b9fe7f0fab99804a8be7482099a2365d404fb7e9dd6b5457",
}
GEOD = Geod(ellps="WGS84")
OFFICIAL_LOCK = "e4a203460881abbdf2dded084ff58ebbe6029107cac0fe48b66ee2630e0d6243"
WORLD = (-26, -42, 152, 60)
DETAIL = {
    "suez": (9, (30.67, 29.54, 34.02, 31.60)),
    "strait": (9, (-7.12, 34.98, -3.58, 37.04)),
    "cape": (8, (16.77, -36.26, 22.12, -33.14)),
}
PORT_IDS = {"singapore": 1730089479, "tokyo": 1730089211, "jeddah": 1730089475, "rotterdam": 1730089247}


def digest(path):
    return sha256(Path(path).read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, data, pretty=False):
    fmt = {"indent": 2} if pretty else {"separators": (",", ":")}
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, **fmt) + "\n", encoding="utf-8")


def get(cache, name, expected, fetch):
    path = cache / name
    if not path.exists() and fetch:
        # The same tagged file can be served from either host. Both must
        # match the original digest before any bytes are accepted.
        bases = (EARTH, EARTH_MIRROR) if name in EXTRA else (TILES,)
        path.parent.mkdir(exist_ok=True, parents=True)
        for attempt in range(4):
            try:
                with urlopen(bases[attempt % len(bases)] + name, timeout=30) as response:
                    raw = response.read()
                if sha256(raw).hexdigest() != expected:
                    raise ValueError(f"Unexpected upstream file: {name}")
                path.write_bytes(raw)
                break
            except OSError:
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)
    if not path.exists() or digest(path) != expected:
        raise ValueError(f"Missing or modified input {name}. Check the cache and --fetch option.")
    return path


def ports(cache):
    entries = {f["properties"]["ne_id"]: f for f in read(cache / "ne_10m_ports.geojson")["features"]}
    return {k: entries[v]["geometry"]["coordinates"] for k, v in PORT_IDS.items()}


def canal_path():
    # Use the actual Natural Earth centerline, ordered from Suez to Port Said.
    parts = [segment for f in read(CANAL_SOURCE)["features"] if f["properties"].get("name") == "Suez Canal"
             for segment in f["geometry"]["coordinates"]]
    assert len(parts) == 3
    south, lake, north = sorted(parts, key=lambda line: min(p[1] for p in line))
    assert south[0] in lake
    assert GEOD.inv(*lake[-1], *north[0])[-1] < 100
    return list(reversed(south)) + lake[lake.index(south[0])+1:] + north


def legs(canal):
    # Independently selected offshore waypoints. The legs are geographic
    # illustrations, NOT the track or nautical mileages of any actual ship.
    # The unit tests below check the densified legs against the land polygons.
    return {
        "tokyo": [(139.836,35.57),(139.79,35.4),(139.76,35.23),(139.78,35.1),(139.7,34.9),
                  (139.92,34.06),(139.87,33.61),(134.44,30.65),(128.3,25.9),(125.5,23.8),(121.5,21.05),(119.4,20.8),
                  (110,11),(105.5,4),(104.52,1.33),(104.35,1.24),(104,1.185),(103.72,1.19)],
        "malacca": [(103.72,1.19),(103.53,1.19),(103.33,1.31),(101.5,2.65),(100.8,2.95),
                    (99.4,4.85),(96.4,6.25),(94.5,6.12)],
        "indian": [(94.5,6.12),(80,5.48),(54.32,13.33),(51.62,12.87),(47,12.06),(44,12.39),(43.32,12.53)],
        "mandeb": [(43.32,12.53),(43.18,12.76),(42.71,13.46),(42.44,14.15),
                   (40.82,17.14),(39.58,19.46),(38.62,21.34)],
        "jeddah": [(39.14,21.43),(38.62,21.34)],
        "red": [(38.62,21.34),(36.53,23.69),(34.16,27.52),(33.88,27.78),
                (33.59,28.03),(33.04,28.61),(32.72,29.34),(32.51,29.70),
                (32.55,29.92),(32.575,29.94),(32.575,29.954),(32.570,29.962),(32.562,29.971),
                (32.560,29.976),(32.562,29.981),(32.568,29.991),(32.572,30.004),canal[0]],
        "canal": canal,
        "med": [canal[-1],(32.35,31.62),(29.55,32.48),(23.63,34.10),(15.37,35.11),
                (12.5,36.94),(11.31,37.29),(10.61,37.70),(9.08,37.77),
                (1,37.21),(-2,36.12),(-5.31,35.95),(-5.68,35.93),(-6.17,35.95),
                (-9.43,36.59),(-9.99,38.35),(-10.24,43.59)],
        "madagascar": [(94.5,6.12),(92.34,4.11),(48.33,-26.49),(35.41,-33.16),(26,-35.3)],
        "mozambique": [(43.32,12.53),(44,12.39),(47,12.06),(51.62,12.87),(52.15,11.79),
                       (51.47,9.51),(43.12,-5.6),(41.81,-13.35),(40.16,-18.38),
                       (36.93,-24.7),(32.96,-29.85),(29.67,-33.67),(26,-35.3)],
        "atlantic": [(26,-35.3),(20,-35.86),(18.02,-34.89),(17.21,-33.8),
                     (8,-23.28),(-17.63,10.16),(-18.24,14.26),(-18.55,17.1),(-18.95,28.19),(-18.2,33.66),(-10.24,43.59)],
        "channel": [(-10.24,43.59),(-5.72,48.77),(-4.9,49.36),(-2,50.08),
                    (.82,50.59),(1.57,51.05),(2.52,51.52),(3.92,51.98)],
    }


def interpolate(coords):
    # Approximate the ellipsoidal legs with geodesic samples no more than
    # 25 km apart. Check the exact coordinates that are sent to the browser.
    result = [list(coords[0])]
    for a,b in zip(coords,coords[1:]):
        distance = GEOD.inv(*a,*b)[-1]
        n = math.ceil(distance/25000)-1
        if n > 0:
            result.extend([[round(x,5),round(y,5)] for x,y in GEOD.npts(*a,*b,n)])
        result.append(list(b))
    return result


def ocean_legs(land):
    lines = {name: interpolate(points) for name, points in legs(canal_path()).items()}
    failed = []
    for name, points in lines.items():
        if name == "canal":
            continue
        track = LineString(points)
        if not land.intersects(track):
            continue
        clipped = track.intersection(land)
        if clipped.length > 0 or not clipped.equals(Point(lines["canal"][0])):
            failed.append((name,clipped.wkt[:600]))
    assert not failed, failed
    return lines


def mercator(lat):
    return np.degrees(np.arcsinh(np.tan(np.radians(lat))))


def tile_window(zoom, bounds):
    west, south, east, north = bounds
    n = 2**zoom
    x = lambda lon: (lon + 180) * n / 360
    y = lambda lat: (180 - mercator(lat)) * n / 360
    i, j = math.floor(x(west)), math.floor(y(north))
    return i, j, math.floor(x(east)), math.floor(y(south))


def terrain_files():
    keys = []
    for zoom,bounds in DETAIL.values():
        x0,y0,x1,y1 = tile_window(zoom,bounds)
        keys.extend(f"{zoom}/{i}/{j}.png" for i in range(x0,x1+1) for j in range(y0,y1+1))
    return keys


def project(geom, latitudes):
    return sh.transform(geom, lambda xy: np.column_stack((xy[:,0],latitudes(xy[:,1]))))


def blur(values, radius):
    return np.asarray(Image.fromarray(values.astype("uint8")).filter(ImageFilter.GaussianBlur(radius)), dtype=float)


def sea_chart(land, bounds, pixels, latitudes, rgb):
    width, height = pixels
    west, south, east, north = bounds
    domain = box(*bounds)
    # Preserve the outline at source resolution. The blue coastal glow is
    # purely cartographic, not a representation of bathymetry.
    polygon = project(land.intersection(domain),latitudes)
    mask = rasterize([(polygon,1)], out_shape=(height,width),
                     transform=from_bounds(west,latitudes(south),east,latitudes(north),width,height))
    coast = np.minimum(1,blur(mask*255,width/90)/127.5)
    shelf = np.minimum(1,blur(mask*255,width/18)/127.5)
    water = np.stack([15 + 12*coast + 11*shelf,51 + 29*coast + 22*shelf,68 + 28*coast + 20*shelf],axis=2)
    water *= (1 + .04 * np.linspace(1,-1,height))[:,None,None]
    alpha = blur(mask*255,.43)[:,:,None]/255
    return Image.fromarray(np.clip(rgb*alpha + water*(1-alpha),0,255).astype('uint8'))


def base_chart(land):
    bounds = WORLD
    width,height = 2492,1428
    west,south,east,north = bounds
    with rasterio.open(f"zip://{BACKDROP}!NE1_50M_SR/NE1_50M_SR.tif") as src:
        area = src.window(west,south,east,north)
        rgb = src.read([1,2,3],window=area,out_shape=(3,height,width),resampling=rasterio.enums.Resampling.bilinear)
    rgb = rgb.transpose(1,2,0).astype(float)
    grey = rgb @ [.32,.56,.12]
    micro = grey-blur(grey,1.9)
    tinted = .64*rgb + .36*grey[:,:,None] + .65*micro[:,:,None]
    tinted = tinted * [.83,.86,.79] + [14,15,17]
    image = sea_chart(land,bounds,(width,height),lambda lat: lat,tinted)
    image.save(OUT / "seas.webp",quality=83,method=6)
    return {"width": width, "height": height, "bounds": list(bounds)}


def detail_chart(land, cache, key, lines):
    zoom, bounds = DETAIL[key]
    west,south,east,north = bounds
    left,top,right,bottom = tile_window(zoom,bounds)
    def tile(x,y):
        with Image.open(cache / f"{zoom}/{x}/{y}.png") as source:
            rgb = np.array(source,dtype=float)
            return rgb[:,:,0]*256 + rgb[:,:,1] + rgb[:,:,2]/256 - 32768
    z = np.block([[tile(i,j) for i in range(left,right+1)] for j in range(top,bottom+1)])
    width = 1024
    height = round(width*(mercator(north)-mercator(south))/(east-west))
    lon = west+(np.arange(width)+.5)*(east-west)/width
    lat = mercator(north)-(np.arange(height)+.5)*(mercator(north)-mercator(south))/height
    scale = 2**zoom * 256 / 360
    x,y = np.meshgrid((lon+180)*scale-left*256-.5,(180-lat)*scale-top*256-.5)
    i,j = x.astype(int),y.astype(int)
    assert min(i.min(),j.min()) >= 0 and i.max()+1 < z.shape[1] and j.max()+1 < z.shape[0]
    a,b = x-i,y-j
    terrain = ((1-a)*z[j,i]+a*z[j,i+1])*(1-b)+((1-a)*z[j+1,i]+a*z[j+1,i+1])*b
    cell = (east-west)*111320*math.cos(math.radians((north+south)/2))/width
    dh,dw = np.gradient(np.maximum(terrain,0),cell)
    shade = (.85 + 1.8*dw + 1.85*dh)/np.sqrt(1+4*(dw**2+dh**2))
    shade = np.clip(.12+.98*shade,.48,1.24)
    stops = [0,65,210,550,1250,2500]
    palette = ["e4c891","eed7ab","ddbb8a","b99771","ba9878","e8ce9f"] if key=="suez" else [
        "dcdaab","c3cc96","99b385","7a9d7e","aa9662","e0c698"]
    color = np.array([list(bytes.fromhex(h)) for h in palette])
    relief = np.stack([np.interp(terrain,stops,color[:,k]) for k in range(3)],axis=2)
    image = sea_chart(land,bounds,(width,height),mercator,relief*shade[:,:,None])
    image.save(OUT / (key+".webp"),quality=85,method=6)
    path = {"suez":["red","canal","med"],"strait":["med"],"cape":["atlantic"]}[key]
    domain = box(*bounds)
    dry = project(land.intersection(domain),mercator)
    route = []
    for name in path:
        line = LineString(lines[name]).intersection(domain)
        assert line.geom_type == "LineString"
        if name != "canal":
            assert project(line,mercator).intersection(dry).length < 1e-9, name
        if route:
            assert route[-1] == line.coords[0]
        route.extend(line.coords[1 if route else 0:])
    return {"bounds":list(bounds),"width":width,"height":height,"route":route}


def routes(lines, facts):
    names = {
        "singapore": ("malacca indian mandeb red canal med channel","malacca madagascar atlantic channel"),
        "tokyo": ("tokyo malacca indian mandeb red canal med channel","tokyo malacca madagascar atlantic channel"),
        "jeddah": ("jeddah red canal med channel","jeddah -mandeb mozambique atlantic channel"),
    }
    result = {}
    for origin, sequences in names.items():
        result[origin] = {}
        for route, sequence in zip(("suez","cape"),sequences):
            paths = sequence.split()
            coords = []
            for name in paths:
                segment = list(reversed(lines[name[1:]])) if name.startswith("-") else lines[name]
                if coords:
                    assert coords[-1] == segment[0]
                coords.extend(segment[1 if coords else 0:])
            # Official distances, not the model lengths, drive both clocks.
            length = GEOD.line_length(*zip(*coords))/1852
            expected = facts[origin][route]
            assert abs(length/expected-1) < .05, (origin,route,length,expected)
            print(origin,route,f"{length:.1f} nmi illustrated, {expected} nmi in SCA table")
            result[origin][route] = paths
    return result


def generate():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,default=Path("data/raw/passage"))
    parser.add_argument("--fetch",action="store_true")
    args = parser.parse_args()
    cache = args.cache
    for path,lock in LOCAL.items():
        assert digest(path)==lock, path
    keys = read(SOURCES)["terrarium"]
    assert sorted(terrain_files())==sorted(keys)
    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(lambda item:get(cache,*item,args.fetch),{**EXTRA,**keys}.items()))
    domain = box(*WORLD)
    land = sh.union_all([shape(f["geometry"]).intersection(domain) for f in read(cache/"ne_10m_land.geojson")["features"]
                         if domain.intersects(box(*f["bbox"]))])
    sh.prepare(land)
    lines = ocean_legs(land)
    # Lakes are drawn as water but never counted as open sea in the check.
    lakes = sh.union_all([shape(f["geometry"]) for f in read(LAKES)["features"]
                           if domain.intersects(box(*f["bbox"]))])
    land = land.difference(lakes)
    OUT.mkdir(exist_ok=True,parents=True)
    official = {p["id"]:{k:p[k] for k in ("suez","cape")} for p in read(DATA/"passage.json")["ports"]}
    sequences = routes(lines,official)
    facts = sha256(json.dumps(official,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    assert facts == OFFICIAL_LOCK, "The six published SCA distances have changed. Review the source."
    # Each leg stores cumulative WGS84 metres to avoid measuring in screen pixels.
    def samples(points):
        distance = 0
        result = []
        for i,p in enumerate(points):
            if i:
                distance += GEOD.inv(*points[i-1],*p)[2]
            result.append([*p,round(distance)])
        return result
    world = base_chart(land)
    local = {k:detail_chart(land,cache,k,lines) for k in DETAIL}
    save(GEOMETRY, {"world":world,"places":local,"ports":ports(cache),"routes":sequences,
                    "legs":{k:samples(v) for k,v in lines.items()}})
    sources = [
        {"title":"Natural Earth · 陆地与港口",
         "url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/",
         "license":"Public domain","licenseUrl":"https://www.naturalearthdata.com/about/terms-of-use/",
         "processing":"陆地和港口取 Natural Earth v5.1.2 的 1∶1000 万数据。港口位置用于地图标注，航路起讫点选在各港附近海域。蓝色海岸晕边用于辨认海陆轮廓。"},
        {"title":"Natural Earth · 运河与湖泊",
         "url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/",
         "license":"Public domain","licenseUrl":"https://www.naturalearthdata.com/about/terms-of-use/",
         "processing":"运河中心线和湖泊取站内锁定的 1∶1000 万资料。按从南到北的次序合并苏伊士运河中心线，在大苦湖中连接相邻端点，间隔不足 100 米。"},
        {"title":"Natural Earth I · 陆地晕渲",
         "url":"https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-1/",
         "license":"Public domain","licenseUrl":"https://www.naturalearthdata.com/about/terms-of-use/",
         "processing":"全程图叠加 1∶5000 万陆地晕渲，调整色彩和对比度。"},
        {"title":"Mapzen / Tilezen · Terrarium 地形",
         "url":"https://registry.opendata.aws/terrain-tiles/",
         "license":"各原始高程源分别署名，详见 Tilezen 说明",
         "licenseUrl":"https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
         "processing":"局部图取第 8 至 9 级高程瓦片，插值后分层设色并计算地形阴影。海陆分界仍以 Natural Earth 为准。"},
        {"title":"苏伊士运河管理局 · 港间海程",
         "url":"https://www.suezcanal.gov.eg/English/About/Pages/WhySuezCanal.aspx",
         "license":"引用公开距离数值，原表及其页面权利归原发布方",
         "processing":"选取三对港口各两条路线的海里数。距离增量、单位换算和等速航行时间由本站计算。航线几何由本站另行绘制。"}
    ]
    outputs = [GEOMETRY,OUT/"seas.webp",*(OUT/(k+".webp") for k in DETAIL)]
    save(SOURCES,{"sources":sources,"inputs":{str(p):h for p,h in LOCAL.items()},
                  "naturalEarthBase":EARTH,"naturalEarthInputs":EXTRA,"terrariumBase":TILES,
                  "terrarium":keys,"officialDistancesSha256":facts,
                  "outputs":{str(p):digest(p) for p in outputs}},pretty=True)
    for p in outputs:
        print(p,p.stat().st_size)


if __name__ == "__main__":
    generate()
