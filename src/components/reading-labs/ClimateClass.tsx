import {useMemo} from 'react'
import {RotateCcw} from 'lucide-react'
import {climateClass} from '../../lib/climate-class'
import {useLabState} from '../../lib/lab-state'
import {useLocalJson} from '../../lib/learning'
import type {ClimatePlace,ClimateSeries} from '../../types'
import legend from '../../../public/data/climate-legend.json'
import titles from '../../../data/reading/explore/activities.json'
import evidence from '../../../data/reading/explore/climate-class.json'
import './ClimateClass.css'

type Trial={place:string;shift:number;rain:number}
type Reading=ReturnType<typeof climateClass>
const original:Trial={place:'harbin',shift:0,rain:100}
const choices=['harbin','cairo','rome','singapore','tibetan-plateau','urumqi']
const key=(p:ClimatePlace)=>p.id.slice('climate-place-'.length)
const short=(p:ClimatePlace)=>p.name.split('：')[0].replace(/定位点$/,'')
const number=(n:number,places=1)=>n.toFixed(places).replace(/^-/, '−')
const sign=(n:number)=>(n>0?'+':'')+number(n)+' °C'
const title=titles['climate-class']
const percent=(value:number)=>({left:Math.max(0,Math.min(value,100))+'%'})
const range=(x:number,a:number,b:number)=>100*(x-a)/(b-a)
const climateName=(code:string)=>legend.find(l=>l.code===code)?.name

function Gate({values:v}:{values:Reading}){
  const limit=Math.max(v.threshold*1.42,v.annual*1.08,1)
  const low=Math.min(Math.floor(v.cold)-4,-8),high=Math.max(Math.ceil(v.hot)+4,26)
  const start=range(v.cold,low,high),end=range(v.hot,low,high)
  const digits=Math.abs(v.annual-v.threshold)<.1||Math.abs(v.annual-v.threshold/2)<.1?3:1
  const margin=v.threshold-v.annual
  const difference=Math.abs(margin)
  const comparison=difference>0&&difference<.1?'不足 0.1':number(difference)
  return <div className="kg-gates">
    <div>
      <h4>先比年降水和干旱界限</h4>
      <div className="kg-values"><span>年降水 <b>{number(v.annual,digits)} mm</b></span>
        <span>界限 <b>{number(v.threshold,digits)} mm</b></span></div>
      <div className="kg-ruler kg-rain" aria-hidden="true">
        <i style={{width:v.annual/limit*100+'%'}}/>
        {v.threshold>0&&<><em style={percent(v.threshold/limit*50)}/><em style={percent(v.threshold/limit*100)}/><span style={{...percent(100*v.threshold/limit),transform:v.threshold/limit<.12?'none':undefined}}>界限</span></>}
      </div>
      <p>{v.threshold<=0?'界限不高于零，降水不会低于这条线。':<>
        年降水{margin>0?'低于界限 '+comparison+' 毫米':margin===0?'正好落在界限上':'高于界限 '+comparison+' 毫米'}。
        {v.isDry?(v.code[1]==='W'?'还不到界限的一半，属于沙漠 BW。':'达到界限的一半，属于半干旱 BS。'):'接着看气温。'}
      </>}</p>
    </div>
    <div>
      <h4>{v.isDry?'再看年均温':'再比最冷月和最暖月'}</h4>
      <div className="kg-values"><span>最冷 <b>{number(v.cold)} °C</b></span><span>最暖 <b>{number(v.hot)} °C</b></span></div>
      <div className="kg-ruler kg-temperature" aria-hidden="true">
        <i style={{...percent(start),width:(end-start)+'%'}}/>
        {(v.isDry?[18]:[0,10,18]).map(n=><em key={n} style={percent(range(n,low,high))}><span>{n}°</span></em>)}
      </div>
      <p>{v.isDry?'年均温 '+number(v.mean)+' °C，'+(v.mean>=18?'达到 18 °C，归入热型 h。':'低于 18 °C，归入冷型 k。'):
        v.hot<=10?'最暖月也不超过 10 °C。'+(v.hot>0?'有月份高于冰点，属苔原 ET。':'每个月的均温都在冰点或以下，属冰原 EF。'):
        v.cold>=18?'最冷月也达到 18 °C，进入热带 A 类。':
        '最暖月超过 10 °C，'+(v.cold<=0?'最冷月在冰点或以下，进入寒冷 D 类。':'最冷月高于冰点又不到 18 °C，进入温和 C 类。')}</p>
    </div>
  </div>
}

function Subtype({values:v}:{values:Reading}){
  const {code}=v
  if(v.isDry||code[0]==='E')return null
  if(code[0]==='A')return <p>最干月降水 {number(v.driest)} 毫米。
    {code==='Af'?'达到 60 毫米，全年湿润。':'低于 60 毫米，再和 100 减去年降水量的 1/25 比较。这里算出的分界是 '+number(100-v.annual/25)+' 毫米，最干月'+(code==='Am'?'达到这条线，属热带季风气候。':'低于这条线，属热带草原气候。')}</p>
  return <>
    <p>暖半年最干月 {number(v.warmMin)} 毫米，冷半年最湿月 {number(v.coolMax)} 毫米。前者要同时低于 40 毫米和后者的三分之一，才符合夏干条件。冷半年最干月 {number(v.coolMin)} 毫米，低于暖半年最湿月（{number(v.warmMax)} 毫米）的十分之一才符合冬干条件。若两项都满足，暖半年雨量较多时取冬干，其余取夏干。</p>
    <p>这个例子{code[1]==='s'?'属夏干 s':code[1]==='w'?'属冬干 w':'没有达到夏干或冬干标准，取 f'}。
      {code[2]==='a'?'最暖月达到 22 °C，取 a。':'最暖月不到 22 °C，全年有 '+v.months+' 个月均温超过 10 °C。'+(code[2]==='b'?'达到四个月，取 b。':code[2]==='d'?'不足四个月且最冷月低于 −38 °C，取 d。':'不足四个月，取 c。')}</p>
  </>
}

function Classifier({places}:{places:ClimatePlace[]}){
  const {sites,ordered}=useMemo(()=>{
    const collator=new Intl.Collator('zh-CN')
    return {sites:new Map(places.map(p=>[key(p),p])),ordered:[...places].sort((a,b)=>collator.compare(short(a),short(b)))}
  },[places])
  const [trial,change]=useLabState<Trial>('classify',original,v=>!!v&&sites.has(v.place)&&Number.isInteger(v.rain)&&v.rain>=0&&v.rain<=200&&
    typeof v.shift==='number'&&Number.isInteger(v.shift*2)&&Math.abs(v.shift)<=10)
  const {place,shift,rain}=trial
  const selected=sites.get(place)!
  const values=climateClass(selected.temperature,selected.precipitation,shift,rain)
  const baseline=climateClass(selected.temperature,selected.precipitation)
  const official=legend.find(l=>l.value===selected.climateValue)!
  const modified=!!shift||rain!==100
  const choose=(id:string)=>change({...original,place:id})
  const season=values.april?'4 至 9 月':'10 月至次年 3 月'
  return <>
    <div className="kg-places" role="group" aria-label="切换气候样本">
      {choices.map(id=><button key={id} aria-pressed={id===place} onClick={()=>choose(id)}>{short(sites.get(id)!)}</button>)}
    </div>
    <label className="kg-picker"><span>全部 {places.length} 处</span>
      <select aria-label="选择气候样本" value={place} onChange={event=>choose(event.currentTarget.value)}>
        {ordered.map(p=><option key={p.id} value={key(p)}>{p.name}</option>)}
      </select>
    </label>
    <div className="kg-results" aria-live="polite" aria-atomic="true">
      <div><span>{short(selected)} · 地图原值</span><strong>{official.code}</strong><span>{official.name}</span></div>
      <div><span>{modified?'假设情景':'用月均值推算'}</span><strong>{values.code}</strong><span>{climateName(values.code)}</span></div>
    </div>
    <div className="kg-sliders">
      <label><span>各月气温变化 <b>{sign(shift)}</b></span>
        <input type="range" min="-10" max="10" step=".5" value={shift} aria-label="各月气温变化" aria-valuetext={sign(shift)}
          onChange={event=>change({...trial,shift:event.currentTarget.valueAsNumber})}/></label>
      <label><span>各月降水调至 <b>{rain}%</b></span>
        <input type="range" min="0" max="200" step="1" value={rain} aria-label="各月降水调至" aria-valuetext={rain+'%'}
          onChange={event=>change({...trial,rain:event.currentTarget.valueAsNumber})}/></label>
    </div>
    <div className="kg-reset"><span>{modified?'原月均值推算为 '+baseline.code+'。滑块只改变试算。':'改变各月气温或降水，观察哪一道界限最先跨过。'}</span>
      <button onClick={()=>choose(place)} disabled={!modified}><RotateCcw size={15} aria-hidden="true"/>还原</button></div>
    <Gate values={values}/>
    {official.code!==baseline.code&&<p className="kg-note">原图的 {official.code} 和月均值算出的 {baseline.code} 为什么不同？原图先在细格上分类，再取较大格中出现最多的类型。把温度和降水先平均，再分类，结果可能跨过界限。</p>}
    <details>
      <summary>展开计算过程和资料来源</summary>
      <p>年均温 {number(values.mean,3)} °C。把 4 至 9 月和 10 月至次年 3 月分成两段，{season}是暖半年，降水 {number(values.warmRain)} 毫米。冷半年降水 {number(values.coolRain)} 毫米。</p>
      <p>以毫米计，干旱界限是年均温数值的 20 倍，再加上季节修正值。暖半年雨量超过冷半年的 2.333 倍，加 280。冷半年超过暖半年的 2.333 倍，加 0。其余情况加 140。这里加 {values.bonus}，界限为 {number(values.threshold,3)} 毫米。实线标出正的干旱界限，虚线标出它的一半。</p>
      <Subtype values={values}/>
      <p>Beck 等（2023）V3 · 1991–2020 年。格心为经度 {selected.sampleCoordinates[0]}°、纬度 {selected.sampleCoordinates[1]}°。
        {selected.sampling!=='containing grid cell'&&'采用附近有完整资料的陆地格网，距参考点约 '+selected.sampleDistanceKm+' 千米。'}
        原图取多组资料分别分类后的众数，从 0.01° 汇总到 0.5° 时再取多数类别。试算使用本站 0.5° 集合月均值，按未作显示舍入的数值判断。设定的变化只演示分类规则，不预测未来气候。</p>
      {evidence.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}
    </details>
  </>
}

export default function ClimateClass(){
  const series=useLocalJson<ClimateSeries>('data/learning-climate.json')
  return <section className="reading-experiment kg-lab" aria-label={title}>
    <h3>{title}</h3>
    {series.error?<p role="alert">月气候资料暂时打不开。<button onClick={series.retry}>再试一次</button></p>:
      series.data?<Classifier places={series.data.places}/>:<p role="status">正在读取月气候资料…</p>}
  </section>
}
