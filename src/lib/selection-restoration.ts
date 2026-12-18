import bindings from '../data/feature-bindings.json'
import legend from '../../public/data/climate-legend.json'
import {gridIndex,readLocalJson,type Grid} from './learning'
import {sourceForId} from './map-source'
import {namedRiver,riverNameSource} from './river-names'
import {dataCard,cardsById} from './catalog'
import regionalCities from '../data/china-regional-cities.json'
import reviewedCities from '../data/reviewed-cities.json'
import type {GeoProperties,Selection,Knowledge} from '../types'

const currentCities=new Map(([...regionalCities,...reviewedCities] as unknown as GeoProperties[]).map(city=>[city.id,city]))
// Only display metadata is needed before the lazily loaded country geometry.
// Source feature IDs and statistical scopes stay distinct from national bounds.
const chinaRecords:Record<string,GeoProperties>={
  'country-chn':{id:'country-chn',name:'中华人民共和国',nameEn:"People's Republic of China",kind:'country',center:[106.337289,32.498178],
    statisticsScopeNote:'本条沿用来源的中国大陆统计口径；台湾、香港、澳门资料按原来源分列，不将局部统计冒充全国合计。',
    geometryNote:'中国参考轮廓合并Natural Earth原有中国大陆、台湾、香港、澳门几何；原始地区ID保留用于分列资料，概化海岸与小岛覆盖不作为法定界线。'},
  'country-twn':{id:'country-twn',name:'中国台湾',nameEn:'Taiwan, China',kind:'region',center:[120.868204,23.652408],
    statisticsScopeNote:'中国台湾地区资料，沿用来源的统计范围与年份；地区分列不表示国家归属。',
    geometryNote:'中国地区资料的概化参考范围，沿用来源中的统计单元；台湾省、台湾岛与台湾地区统计范围分别说明，地区单独记录不表示独立国家。'},
  'country-hkg':{id:'country-hkg',name:'中国香港',nameEn:'Hong Kong, China',kind:'region',center:[114.097769,22.448829],
    statisticsScopeNote:'中国香港特别行政区资料，沿用来源的统计范围与年份。',
    geometryNote:'中国特别行政区的概化参考范围；地区资料按原来源分列，不表示独立国家。'},
  'country-mac':{id:'country-mac',name:'中国澳门',nameEn:'Macao, China',kind:'region',center:[113.556038,22.129735],
    statisticsScopeNote:'中国澳门特别行政区资料，沿用来源的统计范围与年份。',
    geometryNote:'中国特别行政区的概化参考范围；地区资料按原来源分列，不表示独立国家。'},
}

function coordinates(value:unknown):[number,number]|undefined {
  return Array.isArray(value)&&value.length===2&&value.every(v=>typeof v==='number'&&Number.isFinite(v))&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90?[value[0],value[1]]:undefined
}

// A shared or stored feature can only narrow a card's explicit geometry.
// Climate classes are the exception: a click identifies a subtype and grid location.
export function restoreCardSelection(card:Knowledge,featureId?:string|null,subtype?:string|null,point?:[number,number]):Selection {
  if(card.category==='climate'){
    const code=featureId?.replace(/^climate-/,'')||subtype?.split(' · ')[0]
    const type=legend.find(item=>item.code===code&&card.id==='climate-'+item.family.toLowerCase())
    if(!type)return {card}
    return {
      card:point?{...card,coordinates:point}:card,
      ...(featureId==='climate-'+code?{featureId,source:'climate'}:{}),
      subtype:type.code+' · '+type.name,
    }
  }
  const ids=(bindings as Record<string,string[]>)[card.id]
  // Fixed reference points always use the current dataset, including corrected locations.
  return featureId&&ids?.includes(featureId)?{card,featureId,source:sourceForId(featureId),geographic:true}:{card}
}

// Only external climate coordinates need a grid lookup. History already holds
// the verified selection or an actual map click from this session.
export async function restoreExternalSelection(card:Knowledge,featureId?:string|null,subtype?:string|null,point?:[number,number]):Promise<Selection>{
  const selection=restoreCardSelection(card,featureId,subtype,point)
  if(!point||!selection.subtype||card.category!=='climate')return selection
  const grid=await readLocalJson<Grid>('data/climate-grid.json')
  const index=gridIndex(grid,point)
  const type=legend.find(item=>item.code===selection.subtype?.split(' · ')[0])
  return index!==null&&type&&grid.data[index]===type.value?selection:{card}
}

/** History stores navigation identity, never a permanent copy of lesson prose. */
export function rehydrateSelection(saved:Selection|null|undefined):Selection|null {
  if(!saved?.card||typeof saved.card.id!=='string')return null
  const current=cardsById.get(saved.card.id)
  if(current)return restoreCardSelection(current,saved.featureId,saved.subtype,coordinates(saved.card.coordinates))
  if(riverNameSource(saved.card.id)){
    const p=namedRiver({id:saved.card.id,name:saved.card.name,nameEn:saved.card.englishName,aliases:saved.card.aliases})
    return {...saved,card:dataCard({...p,geometryType:saved.card.geometryType},saved.card.coordinates,'rivers')}
  }
  const city=currentCities.get(saved.card.id)
  if(city)return {...saved,card:dataCard({...city,geometryType:'Point'},coordinates(saved.card.coordinates)||city.center!,'cities')}
  const record=Object.hasOwn(chinaRecords,saved.card.id)?chinaRecords[saved.card.id]:undefined
  if(record)return {...saved,card:dataCard({...record,geometryType:'MultiPolygon',parentCountryId:'country-chn',parentCountryName:'中国'},coordinates(saved.card.coordinates)||record.center!,'countries')}
  return saved
}

export function rehydrateSelectionTrail(trail:Selection[]|undefined):Selection[] {
  return Array.isArray(trail)?trail.flatMap(saved=>{const current=rehydrateSelection(saved);return current?[current]:[]}):[]
}
