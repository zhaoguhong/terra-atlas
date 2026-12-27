import {useRef} from 'react'
import {ArrowLeftRight, ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, MapPin, Mountain, Shuffle} from 'lucide-react'
import text from '../../data/reading/explore/provinces.json'
import type {StoryProps} from './types'
import {caption, levels, locate, read, sample, type Controls, type Region} from './provinces/model'
import Profile from './provinces/Profile'
import Relief from './provinces/Relief'
import './provinces/provinces.css'

const base=import.meta.env.BASE_URL
const count=text.order.length
function Links({region}:{region:Region}) {
  return <div className="pr-links">
    <a href={base+'topics/china-provinces/#'+region.chapter}><BookOpen size={15}/>读{region.name}小传</a>
    <a href={base+'#topic=china-provinces&place='+region.id+'&layers=terrain,provinces,rivers,lakes,cities'}><MapPin size={15}/>在完整地图上看</a>
  </div>
}

function Switch({view,update}:Controls) {
  return <button className="pr-switch" aria-pressed={view.active} onClick={()=>update({profile:view.active?0:1})}>
    <Mountain size={16}/>{view.active?'收起地形剖面':'看沿线海拔'}
  </button>
}

function Quiz({view,update,next,compare,top}:Controls&{next:()=>void;compare:()=>void;top:()=>void}) {
  const {region,active,hint,shown,at,choices,picked}=view
  const labels=shown?3:hint
  return <section className="pr-quiz" aria-label="辨认省区">
    <div className="pr-question">
      <small>{shown?text.groups[region.group]:'观察地势'}</small>
      <h2>{shown?region.name:region.question}</h2>
    </div>
    <div className="pr-figure">
      <Relief region={region} hint={labels} at={at} active={active} update={update}/>
      <div className="pr-tools"><Switch {...{view,update}}/><span>{active?'沿虚线或剖面拖动红点':'北向上 · 海拔由绿到褐、灰白'}</span></div>
      {active && <Profile region={region} max={levels([region])} at={at} hint={labels} update={update}/>}
    </div>
    <div className="pr-answer">
      {shown?<div className="pr-result" aria-live="polite">
        {picked===region && <strong><Check size={17}/>认出来了</strong>}
        <p>{caption(region)}</p>
        <p>{region.water}{region.where}</p>
        <Links region={region}/>
        <div className="pr-actions">
          <button className="pr-primary" onClick={next}>下一幅<ArrowRight size={16}/></button>
          <button onClick={compare}><ArrowLeftRight size={15}/>和{picked&&picked!==region?picked.name:choices.find(c=>c.id===region.choices[0])!.name}对照</button>
        </div>
      </div>:<>
        <div className="pr-clues" aria-live="polite">
          {hint>=1 && <p><strong>山水</strong>{region.water}</p>}
          {hint>=2 && <p><strong>方位</strong>{region.where}</p>}
          <div>
            <button onClick={()=>update({hint:hint<2?hint+1:null})}>
              {hint===2?'收起提示':hint===0?'提示一 · 看山河':'提示二 · 看周边'}<ChevronRight size={15}/>
            </button>
            {hint>0 && <span>图上已标出{region.marks.slice(0,hint).join('、')}</span>}
          </div>
        </div>
        <div role="group" className="pr-choices" aria-label="你觉得这是哪里">
          {choices.map(item=><button key={item.id} aria-pressed={picked===item}
            onClick={()=>{update({pick:item.id});if(item===region)top()}}>{item.name}</button>)}
        </div>
        {picked && <p className="pr-contrast" role="status">你选了{picked.name}，和图中地形有些不同。{caption(picked)}</p>}
        <div className="pr-actions">
          <button onClick={()=>{update({show:1});top()}}>直接看答案<ChevronRight size={16}/></button>
          {picked && <button onClick={compare}><ArrowLeftRight size={15}/>把两幅图放一起</button>}
        </div>
      </>}
    </div>
  </section>
}

function Picker({label,value,change}:{label:string;value:Region;change:(r:Region)=>void}) {
  return <select aria-label={label} value={value.id} onChange={event=>change(text.items.find(r=>r.id===event.target.value)!)}>
    {text.groups.map((g,i)=><optgroup key={g} label={g}>
      {text.items.filter(r=>r.group===i).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    </optgroup>)}
  </select>
}

function Compare({view,update}:Controls) {
  const {first,other,match,at,active}=view
  const regions=[first,other]
  const max=levels(regions)
  function choose(a:Region,b:Region) {
    update({a:a.id,b:b.id,at:null})
  }
  return <section className="pr-compare" aria-label="两地对照">
    <div role="group" aria-label="选一对地形" className="pr-pairs">
      {text.pairs.map(p=><button key={p.name} aria-pressed={p===match}
        onClick={()=>update({a:p.ids[0],b:p.ids[1],at:null})}>{p.name}</button>)}
    </div>
    <div className="pr-pickers">
      <Picker label="第一处省区" value={first} change={item=>choose(item,item===other?first:other)}/>
      <button aria-label="互换两地" onClick={()=>update({a:other.id,b:first.id})}><ArrowLeftRight size={18}/></button>
      <Picker label="第二处省区" value={other} change={item=>choose(item===first?other:first,item)}/>
    </div>
    <div className="pr-compare-tools">
      <Switch {...{view,update}}/>
      <span>{active?'拖动图中虚线或剖面，同步查看两条线走到相同比例时的海拔。两图纵轴相同，横向距离不同。':'两幅图用同一套海拔颜色，地图比例尺各不相同。'}</span>
    </div>
    {active && <div className="pr-readout" aria-hidden="true">{regions.map(item=>{
      const h=locate(sample(item),at).height
      return <span key={item.id}>{item.name}<b>{h===null?'无读数':'约 '+h+' 米'}</b></span>
    })}</div>}
    <div className="pr-duo">
      {regions.map(item=><article key={item.id} aria-label={item.name}>
        <h3>{item.name}</h3>
        <Relief region={item} at={at} hint={3} active={active} update={update}/>
        {active && <Profile region={item} at={at} hint={3} max={max} update={update}/>}
        <p>{caption(item)}</p>
        <Links region={item}/>
      </article>)}
    </div>
    {match && <p className="pr-match">{match.text}</p>}
  </section>
}

function Notes({view}:{view:ReturnType<typeof read>}) {
  const current=view.pair?[view.first,view.other]:view.shown?[view.region]:[]
  const sources=[...current.map(r=>r.ref),0,...text.sources.slice(41).map((_,i)=>i+41)]
  return <aside className="pr-notes">
    <p>地形 · Mapzen / Tilezen　河湖与参考范围 · Natural Earth　局部近岸水面 · ESA WorldCover 2021</p>
    <details>
      <summary>图幅范围、剖面读数与资料来源</summary>
      <p>{text.scope}</p><p>{text.methods}</p><p>{text.coasts}</p><p>{text.credits}</p>
      <ul>{sources.map(i=><li key={i}><a href={text.sources[i].url} target="_blank" rel="noreferrer">{text.sources[i].title} ↗</a></li>)}</ul>
      <a href={base+'topics/china-provinces/'}>查阅《中国34个省级行政区》及完整参考资料</a>
    </details>
  </aside>
}

export default function Provinces({params,update}:StoryProps) {
  const view=read(params)
  const {round,region,pair,picked}=view
  const start=useRef<HTMLElement>(null)
  function top(){start.current?.scrollIntoView({block:'start',behavior:'auto'})}
  function go(position:number) {
    update({round:((position+count-1)%count)+1,pick:null,hint:null,show:null,at:null,a:null,b:null})
    top()
  }
  function compare() {
    update({mode:'pair',a:region.id,b:picked&&picked!==region?picked.id:region.choices[0],show:1,profile:null,at:null})
    top()
  }
  return <div className="pr-story">
    <nav className="pr-nav" aria-label="省区探索方式" ref={start}>
      <button aria-pressed={!pair} onClick={()=>{if(pair) update({mode:null,profile:null,at:null})}}>看地形辨省区</button>
      <button aria-pressed={pair} onClick={()=>{if(!pair) update({mode:'pair',profile:null,at:null})}}>两地对照</button>
      {!pair && <div className="pr-progress">
        <button aria-label="上一幅地形图" onClick={()=>go(round-1)}><ChevronLeft size={17}/></button>
        <span>{round} / {count}</span>
        <button aria-label="下一幅地形图" onClick={()=>go(round+1)}><ChevronRight size={17}/></button>
        <button aria-label="随机换一幅" onClick={()=>go(round+1+Math.floor(Math.random()*(count-1)))}><Shuffle size={16}/></button>
      </div>}
    </nav>
    {pair?<Compare {...{view,update}}/>:<Quiz {...{view,update,top}} next={()=>go(round+1)} compare={compare}/>}
    <Notes view={view}/>
  </div>
}
