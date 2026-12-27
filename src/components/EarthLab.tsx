import {useId} from 'react'
import {useLabState} from '../lib/lab-state'
import {daylightHours,scaleDistanceKm,solarTimeOffsetMinutes} from '../lib/earth'
import './EarthLab.css'

export default function EarthLab({topicId}:{topicId:string}){
  if(topicId==='earth-seasons')return <Daylight/>
  if(topicId==='earth-map-reading')return <PaperScale/>
  return null
}

function Daylight(){
  const controlId=useId()
  const [latitude,setLatitude]=useLabState<number>('day-latitude',40,n=>Number.isInteger(n)&&Math.abs(n)<=80)
  const [season,setSeason]=useLabState<string>('day-season','june',s=>['march','june','september','december'].includes(s))
  const [longitude,setLongitude]=useLabState<number>('day-longitude',120,n=>Number.isInteger(n)&&Math.abs(n)<=180&&n%15===0)
  const declination=season==='june'?23.44:season==='december'?-23.44:0
  const hours=daylightHours(latitude,declination)
  const offset=solarTimeOffsetMinutes(longitude)
  return <section className="earth-lab" aria-label="昼夜与经度实验">
    <span className="eyebrow">动手观察</span><h2>同一个季节，不同的昼长</h2>
    <p>六月至日，北纬 40° 比南纬 40° 多出几小时白昼？换到十二月至日，看看长短怎样对调。</p>
    <label>季节位置<select aria-label="季节位置" value={season} onChange={event=>setSeason(event.target.value)}><option value="march">三月分点</option><option value="june">六月至日</option><option value="september">九月分点</option><option value="december">十二月至日</option></select></label>
    <label htmlFor={controlId+'-latitude'}>观察纬度 <strong>{latitude===0?'赤道':`${Math.abs(latitude)}°${latitude>0?'N':'S'}`}</strong></label>
    <input id={controlId+'-latitude'} aria-label="观察纬度" type="range" min="-80" max="80" step="1" value={latitude} onChange={event=>setLatitude(Number(event.target.value))}/>
    <div className="daylight-bar" role="img" aria-label={`白昼约${hours.toFixed(1)}小时，黑夜约${(24-hours).toFixed(1)}小时`}><span style={{width:`${hours/24*100}%`}}/></div>
    <div className="lab-result" aria-live="polite"><strong>白昼 {hours.toFixed(1)} 小时</strong><span>黑夜 {(24-hours).toFixed(1)} 小时</span></div>
    <p className="data-caption">按理想球面计算。太阳赤纬取 0° 或 ±23.44°，以太阳中心经过水平地平线为昼夜分界，忽略大气折射和山地遮挡。</p>
    <h3>经度怎样对应地方时</h3><label htmlFor={controlId+'-longitude'}>相对本初子午线 <strong>{longitude===0?'0°':`${Math.abs(longitude)}°${longitude>0?'E':'W'}`}</strong></label>
    <input id={controlId+'-longitude'} aria-label="经度时差" type="range" min="-180" max="180" step="15" value={longitude} onChange={event=>setLongitude(Number(event.target.value))}/>
    <output data-testid="solar-offset">{offset===0?'地方时相同':`地方时${offset>0?'快':'慢'} ${Math.abs(offset)/60} 小时`}</output>
    <p className="data-caption">按 15° 对应 1 小时计算经度地方时差。民用时区由各地规定，时区边界常常沿着行政界线转弯。</p>
  </section>
}

function PaperScale(){
  const controlId=useId()
  const [scale,setScale]=useLabState<number>('paper-scale',50000,n=>[10000,50000,100000,1000000].includes(n))
  const [distance,setDistance]=useLabState<number>('paper-distance',4,n=>Number.isInteger(n)&&n>=1&&n<=10)
  return <section className="earth-lab" aria-label="比例尺实验">
    <span className="eyebrow">动手观察</span><h2>图上距离和实地距离</h2><p>两地在纸上相隔 4 厘米。把比例尺从五万分之一换到一万分之一，地面距离会缩短到多少？</p>
    <label>纸图比例尺<select aria-label="纸图比例尺" value={scale} onChange={event=>setScale(Number(event.target.value))}>{[10000,50000,100000,1000000].map(value=><option key={value} value={value}>1∶{value.toLocaleString('zh-CN')}</option>)}</select></label>
    <label htmlFor={controlId+'-distance'}>图上距离 <strong>{distance} 厘米</strong></label><input id={controlId+'-distance'} aria-label="图上距离" type="range" min="1" max="10" step="1" value={distance} onChange={event=>setDistance(Number(event.target.value))}/>
    <output data-testid="scale-result">对应实地 {scaleDistanceKm(distance,scale).toLocaleString('zh-CN')} 千米</output>
    <p className="data-caption">厘米数指纸上量出的长度。电子地图缩放后，屏幕上一段线对应的实际距离也会变，测量时可参照地图的比例尺条。</p>
  </section>
}
