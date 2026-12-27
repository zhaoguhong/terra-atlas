import {cardSearchNames} from './card-search'
import {riverNameNote,riverNameSource} from './river-names'
import raw from '../data/place-index.json'
import bindings from '../data/feature-bindings.json'
import type { Category, Knowledge, GeoProperties } from '../types'
import {createFeatureCardIndex,createSearchIndex} from './search'
export const knowledge = raw as Knowledge[]
export const cardsById=new Map(knowledge.map(card=>[card.id,card]))
const featureCards = createFeatureCardIndex(knowledge, bindings)
for(const card of knowledge)if(card.cityId)featureCards.set(card.cityId,card)
export const curatedSearchIndex = createSearchIndex(knowledge,cardSearchNames)
export const categoryInfo: Record<Category, { name: string; color: string; description: string }> = {
  mountains: { name: '山脉', color: '#846848', description: '观察山脉的走向与地形分界' },
  terrain: { name: '地形', color: '#63816b', description: '认识高原、平原、盆地与沙漠' },
  rivers: { name: '河流', color: '#387f9e', description: '沿水系寻找源头、支流与入海口' },
  lakes: { name: '湖泊', color: '#508b9b', description: '探索水域及其不同的形成过程' },
  climate: { name: '气候', color: '#b28a48', description: 'Köppen–Geiger · 1991–2020' },
  population: { name: '人口', color: '#aa6643', description: '人口分布、迁移与聚落' },
  religion: { name: '宗教', color: '#9070a3', description: '宗教文化与国家、地区统计概览' },
  language: { name: '语言', color: '#597ba5', description: '语种、语系与语言多样性' },
  regions: { name: '区域', color: '#688768', description: '中国省区与世界国家、区域' },
  human: { name: '人文', color: '#a08057', description: '聚落、农业、工业与交通' },
}
export function matchCard(p: GeoProperties): Knowledge | undefined {
  return featureCards.get(p.id)
}
export function dataCard(p: GeoProperties, coordinates: [number, number], source: string): Knowledge {
  if(['cities','basins','plates'].includes(source)){
    const descriptions={cities:'代表城市定位点，较大深色圆点标示首都。',basins:'BasinATLAS 第3级汇水分区数据概览，包含大河干支流分区与沿海汇水单元。',plates:'USGS 公开资料中的概化板块边界数据概览。'}
    const geometryNotes={cities:'Natural Earth 代表聚落点位。',basins:'BasinATLAS 第3级汇水分区（北纬60°以北较粗，南极未覆盖）。',plates:'全球尺度板块边界（Bird 2003 PB2002），汇聚边界未细分碰撞与俯冲。'}
    const key=source as keyof typeof descriptions
    const facts=source==='cities'?[{label:'所在国家／地区',value:p.regionName?`${String(p.country)} · ${String(p.regionName)}`:String(p.country)},{label:'国家首都标记',value:p.capital?'是':'否'}]:source==='basins'?[{label:'HYBAS_ID',value:String(p.hybasId)},{label:'分级',value:'第3级'},{label:'源分区面积',value:Number(p.areaKm2).toLocaleString('zh-CN')+' km²'},{label:'Pfafstetter编码',value:String(p.pfafId)}]:[{label:'边界类型',value:p.name},{label:'资料模型',value:'USGS · Bird (2003) PB2002'}]
    const sources=source==='cities'?[{title:'Natural Earth · 代表聚落',url:'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/'}]:source==='basins'?[{title:'HydroATLAS · BasinATLAS v1.0',url:'https://www.hydrosheds.org/hydroatlas'}]:[{title:'USGS · 板块边界数据与归属',url:'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer'}]
    return {id:p.id,name:p.name,englishName:p.nameEn,aliases:[],category:source==='cities'?'human':'terrain',coordinates,geometryType:typeof p.geometryType==='string'?p.geometryType:undefined,summary:descriptions[key],location:'定位参考：'+coordinates[1].toFixed(2)+'°，'+coordinates[0].toFixed(2)+'°。',formation:geometryNotes[key],connections:source==='cities'?['结合河流与地形，观察聚落的位置。']:source==='basins'?['叠加河流，看分区中的干支流连接。']:['结合山脉和火山案例，比较不同边界类型。'],facts,geometryNote:geometryNotes[key],sources}
  }
  const languageArea=source==='language-areas'
  const category: Category = languageArea || source === 'languages' || source === 'learning-languages' ? 'language' : source === 'countries' || source === 'provinces' ? 'regions' : source === 'rivers' ? 'rivers' : source === 'lakes' ? 'lakes' : source === 'peaks' || p.kind === 'peak' || p.kind === 'mountain' || p.subkind?.toLowerCase().includes('mountain') ? 'mountains' : 'terrain'
  const explanations: Record<string, string> = {
    rivers: '河水顺地势低处汇流，由降水、融雪或地下水补给；河谷宽窄与弯曲形态随地形和岩性变化。',
    lakes: '湖泊积聚于陆地洼地，常见成因包括构造断陷、冰川刨蚀、河道截弯取直或火山口积水。',
    terrain: '地表形态由地壳升降与风化、流水、冰川、风力等外力长期雕刻而成，可结合周边山河与气候图层对照。',
    peaks: '山峰是山地中的局部高点，海拔与山体形态受构造隆升、岩性抗蚀性与冰川、流水切割共同决定。',
    countries: '叠加地形、水系与气候图层，可以直观看到山脉、大河与气候带如何跨越国界延伸。',
    provinces: '行政边界多沿山脊、河道或历史治所划定，叠加地形与水系图层能看出省区格局与自然单元的呼应。',
    languages: 'Glottolog 5.3 收录的语种参考位置，可结合周边语系点位观察语言亲缘与地理分布。',
  }
  const card:Knowledge={
    id: String(p.id), name: p.name || p.nameEn || (source === 'lakes' ? '未命名湖泊' : '未命名地理对象'), englishName: p.nameEn || 'Natural Earth geographic feature', aliases: [], category, coordinates, geometryType:typeof p.geometryType==='string'?p.geometryType:undefined,
    summary: category==='language' ? `${String(p.family||p.familyEn||'未分类')}语系语言参考点。` : category==='regions' ? '区域数据概览，可叠加人口密度、宗教与语言图层进一步对照。' : source === 'peaks' ? '山峰定位点概览，可结合周边山地、水系与气候图层阅读。' : '自然地理数据概览，可结合周边地形、水系与气候图层阅读。',
    location: `参考坐标：${coordinates[1].toFixed(2)}°，${coordinates[0].toFixed(2)}°（${category==='language'?'Glottolog 5.3':'Natural Earth'}）。`,
    formation: explanations[source] || (category==='language'?explanations.languages:explanations.terrain),
    connections: ['叠加地形与河流图层，对照地势起伏与水系走向。', '叠加气候图层，查看周边长期温湿格局。'],
    facts: category==='language'?[{label:'语系',value:String(p.family||p.familyEn||'未分类')},{label:'Glottocode',value:String(p.glottocode||p.id)},{label:'ISO 639-3',value:String(p.iso6393||'未列出')}]:[{label: '内容类型', value: '数据概览'}],
    geometryNote: category==='language'?'Glottolog 5.3 语种参考点。':source === 'peaks' ? 'Natural Earth 山峰定位点。' : source === 'regions' ? 'Natural Earth 1:1000 万概化标注参考范围。' : 'Natural Earth 全球尺度概化地理数据。',
    sources: category==='language'?[{title:'Glottolog · 语言参考点与语系',url:'https://glottolog.org/meta/downloads'}]:[{title: source === 'peaks' ? 'Natural Earth · 山峰定位点' : source==='countries'||source==='provinces'?'Natural Earth · 区域参考范围':'Natural Earth · 自然地理矢量数据', url: source==='countries'?'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/':source==='provinces'?'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/':'https://www.naturalearthdata.com/downloads/10m-physical-vectors/'}],
  }
  if(source==='marine-regions')return {...card,category:'regions',
    summary:'海域数据概览。地图标出这片海域在周边大陆、岛屿间的位置。',
    formation:'图中高亮部分是地图标注的参考范围，实际水面与相邻海域相通。',
    connections:['沿海岸观察周边的半岛、海湾和海峡。'],
    geometryNote:'Natural Earth 1:1000 万海域标注参考范围，不代表完整水面或法定海域界线。',
    sources:[{title:'Natural Earth · 海洋地理标注范围',url:'https://www.naturalearthdata.com/downloads/10m-physical-vectors/'}],
  }
  if(languageArea)return {...card,
    summary:`${p.name||p.nameEn}语言分布参考区（2007 年《世界语言地图集》），属${String(p.family||p.familyEn||'未分类')}。`,
    location:`Glottography 数字化参考范围；定位坐标取自 Glottolog 5.3（${coordinates[1].toFixed(2)}°，${coordinates[0].toFixed(2)}°）。`,
    formation:'语言分布随历史迁徙、商贸往来与行政推广演变。区域色块展示主要分布轮廓，多语言混居地区存在重叠。',
    facts:[{label:'语系',value:String(p.family||p.familyEn||'未分类')},{label:'Glottocode',value:String(p.glottocode)},{label:'资料时期',value:'2007 图集参考范围'}],
    geometryNote:'2007 年《世界语言地图集》概化分布参考范围，多语言区存在重叠。',
    sources:[{title:'Glottography · 2007图集语言使用范围',url:'https://doi.org/10.5281/zenodo.18613195'},{title:'语言区域数字化与验证方法',url:'https://www.nature.com/articles/s41597-025-05828-6'},{title:'Glottolog · 语言名称与语系',url:'https://glottolog.org/meta/downloads'}],
  }
  if(p.parentCountryId==='country-chn'){
    card.region='china'
    card.facts.unshift({label:'所属国家',value:'中国'})
    if(typeof p.statisticsScopeNote==='string')card.connections.unshift(p.statisticsScopeNote)
    if(source==='countries'&&p.kind==='region'){
      card.summary=`${p.name}的区域资料概览，所属国家为中国。可结合地形、水系和气候观察自然环境；统计资料保留原来源范围。`
      card.formation='这里是中国的省级地区或特别行政区。地图保留来源中的地区记录以连接分列资料，地区代码和独立色块不表示国家归属。'
    }
    if(typeof p.geometryNote==='string')card.geometryNote=p.geometryNote
  }
  const nameSource=riverNameSource(p.id)
  if(nameSource)card.sources.push(nameSource)
  const nameNote=riverNameNote(p.id)
  if(nameNote)card.geometryNote=nameNote
  if(p.id==='river-liao'){
    card.summary='这条概化河线的下游沿旧道通向营口。今天的辽河干流经盘锦入海。'
    card.geometryNote='Natural Earth 保留了通向营口的旧道，不能据此定位今天的辽河口。'
  }
  return card
}
