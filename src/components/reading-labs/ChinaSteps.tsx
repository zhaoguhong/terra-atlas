import {memo,useMemo,useRef,type KeyboardEvent,type PointerEvent} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react'
import {useLabState} from '../../lib/lab-state'
import {useLocalJson} from '../../lib/local-json'
import {storyPath} from '../../explore/stories'
import {centered,clamp,elevation,initial,last,longitude,measure,metres,readBand,silhouette,span,stations,valid,
  type Band,type Samples,type Station,type View} from './ChinaStepsModel'
import './ChinaSteps.css'

type Frame={band:Band;start:number;end:number;top:number}
const percent=(x:number)=>x*100+'%'

// Only the small inset changes while the reader drags the 3,301-point profile.
const Ridge=memo(function Ridge({band,start,end,top}:Frame){
  const {line,fill}=silhouette(band,start,end,top)
  return <svg aria-hidden="true" viewBox={'0 0 '+(end-start)+' '+top} preserveAspectRatio="none">
    <path className="cst-land" d={fill}/>
    <path className="cst-crest" fill="none" strokeLinejoin="round" vectorEffect="non-scaling-stroke" d={line}/>
  </svg>
})

function Profile({band,start,end,at,top,origin,move}:Frame&{
  at:number;origin?:{start:number;station:Station;choose:(s:Station)=>void};move:(i:number)=>void
}){
  const wide=origin!==undefined
  const width=end-start
  const from=(i:number)=>percent((i-start)/width)
  const height=band.heights[at]
  const active=useRef<{id:number;x:number;y:number;moving:boolean}|null>(null)
  function locate(e:PointerEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect()
    const x=clamp((e.clientX-box.left)/box.width,0,1)
    const point=start+Math.round(x*width)
    if(point!==at)move(point)
  }
  function down(e:PointerEvent<HTMLDivElement>){
    if(!e.isPrimary||e.button!==0)return
    active.current={id:e.pointerId,x:e.clientX,y:e.clientY,moving:e.pointerType==='mouse'}
    e.currentTarget.setPointerCapture(e.pointerId)
    if(active.current.moving)locate(e)
  }
  function drag(e:PointerEvent<HTMLDivElement>,finish=false){
    const p=active.current
    if(!p||p.id!==e.pointerId)return
    if(finish)active.current=null
    if(!p.moving){
      const dx=Math.abs(e.clientX-p.x),dy=Math.abs(e.clientY-p.y)
      if(dy>dx&&dy>6){active.current=null;return}
      if(!finish&&dx<=6)return
      p.moving=true
    }
    locate(e)
  }
  function keys(e:KeyboardEvent<HTMLDivElement>){
    if(e.metaKey||e.ctrlKey||e.altKey)return
    const jump=wide?span:10
    let i=at
    switch(e.key){
      case 'ArrowRight':case 'ArrowUp':i++;break
      case 'ArrowLeft':case 'ArrowDown':i--;break
      case 'PageUp':i+=jump;break
      case 'PageDown':i-=jump;break
      case 'Home':i=start;break
      case 'End':i=end;break
      default:return
    }
    e.preventDefault()
    move(clamp(i,start,end))
  }
  return <div className={'cst-profile '+(wide?'cst-wide':'cst-detail')}>
    {origin&&<div className="cst-marker-row">
      {stations.map((s,i)=><button key={s.id} type="button" style={{left:from(s.index)}}
        aria-label={'以'+s.name+'为起点'} aria-pressed={origin.station===s}
        onClick={()=>origin.choose(s)}><b>{i+1}</b></button>)}
    </div>}
    <div className="cst-plot" role="slider" tabIndex={0}
      aria-label={wide?'全线选取放大段':'放大段内读海拔'}
      aria-valuemin={Number(longitude(start))} aria-valuemax={Number(longitude(end))}
      aria-valuenow={Number(longitude(at))} aria-valuetext={'东经 '+longitude(at)+'°，'+elevation(band,at)}
      onPointerDown={down} onPointerMove={e=>drag(e)} onPointerUp={e=>drag(e,true)}
      onPointerCancel={()=>{active.current=null}} onLostPointerCapture={()=>{active.current=null}} onKeyDown={keys}>
      {[top,top/2,0].map(tick=><span key={tick} className="cst-axis" style={{top:percent(1-tick/top)}}>
        <span>{tick}</span>
      </span>)}
      {band.water.map(w=>{
        const a=Math.max(start,(w.start-90)*100),b=Math.min(end,(w.end-90)*100)
        return b>a?<i key={w.name} className="cst-water" style={{left:from(a),width:percent((b-a)/width)}}/>:null
      })}
      <Ridge band={band} start={start} end={end} top={top}/>
      {origin&&<i className="cst-window" style={{left:from(origin.start),width:percent(span/width)}}/>}
      <i className="cst-cursor" style={{left:from(at)}}>
        {height!==null&&<b style={{top:percent(1-height/top)}}/>}
      </i>
    </div>
    <div className="cst-x" aria-hidden="true">
      <span>{wide?'90°E':longitude(start)+'°E'}</span>
      <span className="cst-width">{wide?'北纬 31°':'约 '+Math.round(span*band.kmPerDegree/100)+' 千米'}</span>
      <span className="cst-preview">{longitude(at)}°E · {elevation(band,at)}</span>
      <span>{wide?'123°E':longitude(end)+'°E'}</span>
    </div>
  </div>
}

function Notes(){
  return <details className="cst-notes">
    <summary>剖面怎么量？</summary>
    <p>从东经 90° 到 123°，沿北纬 31° 每隔 0.01° 取一点，相邻两点约距 955 米。按 WGS84 椭球上的纬圈算距离。放大段横跨 2°，含首尾共 201 点。</p>
    <p>海拔取自 Mapzen / Tilezen 第 7 级 Terrarium 高程瓦片，按像元中心双线性插值，四舍五入到米。最低、最高指这一段的样点。蓝色标出太湖和东海，按 Natural Earth 概化范围留空。低于零米的样点也不参与统计。</p>
    <p>两图都夸大了高度，放大图的纵轴上限随地形调整。剖面横穿山谷，不能从图上的坡度推断河水落差。</p>
    <p>7 月均温来自 Beck 等（2023）V3 的 1991–2020 年 0.5° 格网。三个起点都落在格网边上，取纬线南侧一格。经度恰在分界处时取东侧格。均温代表格网覆盖的整片地方。</p>
    <div>
      <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Mapzen 高程数据 ↗</a>
      <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noreferrer">高程来源和署名 ↗</a>
      <a href="https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/" target="_blank" rel="noreferrer">Natural Earth 陆地 ↗</a>
      <a href="https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/" target="_blank" rel="noreferrer">Natural Earth 湖泊 ↗</a>
      <a href="https://www.nature.com/articles/s41597-023-02549-6" target="_blank" rel="noreferrer">Beck 等（2023）月气候格网 ↗</a>
    </div>
  </details>
}

function Reading({band,station,view,go,choose}:{
  band:Band;station:Station;view:View;go:(v:View)=>void;choose:(s:Station)=>void
}){
  const {at,start}=view.at===-1?centered(station.index):view
  const end=start+span
  const {count,low,high,below,above,ceiling}=useMemo(()=>measure(band,start),[band,start])
  const height=band.heights[at]
  const diff=height===null?null:height-band.heights[station.index]!
  const distance=Math.round(Math.abs(at-station.index)*band.kmPerDegree/100)
  const name=station.name+'样点'
  const site=stations.find(s=>s.index===at)?.name||stations.find(s=>s.other===at)?.destination
  const jump=(i:number)=>go(centered(i))
  const read=(i:number)=>go({start,at:i})
  const pin=at===station.index?'off':'31,'+longitude(station.index)
  const hash='scene='+station.scene+'&lat=31&lon='+longitude(at)+'&pin='+pin+'&compare=1&zoom=1'
  return <>
    <div className="cst-steps" role="group" aria-label="选择对照起点">
      {stations.map((s,i)=><button key={s.id} type="button" onClick={()=>choose(s)} aria-pressed={station===s}>
        <span><b>{i+1}</b> 第{s.stage}</span><strong>{s.name}</strong>
        <span>{elevation(band,s.index)}</span>
      </button>)}
    </div>
    <div className="cst-board">
      <div className="cst-caption"><span>全线海拔（米）</span><span>西 → 东</span></div>
      <Profile band={band} start={0} end={last} at={at} top={6000} origin={{start,station,choose}} move={jump}/>
      <div className="cst-caption cst-scale"><span>放大段（米）</span><span>纵轴随地形调整</span></div>
      <Profile band={band} start={start} end={end} at={at} top={ceiling} move={read}/>
      <div className="cst-picker">
        <button type="button" aria-label="向西移一个样点" disabled={at===0} onClick={()=>at===start?jump(at-1):read(at-1)}><ChevronLeft size={18}/></button>
        <div className="cst-position"><span>东经 {longitude(at)}°</span><strong>{elevation(band,at)}</strong></div>
        <button type="button" aria-label="向东移一个样点" disabled={at===last} onClick={()=>at===end?jump(at+1):read(at+1)}><ChevronRight size={18}/></button>
      </div>
      <div className="cst-difference" role="status">
        {site&&<strong>{site} · </strong>}
        {diff===null?'水域或缺测，留空不计。':station.index===at?'这里是对照起点。':
          <>从{name}向{at>station.index?'东':'西'}约 {distance} 千米，{diff===0?'两处一样高。':<>{diff>0?'高':'低'}了 <strong>{metres(Math.abs(diff))}</strong>。</>}</>}
      </div>
      <div className="cst-limits">
        {([['最低',low],['最高',high]] as const).map(([label,index])=>
          <button key={label} type="button" disabled={index<0} onClick={()=>read(index)}>
            {label} <strong>{index<0?'—':elevation(band,index)}</strong>
          </button>)}
      </div>
      <div className="cst-count">
        {count===0?'这一段没有海拔读数。':<>
          <span>共 {count} 个读数</span><span>{below} 个低于 500 米</span><span>{above} 个达到或超过 4,000 米</span>
        </>}
      </div>
    </div>
    <div className="cst-station">
      <button type="button" className="cst-compare" onClick={()=>at===station.other?choose(station):jump(station.other)}>
        {at===station.other?<><ArrowLeft size={16} aria-hidden="true"/>回到{station.name}</>:<>向东比一比 · {station.destination}<ArrowRight size={16} aria-hidden="true"/></>}
      </button>
      <strong>{station.name}起点所在格网，7 月均温 {band.cells[Math.floor(station.index/50)].jul!.toFixed(1)} °C</strong>
      <p>{station.note}</p>
    </div>
    <div className="cst-footer">
      <a href={storyPath('transect',hash)}>在这里叠看三条纬线 <ArrowUpRight size={16} aria-hidden="true"/></a>
      <Notes/>
    </div>
  </>
}

export default function ChinaSteps(){
  const [active,setActive]=useLabState<string>('china-steps','step1',v=>stations.some(s=>s.id===v))
  const [view,go]=useLabState('steps-point',initial,valid)
  const station=stations.find(s=>s.id===active)!
  const {data,error,retry}=useLocalJson<Samples>('explore-data/transect/samples.json')
  const band=useMemo(()=>readBand(data),[data])
  return <section className="reading-experiment cst-lab" aria-label="中国地势三级阶梯交互剖面">
    <h3>沿北纬 31° 向东，海拔一直在降吗？</h3>
    <p>选一处作起点。拖动上图，框出约 191 千米的一段。再拖动放大图，看看哪些山比起点高，哪些河谷比起点低。</p>
    {band?<Reading band={band} station={station} view={view} go={go} choose={s=>{setActive(s.id);go(initial)}}/>:
      <div className="cst-loading" role="status">
        {error||data?<>高程资料暂时无法读取。<button type="button" onClick={retry}><RefreshCw size={15}/>重试剖面</button></>:'正在读取北纬 31° 的海拔…'}
      </div>}
  </section>
}
