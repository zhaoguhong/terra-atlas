import {useMemo,useState} from 'react'
import {ArrowRight,Compass,Droplets,Mountain,Thermometer} from 'lucide-react'
import type {ClimatePlace,ClimateSeries} from '../types'
import {useLocalJson} from '../lib/learning'
import route from '../data/qinling-route.json'
import QinlingRouteProfile from './QinlingRouteProfile'
import SichuanComparison from './SichuanComparison'
import './ChinaRegionsActivities.css'

interface CityOption {
  id: string
  label: string
  region: string
  lat: string
}

const CITY_OPTIONS: CityOption[] = [
  {id:'climate-place-harbin',label:'哈尔滨',region:'北方 · 东北',lat:'45.8°N'},
  {id:'climate-place-beijing',label:'北京',region:'北方 · 华北',lat:'39.9°N'},
  {id:'climate-place-jinan',label:'济南',region:'北方 · 华北',lat:'36.7°N'},
  {id:'climate-place-xian',label:'西安',region:'北方 · 关中',lat:'34.3°N'},
  {id:'climate-place-wuhan',label:'武汉',region:'南方 · 长江中游',lat:'30.6°N'},
  {id:'climate-place-shanghai',label:'上海',region:'南方 · 长三角',lat:'31.2°N'},
  {id:'climate-place-chengdu',label:'成都',region:'南方 · 四川盆地',lat:'30.6°N'},
  {id:'climate-place-kunming',label:'昆明',region:'南方 · 云贵高原',lat:'24.9°N'},
  {id:'climate-place-guangzhou',label:'广州',region:'南方 · 珠三角',lat:'23.1°N'},
  {id:'climate-place-haikou',label:'海口',region:'南方 · 热带沿海',lat:'20.0°N'},
  {id:'climate-place-xilingol-pasture',label:'锡林郭勒',region:'西北 · 草原牧区',lat:'44.0°N'},
  {id:'climate-place-hetao-irrigation',label:'河套灌区',region:'西北 · 黄河灌区',lat:'40.9°N'},
  {id:'climate-place-urumqi',label:'乌鲁木齐',region:'西北 · 天山北麓',lat:'43.8°N'},
  {id:'climate-place-lhasa',label:'拉萨',region:'青藏 · 雅鲁藏布谷地',lat:'29.7°N'},
]

const COMPARE_PRESETS = [
  {
    id:'lat30',
    title:'北纬 30° 看海拔',
    a:'climate-place-wuhan',
    b:'climate-place-lhasa',
    note:'武汉与拉萨纬度只差不到 1°，但青藏高原的海拔把 7 月格网均温拉低了 17°C，≥10°C 的暖季从 9 个月压缩到 3 个月。',
  },
  {
    id:'spring-drought',
    title:'春旱 vs 梅雨',
    a:'climate-place-beijing',
    b:'climate-place-wuhan',
    note:'3–5 月北京只落下 60 毫米雨（占全年 11%），麦田返青急需浇水；7 月又一口气泼下 193 毫米。武汉春季已有 384 毫米，6–7 月梅雨更需排涝。',
  },
  {
    id:'north-pair',
    title:'东北 vs 华北',
    a:'climate-place-harbin',
    b:'climate-place-beijing',
    note:'哈尔滨 1 月比北京冷近 15°C，7 月却有 23.5°C，并不比华北凉多少；决定熟制差异的关键是暖季长短——哈尔滨 ≥10°C 只有 5 个月。',
  },
  {
    id:'inner-mongolia',
    title:'等雨 vs 引河',
    a:'climate-place-xilingol-pasture',
    b:'climate-place-hetao-irrigation',
    note:'都在内蒙古，河套年降水仅 151 毫米，比锡林郭勒（301 毫米）还干一半；全靠黄河水引入灌渠，才在干旱带撑起大片粮田。',
  },
  {
    id:'south-pair',
    title:'云贵高原 vs 岭南',
    a:'climate-place-kunming',
    b:'climate-place-guangzhou',
    note:'昆明与广州纬度只差 1.8°，海拔却把昆明 7 月按在 20.1°C（比广州低 9°C），全年最热与最冷月温差仅 11°C。',
  },
] as const

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const warmMonths = (place: ClimatePlace) => place.temperature.filter(temp => temp >= 10).length
const springShare = (place: ClimatePlace) => {
  const annual = sum(place.precipitation)
  return annual > 0 ? Math.round(sum(place.precipitation.slice(2, 5)) / annual * 100) : 0
}

export function ChinaClimateCompare(){
  const series = useLocalJson<ClimateSeries>('data/learning-climate.json')
  const [cityA, setCityA] = useState<string>(COMPARE_PRESETS[0].a)
  const [cityB, setCityB] = useState<string>(COMPARE_PRESETS[0].b)
  const [month, setMonth] = useState<number>(6)

  const byId = useMemo(() => new Map((series.data?.places || []).map(place => [place.id, place])), [series.data])
  const placeA = byId.get(cityA)
  const placeB = byId.get(cityB)
  const optA = CITY_OPTIONS.find(option => option.id === cityA)
  const optB = CITY_OPTIONS.find(option => option.id === cityB)
  const activePreset = COMPARE_PRESETS.find(preset => preset.a === cityA && preset.b === cityB)

  const chart = useMemo(() => {
    if (!placeA || !placeB) return null
    const temps = [...placeA.temperature, ...placeB.temperature]
    const rains = [...placeA.precipitation, ...placeB.precipitation]
    const lo = Math.floor((Math.min(...temps, -2) - 2) / 10) * 10
    const hi = Math.ceil((Math.max(...temps, 30) + 2) / 10) * 10
    const steps = Math.max(4, Math.round((hi - lo) / 10))
    const pStep = Math.ceil(Math.max(200, Math.max(...rains)) / (steps * 20)) * 20
    const maxP = pStep * steps
    return {lo, hi, steps, maxP}
  }, [placeA, placeB])

  const width = 620, height = 248, left = 42, right = 44, top = 22, bottom = 32
  const plotW = width - left - right, plotH = height - top - bottom
  const x = (index: number) => left + (index + 0.5) * plotW / 12
  const yT = (value: number) => top + plotH - (value - (chart?.lo ?? -20)) / ((chart?.hi ?? 35) - (chart?.lo ?? -20)) * plotH
  const yP = (value: number) => top + plotH - value / (chart?.maxP ?? 300) * plotH

  return <section className="reading-experiment cr-widget" aria-label="双城气候同轴对照台">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Thermometer size={14} aria-hidden="true"/>互动对照 · 真实格网气候</span>
        <h3>把两座中国城市放到同一把尺子上</h3>
      </div>
      <p>选一组经典对照，或自由切换任意两地。同一套气温和降水坐标下，点击任意月份可以查看当月差值。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="推荐对照组合">
      {COMPARE_PRESETS.map(preset => (
        <button key={preset.id} type="button" aria-pressed={activePreset?.id === preset.id} onClick={() => {setCityA(preset.a); setCityB(preset.b)}}>
          {preset.title}
        </button>
      ))}
    </div>

    <div className="cr-pickers">
      <label className="cr-picker cr-picker-a">
        <span><i className="cr-dot cr-dot-a"/>城市 A</span>
        <select aria-label="选择城市 A" value={cityA} onChange={event => setCityA(event.target.value)}>
          {CITY_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}（{option.region} · {option.lat}）</option>)}
        </select>
      </label>
      <label className="cr-picker cr-picker-b">
        <span><i className="cr-dot cr-dot-b"/>城市 B</span>
        <select aria-label="选择城市 B" value={cityB} onChange={event => setCityB(event.target.value)}>
          {CITY_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}（{option.region} · {option.lat}）</option>)}
        </select>
      </label>
    </div>

    {series.error ? <div className="cr-status" role="alert"><span>气候数据暂未加载成功。</span><button type="button" onClick={series.retry}>重试</button></div> : !placeA || !placeB || !chart ? (
      <p className="cr-status" role="status">正在加载 1991–2020 格网气候数据…</p>
    ) : (
      <>
        {activePreset && <p className="cr-insight">{activePreset.note}</p>}

        <div className="cr-chart-wrap">
          <div className="cr-legend">
            <span><i className="cr-line-key cr-a"/>{optA?.label} 气温 / 降水</span>
            <span><i className="cr-line-key cr-b"/>{optB?.label} 气温 / 降水</span>
            <span className="cr-legend-hint">点选月份查看差值</span>
          </div>
          <svg className="cr-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${optA?.label}与${optB?.label}十二个月平均气温与降水同轴对比图`}>
            {Array.from({length: chart.steps + 1}, (_, step) => {
              const yy = top + plotH * step / chart.steps
              const tVal = Math.round(chart.hi - (chart.hi - chart.lo) * step / chart.steps)
              const pVal = Math.round(chart.maxP * (1 - step / chart.steps))
              const isZero = tVal === 0
              return <g key={step}>
                <line x1={left} x2={width - right} y1={yy} y2={yy} className={isZero ? 'cr-zero-line' : 'cr-grid'}/>
                <text x={left - 7} y={yy + 4} textAnchor="end" className="cr-axis-text">{tVal}°</text>
                <text x={width - right + 7} y={yy + 4} textAnchor="start" className="cr-axis-text">{pVal}</text>
                {isZero && <text x={left + 6} y={yy - 5} className="cr-zero-label">0°C 冰点线</text>}
              </g>
            })}
            <text x={left - 7} y={13} textAnchor="end" className="cr-axis-unit">°C</text>
            <text x={width - right + 7} y={13} textAnchor="start" className="cr-axis-unit">mm</text>

            <rect x={x(month) - plotW / 24} y={top} width={plotW / 12} height={plotH} className="cr-month-focus"/>

            {placeA.precipitation.map((rainA, index) => {
              const rainB = placeB.precipitation[index]
              const cx = x(index)
              const barW = 9
              const hA = Math.max(0, plotH - (yP(rainA) - top))
              const hB = Math.max(0, plotH - (yP(rainB) - top))
              return <g key={index}>
                <rect x={cx - barW - 1} y={yP(rainA)} width={barW} height={hA} rx={2} className="cr-bar-a"/>
                <rect x={cx + 1} y={yP(rainB)} width={barW} height={hB} rx={2} className="cr-bar-b"/>
              </g>
            })}

            <path d={placeA.temperature.map((temp, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${yT(temp).toFixed(1)}`).join(' ')} className="cr-curve-a"/>
            <path d={placeB.temperature.map((temp, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${yT(temp).toFixed(1)}`).join(' ')} className="cr-curve-b"/>

            {placeA.temperature.map((tempA, index) => {
              const tempB = placeB.temperature[index]
              const selected = index === month
              return <g key={index} className="cr-month-hit" onClick={() => setMonth(index)}>
                <rect x={x(index) - plotW / 24} y={top} width={plotW / 12} height={plotH + bottom} fill="transparent"/>
                <circle cx={x(index)} cy={yT(tempA)} r={selected ? 5 : 3} className="cr-point-a"/>
                <circle cx={x(index)} cy={yT(tempB)} r={selected ? 5 : 3} className="cr-point-b"/>
                <text x={x(index)} y={height - 10} textAnchor="middle" className={selected ? 'cr-month-text is-active' : 'cr-month-text'}>{index + 1}月</text>
              </g>
            })}
          </svg>

          <div className="cr-month-readout" aria-live="polite">
            <strong>{month + 1} 月实况对比</strong>
            <span>
              <i className="cr-dot cr-dot-a"/>{optA?.label}：{placeA.temperature[month].toFixed(1)}°C / {Math.round(placeA.precipitation[month])} mm
            </span>
            <span>
              <i className="cr-dot cr-dot-b"/>{optB?.label}：{placeB.temperature[month].toFixed(1)}°C / {Math.round(placeB.precipitation[month])} mm
            </span>
            <span className="cr-delta">
              温差 {Math.abs(placeA.temperature[month] - placeB.temperature[month]).toFixed(1)}°C · 雨量差 {Math.abs(Math.round(placeA.precipitation[month] - placeB.precipitation[month]))} mm
            </span>
          </div>
        </div>

        <div className="cr-metrics">
          <div>
            <span>1 月均温（冬寒）</span>
            <b><i className="cr-dot cr-dot-a"/>{placeA.temperature[0].toFixed(1)}°C</b>
            <b><i className="cr-dot cr-dot-b"/>{placeB.temperature[0].toFixed(1)}°C</b>
          </div>
          <div>
            <span>7 月均温（夏热）</span>
            <b><i className="cr-dot cr-dot-a"/>{placeA.temperature[6].toFixed(1)}°C</b>
            <b><i className="cr-dot cr-dot-b"/>{placeB.temperature[6].toFixed(1)}°C</b>
          </div>
          <div>
            <span>≥10°C 暖季时长</span>
            <b><i className="cr-dot cr-dot-a"/>{warmMonths(placeA)} 个月</b>
            <b><i className="cr-dot cr-dot-b"/>{warmMonths(placeB)} 个月</b>
          </div>
          <div>
            <span>年降水（3–5月占比）</span>
            <b><i className="cr-dot cr-dot-a"/>{Math.round(sum(placeA.precipitation))} mm ({springShare(placeA)}%)</b>
            <b><i className="cr-dot cr-dot-b"/>{Math.round(sum(placeB.precipitation))} mm ({springShare(placeB)}%)</b>
          </div>
        </div>

        <small className="cr-footnote">数据来源：Beck 等（2023）V3 · 1991–2020 · 0.5° 格网长期平均。格网会平均周围山谷与高地，如拉萨格网包含周边高海拔山地，气温低于河谷城区实测。</small>
      </>
    )}
  </section>
}

const divideKm = route.samples[route.divideIndex].km
const totalKm = route.samples[route.samples.length - 1].km
const divideFraction = route.divideIndex / (route.samples.length - 1)

function qinlingZone(km: number){
  if (km < 16) return {stage:'关中平原 · 西安南郊',basin:'渭河 → 黄河',side:'north' as const,note:'出西安城南，平坦的关中平原几乎一直铺到山脚。发源于秦岭北坡的支流穿过山谷汇入渭河，最终奔向黄河。'}
  if (km < divideKm - 7) return {stage:'秦岭北坡 · 骤然抬升',basin:'渭河 → 黄河',side:'north' as const,note:'地形剖面突然拉起，一道道山脊像城墙般横在冷空气南下的路上。落在这一侧的雨水，顺着陡峭北坡流回渭河。'}
  if (km <= divideKm + 7) return {stage:'秦岭主脊 · 两大流域分水岭',basin:'北入黄河 · 南入长江',side:'divide' as const,note:'约 102 公里处是黄河与长江水系的分水岭。一场雨落在山脊北侧经渭河入黄河，落在南侧经汉江入长江，从此走向两个水系。'}
  if (km < totalKm - 16) return {stage:'秦岭南坡 · 群山渐缓',basin:'汉江 → 长江',side:'south' as const,note:'越过主脊往南仍要穿过数重山岭，但地势总体趋缓、谷地更宽，湿润气流更容易顺谷地北上，溪流全部汇入汉江水系。'}
  return {stage:'汉中盆地 · 汉江河谷',basin:'汉江 → 长江',side:'south' as const,note:'海拔重新摊平。汉中坐落在秦岭与大巴山之间的河谷盆地，冬季冷空气已被北侧大山大幅削弱，水田与油菜田沿汉江铺开。'}
}

export function QinlingDivideExplorer(){
  const [position, setPosition] = useState(0)
  const [trial, setTrial] = useState<{fraction:number; revealed:boolean} | null>(null)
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
      <p>左右拖动下方真实地形剖面，观察海拔如何骤升又摊平、雨水在哪一道山脊彻底分开流向。</p>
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
        <button type="button" className="cr-reveal-btn" onClick={() => {setPosition(divideFraction); setTrial({...trial, revealed:true})}}>揭晓真实分水岭</button>
      </div>
    ) : (
      <div className="cr-qinling-card" aria-live="polite">
        <div className="cr-qinling-meta">
          <strong>{zone.stage}</strong>
          <span className={`cr-basin-tag is-${zone.side}`}><Droplets size={13} aria-hidden="true"/>雨水去向：{zone.basin}</span>
        </div>
        {trial?.revealed && (
          <p className="cr-trial-result">
            你的猜测在距西安 {Math.round(trial.fraction * totalKm)} 公里处，距真实流域分界（约 {Math.round(divideKm)} 公里）相差 <strong>{Math.abs(Math.round(trial.fraction * totalKm - divideKm))} 公里</strong>。
            <button type="button" onClick={() => setTrial({fraction:0.25, revealed:false})}>再猜一次</button>
          </p>
        )}
        <p>{zone.note}</p>
      </div>
    )}

    <div className="cr-qinling-foot">
      <small>高程采样自 Mapzen / Tilezen 地形数据（201 点，间距约 1.1 km）；分水岭依据 BasinATLAS v1.0 第 3 级流域估算。</small>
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
  const [month, setMonth] = useState(3)

  const places = useMemo(() => {
    const map = new Map((series.data?.places || []).map(place => [place.id, place]))
    return TRANSECT_CITIES.map(city => ({city, data:map.get(city.id)}))
  }, [series.data])

  const ready = places.every(entry => entry.data)

  return <section className="reading-experiment cr-widget" aria-label="从哈尔滨到广州：东部四城十二个月冷暖与农时">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Droplets size={14} aria-hidden="true"/>互动时间轴 · 纵贯 23 个纬度</span>
        <h3>拖动月份，看同一天里东部四城的冷暖与农时</h3>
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
            const rainPct = Math.max(2, Math.min(100, rain / 380 * 100))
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

        <small className="cr-footnote">气温与降水取自 Beck 等（2023）V3 1991–2020 0.5° 格网长期平均；温度条标尺范围为 -22°C 至 34°C，竖线依次标出 0°C 与 10°C。</small>
      </>
    )}
  </section>
}

export function SichuanReliefCallout(){
  return <section className="reading-experiment cr-widget cr-sichuan-callout" aria-label="四川盆地地形与人口互动对照">
    <div className="cr-sichuan-body">
      <div>
        <span className="cr-kicker"><Mountain size={14} aria-hidden="true"/>互动卷帘 · 一省跨两级阶梯</span>
        <h3>拉动分隔线：看四川的人口怎样贴着盆底铺开</h3>
        <p>把地形图与 2020 年人口密度叠在同一块底图上，能一眼看出成都、重庆所在盆底的稠密聚落，与西侧川西高原的高海拔留白之间的陡峭反差。</p>
      </div>
      <div className="cr-sichuan-action">
        <SichuanComparison/>
      </div>
    </div>
  </section>
}
