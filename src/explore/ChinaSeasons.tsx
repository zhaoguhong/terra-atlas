import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,ChevronDown,ChevronLeft,ChevronRight,CloudRain,MapIcon,Pause,Play,Table2,Thermometer} from 'lucide-react'
import data from '../../data/reading/explore/china-seasons.json'
import type {StoryProps} from './types'
import {watchPlayback} from './playback'
import Atlas,{useField} from './china-seasons/Atlas'
import {Calendar,Legend,Peaks} from './china-seasons/Calendar'
import {center,display,label,mapLink,months,places,readView,type Choose,type Mode} from './china-seasons/model'
import './china-seasons/style.css'

export default function ChinaSeasons({params,update}:StoryProps){
  const {field,error,retry}=useField()
  const {month,mode,sample,city,pendingIndex,invalid}=readView(params,field)
  const pending=pendingIndex!==undefined
  const [playing,play]=useState(false)
  const stage=useRef<HTMLDivElement>(null)
  const year=params.get('panel')==='year'
  const {index,temp,rain}=sample
  function change(values:Parameters<StoryProps['update']>[0]){
    play(false)
    update(values)
  }
  const choose:Choose=(p,m=month,v=mode)=>change({
    month:m,mode:v,city:typeof p==='number'?null:p.id,cell:typeof p==='number'?p:null,
  })
  const go=(month:number,mode:Mode)=>change({month,mode})
  useEffect(()=>{
    if(!playing)return
    const pause=()=>play(false)
    const release=watchPlayback(stage.current,pause)
    window.addEventListener('hashchange',pause)
    return ()=>{release();window.removeEventListener('hashchange',pause)}
  },[playing])
  useEffect(()=>{
    if(!playing)return
    const timer=window.setTimeout(()=>{
      if(!document.hidden)update({month:month%12+1})
    },1300)
    return ()=>window.clearTimeout(timer)
  },[playing,month,update])
  const current=city?.name||'自选格子'
  return <div className="cs-story">
    <div className="cs-controls">
      <div className="cs-switch" role="group" aria-label="气候要素">
        <button aria-pressed={mode==='rain'} onClick={()=>go(month,'rain')}><CloudRain size={18}/>降水</button>
        <button aria-pressed={mode==='temp'} onClick={()=>go(month,'temp')}><Thermometer size={18}/>气温</button>
      </div>
      <div className="cs-months" role="group" aria-label="月份">
        <button aria-label="上一个月" onClick={()=>go((month+10)%12+1,mode)}><ChevronLeft size={19}/></button>
        <div className="cs-fast">
          {months.map(m=><button key={m} aria-label={m+' 月'} aria-pressed={m===month} onClick={()=>go(m,mode)}>
            {m}<span>月</span>
          </button>)}
        </div>
        <label className="cs-choice">
          <select aria-label="选择月份" value={month} onChange={e=>go(Number(e.target.value),mode)}>
            {months.map(m=><option key={m} value={m}>{m} 月</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true"/>
        </label>
        <button aria-label="下一个月" onClick={()=>go(month%12+1,mode)}><ChevronRight size={19}/></button>
      </div>
      <button className="cs-play" aria-label={playing?'暂停逐月播放':'逐月播放'} onClick={()=>play(v=>!v)}>
        {playing?<Pause size={17}/>:<Play size={17}/>}<span>{playing?'暂停':'播放'}</span>
      </button>
    </div>
    <div className={'cs-stage'+(year?' cs-year':'')} ref={stage}>
      <div className="cs-readout">
        <label className="cs-choice">
          <select aria-label="选择地点" value={city?.id&&!pending?city.id:''}
            onChange={e=>choose(places.find(p=>p.id===e.target.value)!)}>
            {(!city||pending)&&<option disabled value="">自选点</option>}
            {places.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true"/>
        </label>
        <div className="cs-values" aria-live={playing?'off':'polite'} aria-atomic="true">
          <b>{month} 月</b>
          <span className={mode==='temp'?'cs-value':''}>均温 <strong>{pending?'…':display(temp[month-1])}℃</strong></span>
          <span className={mode==='rain'?'cs-value':''}>降水 <strong>{pending?'…':display(rain[month-1])} 毫米</strong></span>
        </div>
      </div>
      <div className="cs-tabs cs-switch" role="group" aria-label="切换图表">
        <button aria-pressed={!year} onClick={()=>change({panel:null})}><MapIcon size={16}/>地图</button>
        <button aria-pressed={year} onClick={()=>change({panel:'year'})}><Table2 size={16}/>十地年历</button>
      </div>
      <div className="cs-map">
        <Atlas field={field} mode={mode} month={month} index={pendingIndex??index} choose={choose}/>
      </div>
      <div className="cs-grid">
        <h2>从北到南 <small>1991—2020 年</small></h2>
        <Calendar choose={choose} sample={pending?undefined:sample} month={month} mode={mode}/>
      </div>
      <Legend mode={mode}/>
      <div className="cs-summary">
        {!field?<div className="cs-loading" role="status">{error?<>地图数据未能打开，十地年历仍然可用。
          <button onClick={retry}>重新加载地图</button></>:'正在打开地图，十地年历已可使用。'}</div>:
          invalid?<p role="status">链接中的格子没有陆地数据，先看{current}。</p>:null}
        {!pending&&<>
          <Peaks sample={sample} month={month} go={go}/>
          <div className="cs-location">
            <span>格子中心 · {label(center(index))}</span>
            <a href={mapLink(index,city)}>在地图上看{city?.name||'这里'} <ArrowUpRight size={15}/></a>
          </div>
        </>}
      </div>
    </div>
    <div className="cs-help">
      <p>{data.storyGuide}</p>
      <details>
        <summary>{pending?'选定格子':current}的逐月数值和资料来源</summary>
        {!pending&&<table aria-label={current+'的月平均气温和降水量'}>
          <thead><tr><th scope="col">月份</th><th scope="col">均温（℃）</th><th scope="col">降水量（毫米）</th></tr></thead>
          <tbody>{months.map(m=><tr key={m} aria-current={m===month}>
            <th scope="row">{m} 月</th><td>{display(temp[m-1])}</td><td>{display(rain[m-1])}</td>
          </tr>)}</tbody>
        </table>}
        <p>{data.fieldGuide}</p>
        <p>{data.peakGuide} 月份之间的间隔按一年中较短的方向算。</p>
        <p>{data.credit}</p>
        <p>{data.processing}</p>
        <ul>{data.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
      </details>
    </div>
    <section className="cs-windows">
      <h2>哪一段最出人意料？</h2>
      <div>{data.windows.map(({city,month,mode,title,text})=><article key={city}>
        <button onClick={()=>{
          choose(places.find(p=>p.id===city)!,month,mode as Mode)
          stage.current?.parentElement?.scrollIntoView({block:'start'})
          stage.current?.parentElement?.querySelector<HTMLButtonElement>('.cs-controls [aria-pressed=true]')?.focus({preventScroll:true})
        }}>{title}<ArrowUpRight size={16}/></button>
        <p>{text}</p>
      </article>)}</div>
      <a href={import.meta.env.BASE_URL+'topics/china-seasons/?activity=1#paired-terms'}>比较春分和秋分的白昼与气温 <ArrowUpRight size={16}/></a>
    </section>
  </div>
}
