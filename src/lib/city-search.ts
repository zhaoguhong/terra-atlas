import aliasesById from '../data/city-aliases.json' with {type:'json'}
import type {GeoProperties} from '../types'

export const cityPath='data/auxiliary-cities.geojson'
export interface CityData {features:{properties:GeoProperties}[]}

// Input spellings only. A match always keeps the Natural Earth point ID,
// including where a province, another city or a climate sample shares its name.
const alternateNames:Record<string,string[]>=aliasesById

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

export const byCityRank=(a:GeoProperties,b:GeoProperties)=>(a.rank??10)-(b.rank??10)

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
  ).sort(byCityRank)
}
