import {memo,useEffect,useId,useState,type MouseEvent} from 'react'
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp} from 'lucide-react'
import fieldUrl from './eastern.bin?url'
import outline from './outline.json'
import {center,cityAt,decode,height,label,neighbour,paths,places,scales,width,xy,
  type Choose,type Field,type Mode} from './model'

export function useField(){
  const [field,store]=useState<Field>()
  const [error,fail]=useState(false)
  const [key,setKey]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    async function get(){
      const response=await fetch(fieldUrl,{signal,cache:key?'reload':'default'})
      if(!response.ok)throw Error('Unavailable data')
      const values=await response.arrayBuffer()
      if(!signal.aborted)store(decode(values))
    }
    get().catch(()=>{if(!signal.aborted)fail(true)})
    return ()=>controller.abort()
  },[key])
  return {field,error,retry:()=>{fail(false);setKey(v=>v+1)}}
}

type Chart={field:Field|undefined;mode:Mode;month:number}
const Layers=memo(function Layers({field,mode,month}:Chart) {
  const clip='csm'+useId().replace(/[^a-z0-9_-]/gi,'')
  return <>
    <defs><clipPath id={clip}><path d={outline.land} clipRule="evenodd"/></clipPath></defs>
    <path d={outline.land} fill="var(--cs-land)" fillRule="evenodd"/>
    {field&&<g className="cs-field" clipPath={'url(#'+clip+')'} shapeRendering="crispEdges">
      {paths(field,month,mode).map((path,i)=><path key={i} d={path} fill={scales[mode].paint[i]}/>)}
    </g>}
    <path d={outline.land} stroke="var(--cs-coast)" fill="none" strokeWidth="1.2"/>
    {[20,30,40,50].map(lat=><g key={lat} transform={'translate(0,'+xy([102,lat])[1]+')'}>
      <line x2="720" stroke="var(--cs-grid)" strokeDasharray="6 9" strokeWidth="1.5"/>
      <text x="709" textAnchor="end" dy="8" className="cs-lat">{lat}°N</text>
    </g>)}
    <path d={outline.rivers} stroke="#367293" strokeWidth="2.5" strokeLinejoin="round" fill="none" opacity=".82"/>
    <path d={outline.lakes} fill="#69accc" stroke="#367293" strokeWidth="1.5" fillRule="evenodd"/>
  </>
})

const dirs=[['ArrowLeft','西',-1,0,ArrowLeft],['ArrowUp','北',0,-1,ArrowUp],
  ['ArrowDown','南',0,1,ArrowDown],['ArrowRight','东',1,0,ArrowRight]] as const
const left=new Set(['mohe','harbin','zhengzhou','changsha','sanya'])
export default function Atlas({field,mode,month,index,choose}:Chart&{index:number;choose:Choose}){
  const [notice,notify]=useState('')
  useEffect(()=>notify(''),[index,field])
  const selected=cityAt(index)
  const [cx,cy]=xy(center(index))
  const move=(target:number)=>{notify('');choose(cityAt(target)||target)}
  const touch=(e:MouseEvent<SVGSVGElement>)=>{
    // One click target for the entire map. Per-label click handlers can make
    // touch browsers redirect taps on nearby climate cells to a city label.
    const mark=(e.target as Element).closest('[data-site]')
    if(mark){
      move(Number(mark.getAttribute('data-site')))
      return
    }
    const {left,top,width:w,height:h}=e.currentTarget.getBoundingClientRect()
    const x=Math.floor((e.clientX-left)*width/w),y=Math.floor((e.clientY-top)*height/h)
    if(x<0||x>=width||y<0||y>=height||!field?.valid(x+y*width)){
      notify(field?'这一格没有陆地气候值，请点附近的陆地。':'地图准备好后可选格子，十个地名已可点选。')
    }else move(x+y*width)
  }
  return <>
    <div className="cs-atlas" role="group" tabIndex={0} aria-label={'气候地图，'+(selected?.name||label(center(index)))+
      '。方向键每次移动半度，也可以直接点选地图。'}
      onKeyDown={e=>{
        const dir=dirs.find(([key])=>e.key===key)
        if(!dir||e.target!==e.currentTarget)return
        e.preventDefault()
        const next=neighbour(field,index,dir[2],dir[3])
        if(next===null)notify('这个方向的下一格没有数据。')
        else move(next)
      }}>
      <svg viewBox="0 0 720 936" aria-hidden="true" onClick={touch}>
        <Layers field={field} mode={mode} month={month}/>
        {places.map(p=>{
          const [x,y]=xy(p.point),side=left.has(p.id)?-1:1
          const current=p.index===index
          return <g className={current?'cs-mark current':'cs-mark'} key={p.id}
            transform={'translate('+x+','+y+')'} data-site={p.index}>
            <circle r="19" fill="transparent"/>
            <circle className="cs-pin" r={current?11:8}/>
            <text x={side*17} y="10" textAnchor={side===-1?'end':'start'}>{p.name}</text>
          </g>
        })}
        <g transform={'translate('+cx+','+cy+')'} pointerEvents="none">
          <rect x="-5" y="-6" width="10" height="12" fill="none" stroke="#14262e" strokeWidth="2.5"/>
          <circle r="17" className="cs-cursor"/>
          <circle r="15" fill="none" stroke="white" strokeWidth="3"/>
        </g>
      </svg>
      <div className="cs-compass" aria-label="上北下南">↑ 北</div>
    </div>
    <div className="cs-step">
      <small>移动半度</small>
      {dirs.map(([key,name,dx,dy,Icon])=>{
        const target=neighbour(field,index,dx,dy)
        return <button key={key} aria-label={'向'+name+'移动半度'} disabled={target===null}
          onClick={()=>target!==null&&move(target)}><Icon size={17}/></button>
      })}
    </div>
    {notice&&<span className="cs-notice" role="status">{notice}</span>}
  </>
}
