import {useId,type MouseEvent} from 'react'
import {ArrowLeftRight} from 'lucide-react'
import data from '../../../data/reading/explore/japan-arc.json'
import {useLabState} from '../../lib/lab-state'
import {sites,epicentre,initial,valid,height,width,closest,type Site} from './JapanArcModel'
import './JapanArc.css'

const pairs=[[2,1,'八甲田与岩木'],[6,8,'岩手与鸟海'],[12,epicentre,'藏王与震中']] as const

function MapView({a,b,pick}:{a:Site;b:Site;pick:(i:number)=>void}){
  function choose(e:MouseEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect()
    const px=(e.clientX-box.left)*width/box.width,py=(e.clientY-box.top)*height/box.height
    const next=closest(px,py)
    if(Math.hypot(next.x-px,next.y-py)*box.width/width<=24)pick(next.index)
  }
  const line='M'+a.x+' '+a.row+'H'+a.end
  return <div className="ja-geo">
    <div className="ja-map" onClick={choose} aria-hidden="true">
      <div style={{paddingTop:100*height/width+'%'}}/>
      <img src={'data:image/png;base64,'+data.relief} alt="" draggable={false}/>
      <svg viewBox={'0 0 '+width+' '+height}>
        <path d={line} stroke="#233437" strokeWidth="5"/>
        <path d={line} stroke="#fff" strokeWidth="2.5"/>
        <circle cx={a.end} cy={a.row} r="6" stroke="#fff" strokeWidth="3" fill="#102641"/>
        {sites.map(s=><path key={s.index} transform={'translate('+s.x+' '+s.y+')'}
          fill={s.index===epicentre?'#381648':'#a53218'} stroke="#fff" strokeWidth="1.4"
          d={s.index===epicentre?'M0 -10 8 0 0 10 -8 0Z':'M0 -8 7 5 -7 5Z'}/>)}
        <g fill="none" strokeWidth="3.5">
          {a!==b&&<rect x={b.x-11} y={b.y-11} width="22" height="22" stroke="#553507"/>}
          <circle cx={a.x} cy={a.y} r="12" stroke="#063d53"/>
        </g>
        <g fill="none" strokeWidth="3">
          {a!==b&&<rect x={b.x-14} y={b.y-14} width="28" height="28" stroke="#ffdf80"/>}
          <circle cx={a.x} cy={a.y} r="15" stroke="#90fbff"/>
        </g>
      </svg>
      <span>日本海</span><span>太平洋</span><span>日本海沟</span>
    </div>
    <div className="ja-key"><span>▲ 活火山</span><span>◆ 2011 年震中</span><span>● 沟底样点</span></div>
  </div>
}

function Value({site,choose,other=false}:{site:Site;choose:(i:number)=>void;other?:boolean}){
  return <div className="ja-value">
    <label>
      <span><i aria-hidden="true"/>{other?'对照':'测点'}</span>
      <select value={site.index} onChange={e=>choose(+e.target.value)}>
        {sites.map(s=><option value={s.index} key={s.index}>{s.name}</option>)}
      </select>
    </label>
    <div className="ja-metric">
      <span>北纬 {site.lat.toFixed(2)}°</span>
      <strong>约 {site.km} 千米</strong>
    </div>
    <div className="ja-bar" aria-hidden="true"><i style={{width:site.km/4+'%'}}/></div>
  </div>
}

function Difference({a,b}:{a:Site;b:Site}){
  const gap=Math.abs(a.km-b.km)
  if(a===b)return <>两次量的是同一个点。换个测点，保留这一处作对照。</>
  const first=a.km<b.km?a:b
  return <>
    {a.row===b.row?'两次量到了同一个沟底格。':'两次分别沿各自的纬线向东量。'}
    {gap===0?'取整后，两处的读数相同。':<><b>{first.name}</b>更近，图中两处读数相差 <b>{gap} 千米</b>。</>}
  </>
}

export default function JapanArc(){
  const id=useId()
  const [state,set]=useLabState('japan-arc',initial,valid)
  const {point,other}=state
  const a=sites[point],b=sites[other]
  const pick=(point:number)=>set({...state,point})
  return <section className="ja-lab" aria-labelledby={id}>
    <h3 id={id}>{data.title}</h3>
    <p>{data.intro}</p>
    <div role="group" aria-label="两地对照" className="ja-pairs">
      {pairs.map(([i,j,text])=><button key={i} aria-pressed={i===point&&j===other}
        onClick={()=>set({point:i,other:j})}>{text}</button>)}
    </div>
    <div className="ja-stage">
      <MapView a={a} b={b} pick={pick}/>
      <div className="ja-side">
        <Value site={a} choose={pick}/>
        <Value site={b} other choose={other=>set({...state,other})}/>
        <button onClick={()=>set({point:other,other:point})}><ArrowLeftRight size={16}/>交换两地</button>
      </div>
    </div>
    <div role="status" aria-atomic="true" className="ja-answer">
      <Difference a={a} b={b}/>
    </div>
    <details>
      <summary>沟底样点在哪里？</summary>
      <div>沿图中白线，从东经 {a.lon.toFixed(2)}° 量到东经 {data.sites[point].trench[0].toFixed(2)}°，沟底水深约 {a.depth} 米。</div>
      {data.method.map(text=><p key={text}>{text}</p>)}
      <div>山河图依据以下资料换算坐标、制图和测距。</div>
      {data.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}
    </details>
  </section>
}
