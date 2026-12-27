import {memo, useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BookOpen, Check,
  Crosshair, Lightbulb, MapPin, RotateCcw, Search, Waves, X} from 'lucide-react'
import text from '../../data/reading/explore/hexi.json'
import {sources} from '../../data/reading/explore/hexi-sources.json'
import type {StoryProps} from './types'
import {MapArea, MapLayers, RainKey, type Cartography} from './hexi/Map'
import {asset, cells, coordinate, description, found, label, layers, nextCell, other, parse, percentage,
  pixelCount, routeUrl, water, type Challenge, type Frame, type Pair, type Stop, type Water} from './hexi/model'
import './hexi/hexi.css'

const frames = ['a','b'] as const
const steps = [
  {dx:-1,dy:0,name:'向西',Icon:ArrowLeft}, {dx:0,dy:-1,name:'向北',Icon:ArrowUp},
  {dx:0,dy:1,name:'向南',Icon:ArrowDown}, {dx:1,dy:0,name:'向东',Icon:ArrowRight},
]
const measures = [
  {key:'crop',title:'耕地占比',max:pixelCount,unit:'',layer:'crop'},
  {key:'grass',title:'草地占比',max:pixelCount,unit:'',layer:'grass'},
  {key:'rain',title:'年降水',max:650,unit:'毫米',layer:'rain'},
  {key:'altitude',title:'海拔中位数',max:5000,unit:'米',layer:'relief'},
] as const

function useCartography() {
  const [hydro, setHydro] = useState<Water>()
  const [errors, setErrors] = useState<string[]>([])
  const [version, setVersion] = useState(0)
  const failed = useCallback((key:string)=>setErrors(previous=>previous.includes(key)?previous:[...previous,key]),[])
  useEffect(()=>{
    const controller = new AbortController()
    water(controller.signal).then(setHydro).catch(()=>{
      if (!controller.signal.aborted) failed('rivers')
    })
    return ()=>controller.abort()
  },[version,failed])
  function retry() {
    setErrors([])
    setVersion(i=>i+1)
  }
  return {hydro,version,failed,errors,retry}
}

function Compare({map, move, pair, activate, choose}: {
  map: Cartography; move: Frame; pair: Pair
  activate: (f: Frame)=>void; choose: (index:number, f:Frame)=>void
}) {
  const current = pair[move]
  return <section className="hx-compare" aria-label="两格对照">
    <div className="hx-insets">
      {frames.map(frame=><button key={frame} type="button" className={'hx-inset hx-'+frame}
        aria-pressed={move===frame} aria-label={'移动 '+frame.toUpperCase()+' 框，'+label(pair[frame])}
        onClick={()=>activate(frame)}>
        <span className="hx-tag"><b>{frame.toUpperCase()}</b>{label(pair[frame])}</span>
        <span className="hx-detail"><MapLayers {...map} index={pair[frame]}/></span>
        <span className="hx-coord">{coordinate(pair[frame])}</span>
      </button>)}
    </div>
    <table aria-label="两格的土地覆盖、年降水量和海拔">
      <thead className="hx-sr"><tr><th>区域 A</th><th>指标</th><th>区域 B</th></tr></thead>
      <tbody>{measures.map(({key,title,max,unit,layer})=>{
        function value(frame: Frame) {
          const num = cells[pair[frame]][key]
          return <td>
            <span>{unit ? num : percentage(num)}</span>{unit && <small>{unit}</small>}
            <i style={{width:(num/max*100)+'%'}}/>
          </td>
        }
        return <tr key={key} data-measure={key} data-current={map.layer===layer}>
          {value('a')}<th scope="row">{title}</th>{value('b')}
        </tr>
      })}</tbody>
    </table>
    <div className="hx-stepper" role="group" aria-label="微调观察框">
      <span className={'hx-'+move}>移动 <b>{move.toUpperCase()}</b> 框</span>
      {steps.map(({dx,dy,name,Icon})=>{
        const {skip,target} = nextCell(pair,move,dx,dy)
        return <button key={name} aria-label={name+'移动'+(skip?'，跳过另一框':'')}
          disabled={current===target} onClick={()=>choose(target,move)}>
          <Icon size={17} aria-hidden="true"/>
        </button>
      })}
    </div>
    <div aria-live="polite" aria-atomic="true" className="hx-sr">
      {move.toUpperCase()} 框，{description(current)}
    </div>
  </section>
}

function ChallengePanel({task, cell, example, start, leave, answers, reveal}: {
  task: Challenge; cell:number; example: ()=>void; start:(task:Challenge)=>void; leave:()=>void
  answers?: Set<number>; reveal:()=>void
}) {
  const [hint,setHint] = useState(false)
  const success = found(task, cells[cell])
  return <div className="hx-challenge">
    <div className="hx-task-choices" role="group" aria-label="选择地理问题">
      {text.challenges.map(item=><button key={item.id} aria-pressed={item===task} onClick={()=>start(item)}>{item.title}</button>)}
      <button onClick={leave}><X size={16}/>返回水系</button>
    </div>
    <div className="hx-task-prompt">
      <strong>{task.question}</strong>
      <div>
        {success ? <span role="status"><Check size={17}/>找到{label(cell)}</span> :
          <button onClick={()=>setHint(!hint)} aria-expanded={hint}><Lightbulb size={16}/>{hint?'收起提示':'提示'}</button>}
        {(!success || answers) && <button onClick={example}>{answers?'下一格':'看一处答案'}</button>}
        <button className="hx-all" aria-pressed={!!answers} onClick={reveal}>{answers?'隐藏标记':'标出全部'}</button>
      </div>
    </div>
    {hint && <p>{task.hint}</p>}
  </div>
}

function Comparison({stop,pair,reset}:{stop:Stop; pair:Pair; reset:()=>void}) {
  const a = cells[pair.a], b = cells[pair.b]
  const delta = Math.abs(a.crop-b.crop) * 100 / pixelCount
  const change = delta===0 ? '相同' : delta<.1 ? '相差不足 0.1 个百分点' : '相差 '+delta.toFixed(1)+' 个百分点'
  return <section className="hx-observation" aria-label="自选两格的差异">
    <div className="hx-caption">
      <span><Crosshair size={16}/>自选两格 · {label(pair.a)}与{label(pair.b)}</span>
      <h2>{a.rain===b.rain ? '两格的年降水量相同' : '年降水量相差 '+Math.abs(a.rain-b.rain)+' 毫米'}</h2>
      <button onClick={reset}><RotateCcw size={15}/>恢复{stop.name}这组对照</button>
    </div>
    <p>两格的耕地类像元占比{change}。{text.customNote}</p>
  </section>
}

const Reader = memo(function Reader() {
  return <section className="hx-reader" aria-label="水源、灌区和下游">
    {text.chapters.map(({title,body},i)=><section key={title}>
      <h2>{title}</h2>
      {i===0 && <p>{text.introduction}</p>}
      {body.map(p=><p key={p}>{p}</p>)}
      {i===0 && <div className="hx-links">
        <a href={routeUrl}>打开武威至敦煌的地形剖面 <ArrowUpRight size={16}/></a>
        <a href={import.meta.env.BASE_URL+'#network=hexi'}>查看河西走廊的铁路与高速 <ArrowUpRight size={16}/></a>
      </div>}
    </section>)}
    <details className="hx-notes">
      <summary><BookOpen size={16}/>样格、数据口径与资料来源</summary>
      <div>{text.notes.map(item=><p key={item}>{item}</p>)}</div>
      <ul>{sources.map(source=><li key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>
        <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.license} ↗</a>
        {source.attribution && <small>{source.attribution}</small>}
        <small>{source.processing}</small>
      </li>)}</ul>
      <a href={asset+'rivers.geojson'} download>下载河道与城镇图层（GeoJSON）</a>
      <ul>{Object.values(text.sources).map(source=><li key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>
      </li>)}</ul>
    </details>
  </section>
})

export default function Hexi({params, update}: StoryProps) {
  const {stop,task,layer,pair,move,rivers,answers} = parse(params)
  const {hydro,version,failed,errors,retry} = useCartography()
  const article = useRef<HTMLElement>(null)
  const current = useRef(params.toString())
  useLayoutEffect(()=>{current.current=params.toString()},[params])
  useLayoutEffect(()=>{
    const key = 'terra-atlas-hexi-reading'
    const notes = article.current?.querySelector('details')
    function save() {
      try {sessionStorage.setItem(key, JSON.stringify({url:current.current,y:scrollY,open:notes?.open}))}
      catch { /* The URL still preserves both selections. */ }
    }
    try {
      const type = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type
      const saved = JSON.parse(sessionStorage.getItem(key)||'null')
      if ((type==='reload' || type==='back_forward') && saved?.url===current.current && Number.isFinite(saved.y)) {
        if (notes) notes.open=!!saved.open
        window.scrollTo({top:saved.y})
      }
    } catch { /* A new link starts at the map. */ }
    window.addEventListener('pagehide',save)
    return ()=>window.removeEventListener('pagehide',save)
  },[])
  function choose(i:number, frame:Frame) {
    if (i!==pair[other(frame)] && i!==pair[frame]) update({[frame]:i})
  }
  function activate(frame:Frame) { update({move:frame}) }
  function go(s:Stop) {
    update({stop:s.id, a:null, b:null, move:null, layer:null, rivers:null, find:null, all:null})
  }
  function start(c:Challenge) {
    update({find:c.id, a:null, b:null, move:null, layer:c.layer, rivers:null, all:null})
  }
  function example() {
    if (!task) return
    if (answers) {
      const options = [...answers].filter(i=>i!==pair[other(move)])
      update({[move]:options[(options.indexOf(pair[move])+1)%options.length]})
    } else if (pair[other(move)]===task.example) update({move:other(move),layer:task.layer})
    else update({[move]:task.example,layer:task.layer})
  }
  function reset() {
    go(stop)
    article.current?.scrollIntoView({block:'start'})
    article.current?.querySelector<HTMLElement>('[role=grid]')?.focus({preventScroll:true})
  }
  const initial = pair.a===stop.a && pair.b===stop.b && !task
  const map: Cartography = {water:hydro, layer, rivers, focus:initial ? stop.river : undefined, failed}
  const unavailable = errors.some(key=>key==='rivers'||key==='relief'||key===layer)

  return <article ref={article} className="hx-story">
    <section className="hx-stage" aria-label="河西走廊水源对照">
      {task ? <ChallengePanel key={task.id} task={task} cell={pair[move]} start={start} leave={()=>go(stop)}
        answers={answers} reveal={()=>update({all:answers?null:1})} example={example}/> :
        <div className="hx-top">
          <div role="group" aria-label="从武威向西" className="hx-places">
            {text.stops.map(place=><button key={place.id} aria-pressed={place===stop} onClick={()=>go(place)}>
              <span>{place.name}</span><small>{place.label}</small>
            </button>)}
          </div>
          <button className="hx-start" onClick={()=>start(text.challenges[0])}><Search size={17}/>找一格</button>
        </div>}
      <div className="hx-layout" key={version}>
        <section className="hx-region" aria-label="地形、河道与地表覆盖">
          <div className="hx-tools">
            <div className="hx-layers-choice" role="group" aria-label="选择地图图层">
              {Object.entries(layers).map(([key,title])=><button key={key} data-layer={key}
                aria-pressed={key===layer} onClick={()=>update({layer:key})}>{title}</button>)}
            </div>
            <button className="hx-rivers" aria-pressed={rivers} onClick={()=>update({rivers:rivers?'off':null})}>
              <Waves size={15} aria-hidden="true"/>河道
            </button>
          </div>
          <MapArea {...map} pair={pair} move={move} answers={answers} choose={choose} activate={activate}/>
          {layer==='rain' && <RainKey/>}
          {unavailable && <div className="hx-error" role="alert">部分地图未加载，统计值仍可查看。<button onClick={retry}>重新载入</button></div>}
          <div className="hx-help" id="hx-help">
              <Crosshair size={15} aria-hidden="true"/>
              <span>点按或拖动选格，点 A 或 B 切换观察框。<span>键盘用方向键移动，空格换框。</span></span>
          </div>
          <div className="hx-credit">
            <span>Mapzen · ESA WorldCover 2021 · <a href="https://www.openstreetmap.org/copyright"
              target="_blank" rel="noopener noreferrer">© OpenStreetMap 贡献者</a></span>
          </div>
        </section>
        <Compare map={map} pair={pair} move={move} activate={activate} choose={choose}/>
      </div>
      {task && (answers || found(task,cells[pair[move]])) &&
        <p className="hx-result">{answers ? task.distribution : task.answer}</p>}
      <p className="hx-scope">每格 0.5° × 0.5° · 占比按 2021 年遥感像元计 · 降水取 1991—2020 年平均值 · 蓝线标出部分河道，可能季节性断流。</p>
      {!task && !initial && <Comparison stop={stop} pair={pair} reset={reset}/>}
      {initial && <section className="hx-observation" aria-label="沿河观察">
        <div className="hx-caption">
          <span><MapPin size={16}/>{stop.name} · {stop.label}</span>
          <h2>{stop.headline}</h2>
        </div>
        <p>{stop.observation}</p>
      </section>}
    </section>
    <Reader/>
  </article>
}
