import {lazy,Suspense,useState} from 'react'
import type {TopicArticle} from '../types'
import EarthLab from './EarthLab'
import './ReadingActivity.css'

const ChinaClimateCompare=lazy(()=>import('./ChinaRegionsActivities').then(m=>({default:m.ChinaClimateCompare})))
const QinlingDivideExplorer=lazy(()=>import('./ChinaRegionsActivities').then(m=>({default:m.QinlingDivideExplorer})))
const ChinaSeasonSlice=lazy(()=>import('./ChinaRegionsActivities').then(m=>({default:m.ChinaSeasonSlice})))
const SichuanReliefCallout=lazy(()=>import('./ChinaRegionsActivities').then(m=>({default:m.SichuanReliefCallout})))
const WorldClimateCompare=lazy(()=>import('./TopicActivities').then(m=>({default:m.WorldClimateCompare})))
const SeasonSnowCallout=lazy(()=>import('./TopicActivities').then(m=>({default:m.SeasonSnowCallout})))
const ChinaStepsProfile=lazy(()=>import('./TopicActivities').then(m=>({default:m.ChinaStepsProfile})))
const YangtzeTraceLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.YangtzeTraceLab})))
const PlateBoundaryLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.PlateBoundaryLab})))
const LandformAgentLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.LandformAgentLab})))
const WaterBalanceLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.WaterBalanceLab})))
const WeatherFrontLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.WeatherFrontLab})))
const PopulationCountryCompare=lazy(()=>import('./TopicActivities').then(m=>({default:m.PopulationCountryCompare})))
const LanguageFamilyExplorer=lazy(()=>import('./TopicActivities').then(m=>({default:m.LanguageFamilyExplorer})))
const MaritimeChokepointLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.MaritimeChokepointLab})))

type Activity = NonNullable<TopicArticle['sections'][number]['activity']>

function CommunityShare(){
  const [metric,setMetric]=useState<'people'|'share'>('people')
  const people=metric==='people'
  return <section className="reading-experiment" aria-label="比较社群人数和占比">
    <h3>哪一地的社群更大？</h3>
    <p>甲地有 100 万人，乙地有 10 万人。沿用本节的假设，换一种量法，看看领先的是哪一地。</p>
    <div className="reading-choice" role="group" aria-label="比较口径">
      <button aria-pressed={people} onClick={()=>setMetric('people')}>看社群人数</button>
      <button aria-pressed={!people} onClick={()=>setMetric('share')}>看当地占比</button>
    </div>
    <div className="reading-measures" aria-live="polite">
      {[{name:'甲地',count:10,share:10},{name:'乙地',count:5,share:50}].map(area=><div key={area.name}>
        <span>{area.name}</span><div className="reading-meter" aria-hidden="true"><i style={{width:(people?area.count*10:area.share)+'%'}}/></div>
        <strong>{people?area.count+' 万人':area.share+'%'}</strong>
      </div>)}
      <small>{people?'满格为 10 万人。甲地的社群人数是乙地的两倍。':'满格为当地全部居民。乙地每两人中就有一人属于这个社群。'}</small>
    </div>
  </section>
}

function Generation(){
  const [hours,setHours]=useState(12)
  const [power,setPower]=useState(50)
  return <section className="reading-experiment" aria-label="电站发电量实验">
    <h3>同一座电站，一天能发多少电？</h3>
    <p>假设装机容量为 100 兆瓦。选定运行时的平均功率，再改变当天的运行时长，其余时间停机。</p>
    <div className="reading-choice" role="group" aria-label="运行时的平均功率">
      {[25,50,100].map(value=><button key={value} aria-pressed={value===power} onClick={()=>setPower(value)}>{value} 兆瓦</button>)}
    </div>
    <label className="reading-hours"><span>运行时长 <strong>{hours} 小时</strong></span>
      <input type="range" min="0" max="24" step="1" value={hours} onChange={event=>setHours(Number(event.target.value))}/>
    </label>
    <div className="reading-power-plot" role="img" aria-label={`功率与时长示意：色块高度为满功率的 ${power}%，宽度为 ${hours} 小时，面积对应 ${power*hours} 兆瓦时。`}>
      <span>100 兆瓦</span>
      <div className="reading-power-area"><i style={{width:(hours/24*100)+'%',height:power+'%'}}/></div>
      <small><span>0 小时</span><span>24 小时</span></small>
    </div>
    <div className="reading-generation-result" aria-live="polite">
      <strong>{(power*hours).toLocaleString('zh-CN')} 兆瓦时</strong>
      <span>{power} 兆瓦 × {hours} 小时</span>
    </div>
  </section>
}

export default function ReadingActivity({kind}:{kind:Activity}){
  if(kind==='religion-share')return <CommunityShare/>
  if(kind==='generation')return <Generation/>
  if(kind==='china-climate-compare')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载气候对照台…</p>}><ChinaClimateCompare/></Suspense>
  if(kind==='qinling-divide')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载秦岭地形剖面…</p>}><QinlingDivideExplorer/></Suspense>
  if(kind==='china-season-slice')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载东部四城农时轴…</p>}><ChinaSeasonSlice/></Suspense>
  if(kind==='sichuan-relief-compare')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载四川盆地卷帘对照…</p>}><SichuanReliefCallout/></Suspense>
  if(kind==='world-climate-compare')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载全球气候对照台…</p>}><WorldClimateCompare mode="world"/></Suspense>
  if(kind==='drylands-climate-compare')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载干旱区气候对照台…</p>}><WorldClimateCompare mode="drylands"/></Suspense>
  if(kind==='season-snow-callout')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载卫星积雪地图…</p>}><SeasonSnowCallout/></Suspense>
  if(kind==='china-steps-profile')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载三级阶梯剖面…</p>}><ChinaStepsProfile/></Suspense>
  if(kind==='yangtze-trace-lab')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载长江节点漫游…</p>}><YangtzeTraceLab/></Suspense>
  if(kind==='plate-boundary-lab')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载板块边界实验室…</p>}><PlateBoundaryLab/></Suspense>
  if(kind==='landform-agent-lab')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载外力地貌谱系…</p>}><LandformAgentLab/></Suspense>
  if(kind==='water-balance-lab')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载地表水分去向实验…</p>}><WaterBalanceLab/></Suspense>
  if(kind==='weather-front-lab')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载锋面与地形雨实验…</p>}><WeatherFrontLab/></Suspense>
  if(kind==='population-country-compare')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载国家人口对照台…</p>}><PopulationCountryCompare/></Suspense>
  if(kind==='language-family-explorer')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载语系探索器…</p>}><LanguageFamilyExplorer/></Suspense>
  if(kind==='maritime-chokepoint-lab')return <Suspense fallback={<p className="reading-experiment" role="status">正在加载海运咽喉对照台…</p>}><MaritimeChokepointLab/></Suspense>
  return <details className="reading-lab-disclosure"><summary>{kind==='daylight'?'换个纬度，看白昼有多长':'换个比例尺，量同一段路'}</summary>
    <EarthLab topicId={kind==='daylight'?'earth-seasons':'earth-map-reading'}/>
  </details>
}
