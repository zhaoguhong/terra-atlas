import {useLabState} from '../../lib/lab-state'
import {memo, useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type MouseEvent} from 'react'
import {ChevronDown, ChevronLeft, ChevronRight, ChevronUp} from 'lucide-react'
import copy from '../../../data/reading/explore/river-climate.json'
import {bands, cellAt, cellCenter, decode, directions, maps, neighbor, palette, scan, summarize, thresholds,
  type Cells, type Direction, type RiverMap} from './riverClimateModel'
import './RiverClimate.css'

type Story = (typeof copy.rivers)[number]
const letters = ['A','B','C']
const labels:Record<string,string[]> = {
  nile:['east','west','west'], amazon:['west','south','south'],
  ganges:['north','south','north'], mississippi:['east','north','west'],
  congo:['east','east','south'],
}
const digit = (n:number)=>n.toFixed(1)
const degrees = ({lon,lat}:{lon:number;lat:number})=>
  Math.abs(lat).toFixed(2)+'°'+(lat>=0?'N':'S')+' '+Math.abs(lon).toFixed(2)+'°'+(lon>=0?'E':'W')
const moveKeys = [
  ['ArrowLeft','向西',ChevronLeft],['ArrowUp','向北',ChevronUp],
  ['ArrowDown','向南',ChevronDown],['ArrowRight','向东',ChevronRight],
] as const

const RainMap = memo(function RainMap({map,cells,month}:{map:RiverMap;cells:Cells;month:number}){
  const paths = bands(map,cells,month)
  const {width,height,cols,rows} = map
  const equator = map.north*24
  return <svg aria-hidden="true" viewBox={'0 0 '+width+' '+height}>
    <path d={map.land} className="rc-land" fillRule="evenodd"/>
    <g transform={'scale('+(width/cols)+' '+(height/rows)+')'} shapeRendering="crispEdges">
      {paths.map((d,i)=>d && <path key={i} d={d} fill={palette[i]}/>)}
    </g>
    <path d={map.outline} fill="none" stroke="#695e49" strokeWidth={1} vectorEffect="non-scaling-stroke"/>
    <path d={map.rivers} fill="none" stroke="#f3f5eb" strokeWidth={2.5} vectorEffect="non-scaling-stroke"/>
    <path d={map.rivers} fill="none" stroke="#07587b" strokeWidth={1.25} vectorEffect="non-scaling-stroke"/>
    {map.lakes && <path d={map.lakes} fill="#e3f6ff" stroke="#07587b" strokeWidth={1.6} fillRule="evenodd"/>}
    {equator < height && <line x1={0} x2={width} y1={equator} y2={equator} className="rc-equator" strokeDasharray="5 4" vectorEffect="non-scaling-stroke"/>}
  </svg>
})

function Methods({story,map}:{story:Story;map:RiverMap}){
  const links = ['climate','basins','rivers','lakes','land','cities',story.id,'runoff']
  if(story.id==='mississippi')links.push('missouri')
  return <details className="rc-method">
    <summary>这些雨量能说明河里有多少水吗？</summary>
    <p>{copy.methods[2]}</p>
    <p>{copy.methods[0]}</p>
    <ul>{map.points.map((point,i)=><li key={point.cell}>{story.sites[i].name}所在格中心　{degrees(cellCenter(map,point.cell))}</li>)}</ul>
    <p>{copy.methods[1]}本图采用 BasinATLAS 第 3 级分区 {story.hybas}，共 {map.count.toLocaleString('zh-CN')} 个格子。</p>
    <p>降水和汇水分区均按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> 使用。原始分区划分见 Lehner 与 Grill（2013）。河道、湖泊、海陆和城镇位置来自 Natural Earth。</p>
    <ul>{links.map(key=>{
      const {title,url} = copy.sources[key as keyof typeof copy.sources]
      return <li key={key}><a href={url} target="_blank" rel="noopener noreferrer">{title} ↗</a></li>
    })}</ul>
  </details>
}

function MapLab({story, map, month, onMonth}:{
  story:Story; map:RiverMap; month:number; onMonth:(index:number)=>void
}){
  const help = useId()
  const cells = useMemo(()=>decode(map),[map])
  const [current,setCurrent] = useLabState<number>('river-cell-'+story.id,map.points[story.id==='nile'?2:0].cell,i=>Number.isInteger(i)&&!!cells[i])
  const [outside,setOutside] = useState(false)
  const active = map.points.findIndex(p=>p.cell===current)
  const chosen = cells[current]!
  const {total,wet,peaks} = summarize(chosen)
  const center = cellCenter(map,current)
  const plotMax = Math.max(400,Math.ceil(wet/100)*100)
  const rows = story.sites.map((site,i)=>({
    name:site.name, water:site.water, cell:map.points[i].cell, letter:letters[i],
  }))
  const label = active<0?'自选格':story.sites[active].name
  const select = (index:number)=>{
    setOutside(!cells[index])
    if(cells[index])setCurrent(index)
  }
  const position = ({lon,lat}:{lon:number;lat:number})=>({
    left:((lon-map.west)*200/map.cols)+'%',top:((map.north-lat)*200/map.rows)+'%',
  })
  function pick(event:MouseEvent<HTMLButtonElement>){
    if(!event.detail){select(map.points[(active+1)%map.points.length].cell);return}
    const bounds = event.currentTarget.getBoundingClientRect()
    select(cellAt(map,(event.clientX-bounds.left)/bounds.width,(event.clientY-bounds.top)/bounds.height))
  }
  function navigate(event:KeyboardEvent<HTMLButtonElement>){
    if(event.key in directions){
      event.preventDefault()
      select(neighbor(map,current,event.key as Direction))
    } else if(['PageDown','PageUp','Home','End'].includes(event.key)){
      event.preventDefault()
      if(event.key==='Home')select(scan(cells,-1,1))
      else if(event.key==='End')select(scan(cells,0,-1))
      else select(scan(cells,current,event.key==='PageDown'?1:-1))
    }
  }
  function compare(index:number,event:MouseEvent<HTMLButtonElement>){
    select(index)
    const plot = event.currentTarget.querySelector('.rc-bars')!.getBoundingClientRect()
    if(event.detail && event.clientX>=plot.left && event.clientX<plot.right &&
      event.clientY>=plot.top && event.clientY<plot.bottom){
      onMonth(Math.floor((event.clientX-plot.left)*12/plot.width))
    }
  }
  function plot(row:typeof rows[number]){
    const rain = cells[row.cell]!
    return <button type="button" className="rc-plot" key={row.letter}
      onClick={e=>compare(row.cell,e)} aria-pressed={current===row.cell}
      aria-label={row.name+'，'+row.water+'，'+(month+1)+' 月降水 '+digit(rain[month])+' 毫米'}>
      <span className="rc-spot">{row.letter}</span>
      <span className="rc-name">{row.name}<small>{row.water}</small></span>
      <strong>{digit(rain[month])}<small>毫米</small></strong>
      <span className="rc-bars" aria-hidden="true">
        {rain.map((amount,i)=><span key={i} className={i===month?'is-current':''}
          style={{'--rain-height':amount*100/plotMax+'%'} as CSSProperties}/>)}
      </span>
    </button>
  }
  const axis = <div className="rc-axis" aria-hidden="true">{Array.from({length:12},(_,i)=><span key={i}>{i+1}</span>)}</div>
  return <>
    <div className="rc-question">{story.question}</div>
    <div className="rc-scene" data-river={story.id}>
      <div className="rc-sheet">
        <div className="rc-map">
          <button type="button" className="rc-grid" onClick={pick} onKeyDown={navigate}
            aria-label={story.name+'降水图，方向键逐格移动，回车切换城市，翻页键按行遍历'} aria-describedby={help}
            aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Enter PageUp PageDown Home End">
            <RainMap map={map} cells={cells} month={month}/>
          </button>
          <div className="rc-date" aria-hidden="true">{month+1} 月</div>
          {active<0 && <div className="rc-readout" aria-hidden="true">{digit(chosen[month])} 毫米</div>}
          <span className="rc-north" aria-hidden="true">↑ 北</span>
          {map.north*2<map.rows && <span aria-hidden="true" className="rc-zero" style={{top:(map.north*200/map.rows)+'%'}}>赤道</span>}
          {map.points.map((point,i)=><button type="button" key={point.cell} className="rc-dot"
            style={position(point)} aria-pressed={active===i} onClick={()=>select(point.cell)}
            aria-label={'定位 '+letters[i]+' '+story.sites[i].name}>
            <span>{letters[i]}</span>
            <b className={'rc-site rc-site-'+labels[story.id][i]}>
              {story.sites[i].name}
              {active===i && <small>{digit(chosen[month])} 毫米</small>}
            </b>
          </button>)}
          {active<0 && <span className="rc-cross" style={position(center)} aria-hidden="true"/>}
        </div>
        <div className="rc-legend" role="img" aria-label="月降水量分六档，下限依次为 0、10、50、100、200、300 毫米">
          {thresholds.map((min,i)=><span key={min} style={{borderTopColor:palette[i]}}>{min}{i===thresholds.length-1?'+':''}</span>)}
          <span>毫米</span>
        </div>
        <div className="rc-key"><span>干支流</span><span>汇水分区边界</span></div>
      </div>
      <div className="rc-panel">
        <div className="rc-time">
          <button type="button" aria-label="上个月" onClick={()=>onMonth((month+11)%12)}><ChevronLeft/></button>
          <label><strong>{month+1} 月</strong>
            <input type="range" aria-label="观察月份" min={1} max={12} step={1}
              value={month+1} aria-valuetext={month+1+' 月'} onChange={e=>onMonth(Number(e.target.value)-1)}/>
          </label>
          <button type="button" aria-label="下个月" onClick={()=>onMonth((month+1)%12)}><ChevronRight/></button>
        </div>
        <div className="rc-plots">{rows.map(plot)}</div>
        {axis}
        <div className="rc-scale">1 至 12 月，柱高上限 {plotMax} 毫米</div>
      </div>
    </div>
    <div className="rc-probe">
      <div role="status" aria-atomic="true">
        {outside && <div className="rc-notice">这里没有取样，仍显示原来那一格。</div>}
        <div><strong>{label}</strong>　{month+1} 月 {digit(chosen[month])} 毫米　全年 {digit(total)} 毫米</div>
        <div>格子中心 {degrees(center)}　{peaks.length===12?'各月相同':peaks.join('、')+' 月最多'}</div>
      </div>
      <div className="rc-pad" role="group" aria-label="移动到相邻格">
        {moveKeys.map(([key,name,Icon])=>{
          const next = neighbor(map,current,key)
          return <button type="button" key={key} aria-label={name+'一格'} disabled={!cells[next]}
            onClick={()=>select(next)}><Icon/></button>
        })}
      </div>
    </div>
    {active<0 && <div className="rc-free">
      <div className="rc-plots">{plot({name:'自选格',water:degrees(center),cell:current,letter:'＋'})}</div>
      {axis}
    </div>}
    <div id={help} className="rc-help">点彩色格子或按方向键另选一处。每格 0.5° × 0.5°，城市所在格的降水量不能代表整个流域。</div>
    <p className="rc-explain">{story.explain}</p>
    <Methods story={story} map={map}/>
  </>
}

export default function RiverClimate(){
  const [index,setIndex] = useLabState<number>('river-climate',0,i=>Number.isInteger(i)&&!!maps[i])
  const [month,setMonth] = useLabState<number>('river-month',6,n=>Number.isInteger(n)&&n>=0&&n<12)
  return <section className="reading-experiment river-climate" aria-label={copy.title}>
    <h3>{copy.title}</h3>
    <p>{copy.intro}</p>
    <div className="rc-pick" role="group" aria-label="选择水系">
      {copy.rivers.map((river,i)=><button key={river.id} type="button"
        onClick={()=>setIndex(i)} aria-pressed={i===index}>{river.name}</button>)}
    </div>
    <div className="rc-period">1991—2020 年 · 多年平均月降水量</div>
    <MapLab key={index} story={copy.rivers[index]} map={maps[index]} month={month} onMonth={setMonth}/>
  </section>
}
