import {ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react'
import article from '../../../data/reading/explore/enso-history.json'
import {useLabState} from '../../lib/lab-state'
import {anomaly,at,average,baseline,center,count,episodes,info,initial,insight,monthly,move,oni,
  period,presets,replaceYear,stamp,valid,years,type Pair} from './EnsoHistoryModel'
import {History,Overlay} from './EnsoHistoryPlot'
import './EnsoHistory.css'

function Legend(){
  return <div className="eh-legend">
    <span>偏冷</span><b>−2</b>
    <div aria-hidden="true">{Array.from({length:9},(_,i)=><i key={i} style={{backgroundColor:'var(--eh-'+i+')'}}/>)}</div>
    <b>+2℃</b><span>偏暖</span>
  </div>
}

const options=years.map(y=><option value={y} key={y}>{y}–{y+1}</option>)
function Readout({peer=false,state,select}:{peer?:boolean;state:Pair;select:(s:Pair)=>void}){
  const key=peer?'peer':'start'
  const i=at(state[key],state.step)
  const {tag,note,value}=episodes[i]
  return <div className={'eh-read '+(peer?'eh-second':'eh-first')}>
    <label>
      <i aria-hidden="true"/>
      <span className="eh-choice">
        <select aria-label={peer?'选择对照年份':'选择查看年份'} value={state[key]}
          onChange={e=>select(replaceYear(state,key,Number(e.target.value)))}>{options}</select>
      </span>
    </label>
    <div className="eh-values">
      <div>{period(i)}</div>
      <b>{anomaly(oni[i])}</b>
      <small>历史表 {value}</small>
      <span className={'eh-phase eh-'+tag}>{note}</span>
    </div>
  </div>
}

function Window({i,select}:{i:number;select:(v:number)=>void}){
  return <div className="eh-window">
    <div className="eh-window-title">
      <strong>三个月的平均值怎样移动？</strong>
      <span>月海温距平</span>
    </div>
    <div className="eh-calendar">
      {[-1,0,1,2,3].map(k=><div key={k} className="eh-cell">
        {monthly[i+k]!==undefined&&<>
          <span>{stamp(i+k-1)}</span>
          <b>{anomaly(monthly[i+k])}</b>
        </>}
      </div>)}
      {[-1,0,1].map(k=>{
        const j=i+k
        if(j<0||j>=count)return null
        return <button key={k} style={{gridColumn:(k+2)+' / span 3',gridRow:k+3}}
          aria-label={'查看 '+center(j)+' 对应的三个月，月值平均 '+anomaly(average(j))}
          aria-pressed={j===i} onClick={()=>select(j)}>
          {k===0?'当前平均':k<0?'前移一月':'后移一月'} <b>{anomaly(average(j))}</b>
        </button>
      })}
    </div>
    <div className="eh-calc">每次移一个月，保留其中两个月。以 {center(i)} 为中间月，三个月距平的平均值约为 {anomaly(average(i))}。
      CPC 公布的 ONI 为 {anomaly(oni[i])}。{average(i)!==oni[i]&&'月值和季值各自保留两位小数，末位可能相差 0.01℃。'}</div>
  </div>
}

function Notes(){
  return <details className="eh-notes">
    <summary>常年值、冷暖期和资料来源</summary>
    {[article.window,article.rule,article.basis,article.limits,article.roni,article.processing].map(p=><p key={p}>{p}</p>)}
    <ul>{article.sources.map(s=><li key={s.url}>
      <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
      {s.credit&&<small>{s.credit}</small>}
      {s.licenseUrl&&<small>{s.license} <a href={s.licenseUrl} target="_blank" rel="noreferrer">使用说明</a></small>}
    </li>)}</ul>
  </details>
}

export default function EnsoHistory(){
  const [state,set]=useLabState<Pair>('enso-history',initial,valid)
  const {start,peer,step}=state
  const i=at(start,step)
  const j=at(peer,step)
  const choose=(to:number)=>set(s=>move(s,to))
  const compare=(to:number)=>set(s=>({...s,step:to}))
  return <section className="eh-lab" aria-label={article.title}>
    <span className="sr-only" role="status">{info(i)}。对照为{info(j)}</span>
    <div className="eh-heading">
      <h3>{article.title}</h3>
      <button className="eh-reset" aria-label="还原海温对照" onClick={()=>set(initial)}><RotateCcw size={16}/></button>
    </div>
    <p>{article.lead}</p>
    <p>{article.definition}</p>
    <div className="eh-summary">
      <b>1950—2025 年</b><span>每格对应一个中间月</span>
      <strong>{center(i)}　{anomaly(oni[i])}</strong>
    </div>
    <History state={state} select={choose}/>
    <div className="eh-how"><Legend/><span>点选色块，下图会展开两年的记录。</span></div>
    <div className="eh-presets" role="group" aria-label="海温变化实例">
      {presets.map(({label,state:s})=><button key={label} aria-pressed={s.start===start&&s.peer===peer&&s.step===step}
        onClick={()=>set(s)}>{label}</button>)}
    </div>
    <div className="eh-reads">
      <Readout state={state} select={set}/>
      <Readout peer state={state} select={set}/>
    </div>
    <div className="eh-controls">
      <button aria-label="向前比较一个月" disabled={!step} onClick={()=>compare(step-1)}><ChevronLeft size={18}/></button>
      <div>ONI（℃）<span>左右滑动，按中间月比较</span></div>
      <button aria-label="向后比较一个月" disabled={step===23} onClick={()=>compare(step+1)}><ChevronRight size={18}/></button>
    </div>
    <Overlay state={state} select={compare}/>
    <div className="eh-info">历史表连续至少五期达到 +0.5℃ 及以上或 −0.5℃ 及以下，才分别标为暖期或冷期。</div>
    <div className="eh-comment">
      <p>{insight(state)}</p>
      <span>{baseline(i)===baseline(j)?'两个中间月都以 '+baseline(i)+' 年为基准。':
        '中间月所用的常年值分别取自 '+baseline(i)+' 年和 '+baseline(j)+' 年。'}</span>
    </div>
    <Window i={i} select={choose}/>
    <p>{article.coupling}</p>
    <div className="eh-info">历史资料 · <a href={article.sources[2].url} target="_blank" rel="noreferrer">NOAA CPC</a> · ERSSTv6</div>
    <div className="eh-info">2026 年 2 月起，美国气候预测中心改用相对海洋尼诺指数（RONI）监测和预报。</div>
    <Notes/>
  </section>
}
