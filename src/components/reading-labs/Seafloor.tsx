import {useLabState} from '../../lib/lab-state'
import {memo, useMemo, type PointerEvent} from 'react'
import {MapPin} from 'lucide-react'
import copy from '../../../data/reading/explore/ocean-profiles.json'
import {atLongitude, distance, extremes, firstReach, fmt, geography, latitude, lengthOf, lines,
  longitude, nearest, offshore, offshoreMax, offshorePosition, shoreOffset, type Profile, type ProfileKey} from './seaModel'
import './Seafloor.css'

type Mode='shelf-profile'|'strait-crossing'|'ridge-trench'
const depth=(line:Profile,i:number)=>fmt(-line.heights[i])+' 米'
const lon=(line:Profile,i:number)=>longitude(atLongitude(line,i))
const mapLink=(line:Profile,i:number)=>import.meta.env.BASE_URL+'#lng='+atLongitude(line,i).toFixed(5)
  +'&lat='+line.lat.toFixed(5)+'&z='+(line===lines.taiwan?7:5.8)+'&layers=terrain,rivers,lakes,cities,provinces,borders&basemap=natural'

function Locator({line,marks}:{line:Profile;marks:number[]}){
  const strait=line===lines.taiwan
  const {x,y,d,height}=useMemo(()=>geography(strait),[strait])
  const row=y(line.lat)
  return <svg className="sf-locator" viewBox={'0 0 300 '+height} aria-label={latitude(line)+'剖面在'+line.name+'的位置'} role="img">
    <path fillRule="evenodd" d={d} fill="#c3cfb7" stroke="#667d68" strokeWidth="1.8"/>
    <line stroke="#174c64" x1={x(line.west)} x2={x(atLongitude(line,line.heights.length-1))} y1={row} y2={row} strokeWidth="6"/>
    {marks.map((n,i)=><circle key={i} r="10" cx={x(atLongitude(line,n))} cy={row} fill={i?'#654d90':'#c84e23'} stroke="white" strokeWidth="3"/>)}
  </svg>
}

// Keep the full-resolution terrain path out of the pointer interaction loop.
const Terrain=memo(function Terrain({line,top,bottom}:{line:Profile;top:number;bottom:number}){
  const points=line.heights.map((value,n)=>(640*n/(line.heights.length-1)).toFixed(2)+','+(180*(top-value)/(top+bottom)).toFixed(2)).join('L')
  return <svg viewBox="0 0 640 180" preserveAspectRatio="none">
    <path d={'M'+points+'L640,180H0Z'} fill="var(--sf-earth)"/>
    <path d={'M'+points} fill="none" stroke="var(--sf-stroke)" strokeLinejoin="round" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
  </svg>
})

function Plot({line,marks,top=0,bottom,mean,move}:{line:Profile;marks:number[];top?:number;bottom:number;mean?:number;move:(index:number)=>void}){
  const y=(height:number)=>(top-height)/(top+bottom)*100+'%'
  const ticks=top?[top,0,-bottom/2,-bottom]:[0,-bottom/2,-bottom]
  const locate=(event:PointerEvent<HTMLDivElement>)=>{
    const rect=event.currentTarget.getBoundingClientRect()
    move(nearest(line,(event.clientX-rect.left)/rect.width))
  }
  return <div className="sf-axes" aria-hidden="true">
    <div className="sf-plot"
      onPointerDown={e=>{if(e.button===0&&e.isPrimary){e.currentTarget.setPointerCapture(e.pointerId);locate(e)}}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))locate(e)}}>
      <div className="sf-water" style={{top:y(0)}}/>
      <Terrain line={line} top={top} bottom={bottom}/>
      {ticks.map(t=><div key={t} className={'sf-tick'+(t===0?' sf-zero':'')} style={{top:y(t)}}>
        <span>{t===0?'海面':(t>0?'+':top?'−':'')+fmt(Math.abs(t))}</span>
      </div>)}
      {mean!==undefined&&<div className="sf-mean" style={{top:y(-mean)}}/>}
      {marks.map((n,i)=><div className="sf-mark" key={i} style={{left:100*n/(line.heights.length-1)+'%',height:y(line.heights[n])}}><i/></div>)}
    </div>
    <div className="sf-between sf-ends"><span>西</span><span>{lengthOf(line)}</span><span>东</span></div>
  </div>
}

function Position({line,n,onChange}:{line:Profile;n:number;onChange:(n:number)=>void}){
  return <input aria-label={line.name+'剖面位置'} type="range" min={0} max={line.heights.length-1}
    value={n} onChange={e=>onChange(Number(e.currentTarget.value))}
    aria-valuetext={'距西端 '+distance(line,n)+'，'+lon(line,n)+'，水深 '+depth(line,n)}/>
}

function OpenPoint({line,n,label='在地图上定位'}:{line:Profile;n:number;label?:string}){
  return <a href={mapLink(line,n)}><MapPin size={14} aria-hidden="true"/>{label}</a>
}

function Shelf(){
  const [view,setView]=useLabState('shelf-profile',{id:'east',n:nearest(lines.east,.5)},v=>
    copy.shelf.areas.some(a=>a.id===v.id)&&Number.isInteger(v.n)&&v.n>=0&&v.n<lines[v.id as ProfileKey].heights.length)
  const area=copy.shelf.areas.find(a=>a.id===view.id)!
  const line=lines[area.id as ProfileKey],n=view.n
  const setPoint=(n:number)=>setView({id:area.id,n})
  const {deepest}=useMemo(()=>extremes(line),[line])
  const first=firstReach(line,area.mean)
  const diff=-line.heights[n]-area.mean
  return <>
    <div className="sf-controls" role="group" aria-label="选择海区">
      {copy.shelf.areas.map(item=><button key={item.id} aria-pressed={item===area} onClick={()=>{
        if(area===item)return
        setView({id:item.id,n:nearest(lines[item.id as ProfileKey],n/(line.heights.length-1))})
      }}>{item.name}</button>)}
    </div>
    <div className="sf-between sf-key"><span>水深（米）</span><span>全海区平均 {fmt(area.mean)} 米</span></div>
    <Plot line={line} marks={[n]} move={setPoint} bottom={area.scale} mean={area.mean}/>
    <Position line={line} n={n} onChange={setPoint}/>
    <div className="sf-readout">
      <Locator line={line} marks={[n]}/>
      <div aria-live="polite">
        <span>距西端 {distance(line,n)}</span>
        <div><b>{depth(line,n)}</b> {diff?'比平均值'+(diff>0?'深':'浅')+' '+fmt(Math.abs(diff))+' 米':'正好达到平均水深'}</div>
        <small>{latitude(line)} · {lon(line,n)}</small>
      </div>
      <OpenPoint line={line} n={n}/>
    </div>
    <div className="sf-controls sf-jumps" role="group" aria-label="快速定位">
      {([[0,'西端'],[first,'首次达到平均水深'],[deepest,'剖面最深处']] as const).map(([index,label])=>
        <button key={label} aria-pressed={n===index} onClick={()=>setPoint(index)}>{label}</button>)}
    </div>
    {n===first&&first>0&&<p className="sf-crossing">前一个样点水深 {depth(line,n-1)}。再往东约 {line.stepKm.toFixed(1)} 公里，水深就{diff?'越过了':'达到'} {fmt(area.mean)} 米。</p>}
    <p>{area.note}</p>
    <small>每条剖面从西端的海上样点起算。切换海区时，横向距离和纵向水深的刻度都会改变。</small>
  </>
}

function Strait(){
  const line=lines.taiwan
  const [n,setOffset]=useLabState('strait-crossing',offshorePosition(40),n=>Number.isInteger(n)&&n>=0&&n<=offshoreMax)
  const {west,east,km}=offshore(n)
  const value=km.toFixed(1)+' 公里'
  return <>
    <div className="sf-between sf-key"><span>高程（米）</span><span>{latitude(line)}</span></div>
    <Plot line={line} marks={[west,east]} top={3600} bottom={5400} move={i=>setOffset(shoreOffset(i))}/>
    <div className="sf-between"><strong>两侧各离岸约 {value}</strong><span>沿纬线量距</span></div>
    <input type="range" aria-label="两侧离岸距离" aria-valuetext={value} min={0} max={offshoreMax} value={n} onChange={e=>setOffset(Number(e.currentTarget.value))}/>
    <div className="sf-controls" role="group" aria-label="选择大致离岸距离">
      {[10,40,80,120].map(km=><button key={km} aria-pressed={n===offshorePosition(km)} onClick={()=>setOffset(offshorePosition(km))}>{km} 公里</button>)}
    </div>
    <div className="sf-two" aria-live="polite">
      <Locator line={line} marks={[west,east]}/>
      {[west,east].map((index,i)=><div key={i}>
        <strong>{i?'东侧 · 西太平洋':'西侧 · 台湾海峡'}</strong>
        <b>水深 {depth(line,index)}</b>
        <small>{lon(line,index)}</small>
        <OpenPoint line={line} n={index} label={i?'定位东侧':'定位西侧'}/>
      </div>)}
    </div>
    <p>{copy.strait.note}</p>
  </>
}

function Basin({id}:{id:'pacific'|'atlantic'}){
  const line=lines[id]
  const [n,setPoint]=useLabState('ocean-'+id,nearest(line,.5),n=>Number.isInteger(n)&&n>=0&&n<line.heights.length)
  const {deepest,highest}=useMemo(()=>extremes(line),[line])
  const extreme=id==='pacific'?deepest:highest
  return <div className="sf-basin">
    <div className="sf-between"><strong>{line.name}</strong><small>{latitude(line)}</small></div>
    <Plot line={line} marks={[n]} move={setPoint} bottom={11000}/>
    <Position line={line} n={n} onChange={setPoint}/>
    <div aria-live="polite"><b>{depth(line,n)}</b> <small>{lon(line,n)}</small></div>
    <div className="sf-between">
      <button aria-pressed={n===extreme} onClick={()=>setPoint(extreme)}>{id==='pacific'?'剖面最深处':'剖面最浅处'}</button>
      <OpenPoint line={line} n={n} label="地图定位"/>
    </div>
  </div>
}

function Oceans(){
  const [answer,setAnswer]=useLabState<string>('ocean-answer','',s=>['西太平洋','北大西洋'].includes(s))
  return <>
    <small>水深（米） · {copy.ocean.method}</small>
    <div className="sf-basins"><Basin id="pacific"/><Basin id="atlantic"/></div>
    <strong>哪条线穿过板块张开的地方？</strong>
    <div className="sf-controls" role="group" aria-label="选择板块张开处">
      {['西太平洋','北大西洋'].map(name=><button key={name} aria-pressed={answer===name} onClick={()=>setAnswer(name)}>{name}</button>)}
    </div>
    <div className="sf-answer" aria-live="polite">
      {answer&&<>
        <p><strong>{answer==='北大西洋'?'答对了，这里是大西洋中脊。':'西太平洋这条线经过海沟。板块张开处在北大西洋这条线上。'}</strong>{copy.ocean.atlantic}</p>
        <p>{copy.ocean.pacific}</p>
      </>}
    </div>
  </>
}

export default function Seafloor({kind}:{kind:Mode}){
  const {title,lead}=kind==='shelf-profile'?copy.shelf:kind==='strait-crossing'?copy.strait:copy.ocean
  return <section className={'sf-lab sf-'+kind} aria-label={title}>
    <h3>{title}</h3><p>{lead}</p>
    {kind==='shelf-profile'?<Shelf/>:kind==='strait-crossing'?<Strait/>:<Oceans/>}
    <details><summary>数据来源与量法</summary>
      <p>{copy.processing}</p>
      {kind==='strait-crossing'&&<p>{copy.strait.method}</p>}
      {copy.sources.map(ref=><a key={ref.url} href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title}{ref.license&&' · '+ref.license}</a>)}
    </details>
  </section>
}
