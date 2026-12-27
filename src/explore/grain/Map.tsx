import {useMemo, useState} from 'react'
import {useLocalJson} from '../../lib/local-json'
import {colors, drawProvinces, height, shade, units, width, type Metric, type Provinces, type Region, type Year} from './model'
import {number} from './numbers'

type Props = {
  record: Year
  metric: Metric
  pair: Region[]
  pick: 'a'|'b'
  select: (id:string)=>void
  onPick: (side:'a'|'b')=>void
}
type Shape = ReturnType<typeof drawProvinces>[number]

function Pins({pair,shapes,regions}:{pair:Region[];shapes:Shape[];regions:Year['regions']}){
  const pins=pair.map(r=>shapes.find(s=>regions[s.id]===r)!)
  const close = Math.abs(pins[0].x-pins[1].x)<126 && Math.abs(pins[0].y-pins[1].y)<70
  return <g pointerEvents="none">
    {pins.map(({d},i)=><path key={i} d={d} fill="none" className={'grain-outline grain-side-'+i} strokeLinejoin="round" strokeWidth={4}/>)}
    {pins.map(({x,y},i)=>{
      const up=close?y<pins[1-i].y||(pins[1-i].y===y&&i===0):y>80
      const dy=up?-47:47
      const text=(i?'乙':'甲')+' '+pair[i].name
      const w=28+22*text.length
      return <g key={i} className={'grain-pin grain-side-'+i} transform={'translate('+x+','+y+')'}>
        <line strokeWidth={3} y2={dy}/>
        <circle r={6} strokeWidth={3}/>
        <rect x={-w/2} width={w} y={dy-21} height={42} rx={13} strokeWidth={2}/>
        <text y={dy+8} fontSize={23} fontWeight={650} textAnchor="middle">{text}</text>
      </g>
    })}
  </g>
}

export default function GrainMap({record,metric,pair,pick,select,onPick}:Props){
  const {data,error,retry}=useLocalJson<Provinces>('data/learning-provinces.geojson')
  const shapes=useMemo(()=>data&&drawProvinces(data),[data])
  const [focus,setFocus]=useState<Shape|null>(null)
  const current=focus&&record.regions[focus.id]
  const {index}=metric
  const stats=(region:Region)=>region.name+' '+number(region.values[index],record.year)+' '+units[index]
  return <section className="grain-map" aria-label={record.year+' 年分省'+metric.name}>
    <div className="grain-map-top">
      <div role="group" aria-label="点地图替换哪一地">
        <span>点地图换</span>
        {(['a','b'] as const).map((side,i)=><button type="button" key={side} className={'grain-choose grain-side-'+i}
          aria-pressed={pick===side} onClick={()=>onPick(side)}>{i?'乙':'甲'} · {pair[i].name}</button>)}
      </div>
    </div>
    <div className="grain-map-graphic">
      {!shapes?<div className="grain-map-wait" role="status">{error?<><span>省界暂时没能加载，两地数据仍可比较。</span><button onClick={retry}>重试</button></>:'正在展开省区图…'}</div>:
      <svg viewBox={'0 0 '+width+' '+height} aria-label={'中国各省级行政区粮食'+metric.name+'，可在两地比较中选取任意两个省区'} role="img"
        onPointerLeave={()=>setFocus(null)}>
        <defs>
          <pattern id="grain-missing" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(38)">
            <rect width="9" height="9" fill="var(--surface-raised)"/><path d="M 4 0V9" stroke="var(--muted)" strokeWidth="3"/>
          </pattern>
        </defs>
        <g fillRule="evenodd" strokeWidth={1.35} strokeLinejoin="round">
          {shapes.map(s=>{
            const region=record.regions[s.id]
            return <path key={s.id} d={s.d} data-region={region?.id} className={region?'grain-region':'grain-missing'}
              aria-label={region?stats(region):s.name+' 未列数据'}
              onPointerEnter={event=>{if(event.pointerType==='mouse')setFocus(s)}}
              onPointerLeave={()=>setFocus(null)}
              onClick={region?()=>select(region.id):undefined}
              fill={region?shade(region.values[index],metric):'url(#grain-missing)'}/>
          })}
        </g>
        <Pins pair={pair} shapes={shapes} regions={record.regions}/>
      </svg>}
      <p className="grain-hover">{focus?(current?stats(current):focus.name+' 未列数据'):<>{record.year} 年 · {metric.name}<br/>{units[index]}</>}</p>
    </div>
    <div className="grain-scale" aria-label={metric.name+'图例，单位'+units[index]}>
      {colors.map((color,i)=><span key={color}><i style={{background:color}}/>{i===0?'低于 '+metric.stops[0]:metric.stops[i-1]+(i===colors.length-1?' 及以上':' 起')}</span>)}
    </div>
    <p className="grain-map-note"><i/>斜线处公告未列数据。色块反映省区统计值，不能用来定位农田。省界取自 Natural Earth，作概化参考。</p>
  </section>
}
