import {memo, useCallback, useLayoutEffect, useRef, useState} from 'react'
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, MapPin, Mountain as MountainIcon, RotateCcw} from 'lucide-react'
import copy from '../../data/reading/explore/qinling.json'
import data from '../../data/reading/explore/qinling-geo.json'
import provenance from '../../data/reading/explore/qinling-sources.json'
import profile from '../data/qinling-route.json'
import {storyPath} from './stories'
import type {StoryProps} from './types'
import {choice, comparison, flow, hasPick, mark, month, pickLatitude, sample, storyFields, type FrameProps} from './qinling/model'
import {Mountain} from './qinling/Mountain'
import {RiverMap} from './qinling/RiverMap'
import {Climate, Huai} from './qinling/Climate'
import './qinling/qinling.css'
import './qinling/maps.css'
import './qinling/terrain.css'
import './qinling/climate.css'

const wideLayout = '(min-width: 940px) and (min-height: 630px)'
const savedScroll = 'terra-atlas-qinling-scroll'
const base = import.meta.env.BASE_URL
const numerals = ['一','二','三','四','五','六']
const eyeLevel = .43
const number = (i: number) => String(i).padStart(2,'0')
const entryStep = (p: URLSearchParams) => choice(p,'step',1,copy.scenes.length,1)

// On a phone all six figures occupy their final space from first paint. Keep
// a drag or a playback tick from rerendering the five unrelated illustrations.
const fields = [['pick'],['at','camera'],['at','guess','camera','shown'],['flow','branch'],['month','metric'],['pick','mark']]
const Scene = memo(function Scene(props: FrameProps) {
  const {step, update} = props
  const Component = step===2 || step===3 ? Mountain : step===5 ? Climate : step===6 ? Huai : RiverMap
  return <Component {...props} update={patch => update({...patch,step})}/>
}, (a,b) => a.step===b.step && a.visible===b.visible && a.prepare===b.prepare && a.update===b.update &&
  fields[a.step-1].every(field => a.params.get(field)===b.params.get(field)))

function Observation({step,params}: {step: number; params: URLSearchParams}) {
  if (step === 1) return <div className="field-observation">
    <span><MapPin size={15}/>{hasPick(params)?'你的初选位置':'平原上的参考位置'}</span>
    <strong>北纬 {data.climate.plain[pickLatitude(params)].latitude.toFixed(2)}°</strong>
  </div>
  if (step === 2) {
    const point = profile.samples[sample(params)]
    const i = [43,55,63,130,174,Infinity].findIndex(km => point.km < km)
    return <div className="field-observation">
      <span><MountainIcon size={15}/>第 {point.km.toFixed(1)} 公里 · 海拔约 {point.elevation} 米</span>
      <p>{copy.landforms[i]}</p>
    </div>
  }
  if (step === 3) return params.get('shown') === '1' ? <div className="field-observation">
    <span>两大水系的交界</span><p>{copy.reveal}</p>
  </div> : null
  if (step === 4) {
    const progress = flow(params)
    const river = choice(params,'branch',0,2)
    return <div className="field-observation water-side">
      {river!==2 && <p><i className="wei-dot"/><strong>北坡</strong> {progress<50?'渭河':progress===50?'潼关附近汇入黄河':progress===100?'黄河入渤海':'黄河下游'}</p>}
      {river!==1 && <p><i className="han-dot"/><strong>南坡</strong> {progress<50?'汉江':progress===50?'武汉汇入长江':progress===100?'长江入东海':'武汉以下的长江干流'}</p>}
    </div>
  }
  if (step === 5) {
    const n = month(params)
    const rain = params.get('metric') === 'rain'
    const key = rain ? 'rain' : 'temperature'
    const shownValue = (i: number) => Number(data.climate.stations[i][key][n-1].toFixed(1))
    const diff = shownValue(2) - shownValue(0)
    return <div className="field-observation">
      <span>{n} 月 · 汉中与西安所在格</span>
      <strong>{diff===0 ? '按图中精度，两地读数相同' :
        '汉中'+(rain?'降水':'气温')+'比西安'+(rain ? diff>0?'多':'少' : diff>0?'高':'低')+' '+Math.abs(diff).toFixed(1)+(rain?' 毫米':'°C')}</strong>
    </div>
  }
  const chosen = pickLatitude(params), selected = mark(params)
  const {first} = comparison[selected]
  const relative = selected===2 ? (chosen<=first?'在淮河以北':'在淮河以南')
    : chosen < first ? '比这两格都靠北' : chosen > first+1 ? '比这两格都靠南'
    : chosen===first ? '就在北边这一格' : '就在南边这一格'
  return <div className="field-observation">
    <span><MapPin size={15}/>北纬 {data.climate.plain[chosen].latitude.toFixed(2)}° · {relative}</span>
    <p>{copy.markers[selected]}</p>
  </div>
}

function Elsewhere({step}: {step: number}) {
  const link = [
    ['完整地图中的秦岭', '#lng=108.05&lat=33.71&z=6.25&view=china&layers=terrain,rivers,mountains,borders&place=qinling'],
    ['打开完整剖面','routes/qinling/'],
    ['看地图上的汇水分区','#lng=108.05&lat=33.71&z=6&view=china&layers=terrain,rivers,basins'],
    ['从汉中沿汉江到长江口', ''],
    ['对照四座城市的农时','topics/china-regions/#china-north-south-section-2'],
    ['继续读秦岭与淮河','topics/china-regions/#part-china-north-south']
  ][step-1]
  return <a className="qinling-deep-link" href={step===4?storyPath('yangtze')+'#route=han&stop=hanzhong':base+link[1]}>
    {link[0]}<ArrowUpRight size={15}/>
  </a>
}

function References() {
  return <details className="qinling-references">
    <summary><BookOpen size={17}/>地图、取样方法与资料来源</summary>
    <div>
      <h3>地图和剖面</h3>
      {copy.methods.map(text => <p key={text}>{text}</p>)}
      {provenance.sources.map(source => <div className="source-note" key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>
        {source.licenseUrl ? <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.license} ↗</a> : <span>{source.license}</span>}
        <p>{source.processing}</p>
      </div>)}
      <a href={base+'explore-data/yangtze/sources.json'}>查看沿河取点与处理记录</a>
      <h3>延伸阅读</h3>
      {copy.sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>)}
    </div>
  </details>
}

export default function Qinling({params, update}: StoryProps) {
  const [wide] = useState(() => matchMedia(wideLayout))
  const [split, setSplit] = useState(wide.matches)
  const previousSplit = useRef(split)
  const current = entryStep(params)
  const nav = useRef<HTMLElement>(null)
  const focusVisual = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const chapters = useRef<(HTMLElement | null)[]>([])
  const active = useRef(current)
  const urlState = useRef(params.toString())
  const [visited, setVisited] = useState(() => new Set([current]))
  const moveTo = useCallback((step: number, gap=0) => {
    const block = chapters.current[step-1], bar = nav.current
    if (!block || !bar) return
    const inset = bar.offsetHeight + parseFloat(getComputedStyle(bar).top)
    const top = window.scrollY + block.getBoundingClientRect().top - inset
    // A small screen may only show the bottom of a figure when the reader
    // selects a control. Keep the requested scene active across a reload.
    const above = (window.innerHeight - inset) * eyeLevel
    const offset = gap < -above + 2 ? 0 : gap
    window.scrollTo({top:Math.max(0,top+offset),behavior:'auto'})
  }, [])

  useLayoutEffect(() => {
    active.current = current
    urlState.current = params.toString()
    if (focusVisual.current) {
      focusVisual.current = false
      root.current?.querySelector<HTMLElement>('.qinling-visual .qinling-frame')?.focus({preventScroll:true})
    }
  }, [current, params])
  useLayoutEffect(() => {
    if (previousSplit.current !== split) moveTo(active.current)
    previousSplit.current = split
  }, [split,moveTo])
  useLayoutEffect(() => {
    const restoration = history.scrollRestoration
    history.scrollRestoration = 'manual'
    let width = window.innerWidth
    const resize = () => {
      if (wide.matches !== previousSplit.current) setSplit(wide.matches)
      else if (width !== window.innerWidth) moveTo(active.current)
      width = window.innerWidth
    }
    window.addEventListener('resize',resize)
    let frame = 0
    function sync() {
      frame = 0
      const bar = nav.current
      if (!bar) return
      const top = bar.getBoundingClientRect().bottom
      const eye = top + (window.innerHeight - top) * eyeLevel
      let step = 1
      for (const [i, block] of chapters.current.entries()) {
        if (block && block.getBoundingClientRect().top <= eye) step = i+1
      }
      if (step !== active.current) {
        active.current = step
        update({step})
      }
    }
    const onScroll = () => {if (!frame) frame = requestAnimationFrame(sync)}
    const jump = () => {
      const next = entryStep(new URLSearchParams(location.hash.slice(1)))
      active.current = next
      moveTo(next)
    }
    const details = () => Array.from(root.current?.querySelectorAll('details') ?? [])
    const save = () => {
      const block = chapters.current[active.current-1]
      if (!block || !nav.current) return
      const gap = nav.current.getBoundingClientRect().bottom - block.getBoundingClientRect().top
      const opened = details().map(el => el.open)
      try {sessionStorage.setItem(savedScroll, JSON.stringify({url:urlState.current,gap,opened}))} catch { /* URL still identifies the scene. */ }
    }
    let gap = 0
    try {
      const navigation = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type
      const saved = JSON.parse(sessionStorage.getItem(savedScroll) || 'null')
      if ((navigation==='reload' || navigation==='back_forward') && saved?.url===urlState.current && Number.isFinite(saved.gap)) {
        details().forEach((el,index) => {el.open=saved.opened?.[index]===true})
        gap = saved.gap
      }
    } catch { /* Private browsing may block session storage. */ }
    if (active.current !== 1 || gap) moveTo(active.current,gap)
    window.addEventListener('hashchange',jump)
    window.addEventListener('pagehide',save)
    window.addEventListener('scroll',onScroll,{passive:true})
    return () => {
      cancelAnimationFrame(frame)
      history.scrollRestoration = restoration
      window.removeEventListener('hashchange',jump)
      window.removeEventListener('pagehide',save)
      window.removeEventListener('scroll',onScroll)
      window.removeEventListener('resize',resize)
    }
  }, [moveTo, update, wide])

  useLayoutEffect(() => {
    if (split) return
    if (typeof IntersectionObserver==='undefined') {
      setVisited(new Set(copy.scenes.map((_,i) => i+1)))
      return
    }
    const observer = new IntersectionObserver(entries => {
      const near = entries.filter(item=>item.isIntersecting).map(item=>Number((item.target as HTMLElement).dataset.qStep))
      if (near.length) setVisited(previous => new Set([...previous,...near]))
    }, {rootMargin:'25% 0px'})
    for (const block of chapters.current) if (block) observer.observe(block)
    return () => observer.disconnect()
  }, [split])

  function change(step: number, reset=false) {
    const patch = reset ? Object.fromEntries(storyFields.map(key => [key,null])) : {}
    update({...patch,step})
    active.current = step
    moveTo(step)
    if (split && step!==current) focusVisual.current = true
    else chapters.current[step-1]?.querySelector('h2')?.focus({preventScroll:true})
  }

  const visual = (step: number) => <div className="qinling-frame" data-q-scene={step} role="region" tabIndex={-1} aria-labelledby={'qinling-title-'+step}>
    <Scene params={params} step={step} visible={step===current} prepare={step===current || visited.has(step)} update={update}/>
  </div>

  return <div className="qinling-story" data-split={split} ref={root}>
    <nav className="qinling-overview" aria-label="秦岭六幕" ref={nav}>
      <div>
        {copy.scenes.map((scene,i) => <button key={i} type="button"
          aria-current={i+1===current?'step':undefined} aria-label={'第'+numerals[i]+'幕 · '+scene.label}
          onClick={() => change(i+1)}>
          <span>{number(i+1)}</span>{scene.label}
        </button>)}
      </div>
    </nav>
    <div className="qinling-spread">
      {split && <div className="qinling-visual">{visual(current)}</div>}
      <div className="qinling-articles">
        {copy.scenes.map((scene,i) => {
          const step = i+1
          return <section key={i} ref={element => {chapters.current[i]=element}}
            data-q-step={step} className="qinling-leaf" aria-labelledby={'qinling-title-'+step}>
            <div className="qinling-heading">
              <div><span>{number(step)} / 06</span>{scene.region}</div>
              <h2 id={'qinling-title-'+step} tabIndex={-1}>{scene.title.split('，').map((part,j,all) =>
                <span key={part}>{part}{j<all.length-1?'，':''}</span>)}</h2>
            </div>
            {!split && visual(step)}
            <div className="qinling-copy">
              <p>{scene.lead}</p>
              <p>{scene.detail}</p>
              {step === 5 && <details className="qinling-farming">
                <summary>麦田和稻田里的水从哪来？</summary><p>{copy.farming}</p>
              </details>}
              <Observation step={step} params={params}/>
              <p className="qinling-hint">{scene.hint}</p>
              <div className="qinling-turn">
                {step>1 && <button className="qinling-prev" type="button" onClick={() => change(step-1)} aria-label={'返回第'+numerals[i-1]+'幕'}><ArrowLeft size={18}/></button>}
                {step<6
                  ? <button className="qinling-next" type="button" onClick={() => change(step+1)}>{scene.next}{step===1?<ArrowDown size={17}/>:<ArrowRight size={17}/>}</button>
                  : <button className="qinling-next" type="button" onClick={() => change(1,true)}>{scene.next}<RotateCcw size={16}/></button>}
              </div>
              <Elsewhere step={step}/>
            </div>
          </section>
        })}
      </div>
    </div>
    <References/>
  </div>
}
