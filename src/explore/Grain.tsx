import {ArrowUpRight, ChevronDown, RotateCcw} from 'lucide-react'
import content from '../../data/reading/explore/grain.json'
import {sources} from '../../data/reading/explore/grain-sources.json'
import type {StoryProps} from './types'
import {choose,metrics,pickRegion,units,years} from './grain/model'
import {number} from './grain/numbers'
import GrainMap from './grain/Map'
import {Compare,Crops,Fields,Trend} from './grain/Charts'
import './grain/grain.css'

const base=import.meta.env.BASE_URL
export default function Grain({params,update}:StoryProps){
  const {a,b,record,pick,metric,same,season,entries}=choose(params)
  const pair=[a,b]
  const current=content.comparisons.find(c=>c.pair.includes(a.id)&&c.pair.includes(b.id))
  const select=(side:'a'|'b',id:string)=>update(pickRegion(a,b,side,id))
  const sorted=[...entries].sort((a,b)=>b.values[metric.index]-a.values[metric.index])
  return <article className="grain">
    <header className="grain-intro">
      <div>
        <div className="grain-eyebrow">中国粮仓　/　2020–2026</div>
        <h2>{content.question}</h2>
        <p>{content.intro}</p>
      </div>
      <div className="grain-national">
        <span>{record.year} 年 · 全国{metric.name}</span>
        <strong>{number(record.national['全年粮食'][metric.index],record.year)}</strong> {units[metric.index]}
      </div>
    </header>

    <section className="grain-board" aria-label="粮食生产对比">
      <div className="grain-controls">
        <div className="grain-toggle" role="group" aria-label="地图指标">
          {metrics.map(m=><button key={m.id} aria-pressed={metric===m} onClick={()=>update({metric:m.id})}>{m.name}</button>)}
        </div>
        <div role="group" aria-label="统计年份" className="grain-years">
          {years.map(y=><button key={y.year} aria-pressed={y===record} onClick={()=>update({year:y.year})}>{y.year}</button>)}
        </div>
        <button className="grain-reset" aria-label="恢复最初的对比" title="恢复最初的对比" onClick={()=>update({a:null,b:null,pick:null,year:null,same:null,metric:null,crop:null})}><RotateCcw size={16}/></button>
      </div>
      <div className="grain-workbench">
        <GrainMap {...{pair,record,pick,metric}} select={id=>select(pick,id)} onPick={side=>update({pick:side})}/>
        <Compare {...{pair,record,update,select}}/>
      </div>
      <div className="grain-preset" role="group" aria-label="从一组例子开始">
        {content.comparisons.map(c=><button key={c.label} aria-pressed={c===current}
          onClick={()=>update({a:c.pair[0],b:c.pair[1],pick:null})}>{c.label}</button>)}
      </div>
      <div className="grain-lesson" aria-live="polite">
        <h3>{current?.title||'两地的地形和水源有何差别？'}</h3>
        <p>{current?.text||'先看哪一地播种的面积更广，再看每公顷能收多少粮。把两项数值相乘，换算成相同的单位，就能大致算出各自的总产量。再从两地的地形和水源中找一找，这些差别可能是怎样形成的。'}</p>
        <div>{pair.map(r=><a key={r.id} href={base+'topics/china-provinces/#province-'+r.id}>读{r.name}地理<ArrowUpRight size={14}/></a>)}</div>
      </div>
    </section>

    <div className="grain-text">
      <Fields {...{pair,record,update,same}}/>
      <Trend {...{pair,record,update,metric}}/>
      <Crops {...{record,update,season}}/>
      <details className="grain-data">
        <summary>{record.year} 年全部 31 个省区的数字<ChevronDown size={18}/></summary>
        <p className="grain-note">点表头可按该项从高到低排列，地图和历年比较也会同步切换。点省区名，可换掉{pick==='a'?'甲地'+a.name:'乙地'+b.name}。</p>
        <table>
          <thead><tr><th scope="col">地区</th>{metrics.map(m=><th scope="col" key={m.id} aria-sort={metric===m?'descending':'none'}>
            <button onClick={()=>update({metric:m.id})}>{m.name}{metric===m?' ↓':''}<small>{units[m.index]}</small></button>
          </th>)}</tr></thead>
          <tbody>{sorted.map(r=><tr key={r.id} data-selected={r===a?'a':r===b?'b':undefined}>
            <th scope="row"><button onClick={()=>select(pick,r.id)}>{r.name}</button></th>
            {metrics.map(m=><td key={m.id}>{number(r.values[m.index],record.year)}</td>)}
          </tr>)}</tbody>
        </table>
      </details>
      <details className="grain-sources">
        <summary>数字怎么读，资料从哪里来？<ChevronDown size={18}/></summary>
        <p>{content.scope}</p>
        {content.notes.map(p=><p key={p}>{p}</p>)}
        <ul>{[...sources,...content.sources].map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a></li>)}</ul>
      </details>
    </div>
  </article>
}
