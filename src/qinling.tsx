import {pageHistory} from './lib/page-history'
import {createRoot} from 'react-dom/client'
import {useEffect, useRef, useState} from 'react'
import {ArrowRight, BookOpen, Check, ChevronRight, Info, MapPin, Mountain, Pause, Play, RotateCcw, X} from 'lucide-react'
import {useAppearance} from './lib/appearance'
import QinlingRouteMap from './components/QinlingRouteMap'
import QinlingRouteProfile from './components/QinlingRouteProfile'
import data from './data/qinling-route.json'
import './qinling.css'

const base=import.meta.env.BASE_URL
const divide=data.divideIndex/(data.samples.length-1)
const stops=[
  {name:'西安',land:'关中平原',position:0,note:'西安城南，平地一直铺到秦岭脚下。沿剖面向西南走，平缓的线条很快抬起。河流从北坡的山口流出，穿过平原，汇入渭河。'},
  {name:'秦岭',land:'两大水系的分界',position:divide,note:'一路上已经越过好几道山脊。眼前这道特别在于，落在它两侧的雨水，会沿山谷流向两条不同的大河。'},
  {name:'汉中',land:'汉江河谷',position:1,note:'山脊渐渐退到两侧，剖面在汉中重新摊平。汉江沿盆地向东流，最终在武汉汇入长江。回望来路，两端的城市都坐落在低地，中间的山地却把它们分在了两个流域。'},
]
type DivideTrial={fraction:number; revealed:boolean}
function restoreTrial():DivideTrial|null {
  const trial=pageHistory.state?.qinling?.trial
  return Number.isFinite(trial?.fraction)&&trial.fraction>=0&&trial.fraction<=1&&typeof trial.revealed==='boolean'?trial:null
}
type Answer='黄河'|'长江'|''
function readEntry(){
  const entry=pageHistory.state?.qinling
  return {position:Number.isFinite(entry?.position)?Math.max(0,Math.min(1,entry.position as number)):0,
    answer:(entry?.answer==='黄河'||entry?.answer==='长江'?entry.answer:'') as Answer}
}
function routeAppearance(){
  try{const pref=JSON.parse(localStorage.getItem('terra-atlas-v1')||'null')?.appearance
    if(pref==='dark'||pref==='light')return pref as 'dark'|'light'
  }catch{/* Use the system preference when browser storage is unavailable. */}
  return 'system' as const
}
function QinlingJourney(){
  const [appearance]=useState(routeAppearance)
  useAppearance(appearance)
  const [position,setPosition]=useState(()=>readEntry().position)
  const [answer,setAnswer]=useState<Answer>(()=>readEntry().answer)
  const [trial,setTrial]=useState(restoreTrial)
  const savedTrial=useRef(trial)
  const picking=!!trial&&!trial.revealed
  const [playing,setPlaying]=useState(false)
  const frame=useRef(0)
  const current=useRef(position)
  const savedAnswer=useRef(answer)
  const dialog=useRef<HTMLDialogElement>(null)
  const saveTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  function remember(){
    clearTimeout(saveTimer.current)
    pageHistory.replace({...pageHistory.state,qinling:{position:current.current,answer:savedAnswer.current,trial:savedTrial.current}})
  }
  function updateTrial(value:DivideTrial|null, dragging=false){
    savedTrial.current=value
    setTrial(value)
    clearTimeout(saveTimer.current)
    if(dragging)saveTimer.current=setTimeout(remember,160)
    else remember()
  }
  function inspectPosition(fraction:number){
    if(picking)updateTrial({fraction,revealed:false},true)
    else seek(fraction)
  }
  function beginTrial(){
    pause()
    updateTrial({fraction:0,revealed:false})
    requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.qinling-profile-scrubber')?.focus())
  }
  function move(value:number){current.current=value;setPosition(value)}
  function pause(){cancelAnimationFrame(frame.current);setPlaying(false);remember()}
  function seek(value:number){cancelAnimationFrame(frame.current);setPlaying(false);move(value);clearTimeout(saveTimer.current);saveTimer.current=setTimeout(remember,160)}
  useEffect(()=>{
    const hide=()=>{cancelAnimationFrame(frame.current);setPlaying(false);remember()}
    const visibility=()=>{if(document.hidden)hide()}
    window.addEventListener('pagehide',hide)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{cancelAnimationFrame(frame.current);clearTimeout(saveTimer.current);window.removeEventListener('pagehide',hide);document.removeEventListener('visibilitychange',visibility)}
  },[])
  function travel(target:number, guided:boolean){
    cancelAnimationFrame(frame.current)
    const start=current.current
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||Math.abs(start-target)<0.0001){seek(target);return}
    const duration=guided?Math.max(650,Math.abs(target-start)*15500):Math.max(260,Math.abs(target-start)*1050)
    let origin:number|undefined
    setPlaying(true)
    function tick(now:number){
      origin??=now
      const t=Math.min(1,(now-origin)/duration)
      const fraction=guided?t*t*(3-2*t):1-(1-t)**3
      move(t===1?target:start+(target-start)*fraction)
      if(t<1)frame.current=requestAnimationFrame(tick)
      else{setPlaying(false);remember()}
    }
    frame.current=requestAnimationFrame(tick)
  }
  const nearDivide=Math.abs(position-divide)<.009
  const selected=nearDivide?1:position>=.995?2:position<.01?0:-1
  const stop=stops[selected]
  const next=position<divide-.0001?1:2
  const liveTitle=stop?.land??(position*data.distanceKm<43?'关中平原与山前':position<divide?'进入秦岭北坡':'沿南坡走向汉中')
  const narrative=stop?.note??(position*data.distanceKm<43?'沿线前 40 公里，样点多在海拔 400 多米。再往前，剖面才会从平原陡然升入山地。':position<divide?'从距西安 43 公里到 55 公里，地面升高约 1,460 米。越过这段陡坡，还要翻过几道山脊才到两大水系的分界。':'过了两大流域的分界，往汉中仍要翻过几重山岭。脚下的水却已经换了去向，顺着南侧的支流便能找到汉江。')
  function scrollToPart(id:string){
    document.getElementById(id)?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  function choose(value:Answer){savedAnswer.current=value;setAnswer(value);remember()}
  function startOrPause(){if(playing){pause();return}if(position>=1){seek(0);choose('');updateTrial(null);return}travel(stops[next].position,true)}
  return <div className="route-page">
    <header className="route-header"><div className="route-header-in">
      <a className="route-brand" href={base} aria-label="山河图首页"><span><Mountain size={24}/></span><b>山河图<small>TERRA ATLAS</small></b></a>
      <nav aria-label="浏览方式"><a href={base}>看地图</a><a href={base+'topics/'}>学主题</a></nav>
      <button className="route-info" aria-label="路线资料" onClick={()=>{pause();dialog.current?.showModal()}}><Info size={16}/><span>路线资料</span></button>
    </div></header>
    <main className="route-content">
      <div className="route-heading"><div><div className="route-location"><MapPin size={14}/> 中国 · 陕西</div><h1>翻过秦岭</h1></div>
      <div className="route-endpoints"><div>西安 <ArrowRight size={22}/> 汉中</div><span>地形剖面全长 <strong>221</strong> 公里</span></div></div>
      <div className="route-layout"><section id="route-visual" className="route-visual" aria-label="沿线地图">
        <div id="route-map-anchor"><QinlingRouteMap progress={picking?trial.fraction:position} revealed={!picking&&(answer==='黄河'||!!trial?.revealed)} picking={picking} guess={trial?.revealed?trial.fraction:undefined} onSeek={fraction=>{inspectPosition(fraction);remember()}}/></div>
        {!picking&&<div className="route-playbar"><span className="route-destination"><span className={playing?'route-light moving':'route-light'} />{playing?'行进中':position===1?'已抵达汉中':nearDivide?'已到分水岭':position===0?'起点 · 西安':'沿线停留'}</span><button className="route-play" onClick={startOrPause}>{playing?<Pause size={16}/>:position===1?<RotateCcw size={16}/>:<Play size={16}/>}<span>{playing?'暂停行进':position===1?'再走一次':position===0?'从西安出发':'继续行进'}</span></button>{position<1&&<button className="route-jump" onClick={()=>seek(stops[next].position)}>直达{next===1?'分水岭':'汉中'}<ChevronRight size={15}/></button>}</div>}
        {!picking&&nearDivide&&<a href="#route-notes" className="route-mobile-note" onClick={e=>{e.preventDefault();scrollToPart('route-question')}}>看分水岭问题 ↓</a>}
      </section>
      <div className="route-observations">
        <div className="qinling-experiment">
          <QinlingRouteProfile progress={picking?trial.fraction:position} picking={picking} guess={trial?.revealed?trial.fraction:undefined} onSeek={inspectPosition} onCommit={remember}/>
          <div className="divide-actions">
            {trial?<><p>{trial.revealed?`你的落点距西安约 ${Math.round(trial.fraction*data.samples.at(-1)!.km)} 公里。图上分界在约 ${data.divide.km.toFixed(1)} 公里处，最近的高程样点在 ${data.samples[data.divideIndex].km.toFixed(1)} 公里处。北侧经渭河入黄河，南侧经汉江入长江。`:'拖动剖面上的标记，选出你认为雨水去向发生变化的山脊。'}</p>
              {picking?<button onClick={()=>{seek(divide);updateTrial({...trial,revealed:true})}}>揭示分水岭</button>:<button onClick={beginTrial}>再试一次</button>}
              <button onClick={()=>updateTrial(null)}>结束对照</button></>:<button onClick={beginTrial}>在剖面上找分水岭</button>}
          </div>
        </div>
      <aside hidden={picking} id="route-notes" className="route-notes" aria-label="沿途导读"><div className="route-notes-top"><BookOpen size={17}/><h2>沿途手记</h2></div>
        <nav className="route-stops" aria-label="停靠点">{stops.map((s,i)=><button key={s.name} aria-label={'前往'+s.name} aria-current={selected===i?'step':undefined} onClick={()=>travel(s.position,false)}>
          <span className={'route-stop-dot '+(position>=s.position?'visited':'')}>{i+1}</span><span>{s.name}</span></button>)}</nav>

        <div key={selected>=0?selected:next+3} className="route-entry"><p className="route-km">{stop?'第 '+['一','二','三'][selected]+' 站　/　'+stop.name:'途中　/　'+(position<divide?'秦岭北坡':'秦岭南坡')}</p>
          <h3>{liveTitle}</h3><p>{narrative}</p>
          {nearDivide&&<div id="route-question" className="route-quiz"><strong>主脊北侧的雨水，最终汇入哪里？</strong><div>{(['黄河','长江'] as const).map(a=><button key={a} aria-pressed={answer===a} onClick={()=>choose(a)}>{a}{answer===a&&a==='黄河'&&<Check size={14}/>}</button>)}</div><p role="status">{answer==='黄河'?'北坡的水经渭河入黄河，南坡的水经汉江入长江。图中已标出两条河。':answer==='长江'?'汉江在主脊南侧。试着从北侧的渭河继续往下游找。':''}</p>{answer==='黄河'&&<button className="route-show-rivers" onClick={()=>scrollToPart('route-map-anchor')}>回地图看两条河 ↑</button>}</div>}
        </div>

      </aside></div></div>
    </main>
    <dialog ref={dialog} className="route-dialog" aria-labelledby="route-method" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <article><div><h2 id="route-method">这条剖面怎么读</h2><button aria-label="关闭资料" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
        <p>西安和汉中城区代表点之间，沿 WGS84 椭球大地线取 201 个样点，相邻约 1.1 公里。相邻样点间用直线连接，公路与铁路另有走向。</p>
        <p>剖面采用 Mapzen / Tilezen 第 7 级高程瓦片（USGS 等）。「画路线」中的西安至汉中样线沿球面分段取 553 个样点，读取第 11 级瓦片。格网越粗，山脊和峡谷的起伏越容易被平滑。图上河道采用 Natural Earth 1∶1000 万河流线。</p>
        <p>距西安约 102.4 公里处的流域分界依据 BasinATLAS v1.0 第三级几何估算（Linke 等，2019，CC BY 4.0）。观察点取距西安 102.7 公里处的邻近样点。</p>
        <footer>{[['地形数据','https://registry.opendata.aws/terrain-tiles/'],['河流数据','https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/'],['流域数据','https://www.hydrosheds.org/hydroatlas'],['秦岭与两大水系','https://xadfz.xa.gov.cn/xadq/stxa/6257d106f8fd1c0bdc8eaf90.html']].map(([label,url])=><a key={label} href={url} target="_blank" rel="noreferrer">{label}<ArrowRight size={12}/></a>)}</footer>
      </article></dialog>
  </div>
}
createRoot(document.getElementById('root')!).render(<QinlingJourney/>)
