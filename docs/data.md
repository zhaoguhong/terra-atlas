# 数据、内容与重建

[返回项目首页](../README.md)

## 架构与内容

React + TypeScript + Vite，MapLibre GL JS 渲染地图，Lucide 提供图标，界面使用普通 CSS。`dist/` 是纯静态产物，可由 Nginx 或其他静态服务器托管；无业务后端、数据库或地图 API 密钥。核心地图、分类网格、地名索引和知识内容从本站加载，收藏与偏好存于当前浏览器的 localStorage。可选的详细底图和三维地形由浏览器直接从在线瓦片服务按当前视野请求，不将全球数据包下载进项目或服务器。

### 地点卡片的加载与核对

`scripts/build-view-indexes.mjs` 按用途从完整知识卡生成三部分数据。地图和搜索先读 `src/data/place-index.json`，保留名称、别名、坐标、摘要、标签和关联信息。两地对比从 `src/data/place-facts.json` 补上可比较的数据和解释。打开卡片或进行回顾时，再按类别读取 `src/data/place-notes/` 中的位置说明、正文、问题、地图观察和来源。未精选的地图对象沿用数据概览，不套用其他地点的正文。

更新地点资料时，先修改 `data/reading/` 中的对应输入，再运行 `npm run reading:build`。生成器把三部分按真实卡片编号合回去，与 `src/data/knowledge.json` 逐项比较。运行 `npm run data:check` 可以只校验，不写文件。新增类别时，还要核对类别名称、目录中的分组文件和加载测试。

### 在线地图与体积预算

- 默认“自然地理”使用现有本地地图，首次打开不请求第三方地图服务。
- 选择“详细地图”后，按需访问 [OpenFreeMap](https://openfreemap.org/quick_start/) 的 OpenMapTiles 矢量瓦片。道路、聚落和水体作定位背景；知识卡、国家／省区参考范围及真实要素 ID 仍使用本站数据。中文优先，缺失时显示英文或当地名称；文字使用浏览器本地字体。
- 开启“三维地形”后，按需访问 [Mapterhorn](https://mapterhorn.com/data-access/) 的 Terrarium 高程瓦片，原生读取上限12级，地形高度倍率1。主要全球基础源为 Copernicus GLO-30（名义30米地表模型），各地区源数据精度不同。点查的既有珠峰／富士山采样仍使用本地 Mapzen 数据，不将两个来源混作同一测量。
- 关闭在线功能时移除相应图层和数据源、取消未完成的请求；不预取全球地图，不将瓦片写进 localStorage。MapLibre 每源缓存最多64张瓦片、3个缩放级别，限制额外缓存；该限制不是浏览器总内存上限。
- 在线服务的元数据请求超时或瓦片加载失败时，保留本地基础地图与知识功能，并提供重试。在线细节需要网络，公共服务没有可依赖的可用性承诺；接入成功不代表已验证所有国内网络。
- 源码及随站数据、生产构建各自限制为 **100 MB（100,000,000字节）**。`npm run build` 自动检查；单独检查源码使用 `npm run size:check`。源码包不计 `node_modules/`、`dist/`、`.local/`、`data/raw/` 和测试运行产物。

服务版本、许可、处理说明和验证方式见 `data/research/online-map-sources.json` 及其公开副本 `public/data/online-map-sources.json`。在线服务会更新，不将其动态瓦片声称为固定校验过的本地数据。

### 主题与辅助图层

“看地图”侧栏的“主题地图”打开地图导读，手机首页也有“主题地图”按钮。“学主题”进入完整图文目录。主题库默认展示全部主题，可在库内选择“全部主题／中国地理／世界地理”，再按地理内容筛选；人口、宗教、语言与长期气候分布在两种范围均可阅读。顶部“定位中国／全球视野”只调整地图视野，保留主题、成员和阅读位置，不改变主题库筛选。返回主题库或切换面板后保留地域、分类和搜索，浏览器后退／前进也恢复这些条件。每次仅一个主题生效，切换同步替换地图展示、图例和介绍。地形、水系、城市与首都、流域分区、板块边界、国家／省区轮廓和经纬网仍可叠加。

现有 40 个专题、256 个模块。地图导读可以单独阅读，完整专题按需打开。23 个主题带有条形图、对照表或运动示意，完整正文另有章节比较表。七洲面积使用同一2019研究的2015±2年遥感岸线统计，条形图统一换算为万平方千米，数值与常见教材约数的口径不同。每个数值图保留来源、单位和说明。审查记录见 `data/research/topic-intro-review.json`。旧地点笔记字段继续兼容保留。地图观察册将批注保存在对应视图记录中，按视图 ID 记录页序，一并随探索记录导出。

40 个主题按资料与阅读任务选择色面、线或点：分布资料用色面，河道用线，山峰与交通案例使用可辨识符号；只有范围一致的真实几何才画区域。缺少范围的成员保留参考点，并在介绍与图例明确说明。地图下方始终显示当前颜色和符号；展开后可查看全部项目、资料口径与辅助图层，项目较多时可搜索。人口使用七档分级颜色，气候默认A–E五大类，也可切换详细分类，实际绘制颜色与图例保持一致。

“语言分布”默认按 Unicode CLDR 48 显示国家与地区的主要通用语言，还可切换到地图集语言区域、语系概览或语种参考点。总览用十个主要类别的独立颜色和明确标注的灰色“其他”类别；其他语言或语系可以搜索、筛选后单独查看。地图、图例、保存视图及分享均记录当前展示方式与筛选。

主题库按区域认识、地形地貌、河流湖海、气候环境、人口文化、资源与交通、地球与地图七类组织，可同时搜索主题名、模块和成员地名。进入主题先看介绍和观察问题，再从学习模块打开成员；每个成员保留自己的位置、成因、关联解释、问题和来源。

地方集合选中后全览所有成员，点击成员在同一侧栏阅读并定位，保留其他成员的主题高亮。顶部始终提供主题库、主题全览和成员翻页；进入相关地点可返回上一地点。浏览器后退／前进恢复主题、成员、地图视野与分布筛选。分布主题保持当前地图视野。桌面左侧阅读、右侧地图。手机竖屏使用可上下拖动的底部面板，支持标题条、半屏、全屏三个位置；展开后优先滚动正文，正文位于顶部时向下拖动可收起。手机横屏采用左侧地图、右侧全高资料栏；右侧栏可左右拖动，或通过按钮切换资料入口、地图与资料、全文阅读三种布局，正文独立上下滚动。横竖屏切换及资料宽度改变时保留当前阅读段落，当前地点保持；拖动取消会恢复原布局。拖动条也支持点击及键盘方向键、Home／End。全屏阅读覆盖地图区域，收起后图例与地图工具恢复；“看地图”或地点“定位”可收起阅读区并重新定位。保存视图、分享和刷新记住主题；旧浏览器记录中的人文图层迁移为一个分布主题，保留收藏与旧记录兼容性。

专题包括天气、气候变化、中国近海、北京用水和各地的地理案例。地貌、世界海陆、农业及洋流季风的结构修订提供旧章节、收藏和进度迁移。新目录中的收藏和分享正常记录主主题与章节。地球与地图主题附昼长、经度地方时与比例尺实验，明确理想球面模型、地方时和民用时区、纸图距离和屏幕距离的区别。

中国平原使用常见的“三大平原”概括，位于“中国地形格局”中的“中国主要平原”章节；不增造第四个平原。世界高峰使用UIAA经典十四座8000米主峰口径。没有匹配真实范围的对象使用代表点，不将更大地理区域替代为边界。

### 汉江与长江水道、逐月积雪

水道追踪复用交通数据的 Geofabrik 中国快照。准备好交通重建环境及 `data/raw/transport/china-261130.osm.pbf` 后，在仓库根目录运行 `python3 scripts/build-river-trace.py`。校验按原始节点顺序提取的六段河道、七个观察点和武汉汇流处的共同端点。[水道来源与输出哈希](../public/data/river-trace/sources.json)

汉江和渭河知识卡分别绑定 Natural Earth 的 `river-han-270` 和 `river-wei`。韩国汉江另有 `river-han-626`。专题追踪图沿 OpenStreetMap 水道的上、下游节点连接，汉江与长江干流从武汉起共用下游河段。地图里的 432 和 434 号分区对应 BasinATLAS v1.0 第 3 级要素 4030007850 和 4030009880。它们标出渭河与汉江代表点所在的汇水分区，不能用来代替两条支流各自的完整流域。

逐月积雪采用 NASA GIBS 提供的 MOD10CM.061 月平均覆盖率显示产品。使用 Python、NumPy、Pillow 与 curl 运行 `python3 scripts/build-season-snow.py` 可重建 2024 年十二张区域学习用图。脚本核对原始响应及色表指纹，本地原始缓存位于 `data/raw/season-snow/`。五档蓝色代表正覆盖率，显示产品中的零值和无观测像元均透出底色。[月图来源、处理说明与校验清单](../public/data/season-snow.json)

### 中国铁路与高速公路

进入「随便看看」的「中国交通路网」可定位全国并开启三类线路与城市。地图图层面板可分别切换高铁、普速铁路和高速公路，或跳至河西走廊。点击路段在当前位置阅读，搜索名称或路线编号以及「查看全线」按收录线形的整体范围定位。相同省级高速编号可用省名检索。

交通数据是 OpenStreetMap 派生数据库，采用 ODbL 1.0。铁路与高速公路各自保留 Geofabrik 固定快照、筛选口径和输入核验记录，详见 [铁路清单](../public/data/transport/rail-sources.json)、[公路清单](../public/data/transport/roads-sources.json) 与[瓦片和路线索引校验清单](../public/data/transport/sources.json)。开通状态依据源数据标签，车次、班期和实时路况不在数据范围内。

重建需要 Python 3.12、osmium 4.3.2、Shapely 2.2.0 与 Tippecanoe 2.79.0。先运行公路提取脚本获取带日期及校验值的两份 PBF，铁路脚本复用相同的原始缓存。

```sh
python3 scripts/build-transport-roads.py
python3 scripts/transport/build-rail.py
python3 scripts/pack-transport.py
npm run data:check
```

`data/raw/transport/` 保存原始文件和中间 GeoJSON。发布物只需 `public/data/transport/` 中的 PMTiles、路线索引和清单。静态服务器须支持 HTTP Range 请求，以便浏览器按当前视野读取瓦片。线路卡片从来源清单读取各自的快照日期。

### 新增辅助图层

- 城市与首都采用 Natural Earth 5.1.2 的固定快照，按 `NE_ID` 关联地图、搜索、收藏和分享。7,342 个原始点中保留既有 5,528 个代表点，另纳入 1,811 个聚落和行政中心，合计 7,339 个。另三个点为一个历史聚落和两个站点。新增点按 `SCALERANK` 分别从地图缩放 6、7、8 级开始显示。199 个首都符号反映来源版本和本站地区归属规则，不表明当前迁都状况。地名搜索另收录来源简繁体名称、OpenCC 简体转写和 ASCII 名称，所有别名沿用同一要素 ID。14 处人工核名的来源和旧名取舍见 `scripts/city-name-review.json` 及辅助图层清单。百色、天门、平山和库塔按原始编号、坐标及地区逐一核对，误配的中英文名称不参与检索。搜索结果对同一国家内中文名相同的地点附上经纬度。省级全名由 `scripts/build-view-indexes.mjs` 从省区图层生成，经明确的省级 ID 连接到已有知识卡。
- 单独重建城市数据可运行 `python scripts/build-auxiliary-data.py --cities-only`，再运行 `python scripts/check-auxiliary-data.py --cities-only` 和 `python scripts/data-verify.py`。运行 `node scripts/build-view-indexes.mjs` 可同步核过名称的城市，浏览历史和足迹据此修正旧名。前两步使用原始聚落快照，跳过其他辅助图层。地理验证脚本更新所有地图数据的校验记录。
- 流域与分水岭：BasinATLAS v1.0 第 3 级汇水分区，含沿海及内流分组；并非全部是命名大河的完整流域，概化分界也不是精确山脊。北纬60°以北资料较粗，南极未覆盖。
- 板块边界：USGS公开服务完整ID目录分批读取，保留汇聚、分离、转换与其他类别；不把案例点连成边界。
- 三层默认关闭。城市图层、地点搜索与路线选择按需共用同一份本地城市 GeoJSON，搜索无需先打开图层。保存视图与分享保留开关。城市和板块原始缓存留在`data/raw/auxiliary/`，流域输入留在`data/raw/basin-atlas/`；版本、许可与输入输出SHA-256见`data/research/auxiliary-sources.json`及公开副本。
- 重建：在独立 Python 环境安装 `scripts/requirements.txt` 中的依赖后执行 `python scripts/build-auxiliary-data.py`；通过 HTTP 范围请求只读取第 3 级 ZIP 成员，缓存哈希不符即停止。随后执行 `python scripts/check-auxiliary-data.py`，逐要素对照原始 ID、属性、点位和边界，检查概化误差及几何有效性。独立几何核验记录位于忽略的 `.local/basin-atlas-migration/auxiliary-independent-validation.json`。

### BasinATLAS 流域单独重建

```sh
python scripts/build-basin-atlas.py
python scripts/check-auxiliary-data.py
npm run data:check
```

使用前面说明的 Python 数据环境。`scripts/basin-atlas-inputs.lock.json` 固定官方 Figshare 9890531.v1、文件 20087237、第 3 级四个成员的长度、CRC32 和 SHA-256。下载器只提取所需 ZIP 成员，拒绝忽略 HTTP 范围的响应，不下载约 4.28 GB 的完整归档。归档 MD5 仅作官方标识，没有声称通过完整归档校验；实际成员分别通过 CRC32 和 SHA-256 验证。

仅使用真实几何及 HYBAS_ID、PFAF_ID、NEXT_DOWN、SUB_AREA、ENDO 五个核心字段；不导入 281 列环境属性。旧链接中的 `basin-hybas-` 真实 ID 保持兼容。来源清单保留原作者、许可与概化修改说明；旧 HydroBASINS 缓存不会参与重建。完整辅助层重建脚本也调用此流程。独立核验记录默认写入忽略的 `.local/basin-atlas-migration/`。

### 随站内容与数据

- `src/data/knowledge.json`：292 张精选中文知识卡片，包括中国与世界自然区域、代表国家、海洋海峡，以及人口、宗教、语言、农业与交通。每张卡片附原创区域解释、关系、观察问题和可核对来源。
  地点卡若有明确的地图观察，可在同一条记录的 `mapObservations` 中填写按钮名称、相机中心与缩放、可选图层、实际要素 ID 和资料来源。长江的宜昌汇水分区和上海河口岸线是现成例子。观察入口移动镜头，读者点击分区资料才改变选中对象。更新后运行 `npm run reading:build` 同步来源与哈希，再运行 `npm run data:check` 核对坐标、ID 和来源清单。
- `src/data/climate-notes.json`：30种Köppen–Geiger气候的专属季节、景观、生活、区域参考与观察问题。
- `src/data/topics.json`：40 个单选主题、256 个学习模块，按中国／世界范围及七类地理内容组织。中国和世界分别有 26 和 31 个入口，其中 17 个主题共享；集合、分布和地理联系统一入口；覆盖审查与后续缺口见 `data/research/curriculum-coverage.json`。
- `public/data/theme-peaks.geojson`：十四座8000米主峰的真实参考点，明确绑定Wikidata实体；版本、精度、许可和输入输出校验见 `data/research/theme-sources.json` 及公开副本。
- `src/data/feature-bindings.json`：知识卡片到真实地图要素 ID 的明确对应。缺少范围一致的图形时使用定位点，不将更宽区域当作该对象。
- `scripts/build-view-indexes.mjs` 从 `public/data/regions.geojson` 提取 363 个中文自然区域标注，写入 `src/data/region-labels.json`。已有精选卡片的对象沿用卡片标注。选中地点或展示专题成员时才按真实 ID 取轮廓。Natural Earth 的标注范围只供辨认大致位置。完整检索仍使用地名录。
- 路线编辑器的 `src/data/route-cities.json` 由同一脚本提取 522 个等级值不大于 3 且有坐标的城市 ID、名称和定位点。完整地名索引还在下载或加载失败时，可以先按中文名选点。全库有 190 组中文同名城市，共 425 个点。候选列表按城市 ID 显示国家或地区，仍以坐标区分同一国家内的同名点。这些提示只用于选点。
- `src/data/route-river-points.json` 保留汉江汉中段、渭河西安附近两个具体选点的名称、别名和卡片定位坐标。更改索引输入后用 `node scripts/build-view-indexes.mjs` 生成，用 `node scripts/build-view-indexes.mjs --check` 核对。
- 专题目录只用 `src/data/topic-covers.json` 中的封面编号、文件路径和替代文字。完整配图说明、署名与联动信息由读者打开地图导读或文章时加载。两份索引都由 `scripts/build-view-indexes.mjs` 根据同一套配图清单生成。
- `public/data/`：可点击、可搜索的地图要素和来源清单。未精选编写的对象展示**数据概览**，不自动补写未经核验的成因。
- `public/population/`：85张本地0–3级人口密度PNG瓦片；首次开启不下载近十万个网格面。网格点查保留二维格网的零值与缺失值。
- `data/research/learning-population.geojson.gz`：无损 gzip 保存用于独立核验的人口格网面；解压后的几何与数值不变，压缩文件与解压内容的 SHA-256 均记录在校验清单；不进入`public/`或`dist/`。地图使用人口瓦片，点查使用`public/data/learning-population.json`。研究目录仍计入源码包体积预算。
- `public/elevation/`：珠峰与富士山局部真实数字高程瓦片与采样格网；来源Mapzen/Tilezen，主要使用USGS SRTM/GMTED与NOAA ETOPO1，不是全球高精度数据。
- 「走路线」的自选剖面由浏览器按需读取 [Mapzen / Tilezen Terrarium 高程瓦片](https://registry.opendata.aws/terrain-tiles/)。每段沿大圆按距离取样，以 0.4 公里为目标间隔，全线分配约 200 至 800 段并保留途经点，随路线跨度调整瓦片级别。三条代表路线的对照见[自选路线高程核查](route-terrain-audit.md)。缺失样点留空，海域可能读到海床高程。在线瓦片不打包。
- `public/terrain/`：341 张本地 JPG 地形瓦片，原生缩放级别 0–4、每张 512 像素；更高缩放为放大显示。

知识解释为核对资料后的原创中文摘编，不是教材原文，也未复制所参考开源项目的代码。地形层次和图层交互参考 [PhysicalEarth](https://github.com/jorgemelis/physicalearth)，工作区和信息面板参考 [TerriaJS](https://github.com/TerriaJS/terriajs)。依赖许可及数据归属见 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)。

以已读取的教育部2022年版地理课标公开原文检查中国与世界地理主题缺口。已确认2025年日常修订版本的权威出版与官方使用证据，但未完成2025修订全文逐项核对。地球运动、资源与交通、省区详卡等实现范围及剩余缺口记录在 `data/research/curriculum-coverage.json`；现有精选内容不代表全部课标或全部教材已经覆盖。

## 数据与精度

Natural Earth 的陆地和国家轮廓采用 1:5000 万数据；自然区域、河湖和山峰采用 1:1000 万数据，均为公共领域。山脉及其他自然区域多是**制图标注参考范围**，不能视为精确地貌边界。河流线与湖面来自真实源数据并经过概化；珠江卡片表示水系，图中主干线不表示完整流域。自然地理图层适合全球与区域尺度学习。

气候采用 **Beck 等（2023）Köppen–Geiger V3、1991–2020、官方原生 0.5° 网格**，赤道附近约 55 公里；许可为 CC BY 4.0。按分类值矢量化，并保留原始分类网格供点查；完整图例为 30 类，该分辨率实际出现 28 类，Csc／Cwc 未出现。C／D 组按最冷月 0°C 区分，没有单列 H“高山气候”。这是一段时期的长期气候分类，不是实时天气。

地点卡片按定位坐标读取同一分类格网，并提供对应的详细分类解释。该值仅代表定位点所在格网，不能概括整个山脉、流域或行政区；海洋或缺失格不作推断。月气温与降水图仍只在150公里内有真实参考点时展示，不将分类格网当作月曲线。

月气候表含 387 个参考点，其中 232 个城市与科考站样点覆盖 0.5° 分类格网实际出现的全部 28 类，另有 155 个精选卡定位点。河流和湖泊的气候图展示定位点所在格网的近地面气温和降水，不能据此推算水温、水位或流量。原先的 60 个具名城市沿用原坐标和站内 ID，以 `sourceCityId` 关联对应的 Natural Earth 城市。另有 12 个中国省级行政中心、7 个气候示例、11 个专题城市和 142 个新增首都标记点按城市表中的坐标取样。首都标记沿用本站城市资料，199 个标记中有 169 个有月表，其余 30 个所在格网缺测，不借用邻岛的气候数据。原有利马、开普敦和澳门样点保留附近陆地格网的真实坐标和距离。所有新增样点均要求所在格网有完整的月均温、月降水与两项集合标准差。

`scripts/monthly-climate-sites.json` 列出具名城市、补充样点及精选卡 ID。气候生成器另外从 `public/data/auxiliary-cities.geojson` 读取首都标记。新增知识卡不会自动产生月表。为陆地案例补充月表时，先在 `referenceCardIds` 加入卡片 ID，执行 `python scripts/build-learning-data.py --only climate`，再检查定位点、格心、分类与来源清单。生成器按源格网直接取值，遇到缺测会拒绝新增卡片样点。未能取样的首都标记 ID 记录在 `data/research/learning-validation.json`。

其他资料包括 8,070 个 Glottolog 5.3 语言参考点、228 条带时期与口径的宗教资料，以及 34 个中国省级参考范围。国家人口与城镇人口占比采用世界银行 WDI 2024，两项各覆盖 242 个地图单元中的 215 个。SSD、PSE、XKX 分别连接 SDS、PSX、KOS。PSE 采用约旦河西岸与加沙地带的来源口径。海峡群岛合计没有拆给泽西或根西，两地分别显示缺值。

230 条国家和地区语言概览来自固定的《世界概况》历史快照。原资料部分短名缺失或与现用名称有出入，新增的 11 条根据文件路径、长名或短名、政府驻地逐项核对，映射保存在 `scripts/build-country-context.py` 和 `data/research/country-context-validation.json`。刚果共和国与刚果民主共和国分别对应布拉柴维尔和金沙萨两份记录。语言概览按资料原有顺序展示已核对的中文名称，未译名称与混合说明保留原文，同时保留处理后的完整来源片段。译名匹配完整条目，不从词源或克里奥尔语说明中推导其他语言；这些概览不表示当前法定地位、使用比例或完整语言名录。

语言色面采用Glottography v2.0对2007年《世界语言地图集》contemporary资料的数字化结果，固定输入提交`20102238acf12a2b82bd4d752356687ee2acfd6d`，CC BY 4.0。按Glottocode与本站Glottolog 5.3连接，排除bookkeeping条目，共展示4,033种语言的参考范围、180个语系与分类。它不是2026年实时分布；原图不同地区资料时期不统一，多语言交错与重叠欠表示，语组范围不冒充单一语言面。空白不表示没有使用者，色面不表示使用人数、官方地位或区域内人人只使用一种语言。边界经概化，不作为人口普查或精确行政界线。

人口采用GHS-POP R2023A、2020，真实人口求和聚合到0.5°。密度除以完整格网面积，包含格网内水域；不是街区或城市密度。宗教按国家范围展示已报告类别与比例，统计年份不同；公民、年龄限定、有归属者等口径不参与全体人口比例着色。语言点不代表使用人数、法定地位或连续使用范围，包含濒危及已消亡语种。

月气温与降水采用Beck V3同一1991–2020、0.5°资料的2026年1月修正归档。参考坐标、取样网格及沿海最近陆地取样均明确说明，图表不是站点实测或天气预报。局部DEM点查显示像元高程，像元间距约62–68米、主要源资料约90米，不能视为正式山峰海拔。

地形底图来自 Natural Earth I 50m shaded relief，使用土地覆盖配色和地形阴影，**不是精确高程色标**。输入 URL、版本、处理说明及 SHA-256 见 `public/data/sources.json`、`public/terrain/source.json`；知识来源见 `data/research/content-sources.json`，其公开副本为 `public/data/content-sources.json`。

## 再生成地图数据

以下是维护者的数据重建流程，不由 CI 自动执行；不是声称全部远程输入已在本轮重新下载。推荐 Python 3.12，依赖范围见 `scripts/requirements.txt`。输入版本与校验固定在来源清单中，Python 依赖范围本身不保证跨版本逐字节一致；重建后必须核验输出及独立记录。

仅修改前端或知识卡片时无需重建地理数据。完整重建使用独立 Python 环境；矢量与气候输入固定在 `scripts/data-sources.lock.json`，下载器验证 SHA-256 后才接受文件。原始数据缓存于 Git 忽略的 `data/raw/`。

```sh
python3 -m venv .local/data-venv
source .local/data-venv/bin/activate
python -m pip install -r scripts/requirements.txt
python scripts/data-download.py
python scripts/data-build.py
python scripts/build-learning-data.py --only religion
python scripts/build-country-context.py
python scripts/data-verify.py
cp data/research/content-sources.json public/data/content-sources.json
npm run data:check
```

`data-build.py` 生成 GeoJSON、地名索引、气候网格／图例及处理清单；`data-verify.py` 检查几何有效性、来源哈希，并将气候面重新栅格化与官方网格逐格比较。知识卡片和绑定表单独维护，不由这些脚本生成。

国家中文名沿用 Natural Earth 原始译名转简体，自然要素的通用译名覆盖不用于国家。重建国家数据后需同步宗教、国家语言与人口指标中的名称，上述两个学习数据步骤复用固定原始缓存。

高峰参考点再生成（保留手工编写的知识卡片、主题介绍和模块）：

```sh
python3 scripts/fetch-theme-research.py
node scripts/build-theme-content.mjs
npm run data:check
```

下载器按明确实体名录保存Wikidata原始快照到私有 `data/raw/themes/`；生成器核对14个固定实体ID与原始SHA-256，保留版本及精度，生成独立主题高峰GeoJSON并更新已明确绑定的卡片坐标，不重写精选介绍、主题或模块。缓存存在时复用该版本；主动更新输入后需要重新核验。原始JSON不会进入构建。

手工编辑 `knowledge.json`、`topics.json` 和绑定表后，运行 `node scripts/sync-content-manifests.mjs` 同步来源索引、主题数量及输出校验；随后运行数据验证。新增参考资料仍需人工核读，并在研究来源清单中保留版本、许可、处理说明与核查记录，脚本不代替事实核对。

语言区域再生成（需要上述Shapely环境，复用或下载固定SHA-256的原始输入）：

```sh
python scripts/build-language-areas.py
cp data/research/language-area-sources.json public/data/language-area-sources.json
node scripts/sync-content-manifests.mjs
npm run data:check
```

脚本先在忽略的`data/raw/language-areas/`校验输入、语言ID、语系、几何、岛屿与洞、概化误差及输出体积，再原子写入`public/data/language-areas.geojson.gz`与元数据。版本、许可、处理和逐文件哈希保留于`data/research/language-area-sources.json`及公开副本；生成验证与独立复核分别保留于`language-area-validation.json`和`language-area-independent-validation.json`。修改输出后需重新核验独立记录并同步`learning-data-sources.json`中的输出哈希；旧独立记录不能代替新输出验收。

地形瓦片单独再生成：

```sh
mkdir -p data/raw
curl --fail --location https://naciscdn.org/naturalearth/50m/raster/NE1_50M_SR.zip --output data/raw/NE1_50M_SR.zip
unzip -o data/raw/NE1_50M_SR.zip -d data/raw
python scripts/build-terrain.py
npm run data:check
```

地形脚本重投影到 EPSG:3857，生成 0–4 级瓦片并记录原始 TIF 的 SHA-256。地形源独立于矢量／气候下载锁文件，复核记录见 `public/terrain/source.json`。

新增学习数据再生成（需要上述环境额外安装 `pyproj`，月气候使用归档NetCDF，脚本按固定输入SHA-256复核）：

```sh
python -m pip install pyproj
python scripts/build-learning-data.py
python scripts/build-country-context.py
python scripts/build-elevation.py
npm run data:check
```

新增来源与逐文件校验见 `public/data/learning-data-sources.json`、`public/data/country-context-sources.json`、`public/population/source.json`、`public/elevation/source.json`。原始输入留在忽略的 `data/raw/`，独立验证记录在 `data/research/`；不得将原始缓存或部署配置打入`dist/`。


## 许可范围

项目代码和原创讲解分别授权，详见[许可说明](../LICENSE-CONTENT.md)。`public/data/auxiliary-basins.geojson.gz` 从官方 BasinATLAS v1.0 重新生成，采用 CC BY 4.0，并单独保留原作者署名、输入哈希与修改说明；未使用旧 HydroBASINS 独立产品的原始缓存。

### 世界语言概览与方言分类

默认国家视图使用 Unicode CLDR 48 国家语言资料，在全国官方／事实官方语言中选来源使用比例最高者；若无此类记录，则选已报告比例最高者。中文名称来自同版本 CLDR。分类合并按 IANA 2026-09-17 注册表的宏语言字段与真实 ISO 代码连接：汉语包括官话、粤语、闽语等，阿拉伯语也统一显示。国家轮廓只用于国家概览，不改写或补绘地方使用区。多语国家可点开查来源列出的其他语言。

运行 `python3 scripts/build-language-overview.py` 可从锁定 SHA-256 的输入重建 `public/data/language-overview.json`、来源清单与 Unicode 许可，并同步两份 content-sources。原始输入仍在忽略的 `data/raw/language-areas/`。新增版本必须先核对输入差异再改哈希；注册表更新导致校验失败时不自动接受。

国家视图没有“其他语言”汇总类别，已匹配语言逐项列名。未匹配地区仍明确显示缺资料；国家着色不表示当地每个居民的母语、语言人口比例或精确方言边界。地方视图仍使用2007年图集，不能把其空白解读为无人说某种语言。

### 区域优先的地图表达

河流中文名按明确的 Natural Earth 要素 ID 及原文名称匹配。57 条校订记录包含 1 条标为 Yi、原名与线路走向待核的河段。对与现代主河道不符的辽河旧道，单独提示历史走向。`public/data/river-names.json` 同时记录译名和核对来源，地图、搜索与路线编辑器共用。

搜索和主题共用明确的要素绑定。区域对象优先显示已核验色面，河流沿真实河道显示，峰顶、城市或工程观察案例使用定位点；名称近似不作为绑定依据。搜索列表说明“区域范围／线状要素／定位点／概念解读”，精确地名优先于相关名称的模糊匹配。292 张卡片的逐项决定与面绑定依据见 `data/research/area-presentation-review.json`。

四大地理区采用Jiang等（2023，CC BY 4.0）图2中的北方／南方／西北／青藏分区，逐线数字化并以经纬网配准；外轮廓沿用本站既有国家数据，共同分界共用，保持四区不重叠、覆盖原有陆地掩膜。是论文图示的全国尺度参考分区，不是原作者GIS矢量文件、行政边界或精确气候界线。原始PDF留在忽略的 `data/raw/area-review/`，可复现的线迹与控制点位于 `scripts/china-region-digitization.json`，来源、许可、处理、哈希和验证在研究／公开 `china-reference-region-sources.json` 中。

```sh
python scripts/build-china-regions.py
node scripts/sync-content-manifests.mjs
npm run data:check
```

巴西高原采用原始 `NAME=BRAZILIAN HIGHLANDS`、`NE_ID=1159104225` 的参考面，不采用同译名但原始为 `PLANALTO CENTRAL` 的范围。

内蒙古高原现采用Zhang等（2025，CC BY 4.0）图2及表1明确命名的III-C内蒙古高原区。该图沿用Li等（2013）的全国地貌区划，与同图的鄂尔多斯高原—河套平原区、西部丘陵平原区分别表达；未把更大的蒙古高原、自治区范围或湖区研究范围作为内蒙古高原。数字化保留图中两处分离的区域，原图内部分界逐线追踪，国界外缘裁剪到既有中国陆地掩膜，不补画连接区域。图形是全国尺度的概化地貌参考范围，不能视为精确边界或用于面积统计。

可复现输入为 `scripts/landform-reference-digitization.json`，输出为 `public/data/landform-reference-regions.geojson`，来源、许可、处理说明和输入输出哈希见研究／公开 `landform-reference-region-sources.json`。原始PNG缓存在忽略的 `data/raw/area-review/`。配准依据原图8个经度刻度和4个纬度刻度，均方根误差约0.187像素；这个值只检查配准，不表示地貌边界具有相应实地精度。独立位置检查覆盖锡林浩特、海拉尔等高原地点，并排除北京、鄂尔多斯、乌兰巴托、通辽等不属该图单元的地点。

```sh
python scripts/build-landform-reference-regions.py
node scripts/sync-content-manifests.mjs
```

长江中下游平原、恒河平原与部分丘陵、生态和人文案例仍缺少口径一致、可公开复用且已核验的完整区域数据，继续标明参考点及具体范围限制。上述地貌区划图中的“长江中游低山平原区”同时包括低山，并不等于长江中下游平原；也没有用沿江省区、流域或单个三角洲代替整片平原。后续补面须逐项核对对象与来源范围，不能只因名称近似就绑定。

## 图文专题与地貌案例

河湖与山脉的扩展案例由 `data/reading/*-cards.mjs` 提供知识卡与明确的要素 ID，`natural-cases.mjs` 指定案例归入哪个专题与章节。对应续段放在 `edited-topics/`，完整正文、地图成员和引用在构建时逐一校对。河流卡标明图示覆盖，辽河现河口与底图旧道不一致，卡片只绑定定位点。高亮湖面随底图版本固定，山地色面只作标注参考。修改水系几何、绑定或名称后，先按下文省区地形图流程核验输入，再重建正文。

已绑定知识卡的地图要素在搜索列表里合并为该卡片。`scripts/build-view-indexes.mjs` 按要素 ID 提取卡片尚未覆盖的地名，应用 `public/data/river-names.json` 中的河名校核和排除项，生成 `src/data/bound-place-names.json`。变更地名、拼音或绑定后运行 `node scripts/build-view-indexes.mjs`。用 `npm run data:check` 检查生成物，再用 `npm test` 核对各要素的可检索名称和跨河段命中。

完整正文按专题保存在 `public/reading/topics/`，进入阅读时按需加载。`data/reading/` 保存原创正文与图像元数据，`scripts/reading-diagrams.mjs` 生成概念示意；`npm run reading:build` 重建正文、紧凑地图摘要元数据及配套来源清单。共有 40 篇主主题文章、292 张有专题入口的精选卡片、256 个模块与 30 类扩展气候笔记。

桂林、石林、武隆、丹霞山和崀山在 `data/reading/new-places.mjs` 记录 UNESCO 组成地编号和东经、北纬的度分秒。桂林漓江段 1248bis-009 为北纬 25°00′08″、东经 110°25′16″，阳朔照片以该组成地作案例定位。`feature-bindings.json` 明确保留空数组；没有用地点推测景区、洞穴或地貌的完整范围。照片按原许可署名，所有图像在本站提供，无需读者请求 Wikimedia。东北平原、华北平原、长江中下游平原和桂林漓江段等精选卡的月表按定位点读取 Beck 月平均格网，记录格心及距离。新增地点须在所在格取得十二个月的完整数据。地点专属样点只随对应卡片或明确选择的月表展示；其余卡片和任意位置点查可匹配 150 千米内的城市参考点。区域气候平均值需要另行按相应范围统计。

`reading-sources.json` 记录每篇来源、每幅图片的许可与哈希以及编写自查范围，不把程序校验称为外部专家审定。

北京供水的正文和地图导读见 `data/reading/beijing-water.mjs`。另十篇区域与过程专题由 `data/reading/field-studies/index.json` 列出，正文、地图导读和案例保存在同目录下的同名文件中。`scripts/field-studies.mjs` 核对地点与实际要素的对应关系。更新配图、取样格网或海温数据后，在备有原始输入的环境中分别用 `node scripts/build-field-photos.mjs --check`、`python scripts/build-field-grids.py --check`、`python scripts/build-ocean.py --check` 复核。

“本节参考”按 `data/reading/supplemental-sources.json` 中的章节 ID 关联资料。文末已列出的来源标记为 `existing: true`，继续沿用原编号。构建时写入每篇文章的 `sectionSources`，同一章的续段在阅读时合并展示，仍可分享指向文末具体条目的链接。

互动作品、阅读系列、文中互动名称和正文入口分别维护在 `data/reading/explore/` 的 `stories.json`、`series.json`、`activities.json` 和 `reading-links.json`。修改后运行 `npm run reading:build`，再运行 `npm run data:check`。`scripts/build-exploration.mjs` 校验入口与随站文件，将数据版本、处理说明、许可和文件哈希同步到 `data/research/explore-sources.json` 和 `public/data/explore-sources.json`。日常构建只读取已备好的本地文件。

“中国地形格局”的位置配图使用 AI 辅助示意插图，输入元数据与生成提示保存在 `data/reading/ai-illustrations.json`，图像存放在 `public/media/reading/`。它们的媒体类型为 `illustration`，与真实数据地图 `map`、实景照片 `photo` 和概念 SVG `diagram` 分开记录；图注标明制作方式、参考资料和概化限制。普通 `reading:build` 只读取已保存的图片，不调用生成服务。新增或替换时同步元数据、正文引用和来源清单，核对名称与位置关系；插图不作为地图几何输入，也不表示测绘边界。

章节可用 `mediaPlacement: "before-text"` 将位置图放在标题后、介绍前。插图的 `placeIds` 只引用既有地点，通过“在山河图中探索”进入真实地图，沿用阅读位置与返回行为；“查看大图”只放大静态插图。

2026-11-12 的全主题修订逐篇通读32篇正文及地图简版，补足对象介绍与概念前提，调整案例顺序和图文关系。新增10张两极、水循环、河流、岩溶、冰川、海岸、植被、农业、城市雨水与地形降水概念插图，生成提示及逐图参考资料同样保存在 `ai-illustrations.json`；概念画面不对应真实地点，`placeIds` 明确保留空数组。压缩为1536×1024 JPEG，普通构建不请求图片生成服务。

`scripts/editorial-reading-maps.mjs` 另生成七大洲、五大洋、五组主要山系、中国四大地理区、长江中游三省与两湖、中国近海六张真实数据地图，直接复用本站已核验几何，逐图记录输入哈希、版本、许可和要素ID。山系色面仍是 Natural Earth 概化标注参考范围，四区保留原数字化分区的过渡带说明。全站阅读媒体共 142 幅（30 幅照片与卫星影像、51 张机制图、47 张数据地图、14 张 AI 辅助插图），随正文按需加载。

《中国34个省级行政区》在六个地区组内逐省区成章。34 幅分层设色地形图从 Mapzen Terrarium 高程制作，采用本站省级陆地范围取景，河湖取自 Natural Earth。上海、香港与澳门采用 ESA WorldCover 2021 v200 的水体类别显示海岸。大小省区使用同一海拔色带和各自的比例尺。修改地形图时，在项目地理数据 Python 环境从根目录运行 `python scripts/build-province-relief.py`，再运行 `npm run reading:build`。输入瓦片、海岸栅格缓存于忽略的 `data/raw/province-relief/`，输入哈希及逐图记录见 `data/reading/province-relief-{tiles,build}.json`。日常正文构建直接校验随站图件。

《水循环与地下水》的海陆水循环、雨水下渗、地下水补给河流三幅原创示意图及 USGS 参考资料见 `data/reading/water-cycle-figures.mjs`。重建后可在 `reading-sources.json` 的 `waterCycleRevision` 和媒体记录中核对来源、修订日期与图像哈希。

原专题的目录、模块及地图案例保存于 `data/reading/topic-inputs.json`，`topic-plan.mjs` 定义18组合并。初始32篇校订正文保存在 `data/reading/edited-topics/`，作为后续修订的基线输入；语言原稿的结构与来源仍在 `data/reading/language-lesson.mjs`。生成器先建立章节与案例结构，再应用校订稿，最后应用下述地貌与世界地理新稿；最终正文分别在对应输入中维护。初始校订稿保留全部章节ID、分组身份、案例和来源，允许重排章节与图片，同一幅图片在篇内只出现一次。阅读页保留分组目录和搜索直达，同一地点可在不同章节中承担不同的比较任务。

新增天气和气候变化正文见 `atmosphere-lessons.mjs`，核读来源、输入版本、使用边界和许可说明见 `atmosphere-sources.json`，同步进入公开来源清单。原始网页缓存与本次验收记录仅放在忽略目录。新主题只提供过程讲解与真实地点参考，未新增实时天气或气候变化趋势图层。

地图侧栏的基础简版在 `data/reading/map-essays.json` 独立编写，`data/reading/map-guides.mjs` 保留3个真实案例观察入口；地貌与世界地理修订分别使用下述对应的 `*-map-guides.json`。每段简版关联支持它的完整章节ID，生成时核对实际采用的简版原稿、章节存在和案例归属；不机械截取全文首段，也不请求完整文章。配图按需展开，完整章节仍在“学主题”阅读。

### 地貌长文修订（2026-11-12）

六篇地貌文章整合为《岩石与地貌的形成》（5节）和《常见地貌与中国典型景观》（9节），该阶段主目录为28篇。完整新稿在 `data/reading/landform-articles.json`，地图简版与观察入口在 `landform-map-guides.json`，增补来源核读记录在 `landform-sources.json`。原32篇校订稿作为输入沿革保留；生成器先校验原稿，再由 `scripts/revise-landform-topics.mjs` 替换限定的六篇，该步骤不改其他主题正文。

### 七大洲、五大洋与区域比较

同日进一步把「世界海陆与区域比较」拆为《七大洲》《五大洋》《世界区域比较》，当时目录更新为30篇、179个模块。三个完整新稿在 `data/reading/world-geography-articles.json`，地图简版在 `world-geography-map-guides.json`，核读记录及原始面积表数值在 `world-geography-sources.json`；`scripts/revise-world-geography.mjs` 在地貌修订后应用。原合并文章、原始主题及章节地址都有明确转向，收藏与进度保留可读去向。

七洲和五洋分别在开头提供同口径面积条形图，再逐洲、逐洋介绍。五洋面积采用NOAA NCEI官方ETOPO1表，将原表另列南海并入太平洋，不重复加入南北子项；南大洋北界为60°S。正文依据IHO 02/2023决议讲解现行划分、国家保留意见及地理约定与海洋物理边界的区别；记录NOAA旧介绍页尚存的旧判断，不用其「IHO未批准」说明代替直接决议。

另优化中国／世界地形、河湖、中国四区、气候、人口、生态系统和宗教共9篇，新增10个定性比较表，前置7个既有图表并补足对象解释。宗教篇明确Pew全球背景估计与地图采用的CIA历史国家快照是不同资料，保留逐国年份及分母限定。完整阅读不再显示「看图与思考」，旧问题输入保留作沿革，旧地址与进度进入主题概览。

拥有显式 `placeIds` 的配图可原位展开交互地图，复用主地图渲染器与真实要素绑定；无范围的对象仍为参考点。展开前不创建配图地图实例，同时只保留一张展开地图，支持收起、夜间外观、请求失败重试及进入完整地图。配图地图不覆盖主地图相机、选择和调试句柄，也不由AI插图推导地理范围。

`src/data/topic-redirects.json` 为生成的明确旧地址映射，覆盖旧主主题、原分组及章节，支持分享、收藏、导入和阅读进度迁移。被重写章节的段内进度回到对应大节开头，同一新篇多个旧进度保留时间较新的记录。图片使用 `mediaAfterParagraph` 绑定到段落后的具体位置；没有新建或推测地理几何。

2026年12月的目录调整将农业案例分到中国区域、河湖、干旱地区、世界地形、生态和城市专题。印度季风归入气候成因，秘鲁上升流和南极绕极流归入五大洋。两篇旧稿保留为编校输入，旧章节和地图案例的去向分别由 `scripts/agriculture-topic-retirement.mjs` 和 `scripts/ocean-topic-retirement.mjs` 维护。新专题《中国近海、海峡与岛屿》的正文、地图导读与来源从 `data/reading/china-near-seas.mjs` 和同目录的近海输入生成。静态目录和站点地图只列现行专题，旧文章路径仍可打开相应章节。

### 全站范围说明与海域参考

`data/research/map-extent-review.json` 与公开副本逐项记录 292 张卡片、40 个主题的实际几何、范围口径和仍缺少范围一致资料的区域。点位不一律视为缺陷：山峰、港口、工程和观察案例使用点；宽泛区域、生态或农业案例的定位点不冒充完整分布。地点介绍在折叠正文之前显示范围说明，展开主题图例可以查看仅定位对象。已有色面的山系、高原与平原说明同步改为相应参考范围。

五大洋、地中海、马六甲与直布罗陀海峡，以及中国近海四个海区、台湾海峡和琼州海峡采用Natural Earth v5.1.2、1:1000万海洋地理标注参考面，固定原始NE_ID与名称双重核对，保留南北分片。输入锁为`scripts/marine-reference-inputs.lock.json`，重建入口为`python scripts/build-marine-references.py`，来源与输出哈希见研究／公开`marine-reference-sources.json`。这些图形用于学习位置与展布，不是完整海洋水面、法定海界、领海或航线；南大洋正文的南纬60°约定与Natural Earth标注范围分别说明。

除上述 16 个 Natural Earth 海域参考面，地图还提供 115 个按 ID 核对的海域数据概览。新增海域使用可见地名响应点击，色面按选择加载，不抢占相邻河口、海峡和其他卡片的点击区域。地名索引见 `src/data/marine-labels.json`。山地、河道、湖泊和岛屿分别使用各自的校名规则，同名对象不共享跨类型译名。

白令海峡单独采用英国海洋数据中心的 [SeaVoX v19](https://doi.org/10.14284/590)（2023，CC BY 4.0）。按 [MRGID 24122](https://www.marineregions.org/gazetteer.php?id=24122&p=details) 和英文名核对唯一记录，绑定 `region-marine-seavox-24122`。选中时才加载 `public/data/strait-reference-regions.geojson`。这一分区包括海峡两端较宽的水域。两套海岸线的概化程度不同，沿岸局部会有错位。保留原分区和 34 个内环，不用底图裁边。图形仅供辨认位置，不能用于界线或航道判定。

定位点来自[华盛顿大学航次报告](https://psc.apl.washington.edu/HLD/Bstrait/CruiseReportKhromov2010wEL_verOct11.pdf)回收站位表中的 A2-09（北纬 65°46.870′、西经 168°34.044′）。57 米是该站水深。卡片输入为 `data/reading/bering-strait.mjs`。初次运行 `python scripts/build-strait-reference.py --fetch` 时，脚本按 `scripts/strait-reference-inputs.lock.json` 核对单条记录的哈希后写入本地缓存。此后用 `python scripts/build-strait-reference.py --check` 离线复核几何、站位及研究和公开目录中的 `strait-reference-sources.json`，不会改写文件。

明确 ID 的地名校订保存在`scripts/geographic-name-corrections.json`，通过`geographic_names.py`接入原始数据生成。巴西中央高原与巴西高原分别对应原始PLANALTO CENTRAL和BRAZILIAN HIGHLANDS；熊岛补充东西伯利亚海限定，删除误指印度尼西亚岛群的英文别名；南高止山脉不再使用整个西高止山脉的英文别名。几何未因译名而改变。

中国轮廓由原有中国大陆、台湾、香港、澳门四组真实几何合并，地区记录保留中国归属及原始统计范围。台湾省复用原始省级岛群，金门源单元归入福建；未推绘缺失小岛。`python scripts/build-china-presentation.py`可在底层资料重建后重做归属和名称整理，来源、处理及哈希见`china-presentation-sources.json`。原始统计数值不被合成为未经来源支持的全国合计，专题统计着色也不把大陆数据延伸到其他地区。

涉及这些资料的完整同步顺序：先重建原始图层，再运行地名校订与中国展示整理，重建四大地理区、地貌与海域参考，执行 `npm run reading:build` 重建阅读资料、复核最终范围并同步来源清单。新增卡片来源须同步对应`data/reading/edited-topics/`输入中的来源清单，保留正文、章节和案例校验。完成后运行数据、构建及相应浏览器检查。
