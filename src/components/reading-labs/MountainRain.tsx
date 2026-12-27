import {useId} from 'react'
import data from '../../../data/reading/explore/mountain-rain.json'
import {useLabState} from '../../lib/lab-state'
import relief from './MountainRainRelief.png'
import {
  cells,comparison,days,grid,initial,insight,limits,millimetres,
  pairs,rainfall,region,seasons,sites,valid,type Choice,type Station,
} from './MountainRainModel'
import './MountainRain.css'

function Terrain({choice,stations}:{choice:Choice;stations:Station[]}){
  const {season,gridded}=choice
  const ticks=limits(season)
  const [first,last]=stations
  const alt=(gridded?'半度降水格网':'地形图')+'。新西兰南岛中段，北向上。'+first.name+'在'+last.name+
    '西北方。'+(choice.pair?'两站中间横亘着南阿尔卑斯山。':'两站都在山脉东南侧，库克山站更靠近主山脊。')
  return <div className="mtr-figure">
    <div className="mtr-caption"><span>新西兰南岛</span><span>北 ↑</span></div>
    <div role="img" aria-label={alt} className="mtr-map">
      <img src={relief} alt="" width={330} height={150}/>
      {gridded?<div className="mtr-grid" aria-hidden="true"
        style={{gridTemplateColumns:'repeat('+grid.width+',1fr)',gridTemplateRows:'repeat('+grid.height+',1fr)'}}>
        {cells.map((_,i)=>{
          const amount=rainfall(i,season)
          return <span key={i} data-band={amount===null?'missing':ticks.filter(v=>v<=amount).length-1}
            data-selected={stations.some(s=>s.cell===i)}/>
        })}
      </div>:<div className="mtr-oceans" aria-hidden="true"><span>塔斯曼海</span><span>太平洋</span></div>}
      {stations.map((site,i)=><div aria-hidden="true" key={site.agent}
        className="mtr-pin" style={{left:site.x*100+'%',top:site.y*100+'%'}} data-index={choice.pair*2+i}>
        <b><span>{['库克山站','特卡波湖站','霍基蒂卡','基督城'][choice.pair*2+i]}</span>
          <i>{i+1}</i></b>
      </div>)}
    </div>
    {gridded?<div className="mtr-legend">
      <span>毫米</span>
      {ticks.map((v,i)=><span key={v}><i data-band={i}/>{v}+</span>)}
      <span><i data-band="missing"/>缺测</span>
    </div>:<div className="mtr-legend"><span>低地</span><i className="mtr-key"/><span>高山</span></div>}
  </div>
}

function Totals({site,choice,index}:{site:Station;choice:Choice;index:number}){
  const {gridded,season}=choice
  const rain=gridded?site.estimate:site.depth
  const length=(depth:number,max:number)=>({width:100*depth/max+'%'})
  return <div className="mtr-site">
    <div className="mtr-heading"><strong><i>{index+1}</i>{site.name}</strong><span>海拔 {site.height} 米</span></div>
    {rain===null?
      <div className="mtr-gap">此格没有降水估计</div>:
      <>
        <b>{rain.toFixed(1)} 毫米</b>
        <div aria-hidden="true" className="mtr-bar"><i style={length(rain,season?1200:4500)}/></div>
      </>}
    {gridded?
      <div>站点实测 {millimetres(site.depth)}</div>:
      <>
        <div>降水日 {days(site.wet)}</div>
        <div aria-hidden="true" className="mtr-bar mtr-days"><i style={length(site.wet,season?50:180)}/></div>
      </>}
  </div>
}

function Stations(){
  return <details>
    <summary>测站、气候格与地形数据</summary>
    {data.method.map(p=><p key={p}>{p}</p>)}
    {sites.map(site=>{
      const at=region(site.cell),cell=cells[site.cell]
      return <div className="mtr-source" key={site.agent}>
        <strong>{site.name} · {site.station}（{site.agent}）</strong>
        <div>测站　南纬 {Math.abs(site.lat)}°，东经 {site.lon}°</div>
        <div>格心　南纬 {Math.abs(at.lat)}°，东经 {at.lon}°</div>
        {cell.min>0&&<div>格内地形采样约 {cell.min} 至 {cell.max} 米</div>}
      </div>
    })}
    {data.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}
  </details>
}

export default function MountainRain(){
  const id=useId()
  const [choice,set]=useLabState('mountain-rain',initial,valid)
  const {season,pair,gridded}=choice
  const stations=comparison(choice)
  return <section className="mtr-lab" aria-labelledby={id}>
    <h3 id={id}>{data.title}</h3>
    <p>{data.lead}</p>
    <div className="mtr-control">
      <div role="group" aria-label="对照地点" className="mtr-pairs">
        {pairs.map((v,i)=><button key={i} type="button" aria-pressed={pair===i}
          onClick={()=>set({...choice,pair:i})}>{v}</button>)}
      </div>
      <div className="mtr-period">
        <select aria-label="比较时段" value={season} onChange={e=>set({...choice,season:Number(e.target.value)})}>
          {seasons.map((v,i)=><option key={i} value={i}>{v.name}</option>)}
        </select>
      </div>
    </div>
    <div className="mtr-layout">
      <div className="mtr-context">
        <div role="group" aria-label="选择资料" className="mtr-modes">
          {['测站','半度格'].map((v,i)=><button key={v} type="button"
            aria-pressed={gridded===!!i} onClick={()=>set({...choice,gridded:!!i})}>{v}</button>)}
        </div>
        <Terrain stations={stations} choice={choice}/>
      </div>
      <div className="mtr-values">
        {stations.map((site,i)=><Totals key={site.agent} index={i} site={site} choice={choice}/>)}
      </div>
    </div>
    <div className="mtr-foot">{gridded?'色标数字是每档的下限。':'降水日指一天至少降水 1 毫米。'}1991—2020 年平均。</div>
    <div role="status" className="mtr-note" aria-atomic="true">
      <span className="mtr-sr">{seasons[season].name}，{gridded?'半度格':'测站'}。
        {stations.map(s=>s.name+'，'+(gridded?(s.estimate===null?'缺测':millimetres(s.estimate)):
          millimetres(s.depth)+'，降水日 '+days(s.wet))+'。').join('')}</span>
      {insight(choice,stations)}
    </div>
    <Stations/>
  </section>
}
