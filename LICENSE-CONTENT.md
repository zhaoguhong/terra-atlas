# 许可范围与原创内容授权

山河图 · Terra Atlas 按内容性质分别授权。文件格式、存放目录及打包方式不改变许可范围；根目录 MIT 许可不覆盖全部地图和知识内容。

## 程序代码、脚本与开发文档：MIT

本项目拥有权利的应用代码、样式、脚本、配置、测试及开发文档采用 [MIT License](LICENSE)。第三方软件与数据、引用原文，以及下面单独授权的原创讲解不在此范围内。

## 原创地理讲解：CC BY 4.0

Copyright © 2026 Terra Atlas contributors（山河图贡献者）。

本项目拥有权利的原创地理讲解采用 **Creative Commons Attribution 4.0 International（CC BY 4.0）**。完整协议见 [CC-BY-4.0.txt](LICENSES/CC-BY-4.0.txt)，另有[官方中文摘要](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)。完整协议文本为准。

授权范围包括：

- `src/data/knowledge.json` 中的原创地理概述、解释、关系说明和观察问题。
- `src/data/climate-notes.json` 中的原创季节、景观、生活、区域参考说明和观察问题。
- `src/data/topics.json` 中的原创主题摘要、正文、学习模块、图表解释与观察问题。
- `data/reading/` 下 `.mjs`、`.json`（含 `edited-topics/`、`field-studies/`）与 `public/reading/topics/*.json` 中的原创专题讲解，以及 `public/media/reading/*.svg` 中的原创教学示意图。数据图中的第三方地理要素与统计数据保留原许可。生成脚本本身适用 MIT。
- `data/reading/explore/` 中的原创互动讲解和系列导读。目录摘要、段落索引和地图导读沿用原文的许可。地形、影像和统计格网等数据依据下文列明的来源分别使用。
- `data/reading/ai-illustrations.json` 所列 AI 辅助插图中本项目有权授权的原创表达。逐图制作方式、生成提示、参考资料与概化限制见该文件；许可与图像哈希同步记录在 `data/research/reading-sources.json` 及公开副本。参考资料、地理事实和第三方材料仍保留各自的权利边界。
- 组件中属于上述讲解的原创教学文字；界面操作文字随程序代码适用 MIT。

允许分享、改编和商业使用。分享时须按协议保留作者、已有版权与免责声明、提供许可链接和可行的原作链接，并注明修改。署名可以根据使用媒介合理安排，不要求固定放在首页。可参考：

> 地理讲解来源：山河图 · Terra Atlas 贡献者，© 2026。原作：https://terraatlas.zhaoguhong.com/ 。采用 CC BY 4.0：https://creativecommons.org/licenses/by/4.0/ 。如有修改，请补充实际修改说明。

本授权只涉及项目有权授权的原创表达，不对地理事实、地名、坐标、数值或公有领域材料本身主张排他权利。整理稿按原样提供，授权不保证事实准确性，也不表示资料提供机构认可使用者的产品。

## 第三方材料与例外

中国交通路网的线形与路线索引由 OpenStreetMap 数据加工，按 ODbL 1.0 提供。数据版本与下载文件见 [交通来源清单](public/data/transport/sources.json)，署名与许可见 [OpenStreetMap](https://www.openstreetmap.org/copyright)。

第三方材料不会因为转换、简化、中文整理、截图或打包而自动适用本项目的 MIT 或原创内容许可：

- Natural Earth 保留公有领域属性，Wikidata 结构化数据保留 CC0。
- 白令海峡参考面取自英国海洋数据中心（British Oceanographic Data Centre，2023）的 [SeaVoX v19 水域数据](https://doi.org/10.14284/590)，由 [Marine Regions](https://www.marineregions.org/download_file.php?name=SeaVoX_sea_areas_polygons_v19.zip) 分发，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本站提取 MRGID 24122，简化海岸，坐标保留至五位小数。再利用须保留署名、许可和[修改说明](public/data/strait-reference-sources.json)。
- `public/data/china-reference-regions.geojson` 和 `scripts/china-region-digitization.json` 改编自Jiang等（2023）图2，采用CC BY 4.0；须保留原作者署名、许可与数字化修改说明，不适用MIT。
- `public/data/landform-reference-regions.geojson` 和 `scripts/landform-reference-digitization.json` 改编自Zhang等（2025）图2中的内蒙古高原区，采用CC BY 4.0；须保留原作者署名、原作与许可链接、配准和数字化修改说明，不适用MIT。脚本代码本身仍采用MIT。
- Beck 气候、GHS-POP 人口、GHS-BUILT-S 建筑面积、GeoNames 定位点、NIWA 气象站表、NASA POWER 风资料、挪威统计局人口变动表及世界银行资料按来源清单中的 CC BY 4.0 条件使用。尼罗河月均流量取自 [PANGAEA 的 RivDIS 1.1 站表](https://doi.pangaea.de/10.1594/PANGAEA.859439)，四站数据保留 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。
- [Glottolog 语言参考点](public/data/learning-languages.geojson.gz)和 [Glottography 语言范围](public/data/language-areas.geojson.gz)保留各自的 CC BY 4.0 署名。Unicode CLDR 语言资料另适用 Unicode License V3。
- NOAA NCEI [ETOPO 2022](https://doi.org/10.25921/fd45-gt74) 地形与海底高程按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。NSIDC 海冰指数、NOAA 海温、潮位、风暴、再分析与探空资料、USGS 地震目录及各国观测资料按各自来源的要求引用，详见[第三方声明](THIRD_PARTY_NOTICES.md)。
- **`public/data/auxiliary-basins.geojson.gz`** 从官方 [BasinATLAS v1.0 固定归档](https://doi.org/10.6084/m9.figshare.9890531.v1) 重新生成，采用 CC BY 4.0。须保留 Linke et al. (2019) 与底层分区来源的署名、许可链接和本项目修改说明；不适用 MIT。所选几何与五个核心字段、版本和输入哈希见[第三方声明](THIRD_PARTY_NOTICES.md)与来源清单。未导入的环境属性仍各自授权，原 HydroBASINS 独立产品的许可不因本项目迁移而改变。
- OpenFreeMap、OpenStreetMap、Mapterhorn 和本地高程数据分别保留各自的数据条件与归属；在线瓦片服务未被重新授权。
- 四城地形对照与川藏剖面采用 [Copernicus DEM GLO-90](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)。加工数据保留以下声明。

  > produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

- 引用网页、书籍、图像及原文保留其权利。来源链接或本地核验缓存不代表获得全文再分发权。
- `data/reading/photos.json` 所列第三方照片存放于 `public/media/reading/`，来自 Wikimedia Commons，分别采用 CC0、CC BY、CC BY-SA 或 Free Art License；不得统一标注为本项目的 CC BY 4.0。逐图作者、原作链接、许可和下载文件哈希见 `data/research/reading-sources.json` 与公开的 `/data/reading-sources.json`，文字署名清单见 `/licenses/reading-images.txt`。
- NASA 卫星影像及国际空间站摄影遵循 [NASA 影像使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/)。旧金山验潮站照片来自 [NOAA National Ocean Service](https://oceanservice.noaa.gov/facts/tide-gauge.html)，为公有领域。智利集雾网照片取自 [Albornoz 等（2023）图 1](https://doi.org/10.3390/su152215720)，等比缩小并转换格式，保留原作者的 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。逐图原作与处理见 `data/reading/earth-observations.json`、`data/reading/field-studies/photographs.json` 和 `/licenses/reading-images.txt`。
- 界面截图中的第三方地图和文字保留相应许可和归属。

具体版本、引用、处理方式和许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 `data/research/`、`public/data/` 的来源清单。

软件包元数据中的 `MIT AND CC-BY-4.0` 表示项目自身代码和原创讲解分别适用上述许可，不能任选一种覆盖整个项目，也不能替代第三方数据条件。

汉江与长江追踪的[河段数据](public/data/river-trace/reaches.geojson)取自 OpenStreetMap，按 ODbL 1.0 提供。署名、输入版本、选取与简化方式见[水道追踪来源](public/data/river-trace/sources.json)。

互动作品《一滴水怎样走完长江？》使用另一份[河段数据](public/explore-data/yangtze/reaches.geojson)，© OpenStreetMap 贡献者，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。[河道来源](public/explore-data/yangtze/sources.json)记录了快照日期、选线、连通与简化方法。

[河西走廊河道](public/explore-data/hexi/rivers.geojson)、[四川盆地水系](public/explore-data/sichuan/rivers.json)、[四城对照河道](public/explore-data/city-shape/rivers.json)与[高铁网线路和距离格网索引](public/explore-data/rail/tracks.json.gz)取自 OpenStreetMap，© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，派生数据按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。横穿中国的剖面图及互动目录中的相关地图沿用这些水道与线路的署名。

互动所用的 NASA 影像、Natural Earth 底图、Mapzen 高程、BasinATLAS 流域、Beck 气候、GHS-POP 人口、ESA WorldCover 土地覆盖、国家统计局粮食产量公告数据及各缩略图沿用各自的来源条件。[互动来源清单](public/data/explore-sources.json)记录了作品与数据的对应关系、处理方式和文件校验值。
