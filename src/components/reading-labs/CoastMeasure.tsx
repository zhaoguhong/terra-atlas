import {useMemo,type MouseEvent} from 'react'
import {ArrowLeftRight,ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react'
import {useLabState} from '../../lib/lab-state'
import {coasts,initial,kmText,lead,length,results,scales,sources,title,trace,valid,vertices,
  type Coast,type Scene,type Trace} from './CoastMeasureModel'
import './CoastMeasure.css'

function Endpoint({point:[x,y],name}:{point:number[];name:string}){
  const lx=x+(x<200?-23:23),ly=y+(y<125?-12:12)
  return <g className="cm-end">
    <path d={`M${x},${y}L${lx},${ly}`}/>
    <circle cx={lx} cy={ly} r="13"/>
    <text x={lx} y={ly+5} textAnchor="middle">{name}</text>
  </g>
}

function Outline({coast}:{coast:Coast}){
  const land=useMemo(()=>coast.land.map(ring=>'M'+vertices(ring)+'Z').join(''),[coast])
  return <path d={land} transform={'scale('+400/coast.width+')'} className="cm-land" fillRule="evenodd"/>
}

function CoastChart({view,index,pick}:{view:Trace;index:number;pick:(n:number)=>void}){
  const {coast,scale,points,reverse,km,legs}=view
  const route=vertices(points),active=legs[index],origin=points[index]
  const shore=useMemo(()=>vertices(coast.line.map(([x,y])=>[x*scale,y*scale])),[coast,scale])
  // The same steps can be browsed with the slider or arrow buttons. A tap
  // can also pick a piece of the actual shore, even far from the straight line.
  function tap(e:MouseEvent<SVGSVGElement>){
    const box=e.currentTarget.getBoundingClientRect()
    const x=(e.clientX-box.left)*400/box.width,y=(e.clientY-box.top)*320/box.height
    let nearest=-1,limit=18*400/box.width
    function consider([ax,ay]:number[],[bx,by]:number[],id:number){
      const dx=bx-ax,dy=by-ay
      const t=Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)))
      const gap=Math.hypot(ax+t*dx-x,ay+t*dy-y)
      if(gap<limit){limit=gap;nearest=id}
    }
    legs.forEach(({arc},i)=>{
      for(let j=1;j<arc.length;j++)consider(arc[j-1],arc[j],i)
      consider(points[i],points[i+1],i)
    })
    if(nearest>=0)pick(nearest)
  }
  return <svg className="cm-chart" viewBox="0 0 400 320" role="img" onClick={tap}
    aria-label={`${coast.sea}${coast.name}的大陆岸线和测量折线。图宽 ${coast.width/1000} 千米，北朝上。第 ${index+1} 跨沿岸 ${kmText(active.along)} 千米，直量 ${kmText(active.span)} 千米。`}>
    <Outline coast={coast}/>
    <circle className="cm-radius" cx={origin[0]} cy={origin[1]} r={km*1000*scale}/>
    <g strokeLinejoin="round" strokeLinecap="round" fill="none">
      <polyline className="cm-shore" points={shore}/>
      <polyline className="cm-bend" points={vertices(active.arc)}/>
      <polyline className="cm-gap" points={route}/>
      <polyline className="cm-route" points={route}/>
      <polyline className="cm-current" points={vertices(points.slice(index,index+2))}/>
    </g>
    <Endpoint point={points[0]} name={reverse?'B':'A'}/>
    <Endpoint point={points[points.length-1]} name={reverse?'A':'B'}/>
    <g className="cm-nodes">{points.map(([x,y],i)=>
      <circle key={i} cx={x} cy={y} r={i===index||i===index+1?5:km<=10?2.7:3.5}/>)}</g>
    <circle className="cm-pivot" cx={origin[0]} cy={origin[1]} r="8"/>
    <g className="cm-key">
      <path d="M25 37L31 16L37 37L31 33Z"/>
      <text x="31" y="56" textAnchor="middle">北</text>
      <text x="20" y="286">20 千米</text>
      <path d={'M21 293v6h'+(20000*scale)+'v-6'} fill="none" stroke="currentColor" strokeWidth="2.6"/>
    </g>
  </svg>
}

function Method({coast}:{coast:Coast}){
  return <details className="cm-method">
    <summary>岸段端点、量法与数据来源</summary>
    <p>在 Natural Earth 的 1:1000 万陆地轮廓上，从 A 沿同一条大陆岸线逐边累加，到 200 千米处截出 B。四段彼此独立，附近岛屿只作位置参照。切换岸段时，图的比例尺也会变。</p>
    <p><strong>{coast.sea} · {coast.name}</strong> 的两个端点约在</p>
    {coast.ends.map(([x,y],i)=><div key={i}><b>{i?'B':'A'}</b>　东经 {x.toFixed(3)}°，北纬 {y.toFixed(3)}°</div>)}
    <p>以当前落点为圆心、尺长为半径，沿岸往前找第一次碰到圆周的地方，作为下一落点。剩下的岸线都在圆内时，最后只加到终点的直距。长尺可能跨过水面，也可能穿过陆地。换个起点，落点会变，读数也可能变。</p>
    <p>距离按 WGS84 椭球上的最短路径计算。图用当地等距方位投影，虚圆近似表示一尺范围。数字保留一位小数方便比较。这张概化地图省去了许多小弯，河口依图上画法处理，读数不能当作实际海岸线长度或通行距离。</p>
    {sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}
  </details>
}

export default function CoastMeasure(){
  const [state,setState]=useLabState<Scene>('coast-measure',initial,valid)
  const {km,reverse,circle}=state
  const coast=coasts.find(c=>c.id===state.coast)!
  const view=useMemo(()=>trace(coast,km,reverse),[coast,km,reverse])
  const {legs,total,tail,largest}=view
  const index=state.step<0?largest:state.step
  const selected=legs[index],count=legs.length-1
  const pick=(step:number)=>setState(last=>({...last,step}))
  const apply=(patch:Partial<Scene>)=>setState(last=>({...last,step:-1,...patch}))
  const from=reverse?'B':'A',to=reverse?'A':'B'
  return <section className={'cm-lab'+(circle?'':' cm-hide-circle')} aria-label="海岸线测量实验">
    <header>
      <h3>{title}</h3>
      <button type="button" aria-label="重置岸线测量" onClick={()=>setState(initial)}><RotateCcw size={16}/></button>
    </header>
    <p>{lead}</p>
    <div className="cm-sizes" role="group" aria-label="尺长">
      <span>尺长</span>
      {scales.map(size=><button type="button" key={size} aria-pressed={size===km} aria-label={size+' 千米'} onClick={()=>apply({km:size})}>{size}</button>)}
      <span>千米</span>
    </div>
    <div className="cm-grid">
      <div className="cm-map">
        <div className="cm-place">
          <strong>{coast.name}</strong>
          <button type="button" aria-label={'从 '+to+' 端重新量'} onClick={()=>apply({reverse:!reverse})}>
            {from} → {to} <ArrowLeftRight size={15}/> 换起点
          </button>
        </div>
        <CoastChart view={view} index={index} pick={pick}/>
        <div className="cm-legend">
          <span>原岸线</span><span>直尺</span>
          <label><input type="checkbox" checked={circle} onChange={e=>setState({...state,circle:e.target.checked})}/>一尺范围</label>
        </div>
      </div>
      <div className="cm-compare" role="group" aria-label="选择岸段，比较四段测量结果">
        {coasts.map(c=>{
          const value=results(c,km,reverse).total
          return <button key={c.id} type="button" aria-pressed={coast===c} onClick={()=>apply({coast:c.id})}>
            <span className="cm-name"><small>{c.sea}</small> {c.name}</span>
            <span><b>{kmText(value)}</b> 千米</span>
            <span className="cm-track" aria-hidden="true"><i style={{width:value/length*100+'%'}}/></span>
          </button>
        })}
      </div>
      <div className="cm-track-step">
        <div className="cm-step-buttons">
          <button type="button" aria-label="上一跨" disabled={!index} onClick={()=>pick(index-1)}><ChevronLeft size={17}/></button>
          <input type="range" min={1} max={legs.length} disabled={legs.length===1} value={index+1} aria-label="逐跨查看"
            aria-valuetext={'第 '+(index+1)+' 跨，共 '+legs.length+' 跨'} onChange={e=>pick(Number(e.target.value)-1)}/>
          <button type="button" aria-label="下一跨" disabled={index===count} onClick={()=>pick(index+1)}><ChevronRight size={17}/></button>
        </div>
        <p aria-live="polite" aria-atomic="true" className="cm-focus">
          第 {index+1} / {legs.length} 跨{index===count?'（尾段）':''}，沿岸 <b>{kmText(selected.along)}</b> 千米，直量 <b>{kmText(selected.span)}</b> 千米。
        </p>
        {count>0&&<button type="button" className="cm-most" onClick={()=>pick(index===largest?(index?0:1):largest)}>
          {index===largest?(index?'从第一跨看起':'看看下一跨'):'找出差值最大的一跨'}
        </button>}
      </div>
      <div className="cm-result" aria-live="polite" aria-atomic="true">
        <strong>{from} 端起量，共 <b>{kmText(total)}</b> 千米</strong>
        <p>{count?'量满 '+count+' 尺，每尺 '+km+' 千米，再加尾段 '+kmText(tail)+' 千米。':'岸线没有走出一尺范围，只量两端直距。'}</p>
        {count>0&&<p>{index===count?'余下的岸线都在一尺以内，尾段直接连到 '+to+'。':'从圆心沿岸走，第一次离开圆心 '+km+' 千米的地方就是下一落点。'}</p>}
        <p>{coast.note}</p>
      </div>
    </div>
    <Method coast={coast}/>
  </section>
}
