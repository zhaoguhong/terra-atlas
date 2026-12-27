import {useLayoutEffect,useRef,useState,type KeyboardEvent,type MouseEvent} from 'react'
import {RefreshCw} from 'lucide-react'
import {gradient,paint} from './field'
import {along,cellAt,display,height,latLabel,latitude,lonLabel,missing,move,position,width,type Cells,type Target} from './model'

type Props={
  month:number;field?:Int16Array|null;pacific:boolean;cells:Cells;target:Target;lock:boolean
  retry:()=>void;pick:(cell:number,byKeyboard:boolean)=>void
}

export default function OceanMap({month,field,pacific,cells,target,lock,retry,pick}:Props){
  const canvas=useRef<HTMLCanvasElement>(null)
  const [hover,inspect]=useState<number>()
  useLayoutEffect(()=>{
    const ctx=canvas.current?.getContext('2d')
    if(ctx&&field)paint(ctx,field,pacific)
  },[field,pacific])
  function cell(event:MouseEvent<HTMLCanvasElement>){
    const rect=event.currentTarget.getBoundingClientRect()
    const index=cellAt((event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height,pacific)
    return lock?along(index,cells[1-target]):index
  }
  function shift(event:KeyboardEvent<HTMLCanvasElement>){
    const keys:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
    if(!keys[event.key]||event.altKey||event.metaKey||event.ctrlKey)return
    event.preventDefault()
    if(!field)return
    const [dx,dy]=keys[event.key],step=event.shiftKey?20:1
    inspect(undefined)
    pick(move(cells[target],dx*step,dy*step),true)
  }
  const dots=cells.map(c=>position(c,pacific))
  const sameRow=latitude(cells[0])===latitude(cells[1])
  const show=hover!==undefined&&field
  const [x,y]=position(hover??0,pacific)
  return <>
    <div className="oc-map">
      <canvas ref={canvas} width={width} height={height} data-ready={!!field} tabIndex={0}
        role="application" aria-label={month+' 月海面温度图，移动 '+(target?'B':'A')+' 点'} aria-describedby="oc-keys"
        onPointerMove={e=>{if(field&&e.pointerType==='mouse')inspect(cell(e))}}
        onPointerLeave={()=>inspect(undefined)} onBlur={()=>inspect(undefined)}
        onClick={e=>{if(field){inspect(undefined);pick(cell(e),false)}}} onKeyDown={shift}/>
      {field?<div className="oc-overlay" aria-hidden="true">
        <svg viewBox="0 0 360 180" preserveAspectRatio="none">
          <path d="M60 0V180 M120 0V180 M180 0V180 M240 0V180 M300 0V180 M0 30H360 M0 60H360 M0 120H360 M0 150H360" stroke="#151c2838" strokeWidth=".35"/>
          <path d="M0 90H360" stroke="#211a27a0" strokeWidth=".5" strokeDasharray="1 2"/>
        </svg>
        {dots.map(([x,y],i)=>{
          const higher=y<.34?false:y>.66?true:i===0
          const together=Math.abs(dots[0][0]-dots[1][0])<.12&&Math.abs(dots[0][1]-dots[1][1])<.33
          const side=together&&(y<.34||y>.66)?(i===0?'left':'right'):''
          return <div key={i}>
            {(!sameRow||i===0)&&<div className="oc-parallel" style={{top:y*100+'%'}}/>}
            <div className={'oc-pin oc-point-'+i} data-current={i===target} data-up={higher} data-side={side}
              style={{left:x*100+'%',top:y*100+'%'}}>
              <span style={{marginLeft:x<.06?11:x>.94?-11:0}}>{i?'B':'A'}</span>
            </div>
          </div>
        })}
        {show&&<div className="oc-inspect" style={{left:x*100+'%',top:y*100+'%'}}>
          <span style={{transform:`translate(${x<.28?'4%':x>.72?'-104%':'-50%'},${y<.5?'28%':'-128%'})`}}>
            {latLabel(hover)}　{lonLabel(hover)}　{field[hover]===missing?'无读数':display(field[hover])+'℃'}
          </span>
        </div>}
      </div>:<div className="oc-map-state" role="status">
        {field===null?<><b>{month} 月海温图加载失败</b><button onClick={retry}><RefreshCw size={16}/>重新加载</button></>:<>正在载入 {month} 月海温图…</>}
      </div>}
    </div>
    <div className="oc-key" aria-label="海面温度色标，单位摄氏度">
      <span>海温<br/>℃</span>
      <div><i style={{background:gradient}}/>
        {[-2,5,10,15,20,25,30,35].map(v=><span key={v} style={{left:(v+2)/37*100+'%'}}>{String(v).replace('-','−')}</span>)}
      </div>
      <span><i/>无读数</span>
    </div>
  </>
}
