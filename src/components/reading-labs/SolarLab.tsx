import {ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react'
import article from '../../../data/reading/explore/solar-lab.json'
import {useLabState} from '../../lib/lab-state'
import {angle,clockStart,dateKeys,equation,hm,latName,local,lonName,measure,pairs,sampleLatitudes,
  shadowStart,span,validClock,validShadow,year,type PlaceTime,type Reading} from './SolarLabModel'
import './SolarLab.css'

type Kind='noon-shadow'|'solar-clock'
type Choose=(v:number)=>void
const positions=year.filter(d=>d.event)
const percent=(v:number)=>v*100+'%'

function Heading({title,reset}:{title:string;reset:()=>void}){
  return <div className="slab-heading">
    <h3>{title}</h3>
    <button aria-label="恢复初始设置" onClick={reset}><RotateCcw size={16}/></button>
  </div>
}

function Notes({clock=false}:{clock?:boolean}){
  const paragraphs=clock?[article.clockModel,article.clockLimits,article.noon]:[article.shadowModel,article.calendar,article.shadowLimits]
  const sources=article.sources.filter((_,i)=>clock?i===0||i===2||i>=6:i<6)
  return <details className="slab-notes">
    <summary>{clock?'两种太阳时的算法和资料来源':'影长的算法、适用范围和资料来源'}</summary>
    {paragraphs.map(p=><p key={p}>{p}</p>)}
    <ul>{sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
  </details>
}

function Calendar({day,choose,clock=false}:{day:number;choose:Choose;clock?:boolean}){
  const date=year[day-1]
  const zone=clock?'北京时间':'世界时'
  return <div className="slab-step">
    <button aria-label="前一天" disabled={day===1} onClick={()=>choose(day-1)}><ChevronLeft size={17}/></button>
    <label>
      <span>2025 年 <b>{date.name}</b>{!clock&&date.event&&' · '+date.event.name}</span>
      <input type="range" aria-label="选择日期" min={1} max={365} value={day} aria-valuetext={zone+' '+date.name}
        onChange={e=>choose(Number(e.target.value))}/>
    </label>
    <button aria-label="后一天" disabled={day===365} onClick={()=>choose(day+1)}><ChevronRight size={17}/></button>
  </div>
}

// A north–south cross section with a constant 80 units per metre in both
// directions. Truncate the ray itself at the edge when the tip lies beyond it.
function ShadowDrawing({q}:{q:Reading}){
  const d=q.difference*Math.PI/180
  const sunX=250-186*Math.sin(d),sunY=216-186*Math.cos(d)
  const visible=q.size!==null
  const span=Math.min(3,q.size??0)
  const x=250+q.sign*span*80
  const y=q.size&&q.size>3?136+80*span/q.size:216
  return <div className={'slab-sky'+(!q.visible?' slab-dim':'')} role="img"
    aria-label={'朝西看，左边是南，右边是北。太阳高度 '+angle(q.height)+'，'+q.direction+'，'+q.word}>
    <svg viewBox="0 0 500 236" aria-hidden="true">
      <path className="slab-arc" d="M64 216A186 186 0 0 1 436 216M250 30V216"/>
      {visible&&<path className="slab-light" d={'M'+(250-310*Math.sin(d))+' '+(136-310*Math.cos(d))+'L'+x+' '+y}/>}
      {(visible||q.horizon)&&<>
        <path className="slab-sight" d={'M250 216L'+sunX+' '+sunY}/>
        <circle className="slab-glow" cx={sunX} cy={sunY} r="24"/>
        <circle className="slab-sun" cx={sunX} cy={sunY} r="14"/>
      </>}
      <path className="slab-ground" d="M0 216H500V236H0Z"/>
      {Array.from({length:13},(_,n)=><path key={n} className="slab-tick" d={'M'+(10+n*40)+' 216v'+(n%2===0?'16':'8')}/>)}
      <path className="slab-rod" d="M250 136V216"/>
      <circle className="slab-tip" cx="250" cy="136" r="4"/>
      {visible&&<>
        <path className="slab-shadow" d={'M250 216H'+x}/>
        {(q.size??0)>3?<path className="slab-over" d={'M'+x+' 216l'+(-11*q.sign)+' -8v16Z'}/>:
          <circle className="slab-tip" cx={x} cy="216" r="4"/>}
      </>}
    </svg>
    <div className="slab-scale" aria-hidden="true">
      {['南','2 米','1 米','杆脚','1 米','2 米','北'].map((label,n)=>
        <span key={n} style={{left:percent(.02+n*.16)}}>{label}</span>)}
    </div>
    {!visible&&<span className="slab-dusk">{q.horizon?'太阳中心正好在地平线上':'正午太阳仍在地平线下'}</span>}
  </div>
}

function NoonShadow(){
  const [{lat,day},set]=useLabState('noon-shadow',shadowStart,validShadow)
  const q=measure({lat,day})
  const text=q.horizon?article.horizon:!q.visible?article.polar:q.zenith?article.zenith:q.sign>0?article.north:article.south
  const location=sampleLatitudes.find(p=>p.lat===lat)
  return <section className="slab-lab slab-noon" aria-label={article.shadowTitle}>
    <Heading title={article.shadowTitle} reset={()=>set(shadowStart)}/>
    <p>{article.shadowLead}</p>
    <div className="slab-choices" role="group" aria-label="观察地点">
      {sampleLatitudes.map(s=><button key={s.lat} aria-pressed={lat===s.lat} onClick={()=>set({lat:s.lat,day})}>{s.name}</button>)}
    </div>
    <div className="slab-lat">
      <label>
        <span>{location&&lat!==0?location.name+' · ':''}{latName(lat/100)}</span>
        <input type="range" min={-8900} max={8900} value={lat} aria-label="直杆所在纬度" aria-valuetext={latName(lat/100)}
          onChange={e=>set({lat:Number(e.target.value),day})}/>
      </label>
      <button disabled={!lat} onClick={()=>set({lat:-lat,day})}>{lat===0?'赤道':lat>0?'换到南半球':'换到北半球'}</button>
    </div>
    <div className="slab-setup">
      <div>
        <ShadowDrawing q={q}/>
        <div className="slab-caption">南北剖面 · 杆高 1 米{q.size!==null&&(q.size>3?' · 影尖在图外':q.zenith?' · 影尖落在杆脚':' · 橙线经过杆顶，落到影尖')}</div>
      </div>
      <div className="slab-result" role="status">
        <strong>{q.direction}</strong>
        <b>{q.word}</b>
        <span>太阳高度 {angle(q.height)}</span>
        <span>直射点 · {latName(q.declination)}</span>
      </div>
    </div>
    <Calendar day={day} choose={d=>set({lat,day:d})}/>
    <div className="slab-days" role="group" aria-label="比较四个节气的正午影长">
      {positions.map(d=>{
        const item=measure({lat,day:d.day})
        return <button key={d.day} aria-pressed={day===d.day} onClick={()=>set({lat,day:d.day})}>
          <span>{d.event!.name}</span><b>{item.word}</b><span>{item.direction}</span>
        </button>
      })}
    </div>
    <div className="slab-caption">节气按世界时标注，日期可能与北京时间差一天。</div>
    <div className="slab-insight">{text}</div>
    <Notes/>
  </section>
}

// The two clocks share a static face. Only the hands move while dragging.
const ticks=['','']
for(let k=0;k<60;k++){
  const t=k*Math.PI/30
  const point=(r:number)=>(Math.sin(t)*r).toFixed(2)+','+(-Math.cos(t)*r).toFixed(2)
  const major=k%5===0
  ticks[major?1:0]+='M'+point(55)+'L'+point(major?49:52)
}
const face=<>
  <circle className="slab-face" r="58"/>
  {ticks.map((d,i)=><path key={i} className="slab-dial-tick" strokeWidth={i+1} d={d}/>)}
  {[12,3,6,9].map((v,i)=><text key={v} y={-40*Math.cos(i*Math.PI/2)+4} x={40*Math.sin(i*Math.PI/2)}>{v}</text>)}
</>

function Dial({time}:{time:PlaceTime}){
  const minutes=time.total/60
  return <svg className="slab-dial" viewBox="-62 -62 124 124" aria-hidden="true">
    {face}
    <path className="slab-hour" transform={'rotate('+minutes/2+')'} d="M0 4V-28"/>
    <path className="slab-minute" transform={'rotate('+minutes*6+')'} d="M0 6V-43"/>
    <circle className="slab-axle" r="3.6"/>
  </svg>
}

function ClockCard({time,label,change,minute,move}:{time:PlaceTime;label:string;change:Choose;minute:number;move:Choose}){
  const city=time.city||label+'地'
  return <div className="slab-watch">
    <label>
      <span><b>{city}</b> {lonName(time.lon)}</span>
      <input type="range" min={7000} max={14000} value={time.lon} aria-label={label+'地经度'}
        aria-valuetext={lonName(time.lon)} onChange={e=>change(Number(e.target.value))}/>
    </label>
    <div className="slab-hand">
      <Dial time={time}/>
      <div className="slab-digital">
        <span>地方平太阳时</span>
        <b>{time.time}</b>
        <span>{time.date}</span>
      </div>
    </div>
    <button className="slab-noon-at" aria-pressed={minute===time.noon}
      aria-label={'把北京时间调到'+city+'的太阳正午 '+hm(time.noon)} onClick={()=>move(time.noon)}>
      <span>太阳正午</span><b>{hm(time.noon)}</b>
    </button>
  </div>
}

function SolarClock(){
  const [state,set]=useLabState('solar-clock',clockStart,validClock)
  const {a,b,minute,day}=state
  const first=local(a,day,minute),second=local(b,day,minute)
  const ahead=first.seconds>second.seconds?first:second
  const diff=Math.abs(first.seconds-second.seconds)
  const move=(m:number)=>set({...state,minute:m})
  const changeDay=(d:number)=>set({...state,day:d})
  const eq=equation(day,minute)
  return <section className="slab-lab" aria-label={article.clockTitle}>
    <Heading title={article.clockTitle} reset={()=>set(clockStart)}/>
    <p>{article.clockLead}</p>
    <div className="slab-pairs" role="group" aria-label="比较两地经度">
      {pairs.map(p=><button key={p.a} aria-pressed={a===p.a&&b===p.b} onClick={()=>set({...state,a:p.a,b:p.b})}>{p.name}</button>)}
    </div>
    <div className="slab-time">
      <button aria-label="北京时间调到零点" onClick={()=>move(0)}>零点</button>
      <label>
        <span>北京时间 <b>{hm(minute)}</b></span>
        <input type="range" min={0} max={1439} value={minute} aria-label="北京时间" aria-valuetext={hm(minute)}
          onChange={e=>move(Number(e.target.value))}/>
      </label>
      <button aria-label="北京时间调到十二点" onClick={()=>move(720)}>12 点</button>
    </div>
    <div className="slab-two">
      <ClockCard label="甲" time={first} change={v=>set({...state,a:v})} minute={minute} move={move}/>
      <ClockCard label="乙" time={second} change={v=>set({...state,b:v})} minute={minute} move={move}/>
    </div>
    <div className="slab-gap" role="status">
      <span className="sr-only">甲地{first.date} {first.time}，乙地{second.date} {second.time}。</span>
      {diff?<>{ahead.city||lonName(ahead.lon)}的地方平太阳时快 <b>{span(diff)}</b></>:'同一条经线，两只钟的读数相同。'}
    </div>
    <div className="slab-caption">太阳正午用北京时间标出。点选时刻，把两只钟一起拨到那一刻。</div>
    <Calendar clock day={day} choose={changeDay}/>
    <div className="slab-pairs" role="group" aria-label="同一经线在不同日期的太阳正午">
      {dateKeys.map(d=><button key={d} aria-pressed={day===d} onClick={()=>changeDay(d)}>{year[d-1].name}</button>)}
    </div>
    <div className="slab-insight">
      <b>此刻的均时差约为 {Math.abs(eq)<.05?'0':(eq>0?'+':'−')+Math.abs(eq).toFixed(1)} 分钟。</b>
      {article.equation}
    </div>
    <Notes clock/>
  </section>
}

export default function SolarLab({kind}:{kind:Kind}){
  return kind==='noon-shadow'?<NoonShadow/>:<SolarClock/>
}
