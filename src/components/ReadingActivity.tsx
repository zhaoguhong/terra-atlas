import {ExperimentScope,useLabState} from '../lib/lab-state'
import {labScope,registerLab,setLabQuery} from '../lib/lab-link'
import {lazy as reactLazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Check,Link2} from 'lucide-react'
import ShareLinkDialog from './ShareLinkDialog'
import titles from '../../data/reading/explore/activities.json'
import type {TopicArticle} from '../types'
import LoadBoundary from './LoadBoundary'
import EarthLab from './EarthLab'
import './ReadingActivity.css'

// WebKit can cancel a pending module while navigating away, before
// pagehide. Hand both success and failure to React on the next live frame
// so a departing page never commits a new lab or its recovery UI.
// The server has no frame loop. A restored page resumes its pending frame.
const lazy:typeof reactLazy=load=>reactLazy(async()=>{
  try{return await load()}
  finally{
    if(typeof window!=='undefined')await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
  }
})

const TopicClimateCompare=lazy(()=>import('./TopicClimateCompare'))
const WorldGlobe=lazy(()=>import('./reading-labs/WorldGlobe'))
const RainLab=lazy(()=>import('./reading-labs/RainLab'))
const SeaIce=lazy(()=>import('./reading-labs/SeaIce'))
const RiverClimate=lazy(()=>import('./reading-labs/RiverClimate'))
const CityShape=lazy(()=>import('./reading-labs/CityShape'))
const QuakeDepth=lazy(()=>import('./reading-labs/QuakeDepth'))
const ProvinceSize=lazy(()=>import('./reading-labs/ProvinceSize'))
const SichuanTibet=lazy(()=>import('./reading-labs/SichuanTibet'))
const CoastMeasure=lazy(()=>import('./reading-labs/CoastMeasure'))
const MountainRain=lazy(()=>import('./reading-labs/MountainRain'))
const SaharaAmazon=lazy(()=>import('./reading-labs/SaharaAmazon'))
const ChinaSeasons=lazy(()=>import('./reading-labs/ChinaSeasons'))
const SeaLevel=lazy(()=>import('./reading-labs/SeaLevel'))
const AtacamaCoast=lazy(()=>import('./reading-labs/AtacamaCoast'))
const NileDesert=lazy(()=>import('./reading-labs/NileDesert'))
const AustraliaCoast=lazy(()=>import('./reading-labs/AustraliaCoast'))
const JapanArc=lazy(()=>import('./reading-labs/JapanArc'))
const AtlanticWinter=lazy(()=>import('./reading-labs/AtlanticWinter'))
const ClimateClass=lazy(()=>import('./reading-labs/ClimateClass'))
const CityWater=lazy(()=>import('./reading-labs/CityWater'))
const PowerLoss=lazy(()=>import('./reading-labs/PowerLoss'))
const Migration=lazy(()=>import('./reading-labs/Migration'))
const SolarLab=lazy(()=>import('./reading-labs/SolarLab'))
const WaterStorage=lazy(()=>import('./reading-labs/WaterStorage'))
const MapProjection=lazy(()=>import('./reading-labs/MapProjection'))
const EnsoHistory=lazy(()=>import('./reading-labs/EnsoHistory'))
const Contours=lazy(()=>import('./reading-labs/Contours'))
const CycloneHistory=lazy(()=>import('./reading-labs/CycloneHistory'))
const Seafloor=lazy(()=>import('./reading-labs/Seafloor'))
const QinlingDivideExplorer=lazy(()=>import('./ChinaRegionsActivities').then(m=>({default:m.QinlingDivideExplorer})))
const ChinaSeasonSlice=lazy(()=>import('./ChinaRegionsActivities').then(m=>({default:m.ChinaSeasonSlice})))
const SichuanReliefCallout=lazy(()=>import('./ChinaRegionsActivities').then(m=>({default:m.SichuanReliefCallout})))
const SeasonSnowCallout=lazy(()=>import('./TopicActivities').then(m=>({default:m.SeasonSnowCallout})))
const ChinaStepsProfile=lazy(()=>import('./reading-labs/ChinaSteps'))
const YangtzeTraceLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.YangtzeTraceLab})))
const PlateBoundaryLab=lazy(()=>import('./reading-labs/PlateBoundary'))
const LandformAgentLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.LandformAgentLab})))
const WeatherFrontLab=lazy(()=>import('./reading-labs/WeatherFront'))
const PopulationCountryCompare=lazy(()=>import('./PopulationLanguageActivities').then(m=>({default:m.PopulationCountryCompare})))
const LanguageFamilyExplorer=lazy(()=>import('./PopulationLanguageActivities').then(m=>({default:m.LanguageFamilyExplorer})))
const MaritimeChokepointLab=lazy(()=>import('./TopicActivities').then(m=>({default:m.MaritimeChokepointLab})))

type Activity = NonNullable<TopicArticle['sections'][number]['activity']>

function CommunityShare(){
  const [metric,setMetric]=useLabState<'people'|'share'>('religion-share','people',v=>v==='people'||v==='share')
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
  const [hours,setHours]=useLabState<number>('generation-hours',12,v=>Number.isInteger(v)&&v>=0&&v<=24)
  const [power,setPower]=useLabState<number>('generation-power',50,v=>[25,50,100].includes(v))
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

const deferred=new Set<Activity>([
  'continent-globe','ocean-globe','storm-peak','urban-rain','polar-ice','arctic-trend','river-climate',
  'shelf-profile','strait-crossing','ridge-trench','city-shape','quake-depth','cyclone-history',
  'province-size',
  'plate-boundary-lab','weather-front-lab','china-steps-profile',
  'sichuan-tibet',
  'coast-measure',
  'mountain-rain',
  'sahara-amazon',
  'china-seasons',
  'sea-level',
  'atacama-coast',
  'nile-desert',
  'australia-coast',
  'japan-arc',
  'atlantic-winter',
  'climate-class',
  'city-water','reservoirs',
  'power-loss',
  'migration',
  'noon-shadow','solar-clock',
  'water-balance-lab','baseflow','lake-salt',
  'map-projection',
  'enso-history',
  'contours',
  'forests-climate-compare','altitude-climate-compare','regional-climate-compare','provinces-climate-compare',
  'basin-climate-compare',
])

interface ActivityProps {kind:Activity;sectionId?:string;reveal?:{id:string}}

export default function ReadingActivity({kind,priority=false,behind=false,sectionId,reveal}:ActivityProps&{priority?:boolean;behind?:boolean}){
  const [ready,setReady]=useState(priority||!behind&&!deferred.has(kind))
  const scope=useMemo(()=>labScope(kind,sectionId),[kind,sectionId])
  useLayoutEffect(()=>sectionId?registerLab(sectionId,scope):undefined,[sectionId,scope])
  const loading=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(ready)return
    if(reveal){setReady(true);return}
    // The province comparison shares large map layers. Wait until the
    // experiment itself is visible, even if its long chapter is on screen.
    const waitForLab=kind==='province-size'
    const section=waitForLab?loading.current:loading.current?.closest('[data-reading-section]')
    if(!section||!('IntersectionObserver' in window)){setReady(true);return}
    // Prepare the chapter ahead. A link can land just below another long
    // experiment. Loading it behind the reader wastes data and shifts the
    // landing while the browser is still restoring the requested chapter.
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){
        observer.disconnect()
        setReady(true)
      }
    },{root:section.closest('.reading-body'),rootMargin:waitForLab?'0px':'0px 0px 320px'})
    observer.observe(section)
    return ()=>observer.disconnect()
  },[ready,reveal,kind])
  if(!ready)return <button className="reading-experiment reading-lab-start" ref={loading} onClick={()=>setReady(true)}>
    载入互动 · {titles[kind]}
  </button>
  return <LoadBoundary label="互动实验" resetKey={kind}>
    <Suspense fallback={<p className="reading-experiment" role="status">正在加载互动实验…</p>}>
      <ExperimentScope.Provider value={scope}>
        <Experiment kind={kind} sectionId={sectionId} reveal={reveal}/>
        {sectionId&&
          <ShareExperiment kind={kind} section={sectionId}/>}
      </ExperimentScope.Provider>
    </Suspense>
  </LoadBoundary>
}

function ShareExperiment({section,kind}:{section:string;kind:Activity}){
  const [copied,setCopied]=useState(false)
  const [manual,setManual]=useState('')
  const timer=useRef<number>(undefined)
  const trigger=useRef<HTMLButtonElement>(null)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  async function share(){
    const url=new URL(location.pathname,location.origin)
    const series=new URLSearchParams(location.search).get('series')
    if(series&&/^[a-z][a-z0-9-]{0,79}$/.test(series))url.searchParams.set('series',series)
    setLabQuery(url.searchParams,section)
    url.hash=section
    try{
      await navigator.clipboard.writeText(url.href)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current=window.setTimeout(()=>setCopied(false),2300)
    }catch{
      // A pointer click in WebKit can leave a slider focused behind the dialog.
      trigger.current?.focus({preventScroll:true})
      setManual(url.href)
    }
  }
  return <div className="reading-lab-share">
    <button ref={trigger} onClick={share} aria-label={'分享这次实验 · '+titles[kind]} title="复制包含当前实验选项的链接">
      {copied?<Check size={15}/>:<Link2 size={15}/>}<span role="status">{copied?'实验链接已复制':'分享这次实验'}</span>
    </button>
    {manual&&<ShareLinkDialog label="分享这次实验" url={manual} onClose={()=>setManual('')}/>}
  </div>
}

function Experiment({kind,sectionId,reveal}:ActivityProps){
  if(kind==='river-climate')return <RiverClimate/>
  if(kind==='city-shape')return <CityShape/>
  if(kind==='quake-depth')return <QuakeDepth/>
  if(kind==='province-size')return <ProvinceSize/>
  if(kind==='sichuan-tibet')return <SichuanTibet/>
  if(kind==='coast-measure')return <CoastMeasure/>
  if(kind==='mountain-rain')return <MountainRain/>
  if(kind==='sahara-amazon')return <SaharaAmazon/>
  if(kind==='china-seasons')return <ChinaSeasons/>
  if(kind==='sea-level')return <SeaLevel/>
  if(kind==='atacama-coast')return <AtacamaCoast/>
  if(kind==='nile-desert')return <NileDesert/>
  if(kind==='australia-coast')return <AustraliaCoast/>
  if(kind==='japan-arc')return <JapanArc/>
  if(kind==='atlantic-winter')return <AtlanticWinter/>
  if(kind==='climate-class')return <ClimateClass/>
  if(kind==='city-water'||kind==='reservoirs')return <CityWater kind={kind}/>
  if(kind==='power-loss')return <PowerLoss/>
  if(kind==='migration')return <Migration/>
  if(kind==='noon-shadow'||kind==='solar-clock')return <SolarLab kind={kind}/>
  if(kind==='water-balance-lab'||kind==='baseflow'||kind==='lake-salt')return <WaterStorage kind={kind}/>
  if(kind==='map-projection')return <MapProjection/>
  if(kind==='enso-history')return <EnsoHistory/>
  if(kind==='contours')return <Contours/>
  if(kind==='cyclone-history')return <CycloneHistory/>
  if(kind==='shelf-profile'||kind==='strait-crossing'||kind==='ridge-trench')return <Seafloor kind={kind}/>
  if(kind==='polar-ice'||kind==='arctic-trend')return <SeaIce kind={kind}/>
  if(kind==='continent-globe'||kind==='ocean-globe')return <WorldGlobe kind={kind}/>
  if(kind==='storm-peak'||kind==='urban-rain')return <RainLab kind={kind}/>
  if(kind==='religion-share')return <CommunityShare/>
  if(kind==='generation')return <Generation/>
  if(kind==='china-climate-compare')return <TopicClimateCompare mode="china"/>
  if(kind==='forests-climate-compare')return <TopicClimateCompare mode="forests"/>
  if(kind==='altitude-climate-compare')return <TopicClimateCompare mode="altitude"/>
  if(kind==='regional-climate-compare')return <TopicClimateCompare mode="regional"/>
  if(kind==='provinces-climate-compare')return <TopicClimateCompare mode="provinces"/>
  if(kind==='basin-climate-compare')return <TopicClimateCompare mode="basin"/>
  if(kind==='qinling-divide')return <QinlingDivideExplorer/>
  if(kind==='china-season-slice')return <ChinaSeasonSlice/>
  if(kind==='sichuan-relief-compare')return <SichuanReliefCallout/>
  if(kind==='world-climate-compare')return <TopicClimateCompare mode="world"/>
  if(kind==='drylands-climate-compare')return <TopicClimateCompare mode="drylands"/>
  if(kind==='season-snow-callout')return <SeasonSnowCallout/>
  if(kind==='china-steps-profile')return <ChinaStepsProfile/>
  if(kind==='yangtze-trace-lab')return <YangtzeTraceLab/>
  if(kind==='plate-boundary-lab')return <PlateBoundaryLab/>
  if(kind==='landform-agent-lab')return <LandformAgentLab/>
  if(kind==='weather-front-lab')return <WeatherFrontLab/>
  if(kind==='population-country-compare')return <PopulationCountryCompare/>
  if(kind==='language-family-explorer')return <LanguageFamilyExplorer/>
  if(kind==='maritime-chokepoint-lab')return <MaritimeChokepointLab/>
  return <EarthExperiment kind={kind} sectionId={sectionId} reveal={reveal}/>
}

function EarthExperiment({kind,sectionId,reveal}:ActivityProps){
  const direct=typeof location!=='undefined'&&location.hash==='#'+sectionId&&new URLSearchParams(location.search).get('activity')==='1'
  const [open,setOpen]=useLabState('show-'+kind,direct,v=>typeof v==='boolean')
  const disclosure=useRef<HTMLDetailsElement>(null)
  useLayoutEffect(()=>{
    if(!reveal)return
    // A native toggle event from a just-closed disclosure may still be
    // queued. Synchronize the DOM even when the previous state was true.
    if(disclosure.current)disclosure.current.open=true
    setOpen(true)
  },[reveal,setOpen])
  return <details ref={disclosure} open={open} onToggle={e=>setOpen(e.currentTarget.open)} className="reading-lab-disclosure"><summary>{kind==='daylight'?'换个纬度，看白昼有多长':'换个比例尺，量同一段路'}</summary>
    <EarthLab topicId={kind==='daylight'?'earth-seasons':'earth-map-reading'}/>
  </details>
}
