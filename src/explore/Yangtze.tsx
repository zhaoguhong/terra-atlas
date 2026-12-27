import {memo,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,Check,ChevronDown,LocateFixed,Map,Pause,Play,RotateCcw,Waves} from 'lucide-react'
import {useLocalJson} from '../lib/local-json'
import {closestReach,downstream,relief,resolveView,riverQuiz,surfaceDistance,waterways,type Branch,type Marker,type Reaches,type Stop,type Waterways} from './river'
import {storyPath} from './stories'
import {watchPlayback} from './playback'
import type {StoryProps} from './types'
import words from '../../data/reading/explore/yangtze.json'
import './yangtze.css'

const base=import.meta.env.BASE_URL
const {stations}=words
const number=(v:number)=>Math.round(v).toLocaleString('zh-CN')
const name=(id:Stop)=>stations[id].label
const shortNames=(ids:Marker[])=>ids.map(m=>name(m.id)).join(' → ')
const fraction=(value:number,limit:number)=>Math.min(limit,Math.max(0,value))
const directions:Partial<Record<Stop,string>>={
  tuotuo:'b',tongtian:'t',jinsha:'t',shigu:'l',panzhihua:'r',yibin:'b',chongqing:'b',
  wuxia:'l',yichang:'b',wuhan:'t',hukou:'b',nanjing:'t',wusong:'t',estuary:'b',
  hanzhong:'t',ankang:'t',danjiangkou:'t',xiangyang:'r'
}
const priority:Stop[]=['wuhan','tuotuo','hanzhong','estuary','shigu','chongqing','yichang','danjiangkou','nanjing','yibin','wuxia','jinsha','panzhihua','hukou','tongtian','ankang','wusong','xiangyang']
type View=ReturnType<typeof resolveView>
type Screen={width:number;height:number;labelSize:number}

function framing({width,height,labelSize}:Screen,view:View,near:boolean) {
  const {point}=view
  const scale=Math.max(width/relief.width,height/relief.height)*(near?Math.min(5,Math.max(1.95,1960/width)):1)
  const x=fraction((near?point.x:relief.width/2)*scale-width/2,relief.width*scale-width)
  const y=fraction((near?point.y:relief.height/2)*scale-height/2,relief.height*scale-height)
  return {x,y,scale,width,height,labelSize}
}
type Frame=ReturnType<typeof framing>
function layout(collection:Waterways,view:View,frame:Frame,near:boolean) {
  const {width,height,scale}=frame
  const sorted=[view.station.id,...priority.filter(id=>id!==view.station.id)]
  // Keep the confluence, both headwaters and the mouth legible even in
  // the narrow overview. Every stop remains accessible via the station list.
  const visible=near||width>=760?sorted:sorted.slice(0,width<455?6:10)
  const dots=visible.map(id=>{
    const point=collection.markers.find(m=>m.id===id)!
    return {id,x:point.x*scale-frame.x,y:point.y*scale-frame.y}
  }).filter(p=>p.x>2&&p.x<width-2&&p.y>2&&p.y<height-2)
  const rects:{l:number;t:number;r:number;b:number}[]=[]
  if(near)rects.push({l:width-Math.max(102,Math.min(214,width*.19+16)),t:height-Math.max(55,Math.min(103,width*.08+21)),r:width,b:height})
  const labels=dots.map(({id,x,y})=>{
    const size=frame.labelSize
    const w=size*name(id).length+(width<500?9:16),h=size+(width<500?10:13)
    const space=id===view.station.id?12:5
    const horizontal=Math.max(3,Math.min(width-w-3,x-w/2))
    const positions:Record<string,[number,number]>={b:[horizontal,y+space],t:[horizontal,y-space-h],r:[x+space,y-h/2],l:[x-w-space,y-h/2]}
    for(const side of [directions[id]||'b','t','b','l','r']){
      const [l,t]=positions[side]
      const r=l+w,b=t+h
      if(l<2||t<2||r>width-2||b>height-2)continue
      if(rects.some(other=>l<other.r+3&&r>other.l-3&&t<other.b+3&&b>other.t-3))continue
      if(dots.some(other=>other.id!==id&&l<other.x+5&&r>other.x-5&&t<other.y+5&&b>other.y-5))continue
      rects.push({l,t,r,b})
      return {id,x,y,l,t,w,h}
    }
  })
  return {dots,labels}
}

const RiverBase=memo(function RiverBase({network,branch,scale}:{network:Waterways;branch:Branch;scale:number}){
  const other=network[branch==='main'?'han':'main']
  const current=network[branch]
  return <>
    <path d={other.path} stroke="#fffbdf" strokeWidth={5/scale}/>
    <path d={other.path} stroke="#7d4650" strokeWidth={2.6/scale}/>
    <path d={current.path} stroke="#fffde6" strokeWidth={6/scale}/>
    <path d={current.path} stroke="#056789" strokeWidth={3.5/scale}/>
  </>
})

function RiverMap({network,view,near,choose,travel}:{network:Waterways;view:View;near:boolean;choose:(id:Stop)=>void;travel:(branch:Branch,km:number)=>void}) {
  const parent=useRef<HTMLDivElement>(null)
  const sample=useRef<HTMLSpanElement>(null)
  const [screen,setScreen]=useState<Screen>({width:0,height:0,labelSize:14})
  const [failure,setFailure]=useState(false)
  const [retry,setRetry]=useState(0)
  const {point,path,station,branch}=view
  useLayoutEffect(()=>{
    const box=parent.current!
    const glyph=sample.current!
    const measure=()=>setScreen({width:box.clientWidth,height:box.clientHeight,labelSize:glyph.offsetWidth})
    const observer=new ResizeObserver(measure)
    observer.observe(box)
    observer.observe(glyph)
    measure()
    return ()=>observer.disconnect()
  },[])
  const frame=framing(screen,view,near)
  const {width,height,scale}=frame
  const {dots,labels}=layout(network,view,frame,near)
  const markerX=point.x*scale-frame.x,markerY=point.y*scale-frame.y
  const graphic={width:relief.width*scale,height:relief.height*scale,transform:'translate('+(-frame.x)+'px,'+(-frame.y)+'px)'}
  const move=(left:number,top:number)=>{
    if(!scale)return
    const target={x:(left+frame.x)/scale,y:(top+frame.y)/scale}
    const current=closestReach(path,target)
    const otherBranch=branch==='main'?'han':'main'
    const other=closestReach(network[otherBranch],target)
    if(Math.min(current.distance,other.distance)*scale>20)return
    if(other.distance+1/scale<current.distance)travel(otherBranch,other.km)
    else travel(branch,current.km)
  }
  return <div className="water-chart" ref={parent} role="group" aria-label="长江干流与汉江河道图" data-view={near?'close':'overview'}
    onClick={event=>{
      const box=parent.current!.getBoundingClientRect()
      if(!(event.target as Element).closest('button,a'))move(event.clientX-box.left,event.clientY-box.top)
    }}>
    <span ref={sample} className="water-size" aria-hidden="true">川</span>
    {!!width&&<><div className="water-projection" style={graphic} aria-hidden="true">
      <img key={retry} src={base+'explore-data/terrain/yangtze.webp'} width={relief.width} height={relief.height} alt="" draggable={false} onError={()=>setFailure(true)}/>
      <svg viewBox={'0 0 '+relief.width+' '+relief.height} fill="none" strokeLinejoin="round" strokeLinecap="round">
        <RiverBase network={network} branch={branch} scale={scale}/>
        {point.px>0&&<path d={path.path} stroke="#ffbb41" strokeWidth={2.7/scale} strokeDasharray={point.px+' '+(path.px+100)}/>}
      </svg>
    </div>
    {dots.map(dot=><span key={dot.id} className="water-dot" data-route={path.markers.some(m=>m.id===dot.id)} style={{left:dot.x,top:dot.y}}/>)}
    <div className="water-now" aria-hidden="true" style={{left:markerX,top:markerY}}/>
    {labels.map(s=>s&&<button key={s.id} className="water-label" aria-label={'沿河定位 · '+name(s.id)}
      aria-pressed={station.id===s.id} onClick={()=>choose(s.id)} style={{left:s.l,top:s.t,width:s.w,height:s.h}}>{name(s.id)}</button>)}
    {near&&<div className="water-inset" aria-hidden="true">
      <svg viewBox={'0 0 '+relief.width+' '+relief.height} fill="none">
        <path d={network.main.path} stroke="#d6f6ed" strokeWidth="38"/>
        <path d={network.han.path} stroke="#d6f6ed" strokeWidth="38"/>
        <rect x={frame.x/scale} y={frame.y/scale} width={width/scale} height={height/scale} fill="#fff5" stroke="#fff" strokeWidth="21"/>
        <circle cx={point.x} cy={point.y} r="82" fill="#ffbf49"/>
      </svg>
    </div>}
    {failure&&<button className="water-retry" onClick={()=>{setFailure(false);setRetry(v=>v+1)}}>地形底图未加载 · 重试</button>}</>}
  </div>
}

function FlowChallenge({network,locate,params,update}:StoryProps&{network:Waterways;locate:(from:Stop)=>void}){
  const {index,answers}=riverQuiz(params)
  const challenge=words.challenges[index]
  const from=challenge.from as Stop,to=challenge.to as Stop
  const path=downstream(network,from,to)
  const selection=answers[index]===undefined?undefined:answers[index]==='y'
  const correct=selection===!!path
  const last=index===words.challenges.length-1
  return <section className="water-challenge" aria-label="判断上下游">
    <div>
      <div className="water-review" role="group" aria-label="回看水路推演">
        <span>水路推演</span>
        {words.challenges.map((q,i)=>{
          const answered=i<answers.length
          const ok=answered&&!!downstream(network,q.from as Stop,q.to as Stop)===(answers[i]==='y')
          return <button key={i} disabled={i>answers.length} aria-current={index===i?'step':undefined}
            aria-label={'第 '+(i+1)+' 题 · '+(answered?ok?'答对':'再想想':'未作答')} onClick={()=>update({question:i+1})}>
            {i+1}{answered&&(ok?' ✓':' ×')}
          </button>
        })}
      </div>
      <h2>从{name(from)}顺流而下，<br/>会经过{name(to)}吗？</h2>
      <p>只沿图中的河道走，先不考虑引水、蒸发和潮水倒灌。</p>
      <div className="water-choices">{[true,false].map(v=><button key={String(v)} aria-pressed={selection===v}
        onClick={()=>update({question:index+1,answers:answers.slice(0,index)+(v?'y':'n')+answers.slice(index+1)})}>{selection===v&&<Check size={16}/>}{v?'会经过':'不会经过'}</button>)}</div>
    </div>
    <div className="water-answer" role="status">
      {selection===undefined?<><h3>先猜一猜</h3><p>试着找出两条河的交点。交点的上游，一条支流里的水能不能流进另一条？</p></>:<>
        <h3>{correct?'答对了，':'再看一次水路，'}{path?'能顺流抵达':'顺流到不了'}</h3>
        <p>{challenge.why}</p>
        {path&&<p className="water-stations">{shortNames(path.markers)} · 约 {number(path.km)} 公里</p>}
      </>}
      <button className="water-go-to" onClick={()=>locate(from)}>回到{name(from)}看水路 <ArrowUpRight size={15}/></button>
      {selection!==undefined&&<button className="water-next" onClick={()=>update(last?{question:null,answers:null}:{question:index+2})}>
        {last?'重新推演':'下一条水路'} <ArrowRight size={15}/></button>}
    </div>
  </section>
}

function Journey({network,params,update}:StoryProps&{network:Waterways}){
  const view=resolveView(network,params)
  const {path,branch,index,station,point,km}=view
  const previous=path.markers[index-1],next=path.markers[index+1]
  const text=stations[station.id]
  const [playing,setPlaying]=useState(false)
  const [narrow,setNarrow]=useState(()=>matchMedia('(max-width:620px)').matches)
  const near=params.get('view')==='close'||(params.get('view')!=='all'&&narrow)
  const stage=useRef<HTMLDivElement>(null)
  const isHere=km===station.km
  useEffect(()=>{
    const q=matchMedia('(max-width:620px)')
    const match=()=>setNarrow(q.matches)
    q.addEventListener('change',match)
    return ()=>q.removeEventListener('change',match)
  },[])
  function choose(id:Stop,force?:Branch){
    const route=force??(path.markers.some(m=>m.id===id)?branch:branch==='main'?'han':'main')
    setPlaying(false)
    update({route,stop:id,km:null})
  }
  function travel(route:Branch,offset:number){
    setPlaying(false)
    const target=network[route]
    const at=target.markers.find(m=>Math.abs(m.km-offset)<.51)
    if(at)choose(at.id,route)
    else update({route,stop:null,km:Math.round(offset)})
  }

  const currentView=useRef(view)
  currentView.current=view
  useEffect(()=>{
    if(!playing)return
    // The animation is a guided tour. Pause at each observation point,
    // including on short reaches. Never race ahead while the tab is hidden.
    let frame=0,timer=0,last=performance.now()
    const wait=(delay:number)=>{
      timer=window.setTimeout(()=>{
        last=performance.now()
        frame=requestAnimationFrame(tick)
      },delay)
    }
    const tick=(now:number)=>{
      if(now-last>=42){
        const current=currentView.current
        const end=current.path.markers[current.index+1]
        if(!end){setPlaying(false);return}
        const step=Math.max(1,Math.round(Math.min(90,now-last)*Math.min(0.22,(end.km-current.station.km)/2200)))
        if(current.km+step>=end.km){
          update({route:current.branch,stop:end.id,km:null})
          if(end.km===current.path.total){setPlaying(false);return}
          wait(4200)
          return
        }else update({route:current.branch,stop:null,km:Math.floor(current.km)+step})
        last=now
      }
      frame=requestAnimationFrame(tick)
    }
    const stop=()=>{clearTimeout(timer);cancelAnimationFrame(frame)}
    if(currentView.current.km===0)wait(850)
    else frame=requestAnimationFrame(tick)
    const unwatch=watchPlayback(stage.current,()=>{stop();setPlaying(false)})
    return ()=>{stop();unwatch()}
  },[playing,update])
  const currentMap=base+'#lng='+point.lon.toFixed(5)+'&lat='+point.lat.toFixed(5)+'&z=7.2&layers=terrain,rivers,lakes,cities,provinces,borders&basemap=natural'
  const gap=next?surfaceDistance(station,next):0
  const steps=path.markers
  function switchRiver(route:Branch){
    // Below Wuhan, keep the same physical point on screen when switching headwaters.
    const joint=path.markers.find(p=>p.id==='wuhan')!
    const to=network[route].markers.find(p=>p.id==='wuhan')!
    if(km>=joint.km){
      if(isHere)choose(station.id,route)
      else travel(route,to.km+km-joint.km)
    }else choose(network[route].markers[0].id,route)
  }
  return <div className="water-story">
    <section className="water-stage" aria-label="沿江旅行" ref={stage}>
      <div className="water-top">
        <div role="group" aria-label="选择出发河道" className="water-routes">
          <button aria-pressed={branch==='main'} onClick={()=>switchRiver('main')}>长江干流<span> · 沱沱河至长江口</span></button>
          <button aria-pressed={branch==='han'} onClick={()=>switchRiver('han')}>汉江<span> · 汉中至长江口</span></button>
        </div>
        <button className="water-zoom" aria-pressed={near} onClick={()=>update({view:near?'all':'close'})}>
          {near?<Map size={16}/>:<LocateFixed size={16}/>}{near?'看全程':'跟随水滴'}
        </button>
      </div>
      <RiverMap network={network} view={view} near={near} choose={choose} travel={travel}/>
      <div className="water-caption">
        <span><i/>已走过<i/>前方河道<i/>另一条来水</span>
        <span>上北下南 · <a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap 贡献者</a> · Mapzen / Natural Earth</span>
      </div>
      <div className="water-controls">
        <button className="water-play" aria-label={playing?'暂停沿河播放':next?'沿河播放':'重新沿河播放'} onClick={()=>{
          if(!next)choose(steps[0].id)
          setPlaying(!playing)
        }}>{playing?<Pause size={17}/>:next?<Play size={17}/>:<RotateCcw size={17}/>}<span>{playing?'暂停':next?'播放':'重播'}</span></button>
        <div className="water-track">
          <div><strong>{number(km)} <small>/ {number(path.total)} 公里</small></strong><span>{next?'距'+name(next.id)+'约 '+number(next.km-km)+' 公里':'已抵达东海'}</span></div>
          <div className="water-slider" style={{'--progress':km/path.total*100+'%'} as CSSProperties}>
            <div>{steps.map(s=><i key={s.id} style={{left:s.km/path.total*100+'%'}}/>)}</div>
            <input aria-label="沿河移动水滴" type="range" min={0} max={Math.round(path.total)} step={1} value={Math.round(km)}
             aria-valuetext={'从'+name(steps[0].id)+'出发，已走过约'+number(km)+'公里'} onChange={e=>travel(branch,Number(e.target.value))}/>
          </div>
        </div>
        <div className="water-step">
          <button aria-label="上一站" disabled={!previous&&isHere} onClick={()=>choose(isHere?previous.id:station.id)}><ArrowLeft size={17}/></button>
          <label><select aria-label="跳到沿江地点" value={station.id} onChange={e=>choose(e.target.value as Stop)}>
            {steps.map((s,i)=><option key={s.id} value={s.id}>{i+1} · {name(s.id)}</option>)}
          </select><ChevronDown size={14}/></label>
          <button aria-label="下一站" disabled={!next} onClick={()=>choose(next.id)}><ArrowRight size={17}/></button>
        </div>
      </div>
      <div className="water-notes">
        <article aria-live="polite" aria-atomic="true">
          <p className="water-kicker">{String(index+1).padStart(2,'0')}　{name(station.id)} · {text.area}</p>
          <h2>{text.title}</h2><p>{text.text}</p>
          {station.id==='hanzhong'&&<a className="water-go-to" href={storyPath('qinling')}>回到秦岭的分水岭 <ArrowUpRight size={16}/></a>}
        </article>
        <aside>
          {next?<><div className="water-distance">{name(station.id)} <ArrowRight size={15}/> {name(next.id)}</div>
            <div className="water-metrics"><span>沿河约 <b>{number(next.km-station.km)}</b> 公里</span><span>直线约 <b>{number(gap)}</b> 公里</span></div>
          </>:<><div className="water-distance">长江口 · 抵达东海</div>
            <button className="water-go-to" onClick={()=>choose(branch==='main'?'hanzhong':'tuotuo')}>换从{branch==='main'?'汉中':'沱沱河'}出发 <ArrowRight size={15}/></button></>}
          <a href={currentMap} className="water-go-to">在完整地图看水滴位置 <ArrowUpRight size={16}/></a>
        </aside>
      </div>
    </section>
    <FlowChallenge network={network} params={params} update={update} locate={id=>{choose(id);stage.current?.scrollIntoView({block:'start'})}}/>
    <details className="water-sources">
      <summary>河道、里程与资料来源</summary>
      <h3>为什么这里的里程比 6,300 公里短？</h3>
      <p>通常所说的长江全长约 6,300 公里。图上的观察线从沱沱河已有连续记录的一处河段起算，经过金沙江、宜宾、武汉，在河口择一条水道伸入东海。起止点、分汊处选择哪条水道、记录多细，都会影响量出的长度。</p>
      <p>从沱沱河观察点到图中终点，沿河约 {number(network.main.total)} 公里。从汉中出发则约 {number(network.han.total)} 公里。河道里程按简化前相邻节点间的球面距离累加，直线距离取两站间较短的大圆弧长。播放时长为演示节奏，不能用来估算水流速度、实际漂流时间或通航条件。</p>
      <p>河道采用 2026 年 11 月 30 日的 OpenStreetMap 数据。在水库和大坝附近，观察线沿数据中相连的河段或人工水道通过。图中仅画出两条选定水路。底图按墨卡托投影绘制，高程阴影来自 Mapzen / Tilezen，海岸与湖泊采用 Natural Earth 概化数据。</p>
      <div>
        <a href={base+'explore-data/yangtze/reaches.geojson'} download>下载观察线 · GeoJSON（ODbL 1.0）</a>
        <a href={base+'explore-data/yangtze/sources.json'} target="_blank" rel="noreferrer">数据处理与校验记录</a>
        {words.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a>)}
      </div>
    </details>
  </div>
}

export default function Yangtze(props:StoryProps){
  const result=useLocalJson<Reaches>('explore-data/yangtze/reaches.geojson')
  const network=useMemo(()=>result.data&&waterways(result.data),[result.data])
  if(result.error)return <div className="story-wait water-error" role="alert">河道资料暂未加载。<button onClick={result.retry}>重新加载</button></div>
  if(!network)return <p className="story-wait" role="status"><Waves size={17}/> 正在展开长江水路…</p>
  return <Journey {...props} network={network}/>
}
