import {BookOpen,Layers,LocateFixed,MapPin,Waves} from 'lucide-react'
import {categoryInfo} from '../lib/catalog'
import {cityResultLabel,searchCoordinates} from '../lib/city-search'
import {mapRepresentation,representationLabels} from '../lib/geometry-presentation'
import type {ReadingHit,CoordinateHit} from '../lib/exploration-search'
import type {Knowledge,GeoProperties} from '../types'

export default function SearchResultLabel({result,climateCities}:{result:Knowledge|GeoProperties|ReadingHit|CoordinateHit;climateCities?:ReadonlySet<string>}){
  if('topic' in result){
    const hit=result as ReadingHit
    if(hit.activity)return <><BookOpen size={16}/><span><strong>{hit.name}</strong><small>文中互动 · {hit.topic.title}</small></span></>
    if(hit.storyId)return <><BookOpen size={16}/><span><strong>{hit.name}</strong><small>互动探索 · {hit.stopLabel||hit.topic.title}</small></span></>
    return <><BookOpen size={16}/><span><strong>{hit.name}</strong><small>{hit.sectionId?'章节 · '+hit.topic.title:'图文专题'}</small></span></>
  }
  if('coordinate' in result)return <><LocateFixed size={16}/><span><strong>{result.name}</strong><small>定位并查看此处的地理资料</small></span></>
  const place=result as Knowledge|GeoProperties
  const shape=mapRepresentation(place)
  if(place.id.startsWith('city-ne-')){
    const city=place as GeoProperties
    return <><MapPin size={16}/><span><strong>{place.name}</strong><small>{cityResultLabel(city)}</small></span></>
  }
  if(place.id.startsWith('climate-place-'))return <><MapPin size={16}/><span><strong>{place.name}</strong><small>月气候参考点 · 1991–2020 · {searchCoordinates((place as Knowledge).coordinates)}</small></span></>
  if('summary' in place&&(place as Knowledge).cityId){
    const city=place as Knowledge
    return <><MapPin size={16}/><span><strong>{city.name}</strong><small>城市定位点 · {city.country} · {city.englishName} · 地理卡片{city.cityId&&climateCities?.has(city.cityId)?' · 月气候图':''}</small></span></>
  }
  const label='summary' in place?categoryInfo[(place as Knowledge).category].name:place.id.startsWith('transport-')?'交通线路':'地理数据'
  return <>{shape==='area'?<Layers size={16}/>:shape==='line'?<Waves size={16}/>:<MapPin size={16}/>}<span><strong>{place.name}</strong><small>{representationLabels[shape]} · {label} · {String('englishName' in place?place.englishName:place.nameEn)}</small></span></>
}
