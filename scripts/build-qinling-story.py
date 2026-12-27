"""Build the Qinling transect and maps, using the locked atlas sources.

From the repository root, with the geographic data environment:
    python scripts/build-qinling-story.py
Uses the same caches as build-learning-data.py, build-province-relief.py and
build-basin-atlas.py. No live network calls or private paths in the website.
"""
from functools import lru_cache
import hashlib
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import numpy as np
from PIL import Image
from pyproj import Geod, Transformer
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_bounds
import shapefile
from shapely import line_merge, transform
from shapely.geometry import LineString, Point, box, shape
from shapely.ops import substring

OUT = Path("public/explore-data/qinling")
READING = Path("data/reading/explore")
PROFILE = Path("src/data/qinling-route.json")
GEO = READING / "qinling-geo.json"
PROVENANCE = READING / "qinling-sources.json"
TILE_LOCK = Path("data/reading/province-relief-tiles.json")
BASIN_LOCK = Path("scripts/basin-atlas-inputs.lock.json")
MONTHS = Path("data/raw/learning/climate_data_0p5.zip")
CLIMATE_SHA = "40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71"
BOUNDS = (104.12, 28.2, 123.65, 39.65)
GEOD = Geod(ellps="WGS84")
WIDTH = 1600
ZOOM = 7
TILES_USED = {}


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def features(name):
    return read(f"public/data/{name}.geojson")["features"]


def write(path, data, pretty=False):
    options = {"indent": 2} if pretty else {"separators": (",", ":")}
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, **options) + "\n", encoding="utf-8")


LOCKS = read(TILE_LOCK)
ROUTE = read(PROFILE)
POINTS = ROUTE["samples"]


@lru_cache(maxsize=48)
def tile(x, y):
    name = f"{ZOOM}/{x}/{y}.png"
    path = Path("data/raw/province-relief") / name
    TILES_USED[name] = digest(path)
    assert TILES_USED[name] == LOCKS[name], f"Unexpected Mapzen raster {name}"
    with Image.open(path) as src:
        rgb = np.array(src, dtype=np.float64)
    return rgb[:, :, 0] * 256 + rgb[:, :, 1] + rgb[:, :, 2] / 256 - 32768


def mercator(lon, lat):
    # Longitude and unwrapped spherical Mercator northing in degrees.
    return np.asarray(lon), np.degrees(np.arcsinh(np.tan(np.radians(lat))))


def project(geom, proj):
    return transform(geom, lambda coords: np.column_stack(proj(coords[:, 0], coords[:, 1])))


def elevation(x, y, nearest=False):
    # Web Mercator raster coordinates. Preserve original nearest pixel sampling
    # on the transect, and interpolate the surrounding terrain at pixel centres.
    z = 2**ZOOM * 256
    u, v = (x + 180) * z / 360, (180 - y) * z / 360
    i0, j0 = math.floor((u.min() - 1) / 256), math.floor((v.min() - 1) / 256)
    i1, j1 = math.floor((u.max() + 1) / 256), math.floor((v.max() + 1) / 256)
    grid = np.block([[tile(i, j) for i in range(i0, i1 + 1)] for j in range(j0, j1 + 1)])
    v, u = v - j0 * 256, u - i0 * 256
    if nearest:
        return grid[v.astype(int), u.astype(int)]
    row, col = (v - .5).astype(int), (u - .5).astype(int)
    a, b = u - .5 - col, v - .5 - row
    upper = grid[row, col] * (1 - a) + grid[row, col + 1] * a
    lower = grid[row + 1, col] * (1 - a) + grid[row + 1, col + 1] * a
    return upper * (1 - b) + lower * b


def boundary():
    inputs = read(BASIN_LOCK)
    for part in inputs["members"]:
        assert digest(part["path"]) == part["sha256"]
    shp = next(item for item in inputs["members"] if item["path"].endswith(".shp"))
    shapes = {}
    with shapefile.Reader(shp["path"]) as reader:
        for row in reader.iterShapeRecords(fields=inputs["selectedFields"]):
            if row.record.HYBAS_ID in {4030007850, 4030009880}:
                shapes[row.record.PFAF_ID] = shape(row.shape.__geo_interface__)
    extent = box(104, 32, 111, 36)
    edge = line_merge(shapes[432].boundary.intersection(shapes[434].boundary).intersection(extent))
    route = LineString([(p["lon"], p["lat"]) for p in POINTS])
    crossing = route.intersection(edge)
    assert crossing.geom_type == "Point"
    assert crossing.distance(Point(ROUTE["divide"]["lon"], ROUTE["divide"]["lat"])) < .00005
    return edge


def local_model():
    # Azimuthal equidistant centred on Xi'an, then rotate the horizontal axes.
    # With 200 intervals the central row coincides with the existing WGS84
    # profile. x increases Xi'an -> Hanzhong. y increases toward the northwest.
    start, end = POINTS[0], POINTS[-1]
    azimuth, _, distance = GEOD.inv(start["lon"], start["lat"], end["lon"], end["lat"])
    step = distance / (len(POINTS) - 1)
    grid = "+proj=aeqd +lat_0={} +lon_0={} +datum=WGS84 +units=m".format(start["lat"], start["lon"])
    projection = Transformer.from_crs(4326, grid, always_xy=True)
    angle = math.radians(azimuth)
    sine, cosine = math.sin(angle), math.cos(angle)
    margin, radius = 21, 67
    width, height = len(POINTS) + 2 * margin, 2 * radius + 1
    x, y = np.meshgrid(np.arange(width) - margin, np.arange(height) - radius)
    lons, lats = projection.transform((x * sine + y * cosine) * step,
                                      (x * cosine - y * sine) * step, direction="INVERSE")
    coords = mercator(lons, lats)
    z = elevation(*coords)
    z[radius] = elevation(coords[0][radius], coords[1][radius], nearest=True)
    ints = np.rint(z).astype("<u2")
    for k, p in enumerate(POINTS):
        assert abs(lons[radius, k + margin] - p["lon"]) < 1e-5
        assert abs(lats[radius, k + margin] - p["lat"]) < 1e-5
        assert int(ints[radius, k + margin]) == p["elevation"]
    assert ints.min() > 0 and ints.max() < 5000
    (OUT / "relief.u16").write_bytes(ints.tobytes())

    def local(lon, lat):
        east, north = projection.transform(lon, lat)
        return ((sine * np.asarray(east) + cosine * np.asarray(north)) / step + margin,
                (cosine * np.asarray(east) - sine * np.asarray(north)) / step + radius)

    edge = project(boundary(), local).intersection(box(0, 0, width - 1, height - 1))
    assert edge.geom_type == "LineString"
    exact = edge.intersection(LineString([(margin, radius), (width - 1 - margin, radius)]))
    km = (exact.x - margin) * step / 1000
    assert abs(ROUTE["divide"]["km"] - km) < .01
    # Keep the exact intersection as a vertex so the cut face meets the line.
    distance = edge.project(exact)
    near = substring(edge, 0, distance).simplify(.21)
    far = substring(edge, distance, edge.length).simplify(.21)
    ridge = LineString([*near.coords, *far.coords[1:]])
    return {
        "width": width, "height": height, "margin": margin, "radius": radius,
        "azimuth": round(azimuth, 3), "stepKm": round(step / 1000, 6),
        "divide": [[round(x, 2), round(y, 2)] for x, y in ridge.coords]
    }


def map_base():
    west, south, east, north = BOUNDS
    _, top = mercator(west, north)
    _, bottom = mercator(east, south)
    height = round(WIDTH * (top - bottom) / (east - west))
    dx, dy = (east - west) / WIDTH, (top - bottom) / height
    x, y = np.meshgrid(west + (np.arange(WIDTH) + .5) * dx, top - (np.arange(height) + .5) * dy)
    z = elevation(x, y)
    mask = rasterize(((project(shape(f["geometry"]).intersection(box(*BOUNDS)), mercator), 1)
                       for f in features("land") if box(*BOUNDS).intersects(shape(f["geometry"]))),
                      out_shape=(height, WIDTH), transform=from_bounds(west, bottom, east, top, WIDTH, height))
    scale = 111320 * dx * math.cos(math.radians((north + south) / 2))
    kernel = np.exp(-np.arange(-16, 17) ** 2 / 32.)
    kernel /= kernel.sum()
    smooth = lambda v: np.convolve(np.pad(v, 16, mode="symmetric"), kernel, "valid")
    coarse = np.apply_along_axis(smooth, 1, np.apply_along_axis(smooth, 0, z))
    dh, dw = np.gradient(z + 1.5 * coarse, scale)
    # Terrain illumination from the northwest, with atmospheric priority given
    # to the rivers and interactive labels drawn in the browser.
    shade = np.clip((.74 + .97 * dw + .85 * dh) / np.sqrt(1 + 3 * (dw**2 + dh**2)), .26, 1.01)
    gradient = [0, 80, 220, 470, 950, 1400, 2100, 3200, 4300]
    color_stops = ["ece4bf", "dfdfac", "c6d49b", "9aba87", "78a47b", "74a286", "a3b589", "d6c293", "f5e4ce"]
    colors = np.array([tuple(bytes.fromhex(stop)) for stop in color_stops])
    rgb = np.stack([np.interp(coarse * .4 + z * .6, gradient, colors[:, k]) for k in range(3)], axis=2)
    rgb *= (shade[:, :, None] - .74) * 1.18 + 1
    rgb += np.maximum(0, .78 - shade[:, :, None]) * np.array([4, 22, 38])
    sea = np.array([157., 201., 206.]) + np.clip((z + 70) / 70, 0, 1)[:, :, None] * np.array([15, 15, 11])
    rgb[mask == 0] = sea[mask == 0]
    Image.fromarray(np.uint8(np.clip(rgb, 0, 255))).save(OUT / "east.webp", quality=84, method=6)
    return {"bounds": BOUNDS, "width": WIDTH, "height": height}


def climate():
    assert digest(MONTHS) == CLIMATE_SHA
    with TemporaryDirectory() as temp, ZipFile(MONTHS) as archive:
        path = archive.extract("1991_2020/ensemble_mean_0p5.nc", temp)
        arrays = []
        for variable in ["air_temperature", "precipitation"]:
            with rasterio.open(f'netcdf:"{path}":{variable}') as ds:
                assert ds.count == 12 and ds.width == 720 and ds.height == 360
                assert ds.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
                assert ds.tags()["NETCDF_DIM_time_VALUES"] == "{1,2,3,4,5,6,7,8,9,10,11,12}"
                arrays.append(ds.read())
    t, p = arrays

    def sample(lon, lat):
        i, j = math.floor((90 - lat) * 2), math.floor((lon + 180) * 2)
        temp, rain = t[:, i, j].astype(float), p[:, i, j].astype(float)
        assert all(-80 < x < 60 for x in temp) and all(0 <= x < 1200 for x in rain)
        return {
            "center": [-179.75 + j * .5, 89.75 - i * .5], "temperature": temp.tolist(),
            "rain": rain.tolist(), "annual": float(rain.sum())
        }

    transect = [sample(pt["lon"], pt["lat"]) for pt in (POINTS[0], ROUTE["divide"], POINTS[-1])]
    xi = next(pt for pt in read("public/data/learning-climate.json")["places"] if pt["name"] == "西安")
    assert [round(value, 3) for value in transect[0]["temperature"]] == xi["temperature"]
    assert [round(value, 3) for value in transect[0]["rain"]] == xi["precipitation"]
    lon = 115.75
    plain = [sample(lon, 36.25 - .5 * i) for i in range(10)]
    huai = next(row for row in features("rivers") if row["id"] == "river-huai")
    river = shape(huai["geometry"]).intersection(LineString([(lon, 31), (lon, 37)]))
    assert river.geom_type == "Point" and 32.25 < river.y < 32.75
    assert plain[1]["temperature"][0] < 0 < plain[2]["temperature"][0]
    assert plain[4]["annual"] < 800 < plain[5]["annual"]
    return {
        "stations": transect, "huai": [lon, round(river.y, 4)],
        "plain": [{"latitude": pt["center"][1], "january": pt["temperature"][0],
                   "annual": pt["annual"]} for pt in plain]
    }


def water_paths():
    # Keep segmented waterways segmented. Do not draw links across small
    # positional discontinuities in the generalized Natural Earth vectors.
    streams = {f["id"]: shape(f["geometry"]) for f in features("rivers")}
    wei = streams["river-wei"]
    han = list(streams["river-han-270"].geoms)
    yellow = list(streams["river-yellow-river"].geoms)
    yangtze = list(streams["river-yangtze"].geoms)
    assert wei.coords[-1][0] > 110 and yellow[6].coords[0][0] > 110
    assert yellow[5].coords[-1][0] > 119
    assert han[1].coords[0][0] < 107.03 and han[3].coords[-1][0] > 114
    crossing = lambda ln, lon: ln.intersection(LineString([(lon, 29), (lon, 37)]))
    def downstream(ln, lon):
        p = crossing(ln, lon)
        assert p.geom_type == "Point"
        return substring(ln, ln.project(p), ln.length)

    def lines(rows):
        pieces = []
        for line in rows:
            section = line.intersection(box(*BOUNDS))
            if section.is_empty:
                continue
            for piece in (section.geoms if hasattr(section, "geoms") else [section]):
                if piece.geom_type == "LineString":
                    pieces.append([[round(x, 4), round(y, 4)] for x, y in piece.coords])
        return pieces

    return {
        "wei": lines([downstream(wei, 108.94)]),
        "yellow": lines([yellow[6], yellow[5]]),
        "han": lines(han),
        "yangtze": lines([*yangtze[:7], yangtze[8]]),
        "other": lines([wei, yellow[3], streams["river-huai"], streams["river-hudi"]])
    }


def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    READING.mkdir(parents=True, exist_ok=True)
    data = {"model": local_model(), "map": map_base(), "water": water_paths(), "climate": climate()}
    write(GEO, data)
    sources = [
        {
            "title": "Mapzen / Tilezen Terrain Tiles · Terrarium",
            "url": "https://registry.opendata.aws/terrain-tiles/",
            "license": "各原始高程源分别署名，详见 Tilezen 说明",
            "licenseUrl": "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
            "processing": "Terrarium 第 7 级，网格间距约 1 公里。按输入锁校验。区域地形图由高程分层设色并计算山影。西安至汉中沿 WGS84 大地线保留 201 个原剖面最近邻样点，两侧高程双线性取样，在倾斜视图中放大高差。"
        },
        {
            "title": "Natural Earth · 地形图陆地与河流",
            "url": "https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/",
            "license": "Public domain",
            "processing": "以 1∶5000 万陆地数据区分海陆，截取 1∶1000 万河流中与故事有关的河段，保留原线段间的间隙。东经 115.75° 的淮河位置按该线与概化河道的交点估算。"
        },
        {
            "title": "BasinATLAS v1.0 · Linke 等（2019）",
            "url": "https://doi.org/10.6084/m9.figshare.9890531.v1",
            "license": "CC BY 4.0",
            "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
            "processing": "按官方归档锁定的第 3 级几何，取 432 和 434 分区公共边的秦岭片段，转换坐标并简化显示。交点用简化前几何复核。分区底图来自 Lehner 与 Grill（2013），doi:10.1002/hyp.9740。"
        },
        {
            "title": "Beck 等（2023）· 1991–2020 月气温与降水",
            "url": "https://doi.org/10.1038/s41597-023-02549-6",
            "license": "CC BY 4.0",
            "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
            "processing": "V3，2026 年 1 月修正版，0.5° 格网。提取剖面三处所在格的 12 个月均值和东经 115.75° 的十个相邻格点。月降水相加得到年降水，格网值不代表山顶或气象站的实测值。"
        },
        {
            "title": "© OpenStreetMap 贡献者 · 汉江、长江河道",
            "url": "https://www.openstreetmap.org/copyright",
            "license": "ODbL 1.0",
            "licenseUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
            "processing": "区域地图单独读取本站 2026 年 11 月 30 日快照，使用从汉中经武汉到长江口的简化河段，河口只取一条出海水道。"
        }
    ]
    inputs = [PROFILE, BASIN_LOCK, TILE_LOCK, Path("public/data/land.geojson"),
              Path("public/data/rivers.geojson"), Path("public/explore-data/yangtze/reaches.geojson")]
    outputs = [GEO, OUT / "relief.u16", OUT / "east.webp"]
    write(PROVENANCE, {
        "sources": sources, "inputs": {str(path): digest(path) for path in inputs},
        "tileKeys": sorted(TILES_USED), "beckArchiveSha256": CLIMATE_SHA,
        "outputs": {str(path): digest(path) for path in outputs}
    }, pretty=True)
    print("Verified 201 elevations, unabridged basin crossing, climate cells and river transect.")
    for p in outputs:
        print(p, p.stat().st_size, digest(p))


if __name__ == "__main__":
    generate()
