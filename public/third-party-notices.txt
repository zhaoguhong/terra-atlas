# 第三方声明 · Terra Atlas

运行时依赖及其安装依赖树的许可和版权声明按本项目安装版本核对，核对日期为 2026-10-09。部分辅助包可能不进入浏览器产物。地理数据与影像的补充说明更新于 2026-12-26。本文档随静态站点以 `third-party-notices.txt` 提供。

## 地图数据

### 可选在线详细底图与三维地形

[OpenFreeMap](https://openfreemap.org/) 提供按视野读取的在线矢量瓦片，来源为 [OpenStreetMap](https://www.openstreetmap.org/copyright)（ODbL）与 [OpenMapTiles](https://openmaptiles.org/) 的数据处理体系。在线详细地图显示 OpenMapTiles 与 OpenStreetMap 的署名及链接。本站为其数据编写简洁样式，不复制完整全球归档、第三方样式或地名知识卡；服务的动态更新时间不等于本站精选内容的核验时期。

[Mapterhorn](https://mapterhorn.com/data-access/) 提供真实 Terrarium RGB 高程瓦片，用于可选三维地形和阴影。基础源包括 [Copernicus GLO-30](https://github.com/mapterhorn/mapterhorn/blob/main/source-catalog/glo30/metadata.json)，名义30米，为含植被与建筑表面的地表模型；不同区域还有不同精度的原始数据。瓦片像素间距不等于源数据精度，地形展示不能代替正式海拔测量。数据分别遵守 [Mapterhorn 原始来源署名与许可](https://mapterhorn.com/attribution/)，不将整套地形数据称作统一 BSD 或 CC BY 许可。

上述两项均直接由浏览器访问提供者的公开服务，未新增运行时软件依赖；在线瓦片不进入源码或静态发布包。地图资源、输入版本说明和处理记录见 `data/online-map-sources.json`。Mapterhorn 在线地形与本地 Mapzen 点查使用不同来源，保留各自说明。

### 汉江与长江沿河追踪

© OpenStreetMap contributors。示范河段采用 Geofabrik 中国 2026-11-30 快照，选取汉江和长江两条 waterway 关系的主水道。本站按相邻原始节点提取有向路径并简化线形，派生河段按 ODbL 1.0 提供。[OpenStreetMap 署名](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · 水道、输入和校验记录见站点 `data/river-trace/sources.json`。

### Natural Earth

陆地、国家轮廓、河流、湖泊、山峰、自然区域与 Natural Earth I 地形底图来自 [Natural Earth](https://www.naturalearthdata.com/)，属于**公共领域（Public domain）**。归属及使用条件：[Natural Earth terms of use](https://www.naturalearthdata.com/about/terms-of-use/)。

陆地和国家轮廓采用 1:5000 万矢量，其他自然地理图层采用 1:1000 万矢量。自然区域通常是制图标注的概化参考范围，山脉多边形不是精确的地貌边界。源文件固定版本、下载地址、SHA-256 与中文译名／概化处理见 `public/data/sources.json`。里海湖面从 Natural Earth 50m 原始陆地的真实内环提取。

地形来自 [Natural Earth I 50m shaded relief](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-1/)，处理为 EPSG:3857、原生 0–4 级共 341 张本地 JPG 瓦片。它采用土地覆盖配色与地形阴影，不是精确高程色标。来源及原始 TIF 校验值见 `public/terrain/source.json`。

《中国近海》的量岸线实验从 Natural Earth Land 5.1.1 的 1∶1000 万陆地面截取四段大陆海岸，用 PROJ 的测地线计算比较步长。

### 白令海峡

白令海峡水域参考面来自英国海洋数据中心（British Oceanographic Data Centre，2023）的 [SeaVoX v19](https://doi.org/10.14284/590)，由 Marine Regions 分发，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本站提取 MRGID 24122，简化海岸并将坐标保留至五位小数。定位点取华盛顿大学 RUSALCA 2010 航次报告中的 A2-09 站。原始记录和修改说明见 `data/strait-reference-sources.json`。

### NASA MODIS 逐月积雪

Hall, D. K. & Riggs, G. A. (2021). *MODIS/Terra Snow Cover Monthly L3 Global 0.05Deg CMG*, Version 61. NASA National Snow and Ice Data Center Distributed Active Archive Center. 使用 2024 年 1–12 月全球资料，访问日期 2026-12-02。[数据集 DOI](https://doi.org/10.5067/MODIS/MOD10CM.061)

NASA GIBS 提供等经纬投影显示图。本站将有积雪的像元按覆盖率分为五档，以 Natural Earth 陆地作为定位底图，输出 0.25° 的学习用图。NSIDC DAAC 开放共享这些数据并要求引用创作者。[数据使用与署名](https://nsidc.org/data/data-programs/nsidc-daac/citing-nsidc-daac) · [逐月输入与校验记录](public/data/season-snow.json)

### 辅助城市、流域与板块边界

城市定位点采用Natural Earth 5.1.2固定仓库版本，公共领域；首都符号仅表示该源版本记录。

板块边界取自[USGS公开板块边界服务](https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer)，按完整ID目录分批核对，源归属：Bird, P. (2003), An updated digital model of plate boundaries, Geochemistry, Geophysics, Geosystems, DOI [10.1029/2001GC000252](https://doi.org/10.1029/2001GC000252)。使用条件参照[USGS Copyrights and Credits](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)，保留第三方原始归属。来源类别不擅自细分为俯冲与碰撞。

本地图中的汇水分区由官方 [BasinATLAS v1.0](https://www.hydrosheds.org/hydroatlas) 第 3 级单元概化。实际输入是 [HydroATLAS 1.0 的 Figshare 固定归档](https://doi.org/10.6084/m9.figshare.9890531.v1) 中的 `BasinATLAS_v10_lev03`，不是将旧 HydroBASINS 文件重新标注许可。本层使用的地图及基础字段按官方数据库发布许可处理，派生数据采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。许可全文随站提供于 `licenses/CC-BY-4.0.txt`。

引用：Linke, S. et al. (2019), Global hydro-environmental sub-basin and river reach characteristics at high spatial resolution, Scientific Data 6, 283，DOI [10.1038/s41597-019-0300-6](https://doi.org/10.1038/s41597-019-0300-6)。底层分区来源同时归属 Lehner, B. & Grill, G. (2013), Global river hydrography and network routing, Hydrological Processes 27(15), 2171–2186，DOI [10.1002/hyp.9740](https://doi.org/10.1002/hyp.9740)。

本项目保留真实几何及 HYBAS_ID、PFAF_ID、NEXT_DOWN、SUB_AREA、ENDO 五个核心字段；几何经过修复、保拓扑概化、精度量化及跨日期变更线处理，增加中文参考名称、图层颜色和面内定位点。稳定 ID 保留 `basin-hybas-` 前缀以兼容既有链接；面积来自原始 SUB_AREA，而非概化面重新计算。颜色只用于辨认分区，不表示水量。具体修改和输入输出 SHA-256 见 `data/auxiliary-sources.json`。

HydroATLAS 是汇编数据库，新增的环境属性各有其原许可（CC BY 4.0 或 ODbL 1.0），详见[归档技术说明第 4.1 节](https://ndownloader.figshare.com/files/20082110)。本图层不导入这 281 列环境属性，也不将原 HydroBASINS 独立产品或其他数据统一改用本层许可。完整输入版本、成员 CRC32／SHA-256、所选字段及许可核对记录见来源清单。原始归档和证据缓存留在私有 `data/raw/`，不会进入静态产物。

本图层按原样提供，不保证适合导航、工程或精确水文分析；上游作者和机构未对本项目的加工结果进行认可或背书。保留署名、许可与修改说明后，可按 CC BY 4.0 使用本层派生数据。

### 主题高峰参考点

十四座8000米主峰的名录口径依据 [UIAA 2023年说明](https://www.theuiaa.org/8000m-peaks/)；介绍为原创中文概述，不复制登山路线或文章。峰顶参考点采用 [Wikidata](https://www.wikidata.org/) 的明确实体与P625坐标，结构化数据按 [CC0 1.0](https://www.wikidata.org/wiki/Wikidata:Copyright) 提供。保留各实体快照版本、输入SHA-256、坐标精度及输出校验值，见 `data/theme-sources.json`。点位不表示正式测量精度或山体范围。

### Köppen–Geiger 气候分类

引用：**Beck, H. E. et al. (2023). High-resolution (1 km) Köppen-Geiger maps for 1901–2099 based on constrained CMIP6 projections. Scientific Data 10, 724.** [DOI:10.1038/s41597-023-02549-6](https://doi.org/10.1038/s41597-023-02549-6)。数据主页：[gloh2o Köppen–Geiger](https://www.gloh2o.org/koppen/)；许可：[Creative Commons Attribution 4.0 International（CC BY 4.0）](https://creativecommons.org/licenses/by/4.0/)。

本站采用 **V3 归档中的 1991–2020、官方原生 0.5°文件** `1991_2020/koppen_geiger_0p5.tif`，不是论文标题所述的 1 km 图层。官方归档下载及校验记录见 `public/data/sources.json`。本站将分类网格矢量化、合并同类区域、去除共线顶点，保留官方网格用于点查；中文分类名称为译文，颜色保留官方图例。完整分类体系为 30 类，在此分辨率出现 28 类（Csc／Cwc 未出现）。气候解释统一采用 A–E 五组与最冷月 0°C 的 C／D 分组阈值。

### 新增学习资料

人口来自欧盟委员会联合研究中心 **GHS-POP R2023A、2020、30角秒**，引用 Schiavina, M., Freire, S., MacManus, K. (2023), GHS-POP R2023A, JRC，DOI [10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE](https://doi.org/10.2905/2ff68a52-5b5b-4a22-8f40-c41da8332cfe)。许可为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，人口图层把人口估计值求和聚合至 0.5°。密度按完整格网面积计算，透明处为缺失或零值。处理及输入输出哈希见 `data/learning-data-sources.json` 和 `population/source.json`。

语言参考点来自 **Glottolog 5.3**：Hammarström, Harald & Forkel, Robert & Haspelmath, Martin & Bank, Sebastian. [Glottolog](https://glottolog.org/meta/downloads)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。仅选 language 层级，包含濒危及已消亡语言；中文标签为有限译名，其余保留原名；点位不代表语言人数或连续使用范围。 点数据文件为 `data/learning-languages.geojson.gz`。

月气温与降水来自上述 **Beck等（2023）V3、1991–2020、0.5°** 归档，采用2026年1月修正版本。图表按城市坐标所在网格取样，沿海缺失位置采用明确注明的邻近陆地网格；是格网长期估计，不是气象站实测。引用和许可同上述气候数据。

国家宗教和语言资料来自 CIA World Factbook 的固定历史镜像，CIA原政府资料为公共领域，镜像 [factbook/factbook.json](https://github.com/factbook/factbook.json/tree/144d6977b2b01ac1cbd220de754c0a005616760b) 采用CC0。保留条目时期、分母和未知值，不将混合范围或多重认同强行拆分。国家人口和城镇人口占比来自 [世界银行WDI](https://data.worldbank.org/)，2024年度，采用 [CC BY 4.0](https://datacatalog.worldbank.org/public-licenses)。固定版本、处理和哈希见 `data/country-context-sources.json` 与 `data/learning-data-sources.json`。

### 局部数字高程

珠峰与富士山区域使用 [Mapzen/Tilezen terrain tiles](https://github.com/tilezen/joerd) 的真实Terrarium高程瓦片，源数据包括 **USGS SRTM、GMTED2010与NOAA ETOPO1**（政府公共领域资料）。参考 [Mapzen terrain tiles归属要求](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。没有加入合成地形。主来源SRTM约2000年、名义约90米；瓦片像元间距约62–68米，不等于源数据精度。这两处的本地高程点查仅覆盖局部范围。读数为像元采样值。原始对象版本、源图像头部、ETag、下载地址与逐文件SHA-256见 `elevation/source.json`。

「走路线」的自选地形剖面直接读取 [Mapzen / Tilezen Terrarium 高程瓦片](https://registry.opendata.aws/terrain-tiles/)并从近邻像元取样。瓦片汇集多种来源，各区域的资料和许可见[来源清单](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。

## 知识内容与设计参考

精选知识卡片及网站解释文字为基于来源核对的原创中文摘编，并在卡片中提供参考链接。事实来源包括中国科学院、USGS、NASA、UNESCO、NOAA，以及相关流域和科研机构；完整参考清单见 `public/data/content-sources.json`。引用资料的许可不自动等同于本网站代码或数据许可；本项目未复制来源文章、教材或参考项目的代码。

地形层次及图层交互参考 [PhysicalEarth](https://github.com/jorgemelis/physicalearth)，图层工作区及信息面板参考 [TerriaJS](https://github.com/TerriaJS/terriajs)。这是设计参考；下方的软件许可声明对应本项目实际安装的依赖。

## 软件许可索引

| 软件 | 安装版本 | 核对文件与许可 |
| --- | --- | --- |
| React／React DOM | 19.3.0 | `react/LICENSE`、`react-dom/LICENSE`：MIT |
| MapLibre GL JS | 6.13.0 | `maplibre-gl/LICENSE.txt`：BSD-3-Clause；文件另含 Mapbox、glfx.js、d3-color 声明 |
| Lucide React | 1.52.0 | `lucide-react/LICENSE`：ISC；列出的 Feather 派生图标采用 MIT |
| Vite（构建工具） | 8.3.4 | `vite/LICENSE.md`：核心 MIT；其工具包内附带依赖另有 Apache-2.0、BSD-2-Clause、CC0-1.0、ISC、MIT |
| Vite React 插件（构建工具） | 6.1.2 | `@vitejs/plugin-react/LICENSE`：MIT |
| TypeScript（编译工具） | 7.0.2 | `typescript/LICENSE`：Apache-2.0 |
| Playwright Test（测试工具） | 1.64.0 | `@playwright/test/LICENSE`：Apache-2.0 |

索引路径均相对于 `node_modules/`。构建／测试工具不作为服务器或浏览器运行时随 `dist/` 部署；安装包的完整工具许可保留在其各自目录。下方许可从实际文件原文复制，包含原文件内的附加组件声明，不以 `package.json` 的许可标签替代原文。

## 运行时依赖完整声明

### @mapbox/jsonlint-lines-primitives 2.0.3

原文：`node_modules/@mapbox/jsonlint-lines-primitives/LICENSE`

```text
MIT License

Copyright (c) 2012 Zachary Carter

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


### @mapbox/point-geometry 1.1.0

原文：`node_modules/@mapbox/point-geometry/LICENSE`

```text
Copyright (c) 2024, Mapbox

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```


### @mapbox/tiny-sdf 2.3.0

原文：`node_modules/@mapbox/tiny-sdf/LICENSE.txt`

```text
BSD-2-Clause
Copyright (c) 2016-2024 Mapbox, Inc.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS “AS IS” AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```


### @mapbox/unitbezier 1.0.0

原文：`node_modules/@mapbox/unitbezier/LICENSE`

```text
BSD-2-Clause

Copyright (C) 2008 Apple Inc. All Rights Reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY APPLE INC. ``AS IS'' AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL APPLE INC. OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY
OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

Ported from Webkit
http://svn.webkit.org/repository/webkit/trunk/Source/WebCore/platform/graphics/UnitBezier.h
```


### @mapbox/vector-tile 3.0.0

原文：`node_modules/@mapbox/vector-tile/LICENSE.txt`

```text
Copyright (c) 2024, Mapbox

All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

    * Redistributions of source code must retain the above copyright notice,
      this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright notice,
      this list of conditions and the following disclaimer in the documentation
      and/or other materials provided with the distribution.
    * Neither the name of Mapbox nor the names of its contributors
      may be used to endorse or promote products derived from this software
      without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```


### @maplibre/geojson-vt 6.1.2

原文：`node_modules/@maplibre/geojson-vt/LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2025 MapLibre contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

--------------------------------------------------------------------------------

ISC License

Copyright (c) 2024, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```


### @maplibre/maplibre-gl-style-spec 26.4.4

原文：`node_modules/@maplibre/maplibre-gl-style-spec/LICENSE.txt`

```text
Copyright (c) 2020, MapLibre contributors

All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

    * Redistributions of source code must retain the above copyright notice,
      this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright notice,
      this list of conditions and the following disclaimer in the documentation
      and/or other materials provided with the distribution.
    * Neither the name of MapLibre GL JS nor the names of its contributors
      may be used to endorse or promote products derived from this software
      without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


-------------------------------------------------------------------------------

Contains code from mapbox-gl-js v1.13 and earlier

Version v1.13 of mapbox-gl-js and earlier are licensed under a BSD-3-Clause license

Copyright (c) 2020, Mapbox
Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice,
  this list of conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.
* Neither the name of Mapbox GL JS nor the names of its contributors
  may be used to endorse or promote products derived from this software
  without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE,
EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


-------------------------------------------------------------------------------

Contains code from glfx.js

Copyright (C) 2011 by Evan Wallace

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

--------------------------------------------------------------------------------

Contains a portion of d3-color https://github.com/d3/d3-color

Copyright 2010-2016 Mike Bostock
All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the author nor the names of contributors may be used to
  endorse or promote products derived from this software without specific prior
  written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```


### @maplibre/mlt 1.3.0

原文：`node_modules/@maplibre/mlt/LICENSE.txt`

```text
===== MIT License =====
MIT License

Copyright (c) 2024 MapLibre contributors

Permission is hereby granted, free of charge, to any
person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the
Software without restriction, including without
limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software
is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice
shall be included in all copies or substantial portions
of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT
SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR
IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.

===== Apache License 2.0 =====
                              Apache License
                        Version 2.0, January 2004
                     http://www.apache.org/licenses/

TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

1. Definitions.

   "License" shall mean the terms and conditions for use, reproduction,
   and distribution as defined by Sections 1 through 9 of this document.

   "Licensor" shall mean the copyright owner or entity authorized by
   the copyright owner that is granting the License.

   "Legal Entity" shall mean the union of the acting entity and all
   other entities that control, are controlled by, or are under common
   control with that entity. For the purposes of this definition,
   "control" means (i) the power, direct or indirect, to cause the
   direction or management of such entity, whether by contract or
   otherwise, or (ii) ownership of fifty percent (50%) or more of the
   outstanding shares, or (iii) beneficial ownership of such entity.

   "You" (or "Your") shall mean an individual or Legal Entity
   exercising permissions granted by this License.

   "Source" form shall mean the preferred form for making modifications,
   including but not limited to software source code, documentation
   source, and configuration files.

   "Object" form shall mean any form resulting from mechanical
   transformation or translation of a Source form, including but
   not limited to compiled object code, generated documentation,
   and conversions to other media types.

   "Work" shall mean the work of authorship, whether in Source or
   Object form, made available under the License, as indicated by a
   copyright notice that is included in or attached to the work
   (an example is provided in the Appendix below).

   "Derivative Works" shall mean any work, whether in Source or Object
   form, that is based on (or derived from) the Work and for which the
   editorial revisions, annotations, elaborations, or other modifications
   represent, as a whole, an original work of authorship. For the purposes
   of this License, Derivative Works shall not include works that remain
   separable from, or merely link (or bind by name) to the interfaces of,
   the Work and Derivative Works thereof.

   "Contribution" shall mean any work of authorship, including
   the original version of the Work and any modifications or additions
   to that Work or Derivative Works thereof, that is intentionally
   submitted to Licensor for inclusion in the Work by the copyright owner
   or by an individual or Legal Entity authorized to submit on behalf of
   the copyright owner. For the purposes of this definition, "submitted"
   means any form of electronic, verbal, or written communication sent
   to the Licensor or its representatives, including but not limited to
   communication on electronic mailing lists, source code control systems,
   and issue tracking systems that are managed by, or on behalf of, the
   Licensor for the purpose of discussing and improving the Work, but
   excluding communication that is conspicuously marked or otherwise
   designated in writing by the copyright owner as "Not a Contribution."

   "Contributor" shall mean Licensor and any individual or Legal Entity
   on behalf of whom a Contribution has been received by Licensor and
   subsequently incorporated within the Work.

2. Grant of Copyright License. Subject to the terms and conditions of
   this License, each Contributor hereby grants to You a perpetual,
   worldwide, non-exclusive, no-charge, royalty-free, irrevocable
   copyright license to reproduce, prepare Derivative Works of,
   publicly display, publicly perform, sublicense, and distribute the
   Work and such Derivative Works in Source or Object form.

3. Grant of Patent License. Subject to the terms and conditions of
   this License, each Contributor hereby grants to You a perpetual,
   worldwide, non-exclusive, no-charge, royalty-free, irrevocable
   (except as stated in this section) patent license to make, have made,
   use, offer to sell, sell, import, and otherwise transfer the Work,
   where such license applies only to those patent claims licensable
   by such Contributor that are necessarily infringed by their
   Contribution(s) alone or by combination of their Contribution(s)
   with the Work to which such Contribution(s) was submitted. If You
   institute patent litigation against any entity (including a
   cross-claim or counterclaim in a lawsuit) alleging that the Work
   or a Contribution incorporated within the Work constitutes direct
   or contributory patent infringement, then any patent licenses
   granted to You under this License for that Work shall terminate
   as of the date such litigation is filed.

4. Redistribution. You may reproduce and distribute copies of the
   Work or Derivative Works thereof in any medium, with or without
   modifications, and in Source or Object form, provided that You
   meet the following conditions:

   (a) You must give any other recipients of the Work or
       Derivative Works a copy of this License; and

   (b) You must cause any modified files to carry prominent notices
       stating that You changed the files; and

   (c) You must retain, in the Source form of any Derivative Works
       that You distribute, all copyright, patent, trademark, and
       attribution notices from the Source form of the Work,
       excluding those notices that do not pertain to any part of
       the Derivative Works; and

   (d) If the Work includes a "NOTICE" text file as part of its
       distribution, then any Derivative Works that You distribute must
       include a readable copy of the attribution notices contained
       within such NOTICE file, excluding those notices that do not
       pertain to any part of the Derivative Works, in at least one
       of the following places: within a NOTICE text file distributed
       as part of the Derivative Works; within the Source form or
       documentation, if provided along with the Derivative Works; or,
       within a display generated by the Derivative Works, if and
       wherever such third-party notices normally appear. The contents
       of the NOTICE file are for informational purposes only and
       do not modify the License. You may add Your own attribution
       notices within Derivative Works that You distribute, alongside
       or as an addendum to the NOTICE text from the Work, provided
       that such additional attribution notices cannot be construed
       as modifying the License.

   You may add Your own copyright statement to Your modifications and
   may provide additional or different license terms and conditions
   for use, reproduction, or distribution of Your modifications, or
   for any such Derivative Works as a whole, provided Your use,
   reproduction, and distribution of the Work otherwise complies with
   the conditions stated in this License.

5. Submission of Contributions. Unless You explicitly state otherwise,
   any Contribution intentionally submitted for inclusion in the Work
   by You to the Licensor shall be under the terms and conditions of
   this License, without any additional terms or conditions.
   Notwithstanding the above, nothing herein shall supersede or modify
   the terms of any separate license agreement you may have executed
   with Licensor regarding such Contributions.

6. Trademarks. This License does not grant permission to use the trade
   names, trademarks, service marks, or product names of the Licensor,
   except as required for reasonable and customary use in describing the
   origin of the Work and reproducing the content of the NOTICE file.

7. Disclaimer of Warranty. Unless required by applicable law or
   agreed to in writing, Licensor provides the Work (and each
   Contributor provides its Contributions) on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
   implied, including, without limitation, any warranties or conditions
   of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
   PARTICULAR PURPOSE. You are solely responsible for determining the
   appropriateness of using or redistributing the Work and assume any
   risks associated with Your exercise of permissions under this License.

8. Limitation of Liability. In no event and under no legal theory,
   whether in tort (including negligence), contract, or otherwise,
   unless required by applicable law (such as deliberate and grossly
   negligent acts) or agreed to in writing, shall any Contributor be
   liable to You for damages, including any direct, indirect, special,
   incidental, or consequential damages of any character arising as a
   result of this License or out of the use or inability to use the
   Work (including but not limited to damages for loss of goodwill,
   work stoppage, computer failure or malfunction, or any and all
   other commercial damages or losses), even if such Contributor
   has been advised of the possibility of such damages.

9. Accepting Warranty or Additional Liability. While redistributing
   the Work or Derivative Works thereof, You may choose to offer,
   and charge a fee for, acceptance of support, warranty, indemnity,
   or other liability obligations and/or rights consistent with this
   License. However, in accepting such obligations, You may act only
   on Your own behalf and on Your sole responsibility, not on behalf
   of any other Contributor, and only if You agree to indemnify,
   defend, and hold each Contributor harmless for any liability
   incurred by, or claims asserted against, such Contributor by reason
   of your accepting any such warranty or additional liability.

END OF TERMS AND CONDITIONS

APPENDIX: How to apply the Apache License to your work.

   To apply the Apache License to your work, attach the following
   boilerplate notice, with the fields enclosed by brackets "[]"
   replaced with your own identifying information. (Don't include
   the brackets!)  The text should be enclosed in the appropriate
   comment syntax for the file format. We also recommend that a
   file or class name and description of purpose be included on the
   same "printed page" as the copyright notice for easier
   identification within third-party archives.

Copyright 2024 MapLibre contributors

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```


### @maplibre/vt-pbf 4.3.2

原文：`node_modules/@maplibre/vt-pbf/LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2025 MapLibre contributors

Copyright (c) 2015 Anand Thakker

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

--------------------------------------------------------------------------------

Contains geojson_wrapper.js from https://github.com/mapbox/mapbox-gl-js

Copyright (c) 2014, Mapbox

All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

    * Redistributions of source code must retain the above copyright notice,
      this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright notice,
      this list of conditions and the following disclaimer in the documentation
      and/or other materials provided with the distribution.
    * Neither the name of Mapbox GL JS nor the names of its contributors
      may be used to endorse or promote products derived from this software
      without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```


### @types/geojson 7946.0.16

原文：`node_modules/@types/geojson/LICENSE`

```text
    MIT License

    Copyright (c) Microsoft Corporation.

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE
```


### bidi-js 1.1.0

原文：`node_modules/bidi-js/LICENSE.txt`

```text
Copyright (c) 2021 Jason Johnston

MIT License

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```


### earcut 3.2.4

原文：`node_modules/earcut/LICENSE`

```text
ISC License

Copyright (c) 2026, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```


### gl-matrix 3.4.4

原文：`node_modules/gl-matrix/LICENSE.md`

```text
Copyright (c) 2015-2025, Brandon Jones, Colin MacKenzie IV.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```


### json-stringify-pretty-compact 4.0.0

原文：`node_modules/json-stringify-pretty-compact/LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2014, 2016, 2017, 2019, 2021, 2022 Simon Lydell

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```


### kdbush 4.1.0

原文：`node_modules/kdbush/LICENSE`

```text
ISC License

Copyright (c) 2026, Vladimir Agafonkin

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```


### lucide-react 1.52.0

原文：`node_modules/lucide-react/LICENSE`

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


### maplibre-gl 6.13.0

原文：`node_modules/maplibre-gl/LICENSE.txt`

```text
Copyright (c) 2023, MapLibre contributors

All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

    * Redistributions of source code must retain the above copyright notice,
      this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright notice,
      this list of conditions and the following disclaimer in the documentation
      and/or other materials provided with the distribution.
    * Neither the name of MapLibre GL JS nor the names of its contributors
      may be used to endorse or promote products derived from this software
      without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


-------------------------------------------------------------------------------

Contains code from mapbox-gl-js v1.13 and earlier

Version v1.13 of mapbox-gl-js and earlier are licensed under a BSD-3-Clause license

Copyright (c) 2020, Mapbox
Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice,
  this list of conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.
* Neither the name of Mapbox GL JS nor the names of its contributors
  may be used to endorse or promote products derived from this software
  without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE,
EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


-------------------------------------------------------------------------------

Contains code from glfx.js

Copyright (C) 2011 by Evan Wallace

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

--------------------------------------------------------------------------------

Contains a portion of d3-color https://github.com/d3/d3-color

Copyright 2010-2016 Mike Bostock
All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the author nor the names of contributors may be used to
  endorse or promote products derived from this software without specific prior
  written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```


### minimist 1.2.8

原文：`node_modules/minimist/LICENSE`

```text
This software is released under the MIT license:

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```


### murmurhash-js 1.0.0

安装包无独立 LICENSE 文件；原文来自 `node_modules/murmurhash-js/README.md` 的许可段落。

```text
Copyright (c) 2011 Gary Court

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```


### pbf 5.1.2

原文：`node_modules/pbf/LICENSE`

```text
Copyright (c) 2026, Mapbox
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of pbf nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```


### potpack 2.1.0

原文：`node_modules/potpack/LICENSE`

```text
ISC License

Copyright (c) 2025, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```


### protocol-buffers-schema 3.6.1

原文：`node_modules/protocol-buffers-schema/LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2014 Mathias Buus

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```


### quickselect 3.0.0

原文：`node_modules/quickselect/LICENSE`

```text
ISC License

Copyright (c) 2024, Vladimir Agafonkin

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```


### react 19.3.0

原文：`node_modules/react/LICENSE`

```text
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


### react-dom 19.3.0

原文：`node_modules/react-dom/LICENSE`

```text
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


### require-from-string 2.0.2

原文：`node_modules/require-from-string/license`

```text
The MIT License (MIT)

Copyright (c) Vsevolod Strukchinsky <floatdrop@gmail.com> (github.com/floatdrop)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```


### resolve-protobuf-schema 2.1.0

原文：`node_modules/resolve-protobuf-schema/LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2014 Mathias Buus

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```


### scheduler 0.28.0

原文：`node_modules/scheduler/LICENSE`

```text
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


### tinyqueue 3.0.0

原文：`node_modules/tinyqueue/LICENSE`

```text
ISC License

Copyright (c) 2017, Vladimir Agafonkin

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```


## Glottography language areas

Language-area geometries are derived from Glottography v2.0, archived at https://doi.org/10.5281/zenodo.18613195, commit 20102238acf12a2b82bd4d752356687ee2acfd6d. Licensed under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). Original source: Asher, R. E. & Christopher J. Moseley (eds.) (2007), Atlas of the World’s Languages, 2nd edn., Routledge. Digital dataset: The Glottography Consortium (2026). Only contemporary, language-level areas are used. Terra Atlas simplifies geometry for regional viewing and connects language names/families to Glottolog 5.3. Processing, input hashes and verification records are documented in /data/language-area-sources.json. The downloadable geometry file is `data/language-areas.geojson.gz`.

## Unicode CLDR and language classification

World language overview uses Unicode CLDR 48 territory language estimates and Chinese display names, Copyright © 2004–2025 Unicode, Inc., under the Unicode License V3. The complete notice is distributed at `public/licenses/Unicode-3.0.txt`. Source and input hashes: `public/data/language-overview-sources.json`.

IANA Language Subtag Registry (File-Date: 2026-09-17) supplies factual language identifiers and macrolanguage relationships, joined by exact ISO codes. See https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry and RFC 5646. These presentation groups do not alter Glottography geometries or Glottolog identifiers.

### 中国四大地理区参考面

`data/china-reference-regions.geojson` 改编自 **Jiang, R., Zhang, G., Wang, S., Xue, B., Xie, Z., Yu, T., Wang, K., Ding, J., and Zhu, X. (2023)**, *Characteristics of cloud-to-ground lightning (CG) and differences between +CG and −CG strokes in China regarding the China National Lightning Detection Network*, NHESS 23, 3747–3759，**图2**，[DOI:10.5194/nhess-23-3747-2023](https://doi.org/10.5194/nhess-23-3747-2023)，原作与本项改编采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

本项目仅数字化图示中的北方、南方、西北和青藏四区分界，经图中经纬网配准，再裁剪到本站既有Natural Earth国家轮廓（公共领域），未导入闪电观测或其栅格值。共同分界共用一条线，保留原图概化口径；这不是作者提供的GIS边界文件，也不是官方划界或实测边界。作者与其机构未对本改编进行认可。原始PDF哈希、数字化输入、投影配准参数、输出哈希与验证见 `data/china-reference-region-sources.json`；全国尺度学习适用，不用于地方归属判定或面积统计。

## 内蒙古高原地貌参考面

`public/data/landform-reference-regions.geojson` 与 `scripts/landform-reference-digitization.json` 改编自 **Zhang, G., Liu, Y., Chen, Z., Xu, Z., Yuan, Y., Wang, S., Lian, W., Xu, H., Ding, Z., and Wang, R. (2025)**, *Production and Analysis of a Landslide Susceptibility Map Covering Entire China*, Remote Sensing 17(9), 1615，**图2的III-C内蒙古高原区**，名称对应原文表1，[DOI:10.3390/rs17091615](https://doi.org/10.3390/rs17091615)。原作与本项改编采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。论文沿用Li等（2013）的地貌分区方案；本项目未复制滑坡样本或易发性栅格，也未用蒙古高原、内蒙古自治区或湖区研究范围替代该地貌单元。

本项目按原图8个经度刻度和4个纬度刻度配准，数字化已发表的内部分界；图中两处分离的III-C区域分别处理，国界外缘裁剪到本站既有Natural Earth中国陆地轮廓（公共领域），剔除不同概化国界造成的微小离散裁剪碎片。它是全国尺度的图示参考范围，不是作者发布的GIS边界、官方地貌划界或精确面积统计范围。原作者及机构未认可本改编。原图哈希、数字化线迹、配准参数、输出哈希和验证见 `public/data/landform-reference-region-sources.json`；原图缓存不随站点公开，生成脚本代码本身采用MIT。

## Topic reading photographs and original diagrams

NASA satellite imagery and International Space Station photography are credited to the individual teams in the figure captions and `licenses/reading-images.txt`. Observation dates, original downloads, hashes and processing are recorded in `data/reading/earth-observations.json` and `data/reading/field-studies/photographs.json`. [NASA imagery guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) apply. The ASTER views of the Yarlung Tsangpo and Lhasa credit NASA/GSFC/METI/ERSDAC/JAROS and the U.S./Japan ASTER Science Team. The Lhasa image was created by Jesse Allen.

The nine Wikimedia Commons photographs in `public/media/reading/` are attributed individually in `src/data/reading-media.json`, `public/data/reading-sources.json`, and the bundled `licenses/reading-images.txt`. They retain their respective CC0, CC BY, CC BY-SA, or Free Art License terms. Their source authors and licence links appear beside the reading figures. Wikimedia Commons thumbnails or original files are bundled without alteration of the pictured scene. These photographs are not relicensed under the project’s original-content licence.

The [San Francisco tide gauge photograph](https://oceanservice.noaa.gov/facts/tide-gauge.html) by NOAA National Ocean Service is included unchanged under its [public-domain terms](https://oceanservice.noaa.gov/about/faq.html).

The Alto Patache fog collectors are shown in [Figure 1 of Albornoz, del Río, Carter, Escobar & Vásquez (2023)](https://doi.org/10.3390/su152215720), *Fog Water Collection for Local Greenhouse Vegetable Production in the Atacama Desert*, Sustainability 15, 15720. Terra Atlas resized the full image and converted it to WebP under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Original teaching illustrations and explanatory SVG artwork by Terra Atlas are licensed under CC BY 4.0. The geographic data used in maps retain the source terms listed here. Figure-specific sources and processing are recorded in `data/reading-sources.json`.

## 互动地理与专题目录

互动作品和文中实验的原始数据、处理记录与校验值见 `data/explore-sources.json`。目录中七大洲和五大洋使用原始专题图，其余专题封面和部分窄屏插图从原配图等比例缩小并转成 WebP。互动目录缩略图沿用相应作品的数据和影像署名。逐图作者、原作和许可见 `licenses/reading-images.txt` 及 `data/reading-sources.json`。

- 长江与汉江观察线来自 Geofabrik 分发的 OpenStreetMap 中国快照，© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。本站选取首尾相连的水道，按原始节点计算分段距离后简化线形。派生数据按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，可从 `explore-data/yangtze/reaches.geojson` 下载。版本与修改记录见同目录的 `sources.json`。
- 秦岭剖面、长江地形、海峡局部图及省区样线采用 [Mapzen / Tilezen Terrarium](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) 数据，按需采样、设色和晕渲。地球纹理、陆地与水系取自公有领域的 Natural Earth。港间距离引用苏伊士运河管理局公布的海里数，示意航线由本站另行绘制。
- 秦岭以 BasinATLAS v1.0 第 3 级流域核对水系，气候对照取 Beck 等（2023）V3 的 1991–2020 年格网。胡焕庸线互动把 GHS-POP R2023A 的 2020 年人口按像元中心汇入等积格网。各数据沿用上文所列作者、版本与 CC BY 4.0 许可。
- 横穿中国剖面使用上述高程、气候、人口、长江与汉江观察线和 Natural Earth 轮廓。高铁网在同一人口格网上估算与线路的距离。河西走廊使用上述高程、气候及 [ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) 的第 40 类耕地和第 30 类草地，按半度格统计分类像元并合成透明图层。Zanaga 等，© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- 河西三条河道与高铁线路及相应互动目录地图使用 OpenStreetMap 数据，© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。选取并简化的河道和重投影后的高铁线形、邻近格网索引按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。派生数据可从站点 `explore-data/hexi/rivers.geojson` 和 `explore-data/rail/tracks.json.gz` 下载。
- 四川盆地与四城对照的河道来自 Geofabrik 中国 2026-11-30 快照，© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。本站裁切并简化河道，保留汇流点。四川盆地选取 12 个水道关系，简化容差 350 米，四城选取指定河道，容差 80 米。两份派生数据库按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，可从站点 `/explore-data/sichuan/rivers.json` 和 `/explore-data/city-shape/rivers.json` 下载。
- 中国粮仓引用国家统计局 2020 至 2026 年粮食产量公告表 1 和表 2 的统计数字。本站保留原单位及各年公告精度，按地区制图并计算全国占比。逐年原表链接见互动来源清单和作品页。
- 卫星影像对照采用 NASA 影像。马莫雷河与咸海由 NASA Earth Observatory 的 Jesse Allen 制作，分别使用 USGS Landsat 与 LAADS 数据。塔里木盆地由 NASA Goddard Space Flight Center 的 MODIS Rapid Response Team 制作。拉斯维加斯由 NASA 的 Jesse Allen 与 Robert Simmon 使用 USGS 提供的 Landsat 5 数据制作。[NASA 影像使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/)适用。

## 专题实验与区域数据

本节的 ETOPO、ComCat、海冰、海温、探空、再分析和历史风暴数据均于 2026-12-26 访问。各产品使用的子集及转换方式如下。

### 地形、人口与建成区

- 四川盆地按 1 千米间距取样 [Mapzen / Tilezen](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) 高程，用 12 千米和 36 千米等积方格对照起伏和人口。等高线与中国地势三级阶梯也取自 Mapzen / Tilezen。高程处理归属 Mapzen / Tilezen，SRTM、GMTED2010 来自 USGS，ETOPO1 来自 NOAA。四川和澳大利亚的人口均由上列 JRC **GHS-POP R2023A**（2020 年，CC BY 4.0）按像元中心汇总，澳大利亚另按距概化海岸和城市点的距离分组。
- 广州、韶关、成都、兰州的建筑覆盖率由 2020 年 100 米建筑面积聚合至 250 米格。Pesaresi, M. & Politis, P. (2023), **GHS-BUILT-S R2023A**, European Commission, Joint Research Centre (JRC)，[数据集 DOI](https://doi.org/10.2905/9F06F36F-4B11-47EC-ABB0-4F8B7B1D72EA)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- 四城的分格平均高程和川藏剖面的采样、晕渲取自 [Copernicus DEM GLO-90 地表模型（2021 年版）](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)。两处加工数据保留以下声明。

> produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

- NOAA National Centers for Environmental Information (2022), [ETOPO 2022 15 Arc-Second Global Relief Model](https://doi.org/10.25921/fd45-gt74)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。本站使用 v1 的 60 角秒表面高程，截取海底剖面、日本列岛、智利、南阿尔卑斯山及尼罗河等区域，取样、设色或晕渲。
- U.S. Geological Survey (2017), [ANSS Comprehensive Catalog (ComCat)](https://doi.org/10.5066/F7MS3QZH)。本站选取 2025 年南纬 21°–24°、西经 72°–66°、震级至少 4.0 的 258 条已复核地震记录绘制震源剖面。定位和震级来源均为 USGS，适用[美国公有领域说明](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)。日本东北的活火山与 2011 年地震位置据日本气象厅资料重绘，遵循[公共数据利用规约第 1.0 版](https://www.jma.go.jp/jma/kishou/info/coment.html)。

### 海洋、冰雪与天气

- Huang, B., C. Liu, V. Banzon, E. Freeman, G. Graham, B. Hankins, T. M. Smith & H.-M. Zhang (2020), [NOAA 0.25-degree Daily Optimum Interpolation Sea Surface Temperature (OISST), Version 2.1](https://doi.org/10.25921/RE9P-PT57), NOAA NCEI。海温图取 [NOAA PSL 的 1991–2020 年全球逐月常年值](https://psl.noaa.gov/data/gridded/data.noaa.oisst.v2.highres.html)，重排经纬度并量化至 0.1°C。Data provided by the NOAA PSL, Boulder, Colorado, USA.
- Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. & Stafford, T. (2025), [Sea Ice Index, G02135, Version 4](https://doi.org/10.7265/a98x-0f50), National Snow and Ice Data Center, Boulder, Colorado, USA。取 1979–2025 年南北半球月均海冰范围，换算面积单位并保留缺测。[NSIDC 引用政策](https://nsidc.org/about/data-use-and-copyright)。
- [NOAA CO-OPS](https://api.tidesandcurrents.noaa.gov/api/prod/) 旧金山站（9414290）与波士顿站（8443970）的 2022 年已核验逐时水位和天文潮预报，采用各站平均高高潮面（MHHW）作为基准。本站平移实测序列后统计超过参考线的整点数。[NOAA National Ocean Service 使用说明](https://oceanservice.noaa.gov/about/faq.html)。
- [NOAA 国家飓风中心（NHC）大西洋 HURDAT2](https://www.nhc.noaa.gov/data/) 的伊莎贝尔（AL132003）轨迹经单位换算后制图。引用 Landsea, C. W. & J. L. Franklin (2013), *Monthly Weather Review* 141, 3576–3592。[NOAA/NWS/NCEP Climate Prediction Center](https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt) 的 ERSSTv6 月距平与海洋尼诺指数用于重绘 1950–2025 年历史变化。以上美国国家气象局资料遵循[公有领域与使用说明](https://www.weather.gov/disclaimer)。
- 月气温、降水和气候分类沿用上列 Beck 等（2023）V3、1991–2020 年 0.5° 数据（CC BY 4.0）。中国四季的漠河定位点取自 [NOAA NCEI ISD](https://www.ncei.noaa.gov/products/land-based-station/integrated-surface-database) 站号 501360-99999。撒哈拉与亚马孙另取 [NCEP/NCAR Reanalysis 1](https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.html) 的同期整层水汽量和 500 百帕垂直速度。NCEP Reanalysis data provided by the NOAA PSL, Boulder, Colorado, USA, from their website at https://psl.noaa.gov.
- 北大西洋冬季对照取 NASA Earth Science Division 资助的 NASA Langley Research Center [POWER 项目](https://power.larc.nasa.gov/docs/referencing/) MERRA-2 资料，按北纬 50° 九个格点的 1991–2020 年 10 米风分量计算风向。[CC BY 4.0](https://registry.opendata.aws/nasa-power/)。
- 新西兰南阿尔卑斯山两侧的站点月雨量和降水日数取自 [Earth Sciences New Zealand (NIWA), Climate data and activities](https://niwa.co.nz/climate-and-weather/climate-data-and-activities)，按 1991–2020 年常年值求季节合计与比值，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- 智利三座机场的站点与气候常年值来自 [Dirección Meteorológica de Chile](https://climatologia.meteochile.gob.cl/)。安托法加斯塔的探空资料引自 Durre, I., X. Yin, R. S. Vose, S. Applequist, J. Arnfield, B. Korzeniewski & B. Hundermark (2016), [Integrated Global Radiosonde Archive (IGRA), Version 2](https://doi.org/10.7289/V5X63K0Q), NOAA NCEI。本站选用 2.2 版 CIM00085442 站 1998–2020 年 12 UTC 资料，比较 925 与 850 百帕的温度。

### 河流、用水与人口迁移

- 尼罗河逐月流量由 C. J. Vörösmarty、B. M. Fekete 和 B. A. Tucker 汇编。本站从 [PANGAEA 的 RivDIS 1.1 汇编](https://doi.pangaea.de/10.1594/PANGAEA.859439) 摘录四份 2004 年发布的站表，分别来自[喀土穆](https://doi.pangaea.de/10.1594/PANGAEA.219385)、[杰贝勒奥利亚坝](https://doi.pangaea.de/10.1594/PANGAEA.218698)、[栋古拉](https://doi.pangaea.de/10.1594/PANGAEA.218558)和[阿斯旺坝](https://doi.pangaea.de/10.1594/PANGAEA.218345)。本站选取 1973–1982 年及两座干流站的 1954–1963 年记录，按历月算十年均值，保留 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 署名。
- 北京供用水和水库对照取北京市水务局 2021–2025 年水资源公报及[《2025 年北京市水务统计年鉴》表 1](https://swj.beijing.gov.cn/zwgk/swtjnj/202608/P020260812621092343468.pdf) 的数值，换算单位并计算占比。密云水库定位点来自 [GeoNames 2035741](https://www.geonames.org/2035741/miyun-shuiku.html)，经纬度调整为经度在前，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- 挪威统计局（Statistics Norway，SSB）[Statbank 表 06913](https://www.ssb.no/en/statbank/table/06913/) 采用 [CC BY 4.0](https://www.ssb.no/en/api)。本站摘取三个市镇的 2024 年人口变动，翻译字段并计算迁移总量。手动修改的情景只供演示。

## 省级行政区地形图

34 幅地形图使用 Mapzen / Tilezen Terrain Tiles，底层高程来自 USGS SRTM、GMTED2010 和 NOAA ETOPO1。本站解码高程、分层设色并计算地形阴影；陆地取景与概化河湖来自 Natural Earth 公有领域数据。高程来源的[署名说明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。

上海、香港与澳门的近岸水面来自 ESA WorldCover 2021 v200，© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium。本站提取第 80 类水体并重采样至图幅，按 CC BY 4.0 提供。[数据说明](https://esa-worldcover.org/en/data-access) · [许可](https://creativecommons.org/licenses/by/4.0/)。

## 中国铁路与高速公路

© OpenStreetMap contributors。Geofabrik 提供区域快照。项目筛选既有路段、归并路线名称和编号、概化线形并制作矢量瓦片与检索索引。这两份派生数据库按 Open Database License 1.0 提供，下载文件为 `public/data/transport/network.pmtiles` 与 `public/data/transport/routes.json.gz`。具体版本、各地区覆盖与处理脚本见同目录中的来源清单。

- [OpenStreetMap 署名](https://www.openstreetmap.org/copyright)
- [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

### pmtiles 4.5.0 · BSD-3-Clause

The below license (BSD-3) applies to the reference implementations in this repository.

The PMTiles specification itself is public domain, or CC0 where applicable.

Sample tilesets available in this repository are subject to their own license terms.

---

Copyright 2021 Protomaps LLC

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
### fflate 0.8.3 · MIT

MIT License

Copyright (c) 2026 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
