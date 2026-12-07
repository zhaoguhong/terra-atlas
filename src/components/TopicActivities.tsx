import {useMemo,useState} from 'react'
import {Anchor,CloudRain,Compass,Droplets,Globe,Layers,Mountain,Snowflake,Thermometer,Users,Waves} from 'lucide-react'
import type {ClimatePlace,ClimateSeries} from '../types'
import {useLocalJson} from '../lib/learning'
import SeasonSnowMap from './SeasonSnowMap'
import './ChinaRegionsActivities.css'
import './TopicActivities.css'

/* ==================== 1. World / Drylands Climate Compare ==================== */
interface WorldCityOption {
  id: string
  label: string
  tag: string
  lat: string
}

const WORLD_CITIES: WorldCityOption[] = [
  {id:'climate-place-singapore',label:'新加坡',tag:'赤道热带雨林',lat:'1.3°N'},
  {id:'climate-place-nairobi',label:'内罗毕',tag:'赤道高原',lat:'1.3°S'},
  {id:'climate-place-cairo',label:'开罗',tag:'副热带沙漠',lat:'30.0°N'},
  {id:'climate-place-lima',label:'利马',tag:'寒流海岸沙漠',lat:'12.0°S'},
  {id:'climate-place-new-delhi',label:'新德里',tag:'热带季风',lat:'28.6°N'},
  {id:'climate-place-rome',label:'罗马',tag:'地中海冬雨',lat:'41.9°N'},
  {id:'climate-place-madrid',label:'马德里',tag:'内陆半干旱',lat:'40.4°N'},
  {id:'climate-place-london',label:'伦敦',tag:'温带海洋',lat:'51.5°N'},
  {id:'climate-place-moscow',label:'莫斯科',tag:'温带大陆性',lat:'55.8°N'},
  {id:'climate-place-reykjavik',label:'雷克雅未克',tag:'高纬暖流海岸',lat:'64.1°N'},
  {id:'climate-place-tokyo',label:'东京',tag:'亚热带季风',lat:'35.7°N'},
  {id:'climate-place-shanghai',label:'上海',tag:'亚热带季风',lat:'31.2°N'},
  {id:'climate-place-wuhan',label:'武汉',tag:'长江中游季风',lat:'30.6°N'},
  {id:'climate-place-harbin',label:'哈尔滨',tag:'温带季风',lat:'45.8°N'},
  {id:'climate-place-urumqi',label:'乌鲁木齐',tag:'欧亚内陆干旱',lat:'43.8°N'},
  {id:'climate-place-hetao-irrigation',label:'河套灌区',tag:'干旱引黄灌区',lat:'40.9°N'},
  {id:'climate-place-xilingol-pasture',label:'锡林郭勒',tag:'温带半干旱草原',lat:'44.0°N'},
  {id:'climate-place-new-york',label:'纽约',tag:'北美东岸',lat:'40.7°N'},
  {id:'climate-place-sydney',label:'悉尼',tag:'南半球东岸',lat:'33.9°S'},
]

const WORLD_PRESETS = [
  {id:'med-monsoon',title:'冬雨夏干 vs 雨热同期',a:'climate-place-rome',b:'climate-place-shanghai',note:'罗马和上海都在亚热带，但地中海气候把雨下在冬天、夏天艳阳少雨；东亚季风则把高温和暴雨全部叠在夏季。'},
  {id:'gulf-stream',title:'高纬暖流奇迹',a:'climate-place-reykjavik',b:'climate-place-harbin',note:'雷克雅未克比哈尔滨偏北整整 18 个纬度，但北大西洋暖流让它 1 月均温保持在 -0.8°C，比哈尔滨暖出 17°C 以上。'},
  {id:'lat30-desert',title:'同在北纬 30°：荒漠 vs 季风',a:'climate-place-cairo',b:'climate-place-wuhan',note:'开罗与武汉几乎踩在同一条纬线上，开罗受副热带高压笼罩全年仅 25 毫米雨，武汉却在季风吹拂下年降 1278 毫米。'},
  {id:'hemisphere',title:'南北半球季节反转',a:'climate-place-new-york',b:'climate-place-sydney',note:'把纽约与悉尼叠在同一张图上，两条气温曲线画出一个对称的 X——北半球盛夏 7 月，正是南半球的隆冬。'},
  {id:'equator-alt',title:'赤道低地 vs 赤道高地',a:'climate-place-singapore',b:'climate-place-nairobi',note:'都在赤道附近，新加坡终年 26–28°C、年雨 2400 毫米；海拔 1700 米左右的内罗毕却常年维持在 17–21°C。'},
] as const

const DRYLAND_PRESETS = [
  {id:'subtropical',title:'回归带荒漠：开罗 vs 武汉',a:'climate-place-cairo',b:'climate-place-wuhan',note:'同在北纬 30°，副热带下沉气流让开罗全年只落下 25 毫米雨，连武汉单月降水都远超它一整年。'},
  {id:'cold-current',title:'寒流海岸沙漠：利马 vs 东京',a:'climate-place-lima',b:'climate-place-tokyo',note:'利马面朝太平洋却年降水仅 104 毫米——秘鲁寒流冷却近岸底层空气，抑制了对流成雨，造出紧贴大海的沙漠。'},
  {id:'interior',title:'深居内陆：乌鲁木齐 vs 伦敦',a:'climate-place-urumqi',b:'climate-place-london',note:'乌鲁木齐深居欧亚大陆腹地，水汽翻山越岭后全年仅剩 274 毫米，冬夏温差高达 34°C；海风直吹的伦敦则温和湿润。'},
  {id:'steppe-oasis',title:'草原与灌区：锡林郭勒 vs 河套',a:'climate-place-xilingol-pasture',b:'climate-place-hetao-irrigation',note:'锡林郭勒靠 301 毫米夏雨养活草场，河套年降水跌至 151 毫米却靠黄河水成为塞上粮仓。'},
] as const

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)

export function WorldClimateCompare({mode = 'world'}: {mode?: 'world' | 'drylands'}){
  const presets = mode === 'drylands' ? DRYLAND_PRESETS : WORLD_PRESETS
  const series = useLocalJson<ClimateSeries>('data/learning-climate.json')
  const [cityA, setCityA] = useState<string>(presets[0].a)
  const [cityB, setCityB] = useState<string>(presets[0].b)
  const [month, setMonth] = useState<number>(6)

  const byId = useMemo(() => new Map((series.data?.places || []).map(p => [p.id, p])), [series.data])
  const placeA = byId.get(cityA)
  const placeB = byId.get(cityB)
  const optA = WORLD_CITIES.find(o => o.id === cityA)
  const optB = WORLD_CITIES.find(o => o.id === cityB)
  const activePreset = presets.find(p => p.a === cityA && p.b === cityB)

  const chart = useMemo(() => {
    if (!placeA || !placeB) return null
    const temps = [...placeA.temperature, ...placeB.temperature]
    const rains = [...placeA.precipitation, ...placeB.precipitation]
    const lo = Math.floor((Math.min(...temps, -2) - 2) / 10) * 10
    const hi = Math.ceil((Math.max(...temps, 30) + 2) / 10) * 10
    const steps = Math.max(4, Math.round((hi - lo) / 10))
    const pStep = Math.ceil(Math.max(200, Math.max(...rains)) / (steps * 20)) * 20
    return {lo, hi, steps, maxP: pStep * steps}
  }, [placeA, placeB])

  const width = 620, height = 248, left = 42, right = 44, top = 22, bottom = 32
  const plotW = width - left - right, plotH = height - top - bottom
  const x = (i: number) => left + (i + 0.5) * plotW / 12
  const yT = (v: number) => top + plotH - (v - (chart?.lo ?? -20)) / ((chart?.hi ?? 35) - (chart?.lo ?? -20)) * plotH
  const yP = (v: number) => top + plotH - v / (chart?.maxP ?? 300) * plotH

  return <section className="reading-experiment cr-widget" aria-label={mode === 'drylands' ? '干旱区与湿润区气候同轴对照台' : '全球双城气候同轴对照台'}>
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Thermometer size={14} aria-hidden="true"/>互动对照 · 真实格网气候</span>
        <h3>{mode === 'drylands' ? '同样靠海或同纬度，为什么这里滴雨难求？' : '把全球两座城市放到同一把气候尺子上'}</h3>
      </div>
      <p>一键切换典型反差组合，或任选两座城市。点击任意月份，直接读出气温和降水的当月差值。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="推荐气候对照">
      {presets.map(p => (
        <button key={p.id} type="button" aria-pressed={activePreset?.id === p.id} onClick={() => {setCityA(p.a); setCityB(p.b)}}>
          {p.title}
        </button>
      ))}
    </div>

    <div className="cr-pickers">
      <label className="cr-picker">
        <span><i className="cr-dot cr-dot-a"/>城市 A</span>
        <select aria-label="选择城市 A" value={cityA} onChange={e => setCityA(e.target.value)}>
          {WORLD_CITIES.map(o => <option key={o.id} value={o.id}>{o.label}（{o.tag} · {o.lat}）</option>)}
        </select>
      </label>
      <label className="cr-picker">
        <span><i className="cr-dot cr-dot-b"/>城市 B</span>
        <select aria-label="选择城市 B" value={cityB} onChange={e => setCityB(e.target.value)}>
          {WORLD_CITIES.map(o => <option key={o.id} value={o.id}>{o.label}（{o.tag} · {o.lat}）</option>)}
        </select>
      </label>
    </div>

    {series.error ? <div className="cr-status" role="alert"><span>气候数据加载失败。</span><button type="button" onClick={series.retry}>重试</button></div> : !placeA || !placeB || !chart ? (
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
          <svg className="cr-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${optA?.label}与${optB?.label}十二个月气候对比图`}>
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
            {placeA.precipitation.map((rA, i) => {
              const rB = placeB.precipitation[i], cx = x(i), barW = 9
              return <g key={i}>
                <rect x={cx - barW - 1} y={yP(rA)} width={barW} height={Math.max(0, plotH - (yP(rA) - top))} rx={2} className="cr-bar-a"/>
                <rect x={cx + 1} y={yP(rB)} width={barW} height={Math.max(0, plotH - (yP(rB) - top))} rx={2} className="cr-bar-b"/>
              </g>
            })}
            <path d={placeA.temperature.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${yT(t).toFixed(1)}`).join(' ')} className="cr-curve-a"/>
            <path d={placeB.temperature.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${yT(t).toFixed(1)}`).join(' ')} className="cr-curve-b"/>
            {placeA.temperature.map((tA, i) => {
              const tB = placeB.temperature[i], active = i === month
              return <g key={i} className="cr-month-hit" onClick={() => setMonth(i)}>
                <rect x={x(i) - plotW / 24} y={top} width={plotW / 12} height={plotH + bottom} fill="transparent"/>
                <circle cx={x(i)} cy={yT(tA)} r={active ? 5 : 3} className="cr-point-a"/>
                <circle cx={x(i)} cy={yT(tB)} r={active ? 5 : 3} className="cr-point-b"/>
                <text x={x(i)} y={height - 10} textAnchor="middle" className={active ? 'cr-month-text is-active' : 'cr-month-text'}>{i + 1}月</text>
              </g>
            })}
          </svg>
          <div className="cr-month-readout" aria-live="polite">
            <strong>{month + 1} 月对比</strong>
            <span><i className="cr-dot cr-dot-a"/>{optA?.label}：{placeA.temperature[month].toFixed(1)}°C / {Math.round(placeA.precipitation[month])} mm</span>
            <span><i className="cr-dot cr-dot-b"/>{optB?.label}：{placeB.temperature[month].toFixed(1)}°C / {Math.round(placeB.precipitation[month])} mm</span>
            <span className="cr-delta">温差 {Math.abs(placeA.temperature[month] - placeB.temperature[month]).toFixed(1)}°C · 雨量差 {Math.abs(Math.round(placeA.precipitation[month] - placeB.precipitation[month]))} mm</span>
          </div>
        </div>
        <div className="cr-metrics">
          <div><span>年较差（最热减最冷）</span><b><i className="cr-dot cr-dot-a"/>{(Math.max(...placeA.temperature) - Math.min(...placeA.temperature)).toFixed(1)}°C</b><b><i className="cr-dot cr-dot-b"/>{(Math.max(...placeB.temperature) - Math.min(...placeB.temperature)).toFixed(1)}°C</b></div>
          <div><span>1 月均温</span><b><i className="cr-dot cr-dot-a"/>{placeA.temperature[0].toFixed(1)}°C</b><b><i className="cr-dot cr-dot-b"/>{placeB.temperature[0].toFixed(1)}°C</b></div>
          <div><span>7 月均温</span><b><i className="cr-dot cr-dot-a"/>{placeA.temperature[6].toFixed(1)}°C</b><b><i className="cr-dot cr-dot-b"/>{placeB.temperature[6].toFixed(1)}°C</b></div>
          <div><span>年降水量</span><b><i className="cr-dot cr-dot-a"/>{Math.round(sum(placeA.precipitation))} mm</b><b><i className="cr-dot cr-dot-b"/>{Math.round(sum(placeB.precipitation))} mm</b></div>
        </div>
        <small className="cr-footnote">数据来源：Beck 等（2023）V3 · 1991–2020 · 0.5° 格网长期平均。</small>
      </>
    )}
  </section>
}

/* ==================== 2. Season Snow Satellite Callout ==================== */
export function SeasonSnowCallout(){
  return <section className="reading-experiment cr-widget cr-sichuan-callout" aria-label="逐月卫星积雪互动地图">
    <div className="cr-sichuan-body">
      <div>
        <span className="cr-kicker"><Snowflake size={14} aria-hidden="true"/>实测卫星影像 · Terra MODIS 12 个月</span>
        <h3>拉动月份，亲眼看地球的白色积雪带怎样南北进退</h3>
        <p>在真实卫星月均积雪覆盖图上，切换全球、青藏高原、东北亚或北美视角，观察冬季雪线南压与夏季退回高纬高山的呼吸节律。</p>
      </div>
      <div className="cr-sichuan-action">
        <SeasonSnowMap/>
      </div>
    </div>
  </section>
}

/* ==================== 3. China Three Steps Elevation Explorer ==================== */
const CHINA_STEPS = [
  {
    id:'step1',
    name:'第一级阶梯 · 青藏高原',
    alt:'平均海拔 4000 米以上',
    border:'东缘界线：昆仑山—祁连山—横断山脉',
    water:'长江、黄河、澜沧江等亚洲大河的发源地，高原冰川与湖泊构成“亚洲水塔”。',
    climate:'高海拔压低气温并把冬季西风拆成南北两支，东南缘深切河谷成为暖湿水汽走廊。',
    places:'青藏高原、柴达木盆地、喜马拉雅山脉',
  },
  {
    id:'step2',
    name:'第二级阶梯 · 高原与大盆地',
    alt:'海拔多在 1000–2000 米（四川盆地底部约 500 米）',
    border:'东缘界线：大兴安岭—太行山—巫山—雪峰山',
    water:'大河从第一级跌落至第二级，再切穿巫山、太行等山脉峡谷（如三峡、壶口），蕴藏巨量水能。',
    climate:'山岭围合出塔里木、准噶尔、四川等盆地，内陆盆地极干，四川盆地却背山挡寒潮。',
    places:'内蒙古高原、黄土高原、云贵高原、塔里木盆地、四川盆地',
  },
  {
    id:'step3',
    name:'第三级阶梯 · 东部平原与丘陵',
    alt:'海拔多低于 500 米（大平原常在 200 米以下）',
    border:'向东没入渤海、黄海与东海宽广的大陆架',
    water:'河流流速骤缓，携带泥沙铺出东北、华北与长江中下游三大冲积平原及三角洲。',
    climate:'地势敞开面向太平洋，夏季风得以深入东部腹地，撑起中国最稠密的农田与城市群。',
    places:'东北平原、华北平原、长江中下游平原、东南丘陵',
  },
] as const

export function ChinaStepsProfile(){
  const [active, setActive] = useState<string>('step1')
  const current = CHINA_STEPS.find(s => s.id === active) || CHINA_STEPS[0]

  return <section className="reading-experiment cr-widget" aria-label="中国地势三级阶梯交互剖面">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Mountain size={14} aria-hidden="true"/>互动切面 · 概念示意（沿北纬 32° 左右西东展布）</span>
        <h3>点选三级阶梯，看西高东低怎样决定大河与季风</h3>
      </div>
      <p>中国地势从西部青藏高原向东逐级跌落入海。点选每一级阶梯，查看它的海拔量级、边界山脉与水汽效应。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择地势阶梯">
      {CHINA_STEPS.map((s, i) => (
        <button key={s.id} type="button" aria-pressed={active === s.id} onClick={() => setActive(s.id)}>
          {`①②③`[i]} {s.name.split(' · ')[1]}
        </button>
      ))}
    </div>

    <div className="cr-chart-wrap">
      <svg className="ta-diagram-svg" viewBox="0 0 640 210" role="img" aria-label="中国地势三级阶梯西高东低概念剖面图">
        <line x1="36" y1="36" x2="616" y2="36" className="cr-grid"/>
        <line x1="36" y1="96" x2="616" y2="96" className="cr-grid"/>
        <line x1="36" y1="156" x2="616" y2="156" className="cr-grid"/>
        <text x="30" y="40" textAnchor="end" className="cr-axis-text">4000m</text>
        <text x="30" y="100" textAnchor="end" className="cr-axis-text">2000m</text>
        <text x="30" y="160" textAnchor="end" className="cr-axis-text">0m</text>

        {/* Step 1 */}
        <path d="M40,156 L40,42 L105,32 L175,38 L220,44 L238,108 L238,156 Z" className={`ta-step-shape${active === 'step1' ? ' is-on' : ''}`} onClick={() => setActive('step1')}/>
        {/* Step 2 */}
        <path d="M238,156 L238,108 L280,102 L335,126 L395,94 L428,136 L428,156 Z" className={`ta-step-shape${active === 'step2' ? ' is-on' : ''}`} onClick={() => setActive('step2')}/>
        {/* Step 3 */}
        <path d="M428,156 L428,136 L485,146 L545,149 L562,156 Z" className={`ta-step-shape${active === 'step3' ? ' is-on' : ''}`} onClick={() => setActive('step3')}/>
        {/* Sea */}
        <path d="M562,156 L616,156 L616,178 L562,178 Z" className="ta-sea-fill"/>
        <text x="589" y="170" textAnchor="middle" className="cr-axis-text">东海</text>

        {/* Summer monsoon arrow */}
        <path d="M595,122 Q510,110 445,105" fill="none" className="ta-flow-arrow"/>
        <text x="526" y="102" textAnchor="middle" className="ta-svg-note">夏季风深入内陆 ←</text>

        <text x="132" y="24" textAnchor="middle" className={active === 'step1' ? 'ta-svg-label is-on' : 'ta-svg-label'} onClick={() => setActive('step1')}>第一级 · 青藏高原</text>
        <text x="330" y="84" textAnchor="middle" className={active === 'step2' ? 'ta-svg-label is-on' : 'ta-svg-label'} onClick={() => setActive('step2')}>第二级 · 高原盆地</text>
        <text x="495" y="132" textAnchor="middle" className={active === 'step3' ? 'ta-svg-label is-on' : 'ta-svg-label'} onClick={() => setActive('step3')}>第三级 · 东部平原</text>
        <text x="238" y="192" textAnchor="middle" className="cr-axis-text">横断山脉</text>
        <text x="428" y="192" textAnchor="middle" className="cr-axis-text">巫山</text>
        <text x="52" y="192" textAnchor="start" className="cr-axis-text">西</text>
        <text x="610" y="192" textAnchor="end" className="cr-axis-text">东</text>
      </svg>
    </div>

    <div className="ta-detail-card" aria-live="polite">
      <div className="ta-detail-top">
        <strong>{current.name}</strong>
        <span>{current.alt}</span>
      </div>
      <dl className="ta-kv">
        <div><dt>边界山脉</dt><dd>{current.border}</dd></div>
        <div><dt>大河效应</dt><dd>{current.water}</dd></div>
        <div><dt>气候影响</dt><dd>{current.climate}</dd></div>
        <div><dt>代表单元</dt><dd>{current.places}</dd></div>
      </dl>
    </div>
    <small className="cr-footnote">概念示意 · 非实测断面；高程量级与分界山脉依据中国地形基础资料整理。</small>
  </section>
}

/* ==================== 4. Yangtze River Trace Explorer ==================== */
interface RiverReachFeature {
  properties: {river: string; from: string; to: string}
  geometry: {coordinates: [number, number][]}
}
interface RiverReachCollection {features: RiverReachFeature[]}

const RIVER_NODES = [
  {id:'yichang',name:'宜昌',river:'长江干流',role:'上中游分界 · 出峡入平原',note:'长江冲出三峡峡谷，江面陡然放宽、坡降骤减，从此进入地势低平、曲流密布的江汉与洞庭平原。'},
  {id:'danjiangkou',name:'丹江口',river:'汉江中上游',role:'秦岭南麓来水枢纽',note:'汇集秦岭南坡与大巴山北坡的清澈来水，同时也是南水北调中线工程的起点水库。'},
  {id:'xiangyang',name:'襄阳',river:'汉江中游',role:'穿行盆地与丘陵走廊',note:'汉江流出秦巴山地后在这里穿过南阳盆地南缘，河谷开阔，向东南奔往江汉平原。'},
  {id:'wuhan',name:'武汉',river:'汉江入长江口',role:'最大支流汇入干流',note:'汉江在这里注入长江干流。两江交汇带来丰沛水量与九省通衢的水运地位，也令汛期防洪压力叠加。'},
  {id:'hukou',name:'湖口',river:'鄱阳湖入江口',role:'中下游分界 · 江湖调蓄',note:'中国最大淡水湖鄱阳湖在这里与长江相通：汛期吞纳江水削峰，枯水期回补干流。'},
  {id:'nanjing',name:'南京',river:'长江下游',role:'深水宽江与感潮河段',note:'江面宽阔深邃，大型海轮可直达内陆港口，潮汐涨落已开始影响下游水位。'},
  {id:'estuary',name:'长江口',river:'入东海口',role:'泥沙沉积与河口三角洲',note:'淡水与海水交汇，携带的泥沙在宽阔河口淤积出崇明岛与沙洲，汇入东海大陆架。'},
] as const

export function YangtzeTraceLab(){
  const trace = useLocalJson<RiverReachCollection>('data/river-trace/reaches.geojson')
  const [selected, setSelected] = useState<string>('wuhan')

  const svgData = useMemo(() => {
    if (!trace.data) return null
    const minLon = 109.5, maxLon = 123.0, minLat = 28.5, maxLat = 33.4
    const W = 620, H = 220, pad = 28
    const proj = ([lon, lat]: [number, number]) => [
      pad + (lon - minLon) / (maxLon - minLon) * (W - pad * 2),
      H - pad - (lat - minLat) / (maxLat - minLat) * (H - pad * 2),
    ]
    const pts = new Map<string, [number, number]>()
    const paths = trace.data.features.map(f => {
      const coords = f.geometry.coordinates
      pts.set(f.properties.from, proj(coords[0]) as [number, number])
      pts.set(f.properties.to, proj(coords[coords.length - 1]) as [number, number])
      const d = coords.map((c, i) => {
        const [px, py] = proj(c)
        return `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`
      }).join(' ')
      return {key:`${f.properties.from}-${f.properties.to}`, river:f.properties.river, from:f.properties.from, to:f.properties.to, d}
    })
    return {paths, pts, W, H}
  }, [trace.data])

  const node = RIVER_NODES.find(n => n.id === selected) || RIVER_NODES[0]

  return <section className="reading-experiment cr-widget" aria-label="长江与汉江实测河道节点漫游">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Waves size={14} aria-hidden="true"/>实测河道追踪 · 汉江与长江中下游</span>
        <h3>顺着真实河道，从宜昌、丹江口一路走到东海</h3>
      </div>
      <p>点击河道上的 7 个真实控制节点，看大河怎样在出峡、支流汇入、通江湖泊和入海口不断改换脾气。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择长江与汉江节点">
      {RIVER_NODES.map(n => (
        <button key={n.id} type="button" aria-pressed={selected === n.id} onClick={() => setSelected(n.id)}>
          {n.name}
        </button>
      ))}
    </div>

    {trace.error ? <div className="cr-status" role="alert"><span>河道数据未能加载。</span><button type="button" onClick={trace.retry}>重试</button></div> : !svgData ? (
      <p className="cr-status" role="status">正在加载实测河道节点…</p>
    ) : (
      <div className="cr-chart-wrap">
        <svg className="ta-diagram-svg" viewBox={`0 0 ${svgData.W} ${svgData.H}`} role="img" aria-label="汉江与长江中下游实测河道节点图">
          {svgData.paths.map(p => (
            <path key={p.key} d={p.d} fill="none" className={p.river === '汉江' ? 'ta-river-han' : 'ta-river-yangtze'}/>
          ))}
          {RIVER_NODES.map(n => {
            const pt = svgData.pts.get(n.id)
            if (!pt) return null
            const active = n.id === selected
            return <g key={n.id} className="ta-node-hit" onClick={() => setSelected(n.id)}>
              <circle cx={pt[0]} cy={pt[1]} r={active ? 8 : 5} className={active ? 'ta-river-dot is-on' : 'ta-river-dot'}/>
              <text x={pt[0]} y={pt[1] + (n.id === 'hukou' || n.id === 'yichang' ? 20 : -11)} textAnchor="middle" className={active ? 'ta-svg-label is-on' : 'ta-svg-label'}>{n.name}</text>
            </g>
          })}
        </svg>
      </div>
    )}

    <div className="ta-detail-card" aria-live="polite">
      <div className="ta-detail-top">
        <strong>{node.name} · {node.role}</strong>
        <span>{node.river}</span>
      </div>
      <p>{node.note}</p>
    </div>
    <small className="cr-footnote">河道线形直接取自本站核验的 `river-trace` 真实水系数据（ODbL 1.0），呈现汉江与长江在武汉汇合后直抵入海口的实际走向。</small>
  </section>
}

/* ==================== 5. Plate Boundary Mechanism Lab ==================== */
const PLATE_MODES = [
  {
    id:'divergent',
    name:'张裂拉张',
    motion:'←　→',
    depth:'浅源地震为主，沿裂谷带出现温和溢流火山',
    result:'地壳被拉开变薄，深部地幔物质上涌冷凝成新洋壳，造出大洋中脊或大陆裂谷。',
    examples:'冰岛、大西洋中脊、东非大裂谷',
  },
  {
    id:'subduction',
    name:'大洋俯冲',
    motion:'→　↙',
    depth:'浅、中、深源地震沿俯冲带斜向分布，常伴剧烈爆发式火山',
    result:'密度更大的大洋板块斜插回地幔，在边缘弯折出深邃海沟，上方陆缘或岛弧被顶起高大山系与火山链。',
    examples:'安第斯山脉、马里亚纳海沟、日本列岛',
  },
  {
    id:'collision',
    name:'大陆碰撞',
    motion:'→　←',
    depth:'强浅源地震频繁，火山活动远少于俯冲带',
    result:'两块浮力大、不易下沉的大陆板块正面相撞，岩层剧烈褶皱堆叠、地壳加厚，抬升出世界屋脊。',
    examples:'喜马拉雅山脉与青藏高原、阿尔卑斯山脉',
  },
  {
    id:'transform',
    name:'水平走滑',
    motion:'↑　↓',
    depth:'频繁浅源破坏性地震，几乎没有大型火山链',
    result:'两块板块沿着断裂带擦肩而过，既不新生大洋壳也不大规模消亡，能量在锁死处积蓄后猛然错动释放。',
    examples:'美国圣安德烈亚斯断层、土耳其北安纳托利亚断层',
  },
] as const

export function PlateBoundaryLab(){
  const [mode, setMode] = useState<string>('subduction')
  const cur = PLATE_MODES.find(m => m.id === mode) || PLATE_MODES[0]

  return <section className="reading-experiment cr-widget" aria-label="四大板块边界剖面实验室">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Layers size={14} aria-hidden="true"/>机制实验 · 概念示意（非实测比例）</span>
        <h3>切换四种板块边界，看山脉、海沟和火山怎么长出来</h3>
      </div>
      <p>地球表层的刚性板块一直在缓慢移动。运动方向不同，交界处长出的地貌和地震火山脾气完全不同。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择板块运动类型">
      {PLATE_MODES.map(m => (
        <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
          {m.name}（{m.motion}）
        </button>
      ))}
    </div>

    <div className="cr-chart-wrap">
      <svg className="ta-diagram-svg" viewBox="0 0 600 185" role="img" aria-label={`${cur.name}板块边界剖面示意`}>
        <rect x="0" y="135" width="600" height="50" className="ta-mantle"/>
        <text x="300" y="168" textAnchor="middle" className="cr-axis-text">软流圈 / 上地幔</text>

        {mode === 'divergent' && <>
          <path d="M20,88 L262,88 L262,135 L20,135 Z" className="ta-crust-left"/>
          <path d="M338,88 L580,88 L580,135 L338,135 Z" className="ta-crust-right"/>
          <path d="M262,135 L286,78 L314,78 L338,135 Z" className="ta-magma"/>
          <text x="140" y="116" textAnchor="middle" className="ta-svg-label">← 板块向左拉离</text>
          <text x="460" y="116" textAnchor="middle" className="ta-svg-label">板块向右拉离 →</text>
          <text x="300" y="64" textAnchor="middle" className="ta-svg-note">岩浆上涌冷却成新地壳（裂谷 / 洋中脊）</text>
        </>}

        {mode === 'subduction' && <>
          <path d="M20,96 L245,96 L355,172 L315,172 L222,124 L20,124 Z" className="ta-crust-left"/>
          <path d="M262,102 L322,74 L380,44 L425,74 L580,74 L580,135 L335,135 Z" className="ta-crust-right"/>
          <path d="M362,135 L380,58 L398,135 Z" className="ta-magma"/>
          <text x="125" y="84" textAnchor="middle" className="ta-svg-label">大洋板块俯冲 →</text>
          <text x="255" y="116" textAnchor="middle" className="ta-svg-note">海沟</text>
          <text x="382" y="34" textAnchor="middle" className="ta-svg-note">火山弧 / 海岸山脉</text>
        </>}

        {mode === 'collision' && <>
          <path d="M20,90 L220,90 L296,34 L304,148 L20,135 Z" className="ta-crust-left"/>
          <path d="M304,148 L296,34 L365,68 L415,48 L470,90 L580,90 L580,135 Z" className="ta-crust-right"/>
          <text x="125" y="118" textAnchor="middle" className="ta-svg-label">大陆板块 →</text>
          <text x="490" y="118" textAnchor="middle" className="ta-svg-label">← 大陆板块</text>
          <text x="345" y="26" textAnchor="middle" className="ta-svg-note">岩层挤压褶皱 · 地壳加厚隆起成高山</text>
        </>}

        {mode === 'transform' && <>
          <path d="M60,55 L290,55 L290,128 L60,128 Z" className="ta-crust-left"/>
          <path d="M310,72 L540,72 L540,145 L310,145 Z" className="ta-crust-right"/>
          <line x1="300" y1="42" x2="300" y2="152" className="ta-fault-line"/>
          <text x="175" y="96" textAnchor="middle" className="ta-svg-label">板块甲 ↗</text>
          <text x="425" y="112" textAnchor="middle" className="ta-svg-label">↙ 板块乙</text>
          <text x="300" y="32" textAnchor="middle" className="ta-svg-note">走滑断层（俯视水平错动 · 锁死后突发强震）</text>
        </>}
      </svg>
    </div>

    <div className="ta-detail-card" aria-live="polite">
      <div className="ta-detail-top">
        <strong>{cur.name}</strong>
        <span>代表：{cur.examples}</span>
      </div>
      <dl className="ta-kv">
        <div><dt>地貌结果</dt><dd>{cur.result}</dd></div>
        <div><dt>地震火山</dt><dd>{cur.depth}</dd></div>
      </dl>
    </div>
  </section>
}

/* ==================== 6. Landform Agent Workshop ==================== */
const LANDFORM_AGENTS = [
  {id:'river',name:'流水雕塑',erosion:'V 形峡谷、瀑布、河流阶地（上游下切为主）',deposition:'冲积扇、曲流牛轭湖、宽阔冲积平原与河口三角洲',china:'长江三峡、雅鲁藏布大峡谷、华北平原、长江三角洲',key:'水速越快搬运越猛；一旦出山口或入海减速，泥沙按先粗后细层层卸下。'},
  {id:'karst',name:'喀斯特溶蚀',erosion:'峰丛峰林、溶洞、天坑、暗河（碳酸盐岩遇含二氧化碳水溶解）',deposition:'溶洞内的钟乳石、石笋、石柱与钙华池',china:'桂林漓江峰林、云南石林、重庆武隆天坑、黄龙钙华',key:'水不仅在地面冲刷，更顺着裂隙钻进地下掏空岩体，地表常反而缺水。'},
  {id:'wind',name:'风沙搬运',erosion:'风蚀蘑菇、雅丹垄槽（强风挟沙磨蚀软硬不均的湖相沉积层）',deposition:'新月形沙丘、沙垄、以及细粉尘沉降堆积出的厚层黄土',china:'塔克拉玛干沙丘、柴达木与罗布泊雅丹、黄土高原',key:'粗砾留在戈壁，中砂聚成沙丘，最轻的粉尘被大风搬运上千公里落成黄土。'},
  {id:'glacier',name:'冰川刨蚀',erosion:'角峰、刃脊、冰斗、U 形宽谷与峡湾',deposition:'棱角分明、大小混杂的冰碛垄与冰碛湖',china:'青藏高原与天山高海拔冰斗、贡嘎山与念青唐古拉冰川谷',key:'河流切出尖底 V 形谷，厚重冰川像巨型推土机把山谷磨成宽底 U 形谷。'},
  {id:'coast',name:'海浪海岸',erosion:'海蚀崖、海蚀洞、海蚀拱门与海蚀柱',deposition:'沙滩、沙坝、潟湖与淤泥质潮滩',china:'山东与辽东基岩海蚀岸、江苏与渤海湾淤泥潮滩',key:'海浪持续拍打凸出的岬角、把碎屑搬进凹陷海湾沉积，日积月累拉直海岸线。'},
] as const

export function LandformAgentLab(){
  const [agent, setAgent] = useState<string>('river')
  const cur = LANDFORM_AGENTS.find(a => a.id === agent) || LANDFORM_AGENTS[0]

  return <section className="reading-experiment cr-widget" aria-label="外力地貌雕塑谱系对照台">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Compass size={14} aria-hidden="true"/>地貌谱系 · 同一外力的“雕”与“堆”</span>
        <h3>换一种外力，看它一边削出什么、另一边堆出什么</h3>
      </div>
      <p>自然界每种外力都同时扮演雕刻刀和搬运工：高处或迎风处负责侵蚀，低处或减速处负责堆积。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择地表外力">
      {LANDFORM_AGENTS.map(a => (
        <button key={a.id} type="button" aria-pressed={agent === a.id} onClick={() => setAgent(a.id)}>
          {a.name}
        </button>
      ))}
    </div>

    <div className="ta-two-col" aria-live="polite">
      <div className="ta-mini-card">
        <span>侵蚀端 · 削走与掏空</span>
        <p>{cur.erosion}</p>
      </div>
      <div className="ta-mini-card">
        <span>堆积端 · 减速与卸货</span>
        <p>{cur.deposition}</p>
      </div>
    </div>
    <div className="ta-detail-card">
      <dl className="ta-kv">
        <div><dt>核心机制</dt><dd>{cur.key}</dd></div>
        <div><dt>中国代表</dt><dd>{cur.china}</dd></div>
      </dl>
    </div>
  </section>
}

/* ==================== 7. Surface Water Balance Lab ==================== */
const SURFACES = [
  {id:'forest',name:'森林草坡',runoff:[10,18,32],soil:[52,44,35],ground:[38,38,33],note:'枝叶缓冲雨滴、枯枝落叶和根系像海绵一样把雨水留在土壤里，缓慢补给地下水，洪水峰值低而平缓。'},
  {id:'farm',name:'梯田与耕地',runoff:[18,30,48],soil:[50,42,30],ground:[32,28,22],note:'耕作土层能蓄住不少中雨，但在作物尚未封垄的坡耕地上，强暴雨仍容易冲走表土、引发水土流失。'},
  {id:'karst',name:'喀斯特灰岩',runoff:[12,20,30],soil:[22,18,15],ground:[66,62,55],note:'雨水顺着溶缝、落水洞飞快钻入地下暗河。地表往往看着干旱少水，地下却藏着汹涌水脉。'},
  {id:'city',name:'城市硬化地面',runoff:[68,80,88],soil:[20,12,7],ground:[12,8,5],note:'沥青与混凝土封住了土壤孔隙，绝大部分雨水几分钟内涌上街道汇入管网；一旦雨强超出排水能力，立刻积水成涝。'},
] as const
const RAIN_LEVELS = ['小雨（温和持续）','中雨（常见降雨）','短时暴雨（高强度）'] as const

export function WaterBalanceLab(){
  const [surface, setSurface] = useState<string>('forest')
  const [rain, setRain] = useState<number>(1)
  const cur = SURFACES.find(s => s.id === surface) || SURFACES[0]
  const runoff = cur.runoff[rain], soil = cur.soil[rain], ground = cur.ground[rain]

  return <section className="reading-experiment cr-widget" aria-label="降水落地去向模拟器">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Droplets size={14} aria-hidden="true"/>水文机制实验 · 概念比例示意</span>
        <h3>同一场雨落到不同地面，水都去了哪里？</h3>
      </div>
      <p>切换四种地表，再把雨量调到“短时暴雨”，看看地表径流（洪涝压力）与地下补给的消长。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择地表类型">
      {SURFACES.map(s => (
        <button key={s.id} type="button" aria-pressed={surface === s.id} onClick={() => setSurface(s.id)}>
          {s.name}
        </button>
      ))}
    </div>
    <div className="cr-presets" role="group" aria-label="选择降雨强度">
      {RAIN_LEVELS.map((label, i) => (
        <button key={label} type="button" aria-pressed={rain === i} onClick={() => setRain(i)}>
          {label}
        </button>
      ))}
    </div>

    <div className="ta-bars-card" aria-live="polite">
      <div className="ta-bar-row"><span>地表快流（径流/排涝压力）</span><div className="cr-rain-track"><i className="ta-fill-runoff" style={{width:`${runoff}%`}}/></div><strong>{runoff}%</strong></div>
      <div className="ta-bar-row"><span>土壤截留与蒸散</span><div className="cr-rain-track"><i className="ta-fill-soil" style={{width:`${soil}%`}}/></div><strong>{soil}%</strong></div>
      <div className="ta-bar-row"><span>深层下渗（补给地下水）</span><div className="cr-rain-track"><i className="ta-fill-ground" style={{width:`${ground}%`}}/></div><strong>{ground}%</strong></div>
      <p className="ta-bars-note">{cur.note}</p>
    </div>
    <small className="cr-footnote">概念机制示意，用于呈现地表透水性与雨强对径流/下渗分配的相对影响，不对应某一实测流域的固定百分比。</small>
  </section>
}

/* ==================== 8. Weather Front & Rain Shadow Lab ==================== */
const WEATHER_MODES = [
  {
    id:'cold',
    name:'冷锋过境',
    summary:'干冷空气重而沉，像楔子一样贴地楔入暖湿空气下方，把暖空气猛烈顶起。',
    cloud:'锋面坡度陡，迅速顶起高耸的积雨云。',
    weather:'常伴大风、短时强降雨或雷阵雨，过境后气温骤降、天空迅速放晴。',
  },
  {
    id:'warm',
    name:'暖锋过境',
    summary:'较轻的暖湿空气顺着缓缓后撤的冷空气斜面向上爬升，抬升过程温和而漫长。',
    cloud:'云层平铺得很宽，由高空卷云逐步增厚成大片雨层云。',
    weather:'降水多为连续数小时甚至一整天的细密绵雨，过境后气温回升、风向转暖。',
  },
  {
    id:'orographic',
    name:'山地迎风坡与雨影区',
    summary:'湿润气流撞上高大山脉被迫沿迎风坡爬升，气温随高度降低，水汽凝结成雨雪。',
    cloud:'迎风坡云雾缭绕、降水丰沛；空气翻过山脊后水汽已所剩无几。',
    weather:'背风坡空气下沉增温变干（焚风效应），山后盆地或平原形成干燥的“雨影区”。',
  },
] as const

export function WeatherFrontLab(){
  const [mode, setMode] = useState<string>('cold')
  const cur = WEATHER_MODES.find(m => m.id === mode) || WEATHER_MODES[0]

  return <section className="reading-experiment cr-widget" aria-label="锋面与地形雨切面实验">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><CloudRain size={14} aria-hidden="true"/>天气机制 · 空气抬升冷却成雨</span>
        <h3>空气为什么会下雨？切换冷锋、暖锋与山地雨影</h3>
      </div>
      <p>绝大多数强降水背后都藏着同一个物理动作：含水汽的空气被迫抬升、膨胀降温，水汽凝结落成雨滴。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择天气抬升机制">
      {WEATHER_MODES.map(m => (
        <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
          {m.name}
        </button>
      ))}
    </div>

    <div className="cr-chart-wrap">
      <svg className="ta-diagram-svg" viewBox="0 0 600 175" role="img" aria-label={`${cur.name}大气抬升示意`}>
        <line x1="20" y1="150" x2="580" y2="150" className="cr-grid"/>
        {mode === 'cold' && <>
          <path d="M20,150 L20,86 Q210,92 295,150 Z" className="ta-air-cold"/>
          <path d="M295,150 Q270,84 315,36 L385,36 Q415,82 415,150 Z" className="ta-cloud-storm"/>
          <text x="125" y="130" textAnchor="middle" className="ta-svg-label">冷气团楔入 →</text>
          <text x="485" y="116" textAnchor="middle" className="ta-svg-label">暖湿空气被猛顶 ↑</text>
          <text x="348" y="25" textAnchor="middle" className="ta-svg-note">积雨云 · 短时强降雨与降温</text>
        </>}
        {mode === 'warm' && <>
          <path d="M250,150 Q380,108 580,96 L580,150 Z" className="ta-air-cold"/>
          <path d="M120,150 Q260,106 430,52 L485,68 Q330,115 245,150 Z" className="ta-cloud-layer"/>
          <text x="120" y="120" textAnchor="middle" className="ta-svg-label">暖空气缓爬 ↗</text>
          <text x="465" y="135" textAnchor="middle" className="ta-svg-label">冷空气后撤 →</text>
          <text x="315" y="42" textAnchor="middle" className="ta-svg-note">宽广雨层云 · 连续性绵雨</text>
        </>}
        {mode === 'orographic' && <>
          <path d="M180,150 L300,56 L420,150 Z" className="ta-step-shape is-on"/>
          <path d="M160,112 Q225,52 292,48 L292,82 Q235,88 185,126 Z" className="ta-cloud-storm"/>
          <text x="112" y="128" textAnchor="middle" className="ta-svg-label">湿润气流爬升 ↗</text>
          <text x="235" y="38" textAnchor="middle" className="ta-svg-note">迎风坡成云致雨</text>
          <text x="480" y="108" textAnchor="middle" className="ta-svg-note">↘ 背风坡下沉增温 · 雨影干旱区</text>
        </>}
      </svg>
    </div>

    <div className="ta-detail-card" aria-live="polite">
      <dl className="ta-kv">
        <div><dt>抬升方式</dt><dd>{cur.summary}</dd></div>
        <div><dt>云系特征</dt><dd>{cur.cloud}</dd></div>
        <div><dt>地面体感</dt><dd>{cur.weather}</dd></div>
      </dl>
    </div>
  </section>
}

/* ==================== 9. Country Population & Urbanization Compare ==================== */
interface CountryIndicator {countryId: string; iso3: string; name: string; population: number; urbanPercent: number | null; year: number}
interface CountryIndicatorFile {year: number; countries: CountryIndicator[]}

const POP_PRESETS = [
  {id:'giants',title:'两大人口十亿级国家',a:'country-chn',b:'country-ind',note:'中国与印度总人口都在 14 亿量级，但城镇化率拉开明显差距——看总人口的同时，必须看多少人住在城市、多少人仍在乡村。'},
  {id:'urban-gap',title:'高度城镇化 vs 乡村为主',a:'country-jpn',b:'country-nga',note:'日本超九成人口集中在都市圈，面临老龄与收缩；尼日利亚人口快速增长，城镇化仍在加速追赶。'},
  {id:'mega-small',title:'国土大国 vs 城邦国家',a:'country-aus',b:'country-sgp',note:'澳大利亚幅员辽阔却只住着约两千多万人且高度集中沿海城市；新加坡弹丸之地却承载着数百万高度城镇化人口。'},
  {id:'europe-us',title:'美国 vs 德国',a:'country-usa',b:'country-deu',note:'同为发达经济体，美国与德国城镇化率都在八成左右，但人口总量相差四倍。'},
] as const

const formatPop = (n: number) => n >= 1e8 ? `${(n / 1e8).toFixed(2)} 亿` : `${Math.round(n / 1e4).toLocaleString('zh-CN')} 万`

export function PopulationCountryCompare(){
  const file = useLocalJson<CountryIndicatorFile>('data/learning-country-indicators.json')
  const [idA, setIdA] = useState<string>(POP_PRESETS[0].a)
  const [idB, setIdB] = useState<string>(POP_PRESETS[0].b)

  const list = useMemo(() => (file.data?.countries || []).filter(c => Number.isFinite(c.population) && c.population > 0).sort((a, b) => b.population - a.population), [file.data])
  const byId = useMemo(() => new Map(list.map(c => [c.countryId, c])), [list])
  const cA = byId.get(idA), cB = byId.get(idB)
  const preset = POP_PRESETS.find(p => p.a === idA && p.b === idB)

  return <section className="reading-experiment cr-widget" aria-label="国家人口总量与城镇化率对照台">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Users size={14} aria-hidden="true"/>真实统计对照 · 2024 年各国人口与城镇化</span>
        <h3>人口总量和城镇化率，放在一起看才不失真</h3>
      </div>
      <p>选一组对照或任选两个国家，比较总人口规模与居住在城镇的人口比例。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="推荐国家人口对照">
      {POP_PRESETS.map(p => (
        <button key={p.id} type="button" aria-pressed={preset?.id === p.id} onClick={() => {setIdA(p.a); setIdB(p.b)}}>
          {p.title}
        </button>
      ))}
    </div>

    {file.error ? <div className="cr-status" role="alert"><span>国家人口数据未能加载。</span><button type="button" onClick={file.retry}>重试</button></div> : !cA || !cB ? (
      <p className="cr-status" role="status">正在加载国家人口统计数据…</p>
    ) : (
      <>
        <div className="cr-pickers">
          <label className="cr-picker">
            <span><i className="cr-dot cr-dot-a"/>国家 A</span>
            <select aria-label="选择国家 A" value={idA} onChange={e => setIdA(e.target.value)}>
              {list.map(c => <option key={c.countryId} value={c.countryId}>{c.name}（{formatPop(c.population)}）</option>)}
            </select>
          </label>
          <label className="cr-picker">
            <span><i className="cr-dot cr-dot-b"/>国家 B</span>
            <select aria-label="选择国家 B" value={idB} onChange={e => setIdB(e.target.value)}>
              {list.map(c => <option key={c.countryId} value={c.countryId}>{c.name}（{formatPop(c.population)}）</option>)}
            </select>
          </label>
        </div>

        {preset && <p className="cr-insight">{preset.note}</p>}

        <div className="ta-bars-card" aria-live="polite">
          <div className="ta-pop-group">
            <span>总人口规模对比（同一比例尺）</span>
            {[cA, cB].map((c, idx) => {
              const max = Math.max(cA.population, cB.population)
              return <div key={c.countryId} className="ta-bar-row">
                <span><i className={`cr-dot ${idx === 0 ? 'cr-dot-a' : 'cr-dot-b'}`}/>{c.name}</span>
                <div className="cr-rain-track"><i className={idx === 0 ? 'ta-fill-a' : 'ta-fill-b'} style={{width:`${Math.max(3, c.population / max * 100)}%`}}/></div>
                <strong>{formatPop(c.population)}</strong>
              </div>
            })}
          </div>
          <div className="ta-pop-group">
            <span>城镇人口占比（满分 100%）</span>
            {[cA, cB].map((c, idx) => (
              <div key={c.countryId} className="ta-bar-row">
                <span><i className={`cr-dot ${idx === 0 ? 'cr-dot-a' : 'cr-dot-b'}`}/>{c.name}</span>
                <div className="cr-rain-track"><i className={idx === 0 ? 'ta-fill-a' : 'ta-fill-b'} style={{width:`${c.urbanPercent ?? 0}%`}}/></div>
                <strong>{c.urbanPercent != null ? `${c.urbanPercent.toFixed(1)}%` : '暂无'}</strong>
              </div>
            ))}
          </div>
        </div>
        <small className="cr-footnote">数据来源：本站整理的 {file.data?.year} 年各国人口与城镇化统计口径。</small>
      </>
    )}
  </section>
}

/* ==================== 10. Language Family Explorer ==================== */
interface LangFamily {id: string; name: string; nameEn: string; color: string; count: number}
interface LangFamilyFile {version: string; families: LangFamily[]}

const FAMILY_NOTES: Record<string, string> = {
  atla1278:'覆盖撒哈拉以南非洲大部分区域，包含庞大的班图语支，是全球语言数量最多的语系。',
  aust1307:'靠古代航海扩散横跨太平洋与印度洋，从台湾原住民语言、东南亚群岛一路延伸至马达加斯加与复活节岛。',
  indo1319:'起源于欧亚草原一带，如今借历史上的人口迁移与海洋扩张覆盖欧洲、南亚、伊朗高原及美洲和大洋洲，使用人口最多。',
  sino1245:'集中分布在东亚、喜马拉雅南麓与东南亚山地，包括汉语诸语与藏缅语族，使用人数居世界前列。',
  afro1255:'横跨北非、非洲之角与西亚，涵盖阿拉伯语、希伯来语、阿姆哈拉语及柏柏尔语族。',
  nucl1709:'集中分布在新几内亚岛的高山深谷里——陡峭地形把群落彼此隔开，催生出惊人的语言密度。',
}

export function LanguageFamilyExplorer(){
  const file = useLocalJson<LangFamilyFile>('data/learning-language-families.json')
  const [picked, setPicked] = useState<string>('atla1278')

  const top = useMemo(() => (file.data?.families || []).slice(0, 8), [file.data])
  const total = useMemo(() => (file.data?.families || []).reduce((n, f) => n + f.count, 0), [file.data])
  const current = top.find(f => f.id === picked) || top[0]

  return <section className="reading-experiment cr-widget" aria-label="全球主要语系语言数量探索器">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Globe size={14} aria-hidden="true"/>真实谱系统计 · Glottolog 5.3</span>
        <h3>语言“种数”最多的语系，不一定是“人数”最多的语系</h3>
      </div>
      <p>点击下方前八大语系条柱，对比各语系收录的语言数量与地理分布。记住：这里的计数是“语言种数”，不是母语人口。</p>
    </div>

    {file.error ? <div className="cr-status" role="alert"><span>语系数据未能加载。</span><button type="button" onClick={file.retry}>重试</button></div> : !top.length || !current ? (
      <p className="cr-status" role="status">正在加载 Glottolog 语系统计…</p>
    ) : (
      <>
        <div className="ta-bars-card">
          {top.map(f => {
            const pct = f.count / top[0].count * 100
            const active = f.id === current.id
            return <button key={f.id} type="button" className={`ta-fam-row${active ? ' is-on' : ''}`} aria-pressed={active} onClick={() => setPicked(f.id)}>
              <span>{f.name}</span>
              <div className="cr-rain-track"><i style={{width:`${pct}%`, background:f.color}}/></div>
              <strong>{f.count} 种</strong>
            </button>
          })}
        </div>
        <div className="ta-detail-card" aria-live="polite">
          <div className="ta-detail-top">
            <strong>{current.name}（{current.nameEn}）</strong>
            <span>占本库收录语言约 {(current.count / Math.max(1, total) * 100).toFixed(1)}%</span>
          </div>
          <p>{FAMILY_NOTES[current.id] || '该语系在特定地理廊道或岛屿山地中分化出多种亲属语言，可在地图语言图层中查看具体语言参考点。'}</p>
        </div>
        <small className="cr-footnote">数据来源：Glottolog {file.data?.version}，共 {file.data?.families.length} 个语系、{total.toLocaleString('zh-CN')} 种已收录语言。</small>
      </>
    )}
  </section>
}

/* ==================== 11. Maritime Chokepoints Lab ==================== */
const CHOKEPOINTS = [
  {id:'suez',name:'苏伊士运河',link:'红海 ↔ 地中海（亚欧主干线）',detour:'若停航须绕行非洲南端好望角，亚欧航程猛增约 6000–9000 公里、多耗十余天。',limit:'无船闸海平面运河，但宽度与吃水深度仍限制超大型油轮满载通行。'},
  {id:'panama',name:'巴拿马运河',link:'大西洋 ↔ 太平洋（美洲东西岸）',detour:'绕行南美合恩角或麦哲伦海峡路程翻倍，且南大洋风浪凶险。',limit:'必须依靠多级船闸把货轮抬升至海拔 26 米的加通湖，极度依赖当地淡水补给，干旱年份通行量会骤减。'},
  {id:'malacca',name:'马六甲海峡',link:'印度洋 ↔ 南海（东亚能源生命线）',detour:'绕走印尼龙目海峡或巽他海峡会显著拉长中东—东亚油轮与集装箱船航线。',limit:'最窄处仅约数十公里、水深较浅，超大型油轮常贴近吃水底线通行。'},
  {id:'gibraltar',name:'直布罗陀海峡',link:'地中海 ↔ 大西洋',detour:'地中海几乎是封闭内海，通往大西洋的天然海道别无替代。',limit:'最窄处约 14 公里，表层大西洋海水涌入、底层高盐地中海海水流出，形成上下反向洋流。'},
] as const

export function MaritimeChokepointLab(){
  const [picked, setPicked] = useState<string>('suez')
  const cur = CHOKEPOINTS.find(c => c.id === picked) || CHOKEPOINTS[0]

  return <section className="reading-experiment cr-widget" aria-label="全球海运咽喉对照台">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Anchor size={14} aria-hidden="true"/>航运咽喉 · 地理通道与绕行代价</span>
        <h3>如果这四处海峡或运河堵住了，货轮要付出多大代价？</h3>
      </div>
      <p>全球贸易九成靠海运，而几条宽不过数公里到数十公里的水道，锁住了大洋之间最省力的捷径。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择海运通道">
      {CHOKEPOINTS.map(c => (
        <button key={c.id} type="button" aria-pressed={picked === c.id} onClick={() => setPicked(c.id)}>
          {c.name}
        </button>
      ))}
    </div>

    <div className="ta-detail-card" aria-live="polite">
      <div className="ta-detail-top">
        <strong>{cur.name}</strong>
        <span>{cur.link}</span>
      </div>
      <dl className="ta-kv">
        <div><dt>绕行代价</dt><dd>{cur.detour}</dd></div>
        <div><dt>通行瓶颈</dt><dd>{cur.limit}</dd></div>
      </dl>
    </div>
  </section>
}
