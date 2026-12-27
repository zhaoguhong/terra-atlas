import {useId,useState} from 'react'
import {ArrowDown,ChevronDown,FlaskConical} from 'lucide-react'
import titles from '../../data/reading/explore/activities.json'
import {topicPath,followTopicLink} from '../lib/topic-url'
import type {Topic} from '../types'

type Activities=NonNullable<NonNullable<Topic['reading']>['activities']>
interface Props {
  topic:Topic
  activities:Activities
  sources:number
  seriesId?:string
  jump:(section:string,anchor?:string)=>void
}

function target({topic,seriesId}:Props,sectionId?:string){
  const params=new URLSearchParams()
  if(seriesId)params.set('series',seriesId)
  if(sectionId)params.set('activity','1')
  const query=params.toString()
  return topicPath(topic.id)+(query?'?'+query:'')+'#'+(sectionId||'sources')
}
function ActivityLinks({options}:{options:Props}){
  return options.activities.map(({kind,sectionId})=>
    <a key={sectionId} href={target(options,sectionId)} onClick={e=>followTopicLink(e,()=>options.jump(sectionId,'activity'))}>
      <FlaskConical size={15} aria-hidden="true"/><span>{titles[kind]}</span>
    </a>)
}

export function ReadingMeta({options,chapters}:{options:Props;chapters:string}){
  const {topic,activities,jump}=options
  const [open,setOpen]=useState(false)
  const id=useId()
  const first=activities[0]
  return <>
    <div className="reading-meta">
      <span>约 {topic.reading?.minutes||6} 分钟</span>
      <span>{chapters}</span>
      {first&&(activities.length===1
        ?<a href={target(options,first.sectionId)} aria-label={'直达互动：'+titles[first.kind]} onClick={e=>followTopicLink(e,()=>jump(first.sectionId,'activity'))}><FlaskConical size={14}/>文中互动</a>
        :<button aria-expanded={open} aria-controls={id} onClick={()=>setOpen(value=>!value)}>互动 {activities.length}<ChevronDown size={14}/></button>)}
      <a href={target(options)} onClick={e=>followTopicLink(e,()=>jump('sources'))}>来源 {options.sources}<ArrowDown size={13}/></a>
    </div>
    {activities.length>1&&<div id={id} className="reading-quick-list" hidden={!open}><ActivityLinks options={options}/></div>}
  </>
}

// Desktop displays the actual links, while the compact chapter switcher
// groups the same targets separately from the article's visible headings.
export function SidebarLinks({options}:{options:Props}){
  return <div className="reading-quick-list reading-toc-links">
    {!!options.activities.length&&<strong>文中互动</strong>}
    <ActivityLinks options={options}/>
    <a href={target(options)} onClick={e=>followTopicLink(e,()=>options.jump('sources'))}>资料来源 · {options.sources}</a>
  </div>
}

export function ExtraOptions({options}:{options:Props}){
  return <>
    {!!options.activities.length&&<optgroup label="文中互动">{options.activities.map(({sectionId,kind})=>
      <option data-extra="" key={sectionId} value={'activity:'+sectionId}>{titles[kind]}</option>)}</optgroup>}
    <optgroup label="查阅"><option data-extra="" value="sources">资料来源 · {options.sources}</option></optgroup>
  </>
}
