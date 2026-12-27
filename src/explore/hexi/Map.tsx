import {memo, useId, useRef, type KeyboardEvent, type PointerEvent} from 'react'
import {Navigation2} from 'lucide-react'
import {asset, cells, col, columns, description, height, nextCell, other, row, rows, stops, width,
  type Frame, type Layer, type Pair, type Water} from './model'

export type Cartography = {
  water?: Water
  focus?: string
  layer: Layer
  rivers: boolean
  failed: (name:string)=>void
}
const rainColors = ['#eac898','#ccd5a0','#8fc4ac','#58a8b6','#3879a0','#454c86']
const cityPosition = (u:number,v:number) => ({left:u*100+'%', top:v*100+'%'})
const labels = [
  {text:'党河',u:.099,v:.35},
  {text:'疏勒河',u:.044,v:.174},
  {text:'讨赖河',u:.422,v:.449},
  {text:'黑河',u:.591,v:.185},
  {text:'石羊河',u:.89,v:.59},
]

const screen = (i: number) => [col(i)*100,row(i)*129,100,129].join(' ')
const Vegetation = memo(function Vegetation({layer, failed, index}:Pick<Cartography,'layer'|'failed'> & {index?: number}) {
  const style = index===undefined ? undefined : {
    width:columns*100+'%', height:rows*100+'%', left:-col(index)*100+'%', top:-row(index)*100+'%'
  }
  return <>
    <img className="hx-relief" style={style} alt="" draggable={false}
      src={asset+'relief.webp'} onError={()=>failed('relief')} />
    {(layer==='crop' || layer==='grass') && <img key={layer} className={'hx-'+layer} alt="" style={style} draggable={false}
      src={asset+(layer==='crop'?'crops.png':'grass.png')} onError={()=>failed(layer)} />}
    {layer==='rain' && <svg className="hx-weather" viewBox={index===undefined?'0 0 '+width+' '+height:screen(index)}
      preserveAspectRatio="none">
      {(index===undefined ? cells : [cells[index]]).map((cell,i)=>{
        const at = index??i
        return <rect key={at} x={col(at)*100} y={row(at)*129} width="100" height="129"
          fill={rainColors[Math.min(5,Math.floor(cell.rain/100))]}/>
      })}
    </svg>}
  </>
})

const Waterways = memo(function Waterways({index,water,rivers,focus}: Pick<Cartography,'water'|'rivers'|'focus'> & {index?: number}) {
  const local = index!==undefined
  return <svg className="hx-water" viewBox={local?screen(index):'0 0 '+width+' '+height}
    preserveAspectRatio="none" fill="none">
    {rivers && water?.paths.map(({id,d})=><path key={id} d={d} data-river={id}
      data-focus={!focus?'all':id===focus?'this':'other'} vectorEffect="non-scaling-stroke"/>)}
    {(water?.cities || stops).map(({name,u,v,index:cell})=>
      (!local || index===cell) && <circle key={name} cx={width*u} cy={height*v} r={local?2.8:7} vectorEffect="non-scaling-stroke"/>)}
  </svg>
})

export const MapLayers = memo(function MapLayers({index,...cartography}: Cartography & {index?: number}) {
  return <span className="hx-layers" data-local={index!==undefined} aria-hidden="true">
    <Vegetation index={index} layer={cartography.layer} failed={cartography.failed}/>
    <Waterways index={index} {...cartography}/>
  </span>
})

const Names = memo(function Names({water,rivers,a,b,answers}: Pick<Cartography,'water'|'rivers'> & Pair & {
  answers?: Set<number>
}) {
  return <div className="hx-names" aria-hidden="true">
    {![a,b].some(i=>col(i)>columns-4 && row(i)<2) &&
      <span className="hx-north">北<Navigation2 size={21} fill="currentColor"/></span>}
    {![a,b].some(i=>col(i)<5 && row(i)>=rows-2) &&
      <span className="hx-scale">约 100 公里</span>}
    <span className="hx-mountains">祁 连 山</span>
    {(water?.cities || stops).map(({name,u,v,index})=>
      <span className="hx-city" data-hit={index} data-name={name}
        style={cityPosition(u, a===index || b===index || answers?.has(index) ? row(index)/rows : v)} key={name}>{name}</span>)}
    {rivers && water && labels.map(({text,u,v})=><span className="hx-river-name"
      data-name={text} key={text} style={cityPosition(u,v)}>{text}</span>)}
  </div>
})

export const RainKey = memo(function RainKey() {
  return <div className="hx-rain-key">
    <span>年降水 · 毫米</span>
    <div>{rainColors.map((color,i)=><i key={color} style={{backgroundColor:color}}>
      {i===5?'≥500':i===0?'<100':i*100+'–'+(i*100+99)}
    </i>)}</div>
  </div>
})

const summaries = cells.map((_,i)=>description(i))
const Row = memo(function Row({y, id, selected, fixed, answers}: {
  y:number; id:string; selected:number; fixed:number; answers?: Set<number>
}) {
  return <div role="row">
    {Array.from({length:columns}, (_,x)=>{
      const i = y * columns + x
      return <div id={id+i} key={i} role="gridcell" aria-selected={i===selected || i===fixed}
        data-answer={answers?.has(i)} aria-label={summaries[i]+(answers?.has(i)?'，符合条件':'')}/>
    })}
  </div>
})
type MapProps = Cartography & {
  pair: Pair
  move: Frame
  answers?: Set<number>
  choose: (i: number, frame: Frame)=>void
  activate: (f: Frame)=>void
}
export function MapArea({pair,move,answers,choose,activate,...cartography}: MapProps) {
  const drag = useRef<{id:number; frame:Frame; x:number; y:number; moving:boolean}|null>(null)
  const prefix = useId()
  const current = pair[move], fixed = pair[other(move)]
  function point(e: PointerEvent<HTMLDivElement>) {
    const {left,top,width:w,height:h} = e.currentTarget.getBoundingClientRect()
    const x = Math.min(columns-1,Math.max(0,Math.floor((e.clientX-left)*columns/w)))
    const y = Math.min(rows-1,Math.max(0,Math.floor((e.clientY-top)*rows/h)))
    return y*columns+x
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button!==0) return
    const hit = (e.target as Element).closest<HTMLElement>('[data-hit]')?.dataset.hit
    const i = hit===undefined ? point(e) : Number(hit)
    const frame = i===fixed ? other(move) : move
    drag.current = {id:e.pointerId, frame, x:e.clientX, y:e.clientY, moving:false}
    e.currentTarget.setPointerCapture(e.pointerId)
    if (i===fixed) activate(frame)
    else choose(i,frame)
  }
  function slide(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id!==e.pointerId) return
    if (!drag.current.moving && Math.hypot(drag.current.x-e.clientX,drag.current.y-e.clientY)<5) return
    drag.current.moving = true
    const index = point(e)
    if (index!==pair[drag.current.frame]) choose(index,drag.current.frame)
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id===e.pointerId) drag.current=null
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.metaKey) return
    const step: Record<string,number[]> = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
    if (step[e.key]) {
      e.preventDefault()
      const [dx,dy] = step[e.key]
      choose(nextCell(pair,move,dx,dy).target,move)
    } else if (e.key===' ' || e.key==='Enter') {
      e.preventDefault()
      activate(other(move))
    } else if (e.key==='Home' || e.key==='End') {
      e.preventDefault()
      const first = e.ctrlKey ? 0 : row(current)*columns
      const last = e.ctrlKey ? cells.length-1 : first+columns-1
      choose(e.key==='Home' ? first+(first===fixed?1:0) : last-(last===fixed?1:0),move)
    }
  }
  return <div className="hx-atlas" role="grid" aria-label="河西走廊，选择比较区域" tabIndex={0}
    aria-rowcount={rows} aria-colcount={columns} aria-multiselectable="true"
    aria-activedescendant={prefix+current} aria-describedby="hx-help" onKeyDown={key}
    onPointerDown={down} onPointerMove={slide} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
    <MapLayers {...cartography}/>
    <Names water={cartography.water} rivers={cartography.rivers} answers={answers} {...pair}/>
    <div className="hx-access" role="rowgroup">{Array.from({length:rows},(_,y)=><Row key={y} id={prefix} y={y} answers={answers}
      selected={y===row(current)?current:-1} fixed={y===row(fixed)?fixed:-1}/>)}</div>
    {(['a','b'] as const).map(frame=>{
      const i = pair[frame]
      const side = row(i)===row(pair[other(frame)]) ? i>pair[other(frame)] : frame==='b'
      const edge = side && col(i)<columns-1 ? 'right' : !side && col(i)>0 ? 'left' : row(i)>0 ? 'top' : 'bottom'
      return <div key={frame} aria-hidden="true" className={'hx-focus hx-'+frame}
        data-edge={answers?'inside':edge} data-active={move===frame}
        style={cityPosition(col(i)/columns,row(i)/rows)}><b data-hit={i}>{frame.toUpperCase()}</b></div>
    })}
  </div>
}
