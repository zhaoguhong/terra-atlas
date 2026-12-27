import {ArrowUpRight, ChevronDown} from 'lucide-react'
import content from '../../../data/reading/explore/grain.json'
import type {StoryProps} from '../types'
import {fieldSize,harvest,metrics,units,years,type Metric,type Region,type Year} from './model'
import {decimal,number,percent} from './numbers'

type Two={pair:Region[];record:Year;update:StoryProps['update']}
const places=Object.values(years[0].regions)
const base=import.meta.env.BASE_URL

export function Compare({pair,record,update,select}:{select:(side:'a'|'b',id:string)=>void}&Two){
  const total=record.national['全年粮食'][1]
  const regions=Object.values(record.regions)
  return <div className="grain-compare">
    <div className="grain-pair">
      {pair.map((r,i)=><div key={i} className={'grain-place grain-side-'+i}>
        <label>
          <b>{i?'乙':'甲'}</b>
          <select aria-label={(i?'乙':'甲')+'地省区'} value={r.id} onChange={e=>select(i?'b':'a',e.currentTarget.value)}>
            {places.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <ChevronDown size={17}/>
        </label>
        <p>占全国总产量 <strong>{percent(r.values[1]/total)}</strong></p>
      </div>)}
    </div>
    <div className="grain-values" aria-live="polite" aria-atomic="true">
      {metrics.map(m=>{
        const max=Math.max(...regions.map(r=>r.values[m.index]))
        return <div key={m.id} className="grain-value" data-metric={m.id}>
          <button onClick={()=>update({metric:m.id})} title={'切换地图显示'+m.name}>{m.name}<small>{units[m.index]}</small></button>
          {pair.map((r,i)=>{
            const value=r.values[m.index]
            const rank=1+regions.filter(p=>p.values[m.index]>value).length
            return <div key={i} className={'grain-side-'+i}>
              <span className="grain-hidden">{r.name}</span><strong>{number(value,record.year)}</strong>
              <div className="grain-meter" aria-hidden="true"><i style={{width:value/max*100+'%'}}/></div>
              <small>第 {rank} 位</small>
            </div>
          })}
        </div>
      })}
    </div>
    <p className="grain-note">横条按当年 31 个省区中该项的最高值绘制。点指标名，可切换地图。</p>
    <div className="grain-place-links">{pair.map(r=><a key={r.id} href={base+'#topic=china-provinces&place='+r.id+'&layers=terrain,provinces,rivers,lakes,cities'}>在地图上看{r.name}<ArrowUpRight size={15}/></a>)}</div>
  </div>
}

export function Fields({pair,record,same,update}:Two&{same:boolean}){
  const [a,b]=pair
  const higher=a.values[2]>=b.values[2]?a:b
  const lower=higher===a?b:a
  const delta=(higher.values[2]-lower.values[2])/10
  return <section className="grain-fields">
    <div className="grain-heading"><h2>{same?content.fieldTitle:"总产量是怎么算出来的？"}</h2>
      <div role="group" aria-label="试算播种面积" className="grain-toggle">
        <button onClick={()=>update({same:null})} aria-pressed={!same}>实际播种面积</button>
        <button onClick={()=>update({same:1})} aria-pressed={same}>各 100 公顷</button>
      </div>
    </div>
    <p>{content.fieldCaption}</p>
    <div className="grain-field-charts" aria-live="polite">
      {pair.map((r,i)=>{
        const sizes=fieldSize(r,pair[1-i],same)
        return <div className={'grain-side-'+i} key={i}>
          <h3>{r.name} <span>{same?'约 '+decimal(sizes.amount)+' 吨':number(sizes.amount,record.year)+' 万吨'}</span></h3>
          <div className="grain-field" aria-hidden="true">
            <i style={{width:sizes.width*100+'%',height:sizes.height*100+'%'}}/>
          </div>
          <span>播种 {same?'100 公顷':number(r.values[0],record.year)+' 千公顷'}</span>
          <span>每公顷收 {number(r.values[2],record.year)} 公斤</span>
        </div>
      })}
    </div>
    {same&&<strong className="grain-answer">{delta<.05?'按两地平均单产试算，收获量相近。':'同样播种 100 公顷，按 '+record.year+' 年平均单产试算，'+higher.name+'比'+lower.name+'多收约 '+decimal(delta)+' 吨。'}</strong>}
    <p className="grain-note">{content.warning}</p>
  </section>
}

export function Trend({pair,record,metric,update}:Two&{metric:Metric}){
  const series=years.map(year=>pair.map(r=>Object.values(year.regions).find(region=>region.id===r.id)!.values[metric.index]))
  const max=Math.max(...series.flat())
  return <section className="grain-trend">
    <div className="grain-heading">
      <h2>这七年，两地怎样变化？</h2>
      <div className="grain-toggle" role="group" aria-label="历年比较指标">
        {metrics.map(m=><button key={m.id} aria-pressed={metric===m} onClick={()=>update({metric:m.id})}>{m.name}</button>)}
      </div>
    </div>
    <div className="grain-trend-key">{pair.map((r,i)=><span key={i} className={'grain-side-'+i}><i/>{r.name}</span>)}<span>{metric.name} · {units[metric.index]}</span></div>
    <div className="grain-trend-plot" role="group" aria-label="选择年份">
      {years.map((y,i)=><button key={y.year} aria-pressed={y===record} onClick={()=>update({year:y.year})}
        aria-label={y.year+' 年，'+pair.map((r,j)=>r.name+number(series[i][j],y.year)+' '+units[metric.index]).join('，')}>
        <span>{series[i].map((v,j)=><i key={j} className={'grain-side-'+j} style={{height:(v/max*100)+'%'}}/>)}</span>
        <time>{y.year}</time>
      </button>)}
    </div>
    <p className="grain-note" aria-live="polite">{record.year} 年{metric.name}　{pair.map(r=>r.name+' '+number(r.values[metric.index],record.year)+' '+units[metric.index]).join('，')}。点年份可切换整页数据。</p>
  </section>
}

export function Crops({record,season,update}:Pick<Two,'record'|'update'>&{season:boolean}){
  const rows=harvest(record,season)
  const colors=season?['#bc8941','#7d8950','#326758']:['#d3aa51','#8b9a65','#326758','#95b8c0','#bf7647','#8b635b']
  return <section className="grain-crops">
    <div className="grain-heading">
      <h2>{record.year} 年，全国收的都是什么粮？</h2>
      <div className="grain-toggle" role="group" aria-label="全国粮食构成">
        <button onClick={()=>update({crop:null})} aria-pressed={!season}>按作物</button>
        <button onClick={()=>update({crop:'season'})} aria-pressed={season}>按收获季节</button>
      </div>
    </div>
    <p>{content.crops}</p>
    <div className="grain-stack" aria-hidden="true">{rows.map((r,i)=><i key={r.name} style={{background:colors[i],flexGrow:r.share}}/>)}</div>
    <ul>{rows.map((r,i)=><li key={r.name}><i style={{background:colors[i]}}/><b>{r.name}</b>
      <span>{number(r.value,record.year)} 万吨</span><span>{percent(r.share)}</span></li>)}</ul>
    <p className="grain-note">全国粮食总产量 {number(record.national['全年粮食'][1],record.year)} 万吨。{!season&&'其他谷物按谷物总产量减去稻谷、小麦和玉米计算。'}分项独立取整，占比之和可能略有出入。</p>
  </section>
}
