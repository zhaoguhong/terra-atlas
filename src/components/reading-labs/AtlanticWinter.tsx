import {ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react'
import data from '../../../data/reading/explore/atlantic-winter.json'
import {useLabState} from '../../lib/lab-state'
import {compare,degrees,initial,longitude,name,range,rows,valid,vector,x,y,type Comparison,type Site} from './AtlanticWinterModel'
import './AtlanticWinter.css'

type View=ReturnType<typeof compare>
type Selection={state:Comparison;choose:(patch:Partial<Comparison>)=>void;view:View}

// Pin each point to its cell centre. Offset the two labels on opposite sides
// of the map so adjacent cities can share a narrow portrait viewport.
function labelX(site:Site){
  return Math.min(674,Math.max(166,x(site.lon)))
}
function WindMap({state:{wind,month},choose,view:{coast,other}}:Selection){
  const selected=vector(wind,month)
  const title='北纬 50° · '+longitude(selected.lon)
  return <>
    <div className="aw-map">
      <svg viewBox="0 0 840 300" role="img" aria-label={'北大西洋，'+month+' 月。'+name(coast)+'和'+name(other)+
        '所在格网的中心都在北纬 '+coast.lat+'°。箭头指向风吹去的方向。'}>
        <path className="aw-land" fillRule="evenodd" d={data.coast}/>
        {[-60,-30,0].map(lon=><path key={lon} className="aw-grid" d={'M'+x(lon)+' 0V300'}/>)}
        <path className="aw-parallel" d={'M0 '+y(coast.lat)+'H840'}/>
        {[coast,other].map((s,i)=><g key={s.cityId} className={i?'aw-other':'aw-coast'}>
          <path className="aw-stem" d={'M'+labelX(s)+' '+(i?257:43)+'L'+x(s.lon)+' '+y(s.lat)}/>
        </g>)}
        {data.wind.map((_,i)=>{
          const {rotation,lon,weak}=vector(i,month)
          return <g className={'aw-arrow'+(wind===i?' aw-active':'')} key={lon}
            transform={'translate('+x(lon)+' 150) rotate('+rotation+')'}>
            <circle r={wind===i?24:21}/>
            {weak?<circle r="8" className="aw-calm"/>:<path d="M-14 0H14M4 -9 14 0 4 9"/>}
          </g>
        })}
        {[coast,other].map((s,i)=><circle key={s.cityId} className={'aw-dot '+(i?'aw-other':'aw-coast')}
          cx={x(s.lon)} cy={y(s.lat)} r="8"/>)}
      </svg>
      <span className="aw-sea">北大西洋</span>
      {[coast,other].map((s,i)=><span key={s.cityId} aria-hidden="true" className={'aw-tag '+(i?'aw-other':'aw-coast')}
        style={{left:labelX(s)/8.4+'%',top:i?'85.67%':'14.33%'}}>{name(s)} {degrees(s.temp[month-1])}</span>)}
      <input type="range" min={0} max={data.wind.length-1} value={wind} aria-label="沿北纬 50° 选取风向"
        aria-valuetext={title+'，'+selected.word} onChange={e=>choose({wind:Number(e.target.value)})}/>
    </div>
    <div className="aw-wind">
      <b>{month} 月 · {title}</b><span>{selected.word}</span>
    </div>
    <div className="aw-hint">点选箭头看 10 米高度的平均风，箭头只标方向。</div>
  </>
}

function Temperatures({state:{month},choose,view:{coast,other,gap,sentence,high,low,position}}:Selection){
  return <>
    <div className="aw-finding">
      <button type="button" aria-label="上一个月" onClick={()=>choose({month:month===1?12:month-1})}><ChevronLeft size={19}/></button>
      <b aria-live="polite" aria-atomic="true"><span>{month} 月</span> {sentence}</b>
      <button type="button" aria-label="下一个月" onClick={()=>choose({month:month===12?1:month+1})}><ChevronRight size={19}/></button>
    </div>
    <div className="aw-comparison">
      <div className="aw-plot">
        <div className="aw-ticks" aria-hidden="true">
          <span style={{top:0}}>+{high}°</span>
          <span style={{top:position(0)+'%'}}>0°</span>
          {low<0&&<span style={{top:'100%'}}>−{Math.abs(low)}°</span>}
        </div>
        <div className="aw-columns">
          <i className="aw-zero" style={{top:position(0)+'%'}}/>
          {gap.map((v,i)=><span key={i} className={i+1===month?'aw-picked':''} aria-hidden="true">
            <i className={v>=0?'aw-coast':'aw-other'}
              style={{top:position(Math.max(0,v))+'%',height:Math.abs(position(0)-position(v))+'%'}}/>
            <b>{i+1}</b>
          </span>)}
          <input type="range" min={1} max={12} aria-label="选择月份" value={month} aria-valuetext={month+' 月，'+sentence}
            onChange={e=>choose({month:Number(e.target.value)})}/>
        </div>
      </div>
      <div className="aw-records" role="table" aria-label={month+' 月气温、降水与全年温差'}>
        <div role="row">
          <span role="columnheader">格网位置</span><span role="columnheader">{month} 月均温</span>
          <span role="columnheader">{month} 月降水</span><span role="columnheader">气温年较差</span>
        </div>
        {[coast,other].map((s,i)=><div role="row" key={s.cityId}>
          <b role="rowheader" className={i?'aw-other':'aw-coast'}>{name(s)}</b>
          <span role="cell">{degrees(s.temp[month-1])}</span><span role="cell">{Math.round(s.rain[month-1])} 毫米</span>
          <span role="cell">{degrees(range(s))}</span>
        </div>)}
      </div>
    </div>
    <div className="aw-hint">滑动温差图选月份。{low<0?'向上表示'+name(coast)+'较暖，向下表示'+name(other)+'较暖。':name(coast)+'各月均温都更高。'}</div>
  </>
}

export default function AtlanticWinter(){
  const [state,set]=useLabState('atlantic-winter',initial,valid)
  const choose=(patch:Partial<Comparison>)=>set(prev=>({...prev,...patch}))
  const view=compare(state)
  const controls={state,view,choose}
  return <section className="reading-experiment aw-lab" aria-label={data.title}>
    <div className="aw-head">
      <h3>{data.title}</h3>
      <button type="button" aria-label="恢复初始设置" onClick={()=>set(initial)}><RotateCcw size={17}/></button>
    </div>
    <p>{data.lead}</p>
    <div className="aw-pair">
      <div className="aw-choices">
        <div className="aw-rows" role="group" aria-label="选取欧洲西岸格网">
          {rows.map(([site],row)=><button type="button" key={site.lat} aria-pressed={state.row===row}
            onClick={()=>{if(state.row!==row)choose({row,peer:1})}}>
            <span>北纬 {site.lat}°</span> <b>{site.country} · {site.name}</b>
          </button>)}
        </div>
        <div className="aw-others" role="group" aria-label="选取同纬度对照地点">
          {rows[state.row].slice(1).map((site,i)=><button key={site.cityId} type="button" aria-pressed={state.peer===i+1}
            onClick={()=>choose({peer:i+1})}><span>{site.country}</span> <b>{name(site)}</b></button>)}
        </div>
      </div>
      <div className="aw-scene"><WindMap {...controls}/></div>
    </div>
    <Temperatures {...controls}/>
    <details className="aw-notes">
      <summary>1991—2020 年 · 取样位置、算法和来源</summary>
      {[view.coast,view.other].map(s=><p key={s.cityId}>{s.country} · {s.name}的城市定位点在北纬 {s.coordinates[1].toFixed(2)}°、
        {longitude(Number(s.coordinates[0].toFixed(2)))}，取样格心在北纬 {s.lat}°、{longitude(s.lon)}。</p>)}
      {[data.method,data.contrast,data.windNote,data.credit].map(p=><p key={p}>{p}</p>)}
      <ul>{data.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
    </details>
  </section>
}
