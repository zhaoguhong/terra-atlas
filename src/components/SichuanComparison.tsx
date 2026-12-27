import {useId,useState} from 'react'
import {useLabState} from '../lib/lab-state'
import {useStudyDialog} from './useStudyDialog'
import {Layers,X} from 'lucide-react'
import population from '../../public/population/source.json'
import './SichuanComparison.css'

// Both tile sets use Web Mercator. This fixed extent fits inside one tile at each native zoom.
const worldX=(lon:number)=>(lon+180)/360
const worldY=(lat:number)=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2
const west=worldX(100.5),east=worldX(110),north=worldY(33.5),south=worldY(27.7)
const width=east-west,height=south-north
const percent=(fraction:number)=>fraction*100+'%'
function tileAt(zoom:number,folder:string,ext:string){
  const count=2**zoom,x=Math.floor(west*count),y=Math.floor(north*count)
  return {src:import.meta.env.BASE_URL+folder+'/'+zoom+'/'+x+'/'+y+'.'+ext,style:{
    left:percent((x/count-west)/width),top:percent((y/count-north)/height),
    width:percent(1/count/width),height:percent(1/count/height),
  }}
}
const relief=tileAt(4,'terrain','jpg'),density=tileAt(population.maxzoom,'population','png')
const cities=[{name:'成都',lon:104.07,lat:30.67},{name:'重庆',lon:106.55,lat:29.56}]

export default function SichuanComparison(){
  const title=useId()
  const [open,setOpen]=useState(false)
  const dialog=useStudyDialog(open)
  // Remember an explicit split, even across devices with a different default.
  const [saved,setSplit]=useLabState<number|null>('sichuan-split',null,
    n=>n===null||typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=100)
  const split=saved??50
  const [attempt,retry]=useState({relief:0,density:0})
  const [holding,setHolding]=useState(false)
  const [failed,setFailed]=useState({relief:false,density:false})
  function retryFailed(){
    retry(n=>({relief:n.relief+Number(failed.relief),density:n.density+Number(failed.density)}))
    setFailed({relief:false,density:false})
  }
  const boundary=holding?0:split
  function show(){
    if(saved===null)setSplit(matchMedia('(pointer: coarse)').matches?100:50)
    setHolding(false)
    if(failed.relief||failed.density)retryFailed()
    setOpen(true)
  }
  return <>
    <button className="secondary-button" aria-haspopup="dialog" onClick={show}><Layers size={15}/>对照四川盆地的地形与人口</button>
    {saved!==null&&<small className="sichuan-summary">地形 {split}% · 人口图 {100-split}%</small>}
    {open&&<dialog className="sichuan-comparison" ref={dialog} aria-labelledby={title} onClose={()=>setOpen(false)}>
      <header><h2 id={title}>四川盆地 · 地形与人口</h2><button className="icon-button" aria-label="关闭地形与人口对照" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
      <div className="sichuan-map" style={{aspectRatio:width/height}}>
        <img alt="四川盆地及周边地形" key={attempt.relief} {...relief} onError={()=>setFailed(f=>({...f,relief:true}))}/>
        <div className="sichuan-population" style={{clipPath:'inset(0 0 0 '+boundary+'%)'}}>
          <img alt="2020 年人口密度分布" key={attempt.density} {...density} onError={()=>setFailed(f=>({...f,density:true}))}/>
        </div>
        {cities.map(city=><span key={city.name} className="sichuan-city" style={{left:percent((worldX(city.lon)-west)/width),top:percent((worldY(city.lat)-north)/height)}}>{city.name}</span>)}
        {boundary>0&&<span className="sichuan-label">地形</span>}
        {boundary<100&&<span className="sichuan-label right">人口密度</span>}
        <span className="sichuan-divider" style={{left:boundary+'%'}} aria-hidden="true"><b>‹ ›</b></span>
        <input type="range" min="0" max="100" aria-label="地形与人口分隔线" aria-valuetext={'地形占 '+split+'%'} value={split} onChange={event=>setSplit(Number(event.target.value))}/>
      </div>
      <div className="sichuan-actions"><span>左右拖动分隔线，对照同一位置。</span>
        <button className="secondary-button" onPointerDown={event=>{
          if(event.button!==0)return
          event.currentTarget.setPointerCapture(event.pointerId)
          setHolding(true)
        }} onPointerUp={()=>setHolding(false)} onLostPointerCapture={()=>setHolding(false)} onPointerCancel={()=>setHolding(false)}
        onKeyDown={event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();setHolding(true)}}}
        onKeyUp={()=>setHolding(false)} onBlur={()=>setHolding(false)}>按住看人口</button>
      </div>
      {(failed.relief||failed.density)&&<p role="alert">{failed.relief&&failed.density?'两张图都':failed.density?'人口图':'地形图'}未能加载。<button className="secondary-button"
        onClick={retryFailed}>重新加载对照图</button></p>}
      <p>人口密度（人/km²）</p>
      <div className="sichuan-legend">{population.legend.map(bin=><span key={bin.min}><i style={{background:bin.color}}/>{bin.max===null?bin.min+'+':bin.min+'–'+bin.max}</span>)}</div>
      <small>地形 © Natural Earth · 人口 JRC GHS-POP，2020 年，0.5° 格网。零值与缺测格网均留白。</small>
    </dialog>}
  </>
}
