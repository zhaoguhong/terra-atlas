import {ChevronDown,ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react'
import data from '../../../data/reading/explore/nile-desert.json'
import {useLabState} from '../../lib/lab-state'
import {after,before,comparison,format,gauges,initial,label,newMean,oldMean,switchView,valid,views,
  type Choice,type Compared,type Patch} from './NileDesertModel'
import './NileDesert.css'

const [west,south,east,north]=data.bounds
const width=(east-west)*20,height=(north-south)*20

function Basin({view}:{view:number}){
  const place=(xy:number[],kind:string,label:string)=><div className={'nd-mark nd-'+kind} key={kind}
    style={{left:(xy[0]-west)*100/(east-west)+'%',top:(north-xy[1])*100/(north-south)+'%'}}>
    <span>{label}</span>
  </div>
  const rivers=data.water
  return <div className={'nd-map nd-mode-'+view} role="img"
    aria-label="尼罗河从东非向北流。白尼罗河与东来的青尼罗河在喀土穆汇合，干流经栋古拉、阿斯旺流向地中海。">
    <div style={{paddingTop:100*height/width+'%'}}/>
    <img src={'data:image/png;base64,'+data.relief} alt="" draggable={false}/>
    <svg viewBox={'0 0 '+width+' '+height} aria-hidden="true">
      <path d={rivers.lakes} className="nd-lakes" fillRule="evenodd"/>
      <g className="nd-rivers">
        <path d={rivers.sobat+rivers.eastern}/>
        <path d={rivers.upper}/>
        <path d={rivers.main} className="nd-main"/>
        <path d={rivers.blue} className="nd-blue"/>
        <path d={rivers.white} className="nd-white"/>
      </g>
    </svg>
    <span className="nd-sea">地中海</span>
    {place(gauges.aswan.point,'aswan','阿斯旺')}
    {place(gauges.dongola.point,'dongola','栋古拉')}
    {place(gauges.blue.point,'khartoum','喀土穆')}
    <span className="nd-label-blue">青尼罗河</span>
    <span className="nd-label-white">白尼罗河</span>
    <span className="nd-victoria">维多利亚湖</span>
  </div>
}

function Period({state:{view,record,month},choose}:{state:Choice;choose:Patch}){
  const years=(list:number[],mean:number)=><optgroup label={list[0]+'—'+list[9]+' 年'}>
    <option value={mean}>{label(mean)}</option>
    {list.map(y=><option key={y} value={y}>{label(y)}</option>)}
  </optgroup>
  return <div className="nd-period">
    {view===2?<b>阿斯旺坝站 · 两个十年逐月平均</b>:
      <label>
        <select aria-label="选择记录年份" value={record} onChange={e=>choose({record:Number(e.target.value)})}>
          {view===1&&years(before,oldMean)}
          {years(after,newMean)}
        </select>
        <ChevronDown size={16} aria-hidden="true"/>
      </label>}
    <span>{month} 月均流量 · 立方米/秒</span>
  </div>
}

type ChartProps={state:Choice;choose:Patch;compared:Compared}
function Readings({choose,compared:{pair}}:ChartProps){
  return <div className="nd-pair">
    {pair.map(({title,note,value,peaks},i)=><div key={title} className={'nd-station nd-side-'+i}>
      <b>{title}</b><span>{note}</span>
      <strong>{format(value)}</strong>
      <button type="button" aria-label={'查看'+title+'的最大月均流量，'+peaks.join('、')+' 月'}
        onClick={()=>choose({month:peaks[0]})}>最高在 {peaks.join('、')} 月</button>
    </div>)}
  </div>
}

function Hydrograph({state:{month,view,record},choose,compared:{pair,high,reading,delta}}:ChartProps){
  const values=(view===2?'两个时期':label(record))+'，'+month+' 月，'+reading
  const message=delta===0?'两边相同':pair[delta>0?0:1].title+'多 '+format(Math.abs(delta))
  return <div className="nd-chart">
    <div className="nd-month">
      <button type="button" aria-label="上一个月" onClick={()=>choose({month:month===1?12:month-1})}><ChevronLeft size={18}/></button>
      <b aria-live="polite" aria-atomic="true">
        <span aria-hidden="true">{month} 月 · {message}</span><span className="nd-sr">{values}</span>
      </b>
      <button type="button" aria-label="下一个月" onClick={()=>choose({month:month===12?1:month+1})}><ChevronRight size={18}/></button>
    </div>
    <div className="nd-plot">
      <div className="nd-ticks" aria-hidden="true">{[high,high/2,0].map(n=><span key={n}>{format(n)}</span>)}</div>
      <div className="nd-columns">
        {pair[0].values.map((_,index)=><div key={index} aria-hidden="true" className={index+1===month?'nd-on':''}>
          {pair.map((s,i)=><i key={s.title} className={'nd-side-'+i} style={{height:100*s.values[index]/high+'%'}}/>)}
          <span>{index+1}</span>
        </div>)}
        <input type="range" min={1} max={12} value={month} aria-label="选择月份" aria-valuetext={values}
          onChange={e=>choose({month:Number(e.target.value)})}/>
      </div>
    </div>
    <div className="nd-actions">
      <span>在图上滑动选月份</span>
      {view===0?<button type="button" onClick={()=>choose({month:month===4?8:4})}>对照 {month===4?8:4} 月</button>:
        view===1?<button type="button" onClick={()=>choose({month:9,record:1975})}>看 1975 年 9 月</button>:
        <button type="button" onClick={()=>choose({month:month===9?7:9})}>对照 {month===9?7:9} 月</button>}
    </div>
  </div>
}

function Methods(){
  return <details className="nd-notes">
    <summary>四个测站的位置、算法和来源</summary>
    <p>{data.method}</p><p>{data.scope}</p><p>{data.mapping}</p>
    <ul>{Object.values(gauges).map(g=><li key={g.pangaea}>{g.country} · {g.name}站（{g.river}），北纬 {g.point[1]}°、东经 {g.point[0]}°。</li>)}</ul>
    <p>{data.credit}</p>
    <ul>{data.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
  </details>
}

export default function NileDesert(){
  const [state,set]=useLabState('nile-desert',initial,valid)
  const choose:Patch=next=>set(s=>({...s,...next}))
  const props={state,choose,compared:comparison(state)}
  return <section className="reading-experiment nd-lab" aria-label={data.title}>
    <div className="nd-head">
      <h3>{data.title}</h3>
      <button type="button" aria-label="恢复初始设置" onClick={()=>set(initial)}><RotateCcw size={17}/></button>
    </div>
    <p>{data.lead}</p>
    <div className="nd-tabs" role="group" aria-label="选择对比对象">
      {views.map((v,i)=><button type="button" key={v} aria-pressed={state.view===i}
        onClick={()=>set(s=>switchView(s,i))}>{v}</button>)}
    </div>
    <div className="nd-layout">
      <Basin view={state.view}/>
      <Period state={state} choose={choose}/>
      <Readings {...props}/>
      <Hydrograph {...props}/>
    </div>
    <p className="nd-insight">{data.notes[state.view]}</p>
    <Methods/>
  </section>
}
