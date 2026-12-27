import {useMemo,type KeyboardEvent,type PointerEvent} from 'react'
import {ArrowUp,RotateCcw} from 'lucide-react'
import copy from '../../../data/reading/explore/contours.json'
import {useLabState} from '../../lib/lab-state'
import {anchors,contours,coordinate,grids,keyboard,preset,profile,valid,type Grid,type View} from './ContoursModel'
import {Relief} from './ContoursRelief'
import './Contours.css'

type Move=(next:View)=>void
const initial=preset(0)
const pct=(n:number)=>n+'%'
const distance=(metres:number,n:number)=>(metres*n/1000).toFixed(2)
const spans=[[0,8],[32,40]]

function controls(view:View,set:Move,map:boolean){
  const g=grids[view.scene]
  function pick(e:PointerEvent<HTMLDivElement>){
    const rect=e.currentTarget.getBoundingClientRect()
    const index=(f:number,n:number)=>Math.round(Math.max(0,Math.min(1,f))*n)
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
    const cut=map?index(g.vertical?x:y,g.limit):view.cut
    const point=index(map&&g.vertical?y:x,g.end)
    if(cut!==view.cut||point!==view.point)set({...view,point,cut})
  }
  return {
    role:'slider',tabIndex:0,'aria-valuemin':0,
    'aria-valuemax':map?g.limit:g.end,
    'aria-valuenow':map?(g.vertical?view.cut:g.limit-view.cut):view.point,
    'aria-orientation':map&&!g.vertical?'vertical' as const:'horizontal' as const,
    onKeyDown:(e:KeyboardEvent<HTMLDivElement>)=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return
      const next=keyboard(view,map,e.key)
      if(next){e.preventDefault();set(next)}
    },
    onPointerDown:(e:PointerEvent<HTMLDivElement>)=>{
      if(e.button!==0||!e.isPrimary)return
      e.currentTarget.setPointerCapture(e.pointerId)
      if(e.pointerType!=='touch')pick(e)
    },
    onPointerMove:(e:PointerEvent<HTMLDivElement>)=>{
      if(e.currentTarget.hasPointerCapture(e.pointerId)&&(!map||e.pointerType!=='touch'))pick(e)
    },
    onPointerUp:(e:PointerEvent<HTMLDivElement>)=>{
      if(e.currentTarget.hasPointerCapture(e.pointerId))pick(e)
    },
  }
}

function MapView({view,move,reading}:{view:View;move:Move;reading:string}){
  const {scene,cut,point}=view
  const g=grids[scene],base=copy.scenes[scene]
  const lines=useMemo(()=>contours(g),[g])
  const labels=useMemo(()=>anchors(lines,scene),[lines,scene])
  const across=100*cut/g.limit
  const along=(n:number)=>100*n/g.end
  const xy=(n:number)=>g.vertical?
    {left:pct(across),top:pct(along(n))}:{left:pct(along(n)),top:pct(across)}
  const offset='calc('+pct(across)+(across<23?' + ':' - ')+'18px)'
  const end=(at:string)=>g.vertical?{left:offset,top:at}:{top:offset,left:at}
  const a=xy(0),b=xy(g.end)
  return <div className="ct-pane">
    <div className="ct-caption">
      <strong>等高距 {g.interval} 米</strong>
      <span>图宽约 {distance(coordinate(g,0,g.ymax/2).metres,g.xmax)} 公里</span>
      <span className="ct-north"><ArrowUp size={14} aria-hidden="true"/>北</span>
    </div>
    <div className="ct-map ct-plot" aria-label="在等高线图上移动剖面线"
      aria-valuetext={reading} {...controls(view,move,true)}>
      <Relief grid={g} lines={lines}/>
      {labels.map(({x,y,level},i)=>{
        const axis=(g.vertical?x:y)*100/g.limit
        const gap=Math.abs(axis-across),fraction=(g.vertical?y:x)/g.end
        // Leave room for the moving point and for the two end letters.
        const nearEnd=(fraction<.2||fraction>.8)&&(axis>across)===(across<23)&&gap<30
        return gap>9&&!nearEnd&&<span className={'ct-height'+(gap<14?' ct-tight':'')} key={i}
          style={{left:pct(100*x/g.xmax),top:pct(100*y/g.ymax)}}>{level}</span>
      })}
      <svg className="ct-track" aria-hidden="true">
        <line x1={a.left} y1={a.top} x2={b.left} y2={b.top} stroke="#fdf9ec" strokeWidth="4"/>
        <line x1={a.left} y1={a.top} x2={b.left} y2={b.top} stroke="#173735" strokeWidth="2" strokeDasharray="6 3"/>
        {scene===0&&cut===base.cut&&spans.map(([start,end])=>
          <line key={start} x1={pct(along(start))} x2={pct(along(end))} y1={a.top} y2={a.top}
            stroke="#ffdf54" strokeWidth="5"/>)}
      </svg>
      <span className="ct-end" style={end('13px')}>A</span>
      <span className="ct-end" style={end('calc(100% - 13px)')}>B</span>
      {cut===base.cut&&base.jumps.map(j=><i key={j.point} className="ct-stop" style={xy(j.point)}/>)}
      <i className="ct-target" style={xy(point)}/>
    </div>
  </div>
}

function axis(grid:Grid,values:number[]){
  const min=Math.min(...values),max=Math.max(...values),d=grid.interval
  const lo=Math.floor(min/d-.12)*d,hi=Math.ceil(max/d+.12)*d
  const count=Math.round((hi-lo)/d)
  const labelEvery=Math.ceil(count/4)
  return {ticks:Array.from({length:count+1},(_,i)=>({
    h:lo+d*i,label:i===count||i%labelEvery===0&&count-i>=labelEvery
  })),height:(h:number)=>100*(hi-h)/(hi-lo)}
}

function Profile({view,move,values,metres,reading}:{view:View;move:Move;values:number[];metres:number;reading:string}){
  const {scene,cut,point}=view
  const g=grids[scene],base=copy.scenes[scene]
  const {ticks,height}=axis(g,values)
  const x=(i:number)=>100*i/g.end
  const y=(i:number)=>height(values[i])
  const path=(a:number,b:number)=>'M'+values.slice(a,b+1).map((_,i)=>x(a+i)+','+y(a+i)).join('L')
  const line=path(0,g.end)
  return <div className="ct-pane">
    <div className="ct-caption"><strong>地形剖面</strong><span className="ct-unit">海拔（米）</span>
      <span className="ct-compact">海拔 <b>{values[point]}</b> 米</span>
    </div>
    <div className="ct-frame">
      <div className="ct-profile ct-plot" {...controls(view,move,false)}
        aria-label="沿剖面选点" aria-valuetext={reading}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={line+'L100,100H0Z'} fill="var(--ct-slope)"/>
          {ticks.map(t=><line key={t.h} x1={0} x2={100} y1={height(t.h)} y2={height(t.h)}
            stroke="var(--ct-grid)" vectorEffect="non-scaling-stroke" strokeDasharray="2 3"/>)}
          <path d={line} fill="none" stroke="var(--ct-outline)" strokeWidth="2.4"
            strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
          {scene===0&&cut===base.cut&&spans.map(([a,b])=>
            <path key={a} d={path(a,b)} stroke="#de9918" strokeWidth="5" fill="none" vectorEffect="non-scaling-stroke"/>)}
          <line x1={x(point)} x2={x(point)} y1={0} y2={100} stroke="var(--ct-dot)" vectorEffect="non-scaling-stroke"/>
        </svg>
        {ticks.map(t=>t.label&&<span key={t.h} className="ct-tick" style={{top:pct(height(t.h))}}>{t.h}</span>)}
        {cut===base.cut&&base.jumps.map(j=><i key={j.point} className="ct-stop" style={{left:pct(x(j.point)),top:pct(y(j.point))}}/>)}
        <i className="ct-target" style={{left:pct(x(point)),top:pct(y(point))}}/>
      </div>
      <div className="ct-axis"><span>A {g.vertical?'北':'西'}</span><span>约 {distance(metres,g.end)} 公里</span><span>{g.vertical?'南':'东'} B</span></div>
    </div>
  </div>
}

export default function Contours(){
  const [view,set]=useLabState('contours',initial,valid)
  const {scene,cut,point}=view
  const g=grids[scene],base=copy.scenes[scene]
  const values=useMemo(()=>profile(g,cut),[g,cut])
  const location=coordinate(g,g.vertical?cut:point,g.vertical?point:cut)
  const metres=coordinate(g,0,g.vertical?g.ymax/2:cut).metres
  const fromA=distance(metres,point)
  const reading='距 A 点约 '+fromA+' 公里，海拔 '+values[point]+' 米'
  const place=location.lon.toFixed(4)+'°E · '+location.lat.toFixed(4)+'°N'
  const atPreset=cut===base.cut
  return <section className="ct-lab" aria-label={copy.title}>
    <div className="ct-head">
      <h3>{copy.title}</h3>
      <button aria-label="还原富士山剖面" onClick={()=>set(initial)}><RotateCcw size={16} aria-hidden="true"/></button>
    </div>
    <div className="ct-options" role="group" aria-label="观察富士山">
      {copy.scenes.map((s,i)=><button key={s.label} aria-pressed={scene===i} onClick={()=>set(preset(i))}>{s.label}</button>)}
    </div>
    <div className="ct-pair">
      <MapView view={view} move={set} reading={place+'，'+reading}/>
      <Profile view={view} move={set} values={values} metres={metres} reading={reading}/>
    </div>
    <div className="ct-readout" aria-live="polite" aria-atomic="true">
      <span>海拔 <b>{values[point]}</b> 米</span><span>距 A 点约 {fromA} 公里</span><small>{place}</small>
    </div>
    <div className="ct-hint">{copy.hint}</div>
    <div className="ct-jumps" role="group" aria-label="定位到示例剖面">
      {base.jumps.map(j=><button key={j.label} aria-pressed={atPreset&&point===j.point}
        onClick={()=>set(preset(scene,j.point))}>{j.label}</button>)}
    </div>
    {atPreset?<p>{base.explain}</p>:<p>这条剖面线上，最高的样点海拔 {Math.max(...values)} 米，最低的样点海拔 {Math.min(...values)} 米。点上面的“{base.jumps[0].label}”可以回到示例剖面。</p>}
    <details>
      <summary>怎样读图？高程从哪里来？</summary>
      <p>{copy.reading}</p>
      <p>键盘操作时，在地图上按方向键向东、西、南、北移动，在剖面上按左右键沿线逐点查看。Home 和 End 可跳到两端。</p>
      <p>{copy.processing}</p>
      <p>{copy.limits}</p>
      <p>{copy.sources[0].credit}</p>
      <ul>{copy.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
    </details>
  </section>
}
