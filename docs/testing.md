# 验证与浏览器测试

[返回项目首页](../README.md)

## 常规检查

```sh
npm ci
npm run data:check
npm test
npm run build
```

数据检查读取随仓库提供的文件及校验记录，不需要原始数据缓存。它能验证清单同步、绑定和输出哈希，不能代替重新核读全部来源或原始几何核验。构建检查源码及随站数据和静态产物各自不超过 100,000,000 字节。

`npm run build` 会检查应用、浏览器测试和 Playwright 配置的 TypeScript 类型。只想检查类型时可运行 `npx tsc --noEmit`。浏览器交互仍需用下面的命令单独验证。

修改国家语言解析逻辑时，另外运行 `python3 -m unittest discover -s scripts -p 'test_country_languages.py'`，检查词源／克里奥尔名称、混合条目、来源顺序与未译名称的保留。`tests/optimization.spec.ts` 覆盖独立的“随便看看”入口、换一批、面板固定、普通地图对象对比、手机对比摘要及国家资料缺失状态。

## 生产冒烟测试

```sh
npx playwright install chromium
npm run check:compat
npm run test:e2e:smoke
```

构建时会检查页面视口和媒体查询。`npm run check:compat` 再用 Chromium 检查地图是否铺满标题栏下方区域，以及手机搜索框和图例能否操作。在首页点「画路线」，输入「汉水」，候选应排在输入框下方，点选后起点应为「汉江（汉中段）」。独立路线页用一条还缺终点的草稿检查地图、途经点输入和排序按钮，检查期间无需联网读取高程。

默认检查包含桌面、手机和部分浏览器特性缺失的模拟场景。可用 `npm run check:compat -- --webkit` 验证 WebKit，或用 `npm run check:compat -- --chromium "$OLD_CHROMIUM"` 验证另行准备的旧内核。后者只测试可信的本地静态产物，测试中拦截站外请求。模拟结果和实际内核结果分别记录，均不能替代真机验证。

先完成生产构建。冒烟配置会在独立端口自动启动预览，不复用未知服务器；桌面和手机均检查真实地图绘制、搜索阅读、收藏与分享恢复、主题图例和许可文件。它使用 Playwright Chromium，不依赖系统 Google Chrome，也不启用外部在线地图服务。

如果当前网络无法下载 Chromium，可在已安装 Google Chrome 的机器上使用 `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e:smoke` 做本地检查。报告应注明实际浏览器；这不代表默认 Chromium 或 GitHub CI 已经运行通过。

可用 `SMOKE_BASE_PATH=/terra-atlas/` 检查相应子目录构建，例如：

```sh
npm run build -- --base=/terra-atlas/
npm run check:compat -- --base /terra-atlas/
SMOKE_BASE_PATH=/terra-atlas/ npm run test:e2e:smoke
```

完成后如需恢复根路径预览，重新执行默认构建。

## 完整交互回归

另开终端启动预览：

```sh
npm run preview -- --port 4176 --strictPort
```

默认完整回归使用本机 Google Chrome，覆盖桌面、手机竖屏和手机横屏：

```sh
SITE_URL=http://127.0.0.1:4176 npm run test:e2e
```

也可使用已安装的 Playwright Chromium：

```sh
PLAYWRIGHT_CHANNEL=chromium SITE_URL=http://127.0.0.1:4176 npm run test:e2e
```

配置不自动重试失败用例。报告、截图和失败 trace 默认位于忽略的 `.local/verification/`；`EVIDENCE_DIR` 和 `RESULT_FILE` 可另设输出。冒烟用例单独运行，不重复混入完整回归。

在线地图回归中的受控瓦片测试与真实服务连通／绘制检查分别记录。CI、浏览器模拟手机视口或 HTTP 成功响应不代表真机、全部网络或真实外部地图交互已经通过。

语言主题回归：`npm run test:e2e -- tests/theme-legends.spec.ts` 包含广东、海口、三亚的实际国家色面查询、图例汉语筛选，以及切换地方视图后汉语方言合并与粤语单独筛选。

`tests/discovery-navigation.spec.ts` 验证“主题／随便看看”切换保留相机与主题、独立地点阅读、返回主题、浏览器后退，以及范围和分类对推荐与随机跳转同时生效。

`tests/area-presentation.spec.ts` 检查四大地理区实际色面及代表地点命中、搜索定位到地形／大洲完整范围、跨日期线的北美洲，以及“蒙古高原”和“内蒙古高原”不混绑、河流仍为线与山峰仍为点。结合 `tests/exploration.spec.ts`、`tests/dateline-navigation.spec.ts` 和 `tests/theme-legends.spec.ts` 验证搜索、地图点击、视野与图例；新增范围的输入与输出哈希由 `data:check` 核验，数字化分区的配准、有效性、覆盖与互不重叠由 `scripts/build-china-regions.py` 验证。

`tests/review-fixes.spec.ts` 覆盖关闭城市／流域／板块图层后的收藏与视图恢复、真实几何和保存相机、异步恢复被新选择取消、首页退出工具与收藏页、搜索组合框键盘语义、对比筛选、删除撤销，以及新收藏名称和视图要素引用的持久化。首页默认“随便看看”，完整主题库由“主题”入口打开；主题分类需要展开后选择。搜索框使用 `combobox` 角色。

### 外观模式回归

`tests/appearance.spec.ts` 覆盖跟随系统、实时系统外观变化、手动日间／夜间覆盖、重载持久化、旧收藏与笔记迁移，以及本地存储不可用时的降级。三个视口检查夜间搜索、阅读面板、资料弹窗和手机更多菜单；切换前后核对相机、选中几何、专题配色与日间底图恢复。在线详细底图使用受控瓦片夹具，确认异步加载后采用当前外观，外观切换不重新请求元数据。

外观只修改界面、底图和文字对比度；气候、人口、语言、宗教等专题图层与图例继续使用原来的数据颜色。分享链接和保存的地图视图不会覆盖接收浏览器的外观偏好。浏览器测试中的手机视口是触摸模拟，不能替代实体设备验收。

## 完整专题阅读

调整目录与文中互动时，可以先在生产预览上运行相关用例。例如，下面一组覆盖目录搜索、章节引用、阅读位置、省区面积对照、三级阶梯剖面与逐月海温。

```sh
npm run test:e2e -- tests/topic-library.spec.ts tests/reading-continuity-citations.spec.ts tests/reading-reload.spec.ts tests/reading-lab-province-size.spec.ts tests/reading-lab-steps.spec.ts tests/story-ocean.spec.ts
```

其他文中互动见 `tests/reading-lab-*.spec.ts`，独立作品见 `tests/story-*.spec.ts`，阅读定位、图片浏览与分享见 `tests/reading-continuity*.spec.ts`。桌面、手机竖屏和横屏三个视口默认都会运行。使用 WebKit 复测这组用例时，在文件列表前加 `--config playwright.webkit.config.ts`，配置会单独保存结果和截图。

`npm run test:e2e -- tests/reading.spec.ts` 在桌面、手机竖屏和横屏检查：地图不提前请求完整正文、40 个主专题检索、真实图片与许可、大图键盘关闭、案例地图往返、浏览器前进后退、章节恢复、收藏与导出导入、冷启动分享链接、网络失败重试和日夜布局。

`npm run data:check` 另检查全部文章、章节 ID、地点链接、媒体来源与文件哈希，保证每张精选卡片都有完整阅读入口。专题来源为 `data/reading/`；修改后运行 `npm run reading:build`，同步公开正文与来源清单，再运行检查。照片下载与原始查询缓存不参与构建，日常构建无需外部图片服务。

初始32份校订稿保存在 `data/reading/edited-topics/`，作为后续修订的基线输入；`language-lesson.mjs` 保留语言篇原始结构与来源。生成阶段先核对基线章节地址、分组、案例与来源，再应用地貌与世界地理新稿，允许重排章节和配图，检查篇内图片不重复。数据检查要求公开文章与实际采用的校订稿或 `*-articles.json` 一致，简版与 `data/reading/map-essays.json` 或对应的 `*-map-guides.json` 一致，且每段指向支持它的完整章节。比较表检查列数和内容，数值图保留原有来源。写作方向见 `docs/writing.md`；文字编辑不代表重新核验了全部外部资料。

`tests/editorial-reading.spec.ts` 从目录逐篇打开40 个主题，核对每篇真实图片加载，并遍历所有插图与数据地图；另检查两极篇的介绍顺序、图片放大、非分组文章手机选章及刷新恢复，以及日夜正文的横向溢出。`tests/china-terrain-reading.spec.ts` 保留中国地形四幅位置插图的真实地图入口与阅读往返检查。手机与横屏仍是浏览器模拟。

`tests/topic-consolidation.spec.ts` 验证40 个主主题、旧标题搜索到具体章节、同一主主题内连续跳转、手机分组目录、丹霞与14座高峰地图入口、新天气与气候变化正文，以及新收藏与分享章节。单元测试核对原始专题的保留内容，并逐项检查两个撤下专题的旧章节与案例目的地。

`tests/map-topic-list.spec.ts` 检查地图侧栏的“主题地图”标签：打开 40 个主题的列表时保持地图与视野，卡片主操作直接切换地图主题，当前主题标记、返回列表及独立图文阅读入口均可用。

`tests/map-guides.spec.ts` 验证地图侧栏导读默认展开、说明与案例入口先于全文按钮、真实案例定位与返回、配图及完整文章按需进入；数据校验逐项核对40 个主题的导读出处与案例ID。

`tests/reading-reload.spec.ts` 在桌面、手机竖屏和横屏检查刷新恢复：主题目录的范围／分类／搜索、专题章节与段内位置、刚滚动就刷新、地图案例与返回阅读、浏览器前进后退、旧版已打开页面，以及多个标签页的阅读位置互不覆盖。新打开的分享链接优先进入指定章节，刷新同一链接则延续后续学习状态。

`tests/history-writes.spec.ts` 连续输入 120 次目录筛选条件或图层透明度，核对历史记录写入次数、即时刷新和前进后退。还会暂时拒绝写入，检查恢复后地址和筛选是否一致、是否多出浏览记录。Chromium 和 WebKit 均运行这组用例。

`tests/navigation-races.spec.ts` 从已加载的地图连续进入气候、交通、板块和省区专题，检查阅读期间的请求与视野。返回省区地图应显示全部 34 个省级行政区，且不加载中途读过的板块边界。另一组检查让底图在阅读时才加载完成，再从文章定位澳门，核对选中范围、缩放、后退焦点和前进后的视野。

`tests/records-multitab.spec.ts` 还会按住收藏面板的导出按钮，等底图加载完成后再松开。检查按钮位置和最终下载，避免加载提示消失时移动操作区。

`tests/marine-hydrology.spec.ts` 检查白令海峡从搜索结果和不带视野的地点链接进入时的实际位置、按需加载、来源说明和刷新恢复。放大后分别查询两座岛内和岛间水道，确认高亮只覆盖水道。带视野的分享链接由 `tests/share-restoration.spec.ts` 另行核对。

地貌两篇修订阶段，目录数量由32减至28，随后经世界地理拆分更新为当时的30篇；原32份校订输入保留作溯源。`tests/landform-reading.spec.ts` 专门验证旧主题／章节分享、旧收藏和进度迁移、5／9节目录、长文插图位置与地图往返。既有阅读、刷新和地图导读测试同步改用新篇及大章节，其他主题的测试继续保留。

七大洲、五大洋与世界区域比较拆分后，当时的目录为30篇。对应新稿、地图简版和来源分别在 `data/reading/world-geography-{articles,map-guides,sources}.json`，旧32份校订输入仍作溯源。`data:check` 核对七洲／五洋面积图与记录的原始数值及单位，单元测试另核对逐洲逐洋介绍与旧问题进度迁移。

`tests/world-oceans-reading.spec.ts` 在三个视口验证旧主题和章节分享、刷新、拆分后的收藏及进度、七洲／五洋面积图与真实地图往返；`tests/reading-inline-map.spec.ts` 验证配图地图按需创建、真实点面、主地图句柄独立、一次一个实例、收起释放、夜间模式、完整地图往返及几何请求失败重试；`reading-inline-map-loading.spec.ts` 拦住真实几何请求，检查初始化前控制不可选、加载完成后地点选择与定位一致。全部主题的图片与正文检查继续由 `editorial-reading.spec.ts` 遍历。手机与横屏仍为浏览器模拟。

同时运行多个Playwright命令时，应分别设置 `EVIDENCE_DIR` 与 `RESULT_FILE`，避免一个运行清理另一个运行的trace或截图目录。

`tests/coastal-reading.spec.ts` 检查撤下专题的旧静态地址、早期分享链接、近海专题检索、配图加载，以及琼州海峡真实参考面与阅读往返。

## 目录布局与区域表达

`tests/study-layouts.spec.ts` 检查“学主题”的分类默认展开、不再出现基础推荐入口，以及图文卡片／紧凑列表／分类目录的切换、搜索筛选保持、刷新、多标签页和本地存储不可用。三个视口同时检查阅读与地图入口及横向溢出。

`tests/area-presentation.spec.ts` 和配图地图测试检查四大高原都有实际色面，内蒙古高原按新来源范围绘制；区域搜索仍区分内蒙古高原与更大的蒙古高原，并核对锡林郭勒、呼伦贝尔命中，北京、鄂尔多斯和乌兰巴托不命中。`tests/map-extent-clarity.spec.ts` 另检查五大洋、地中海与两个海峡的真实面绘制、默认可见的范围说明及仍只定位的区域说明。

`tests/china-presentation.spec.ts` 检查中国范围实际覆盖台湾、台湾省面、中文搜索与点击归属，以及宗教、语言的分列统计仍使用原始统计范围。`scripts/check-china-presentation.py` 对照固定原始输入核验中国几何合并、台湾省与福建省的金门分配，并把独立记录写入私有验证目录。`data:check` 核对全站卡片和40 个主题的范围审核、来源副本、明确ID、地名校订和输入输出哈希；不把程序通过等同于精确地貌测绘。

`tests/selection-restoration.spec.ts` 检查旧浏览记录中的地点名称、范围说明和台北国家首都标记会从当前资料恢复；保留原来的坐标、真实要素ID、气候子类、视野与阅读位置，并检查地点浏览轨迹和前进后退。台港澳城市恢复只使用生成的明确ID元数据，不按近似名称或坐标猜测归属。

`tests/reading-map-links.spec.ts` 遍历全部 40 篇专题，核对原有案例地点仍可通过章节、配图或图表进入地图，同节不重复展示相同地点，正文不横向溢出；另检查34个省级行政区的简短地名、至少44×44像素点击区域、键盘操作、地图往返、刷新与日夜截图。桌面、手机竖屏和横屏均运行。章节入口的展示取舍集中在 `src/lib/reading-map-links.ts`：概览中重复的地点保留在专门解释它的章节，同节已有直接入口的插图或图表不再追加相同链接；案例数据和正文保持完整。

## 专题 SEO 与体积优化

`tests/topic-seo.spec.ts` 核对全部 40 篇 HTML 正文、目录链接、逐页 canonical 和站点地图，以及桌面／手机的独立网址、明确继续阅读、冷启动不请求地图几何、多标签页章节优先级、刷新和地图往返。阅读冷启动不创建主地图；阅读回归使用 `studyReady` 检查实际页面，地图操作仍使用 `baseReady`、真实绘制与要素断言。

生产几何以 `.geojson.gz` 无损提供，故网络拦截同时接受开发 `.geojson` 与发布 `.geojson.gz`。构建时逐文件解压比较与双哈希校验不能替代地图交互回归。容量、缓存边界和压缩约定见 [加载与体积](performance.md)。

## 地图定位与多标签记录

在生产预览上可单独复查本轮优化的入口。

```sh
npm run test:e2e -- tests/river-observation.spec.ts tests/basin-regions.spec.ts
npm run test:e2e -- tests/reading-map-navigation.spec.ts tests/share-restoration.spec.ts
npm run test:e2e -- tests/records-multitab.spec.ts --repeat-each=5
```

长江用例在宜昌坐标查询真实的 `basin-fill`，同时检查可见的长江选中线。它还打开 434 号分区资料，并检查上海河口镜头是否画出岸线。分区测试阻断实际下载和地图处理，验证重试、跨区和关闭后重开。阅读用例检查配图后的可见目标、返回按钮焦点、原段落位置、旧章节链接以及显式分享视野。多标签用例让两个标签页同时收藏，再从第三个标签删除、刷新并导出，核对导出文件中保留的两份阅读进度。性能对照的视口、限速和计时终点见 `docs/performance.md`。

## 中国交通路网

`npm run data:check` 核对交通来源、线路索引和 PMTiles 哈希，并解码全国视图及 G30、G0711、京沪高铁、兰新铁路、台湾高铁的局部瓦片，检查索引中的 ID 对应真实线形。

`tests/transport-map.spec.ts` 在桌面、手机竖屏和横屏验证全国干线显示、张掖附近真实 G30 的点击、全线高亮、图层关闭和瓦片加载失败重试。`tests/transport-search.spec.ts` 检查编号与别名检索、线路收藏、刷新、分享链接，以及直接打开河西走廊后搜索张掖并查看附近高速公路。两份用例使用本站实际构建的归档，浏览器按 HTTP Range 读取数据。

## 自选路线与地图恢复

自选路线的真实瓦片样本、跨高程产品的差异、缺失瓦片重试与重建方法见[自选路线高程核查](route-terrain-audit.md)。

`tests/route-terrain.spec.ts` 分别延迟地图和高程的加载，检查读者按住「沿线数据」时按钮能否留在原位。

- 独立路线页先显示秦岭路线的高程读数，再放行地图模块。地图画布出现前后，地图面板应保持等高。松开鼠标后列表应展开，并能看到西安城区。
- 在主地图打开河西走廊，延迟首批高程响应。按住按钮，等剖面出现再松开，列表仍应展开。每个地点的高度与锁定样点一致，选中张掖后列表和剖面都应指向张掖。

打开已有选点的分享链接时，剖面加载不应把页面从顶部带走。

`tests/route-library.spec.ts` 在独立页保存路线并关闭标签页，再从首页收藏导出记录、跨标签删除和导回，检查甲乙顺序、地图标记与刷新后的游标。改名和确认更新应保留原编号。另一标签页先改名时，旧的确认应失效，草稿仍能另存。另测慢加载时的快捷键、临时存储、GeoJSON 往返与误清空后的撤销。拖动线段和途经点的逐步撤销、重做见 `tests/route-planner.spec.ts`。

带路线的探索记录使用版本 3。旧备份仍可导入。浏览器最多保存 40 条命名路线，合并超限、同一编号的内容冲突或文件格式错误时，整份导入都会取消。测试还会把草稿放进当前标签页，直接打开目录和文章，检查这时没有启动路线编辑器或请求高程。回到地图，收起状态应保留线路，打开编辑器才读取高程。

路线写入、备份导入和合并待处理记录共用浏览器写锁。已有 39 条路线时，让两个标签页各保存一条新路线，只有一页应提示成功，另一页会提示已满，原有的 39 条都要保留。

在 Chromium 和 WebKit 中，下一页拿到写锁时，可能还读不到上一页写入的内容。支持 IndexedDB 的浏览器会用读写事务排队。每次写完，在 localStorage 和 IndexedDB 中记下相同的随机版本号，收藏、路线和笔记等内容只保存在 localStorage。下一页核对版本号，发现不同就先让浏览器接收改动，再重新排队。单独清空 localStorage 或写入中断可能留下孤立的版本号。如果同一版本号持续半秒仍无法匹配，页面会按当前本地记录重新建立版本号。

`tests/records-multitab.spec.ts` 让四个标签页同时收藏和取消收藏不同专题，检查合并后的内容和待处理记录。另一个用例让同一页连续两次读到旧版本，再检查新旧两次收藏是否都保留下来。清空本地记录后应能重新收藏，已清空的内容不应恢复。

单元测试还检查几种写入顺序。一个标签页保存最后一条路线后，排队的备份导入应重新核对容量。浏览器恢复写入时，如果另一页已占满名额，临时路线仍能单独导出，重试不能挤掉旧路线。如果两页都已留下占用最后一个名额的待处理记录，重开页面时保留两条和全部旧路线。用户整理到上限以内后，浏览器再把待处理的改动合入本地记录。

`tests/route-recovery.spec.ts` 在编辑器刚出现时就聚焦起点，检查输入「西安」后仍保留文字和候选。这个检查能发现编辑器过晚移动焦点导致的首字丢失。

`tests/route-export.spec.ts` 在首页与独立页分别下载样点 CSV，核对序号、经纬度次序、里程、甲乙点高程与缺测空格。`tests/route-recovery.spec.ts` 还会模拟 WebGL 启动失败与边界文件 503，确认地图恢复后仍可定位原选点，单独重试边界也不会重读高程。

`tests/route-search.spec.ts` 核查分享链接的首屏视野、地名索引的请求时机和离线选点。`tests/route-terrain.spec.ts` 还会延迟中间一张高程瓦片，确认已返回的部分可以先读、缺口两侧不相连，缺测时不会误报累计爬升。

在生产预览仍运行时，可用 WebKit 复测路线。尤其要核对按下地名后，候选列表会保留到点击完成。手机布局用触屏轻点候选项。WebKit 的拖动用鼠标，分享用无法访问剪贴板时显示的链接。Chromium 的手机布局另测触屏拖动、取消和剪贴板读写。两者均为浏览器模拟。

```sh
npx playwright install webkit
SITE_URL=http://127.0.0.1:4176 npm run test:e2e -- --config playwright.webkit.config.ts
```

这组测试还覆盖手机顶栏、自然区域与海域标注、章节和目录刷新、分享链接、前进后退、跨标签记录及异步返回顺序。检查黑海和东部大尔格沙漠时，等到地图能在地名字样处命中对应的要素编号，再点击或轻触。还需确认点击前未加载该区域的面数据，点击后显示正确边界。浏览器报告默认写入独立的 WebKit 目录。只复测路线时，可以在命令后追加 `tests/route-*.spec.ts tests/map-route.spec.ts`。

`tests/study-dialog.spec.ts` 用键盘打开逐月积雪、四川盆地对照、地理轮廓对照和河流追踪。记录焦点第一次进入弹窗时的标题和控件名称，确认此时关闭按钮已经可用。按 Escape 后，焦点应回到打开弹窗的入口。

`tests/place-notes.spec.ts` 检查两地对比、地点卡片和收藏回顾。只对比长江和黄河时，不应下载河流正文。让河流讲解延迟返回，关闭等待中的卡片，再选青海湖，收到上一份资料时仍应显示青海湖的卡片和来源。另测加载失败后继续搜索、跨类别回顾，以及返回专题后刷新，直至重新打开地图才读取原卡片。

`tests/route-hillshade.spec.ts` 用测试专用的连续坡面核对区间山影的像素、图层顺序、请求清单、收起与清除选点。Chromium 用例还会中断 WebGL 再恢复。单元测试另检验相邻瓦片拼接、透明像元、负高程、平地和跨 180° 经线的选段。真实地形的取样结果由上述地理回归独立核对。

`tests/natural-labels.spec.ts` 从地图上实际显示的东部大尔格沙漠文字进入数据卡。渲染标注时不应请求整套自然区域轮廓。点按后只请求一次，高亮对象须为 `region-1159103631` 的概化参考面。

在本地生产预览上运行 `npm run test:e2e -- tests/route-terrain.spec.ts tests/interactive-geography.spec.ts`，检查两处路线入口的同坐标读数、甲乙选点、地图区间、透明瓦片重试和改线后迟到的响应。秦岭教学剖面另检验 46.4 公里处的悬停和点按读数，以及北坡陡升与分水岭的区别。

`tests/river-observation.spec.ts` 从汉水、渭水别名进入地图，核对实际渲染的河线、分区、图例和卡片，再检查专题中的两条水路在武汉汇合。`tests/reading-map-navigation.spec.ts` 在隔离的预览页使首次地图样式请求返回 503，重试后检查汉江选区、阅读位置与焦点。与 `tests/reading-reload.spec.ts`、`tests/share-restoration.spec.ts` 合跑可复验刷新、分享和标签页隔离。

### 数据扩展与界面联动

在运行完整浏览器回归前，先用同一份输入执行 `npm run reading:build`、`npm run data:check`、`npm test` 和 `npm run build`。测试会读取工作区中的卡片、月表、主题成员与正文，再与生产预览逐项比较。如果改变了数据，重新构建后再开始回归，避免拿新版的章节或地点清单去验证旧的 HTML。

- `tests/city-search.spec.ts` 在城市图层关闭时查省区全名、城市与别名，核对真实选中点、收藏、分享与刷新。
- `tests/city-history.spec.ts` 和 `tests/search-coverage.spec.ts` 检查按 ID 修正历史旧名、同名城市消歧，以及线路与城市索引晚到时能否保留键盘选中的月表。后一个场景需要同时延迟两份索引，因为任一索引都可能填满前十条结果。
- `tests/selection-parts.spec.ts` 从单个河段或水面进入，先查选中数据源的 ID，再操作“查看全部”并核对每个部分的实际屏幕命中。
- `tests/natural-cards.spec.ts` 和 `tests/marine-hydrology.spec.ts` 核对多段河线、旧道与现代河口、海域标注点击、境外流域以及底图首包返回时丢失 WebGL 的恢复。
- `tests/map-picking.spec.ts` 先打开一段只有两个顶点的转换边界，再沿用已打开的卡片查看跨日期变更线的汇聚边界。地图应以卡片所用的真实顶点为中心，两个世界副本中的线段都落在面板外的可见区域内。
- `tests/route-terrain.spec.ts` 模拟河西走廊两张高程瓦片的正文下载中断。自动补读后仍有缺口时，手动重读只请求剩下的一张。另测服务返回 503、像元透明和请求迟到。
- `tests/atlas-shell.spec.ts` 覆盖图内推荐、地图工具与图例、夹在两栏之间的窄屏布局、阅读分包失败和页面分享元数据。
- `tests/state-integrity.spec.ts` 覆盖矛盾的分享地点、重载与历史记录、键盘选择和备份保护。
- `tests/topic-experiments.spec.ts` 和 `tests/optimization.spec.ts` 检查气候、语言、人口实验与山峰参考点距离。`tests/reading-map-links.spec.ts` 验证隐藏和恢复带图表的长文时，阅读位置仍与所点击的地点对应。
- `tests/route-recovery.spec.ts` 检查路线编辑和恢复。默认高程回归用锁定样本；要复核在线瓦片，可以单独运行 `ROUTE_LIVE_TERRAIN=1 SITE_URL=http://127.0.0.1:4176 npm run test:e2e -- tests/route-terrain.spec.ts --project=desktop -g 'geographic profile'`。这个选项会向外部高程服务请求样例路线所在瓦片。

构建末尾的 `scripts/verify-site.mjs` 校验首页、专题目录、全部独立文章及两个路线入口的规范地址，核对站点地图、文章元数据和许可文件，并检查产物中有无原始输入、私密目录、符号链接或调试文件。它只检查静态文件，地图命中与阅读恢复仍由真实浏览器验证。
