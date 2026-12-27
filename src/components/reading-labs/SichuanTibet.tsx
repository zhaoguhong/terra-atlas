import {memo,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent,type PointerEvent} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,ChevronDown,RotateCcw} from 'lucide-react'
import article from '../../../data/reading/explore/sichuan-tibet.json'
import {useLabState} from '../../lib/lab-state'
import relief from './SichuanTibetRelief.webp'
import {atFraction,coordinates,full,gap,heights,highest,initial,km,last,left,limits,lowest,mapUrl,mapXY,mark,
  metres,onMap,overview,presets,profile,routeUrl,select,spanAt,stops,valid,type Span} from './SichuanTibetModel'
import './SichuanTibet.css'

const front=Array.from(new Set([...stops.map(p=>p.index),
  ...Array.from({length:Math.floor(last/100)+1},(_,i)=>100*i)])).sort((a,b)=>a-b)
const track='M'+front.map(i=>mapXY(i).map((q,j)=>(q*(j?346:2100)).toFixed(2)).join(',')).join(' ')

type Seek=(n:number)=>void
function useTrack(span:Span,n:number,seek:Seek,label:string){
  const hold=useRef<{id:number;x:number;y:number;onMap:boolean;moving:boolean}|null>(null)
  const hit=(x:number,geo:boolean)=>seek(geo?onMap(x):atFraction(span,x))
  const fraction=(e:PointerEvent<HTMLDivElement>)=>{
    const box=e.currentTarget.getBoundingClientRect()
    return Math.min(1,Math.max(0,(e.clientX-box.left)/box.width))
  }
  const key=(e:KeyboardEvent)=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    const hop=span===full?100:10
    const amount=({ArrowLeft:1,ArrowRight:-1,ArrowUp:-1,ArrowDown:1,
      PageUp:-hop,PageDown:hop,Home:span.west-n,End:span.east-n} as Record<string,number>)[e.key]
    if(amount!==undefined){
      e.preventDefault()
      seek(Math.max(span.east,Math.min(span.west,n+amount)))
    }
  }
  return {
    tabIndex:0,role:'slider','aria-label':label,'aria-valuenow':last-n,
    'aria-valuemin':last-span.west,'aria-valuemax':last-span.east,'aria-valuetext':mark(n),onKeyDown:key,
    onPointerDown:(e:PointerEvent<HTMLDivElement>)=>{
      if(!e.isPrimary||e.button!==0)return
      hold.current={id:e.pointerId,x:e.clientX,y:e.clientY,onMap:!!(e.target as Element).closest('.st-map'),moving:false}
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove:(e:PointerEvent<HTMLDivElement>)=>{
      const h=hold.current
      if(!h||h.id!==e.pointerId)return
      const dx=Math.abs(e.clientX-h.x),dy=Math.abs(e.clientY-h.y)
      if(!h.moving&&(dx<4||dx<dy))return
      h.moving=true
      hit(fraction(e),h.onMap)
    },
    onPointerUp:(e:PointerEvent<HTMLDivElement>)=>{
      const h=hold.current
      if(h?.id!==e.pointerId)return
      if(h.moving||Math.abs(e.clientY-h.y)<8)hit(fraction(e),h.onMap)
      hold.current=null
    },
    onLostPointerCapture:()=>{hold.current=null},
    onPointerCancel:()=>{hold.current=null},
  }
}

const Line=memo(function Line({path}:{path:string}){
  return <svg className="st-line" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
    <path d={path+' V200 H1000 Z'} fill="var(--st-area)"/>
    <path d={path} fill="none" stroke="var(--st-line)" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
  </svg>
})

function Overview({span,base,choose}:{span:Span;base:number;choose:Seek}){
  const [x,y]=mapXY(base)
  const from=left(full,span.west)
  const [broken,fail]=useState(false)
  const controls=useTrack(full,base,choose,'全线选择基点')
  return <div className="st-full" {...controls}>
    <div className="st-map">
      {!broken&&<img src={relief} width="2100" height="346" alt="" onError={()=>fail(true)}/>}
      <svg viewBox="0 0 2100 346" preserveAspectRatio="none" aria-hidden="true">
        <path d={track} stroke="#283b30" strokeWidth="4" fill="none" vectorEffect="non-scaling-stroke"/>
        <path d={track} stroke="#fffffa" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke"/>
      </svg>
      {stops.map((p,j)=>{
        const [u,v]=mapXY(p.index)
        return <div key={p.id} className={'st-town st-town-'+j} style={{top:v*100+'%',left:u*100+'%'}}><b>{p.name}</b></div>
      })}
      <i className="st-map-mark" style={{top:y*100+'%',left:x*100+'%'}}/>
    </div>
    <div className="st-horizon">
      <Line path={overview}/>
      <div className="st-band" style={{left:from+'%',width:left(full,span.east)-from+'%'}}/>
      <i style={{left:left(full,base)+'%'}}/>
    </div>
    <div className="st-cardinals"><span>西 · 拉萨</span><span>沿线 {Math.round(km[last]).toLocaleString('zh-CN')} 千米</span><span>成都 · 东</span></div>
  </div>
}

function Detail({span,base,pick,seek}:{span:Span;base:number;pick:number;seek:Seek}){
  const {min,max,ticks,path}=useMemo(()=>profile(span),[span])
  const place=(i:number):CSSProperties=>({left:left(span,i)+'%',bottom:(heights[i]-min)*100/(max-min)+'%'})
  const controls=useTrack(span,pick,seek,'在局部剖面选择对照点')
  return <div className="st-plot">
    <div className="st-detail" {...controls}>
      {ticks.map(y=><div className="st-tick" key={y} style={{bottom:((y-min)*100/(max-min))+'%'}}>
        <span>{y}</span>
      </div>)}
      <Line path={path}/>
      <div className="st-cross" style={{bottom:(heights[base]-min)*100/(max-min)+'%'}}/>
      <i className="st-basemark" style={place(base)}/>
      <i className="st-probe" style={place(pick)}/>
    </div>
    <div className="st-endpoints">
      <span>西 {distance(base,span.west)}</span>
      <span>东 {distance(base,span.east)}</span>
    </div>
  </div>
}

function distance(a:number,b:number){
  return a===b?'· 端点':Math.abs(km[a]-km[b]).toFixed(1)+' 千米'
}

function scaleChange(base:number,westTop:number|null,eastTop:number|null){
  const ref=spanAt(base,5)
  const differences=[['西',westTop,ref.west],['东',eastTop,ref.east]] as const
  const text=differences.map(([dir,i,end])=>{
    if(i===null)return ''
    const delta=heights[i]-heights[highest(base,end)!]
    return dir+'侧最高样点'+(delta===0?'海拔不变':(delta>0?'高了 ':'低了 ')+metres(Math.abs(delta)))
  }).filter(Boolean)
  return '与各看 5 千米时相比，'+text.join('，')+'。'
}

export default function SichuanTibet(){
  const [{base,reach,pick},set]=useLabState('sichuan-tibet',initial,valid)
  const span=useMemo(()=>spanAt(base,reach),[base,reach])
  const {east,west}=span
  const low=lowest(span),westTop=highest(base,west),eastTop=highest(base,east)
  const choose=(i:number)=>set(select(i,reach))
  const seek=(i:number)=>set({base,reach,pick:i})
  const active=presets.find(p=>p.index===base)
  const delta=heights[pick]-heights[base]
  return <section className="reading-experiment st-lab" aria-label={article.title}>
    <header className="st-head">
      <h3>{article.title}</h3>
      <button type="button" aria-label="恢复初始设置" onClick={()=>set(initial)}><RotateCcw size={17}/></button>
    </header>
    <p>{article.lead}</p>
    <div className="st-selector">
      <label><span>基点</span>
        <select value={active?.index??''} aria-label="选择基点" onChange={e=>choose(Number(e.target.value))}>
          {!active&&<option value="" disabled>自选基点</option>}
          {presets.map(p=><option key={p.index} value={p.index}>{p.name}</option>)}
        </select><ChevronDown size={16} aria-hidden="true"/>
      </label>
      <span>距成都 {km[base].toFixed(1)} 千米</span>
    </div>
    <Overview span={span} base={base} choose={choose}/>
    <div className="st-ranges" role="group" aria-label="比较半径">
      <span>两侧各看</span>
      {limits.map(n=><button type="button" key={n} aria-label={'两侧各看 '+n+' 千米'}
        aria-pressed={n===reach} onClick={()=>set(select(base,n,pick>base))}>{n}</button>)}
      <span>千米</span>
    </div>
    <div className="st-local">
      <div>
        <div className="st-key">
          <span>海拔（米）</span>
          <span><i className="st-basemark"/>基点</span><span><i className="st-probe"/>对照点</span>
        </div>
        <Detail span={span} base={base} pick={pick} seek={seek}/>
        <div className="st-steps">
          <button type="button" aria-label="对照点向西移一个样点" disabled={pick===west} onClick={()=>seek(pick+1)}>
            <ArrowLeft size={16}/>向西
          </button>
          <button type="button" onClick={()=>choose(pick)} disabled={base===pick}>设为基点</button>
          <button type="button" aria-label="对照点向东移一个样点" disabled={pick===east} onClick={()=>seek(pick-1)}>
            向东<ArrowRight size={16}/>
          </button>
        </div>
      </div>
      <div className="st-results">
        <div className="st-alt" aria-live="polite" aria-atomic="true">
          <div><span>基点</span><strong>{metres(heights[base])}</strong></div>
          <div><span>对照点</span><strong>{metres(heights[pick])}</strong></div>
          <b>{pick===base?'两点重合':'向'+(pick>base?'西':'东')+' '+distance(base,pick)+'，'+gap(delta)}</b>
        </div>
        <div className="st-tops">
          {([['西',westTop],['东',eastTop]] as const).map(([dir,i])=><button key={dir} type="button"
            aria-pressed={i===pick} disabled={i===null} onClick={()=>i!==null&&seek(i)}>
            <span>{dir}侧最高点</span><b>{i===null?'已到端点':gap(heights[i]-heights[base])}</b>
          </button>)}
        </div>
        <button type="button" className="st-low" disabled={base===low} onClick={()=>choose(low)}>
          {base===low?'基点已在这段最低处':'用这段最低点作基点'}
        </button>
      </div>
    </div>
    {reach!==5&&<p className="st-change" role="status">{scaleChange(base,westTop,eastTop)}</p>}
    <p className="st-hint">点上图换基点，点局部剖面移动对照点。距离沿剖面计算，两图的高度比例不同。</p>
    <details>
      <summary>查看坐标、地图与计算方法</summary>
      {[base,pick].map((i,j)=><a key={j} className="st-coords" href={mapUrl(i)}>
        <span>{j?'对照点':'基点'} · {coordinates(i)}</span><ArrowUpRight size={16}/>
      </a>)}
      <p>{article.overview}</p>
      {article.methods.map(text=><p key={text}>{text}</p>)}
      <a className="st-coords" href={routeUrl}>在路线工具里打开这六个参考点 <ArrowUpRight size={16}/></a>
      <p>{article.processing}</p>
      <ul>{article.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
      <p lang="en">{article.sources[0].attribution}</p>
    </details>
  </section>
}
