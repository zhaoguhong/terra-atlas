import {useMemo} from 'react'
import {useLabState} from '../../lib/lab-state'
import {useLocalJson} from '../../lib/local-json'
import {countries,pairs,sources,title} from '../../../data/reading/explore/province-size.json'
import {layoutOutlines,outlineShape,type Collection,type Shape} from './ProvinceSizeModel'
import './ProvinceSize.css'

const area=(n:number)=>n>=10000?
  Number((n/10000).toPrecision(3))+' 万平方千米':Math.round(n).toLocaleString('zh-CN')+' 平方千米'
function compare(a:Shape,b:Shape){
  const ratio=a.area/b.area
  const percent=ratio<.0001?'不到 0.01%':ratio>=10?'约 '+Number(ratio.toPrecision(3)).toLocaleString('zh-CN')+' 倍':
    '约 '+Number((ratio*100).toPrecision(3))+'%'
  return a.name+'的轮廓面积为'+b.name+'的'+percent+'。'
}

function Comparison({a,b,apart}:{a:Shape;b:Shape;apart:boolean}){
  const {left,right,width,bar,viewBox}=layoutOutlines(a,b,apart)
  const caption=compare(a,b)
  const small=Math.min(Math.max(a.width,a.height),Math.max(b.width,b.height))<width*.06
  return <div className="ps-figure">
    <div className="ps-canvas">
      <svg role="img" viewBox={viewBox} aria-label={a.name+'和'+b.name+'的等面积轮廓'+(apart?'并排':'叠放')+'图。'+caption}>
        <path d={b.path} transform={'translate('+right+' 0)'} className="ps-reference" fillRule="evenodd" vectorEffect="non-scaling-stroke"/>
        <path d={a.path} transform={'translate('+left+' 0)'} className="ps-province" fillRule="evenodd" vectorEffect="non-scaling-stroke"/>
      </svg>
      <div className="ps-aids" aria-hidden="true">
        <span style={{width:100*bar/width+'%'}}>{bar} 千米</span>
        <span>北 ↑</span>
      </div>
    </div>
    <div className="ps-values" aria-live="polite" aria-atomic="true">
      {[a,b].map((shape,i)=><div key={i}><strong>{shape.name}</strong><span>约 {area(shape.area)}</span></div>)}
      <p>{caption}{small&&'两地相差很大，较小的轮廓可能只剩一个点。'}</p>
    </div>
  </div>
}

export default function ProvinceSize(){
  const provinces=useLocalJson<Collection>('data/learning-provinces.geojson')
  const world=useLocalJson<Collection>('data/countries.geojson')
  const [code,setCode]=useLabState('size-province','51',s=>typeof s==='string'&&/^(1[1-5]|2[1-3]|3[1-7]|4[1-6]|5[0-4]|6[1-5]|71|8[12])$/.test(s))
  const [country,setCountry]=useLabState('size-country','fra',s=>countries.includes(s))
  const [apart,setApart]=useLabState('size-apart',false,s=>typeof s==='boolean')
  const options=useMemo(()=>countries.flatMap(id=>{
    const feature=world.data?.features.find(f=>f.properties.id==='country-'+id)
    return feature?[{id,feature}]:[]
  }),[world.data])
  const province=provinces.data?.features.find(f=>f.properties.code===code)
  const match=options.find(o=>o.id===country)?.feature
  const a=useMemo(()=>province&&outlineShape(province),[province])
  const b=useMemo(()=>match&&outlineShape(match),[match])
  const chosen=pairs.find(p=>p.code===code&&p.country===country)
  const failed=!!(provinces.error||world.error)
  return <section className="reading-experiment ps-lab" aria-label="省区等面积对照">
    <h3>{title}</h3>
    <p>两幅图都朝北，面积比例相同。先看哪一边伸得更远，再把轮廓并排放，比较两地的长宽。</p>
    <div className="ps-pairs" role="group" aria-label="试一组对照">
      {pairs.map(p=><button type="button" key={p.code} aria-pressed={p===chosen}
        onClick={()=>{setCode(p.code);setCountry(p.country)}}>{p.label}</button>)}
    </div>
    {failed?<div role="alert" className="ps-retry">
      {provinces.error&&world.error?'两份轮廓':provinces.error?'省区轮廓':'世界轮廓'}未能加载。
      <button className="secondary-button" onClick={()=>{
        if(provinces.error)provinces.retry()
        if(world.error)world.retry()
      }}>重新加载轮廓</button>
    </div>:a&&b?<div>
      <div className="ps-fields">
        <label>中国省级行政区<select value={code} onChange={e=>setCode(e.target.value)}>
          {provinces.data?.features.map(({properties:p})=><option key={p.id} value={p.code}>{p.name}</option>)}
        </select></label>
        <label>对照地区<select value={country} onChange={e=>setCountry(e.target.value)}>
          {options.map(({id,feature})=><option key={id} value={id}>{id==='fra'?'法国欧洲大陆部分':feature.properties.name}</option>)}
        </select></label>
      </div>
      <div className="ps-choice" role="group" aria-label="摆放方式">
        <button type="button" onClick={()=>setApart(false)} aria-pressed={!apart}>叠放</button>
        <button type="button" onClick={()=>setApart(true)} aria-pressed={apart}>并排</button>
      </div>
      <Comparison a={a} b={b} apart={apart}/>
      {chosen&&<p className="ps-question">{chosen.observation}</p>}
      <small>数值按概化轮廓估算，仅供图形比较。海岸和小岛有简化，小区域的偏差尤其明显。</small>
    </div>:<div className="ps-loading" role="status">正在载入省区和世界轮廓…</div>}
    <details className="ps-notes">
      <summary>为什么面积可以直接比较？</summary>
      <p>两张图各自以当地为中心，用兰伯特方位等面积投影展开，再按相同的比例缩放。地球上面积一样大的两块地，在图上占的面积也相等，形状和长度仍会有变化。图下方的长度标尺适用于图心附近。</p>
      <p>面积用半径约 6,371 千米的球面计算，计入图中的岛屿，扣除轮廓内的空洞。法国仅取欧洲大陆上最大的连续多边形。两份图的选取尺度和边界概化程度不同，不能用来核定行政面积。</p>
      {sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}
    </details>
  </section>
}
