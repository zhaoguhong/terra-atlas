import {useEffect,useRef,useState} from 'react'
import {readRouteTerrain,terrainCredit,terrainSource} from '../lib/route-profile'
import type {Coordinate} from '../lib/measure'

export default function OnlineElevation({coordinates}:{coordinates:Coordinate}){
  const request=useRef<AbortController|null>(null)
  const [value,setValue]=useState<number|'loading'|'error'|null>(null)
  useEffect(()=>()=>request.current?.abort(),[])
  async function sample(){
    request.current?.abort()
    const abort=new AbortController()
    request.current=abort;setValue('loading')
    try{
      const [point]=await readRouteTerrain([{km:0,coordinate:coordinates,elevation:null}],abort.signal)
      if(!abort.signal.aborted)setValue(point.elevation??'error')
    }catch{if(!abort.signal.aborted)setValue('error')}
  }
  return <section className="reading-section"><h3>在线高程</h3>
    {typeof value==='number'?<><strong className="probe-number">{Math.round(value).toLocaleString('zh-CN')}<small>米</small></strong>
      <p className="data-caption">所点位置的高程瓦片像元估计。<a href={terrainSource} target="_blank" rel="noreferrer">{terrainCredit} ↗</a></p></>:
      <><button className="secondary-button" disabled={value==='loading'} onClick={sample}>{value==='loading'?'正在读取高程…':value==='error'?'重试在线高程':'联网查询该点高程'}</button>
      {value==='error'&&<p role="status">未取得这个像元的有效高程。</p>}</>}
  </section>
}
