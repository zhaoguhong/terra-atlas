import {ArrowRight,Bookmark,LocateFixed,Share2} from 'lucide-react'
import type {TransportRoute} from '../types'
import {transportClasses} from '../lib/transport'
import provenance from '../../data/research/transport-sources.json'

interface Props {
  route:TransportRoute; favorite:boolean; onFavorite:()=>void; onLocate:()=>void; onShare:()=>void
}

export default function TransportDetails({route,favorite,onFavorite,onLocate,onShare}:Props) {
  const kind=transportClasses[route.kind].label
  const source=provenance.inputs[route.kind==='expressway'?'roads':'rail']
  return <>
    <span className="eyebrow">{kind}{route.ref?' · '+route.ref:''}{route.region?' · '+route.region:''}</span>
    <h2>{route.name}</h2>
    {route.from&&route.to&&<p className="transport-endpoints">{route.from} <ArrowRight size={14}/> {route.to}</p>}
    {!!route.cities?.length&&<dl className="facts"><div><dt>沿线主要城市</dt><dd>{route.cities.join('、')}</dd></div></dl>}
    <div className="card-actions">
      <button onClick={onLocate}><LocateFixed size={14}/>{route.unnamed?'查看路段':'查看全线'}</button>
      <button className="favorite-button" aria-pressed={favorite} onClick={onFavorite}><Bookmark size={14} fill={favorite?'currentColor':'none'}/>{favorite?'已收藏':'收藏线路'}</button>
      <button aria-label="分享这条线路" onClick={onShare}><Share2 size={15}/></button>
    </div>
    <div className="map-extent-description" data-representation="line"><strong>收录范围</strong>
      <p>{route.unnamed?'这段线路在数据源中缺少可核实的路线名称。':'地图高亮同一线路已收录的路段。'}线形来自 OpenStreetMap 标为既有的线路，分段缺失处保留空白。</p>
    </div>
    <div className="transport-sources">
      <span>OpenStreetMap · {source.snapshot} 快照</span>
      {route.sourceUrl&&<a href={route.sourceUrl} target="_blank" rel="noopener noreferrer">核对沿线资料 ↗</a>}
      <a href={import.meta.env.BASE_URL+source.manifest.slice(1)} target="_blank" rel="noopener noreferrer">数据版本与处理说明 ↗</a>
    </div>
  </>
}
