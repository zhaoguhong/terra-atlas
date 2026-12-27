import {useLabState} from '../../lib/lab-state'
import {fronts,sources} from '../../../data/reading/explore/weather-front.json'
import {Sketch,Sources} from './SectionSketch'

type Area={x:number;y:number;width:number;height:number}
function Cloud({x,y,width,height}:Area){
  return <g transform={`translate(${x} ${y}) scale(${width/100} ${height/50})`}>
    <path fill="var(--sec-cloud)" stroke="var(--ink-muted)" vectorEffect="non-scaling-stroke"
      d="M13 50Q-10 43 9 30Q5 16 26 16C29 -7 66 -5 70 17Q92 10 90 32Q111 45 87 50Z"/>
  </g>
}
function Rain({x,width,top,bottom}:{x:number;width:number;top:number;bottom:number}){
  return <g stroke="var(--sec-cold)" strokeWidth="2.5" strokeLinecap="round">
    {Array.from({length:Math.floor(width/13)},(_,i)=>
      <path key={i} d={`M${x+i*13} ${top+i%3*4}l-9 ${bottom-top-12}`} strokeDasharray="9 12"/>)}
  </g>
}
function Air({id,wet,label}:{id:string;wet:boolean;label:string}){
  const conditions=wet?'可能有降水':'未达到饱和'
  if(id==='orographic')return <Sketch label={label}
    tags={[{x:101,y:31,text:conditions},{x:133,y:212,text:'迎风坡'},{x:335,y:212,text:'背风坡'},{x:379,y:55,text:'下沉增温'}]}
    arrows={[{d:'M22 182Q98 175 178 68',tone:'cold'},{d:'M223 44Q272 14 319 85T434 174',tone:'wind'}]}>
    <path className="sec-upper" d="M0 229L56 219L138 174L177 128L217 93L242 66L319 155L373 195L460 228V248H0Z"/>
    <path fill="var(--surface)" d="M202 106L242 66L277 107L251 96L239 110L221 99Z"/>
    {wet&&<>
      <Rain x={76} width={54} top={103} bottom={178}/>
      <Rain x={130} width={52} top={92} bottom={146}/>
      <Cloud x={52} y={47} width={154} height={54}/>
    </>}
  </Sketch>
  const cold=id==='cold'
  return <Sketch label={label}
    tags={cold?[{x:94,y:154,text:'冷空气'},{x:367,y:142,text:'暖空气'},{x:198,y:31,text:wet?'积雨云':conditions},{x:233,y:238,text:'锋面触地处'}]:
      [{x:93,y:136,text:'暖空气'},{x:379,y:171,text:'冷空气'},{x:284,y:29,text:wet?'层状云':conditions},{x:133,y:238,text:'锋面触地处'}]}
    arrows={cold?[{d:'M34 188H157',tone:'cold'},{d:'M382 178Q250 178 211 67',tone:'wind'}]:
      [{d:'M45 166Q163 95 357 74',tone:'wind'},{d:'M244 193H422',tone:'cold'}]}>
    <rect width={460} height={213} fill="var(--sec-warm)"/>
    <path d={cold?'M0 86Q173 83 233 213H0Z':'M133 213Q287 141 460 123V213Z'} fill="var(--sec-air)" stroke="var(--sec-cold)" strokeWidth={2}/>
    <rect y="213" width={460} height={35} fill="var(--sec-upper)"/>
    {wet&&(cold?<><Rain x={166} width={102} top={116} bottom={209}/>
      <Cloud x={139} y={44} width={120} height={77}/></>:<>
      <Rain x={168} width={173} top={91} bottom={210}/>
      <Cloud x={99} y={42} width={330} height={50}/></>)}
  </Sketch>
}

export default function WeatherFront(){
  const [id,set]=useLabState<string>('weather-front','cold',v=>fronts.some(f=>f.id===v))
  const [wet,moisten]=useLabState<boolean>('rising-moisture',true,v=>typeof v==='boolean')
  const current=fronts.find(f=>f.id===id)!
  return <section className="reading-experiment sec" aria-label="锋面与地形雨切面实验">
    <h3>空气上升了，地面就会下雨吗？</h3>
    <p>保持气流上升的路径不变，比较水汽充足和空气较干的两种情形。</p>
    <div className="sec-buttons sec-three" role="group" aria-label="选择天气抬升机制">
      {fronts.map(f=><button type="button" key={f.id} aria-pressed={f.id===id} onClick={()=>set(f.id)}>{f.name}</button>)}
    </div>
    <div className="sec-view"><b>{current.name}剖面</b><span>示意图 · {wet?'水汽充足':'空气较干'}</span></div>
    <Air id={id} wet={wet} label={current.name+'。'+current.wind+(wet?current.moist:current.dry)}/>
    <div className="sec-buttons" role="group" aria-label="上升空气的水汽条件">
      <button type="button" aria-pressed={wet} onClick={()=>moisten(true)}>水汽充足</button>
      <button type="button" aria-pressed={!wet} onClick={()=>moisten(false)}>空气较干</button>
    </div>
    <div className="sec-note" aria-live="polite"><p>{current.wind}</p><p>{wet?current.moist:current.dry}</p></div>
    <small>云雨位置表示一种可能。实际降水还受上升速度、大气稳定程度和云滴、冰晶长大过程的影响。</small>
    <Sources sources={sources}/>
  </section>
}
