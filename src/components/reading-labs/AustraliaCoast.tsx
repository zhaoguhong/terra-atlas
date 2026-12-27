import {useLayoutEffect,useMemo,useRef,type CSSProperties} from 'react'
import {Minus,Plus,RotateCcw} from 'lucide-react'
import {useLabState} from '../../lib/lab-state'
import data from '../../../data/reading/explore/australia-coast.json'
import {all,cities,count,decode,defaults,estimate,picture,radius,valid,widths,type Settings} from './AustraliaCoastModel'
import './AustraliaCoast.css'

const percent=(x:number)=>(x*100).toFixed(1)+'%'
const amount=(n:number)=>n>=100000?Math.round(n/10000)+' 万':Math.round(n/1000)/10+' 万'
const marks=[
  [237,170,'start'],[179,206,'end'],[242,114,'end'],[35,158,'start'],
  [147,164,'end'],[119,13,'start'],[129,79,'middle'],[218,194,'middle'],
] as const
const scale=3
const sizes=[0,.9,1.3,1.7,2.1,2.55]

function CoastalMap({km,omit,dry}:Settings){
  const canvas=useRef<HTMLCanvasElement>(null)
  const cells=useMemo(decode,[])
  const {width,height}=picture
  const cutoff=widths.indexOf(km)
  useLayoutEffect(()=>{
    const context=canvas.current?.getContext('2d')
    if(!context)return
    const ctx=context
    function draw(){
      const ink=getComputedStyle(canvas.current!)
      const colour=(token:string)=>ink.getPropertyValue('--au-'+token).trim()
      ctx.clearRect(0,0,width*scale,height*scale)
      const coastal=colour('shore'),land=colour('land')
      // Each visible cell has 4 distance bits, 3 density bits and one
      // independent dry-climate flag. The finer counts drive the readouts.
      for(const inside of [false,true]){
        ctx.fillStyle=inside?coastal:land
        for(let i=0;i<cells.length;i++){
          const value=cells[i]
          if(value===255||((value&15)<=cutoff)!==inside)continue
          ctx.fillRect(i%width*scale,Math.floor(i/width)*scale,scale,scale)
        }
      }
      if(dry){
        ctx.fillStyle=colour('stripe')
        for(let i=0;i<cells.length;i++){
          if(cells[i]===255||!(cells[i]&128))continue
          const x=i%width,y=Math.floor(i/width)
          if((x+y)%4<1)ctx.fillRect(x*scale,y*scale,scale,scale)
        }
      }
      ctx.fillStyle=colour('settled')
      for(let i=0;i<cells.length;i++){
        const size=sizes[(cells[i]>>4)&7]
        if(!size)continue
        ctx.beginPath()
        ctx.arc((i%width+.5)*scale,(Math.floor(i/width)+.5)*scale,size,0,Math.PI*2)
        ctx.fill()
      }
    }
    draw()
    const changes=new MutationObserver(draw)
    changes.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    return ()=>changes.disconnect()
  },[cells,width,height,dry,cutoff])
  const removed=cities.filter((_,i)=>omit&(1<<i)).map(c=>c.name).join('、')
  return <div className="au-geography">
    <div className="au-map" role="img" aria-label={`澳大利亚大陆和塔斯马尼亚主岛，距海 ${km} 千米以内着绿色，人口密集处集中在东南和西南海岸。${dry?'斜纹标出干旱气候。':''}${removed?'扣除以下城市的观察圈，'+removed+'。':''}`}>
      <div className="au-plate">
        <canvas ref={canvas} width={width*scale} height={height*scale} aria-hidden="true"/>
        <svg viewBox={'0 0 '+width+' '+height} aria-hidden="true">
          {cities.map(({x,y,name},i)=>{
            const [tx,ty,anchor]=marks[i]
            const omitting=Boolean(omit&(1<<i))
            return <g key={name} className={omitting?'au-omitted':''}>
              <line x1={x} y1={y} x2={tx} y2={ty-3}/>
              {i<count&&<circle className="au-radius" cx={x} cy={y} r={radius/picture.km}/>}
              {omitting?<path d={`M${x-2.25} ${y-2.25}l4.5 4.5m0 -4.5l-4.5 4.5`}/>:<circle cx={x} cy={y} r={1.65}/>}
              <text x={tx} y={ty} textAnchor={anchor}>{name}</text>
            </g>
          })}
        </svg>
      </div>
    </div>
    <div className="au-key">
      <span><i className="au-shore"/>距海 {km} 千米内</span><span><i className="au-dots"/>人口越密，点越大</span>
    </div>
  </div>
}

type Result=ReturnType<typeof estimate>['people']
function Measure({label,result,unit}:{label:string;result:Result;unit:string}){
  return <div className="au-measure">
    <div><span>{label}</span><strong>{percent(result.share)}</strong></div>
    <div className="au-track" aria-hidden="true"><i style={{width:percent(result.share)}}/></div>
    <small>约 {amount(result.coast)} / <span>{amount(result.total)}{unit}</span></small>
  </div>
}

function Finding({km,omit}:Settings){
  const allPeople=estimate(km).people
  const remaining=estimate(km,omit||all).people
  const excluded=(allPeople.coast-remaining.coast)/(allPeople.total-remaining.total)
  const change=(remaining.share-allPeople.share)*100
  const result=Math.abs(change)<.05?'变化不到 0.1 个百分点':
    (change<0?'下降':'上升')+' '+Math.abs(change).toFixed(1)+' 个百分点'
  if(!omit)return <p className="au-finding">五个圈内共约 {amount(allPeople.total-remaining.total)} 人。暂时把他们都扣掉，剩余人口里，住在距海 {km} 千米以内的比例会升还是会降？</p>
  return <p className="au-finding">所选圈内，<b>{percent(excluded)}</b> 的人住在距海 {km} 千米以内。扣除这些圈后，沿海人口比例从 {percent(allPeople.share)} 变为 <b>{percent(remaining.share)}</b>，{result}。</p>
}

export default function AustraliaCoast(){
  const [state,set]=useLabState<Settings>('australia-coast',defaults,valid)
  const {km,omit,dry}=state
  const index=widths.indexOf(km)
  const choose=(km:number)=>set(prev=>({...prev,km}))
  const without=(omit:number)=>set(prev=>({...prev,omit}))
  const values=estimate(km,omit)
  return <section className="au-lab" aria-label="澳大利亚海岸带实验">
    <header className="au-title">
      <h3>海岸带有多宽，能圈住多少人？</h3>
      <button type="button" aria-label="重置海岸带实验" onClick={()=>set(defaults)}><RotateCcw aria-hidden="true" size={15}/>重置</button>
    </header>
    <p className="au-caption">2020 年格网估算 · 澳大利亚大陆与塔斯马尼亚主岛</p>
    <div className="au-grid">
      <div>
        <CoastalMap {...state}/>
        <button type="button" className="au-climate" aria-pressed={dry} onClick={()=>set(prev=>({...prev,dry:!prev.dry}))}>
          <i aria-hidden="true"/>叠加干旱气候<span>{dry?'已开':'已关'}</span>
        </button>
      </div>
      <div className="au-control">
        <div className="au-step">
          <button type="button" aria-label="缩窄海岸带" disabled={!index} onClick={()=>choose(widths[index-1])}><Minus size={16}/></button>
          <span>距海 <b>{km}</b> 千米内</span>
          <button type="button" aria-label="加宽海岸带" disabled={index===widths.length-1} onClick={()=>choose(widths[index+1])}><Plus size={16}/></button>
        </div>
        <input type="range" min={0} max={widths.length-1} step={1} value={index} aria-label="海岸带宽度" aria-valuetext={km+' 千米'}
          style={{'--au-progress':percent(index/(widths.length-1))} as CSSProperties}
          onChange={e=>choose(widths[Number(e.target.value)])}/>
        <div className="au-widths">
          {[10,50,100,500].map(n=><button key={n} type="button" aria-label={'选择 '+n+' 千米'} aria-pressed={km===n} onClick={()=>choose(n)}>{n}</button>)}
        </div>
        <div className="au-measures" aria-live="polite" aria-atomic="true">
          <Measure label="带内人口" result={values.people} unit="人"/>
          <Measure label="带内面积" result={values.surface} unit="平方千米"/>
        </div>
      </div>
    </div>
    <div className="au-compare">
      <div className="au-cities-head">
        <b>暂时扣除城市周围 50 千米</b>
        <button type="button" onClick={()=>without(omit===all?0:all)}>{omit===all?'全部放回':'扣除五圈'}</button>
      </div>
      <div className="au-cities" role="group" aria-label="选择扣除的城市观察圈">
        {cities.slice(0,count).map(({name},i)=>{
          const removed=Boolean(omit&(1<<i))
          return <button key={name} type="button" aria-pressed={removed} aria-label={'扣除'+name+'观察圈'} onClick={()=>without(omit^(1<<i))}>
            <span aria-hidden="true">{removed?'×':'○'}</span>{name}
          </button>
        })}
      </div>
      <div aria-live="polite"><Finding {...state}/></div>
      {omit===all&&<button type="button" className="au-reverse" onClick={()=>choose(km===10?50:10)}>五圈仍然扣除，改看距海 {km===10?50:10} 千米内</button>}
    </div>
    <details className="au-notes">
      <summary>海岸线、人口和五个圈是怎样量的？</summary>
      <p>以 2020 年 GHS-POP 的 30 角秒格网估算居住人口。格心离最近海岸多远，整格人口就计入相应距离带。面积也按格心归类，包括岸线包围的内陆水面。分母是当前保留范围的总人口或总面积。小岛未计入。</p>
      <p>沿 Natural Earth 的两条概化岸线，每隔不超过 500 米取一点，求格心到最近采样点的球面距离。海湾和河口的画法会影响近岸结果。五个圈从各城代表点量起，彼此不重叠。点选城市，圈内人口和面积一起扣除，海岸线仍在原处。</p>
      <p>图上每格边长约 16 千米。格内至少一半陆地落在所选距离内，就涂成绿色。10 千米的窄带在图上可能断开，统计仍用原始细格。人口密度每平方千米达到 1、5、20、100、500 人时，点依次增大。斜纹标出 Beck 等的 1991–2020 年 0.5° 格网中 B 类干旱气候，缺测处留空。叠加斜纹不改变统计范围。</p>
      <div>{data.sources.slice(0,4).map(s=><a href={s.url} key={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>)}</div>
    </details>
  </section>
}
