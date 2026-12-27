import {memo, useLayoutEffect, useRef, useState} from 'react'
import {Anchor,ArrowRight,ArrowUpRight,BookOpen,Minus,Plus,Ship,Timer} from 'lucide-react'
import text from '../../data/reading/explore/passage.json'
import provenance from '../../data/reading/explore/passage-sources.json'
import type {StoryProps} from './types'
import {days, miles, parse, unit, type Port, type Site} from './passage/model'
import {Voyage} from './passage/Voyage'
import {CloseUp} from './passage/Charts'
import './passage/passage.css'
import './passage/maps.css'

const base = import.meta.env.BASE_URL
const maxDelta = Math.max(...text.ports.map(p=>p.cape-p.suez))
const nearby = [
  {name:'苏伊士运河',href:'#lng=32.38&lat=30.63&z=7.3&view=world&layers=terrain,rivers,lakes,borders&place=suez-canal'},
  {name:'直布罗陀海峡',href:'#lng=-5.62&lat=35.98&z=7&view=world&layers=terrain,borders&place=gibraltar-strait'},
  {name:'非洲南端',href:'#lng=19.62&lat=-34.42&z=6.5&view=world&layers=terrain,borders'}
]

type SummaryProps = {port: Port; speed: number; metric: boolean; update: StoryProps['update']}
const Summary = memo(function Summary({port,speed,metric,update}: SummaryProps) {
  const difference = port.cape - port.suez
  const distance = (amount: number) => miles(amount,metric)+' '+unit(metric)
  return <section className="passage-summary" aria-label="距离与航速">
    <div className="passage-summary-head">
      <span><Ship size={18}/>绕行多走</span>
      <div role="group" aria-label="距离单位" className="passage-choice">
        {['海里','公里'].map((u,i)=><button key={u} aria-pressed={metric===(i===1)}
          onClick={()=>update({unit:i?'km':null,section:null})}>{u}</button>)}
      </div>
    </div>
    <div className="passage-amount"><strong>{miles(difference,metric)}</strong>{unit(metric)}</div>
    <div className="passage-gain" aria-live="polite"><Timer size={18}/>同速航行，多用 {days(difference,speed)} 天</div>
    <div className="passage-rulers">
      {(['suez','cape'] as const).map((key,i)=>
        <div className={'passage-ruler '+key} key={key}>
          <div><span>{i?'绕好望角':'经苏伊士'}</span><strong>{distance(port[key])}</strong><span>{days(port[key],speed)} 天</span></div>
          <div className="passage-measure"><i style={{width:port[key]/port.cape*100+'%'}}/></div>
        </div>)}
    </div>
    <div className="passage-speed">
      <div><label htmlFor="sea-speed">两船航速</label><output htmlFor="sea-speed">{speed} 节</output><span>每小时约 {(speed*1.852).toFixed(1)} 公里</span></div>
      <div>
        <button aria-label="降低一节" disabled={speed===10} onClick={()=>update({speed:speed-1,section:null})}><Minus size={16}/></button>
        <input type="range" id="sea-speed" min="10" max="24" step="1" value={speed} aria-valuetext={speed+' 节'}
          onChange={event=>update({speed:Number(event.target.value),section:null})}/>
        <button aria-label="提高一节" disabled={speed===24} onClick={()=>update({speed:speed+1,section:null})}><Plus size={16}/></button>
      </div>
    </div>
    <p className="passage-explain">{port.lead}</p>
  </section>
})

const Sources = memo(function Sources() {
  return <details className="passage-sources">
    <summary><BookOpen size={17}/>海程、计算方法与资料来源</summary>
    <div>
      {text.method.map((value,i)=><p key={i}>{value}</p>)}
      {provenance.sources.map(source=><div key={source.title}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>
        {source.licenseUrl?<a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.license} ↗</a>:<span>{source.license}</span>}
        <p>{source.processing}</p>
      </div>)}
      {text.sources.slice(1).map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>)}
    </div>
  </details>
})

export default function Passage({params,update}: StoryProps) {
  const {port,speed,sailed,metric,show,site,spot} = parse(params)
  const [restart,reset] = useState(0)
  const article = useRef<HTMLDivElement>(null)
  const overview = useRef<HTMLElement>(null)
  const detail = useRef<HTMLElement>(null)
  const current = useRef(params.toString())
  useLayoutEffect(()=>{current.current = params.toString()},[params])

  useLayoutEffect(()=>{
    const key = 'terra-atlas-passage-reading'
    function save() {
      const open = !!article.current?.querySelector('details')?.open
      try {sessionStorage.setItem(key,JSON.stringify({url:current.current,y:scrollY,open}))} catch { /* URL remains usable. */ }
    }
    function jump() {
      const target = new URLSearchParams(location.hash.slice(1)).get('section')==='detail' ? detail : overview
      target.current?.scrollIntoView({block:'start'})
    }
    let restored = false
    try {
      const type = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type
      const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
      if ((type==='reload' || type==='back_forward') && saved?.url===current.current && Number.isFinite(saved.y)) {
        const notes = article.current?.querySelector('details')
        if (notes) notes.open = saved.open
        window.scrollTo({top:saved.y})
        restored = true
      }
    } catch { /* Keep the shared chapter when storage is unavailable. */ }
    if (!restored) jump()
    window.addEventListener('hashchange',jump)
    window.addEventListener('pagehide',save)
    return () => {
      window.removeEventListener('hashchange',jump)
      window.removeEventListener('pagehide',save)
    }
  },[])

  function changePort(target: Port, returnToTop=false) {
    reset(n=>n+1)
    update({port:target.id,sailed:0,section:null,show:null})
    if (returnToTop) {
      overview.current?.scrollIntoView({block:'start'})
      overview.current?.querySelector('h2')?.focus({preventScroll:true})
    }
  }
  function examine(target: Site, jump=false) {
    update({detail:target.id,spot:null,section:'detail'})
    if (jump) {
      detail.current?.scrollIntoView({block:'start'})
      detail.current?.querySelector('h2')?.focus({preventScroll:true})
    }
  }
  const index = text.places.findIndex(item=>item.id===site.id)
  const next = text.places[index+1]
  return <div className="passage-story" ref={article}>
    <section className="passage-top" ref={overview} aria-label="航程推演">
      <div className="passage-header">
        <h2 tabIndex={-1}>两艘船，同日出港</h2>
        <div className="passage-origins">
          <div role="group" aria-label="选择出发港" className="passage-choice">
            {text.ports.map(p=><button key={p.id} aria-pressed={port.id===p.id} onClick={()=>changePort(p)}>{p.name}</button>)}
          </div>
          <ArrowRight size={20}/><span><Anchor size={17}/>鹿特丹</span>
        </div>
      </div>
      <div className="passage-grid-layout">
        <div className="passage-main">
          <Voyage key={port.id+restart} port={port} speed={speed} sailed={sailed} show={show} metric={metric} update={update}/>
          <div className="passage-caption"><span>地形 Natural Earth · 航线示意</span><span>等速推演，不计排队、停靠和风浪</span></div>
        </div>
        <Summary port={port} speed={speed} metric={metric} update={update}/>
      </div>
    </section>
    <section className="passage-compare" aria-labelledby="passage-ports-title">
      <div>
        <h2 id="passage-ports-title">{text.comparison.title}</h2>
        <p>{text.comparison.lead}</p>
        <p>{text.comparison.detail}</p>
      </div>
      <div className="passage-bars">
        <div><span>出发港</span><span>绕行增加的航程</span><span>{speed} 节下多用</span></div>
        {text.ports.map(item=><button key={item.id} aria-label={'从'+item.name+'重新启航'} onClick={()=>changePort(item,true)}>
          <span>{item.name}</span>
          <span><i style={{width:(item.cape-item.suez)*100/maxDelta+'%'}}/>{miles(item.cape-item.suez,metric)} {unit(metric)}</span>
          <span>{days(item.cape-item.suez,speed)} 天<ArrowUpRight size={14}/></span>
        </button>)}
      </div>
    </section>
    <section className="passage-detail" ref={detail} aria-label="航道特写">
      <div className="passage-header">
        <h2 tabIndex={-1}>放大看沿途的水道</h2>
        <div className="passage-choice" role="group" aria-label="选择航道特写">
          {text.places.map(item=><button key={item.id} aria-pressed={site.id===item.id} onClick={()=>examine(item)}>{item.label}</button>)}
        </div>
      </div>
      <div className="passage-grid-layout">
        <div className="passage-main">
          <CloseUp key={site.id} site={site} spot={spot} seek={spot=>update({detail:site.id,spot,section:'detail'})}/>
          <div className="passage-caption"><span>地形 Mapzen · 水陆 Natural Earth</span><span>墨卡托投影 · 航线示意</span></div>
        </div>
        <div className="passage-detail-copy">
          <h3>{site.title}</h3>
          <p>{site.lead}</p>
          <p>{site.detail}</p>
          <button className="passage-next" onClick={()=>{
            if (next) examine(next,true)
            else {
              update({section:null,sailed:port.suez,show:null})
              overview.current?.scrollIntoView({block:'start'})
              overview.current?.querySelector('h2')?.focus({preventScroll:true})
            }
          }}>{site.next}<ArrowRight size={17}/></button>
          <a href={base+nearby[index].href}>在完整地图中看{nearby[index].name}<ArrowUpRight size={15}/></a>
        </div>
      </div>
    </section>
    <Sources/>
  </div>
}
