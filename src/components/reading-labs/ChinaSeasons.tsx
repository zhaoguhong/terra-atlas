import {ChevronDown,RotateCcw} from 'lucide-react'
import data from '../../../data/reading/explore/china-seasons.json'
import {useLabState} from '../../lib/lab-state'
import {angle,calculate,declination,initial,pairs,places,temperature,tilt,valid} from './ChinaSeasonsModel'
import './ChinaSeasons.css'

const y=(d:number)=>50-37*d/tilt
const x=(l:number)=>(l+90)%360/3.6
const curve=Array.from({length:121},(_,i)=>i*5+','+y(declination(270+i*3)).toFixed(3)).join(' ')

export default function ChinaSeasons(){
  const [state,set]=useLabState('china-seasons',initial,valid)
  const {place,terms,delta,duration,elevation,difference,gap}=calculate(state)
  const mark=Math.abs(delta)<.001?'赤道':(delta>0?'北纬 ':'南纬 ')+angle(Math.abs(delta))
  return <section className="reading-experiment cst-lab" aria-label={data.labTitle}>
    <div className="cst-head">
      <h3>{data.labTitle}</h3>
      <button type="button" onClick={()=>set(initial)} aria-label="恢复初始设置"><RotateCcw size={17}/></button>
    </div>
    <p>{data.labLead}</p>
    <div className="cst-choices">
      <label><span>地点</span>
        <select value={state.city} aria-label="选择地点" onChange={e=>set({...state,city:e.target.value})}>
          {places.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true"/>
      </label>
      <span>{place.name} · 北纬 {place.point[1].toFixed(2)}°</span>
    </div>
    <div className="cst-pairs" role="group" aria-label="选择一对节气">
      {pairs.map(([a,b],i)=><button type="button" key={a.name} aria-pressed={state.pair===i}
        onClick={()=>set({...state,pair:i})}>{a.name} <span>{b.name}</span></button>)}
    </div>
    <div className="cst-layout">
      <div>
        <div className="cst-curve" role="img" aria-label={'从冬至到下一个冬至，太阳直射点先北移，再南移。'+
          terms[0].name+'与'+terms[1].name+'时，太阳都直射'+mark+'。'}>
          <div className="cst-equator"/>
          <span className="cst-axis">赤道</span>
          <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={curve}/>
          </svg>
          <i className="cst-match" style={{top:y(delta)+'%',left:x(terms[0].longitude)+'%',
            right:100-x(terms[1].longitude)+'%'}}/>
          {terms.map((t,i)=><span key={t.name} className={'cst-spot cst-side-'+i+(delta>12?' cst-high':'')}
            style={{left:x(t.longitude)+'%',top:y(delta)+'%'}}><b>{t.name}</b></span>)}
          <div className="cst-scale"><span>冬至</span><span>夏至</span><span>冬至</span></div>
        </div>
        <div className="cst-sun" aria-live="polite">
          <span>太阳直射<b>{mark}</b></span>
          <span>正午高度<b>{angle(elevation)}</b></span>
          <span>昼长<b>{duration}</b></span>
        </div>
      </div>
      <div className="cst-temps">
        {terms.map((t,i)=><div className={'cst-side-'+i} key={t.name}>
          <b>{t.name}</b><span>{t.month} 月均温</span><strong>{temperature(t.temp)}</strong>
        </div>)}
        <b className="cst-answer" aria-live="polite">{place.name} {difference}</b>
        <p>{state.pair===1?data.heat:gap<=0?data.south:data.lag}</p>
      </div>
    </div>
    <details>
      <summary>节气位置、月均温和昼长怎么算？</summary>
      <p>{terms[0].name}和{terms[1].name}的太阳黄经分别为 {terms[0].longitude}° 和 {terms[1].longitude}°。图中横轴按太阳黄经等分，曲线表示直射点在南北回归线之间的移动。</p>
      {[data.termMethod,data.dayMethod,data.monthMethod,data.credit].map(p=><p key={p}>{p}</p>)}
      <ul>{data.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
    </details>
  </section>
}
