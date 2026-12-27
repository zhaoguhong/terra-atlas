import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Pause, Play, RotateCcw} from 'lucide-react'
import {SeaChart} from './Charts'
import {days,miles,unit,type Filter,type Port} from './model'
import type {StoryProps} from '../types'
import {watchPlayback} from '../playback'

type Props = {
  port: Port
  show: Filter
  sailed: number
  speed: number
  metric: boolean
  update: StoryProps['update']
}

function bothShips(port: Port, sailed: number, metric: boolean) {
  const fmt = (n: number) => miles(n,metric)+' '+unit(metric)
  if (sailed===0) return '一艘到港时，另一艘在哪儿？'
  if (sailed===port.cape) return '两艘船都已抵达鹿特丹'
  if (sailed>=port.suez) return '绕行的船还差 '+fmt(port.cape-sailed)
  return '两艘船各走了 '+fmt(sailed)
}

export function Voyage({port,sailed,speed,metric,show,update}: Props) {
  // Only this figure animates. Publish a snapshot a few times a second and
  // commit the precise position on pause, manual input or arrival.
  const [live,setLive] = useState<number|null>(null)
  const running = live !== null
  const position = live ?? sailed
  const start = useRef(0)
  const speedRef = useRef(speed)
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {speedRef.current = speed},[speed])

  useEffect(() => {
    if (!running) return
    let frame = 0
    let pos = start.current
    let last = performance.now(), published = last
    const stop = pos<port.suez ? port.suez : port.cape
    function pause() {
      cancelAnimationFrame(frame)
      setLive(null)
      update({sailed:Math.round(pos)})
    }
    function cancel() {
      cancelAnimationFrame(frame)
      setLive(null)
    }
    function tick(time: number) {
      // A second on screen represents two days in the constant-speed model.
      pos = Math.min(stop,pos + speedRef.current * 48 * Math.max(0,Math.min(.15,(time-last)/1000)))
      last = time
      if (pos>=stop) {pause();return}
      if (time-published>230) {
        update({sailed:Math.round(pos)})
        published = time
      }
      setLive(Math.floor(pos))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const unwatch=watchPlayback(root.current,pause)
    window.addEventListener('hashchange',cancel)
    return () => {
      cancelAnimationFrame(frame)
      unwatch()
      window.removeEventListener('hashchange',cancel)
    }
  },[running,port,update])

  function seek(next: number) {
    setLive(null)
    update({sailed:next,section:null})
  }
  function toggle() {
    if (running) {seek(position);return}
    const initial = position===port.cape ? 0 : position
    start.current = initial
    setLive(initial)
    update({sailed:initial,section:null})
  }

  const first = port.suez / port.cape * 100
  const text = bothShips(port,position,metric)
  const title = running?'暂停':position===port.cape?'从头重播':position===0?'同时启航':position===port.suez?'继续到港':'继续'
  return <div className="passage-voyage" ref={root}>
    <SeaChart port={port} sailed={position} show={show}/>
    <div className="passage-tracker">
      <div className="passage-filter" role="group" aria-label="显示哪条航线">
        {(['both','suez','cape'] as const).map((kind,i)=>
          <button key={kind} className={kind} aria-pressed={show===kind}
            onClick={()=>update({show:kind==='both'?null:kind,section:null})}>
            {i>0 && <i/>}{['两船同看','经苏伊士','绕好望角'][i]}
          </button>)}
      </div>
      <div className="passage-clock">
        <button className="passage-play" onClick={toggle}>
          {running?<Pause size={15}/>:position===port.cape?<RotateCcw size={15}/>:<Play size={15}/>}
          {title}
        </button>
        <div><span>已过 <b>{days(position,speed)}</b> 天</span>
          <span aria-live={running?'off':'polite'}>{text}</span></div>
      </div>
      <div className="passage-timeline">
        <div className="passage-rail"><span style={{width:position/port.cape*100+'%'}}/></div>
        <i className="passage-first" style={{left:first+'%'}}/>
        <i className="passage-cursor" style={{left:position/port.cape*100+'%'}}/>
        <input type="range" min={0} max={port.cape} step={1} value={position}
          aria-label="两船航行进度" aria-valuetext={'已过 '+days(position,speed)+' 天，'+text}
          onChange={e=>seek(Number(e.target.value))}/>
      </div>
      <div className="passage-stops">
        <button onClick={()=>seek(0)} aria-pressed={position===0}>出港</button>
        <button onClick={()=>seek(port.suez)} aria-pressed={position===port.suez} style={{left:'min('+first+'%, calc(100% - 88px))'}}>运河船到港</button>
        <button onClick={()=>seek(port.cape)} aria-pressed={position===port.cape}>两船到港</button>
      </div>
    </div>
  </div>
}
