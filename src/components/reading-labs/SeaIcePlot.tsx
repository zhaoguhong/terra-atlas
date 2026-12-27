import {useRef,type PointerEvent, type ReactNode} from 'react'
import {first,last,months,print,reading,years,type Observation,type trend} from './SeaIceModel'

const clamp=(v:number,start:number,end:number)=>Math.max(start,Math.min(end,v))
const percent=(value:number)=>value*100+'%'
const xAt=(index:number,length:number)=>(index+.5)/length
const form=(value:number)=>String(Math.round(value*1000)/1000)

function SeriesFrame({label,value,valueText,start,end,change,scale,children}:{
  label:string;value:number;valueText:string;start:number;end:number;change:(value:number)=>void;
  scale:number[];children:ReactNode
}) {
  const length=end-start+1
  const touching=useRef<{x:number;y:number}|null>(null)
  function choose(e:PointerEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect()
    const index=clamp(Math.floor((e.clientX-box.left)/box.width*length),0,length-1)
    if(start+index!==value)change(start+index)
  }
  return <div className="si-plot-wrap">
    <div role="slider" className="si-plot" tabIndex={0} aria-label={label}
      aria-valuemin={start} aria-valuemax={end} aria-valuenow={value} aria-valuetext={valueText}
      aria-description="左右方向键逐格移动，Home 和 End 跳到两端。"
      onKeyDown={e=>{
        const jump=start===1?6:10
        const keys:Record<string,number>={Home:start,End:end,ArrowLeft:value-1,ArrowDown:value-1,ArrowRight:value+1,ArrowUp:value+1,PageDown:value-jump,PageUp:value+jump}
        if(!Object.prototype.hasOwnProperty.call(keys,e.key))return
        e.preventDefault()
        change(clamp(keys[e.key],start,end))
      }}
      onPointerDown={e=>{
        if(e.button!==0 || !e.isPrimary)return
        e.currentTarget.setPointerCapture(e.pointerId)
        if(e.pointerType==='touch')touching.current={x:e.clientX,y:e.clientY}
        else choose(e)
      }}
      onPointerMove={e=>{
        if(!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId))return
        if(touching.current){
          const {x,y}=touching.current
          if(Math.abs(e.clientX-x)<Math.max(4,Math.abs(e.clientY-y)))return
          touching.current=null
        }
        choose(e)
      }}
      onPointerCancel={()=>{touching.current=null}}
      onPointerUp={e=>{
        if(touching.current && e.isPrimary && Math.abs(e.clientY-touching.current.y)<7)choose(e)
        touching.current=null
      }}>
      <div className="si-rows" aria-hidden="true">
        {scale.map((n,i)=><div key={n} className={'si-rule'+(n===0?' si-zero':'')} style={{top:percent(i/(scale.length-1))}}>
          <span>{n>0 && start!==1?'+':''}{print(n).replace('-','−')}</span>
        </div>)}
        <i className="si-cursor" style={{left:percent(xAt(value-start,length))}}/>
        {children}
        {start===1?<div className="si-months">
          {months.map(month=><span key={month} className={month===value?'si-selected':''}>{month}</span>)}
        </div>:<div className="si-years">
          {[first,1990,2000,2010,last].map(year=><span key={year} style={{left:percent(xAt(year-first,length))}}>{year}</span>)}
        </div>}
      </div>
    </div>
  </div>
}

function path(values:Observation[]){
  let d='',connected=false
  values.forEach((v,i)=>{
    if(v===null){connected=false;return}
    d+=(connected?'L':'M')+form(xAt(i,12)*1000)+' '+form(200-v/10)
    connected=true
  })
  return d
}

export function CyclePlot({north,south,year,month,change}:{
  north:Observation[];south:Observation[];year:number|null;month:number;change:(month:number)=>void
}){
  const summary=(year===null?'多年平均':year+' 年')+' '+month+' 月，北极 '+reading(north[month-1])+'，南极 '+reading(south[month-1])
  return <SeriesFrame label="沿两极曲线选择月份" value={month} valueText={summary} change={change} start={1} end={12} scale={[2000,1500,1000,500,0]}>
    <div className="si-month-column" style={{left:percent((month-1)/12)}}/>
    <svg viewBox="0 0 1000 200" preserveAspectRatio="none">
      <path className="si-north-line" d={path(north)}/>
      <path className="si-south-line" d={path(south)}/>
    </svg>
    {[north,south].map((series,n)=>series.map((v,i)=>{
      const left=percent(xAt(i,12))
      if(v===null)return n===0?<span key={i} className="si-gap" style={{left}}>缺测</span>:null
      return <i key={i} className={'si-dot '+(n?'si-ant':'si-arc')+(i+1===month?' si-dot-on':'')}
        style={{left,top:percent(1-v/2000)}}/>
    }))}
  </SeriesFrame>
}

export function TrendPlot({record,year,month,compare,change}:{record:ReturnType<typeof trend>;year:number;month:number;compare:number;change:(year:number)=>void}){
  const {ceiling,values,anomalies,start,end}=record
  const y=(v:number)=>(ceiling-v)/(2*ceiling)
  const summary=year+' 年 '+month+' 月，北极海冰范围 '+reading(values[year-first])
  return <SeriesFrame label="沿北极海冰记录选择年份" value={year} valueText={summary} change={change}
    start={first} end={last} scale={[ceiling,ceiling/2,0,-ceiling/2,-ceiling]}>
    {anomalies.map((v,i)=>{
      const left=percent(xAt(i,years.length))
      if(v===null)return <span key={i} className="si-gap" style={{left}}>{first+i} 缺测</span>
      const above=v>=0
      return <i key={i} className={'si-bar '+(above?'si-arc':'si-ant')+(year===first+i?' si-bar-on':'')}
        style={{left,width:percent(.84/years.length),top:percent(above?y(v):.5),height:percent(Math.abs(v)/(2*ceiling))}}/>
    })}
    <svg viewBox="0 0 1000 200" preserveAspectRatio="none">
      <path className="si-trend-line" d={'M'+form(500/years.length)+' '+form(y(start)*200)+'L'+form(1000-500/years.length)+' '+form(y(end)*200)}/>
    </svg>
    {[compare,year].map((chosen,i)=>{
      const value=anomalies[chosen-first]
      return value===null?null:<b key={i} className={i?'si-active-year':'si-compare-year'}
        style={{left:percent(xAt(chosen-first,years.length)),top:percent(y(value))}}/>
    })}
  </SeriesFrame>
}
