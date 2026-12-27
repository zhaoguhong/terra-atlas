import {useEffect, useRef, useState, type CSSProperties} from 'react'
import {ArrowRight, ChevronDown, ChevronLeft, ChevronRight, MapPin, Pause, Play, RotateCcw} from 'lucide-react'
import story from '../../data/reading/explore/seasons.json'
import {Scene} from './seasons/Scene'
import {YearPlot} from './seasons/YearPlot'
import {
  degrees, duration, landmarks, latitude, locations, parallels, readSeason, solarPosition, standardTilt,
  sunlight, sunTimes, year, type Daylight, type SolarDate,
} from './seasons/solar'
import type {StoryProps} from './types'
import {watchPlayback} from './playback'
import './seasons/seasons.css'

const fill = (fraction:number) => ({'--se-filled':fraction*100+'%'} as CSSProperties)

function DayBar({lat,light,other=false}:{lat:number;light:Daylight;other?:boolean}) {
  return <div className={'se-day'+(other?' se-other':'')}>
    <div className="se-day-label">
      <b>{latitude(lat)}</b>
      <span>{light.hours===null ? '地平线上' : duration(light.hours)}</span>
      <span>{degrees(light.noon)}</span>
    </div>
    <div className="se-day-track" aria-hidden="true">
      {light.hours!==null && <div style={{width:light.hours/24*100+'%'}}/>}
    </div>
    <span className="se-rise">{sunTimes(light)}</span>
  </div>
}

function Change({light,lat,tilt}:{light: Daylight;lat:number;tilt:number}) {
  const difference = light.hours===null ? 0 : Math.abs(light.hours-12)
  const height = light.noon-(90-Math.abs(lat))
  if (!tilt) return <>太阳全年直射赤道。{light.pole?'两极的太阳中心全天贴着地平线。':'在这里，每天都有 12 小时白昼。'}</>
  if (light.pole) return <>在两极，太阳高度一天内保持不变。地轴直立时，太阳中心全年都在地平线上。</>
  if (Math.abs(height)<1e-6 && difference<1e-6) return <>太阳直射赤道。地轴朝向或背向镜头，投影看似竖直，实际仍倾斜 {degrees(tilt,2)}。</>
  const change = Math.abs(height)<1e-6 ? '高度不变' : (height>0?'低 ':'高 ')+degrees(Math.abs(height))
  return <>如果把地轴扶正，这一天的白昼{difference<1e-6 ? '长度不变' :
    (light.hours!>12?'会缩短 ':'会延长 ')+duration(difference)}，正午的太阳{change}。</>
}

function Calendar({date,select}:{date:SolarDate;select:(day:number)=>void}) {
  return <div className="se-calendar">
    <div className="se-dates">
      <span>1 月</span>
      <input type="range" aria-label="选择日期" min={1} max={365} value={date.day} aria-valuetext={date.name}
          style={fill((date.day-1)/364)} onChange={e=>select(Number(e.target.value))}/>
      <span>12 月</span>
    </div>
    <div className="se-events">
      {landmarks.map(d=><button aria-label={d.name+' '+year[d.day-1].name} aria-pressed={date.day===d.day} key={d.day} onClick={()=>select(d.day)}>
        {d.name}<small>{year[d.day-1].date.replace('-',' / ')}</small>
      </button>)}
    </div>
  </div>
}

export default function Seasons({params,update}: StoryProps) {
  const {date,tilt,lat,lon,place} = readSeason(params)
  const noon = params.get('plot')==='noon'
  const position = solarPosition(date,tilt)
  const light = sunlight(lat,position.declination)
  const opposite = sunlight(-lat,position.declination)
  const hero = useRef<HTMLElement>(null)
  const [start,setStart] = useState<number|null>(null)
  const playing = start!==null
  function change(patch: Parameters<StoryProps['update']>[0]) {
    setStart(null)
    update(patch)
  }
  const chooseDate = (day:number) => change({date:year[day-1].date})
  const chooseLatitude = (lat:number) => change({lat})
  const reset = () => change({place:null,lat:null,tilt:null,date:null,plot:null})
  useEffect(()=>{
    if(start===null) return
    let offset = 0
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    // Step over ordinary days, pausing at each solstice and equinox.
    function advance() {
      if(start===null) return
      // With reduced motion, show only the four landmark views on request.
      const until = motion.matches ? 365 : Math.min(365,offset+5)
      let current: SolarDate
      do {
        offset++
        current = year[(start+offset-1)%365]
      } while(offset<until && !current.event)
      update({date:current.date})
      if(offset===365) setStart(null)
      else timer = window.setTimeout(advance,motion.matches ? 1750 : current.event ? 840 : 210)
    }
    let timer = window.setTimeout(advance,210)
    const unwatch = watchPlayback(hero.current,()=>{clearTimeout(timer);setStart(null)})
    return ()=>{ clearTimeout(timer);unwatch() }
  },[start,update])

  function experiment(place:string,date:string,tilt:number) {
    change({place,date,tilt,lat:null,plot:null})
    hero.current?.focus({preventScroll:true})
    hero.current?.scrollIntoView({block:'start'})
  }
  return <div className="se-experiment">
    <section className="se-hero" aria-label="地轴与日照实验" ref={hero} tabIndex={-1}>
      <div className="se-lab">
        <div className="se-stage">
          <div className="se-stage-header">
            <div>
              <button aria-label="前一天" onClick={()=>chooseDate(date.day===1?365:date.day-1)}><ChevronLeft size={19}/></button>
              <b>{date.name}</b>
              <button aria-label="后一天" onClick={()=>chooseDate(date.day===365?1:date.day+1)}><ChevronRight size={19}/></button>
            </div>
            <button className="se-play" aria-pressed={playing} onClick={()=>setStart(playing?null:date.day)}>
              {playing?<Pause size={14}/>:<Play size={14}/>} {playing?'暂停':'播放一年'}
            </button>
          </div>
          <Scene lat={lat} lon={lon} light={position} choose={chooseLatitude}/>
          <Calendar date={date} select={chooseDate}/>
        </div>
        <div className="se-controls">
          <div className="se-tilt-head">
            <label htmlFor="se-tilt">地轴倾角</label>
            <output htmlFor="se-tilt">{degrees(tilt,2)}</output>
          </div>
          <input type="range" id="se-tilt" min={0} max={45} step={.1} value={Math.round(tilt*10)/10}
            style={fill(tilt/45)} aria-valuetext={degrees(tilt,2)} onChange={e=>change({tilt:Number(e.target.value)})}/>
          <div className="se-tilts">
            {[0,standardTilt,45].map((angle,i)=><button key={angle} aria-pressed={tilt===angle} onClick={()=>change({tilt:angle})}>
              {['直立','现在','更倾斜'][i]} {degrees(angle,2)}
            </button>)}
          </div>
          <div className="se-where">
            <label><MapPin size={16}/>
              <select aria-label="观察地点" value={place?.id||'custom'} onChange={e=>change({place:e.target.value,lat:null})}>
                {!place && <option value="custom">自选纬度</option>}
                <optgroup label="按现今纬度定位">
                  {parallels.map(item=><option key={item.id} value={item.id}>{tilt!==standardTilt && item.lat!==0 && Math.abs(item.lat)!==90 ? '现今'+item.label : item.label}</option>)}
                </optgroup>
                <optgroup label="城市与观测站">
                  {locations.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
                </optgroup>
              </select><ChevronDown size={15}/>
            </label>
            <label htmlFor="se-lat">{latitude(lat)}</label>
          </div>
          <input id="se-lat" type="range" aria-label="观察纬度" min={-90} max={90} step={.1}
            style={fill((lat+90)/180)} value={Math.round(lat*10)/10} aria-valuetext={latitude(lat)} onChange={e=>chooseLatitude(Number(e.target.value))}/>
          <div className="se-measure" aria-live={playing?'off':'polite'} aria-atomic="true">
            <div>
              <span>白昼长度{light.state && light.hours!==null && ' · '+light.state}</span>
              <strong data-testid="season-day">{light.hours===null?'地平线上':duration(light.hours)}</strong>
            </div>
            <div>
              <span>{light.pole?'全天太阳高度':'正午太阳高度'}</span>
              <strong data-testid="season-noon">{degrees(light.noon)}</strong>
            </div>
          </div>
          <div className="se-comparison" role="group" aria-label="两半球昼长与太阳高度">
            <DayBar light={light} lat={lat}/>
            {lat!==0 && <DayBar light={opposite} lat={-lat} other/>}
          </div>
          <p className="se-change"><Change lat={lat} light={light} tilt={tilt}/></p>
          <div className="se-reset">
            <small>理想地平线 · 当地太阳时</small>
            <button onClick={reset}><RotateCcw size={14}/>恢复初始值</button>
          </div>
        </div>
      </div>
    </section>

    <div className="se-paper">
      <YearPlot lat={lat} tilt={tilt} date={date} noon={noon} selectDate={chooseDate} metric={v=>change({plot:v?'noon':null})}/>
      <section className="se-reading">
        <div>
          <span className="se-overline">地轴直立以后</span>
          <h2>地球还会有四季吗？</h2>
          <p>{story.upright}</p><p>{story.orbital}</p>
          <button onClick={()=>experiment('beijing','06-21',0)}>把地轴扶正，再看北京 <ArrowRight size={16}/></button>
        </div>
        <div>
          <span className="se-overline">日照与气温</span>
          <h2>为何夏至过后还会更热？</h2>
          <p>{story.prompt}</p><p>{story.delay}</p>
        </div>
      </section>
      <section className="se-examples" aria-label="在不同纬度实验">
        {story.experiments.map(item=><button key={item.place} onClick={()=>experiment(item.place,item.date,standardTilt)}>
          <b>{item.title}<ArrowRight size={17}/></b><span>{item.text}</span>
        </button>)}
      </section>
      <details className="se-notes">
        <summary>地球仪的视角、计算方法和资料来源</summary>
        <p>{story.globe}</p>
        {story.model.map(text=><p key={text}>{text}</p>)}
        <div>{story.sources.map(source=><a key={source.url} target="_blank" rel="noreferrer" href={source.url}>{source.title} ↗</a>)}</div>
      </details>
    </div>
  </div>
}
