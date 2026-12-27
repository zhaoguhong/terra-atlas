import {useLabState} from '../lib/lab-state'
import {useMemo} from 'react'
import {ArrowRight,Compass,Droplets,Mountain} from 'lucide-react'
import type {ClimatePlace,ClimateSeries} from '../types'
import {useLocalJson} from '../lib/learning'
import route from '../data/qinling-route.json'
import QinlingRouteProfile from './QinlingRouteProfile'
import SichuanComparison from './SichuanComparison'
import './ChinaRegionsActivities.css'

const warmMonths = (place: ClimatePlace) => place.temperature.filter(temp => temp >= 10).length
const divideKm = route.divide.km
const totalKm = route.samples[route.samples.length - 1].km
const divideFraction = route.divideIndex / (route.samples.length - 1)

function qinlingZone(km: number){
  if (km < 43) return {stage:'关中平原 · 走向山前',basin:'渭河 → 黄河',side:'north' as const,note:'西安样点海拔约 415 米。沿线走出近 40 公里，地面仍在 450 米上下。把视线移向北边，秦岭北坡流下来的溪水在平原上汇入渭河。'}
  if (km < 60) return {stage:'秦岭北麓 · 地势陡升',basin:'渭河 → 黄河',side:'north' as const,note:'从距西安约 43 公里到 55 公里，样点高程从约 490 米升到约 1,950 米。山前这段陡坡很醒目，两大水系的分界却在更远的山里。'}
  if (km < divideKm - 7) return {stage:'秦岭北坡 · 山脊与深谷',basin:'渭河 → 黄河',side:'north' as const,note:'越过第一道陡坡，剖面一再降到谷底，又升上山脊。这些山谷各有出口，这一侧的溪水汇入渭河后，仍会一起向东流。'}
  if (km <= divideKm + 7) return {stage:'秦岭主脊 · 分水岭附近',basin:'北入黄河 · 南入长江',side:'divide' as const,note:'汇水分界与剖面相交在距西安约 102.4 公里处，最近的高程样点在 102.7 公里处。往北，水经渭河入黄河。往南，水经汉江入长江。'}
  if (km < 190) return {stage:'秦岭南坡 · 山岭渐低',basin:'汉江 → 长江',side:'south' as const,note:'距西安约 150 公里，剖面已经下到海拔 800 米左右，随后又升到 1,200 米以上。这里还有支流之间的小分水岭，溪水沿山谷流出后，仍能汇入同一条汉江。'}
  return {stage:'汉中盆地 · 汉江河谷',basin:'汉江 → 长江',side:'south' as const,note:'最后约 30 公里，剖面又平缓下来。北面的秦岭和南面的米仓山之间，汉江横穿盆地，向东流去。'}
}

export function QinlingDivideExplorer(){
  const [position, setPosition] = useLabState<number>('qinling-position',0,n=>Number.isFinite(n)&&n>=0&&n<=1)
  const [trial, setTrial] = useLabState<{fraction:number; revealed:boolean} | null>('qinling-guess',null,
    v=>v===null||Object.keys(v).length===2&&Number.isFinite(v.fraction)&&v.fraction>=0&&v.fraction<=1&&typeof v.revealed==='boolean')
  const picking = !!trial && !trial.revealed
  const activeFraction = picking ? trial.fraction : position
  const km = activeFraction * totalKm
  const zone = qinlingZone(km)

  return <section className="reading-experiment cr-widget cr-qinling" aria-label="西安至汉中 221 公里秦岭剖面与分水岭探索">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Mountain size={14} aria-hidden="true"/>互动剖面 · 西安 → 汉中 221 公里</span>
        <h3>沿着地面起伏，亲手翻过秦岭</h3>
      </div>
      <p>第一道陡坡和两大水系的分界相隔多远？拖动剖面，看看翻过几道山脊才到分水岭。</p>
    </div>

    <div className="cr-qinling-stops" role="group" aria-label="快速定位沿线停靠点">
      <button type="button" aria-pressed={!picking && km < 12} onClick={() => {setTrial(null); setPosition(0)}}>① 西安起点（0 km）</button>
      <button type="button" aria-pressed={!picking && Math.abs(km - divideKm) < 6} onClick={() => {setTrial(null); setPosition(divideFraction)}}>② 秦岭分水岭（约 102 km）</button>
      <button type="button" aria-pressed={!picking && km > totalKm - 10} onClick={() => {setTrial(null); setPosition(1)}}>③ 汉中盆地（221 km）</button>
      <button type="button" className="cr-challenge-btn" aria-pressed={picking} onClick={() => setTrial(picking ? null : {fraction:0.25, revealed:false})}>
        <Compass size={14} aria-hidden="true"/>{picking ? '退出猜测' : '猜一猜分水岭在哪'}
      </button>
    </div>

    <div className="cr-qinling-profile-box">
      <QinlingRouteProfile
        progress={activeFraction}
        picking={picking}
        guess={trial?.revealed ? trial.fraction : undefined}
        onSeek={fraction => picking ? setTrial({fraction, revealed:false}) : setPosition(fraction)}
        onCommit={() => {}}
      />
    </div>

    {picking ? (
      <div className="cr-qinling-trial" role="status">
        <p>你当前选在距西安 <strong>{Math.round(trial.fraction * totalKm)} 公里</strong> 处。沿着剖面找一找：哪一道山脊把雨水彻底分给黄河和长江？</p>
        <button type="button" className="cr-reveal-btn" onClick={() => {setPosition(divideFraction); setTrial({...trial, revealed:true})}}>揭晓分水岭位置</button>
      </div>
    ) : (
      <div className="cr-qinling-card" aria-live="polite">
        <div className="cr-qinling-meta">
          <strong>{zone.stage}</strong>
          <span className={`cr-basin-tag is-${zone.side}`}><Droplets size={13} aria-hidden="true"/>雨水去向：{zone.basin}</span>
        </div>
        {trial?.revealed && (
          <p className="cr-trial-result">
            你的猜测在距西安 {Math.round(trial.fraction * totalKm)} 公里处，与图上分界（约 {divideKm.toFixed(1)} 公里）相差 <strong>{Math.abs(trial.fraction * totalKm - divideKm).toFixed(1)} 公里</strong>。
            <button type="button" onClick={() => setTrial({fraction:0.25, revealed:false})}>再猜一次</button>
          </p>
        )}
        <p>{zone.note}</p>
      </div>
    )}

    <div className="cr-qinling-foot">
      <small>沿 WGS84 椭球大地线读取 Mapzen / Tilezen 第 7 级高程瓦片，共 201 点，相邻约 1.1 公里。分界取自 BasinATLAS v1.0 第 3 级概化边界。</small>
      <a className="cr-journey-link" href={`${import.meta.env.BASE_URL}routes/qinling/`}>进入「翻过秦岭」完整地图路线 <ArrowRight size={14}/></a>
    </div>
  </section>
}

interface TransectCity {
  id: string
  name: string
  lat: string
  cropping: string
  phases: string[]
}

const TRANSECT_CITIES: TransectCity[] = [
  {
    id:'climate-place-harbin',
    name:'哈尔滨',
    lat:'45.8°N · 东北平原',
    cropping:'一年一熟',
    phases:['深冬封冻休耕','冰雪未消','积雪渐融','春融备耕','抢播玉米与单季稻','苗期拔节','盛夏灌浆 · 主雨季','籽粒成熟','秋收开镰','秋收收尾','入冬封冻','严冬休耕'],
  },
  {
    id:'climate-place-beijing',
    name:'北京',
    lat:'39.9°N · 华北平原',
    cropping:'一年两熟 / 两年三熟',
    phases:['冬小麦越冬','麦田尚寒','土壤解冻返青','返青拔节 · 警惕春旱','灌浆关键期 · 需春灌','夏收小麦 · 抢种夏玉米','伏暑暴雨 · 注意排涝','玉米灌浆 · 雨季后段','秋高气爽 · 准备秋收','秋收玉米 · 播种冬麦','冬麦出苗分蘖','入冬越冬'],
  },
  {
    id:'climate-place-wuhan',
    name:'武汉',
    lat:'30.6°N · 长江中游',
    cropping:'一年两熟',
    phases:['油菜与冬麦越冬','早春湿冷','油菜抽薹开花','春雨润田 · 早稻育秧','早稻插秧 · 油菜收割','进入梅雨 · 排涝防渍','盛夏高温 · 双季稻抢收抢种','伏旱间歇 · 晚稻抽穗','晚稻灌浆','晚稻秋收 · 播冬油菜','油菜壮苗','温和越冬'],
  },
  {
    id:'climate-place-guangzhou',
    name:'广州',
    lat:'23.1°N · 珠江三角洲',
    cropping:'一年两到三熟',
    phases:['暖冬仍可种冬菜','早春备耕育秧','早稻插秧 · 春雨渐密','前汛期降雨明显增多','龙舟水活跃 · 早稻抽穗','全年降水峰值 · 防洪排涝','早稻收割 · 晚稻插秧','台风雨季 · 晚稻生长','晚稻孕穗','秋高气爽 · 晚稻成熟','晚稻收割 · 接茬冬作','暖冬常绿 · 蔬果照常生长'],
  },
]

const SEASON_JUMPS = [
  {month:0,label:'1 月 · 隆冬'},
  {month:3,label:'4 月 · 春旱窗口'},
  {month:6,label:'7 月 · 盛夏主汛'},
  {month:9,label:'10 月 · 秋收播麦'},
]

function tempTone(temp: number){
  if (temp < 0) return 'is-freeze'
  if (temp < 10) return 'is-cool'
  if (temp < 22) return 'is-mild'
  return 'is-hot'
}

export function ChinaSeasonSlice(){
  const series = useLocalJson<ClimateSeries>('data/learning-climate.json')
  const [month, setMonth] = useLabState<number>('china-season-slice',3,n=>Number.isInteger(n)&&n>=0&&n<12)

  const places = useMemo(() => {
    const map = new Map((series.data?.places || []).map(place => [place.id, place]))
    return TRANSECT_CITIES.map(city => ({city, data:map.get(city.id)}))
  }, [series.data])

  const ready = places.every(entry => entry.data)

  return <section className="reading-experiment cr-widget" aria-label="从哈尔滨到广州：东部四城十二个月冷暖与农时">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Droplets size={14} aria-hidden="true"/>互动时间轴 · 纵贯 23 个纬度</span>
        <h3>同一个月，东部四城的冷暖与农时有何不同？</h3>
      </div>
      <p>默认停在 4 月——留意北京与武汉、广州的雨量反差；再滑到 1 月和 7 月，看看“北方冷”究竟冷在什么时候。</p>
    </div>

    <div className="cr-season-controls">
      <div className="cr-presets" role="group" aria-label="关键月份快捷切换">
        {SEASON_JUMPS.map(item => (
          <button key={item.month} type="button" aria-pressed={month === item.month} onClick={() => setMonth(item.month)}>
            {item.label}
          </button>
        ))}
      </div>
      <label className="cr-month-slider">
        <span>当前查看：<strong>{month + 1} 月</strong></span>
        <input type="range" min={0} max={11} step={1} value={month} aria-label="选择月份" aria-valuetext={`${month + 1} 月`} onChange={event => setMonth(Number(event.target.value))}/>
        <small aria-hidden="true">{Array.from({length:12}, (_, i) => <i key={i} className={i === month ? 'is-now' : ''}>{i + 1}</i>)}</small>
      </label>
    </div>

    {series.error ? <div className="cr-status" role="alert"><span>气候数据暂未加载成功。</span><button type="button" onClick={series.retry}>重试</button></div> : !ready ? (
      <p className="cr-status" role="status">正在加载四城月气候资料…</p>
    ) : (
      <>
        <div className="cr-transect-list" aria-live="polite">
          {places.map(({city, data}) => {
            const temp = data!.temperature[month]
            const rain = Math.round(data!.precipitation[month])
            const tempPct = Math.max(2, Math.min(100, (temp + 22) / 56 * 100))
            const zeroPct = (0 + 22) / 56 * 100
            const tenPct = (10 + 22) / 56 * 100
            const rainPct = data!.precipitation[month] / 380 * 100
            return <div key={city.id} className="cr-transect-row">
              <div className="cr-transect-city">
                <strong>{city.name}</strong>
                <span>{city.lat}</span>
                <em>{city.cropping}</em>
              </div>
              <div className="cr-transect-bars">
                <div className="cr-bar-line">
                  <span className="cr-bar-label">均温</span>
                  <div className="cr-temp-track" aria-hidden="true">
                    <i className={`cr-temp-fill ${tempTone(temp)}`} style={{width:`${tempPct}%`}}/>
                    <b className="cr-tick" style={{left:`${zeroPct}%`}} title="0°C"/>
                    <b className="cr-tick is-warm" style={{left:`${tenPct}%`}} title="10°C"/>
                  </div>
                  <strong className="cr-num">{temp.toFixed(1)}°C</strong>
                </div>
                <div className="cr-bar-line">
                  <span className="cr-bar-label">降水</span>
                  <div className="cr-rain-track" aria-hidden="true">
                    <i className="cr-rain-fill" style={{width:`${rainPct}%`}}/>
                  </div>
                  <strong className="cr-num">{rain} mm</strong>
                </div>
                <p className="cr-phase-note">{month + 1} 月田间节奏：{city.phases[month]}</p>
              </div>
            </div>
          })}
        </div>

        <div className="cr-thermal-ribbon" aria-label="四城全年 12 个月热量带分布">
          <div className="cr-ribbon-head">
            <span>全年热量账本（每格为 1 个月）</span>
            <span className="cr-ribbon-key">
              <i className="is-freeze"/>&lt;0°C 封冻
              <i className="is-cool"/>0–10°C 越冬
              <i className="is-mild"/>10–22°C 暖季
              <i className="is-hot"/>≥22°C 盛夏
            </span>
          </div>
          {places.map(({city, data}) => (
            <div key={city.id} className="cr-ribbon-row">
              <span>{city.name}</span>
              <div className="cr-ribbon-cells">
                {data!.temperature.map((temp, index) => (
                  <button key={index} type="button" className={`${tempTone(temp)}${index === month ? ' is-picked' : ''}`} title={`${city.name} ${index + 1} 月：${temp.toFixed(1)}°C`} aria-label={`${city.name} ${index + 1} 月 ${temp.toFixed(1)}°C`} onClick={() => setMonth(index)}>
                    {index + 1}
                  </button>
                ))}
              </div>
              <small>≥10°C：{warmMonths(data!)} 个月</small>
            </div>
          ))}
        </div>

        <small className="cr-footnote">气温与降水取自 Beck 等（2023）V3 1991–2020 0.5° 格网长期平均；温度条标尺范围为 -22°C 至 34°C，竖线依次标出 0°C 与 10°C。降水条满格为 380 毫米。</small>
      </>
    )}
  </section>
}

export function SichuanReliefCallout(){
  return <section className="reading-experiment cr-widget cr-sichuan-callout" aria-label="四川盆地地形与人口互动对照">
    <div className="cr-sichuan-body">
      <div>
        <span className="cr-kicker"><Mountain size={14} aria-hidden="true"/>互动卷帘 · 一省跨两级阶梯</span>
        <h3>四川盆地里，人口最密的地方在哪里？</h3>
        <p>把分隔线从成都平原移到川西高原，比较同一位置的地形和 2020 年人口密度估算。成都和重庆附近有大片人口密集区，往西进了山区，密集区渐渐收窄到河谷里。</p>
      </div>
      <div className="cr-sichuan-action">
        <SichuanComparison/>
      </div>
    </div>
  </section>
}
