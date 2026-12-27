import {lazy,Suspense,useState} from 'react'
import {useStudyDialog} from './useStudyDialog'
import {ArrowRight,Compass,Route,X} from 'lucide-react'
import type {Camera,ResolvedAppearance} from '../types'
import type {Bounds} from '../lib/geo'
import {questions,visibleQuestions,type DiscoveryQuestion} from '../lib/discovery-questions'
import './DiscoveryQuestions.css'

const DiscoveryMap=lazy(()=>import('./DiscoveryQuestionMap'))
type Entry=DiscoveryQuestion|'trace'|'junction'
type Props={appearance?:ResolvedAppearance;onExplore:(camera:Camera)=>void}

function Launcher({bounds,center,traceOnly=false,appearance,onExplore}:Props&{bounds?:Bounds|null;center?:Camera['center'];traceOnly?:boolean}){
  const [entry,setEntry]=useState<Entry|null>(null)
  const ref=useStudyDialog(entry!==null)
  const [expanded,setExpanded]=useState(false)
  const nearby=visibleQuestions(center??[104,35],bounds??null)
  const link=(question:DiscoveryQuestion)=><button key={question.id} className="discovery-question-link" aria-haspopup="dialog" onClick={()=>setEntry(question)}>
    <span><small>{question.region}</small>{question.title}</span><ArrowRight size={14}/></button>
  return <>
    {traceOnly?<button className="secondary-button" aria-haspopup="dialog" onClick={()=>setEntry('trace')}><Route size={14}/>追踪汉江与长江</button>:
      <section className="discovery-questions" aria-label="地图问题">
        <div className="discovery-question-heading"><strong><Compass size={15}/>{nearby.length?'这片地图有什么可问？':'换个地方问问'}</strong>
          <button aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起题目':'全部问题'}</button></div>
        {(expanded?questions:nearby).map(link)}
        {!nearby.length&&!expanded&&<button className="discovery-question-link" onClick={()=>setExpanded(true)}>浏览全部 {questions.length} 个问题 <ArrowRight size={14}/></button>}
        <button className="discovery-trace-link" aria-haspopup="dialog" onClick={()=>setEntry('trace')}><Route size={14}/>追踪汉江与长江</button>
      </section>}
    {entry&&<dialog className="discovery-dialog" ref={ref} aria-label="地图观察" onClose={()=>setEntry(null)}>
      <header><h2>{typeof entry==='string'?'追踪汉江与长江':entry.title}</h2>
        <button className="icon-button" aria-label="关闭地图观察" onClick={()=>ref.current?.close()}><X size={20}/></button></header>
      <Suspense fallback={<p role="status">正在打开地图…</p>}><DiscoveryMap key={typeof entry==='string'?'trace':entry.id} question={typeof entry==='string'?null:entry}
        appearance={appearance??(document.documentElement.dataset.theme==='dark'?'dark':'light')} fromJunction={entry==='junction'} onTrace={()=>setEntry('junction')}
        onExplore={camera=>{ref.current?.close();onExplore(camera)}}/></Suspense>
    </dialog>}
  </>
}
export default function DiscoveryQuestions(props:Props&{bounds:Bounds|null;center:Camera['center']}){return <Launcher {...props}/>}
export function RiverTraceEntry({onExplore}:Pick<Props,'onExplore'>){return <Launcher traceOnly onExplore={onExplore}/>}
