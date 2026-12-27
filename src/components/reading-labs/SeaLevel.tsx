import {useLayoutEffect,useRef,type CSSProperties} from 'react'
import {ChevronLeft,ChevronRight,Minus,Plus,RotateCcw} from 'lucide-react'
import {useLabState} from '../../lib/lab-state'
import {
  dateAt,days,examples,heightText,hourAt,hours,initial,nextHour,reference,referenceCm,
  relation,sources,stations,valid,year,type Scene,type Station,
} from './SeaLevelModel'
import './SeaLevel.css'

type Change=(patch:Partial<Scene>)=>void

function Lift({cm,apply}:{cm:number;apply:Change}){
  return <div className="tide-lift">
    <div className="tide-adjust">
      <button type="button" aria-label="降低 1 厘米" disabled={cm===0} onClick={()=>apply({cm:cm-1})}><Minus size={17}/></button>
      <strong>抬高 <b>{cm}</b> 厘米</strong>
      <button type="button" aria-label="抬高 1 厘米" disabled={cm===100} onClick={()=>apply({cm:cm+1})}><Plus size={17}/></button>
    </div>
    <input className="tide-range" type="range" aria-label="整体抬高水位" min={0} max={100} value={cm}
      aria-valuetext={cm+' 厘米'} style={{'--tide-value':cm+'%'} as CSSProperties}
      onChange={e=>apply({cm:Number(e.target.value)})}/>
    <div className="tide-presets">
      {[0,40,41,100].map(n=><button key={n} type="button" aria-pressed={n===cm} onClick={()=>apply({cm:n})}>{n===0?'原水位':n===100?'1 米':n+' 厘米'}</button>)}
    </div>
  </div>
}

// One column per GMT calendar day, one row per hour. Draw only the source
// samples that qualify. Day and hour changes move the cursors without redrawing.
function YearGrid({site,day,cm,onDay}:{site:Station;day:number;cm:number;onDay:(day:number)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const el=canvas.current
    const context=el?.getContext('2d')
    if(!el||!context)return
    const ctx=context
    const image=ctx.createImageData(days,24)
    const style=getComputedStyle(el)
    const draw=()=>{
      const colour=(token:string)=>{
        const code=style.getPropertyValue('--tide-'+token).trim()
        return [1,3,5].map(i=>parseInt(code.slice(i,i+2),16))
      }
      const original=colour('original'),added=colour('lifted')
      for(let i=0;i<site.heights.length;i++){
        const h=site.heights[i]
        if(h+cm*10<=reference)continue
        const col=(i-i%24)/24
        const pos=(i%24*days+col)*4
        const rgb=h>reference?original:added
        image.data[pos]=rgb[0]
        image.data[pos+1]=rgb[1]
        image.data[pos+2]=rgb[2]
        image.data[pos+3]=255
      }
      ctx.putImageData(image,0,0)
    }
    draw()
    const observer=new MutationObserver(draw)
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    return ()=>observer.disconnect()
  },[cm,site])
  return <div className="tide-year-field">
    <canvas ref={canvas} width={days} height={24} aria-hidden="true"/>
    <i className="tide-cursor" style={{left:(day+.5)/days*100+'%'}} aria-hidden="true"/>
    <input type="range" min={0} max={days-1} value={day} aria-label={'选择'+site.name+'的日期'}
      aria-valuetext={dateAt(day*24)} onChange={e=>onDay(Number(e.target.value))}
      onClick={e=>onDay(Number(e.currentTarget.value))}/>
  </div>
}

function Years({state,apply}:{state:Scene;apply:Change}){
  const {at,cm,station}=state
  const day=Math.floor(at/24)
  const additions=stations.map(s=>s.totals[cm]-(cm?s.totals[cm-1]:0))
  return <>
    <div className="tide-years">
      {stations.map((site,i)=>{
        const total=site.totals[cm],base=site.totals[0]
        return <div className="tide-year" key={site.number}>
          <div className="tide-result">
            <button type="button" aria-pressed={i===station} aria-label={'查看'+site.name+'逐时水位'} onClick={()=>apply({station:i})}>{site.name}</button>
            <span><strong>{total}</strong> 个整点</span>
          </div>
          <div className="tide-split">
            <span><i/>原有 {base}</span><span><i/>新增 {total-base}</span>
          </div>
          <div className="tide-grid-labels">
            <div aria-hidden="true">00时<span>12时</span>23时</div>
            <YearGrid site={site} day={day} cm={cm} onDay={day=>apply({station:i,at:day*24+at%24})}/>
          </div>
          <div className="tide-months" aria-hidden="true"><span>1 月</span><span>7 月</span><span>12 月</span></div>
        </div>
      })}
    </div>
    <div className="tide-summary">
      <div aria-live="polite" aria-atomic="true">
        <span className="tide-sr">越线整点共{stations[0].totals[cm]}个（旧金山），{stations[1].totals[cm]}个（波士顿）。</span>
        {cm?'从 '+(cm-1)+' 到 '+cm+' 厘米，哪些整点刚越线？':'原水位有哪些整点越线？'}
      </div>
      <div className="tide-next">
        {stations.map((site,i)=><button type="button" key={site.number} disabled={!additions[i]}
          aria-label={'查'+site.name+'下一条越线记录，共 '+additions[i]+' 个整点'}
          onClick={()=>apply({station:i,at:nextHour(site,cm,at)})}>
          {site.name} {additions[i]} 个<ChevronRight size={14} aria-hidden="true"/>
        </button>)}
      </div>
    </div>
  </>
}

const top=2200, bottom=-4000
const position=(mm:number)=>(top-mm)/(top-bottom)*100
const grid=[2000,reference,-2000,-4000]

function DayProfile({state,apply}:{state:Scene;apply:Change}){
  const {station,at,cm}=state
  const site=stations[station]
  const first=at-at%24
  const values=site.heights.subarray(first,first+24)
  const selected=site.heights[at]
  const raised=selected+cm*10
  const tide=site.predicted[at]
  const delta=selected-tide
  const path=(shift:number)=>Array.from(values,(v,i)=>i+','+position(v+shift)).join(' ')
  const above=values.reduce((n,v)=>n+Number(v+cm*10>reference),0)
  return <section className="tide-profile" aria-label="逐时读数">
    <div className="tide-day">
      <button type="button" aria-label="前一天" disabled={at<24} onClick={()=>apply({at:at-24})}><ChevronLeft size={18}/></button>
      <div><strong>{site.name} · {dateAt(at)}</strong><span>当天 {above} 个整点越线</span></div>
      <button type="button" aria-label="后一天" disabled={at>=hours-24} onClick={()=>apply({at:at+24})}><ChevronRight size={18}/></button>
    </div>
    <div className="tide-keys">
      <span>水位（厘米）</span><span><i/>实测</span>{cm>0&&<span><i/>抬高 {cm} 厘米</span>}
    </div>
    <div className="tide-plot">
      {grid.map(mm=><div key={mm} className={mm===reference?'tide-rule tide-origin':'tide-rule'} style={{top:position(mm)+'%'}}>
        <span>{mm>0?'+':'−'}{Math.abs(mm)/10}</span>
      </div>)}
      <svg viewBox="0 0 23 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline className="tide-base" points={path(0)}/>
        {cm>0&&<polyline className="tide-up" points={path(cm*10)}/>}
      </svg>
      <i className="tide-cursor" style={{left:(at%24)/23*100+'%'}}/>
      {Array.from(values,(v,i)=><i key={i} className={'tide-dot'+(i===at%24?' tide-chosen':'')+(v>reference?' tide-old':v+cm*10>reference?' tide-over':'')}
        style={{left:i/23*100+'%',top:position(v+cm*10)+'%'}}/>)}
      <div className="tide-axes" aria-hidden="true">{[0,6,12,18,23].map(t=><span key={t} style={{left:t/23*100+'%'}}>{t}时</span>)}</div>
      <input type="range" aria-label="选择整点" min={0} max={23} value={at%24} aria-valuetext={hourAt(at)+' GMT'}
        onChange={e=>apply({at:first+Number(e.target.value)})}/>
    </div>
    <div className="tide-reading" aria-live="polite" aria-atomic="true">
      <b>{hourAt(at)} · {site.name}</b>
      <div>实测 <span>{heightText(selected)} 厘米</span>，{cm>0&&<>抬高后 <strong>{heightText(raised)} 厘米</strong>，</>}{relation(raised)}。</div>
      <div>天文潮预报 <span>{heightText(tide)} 厘米</span>，实测{delta===0?'与预报相同':'比预报'+(delta>0?'高':'低')+' '+(Math.abs(delta)/10).toFixed(1)+' 厘米'}。</div>
    </div>
    <div className="tide-examples">
      {examples.map(({title,at,station},i)=><button type="button" key={at}
        aria-pressed={state.at===at&&state.station===station&&(i!==0||cm===40)}
        onClick={()=>apply({at,station,...(i===0?{cm:40}:{})})}>{title}</button>)}
    </div>
  </section>
}

export default function SeaLevel(){
  const [state,set]=useLabState<Scene>('sea-level',initial,valid)
  const apply:Change=patch=>set(prev=>({...prev,...patch}))
  return <section className="tide-lab" aria-label="海平面实验">
    <header>
      <h3>再高一厘米，哪座港口越线更多？</h3>
      <button type="button" aria-label="重置海平面实验" onClick={()=>set(initial)}><RotateCcw size={15} aria-hidden="true"/>重置</button>
    </header>
    <p>两站各以当地平均高高潮面（MHHW）为零点，参考线画在 <b>+{referenceCm} 厘米</b>。把 {year} 年的整点水位一起往上移。</p>
    <Lift cm={state.cm} apply={apply}/>
    <p className="tide-instruction">年图每列一天，每行一小时。在年图上拖动选日期，在折线上选整点。时间统一用 GMT。</p>
    <div className="tide-workbench">
      <div className="tide-browser"><Years state={state} apply={apply}/></div>
      <DayProfile state={state} apply={apply}/>
    </div>
    <details>
      <summary>测了什么？为什么不能直接当成进水时长？</summary>
      <p>NOAA CO-OPS 旧金山站 9414290 和波士顿站 8443970 各有 {hours} 条经核验的逐时读数，覆盖 {year} 年 1 月 1 日 00 时至 12 月 31 日 23 时，采用格林尼治时间。两站均无缺测，推算和限值标志均为 0。</p>
      <p>各站把 1983–2001 年的平均高高潮面（MHHW）固定为零。+{referenceCm} 厘米是教学参考线，没有采用当地警戒线。原水位加上所选高度，严格超过参考线才算一次。年图中原有与新增相加，得到全年越线整点数。</p>
      <p>天文潮预报来自同站同一时刻的分潮计算，仅用来和实测对读。实测与预报的差值还包括潮汐以外的海面变化和预报误差。</p>
      <p>整点之间的折线只帮助读图。几个整点越线，可能属于同一轮涨潮。把读数整体抬高，保留了原来的潮差和天气影响，没有计算波浪爬高、岸边地形、防护工程或陆地升降。</p>
      {sources.filter(ref=>/已核验|逐时天文潮|各潮位基准/.test(ref.title)).map(ref=>
        <a key={ref.url} href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title}{ref.url.includes('datagetter')?'（JSON）':''}</a>)}
    </details>
  </section>
}
