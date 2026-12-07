import type {Camera} from '../types'
import {coordinatesInBounds} from './discovery'
import type {Bounds} from './geo'

type Coordinate=[number,number]
export interface QuestionPin {name:string;point:Coordinate}
export interface DiscoveryQuestion {
  id:string;region:string;title:string;camera:Camera;pins:QuestionPin[];answer:number;explanation:string;source:{title:string;url:string}
}
export const questions:DiscoveryQuestion[]=[
  {id:'wuhan',region:'武汉',title:'两江相会，哪里是武昌？',camera:{center:[114.29,30.56],zoom:9.6},
    pins:[{name:'汉口',point:[114.277,30.589]},{name:'武昌',point:[114.314,30.549]},{name:'汉阳',point:[114.263,30.548]}],answer:1,
    explanation:'长江从西南流来，把武昌和另外两镇隔在两岸。汉江从西面汇入长江，入江前把北面的汉口和南面的汉阳分开。',
    source:{title:'武汉市水务局 · 南岸嘴',url:'https://swj.wuhan.gov.cn/tzdt/jcss/202109/t20210917_1779604.html'}},
  {id:'poyang',region:'江西',title:'鄱阳湖从哪一端通向长江？',camera:{center:[116.25,29.22],zoom:6.4},
    pins:[{name:'南部湖区',point:[116.31,28.89]},{name:'湖口',point:[116.21,29.74]}],answer:1,
    explanation:'湖面向北渐渐收窄，到湖口与长江相接。湖区汇集江西多条河流的来水，湖口一带还会受到长江水位的影响。',
    source:{title:'中国科学院地理资源所 · 鄱阳湖',url:'https://www.igsnrr.cas.cn/cbkx/kpyd/dlzs/land/202009/t20200910_5692506.html'}},
  {id:'gibraltar',region:'直布罗陀海峡',title:'穿过直布罗陀海峡，往哪边进入大西洋？',camera:{center:[-5.6,35.96],zoom:6},
    pins:[{name:'大西洋一侧',point:[-6.36,35.89]},{name:'地中海一侧',point:[-4.63,35.98]}],answer:0,
    explanation:'西班牙南端和摩洛哥北岸在海峡处彼此靠近。向西是大西洋，向东是地中海西部。',
    source:{title:'NASA · The Strait of Gibraltar',url:'https://science.nasa.gov/earth/earth-observatory/the-strait-of-gibraltar-151478/'}},
  {id:'great-lakes',region:'北美五大湖',title:'五大湖中，哪一个位置最靠东？',camera:{center:[-84.9,45.13],zoom:3.9},
    pins:[{name:'苏必利尔湖',point:[-87.6,47.6]},{name:'密歇根湖',point:[-87,44]},{name:'休伦湖',point:[-82.5,44.8]},{name:'伊利湖',point:[-81.3,42.1]},{name:'安大略湖',point:[-77.9,43.56]}],answer:4,
    explanation:'安大略湖在五湖最东端。伊利湖的水经尼亚加拉河进入安大略湖，随后沿圣劳伦斯河流向大西洋。',
    source:{title:'NOAA · Great Lakes ecoregion',url:'https://www.noaa.gov/education/resource-collections/freshwater/great-lakes-ecoregion'}},
  {id:'nile',region:'埃及',title:'尼罗河抵达哪片海岸时展开成三角洲？',camera:{center:[31.5,30.3],zoom:5.1},
    pins:[{name:'地中海沿岸',point:[30.92,31.35]},{name:'苏伊士湾',point:[32.6,29.72]}],answer:0,
    explanation:'尼罗河从南面穿过干旱的河谷，在开罗附近向北分汊。两条主要分流之间的低平土地一直伸到地中海岸。',
    source:{title:'NASA · The Nile',url:'https://science.nasa.gov/photojournal/the-nile/'}},
  {id:'baikal',region:'西伯利亚',title:'从贝加尔湖西南端沿长轴走，哪里是另一端？',camera:{center:[107.7,53.55],zoom:4.75},
    pins:[{name:'湖西山地',point:[104.5,54.4]},{name:'湖东北端',point:[109.82,55.66]},{name:'湖东南山地',point:[110.2,52.35]}],answer:1,
    explanation:'贝加尔湖占据狭长的裂谷，湖岸整体由西南伸向东北。把地图缩小一层，长轴的走向比单看一小段弯曲湖岸更清楚。',
    source:{title:'UNESCO · Lake Baikal',url:'https://whc.unesco.org/en/list/754/'}},
  {"id":"chongqing","region":"重庆","title":"从嘉陵江顺流而下，在哪里汇入长江？","camera":{"center":[106.55,29.56],"zoom":8},
    "pins":[{"name":"朝天门","point":[106.587,29.57]},{"name":"嘉陵江上游方向","point":[106.44,29.61]}],"answer":0,
    "explanation":"嘉陵江从市区北面绕来，在朝天门与长江相接。沿汇合后的宽河道向东，可以继续追踪长江。",
    "source":{"title":"重庆市水利局 · 嘉陵江","url":"https://slj.cq.gov.cn/ztzl_250/hzzjsst/tzgg_24017/201707/t20170705_6080710.html"}},
  {"id":"tarim","region":"塔里木盆地","title":"天山和昆仑山之间，哪里是塔克拉玛干沙漠？","camera":{"center":[83,39.6],"zoom":3.9},
    "pins":[{"name":"天山中段","point":[83.4,43]},{"name":"盆地腹地","point":[83.5,39]},{"name":"昆仑山北坡","point":[82,36.5]}],"answer":1,
    "explanation":"两列山地之间的低地向东西展开。塔克拉玛干沙漠占据盆地腹地，沿北缘能找到塔里木河。",
    "source":{"title":"中国科学院地理资源所 · 塔里木盆地","url":"https://www.igsnrr.cas.cn/cbkx/kpyd/zgdl/cndm/202009/t20200910_5692366.html"}},
  {"id":"malacca","region":"马六甲海峡","title":"从马来半岛横渡马六甲海峡，哪一侧是苏门答腊岛？","camera":{"center":[100.5,3.9],"zoom":5.3},
    "pins":[{"name":"马来半岛","point":[101.25,4.3]},{"name":"苏门答腊岛","point":[99.2,3.0]}],"answer":1,
    "explanation":"海峡夹在马来半岛的西海岸和苏门答腊岛的东北岸之间。沿水道向东南走，两岸的间距逐渐收窄。",
    "source":{"title":"Natural Earth · 1:1000万自然地理图层","url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/"}},
  {"id":"panama","region":"巴拿马地峡","title":"沿巴拿马运河从加通湖驶向加勒比海，应往哪边走？","camera":{"center":[-79.81,9.1],"zoom":7},
    "pins":[{"name":"巴拿马湾","point":[-79.56,8.89]},{"name":"科隆一侧","point":[-79.91,9.36]}],"answer":1,
    "explanation":"科隆位于地峡北岸。运河另一端在它的东南方向，通向太平洋一侧的巴拿马湾。",
    "source":{"title":"Panama Canal Authority · History and how the canal works","url":"https://pancanal.com/en/history-of-the-panama-canal/"}},
  {"id":"andes","region":"南美西岸","title":"从太平洋向东，哪处先遇到安第斯山脉？","camera":{"center":[-70,-22],"zoom":4.2},
    "pins":[{"name":"山脉中段","point":[-68,-22]},{"name":"太平洋","point":[-73,-22]},{"name":"山脉以东的低地","point":[-61,-22]}],"answer":0,
    "explanation":"安第斯山脉沿南美洲西缘延伸。沿图中纬线向东，先离开海岸，越过高地后才到大陆内部较低的地面。",
    "source":{"title":"Natural Earth · 1:1000万自然地理图层","url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/"}},
  {"id":"hainan","region":"琼州海峡","title":"站在海南岛北岸，过海以后到哪片陆地？","camera":{"center":[110.25,20.14],"zoom":6.6},
    "pins":[{"name":"海南岛北部","point":[110.2,19.87]},{"name":"雷州半岛南端","point":[110.15,20.35]}],"answer":1,
    "explanation":"雷州半岛从大陆向南伸出，隔着琼州海峡与海南岛相望。缩小地图后，两岸轮廓仍容易辨认。",
    "source":{"title":"Natural Earth · 1:1000万自然地理图层","url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/"}},
  {"id":"hokkaido","region":"日本列岛","title":"从本州岛最北端渡过津轻海峡，对岸是哪座岛？","camera":{"center":[140.6,41.4],"zoom":5.5},
    "pins":[{"name":"本州岛","point":[140.58,40.9]},{"name":"北海道岛","point":[140.68,41.84]}],"answer":1,
    "explanation":"津轻海峡横在本州与北海道之间。海峡两岸伸出的半岛把水道夹窄，东西两端又向海面敞开。",
    "source":{"title":"Natural Earth · 1:1000万自然地理图层","url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/"}},
  {"id":"italy","region":"地中海中部","title":"从意大利半岛的靴尖过海，哪边是西西里岛？","camera":{"center":[15.53,38.14],"zoom":7.1},
    "pins":[{"name":"西西里岛","point":[15.43,38.12]},{"name":"意大利半岛","point":[15.71,38.1]}],"answer":0,
    "explanation":"墨西拿海峡把西西里岛东北角与意大利半岛南端隔开。从半岛一侧横渡这段窄水道，向西便到岛上。",
    "source":{"title":"Natural Earth · 1:1000万自然地理图层","url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/"}},
  {"id":"khartoum","region":"苏丹","title":"在喀土穆看两河交汇，哪一支从东南方向来？","camera":{"center":[32.51,15.57],"zoom":7.5},
    "pins":[{"name":"白尼罗河","point":[32.49,15.48]},{"name":"青尼罗河","point":[32.62,15.52]}],"answer":1,
    "explanation":"青尼罗河从东南方向流来，白尼罗河从南面接近。两河在喀土穆相会以后，干流继续向北。",
    "source":{"title":"NASA · Nile River Fluctuations near Khartoum","url":"https://science.nasa.gov/photojournal/nile-river-fluctuations-near-khartoum-sudan/"}},
  {"id":"taiwan-strait","region":"台湾海峡","title":"从福建海岸向东南横渡台湾海峡，哪里是对岸？","camera":{"center":[119.8,24.23],"zoom":5.3},
    "pins":[{"name":"福建沿海","point":[118.61,24.89]},{"name":"台湾岛西岸","point":[120.41,24.0]}],"answer":1,
    "explanation":"海峡西北一侧是福建沿海，另一侧是台湾岛。顺着两岸向东北看，水道通向东海。",
    "source":{"title":"Natural Earth · 1:1000万自然地理图层","url":"https://www.naturalearthdata.com/downloads/10m-physical-vectors/"}},
]
export function visibleQuestions(center:Coordinate,bounds:Bounds|null){
  const distance=(question:DiscoveryQuestion)=>{
    const [lon,lat]=question.camera.center
    const radians=Math.PI/180
    return Math.sin((lat-center[1])*radians/2)**2+Math.cos(lat*radians)*Math.cos(center[1]*radians)*Math.sin((lon-center[0])*radians/2)**2
  }
  return questions.filter(question=>!bounds||coordinatesInBounds(question.camera.center,bounds)).sort((a,b)=>distance(a)-distance(b)).slice(0,2)
}
