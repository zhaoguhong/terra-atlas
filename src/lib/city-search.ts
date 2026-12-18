import type {GeoProperties} from '../types'

export const cityPath='data/auxiliary-cities.geojson'
export interface CityData {features:{properties:GeoProperties}[]}

// Input spellings only. A match always keeps the Natural Earth point ID,
// including where a province, another city or a climate sample shares its name.
const alternateNames:Record<string,string[]>={
  'city-ne-1159151531':['乌鲁木齐市','wulumuqi'],
  'city-ne-1159149941':['huhehaote'],
  'city-ne-1159150879':['lasa'],
  'city-ne-1159151629':['xianggang','香港特别行政区'],
  'city-ne-1159149085':['aomen','Macao','澳门特别行政区'],
  'city-ne-1159151567':['taibei','臺北'],
  'city-ne-1159151213':['gaoxiong'],
  'city-ne-1159149109':['tainan'],
  'city-ne-1159150885':['kashi'],
  'city-ne-1159149873':['rikaze'],
  'city-ne-1159151595':['Peking'],
  'city-ne-1159151385':['Nanking'],
  'city-ne-1159151331':['Canton'],
  'city-ne-1159149917':['Tsingtao'],
  'city-ne-1159151573':['华盛顿','华盛顿特区','Washington DC'],
  'city-ne-1159151575':['纽约市','NYC'],
  'city-ne-1159151479':['三藩市','旧金山市'],
  'city-ne-1159151523':['汉城'],
  'city-ne-1159151619':['里约'],
  'city-ne-1159150965':['阿斯塔纳'],
  'city-ne-1159151291':['St Petersburg'],
}

export function cityNames(p:GeoProperties){
  const aliases=p.aliases??[]
  const terms=[p.name,p.nameEn,...aliases,...alternateNames[p.id]??[]]
  for(const alias of aliases)if(alias.endsWith('市')&&alias.length>=3)terms.push(alias.slice(0,-1))
  return terms
}

const cityCountry=(p:GeoProperties)=>p.country==='China'?'中国':String(p.country||'')
const cityKey=(p:GeoProperties)=>cityCountry(p)+'/'+p.name
export function searchCoordinates([lon,lat]:[number,number]){
  return `${Math.abs(lat).toFixed(2)}°${lat<0?'S':'N'} ${Math.abs(lon).toFixed(2)}°${lon<0?'W':'E'}`
}
export function cityResultLabel(p:GeoProperties){
  return ['城市定位点',cityCountry(p),p.nameEn,p.searchPosition].filter(Boolean).join(' · ')
}

// Resolve homonyms across the full index, not the first page of results.
// Never attach presentation metadata to the shared GeoJSON cache.
export function cityPlaces(data:CityData){
  const counts=new Map<string,number>()
  for(const {properties} of data.features){
    const key=cityKey(properties)
    counts.set(key,(counts.get(key)??0)+1)
  }
  return data.features.map(({properties:p})=>
    p.center&&(counts.get(cityKey(p))??0)>1?{...p,searchPosition:searchCoordinates(p.center)}:p
  ).sort((a,b)=>(a.rank??10)-(b.rank??10))
}
