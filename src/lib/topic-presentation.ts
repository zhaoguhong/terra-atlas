import rawTopics from '../data/topic-index.json' with { type: 'json' }
import rawKnowledge from '../data/place-index.json' with { type: 'json' }
import rawBindings from '../data/feature-bindings.json' with { type: 'json' }
import type { Knowledge, Topic } from '../types'

/** A category colour is independent of the shared selected-object colour. */
export const TOPIC_MEMBER_COLOR = '#287c73'
export const TOPIC_SELECTED_COLOR = '#e66c2c'
export type TopicSymbolKind = 'point' | 'line' | 'area' | 'reference' | 'peak' | 'port' | 'city'
export interface TopicMemberPresentation {
  legendId: string
  label: string
  color: string
  symbol: string
  kind: TopicSymbolKind
}
export interface TopicPresentation {
  title: string
  note: string
  caseNote?: string
  memberEntries: TopicMemberPresentation[]
}
interface SemanticClass {
  id: string
  label: string
  color: string
  symbol?: string
  kind?: 'port' | 'city'
}
interface PresentationRule {
  note: string
  caseNote?: string
  named?: string[]
  classes?: { semantic: SemanticClass; members: string[] }[]
  fallback?: SemanticClass
}

const knowledge = new Map((rawKnowledge as Knowledge[]).map(card => [card.id, card]))
const bindings = rawBindings as Record<string, string[]>
const regionColors = ['#358577', '#b98a31', '#8570ae', '#bd6b54', '#4b87b2', '#7d8d42', '#b75c8c']
const river: SemanticClass = { id: 'river', label: '河流与水系', color: '#277da8' }
const lake: SemanticClass = { id: 'lake', label: '湖泊与湖群', color: '#418fb5' }
const landform: SemanticClass = { id: 'landform', label: '地形参考', color: '#a5804a' }
const mountain: SemanticClass = { id: 'mountain', label: '山系概化范围', color: '#9b7550' }
const peak: SemanticClass = { id: 'peak', label: '山峰位置', color: '#845b45', symbol: '▲' }
const region: SemanticClass = { id: 'region', label: '区域参考', color: TOPIC_MEMBER_COLOR }
const city: SemanticClass = { id: 'city', label: '城市与地区案例', color: '#456a9e', symbol: '●', kind: 'city' }
const port: SemanticClass = { id: 'port', label: '港口案例', color: '#276f92', symbol: '◆', kind: 'port' }
const transport: SemanticClass = { id: 'transport', label: '交通工程参考点', color: '#8a6caa', symbol: '■' }
const hub: SemanticClass = { id: 'hub', label: '陆路枢纽案例', color: '#c17838', symbol: '■' }
const strait: SemanticClass = { id: 'strait', label: '海峡参考点', color: '#367b94', symbol: '●' }
const canal: SemanticClass = { id: 'canal', label: '运河参考点', color: '#7864a3', symbol: '■' }
const ocean: SemanticClass = { id: 'ocean', label: '海域参考点', color: '#438eab', symbol: '●' }
const crop: SemanticClass = { id: 'crop', label: '种植农业案例', color: '#438956', symbol: '●' }
const irrigation: SemanticClass = { id: 'irrigation', label: '灌溉农业案例', color: '#3086a0', symbol: '●' }
const pasture: SemanticClass = { id: 'pasture', label: '牧业与草原案例', color: '#a88d32', symbol: '●' }
const coal: SemanticClass = { id: 'coal', label: '煤炭与煤层气案例', color: '#706155', symbol: '◆' }
const oilGas: SemanticClass = { id: 'oil-gas', label: '油气与能源案例', color: '#b67635', symbol: '◆' }
const renewable: SemanticClass = { id: 'renewable', label: '风能与太阳能案例', color: '#b18d26', symbol: '◆' }
const hydro: SemanticClass = { id: 'hydro', label: '水能工程案例', color: '#287fae', symbol: '◆' }
const mineral: SemanticClass = { id: 'mineral', label: '矿产案例', color: '#855a9f', symbol: '◆' }
const industry: SemanticClass = { id: 'industry', label: '产业转型案例', color: '#587595', symbol: '■' }

const authoredRules: Record<string, PresentationRule> = {
  'landform-processes': {note:'山地、黄土地区与河流分别提供构造、风尘沉积和流水作用的观察入口。',caseNote:'图面使用原有山系概化范围和真实河道，不表示各类地貌的完整分布。'},
  'landform-karst': {note:'标出桂林、石林、武隆三处代表点与云贵高原背景，对照地表峰林与地下溶洞。'},
  'landform-danxia': {note:'标出丹霞山与崀山，对照红层砂砾岩的丹崖赤壁。'},
  'landform-glaciers': {note:'以高大山系与冰蚀湖群对照现代冰川与冰期遗迹。'},
  'landform-coasts': {note:'用丘陵岩岸、河口三角洲与红树林潮滩对照不同海岸。'},
  'water-cycle': {note:'用河流、湖泊与岩溶点位串联地表径流、蓄水与下渗。'},
  'earth-hazards': {note:'用山地、低地河网与断层带案例对照地质与气象灾害背景。'},
  'earth-seasons': {note:'圆点标示不同纬度的观察位置，结合经纬网比较昼夜与时差。',fallback:{id:'observation',label:'概念观察点',color:TOPIC_MEMBER_COLOR,symbol:'●'}},
  'earth-map-reading': {note:'圆点标示读图观察位置，结合经纬网与地形比较坐标、比例尺与坡度。',fallback:{id:'observation',label:'地图阅读观察点',color:TOPIC_MEMBER_COLOR,symbol:'●'}},
  'china-regions': {
    note: '颜色区分北方、南方、西北与青藏四大地理区，点选可查看对照。',
    caseNote: '分区参考 Jiang 等（2023），分界为宽幅过渡带，非行政区界。',
    named: ['northern-china', 'southern-china', 'northwestern-china', 'qinghai-tibet-region'],
    classes: [
      {semantic:landform,members:['qinling']},
      {semantic:{id:'farm',label:'农牧业观察点',color:'#5c834f'},members:['hetao-irrigation','xilingol-pasture','rice-farming','china-grain']},
    ],
  },
  'china-provinces': {
    note: '省区统一着色，点选可单独高亮并查看各省小传。',
    caseNote: '含台湾省与港澳特别行政区；省界为 1:1000 万概化参考范围。',
    fallback: { id: 'province', label: '省级行政区', color: TOPIC_MEMBER_COLOR },
  },
  'china-relief-steps': {
    note: '颜色区分高原、盆地、平原与丘陵案例；地形背景用于观察高低变化。',
    caseNote: '显示典型地形范围与参考点，尚未绘制三级阶梯的分界线或分区面。',
    classes: [
      { semantic: { id: 'plateau', label: '高原案例', color: '#8c76a9' }, members: ['tibetan-plateau', 'loess-plateau', 'inner-mongolian-plateau', 'yunnan-guizhou-plateau'] },
      { semantic: { id: 'basin', label: '盆地案例', color: '#ba8f45' }, members: ['qaidam-basin', 'sichuan-basin'] },
      { semantic: { id: 'plain', label: '平原案例', color: '#5d936d' }, members: ['northeast-china-plain', 'north-china-plain', 'yangtze-middle-lower-plain'] },
      { semantic: { id: 'hills', label: '丘陵参考点', color: '#b37c58' }, members: ['liaodong-hills', 'shandong-hills', 'southeast-hills'] },
    ],
  },
  'china-lakes': { note: '蓝色色面表示概化水面范围，名称区分各湖；湖岸来自同一地理数据口径。' },
  'china-agriculture': {
    note: '颜色区分种植、灌溉与牧业案例；平原范围提供地形参照。',
    caseNote: '显示典型农业地点与地形参照，尚未加载完整耕地、作物或牧区分布。',
    classes: [
      { semantic: crop, members: ['northeast-blacksoil', 'rice-farming'] },
      { semantic: irrigation, members: ['hetao-irrigation'] },
      { semantic: pasture, members: ['xilingol-pasture'] },
    ],
  },
  'china-energy-resources': {
    note: '颜色区分煤炭、风光能源、水能工程与矿产案例；菱形表示地点。',
    caseNote: '能源矿产显示典型地点；柴达木盆地色面为地形参照，不表示矿区范围。',
    classes: [
      { semantic: coal, members: ['qinshui-coal'] },
      { semantic: renewable, members: ['hexi-renewables'] },
      { semantic: hydro, members: ['three-gorges-project'] },
      { semantic: mineral, members: ['qarhan-resources'] },
    ],
  },
  'china-transport': {
    note: '不同颜色与符号区分港口、陆路枢纽、工程参考点和行政地区。',
    caseNote: '铁路与运河目前使用参考点，地图未加载这些工程的真实线路。',
    classes: [
      { semantic: hub, members: ['zhengzhou-transport'] },
      { semantic: transport, members: ['qinghai-tibet-railway', 'grand-canal'] },
      { semantic: port, members: ['ningbo-zhoushan-port'] },
      { semantic: city, members: ['chongqing', 'tianjin'] },
    ],
  },
  'world-continents': {
    note: '颜色区分七大洲，大洋洲含分散岛群以参考点标示。',
    named: ['asia-continent', 'europe-continent', 'africa-continent', 'north-america-continent', 'south-america-continent', 'oceania-region', 'antarctica'],
  },
  'world-plateaus-plains': {
    note: '颜色区分高原、平原与流域地形参考，以名称辨认具体地区。',
    caseNote: '当前仅部分地区有概化范围，其余使用参考点定位。亚马孙盆地色面是概化标注参考，不是汇水区边界。',
    classes: [
      { semantic: { id: 'plateau', label: '高原与高地', color: '#a77b4e' }, members: ['tibetan-plateau', 'deccan-plateau', 'ethiopian-highlands', 'brazilian-highlands'] },
      { semantic: { id: 'plain', label: '平原参考', color: '#5a9272' }, members: ['great-plains', 'ganges-plain', 'pampas'] },
      { semantic: { id: 'basin', label: '流域地形参考', color: '#8b78a9' }, members: ['amazon-basin'] },
    ],
  },
  'world-deserts': {
    note: '气候色面作背景；沙漠概化范围和参考点使用同一颜色。',
    caseNote: '沙漠点位是典型景观案例；澳大利亚国家范围不表示整个国家都是沙漠。',
    classes: [{ semantic: { id: 'desert', label: '沙漠与干旱景观', color: '#bd9755' }, members: ['sahara', 'taklamakan', 'gobi-desert', 'atacama-desert', 'namib-sand-sea'] }],
  },
  'world-tectonics': {
    note: '颜色区分张裂、碰撞、俯冲、走滑与热点案例；三角形帮助辨认山峰。',
    caseNote: '构造案例与USGS概化板块边界分别说明；边界类型不能代替局地断层和地震活动资料。',
    classes: [
      { semantic: { id: 'rift', label: '张裂案例', color: '#b17a36', symbol: '◆' }, members: ['iceland-rift', 'east-african-rift'] },
      { semantic: { id: 'collision', label: '大陆碰撞案例', color: '#9b7550' }, members: ['himalayas'] },
      { semantic: { id: 'subduction', label: '俯冲相关案例', color: '#a85555' }, members: ['andes', 'fujisan'] },
      { semantic: { id: 'transform', label: '走滑断层参考点', color: '#76679d', symbol: '◆' }, members: ['san-andreas-fault'] },
      { semantic: { id: 'hotspot', label: '热点火山参考点', color: '#ca7540', symbol: '▲' }, members: ['hawaii-hotspot'] },
    ],
  },
  'world-ecosystems': {
    note: '颜色区分森林、草原、湿地与干旱景观案例；点位帮助查阅地区。',
    caseNote: '当前使用典型地区参考点，尚未加载全球生态区或植被覆盖范围。',
    classes: [
      { semantic: { id: 'forest', label: '森林案例', color: '#39745a' }, members: ['amazon-rainforest', 'canadian-boreal-forest'] },
      { semantic: { id: 'grassland', label: '草原案例', color: '#88954c' }, members: ['serengeti-savanna', 'pampas'] },
      { semantic: { id: 'wetland', label: '湿地案例', color: '#348b9b' }, members: ['okavango-delta', 'sundarbans-mangroves'] },
      { semantic: { id: 'desert', label: '干旱景观案例', color: '#bd9755' }, members: ['namib-sand-sea'] },
    ],
  },
  'world-energy-industry': {
    note: '颜色与符号区分油气、矿产、产业转型和港口案例。',
    caseNote: '当前显示典型地点，不表示全部产地、矿区、工业区或运输网络。',
    classes: [
      { semantic: oilGas, members: ['persian-gulf-energy', 'north-sea-energy'] },
      { semantic: mineral, members: ['atacama-copper'] },
      { semantic: industry, members: ['ruhr-industry'] },
      { semantic: port, members: ['rotterdam-port'] },
    ],
  },
  'world-agriculture-food': {
    note: '颜色区分小麦、稻作、牧业和经济作物案例，名称区分具体地点。',
    caseNote: '当前是典型农业地点，尚未加载全球耕地、作物分布或粮食贸易流量。',
    classes: [
      { semantic: { id: 'wheat', label: '小麦种植案例', color: '#b18c2e' }, members: ['great-plains-wheat'] },
      { semantic: { ...crop, id: 'rice', label: '稻作案例' }, members: ['mekong-delta-farming', 'rice-farming'] },
      { semantic: pasture, members: ['pampas'] },
      { semantic: { id: 'commercial-crop', label: '经济作物案例', color: '#926081' }, members: ['kafa-coffee'] },
      { semantic: { id: 'grain', label: '粮食统计参考点', color: '#4d7c92', symbol: '■' }, members: ['china-grain'] },
    ],
  },
  'world-transport-trade': {
    note: '颜色与符号区分港口、铁路工程、海峡和运河参考点。',
    caseNote: '当前显示交通与贸易节点；尚未加载真实航线、铁路线路或贸易流量。',
    classes: [
      { semantic: port, members: ['rotterdam-port', 'singapore-port'] },
      { semantic: transport, members: ['gotthard-rail'] },
      { semantic: strait, members: ['malacca-strait'] },
      { semantic: canal, members: ['suez-canal', 'panama-canal'] },
    ],
  },
  'world-polar-comparison': {
    note: '颜色区分北极、南极与北方森林对照案例。',
    caseNote: '色面标示南极洲、北冰洋与南大洋的概化参考范围。',
    classes: [
      { semantic: { id: 'arctic', label: '北极地区与北冰洋', color: '#5794ad' }, members: ['arctic-region', 'arctic-ocean'] },
      { semantic: { id: 'antarctic', label: '南极洲与南大洋', color: '#8b82b4' }, members: ['antarctica', 'southern-ocean'] },
      { semantic: { id: 'boreal-forest', label: '北方森林对照点', color: '#4b8667' }, members: ['canadian-boreal-forest'] },
    ],
  },
  'world-regional-comparison': {
    note: '颜色区分国家范围与宽泛区域参考点；名称帮助辨认具体地区。',
    caseNote: '东南亚、中东、欧洲西部与撒哈拉以南非洲使用参考点，未用国家范围替代区域边界。',
    classes: [
      { semantic: { id: 'broad-region', label: '宽泛区域参考点', color: '#a17b48' }, members: ['southeast-asia', 'middle-east', 'western-europe', 'sub-saharan-africa'] },
      { semantic: { id: 'country', label: '国家范围', color: TOPIC_MEMBER_COLOR }, members: ['japan', 'india', 'brazil', 'australia'] },
    ],
  },
}

// The published catalogue is authoritative: retired subjects have no runtime aliases.
const mergedRules:Record<string,PresentationRule>={
  'china-terrain':{note:'按高原、盆地、平原与丘陵分色，对照中国三级地势骨架。',caseNote:'自然区采用 1:1000 万概化标注参考范围；内蒙古高原依据地貌分区图数字化。',classes:authoredRules['china-relief-steps'].classes!.map(group=>group.semantic.id==='basin'?{...group,members:[...group.members,'tarim-basin','junggar-basin']}:group)},
  'world-terrain':{note:'用山系参考范围与三角形峰顶对照各大洲的地形骨架。'},
  'landform-landscapes':{classes:[{semantic:landform,members:['hawaii-hotspot','mekong-delta-farming','sundarbans-mangroves']}],note:'用河流、自然区与典型景观点对照不同地貌的成因与形态。'},
  'landform-processes':{note:'用山地、河流与岩石景观点串联内外力造貌与岩石循环。'},
  'world-tectonics':{note:'用山系、裂谷、断层与火山点位对照板块运动；可叠开板块边界图层。'},
  'landform-rivers':{note:'用河道、平原与三角洲点位串联上游下切、中游摆动与河口堆积。'},
  'landform-wind':{note:'用荒漠、黄土与黄河河道串联风蚀雅丹、风积沙海与流水切沟。'},
  'china-rivers':{note:'蓝线标示干流河道，色面标示湖泊，沿线串联地形与城市节点。'},
  'world-rivers':{note:'蓝线与湖面标示主要水系，配合周边区域对照气候与农耕。'},
  'drylands':{note:'串联沙漠、盆地、高山冰雪水源与绿洲河湖，观察干旱区的水脉。'},
  'world-ecosystems':{note:'按森林、草原、湿地与荒漠分色，对照不同水热条件下的景观带。'},
  'atacama-coast':{
    note:'从伊基克和安托法加斯塔的海边向东，在安第斯山西侧找到卡拉马。',
    caseNote:'城市标记采用聚落定位点，采雾点标示研究地概位。机场气象站与剖面取样位置另见正文。',
    classes:[
      {semantic:{...city,label:'海港与内陆城市'},members:['iquique','antofagasta','calama']},
      {semantic:{id:'fog',label:'海雾研究点',color:'#886127'},members:['alto-patache']},
    ],
  },
  'china-seasons':{
    note:'沿中国东部从漠河到三亚，比较一年里日照、气温和降水的变化。',
    caseNote:'漠河用气象站定位，其余四处标明城市位置。正文用网格资料比较各地气候。',
    classes:[
      {semantic:{id:'station',label:'气象站位置',color:'#875936',symbol:'●'},members:['mohe']},
      {semantic:{...city,label:'四季观察城市'},members:['harbin','wuhan','guangzhou','sanya']},
    ],
  },
  'sichuan-tibet':{
    note:'从成都平原向西，经康定、理塘到金沙江边，再沿山谷到达拉萨。',
    caseNote:'标记只说明沿途地点的位置。正文按样线读取地形高程，未沿公路测量坡度。',
    classes:[
      {semantic:{...city,label:'起点与终点'},members:['chengdu','lhasa']},
      {semantic:{id:'valley',label:'沿途观察点',color:'#92582c'},members:['kangding','litang','zhubalong','bomi']},
    ],
  },
  'mountain-rain':{
    note:'从霍基蒂卡向东越过南阿尔卑斯山，比较新西兰南岛山地两侧的年降水量。',
    caseNote:'城市点用于辨认海岸位置。两座机场和山地雨量站的海拔与降水记录见正文。',
    classes:[
      {semantic:{...city,label:'山脉两侧的城市'},members:['hokitika','christchurch']},
      {semantic:peak,members:['aoraki']},
      {semantic:{id:'station',label:'气象站位置',color:'#875936'},members:['tekapo-ews']},
    ],
  },
  'sahara-amazon':{
    note:'从撒哈拉腹地向南，先到尼日尔河边的尼亚美，再横渡大西洋到亚马孙河边的马瑙斯。',
    caseNote:'城市定位点用来比较气候，沙漠和雨林的概化范围只作地理参考。格网统计口径见正文。',
    classes:[
      {semantic:{...city,label:'降水观察城市'},members:['in-salah','niamey','manaus']},
      {semantic:river,members:['amazon-river','niger-river']},
      {semantic:ocean,members:['atlantic-ocean']},
      {semantic:mountain,members:['andes']},
    ],
  },
  'sea-level':{
    note:'比较太平洋和大西洋两岸的潮位，再到朱诺和格兰德岛看陆地升降的影响。',
    caseNote:'站点按 NOAA 记录的位置标注。逐时水位的平移实验只适用于所选站点，图中未推算淹没范围。',
    classes:[
      {semantic:{id:'tide-hours',label:'逐时潮位对照站',color:'#167794'},members:['san-francisco-gauge','boston-gauge']},
      {semantic:{id:'land-motion',label:'陆地升降对照站',color:'#99512d'},members:['juneau-gauge','grand-isle-gauge']},
      {semantic:port,members:['rotterdam-port']},
    ],
  },
  'nile-desert':{
    note:'沿白尼罗河向北，在喀土穆找到青尼罗河的汇入口，再往下游看阿特巴拉和阿斯旺。',
    caseNote:'城市点用于辨认沿河位置，水文测站位置见流量实验。概化水面显示今天的湖泊和水库。',
    classes:[
      {semantic:{...city,label:'沿河城市'},members:['juba','khartoum','atbara','aswan']},
    ],
  },
  'australia-coast':{
    note:'沿人口密度色块看四座沿海城市，再向内陆追踪墨累河两岸的聚落。',
    caseNote:'人口密度取 2020 年格网估算。城市点标示位置，图中没有划定海岸带或都会区边界。',
    classes:[
      {semantic:{...city,label:'沿海城市'},members:['sydney','melbourne','perth','darwin']},
      {semantic:mountain,members:['great-dividing-range']},
      {semantic:river,members:['murray-river']},
    ],
  },
  'atlantic-winter':{
    note:'循北纬 48° 附近，从纽芬兰岛的巴斯克港望向法国的洛里昂。',
    caseNote:'圆点标示城市。海上的观察点标示洋流经过的海域，流路会随时间改变。',
    classes:[
      {semantic:{...city,label:'两岸港城'},members:['port-aux-basques','lorient']},
      {semantic:port,members:['rotterdam-port']},
      {semantic:{id:'warm-current',label:'湾流观察点',color:'#b45536'},members:['gulf-stream']},
    ],
  },
  'japan-arc':{
    note:'从太平洋的海沟向西看，地震震中与火山相距多远？',
    caseNote:'海沟只标一处海底地形格的中心。板块线经过概化，震中表示震源在地表的投影。',
    classes:[
      {semantic:{...peak,label:'火山峰顶'},members:['iwate-volcano','fujisan']},
      {semantic:{id:'trench',label:'海沟采样点',color:'#266c9d'},members:['japan-trench']},
      {semantic:{id:'epicenter',label:'2011 年地震震中',symbol:'◆',color:'#ae3547'},members:['tohoku-2011']},
    ],
  },
  'beijing-water':{
    note:'从汉江的丹江口水库向北，对照北京西北与东北的两座水库。',
    caseNote:'丹江口和官厅为概化水面，密云只标位置。南水北调的定位点不代表输水线路。',
    classes:[
      {semantic:{id:'reservoir',label:'水库水面',color:'#2776a1'},members:['danjiangkou-reservoir','guanting-reservoir']},
      {semantic:{id:'reservoir-point',label:'水库位置',color:'#2776a1'},members:['miyun-reservoir']},
      {semantic:{id:'diversion',label:'跨流域调水观察点',color:'#99512d'},members:['south-north-water']},
    ],
  },
  'china-near-seas':{
    note:'自北向南标出渤海、黄海、东海、南海，以及两道海峡和主要岛屿。',
    caseNote:'海域色面采用 Natural Earth 概化标注参考范围。',
    named:['bohai-sea','yellow-sea','east-china-sea','south-china-sea'],
    classes:[
      {semantic:{...strait,label:'海峡参考范围'},members:['taiwan-strait','qiongzhou-strait']},
      {semantic:{id:'island',label:'岛屿参考范围',color:'#818748'},members:['hainan-island','taiwan-region']},
      {semantic:{id:'coastal-place',label:'沿岸观察点',color:'#3a736f'},members:['bohai-strait','yangtze-delta','pearl-delta','ningbo-zhoushan-port']},
    ],
  },
  'energy-industry':{note:'按煤炭、油气、风光水能、矿产、产业与港口分色，串联资源地与消费区。',caseNote:'柴达木盆地色面仅作地形参照，不表示矿区范围。',classes:[...authoredRules['china-energy-resources'].classes!,...authoredRules['world-energy-industry'].classes!]},
  'transport-trade':{note:'用港口、陆路枢纽、运河与海峡节点串联海陆交通咽喉。',classes:[{semantic:port,members:['rotterdam-port','singapore-port','ningbo-zhoushan-port']},{semantic:transport,members:['gotthard-rail','qinghai-tibet-railway','zhengzhou-transport']},{semantic:canal,members:['suez-canal','panama-canal']}]},
  'world-continents':{...authoredRules['world-continents']},
  'world-oceans':{classes:[{semantic:{id:'upwelling',label:'沿岸上升流观察点',color:'#428aae'},members:['peru-upwelling']}],note:'分色标示五大洋的位置与展布，配合秘鲁上升流观察海气互动。',caseNote:'色面取自 Natural Earth 海洋概化标注参考范围；南大洋正文沿用 IHO 2023 年南纬 60° 北界约定。',named:['pacific-ocean','atlantic-ocean','indian-ocean','southern-ocean','arctic-ocean']},
  'world-regional-comparison':{note:'用国家范围与大区参考点对照不同区域的自然本底与产业联系。'},
  'weather-systems':{note:'用北京、香港与印度季风区对照季风、锋面与台风活动背景。'},
  'climate-change':{note:'用北极、青藏高原与低平三角洲定位气候变暖最敏感的几类现场。'},
}
const rules:Record<string,PresentationRule>=Object.fromEntries((rawTopics as Topic[]).map(topic=>[topic.id,mergedRules[topic.id]||authoredRules[topic.id]||{note:'点、线、面分别表示地点、河道与已核对的参考范围。'}]))
export const allTopicPresentationIds = Object.keys(rules)

/** Geometry follows curated bindings; a subject's name never creates a line or area. */
function memberKind(card: Knowledge, semantic: SemanticClass): TopicSymbolKind {
  const ids = bindings[card.id] || []
  if (ids.some(id => id.startsWith('river-'))) return 'line'
  if (ids.some(id => id.startsWith('peak-'))) return 'peak'
  if (ids.some(id => /^(lake|region|country|province)-/.test(id))) return 'area'
  if (semantic.kind) return semantic.kind
  return 'reference'
}

function fallbackClass(card: Knowledge): SemanticClass {
  const ids = bindings[card.id] || []
  if (ids.some(id => id.startsWith('peak-')) || card.id.startsWith('summit-')) return peak
  if (card.category === 'rivers') return river
  if (card.category === 'lakes') return lake
  if (card.category === 'mountains') return mountain
  if (card.category === 'terrain') return landform
  if (card.category === 'regions') return region
  return { id: 'reference', label: '学习参考点', color: TOPIC_MEMBER_COLOR }
}

export function presentationForMember(topic: Topic | null, card: Knowledge): TopicMemberPresentation {
  const rule = topic ? rules[topic.id] : undefined
  const namedIndex = rule?.named?.indexOf(card.id) ?? -1
  const semantic: SemanticClass = namedIndex >= 0
    ? { id: `member-${card.id}`, label: card.name.split('：')[0], color: regionColors[namedIndex] }
    : rule?.classes?.find(group => group.members.includes(card.id))?.semantic || rule?.fallback || fallbackClass(card)
  const kind = memberKind(card, semantic)
  return {
    legendId: `${semantic.id}-${kind}`,
    label: semantic.label,
    color: semantic.color,
    symbol: kind === 'line' ? '━' : kind === 'area' ? '▰' : kind === 'peak' ? '▲' : semantic.symbol || '●',
    kind,
  }
}

/** Match topicMapMembers' concept filtering without importing UI/catalog modules. */
function hasMapMember(topic: Topic, card: Knowledge): boolean {
  return topic.kind !== 'distribution' && card.mapRole !== 'concept'
    && (!['climate', 'population', 'religion', 'language'].includes(card.category) || (bindings[card.id] || []).length > 0)
}

export function getTopicPresentation(topic: Topic | null): TopicPresentation {
  if (!topic) return { title: '地图图例', note: '点表示位置，线表示河道，面表示已有范围。', memberEntries: [] }
  const rule = rules[topic.id]
  const entries = new Map<string, TopicMemberPresentation>()
  for (const id of topic.stops) {
    const card = knowledge.get(id)
    if (!card || !hasMapMember(topic, card)) continue
    const entry = presentationForMember(topic, card)
    // A class can include both bound areas and unbound points. Show both symbols
    // so users never have to infer that its coloured point is also a range.
    if (!entries.has(entry.legendId)) entries.set(entry.legendId, entry)
  }
  const memberEntries = [...entries.values()].map(entry => {
    const sharedClass = [...entries.values()].some(other => other.legendId !== entry.legendId && other.color === entry.color && other.label === entry.label)
    if (!sharedClass) return entry
    const suffix = entry.kind === 'area' ? '（范围）' : entry.kind === 'line' ? '（河道）' : entry.kind === 'peak' ? '（山峰）' : '（参考点）'
    return { ...entry, label: entry.label + suffix }
  })
  return { title: topic.title, note: rule?.note || '点、线、面分别显示位置、河道和已有范围；同类对象使用相同颜色。', caseNote: rule?.caseNote, memberEntries }
}
