import {useLayoutEffect, useMemo, useRef, useState, type PointerEvent} from 'react'
import {RotateCcw} from 'lucide-react'
import {clamp, count, meanRadius, meridian, metricValue, position, visible, xCoord, type Crossing, type Dataset, type Metric, type Site, type Window} from './model'

type Props = {
  data:Dataset; site:Site; anchor:Site|null; frame:Window; metric:Metric; stacked:boolean
  mean:(number|null)[]|null; move:(index:number)=>void
}

function Relief({data,site,frame,width,anchor}:{data:Dataset;site:Site;frame:Window;width:number;anchor:Site|null}) {
  const [error,setError] = useState(false)
  const [attempt,setAttempt] = useState(0)
  const {zoom} = frame
  const [,south,,north] = data.extent
  const y = (lat:number)=>50+((zoom===1?(north+south)/2:site.band.lat)-lat)*zoom/(north-south)*100
  const tags:{x:number;y:number;name:string}[]=[]
  const top = y(north), left = xCoord(frame,0)
  for (const city of data.cities) {
    const cx = xCoord(frame,(city.lon-90)*100), cy=y(city.lat)
    if (cx<2 || cx>98 || cy<8 || cy>92 || !width)continue
    if (tags.some(tag=>Math.abs(tag.x-cx)*width/100<54 && Math.abs(tag.y-cy)<(width<210?27:15)))continue
    tags.push({x:cx,y:cy,name:city.name})
  }
  return <div className="tr-map">
    <div className="tr-map-frame">
      <img alt="从青藏高原到东海沿岸的地形晕渲与主要河道" width={2970} height={756} hidden={error}
        style={{left:left+'%',top:top+'%',width:zoom*100+'%',height:zoom*100+'%'}}
        src={import.meta.env.BASE_URL+'explore-data/transect/relief.webp'+(attempt?'?retry='+attempt:'')}
        fetchPriority="high" onError={()=>setError(true)} onLoad={()=>setError(false)}/>
      {data.lines.map(line=><div key={line.lat} className={'tr-parallel'+(line===site.band?' tr-parallel-on':'')} style={{top:y(line.lat)+'%'}}/>)}
      {!error && tags.map(tag=><span key={tag.name} aria-hidden="true" className={'tr-city'+((100-tag.x)*width/100<tag.name.length*12+9?' tr-city-left':'')} style={{left:tag.x+'%',top:tag.y+'%'}}>
        <i/><span>{tag.name}</span>
      </span>)}
      {anchor && visible(frame,anchor.index) && <i className="tr-reference" style={{left:xCoord(frame,anchor.index)+'%',top:y(anchor.band.lat)+'%'}}/>}
      <i className="tr-marker" style={{left:xCoord(frame,site.index)+'%',top:y(site.band.lat)+'%'}}/>
    </div>
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="tr-credit">© OpenStreetMap contributors</a>
    {data.lines.filter(l=>y(l.lat)>=0&&y(l.lat)<=100).map(l=><span key={l.lat} className={'tr-y'+(l===site.band?' tr-on':'')} style={{top:y(l.lat)+'%'}}>{l.lat}°N</span>)}
    {error && <button className="tr-reload" onClick={()=>{setError(false);setAttempt(n=>n+1)}}><RotateCcw size={14}/>重试地形图</button>}
  </div>
}

function profile(heights:(number|null)[],start:number,end:number) {
  let line='',fill='',last=-1
  const floor=6500
  for (let i=start;i<=end;i++) {
    const z=heights[i]
    if(z===null) {
      if(last>=0)fill+='L'+(last-start)+' '+floor+'Z'
      last=-1
      continue
    }
    const point=(i-start)+' '+(floor-z)
    if(last===-1)fill+='M'+(i-start)+' '+floor
    fill+='L'+point
    line+=(last===-1?'M':'L')+point
    last=i
  }
  if(last>=0)fill+='L'+(last-start)+' '+floor+'Z'
  return {line,fill}
}

function Elevation({data,site,anchor,frame,stacked,mean}:Omit<Props,'move'|'metric'>) {
  const {start,end,span} = frame
  const band = site.band
  const geometry = useMemo(()=>{
    const others = stacked ? data.lines.filter(line=>line!==band) : []
    const profiles=[band.heights,...others.map(b=>b.heights)]
    if(mean)profiles.push(mean)
    const max = Math.max(...profiles.map(h=>h.slice(start,end+1).reduce<number>((m,n)=>Math.max(m,n??0),0)))
    const ceiling = [100,200,500,1000,1500,2000,3000,4000,5000,6500].find(v=>v>max*1.04) || 6500
    return {ceiling,selected:profile(band.heights,start,end),average:mean&&profile(mean,start,end).line,
      others:others.map(line=>({lat:line.lat,d:profile(line.heights,start,end).line}))}
  },[band,start,end,data,stacked,mean])
  const {ceiling,selected,others} = geometry
  const coordY = (z:number)=>(1-z/ceiling)*100
  const marker = xCoord(frame,site.index)
  const value = site.height
  const radius = meanRadius(band)
  const compare = anchor && visible(frame,anchor.index) && (stacked || band===anchor.band)
  return <div className="tr-cut">
    {[0,ceiling/2,ceiling].map(n=><div key={n} className="tr-level" style={{top:coordY(n)+'%'}}><span className="tr-y">{n}</span></div>)}
    <span className="tr-unit">米</span>
    <svg preserveAspectRatio="none" viewBox={'0 '+(6500-ceiling)+' '+span+' '+ceiling} aria-hidden="true">
      <defs>
        <linearGradient id="tr-earth" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="var(--tr-ground)"/><stop offset="1" stopColor="var(--tr-crest)"/>
        </linearGradient>
      </defs>
      <path d={selected.fill} fill="url(#tr-earth)"/>
      {others.map(line=><path key={line.lat} className={'tr-outline tr-band-'+line.lat} d={line.d}/>)}
      <path className="tr-outline" d={selected.line}/>
      {geometry.average && <>
        <path className="tr-mean-halo" d={geometry.average}/>
        <path className="tr-mean-line" d={geometry.average}/>
      </>}
    </svg>
    {mean?.[site.index]!=null && <div className="tr-mean-window" style={{
      left:Math.max(0,xCoord(frame,site.index-radius))+'%',right:Math.max(0,100-xCoord(frame,site.index+radius))+'%',
    }}/>}
    {compare && anchor.height!==null && <i className="tr-reference" style={{left:xCoord(frame,anchor.index)+'%',top:coordY(anchor.height)+'%'}}/>}
    <div style={{left:marker+'%',top:(value===null?94:coordY(value))+'%'}} className={'tr-height'+(marker<19?' tr-near-west':marker>81?' tr-near-east':'')+(value!==null && value>ceiling*.68?' tr-below':'')}>
      <i className="tr-marker"/><b>{site.elevation}</b>
    </div>
  </div>
}

function RiverTicks({rivers,width,frame}:{rivers:Crossing[];width:number;frame:Window}) {
  const occupied:number[]=[]
  const sites = rivers.filter(p=>visible(frame,position(p.lon)))
  const labels = sites.filter(p=>{
    const x = xCoord(frame,position(p.lon))*width/100
    if (x<17||x>width-16||occupied.some(prev=>Math.abs(x-prev)<(width<570?45:55)))return false
    occupied.push(x)
    return true
  })
  return <div className="tr-river-line" aria-hidden="true">
    {sites.map(p=><i key={p.lon} style={{left:xCoord(frame,(p.lon-90)*100)+'%'}}>{labels.includes(p)?<b>{p.name}</b>:null}</i>)}
  </div>
}

function Weather({site,metric,frame}:{site:Site;metric:Metric;frame:Window}) {
  const {high,low,id} = metric
  const y = (n:number)=>(high-n)/(high-low)*100
  const baseline = y(0)
  return <div className={'tr-weather tr-'+id}>
    {[low,high].map(n=><span className="tr-y" key={n} style={{top:y(n)+'%'}}>{n}</span>)}
    <span className="tr-unit">{id==='population'?'人/km²':id==='rain'?'mm':'°C'}</span>
    <svg viewBox={frame.start+' 0 '+frame.span+' 100'} preserveAspectRatio="none" aria-hidden="true">
      {site.band.cells.map((cell,i)=>{
        const value = cell[id], current = Math.floor(site.index/50)===i
        if (value===null || (i+1)*50<frame.start || i*50>frame.end)return null
        return <rect key={i} x={i*50} y={Math.min(baseline,y(value))} width={50} height={Math.abs(y(value)-baseline)}
          className={current?'tr-cell-on':''}/>
      })}
    </svg>
    <div className="tr-level" style={{top:baseline+'%'}}>{low<0 && <span className="tr-y">0</span>}</div>
  </div>
}

function LongitudeScale({frame,width}:{frame:Window;width:number}) {
  const step = (frame.zoom===1?500:frame.zoom===3?150:100) * (width<610?2:1)
  const ticks = [frame.start]
  const spacing = Math.ceil(frame.span*55/Math.max(width,1))
  for(let i=Math.ceil((frame.start+spacing)/step)*step;i<frame.end-spacing;i+=step)ticks.push(i)
  ticks.push(frame.end)
  return <div className="tr-coords">{ticks.map(i=><span key={i} style={{left:xCoord(frame,i)+'%'}}>{meridian(i)}°E</span>)}</div>
}

export function SectionPlot({data,site,anchor,frame,metric,stacked,mean,move}:Props) {
  const [width,setWidth] = useState(0)
  const canvas = useRef<HTMLDivElement>(null)
  const riverRow = useRef<HTMLDivElement>(null)
  const touch = useRef<{x:number;y:number}|null>(null)
  useLayoutEffect(()=>{
    const element=canvas.current!
    // The compact label spacing is expressed in 11 px text widths. Keep the
    // map coordinates and pointer math in actual CSS pixels.
    const measure=()=>setWidth(element.clientWidth/Math.max(1,parseFloat(getComputedStyle(element).fontSize)/11))
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(element)
    return ()=>observer.disconnect()
  },[])
  function select(e:PointerEvent<HTMLDivElement>,snap=false) {
    const box=e.currentTarget.getBoundingClientRect()
    let i=clamp(Math.round(frame.start+(e.clientX-box.left)*frame.span/box.width),frame.start,frame.end)
    const river=snap && riverRow.current?.getBoundingClientRect()
    if (snap && river && e.clientY>=river.top && e.clientY<=river.bottom) {
      const close = site.band.rivers.map(p=>position(p.lon)).filter(n=>visible(frame,n))
        .sort((a,b)=>Math.abs(a-i)-Math.abs(b-i))[0]
      if(close!==undefined && Math.abs(close-i)*box.width/frame.span < 16)i=close
    }
    if (i!==site.index)move(i)
  }
  const label = [site.latitude,site.longitude,site.region,site.elevation,metric.name,
    metricValue(site.cell?.[metric.id],metric.id),metric.unit,
    mean?.[site.index]!=null?'沿线约 100 千米平均海拔 '+mean[site.index]+' 米':''].join(' ').trim()
  return <div className="tr-figure">
    <div className="tr-field" ref={canvas}>
      <Relief data={data} site={site} anchor={anchor} frame={frame} width={width}/>
      <Elevation data={data} site={site} anchor={anchor} frame={frame} stacked={stacked} mean={mean}/>
      <div ref={riverRow}><RiverTicks width={width} frame={frame} rivers={site.band.rivers}/></div>
      <Weather frame={frame} metric={metric} site={site}/>
      {anchor && anchor.index!==site.index && visible(frame,anchor.index) &&
        <div className="tr-hair tr-fixed" style={{left:xCoord(frame,anchor.index)+'%'}}/>}
      <div className="tr-hair" style={{left:xCoord(frame,site.index)+'%'}}/>
      <div className="tr-seek" tabIndex={0} role="slider" aria-label="沿纬线移动剖面读数" aria-valuemin={90}
        aria-valuemax={123} aria-valuenow={site.lon} aria-valuetext={label}
        aria-description="方向键每次移动 0.01°，翻页键每次移动半度。"
        onPointerDown={e=>{
          if(e.button || !e.isPrimary){touch.current=null;return}
          e.currentTarget.setPointerCapture(e.pointerId)
          // Ignore a finger that landed on the plot to scroll down the page.
          if(e.pointerType==='touch')touch.current={x:e.clientX,y:e.clientY}
          else select(e,true)
        }}
        onPointerMove={e=>{
          if(!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId))return
          if(touch.current){
            const {x,y}=touch.current
            if(Math.abs(e.clientX-x)<Math.max(5,Math.abs(e.clientY-y)))return
            touch.current=null
          }
          select(e)
        }}
        onPointerUp={e=>{
          if(touch.current && e.isPrimary && Math.abs(e.clientY-touch.current.y)<8)select(e,true)
          touch.current=null
        }}
        onPointerCancel={()=>{touch.current=null}}
        onKeyDown={e=>{
          const i=site.index
          const keys:Record<string,number> = {Home:0,End:count,ArrowRight:i+1,ArrowUp:i+1,ArrowLeft:i-1,ArrowDown:i-1,PageUp:i+50,PageDown:i-50}
          if (!Object.prototype.hasOwnProperty.call(keys,e.key))return
          e.preventDefault()
          move(clamp(keys[e.key],0,count))
        }}/>
      <LongitudeScale frame={frame} width={width}/>
    </div>
  </div>
}
