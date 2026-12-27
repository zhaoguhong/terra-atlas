import {useMemo} from 'react'
import {ArrowLeftRight, ChevronLeft, ChevronRight, RotateCcw} from 'lucide-react'
import ice from '../../../data/reading/explore/sea-ice.json'
import {useLabState} from '../../lib/lab-state'
import {cycle, difference, first, last, months, north, print, reading, south, trend, unit, years, type IceKind, type Observation} from './SeaIceModel'
import {CyclePlot, TrendPlot} from './SeaIcePlot'
import './SeaIce.css'

const reversed=[...years].reverse()
const yearOptions=reversed.map(y=><option key={y} value={y}>{y} 年</option>)
const polarStart={month:9,year:last as number|null}
const trendStart={month:9,year:last,compare:first}
const validMonth=(n:number)=>Number.isInteger(n)&&n>=1&&n<=12
const validYear=(n:number)=>Number.isInteger(n)&&n>=first&&n<=last
const validPolar=(s:typeof polarStart)=>s!=null&&validMonth(s.month)&&(s.year===null||validYear(s.year))
const validTrend=(s:typeof trendStart)=>s!=null&&validMonth(s.month)&&validYear(s.year)&&validYear(s.compare)

function Notes({polar}:{polar:boolean}){
  return <details className="si-notes">
    <summary>海冰范围、海冰面积和数据来源</summary>
    <p>{ice.measure}</p>
    <p>{ice.definition}</p>
    <p>{ice.processing}</p>
    <p>{polar?ice.polar.method:ice.trend.method}</p>
    {!polar && <><p>{ice.trend.trendNote}</p><p>{ice.trend.missing}</p></>}
    <p className="si-credit">{ice.credit}</p>
    <ul>{ice.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
  </details>
}

function PoleReading({value,lower}:{value:Observation;lower?:boolean}){
  return <div className={'si-pole '+(lower?'si-south':'si-north')}>
    <span><i/>{lower?'南极':'北极'}</span>
    <b>{print(value)}</b>
  </div>
}

function PolarExperiment(){
  const [{month,year},set]=useLabState('polar-ice',polarStart,validPolar)
  const setMonth=(month:number)=>set({month,year})
  const arc=useMemo(()=>cycle(north,year),[year])
  const ant=useMemo(()=>cycle(south,year),[year])
  const a=arc[month-1],b=ant[month-1]
  const other=month>6?month-6:month+6
  const choose=(index:number)=>setMonth((index+11)%12+1)
  return <>
    <div className="si-head">
      <h3>{ice.polar.title}</h3>
      <button aria-label="还原两极同月对照" onClick={()=>set(polarStart)}><RotateCcw size={16}/></button>
    </div>
    <p>{ice.polar.lead}</p>
    <div className="si-options">
      <select aria-label="两极对照年份" value={year??'normal'} onChange={e=>set({month,year:e.target.value==='normal'?null:Number(e.target.value)})}>
        <option value="normal">1981–2010 平均</option>{yearOptions}
      </select>
      <button onClick={()=>setMonth(other)}><ArrowLeftRight size={15}/>隔半年 · {other} 月</button>
    </div>
    <div className="si-measures">
      <PoleReading value={a}/>
      <div className="si-step">
        <button onClick={()=>choose(month-1)} aria-label="上一个月"><ChevronLeft size={17}/></button>
        <b>{month} 月</b>
        <button onClick={()=>choose(month+1)} aria-label="下一个月"><ChevronRight size={17}/></button>
      </div>
      <PoleReading value={b} lower/>
    </div>
    <div className="si-label"><span>月均海冰范围 · {unit}</span><span>拖动选择月份</span></div>
    <CyclePlot north={arc} south={ant} month={month} year={year} change={setMonth}/>
    <div className="si-message">
      {a===null||b===null?<b>{year} 年 {month} 月资料不足，两极都缺测。</b>:
        a===b?<b>这个月两极的海冰范围相同。</b>:
        <b>{month} 月，{a>b?'北极':'南极'}比{a>b?'南极':'北极'}多 {reading(Math.abs(a-b))}。</b>}
      {year===null && <span>按同月 {month===1 || month===12?29:30} 年有效记录平均。</span>}
    </div>
    <p className="si-story">{ice.polar.story}</p>
  </>
}

function YearValue({year,label,choose,values,primary=false}:{
  year:number;label:string;choose:(year:number)=>void;values:Observation[];primary?:boolean
}){
  const v=values[year-first]
  return <div className={'si-year-value'+(primary?' si-current':'')}>
    <label><span>{primary?'观察':'对照'}</span>
      <select aria-label={label} value={year} onChange={e=>choose(Number(e.target.value))}>{yearOptions}</select>
    </label>
    <b>{print(v)}</b>{v!==null && <small> {unit}</small>}
  </div>
}

function TrendExperiment(){
  const [{month,year,compare},set]=useLabState('arctic-trend',trendStart,validTrend)
  const setYear=(year:number)=>set({month,year,compare})
  const setCompare=(compare:number)=>set({month,year,compare})
  const series=useMemo(()=>trend(month),[month])
  const {values,slope,count,reference,early,late}=series
  const current=values[year-first],anchor=values[compare-first]
  const example=(compare:number,year:number)=>set({month,compare,year})
  return <>
    <div className="si-head">
      <h3>{ice.trend.title}</h3>
      <button aria-label="还原北极海冰记录" onClick={()=>set(trendStart)}><RotateCcw size={16}/></button>
    </div>
    <p>{ice.trend.lead}</p>
    <div className="si-options">
      <select aria-label="北极对照月份" value={month} onChange={e=>set({month:Number(e.target.value),year,compare})}>
        {months.map(m=><option key={m} value={m}>{m} 月</option>)}
      </select>
      <div className="si-examples">
        <button aria-pressed={compare===2012&&year===2013} onClick={()=>example(2012,2013)}>2012 → 2013</button>
        <button aria-pressed={compare===first&&year===last} onClick={()=>example(first,last)}>1979 → 2025</button>
      </div>
    </div>
    <div className="si-measures">
      <YearValue label="北极对照年份" year={compare} values={values} choose={setCompare}/>
      <button className="si-swap" aria-label="交换两年" onClick={()=>example(year,compare)}><ArrowLeftRight size={17}/></button>
      <YearValue label="北极观察年份" year={year} values={values} choose={setYear} primary/>
    </div>
    <div className="si-pair">
      {anchor===null || current===null?'所选月份有缺测，无法计算两年之差。':
        anchor===current?'两处读数相同。':
        <>{year} 年 {month} 月比 {compare} 年同月<b>{difference(current-anchor)} {unit}</b>。</>}
    </div>
    <div className="si-label">
      <span>偏离同期平均值 · {unit}</span>
      <span>拖动选择年份</span>
    </div>
    <TrendPlot month={month} record={series} year={year} compare={compare} change={setYear}/>
    <div className="si-key">
      <span><i className="si-arc"/>偏多</span>
      <span><i className="si-ant"/>偏少</span>
      <span><i className="si-slope"/>线性趋势</span>
      <span>零线为 1981–2010 年 {month} 月平均 {reading(reference)}</span>
    </div>
    <div className="si-rate">
      <span>1979–2025 年的 {month} 月 · {count} 年有效记录</span>
      <b>平均每十年{slope<0?'减少':'增加'} {reading(Math.abs(slope*10))}</b>
    </div>
    <p className="si-story">{month===9?ice.trend.story:<>
      北极 {month} 月海冰范围在 1979–1988 年间平均为 {reading(early)}，2016–2025 年间平均为 {reading(late)}。
      {count!==years.length && '最初十年有一年缺测，按有记录的九年平均。'}
    </>}</p>
  </>
}

export default function SeaIce({kind}:{kind:IceKind}) {
  const polar=kind==='polar-ice'
  return <section className={'si-lab '+(polar?'si-polar':'si-trend')} aria-label={polar?ice.polar.title:ice.trend.title}>
    {polar?<PolarExperiment/>:<TrendExperiment/>}
    <div className="si-source">数据来自 <a href={ice.sources[0].url} target="_blank" rel="noreferrer">NSIDC Sea Ice Index V4</a> · Fetterer 等（2025）</div>
    <Notes polar={polar}/>
  </section>
}
