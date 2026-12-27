import {withPlaceNotes} from '../lib/place-notes'
import type {PlaceGroup} from '../lib/place-groups'
import {outsideMercator} from '../lib/geo'
import PlaceNote from './PlaceNote'
import ShapeComparison from './ShapeComparison'
import {RiverTraceEntry} from './DiscoveryQuestions'
import {PlaceStoryLinks} from './ReadingConnections'
import SichuanComparison from './SichuanComparison'
import {use,useLayoutEffect,useRef} from 'react'
import {ArrowLeft,ArrowLeftRight,ArrowRight,Bookmark,BookOpen,ChevronDown,CloudSun,Layers,LocateFixed,MapPin,Share2,X} from 'lucide-react'
import climateNotes from '../data/climate-notes.json'
import featureBindings from '../data/feature-bindings.json'
import climateLegend from '../../public/data/climate-legend.json'
import {categoryInfo,cardsById} from '../lib/catalog'
import {gridIndex,climateForCard,climateReferenceNote,monthlyUnavailable,isPeakLocation,useLocalJson,type Grid} from '../lib/learning'
import type {ClimateNote,ClimateSeries,Selection,LayerState,MapObservation} from '../types'
import ReadingFigure from './ReadingFigure'
import {topics} from '../lib/topics'
import ClimateChart from './ClimateChart'
import CountryContext from './CountryContext'
import MobileSheetHandle from './MobileSheetHandle'
import {useLandscapeLayout,useMobileLayout} from '../lib/mobile-layout'
import {useReadingPosition} from '../lib/reading-position'
import {useMapStoryReturn} from './useMapStoryReturn'
import {selectionRepresentation,representationLabels} from '../lib/geometry-presentation'
import TransportDetails from './TransportDetails'
import './MapExtent.css'

export default function KnowledgePanel({selection,group,favorite,note,onNote,countryId,sheet,onSheet,onClose,onFavorite,onLocate,onShare,onCompare,onFindClimate,onPick,onRelations,layers,onObserve,onClimate,onReadTopic,embedded=false}:{
  group:Promise<PlaceGroup>|undefined;
  selection:Selection;favorite:boolean;note:string;onNote:(note:string)=>void;countryId:string|null;sheet:'peek'|'half'|'full';onSheet:(s:'peek'|'half'|'full')=>void;
  onClose:()=>void;onFavorite:()=>void;onLocate:()=>void;onShare:()=>void;onCompare:()=>void;onFindClimate:(id:string)=>void;onPick:(id:string)=>void;onRelations:(ids:string[])=>void;
  layers:LayerState;onObserve:(observation:MapObservation)=>void;onClimate:(code:string)=>void;onReadTopic?:(id:string)=>void;
  embedded?:boolean;
}){
  const card=withPlaceNotes(selection.card,group&&use(group))
  const monthly=useLocalJson<ClimateSeries>('data/learning-climate.json')
  const climate=climateForCard(monthly.data,card)
  const climateNote=climate&&climateReferenceNote(card,climate)
  const grid=useLocalJson<Grid>(selection.transport||card.category==='climate'?null:'data/climate-grid.json')
  const index=grid.data?gridIndex(grid.data,card.coordinates):null
  const classification=index!==null?climateLegend.find(c=>c.value===grid.data!.data[index]):null
  const coordinateDetail=(climateNotes as ClimateNote[]).find(c=>c.code===classification?.code)
  const code=selection.subtype?.split(' · ')[0]
  const detail=(climateNotes as ClimateNote[]).find(c=>c.code===code)
  const related=card.relatedIds?.filter(id=>cardsById.has(id))||[]
  const panelRef=useRef<HTMLElement>(null)
  const scrollRef=useRef<HTMLDivElement>(null)
  const mobileLayout=useMobileLayout()
  const landscapeLayout=useLandscapeLayout()
  const collapsed=mobileLayout&&!embedded&&sheet==='peek'
  const curated=cardsById.has(card.id)
  const bindings=(featureBindings as Record<string,string[]>)[card.id]
  const representation=selectionRepresentation(selection)
  const referenceOnly=representation==='point'&&!!bindings&&!bindings.length
  const focusedPart=!!selection.featureId&&bindings?.length>1&&bindings.includes(selection.featureId)
  const partLabel=card.category==='rivers'?'河段':card.category==='lakes'?'水面':'海域分片'
  const scopeNote=outsideMercator(card.coordinates[1])
    ? '参考位置超出当前地图的投影范围（南北纬约 85° 以内）。定位时只显示邻近地区，资料保留原始坐标。'
    : selection.source==='climate'?'Beck V3（1991–2020）0.5° 长期气候格网分布。':card.geometryNote
  const observations=card.mapObservations||[]
  const sources=[...card.sources,...observations.flatMap(item=>item.sources),...(detail?.sources||[]),...(coordinateDetail?.sources||[])].filter((source,index,all)=>all.findIndex(item=>item.url===source.url)===index)
  useLayoutEffect(()=>{
    if(scrollRef.current)scrollRef.current.scrollTop=0
  },[card.id,selection.subtype])
  useMapStoryReturn(scrollRef,embedded?null:`place:${card.id}:${selection.subtype||''}`)
  useReadingPosition(scrollRef,embedded?null:`${card.id}:${selection.subtype||''}`)
  const coreExplanation=<>
      <section className="reading-section"><h3><LocateFixed size={14}/>它在哪里</h3><p>{card.location}</p></section>
      <section className="reading-section"><h3><BookOpen size={14}/>{card.tags?.includes('山峰定位')?'怎样读这座山峰':card.category==='religion'||card.category==='language'||card.category==='population'||card.category==='human'?'怎样理解':'为什么会这样'}</h3><p>{card.formation}</p></section>
  </>
  return <aside ref={panelRef} className={`knowledge-panel panel sheet-${sheet}${embedded?' embedded':' mobile-reading-sheet'}`} aria-label="地理知识卡片">
    {!embedded&&<MobileSheetHandle sheet={sheet} title={card.name} panelRef={panelRef} scrollRef={scrollRef} onSheet={onSheet} contentId="place-reading-content"/>}
    <div className="knowledge-top" inert={collapsed}><span><MapPin size={13}/>{selection.transport?'交通线路':categoryInfo[card.category].name} · {card.region==='china'?'中国地理':'地理探索'}</span><div className="sheet-controls"><button aria-label={sheet==='full'?'返回地图与卡片':'卡片全屏'} onClick={()=>onSheet(sheet==='full'?'half':'full')}>{sheet==='full'?(landscapeLayout?'并排':'半屏'):'展开阅读'}</button></div><button className="icon-button" aria-label="关闭知识卡片" title={embedded?'返回主题全览':'关闭知识卡片'} onClick={onClose}>{embedded?<ArrowLeft size={17}/>:<X size={17}/>}</button></div>
    <div className="knowledge-scroll" ref={scrollRef} id={embedded?undefined:'place-reading-content'} inert={collapsed}>
      {selection.transport?<TransportDetails route={selection.transport} favorite={favorite} onFavorite={onFavorite} onLocate={onLocate} onShare={onShare}/>:<>
      <h2>{card.name}</h2><span className="english-name">{card.englishName}</span>
      {selection.subtype&&<div className="climate-subtype"><CloudSun size={13}/>{selection.subtype}</div>}
      <div className="knowledge-content-label"><BookOpen size={12}/>{curated?'地点介绍':'数据概览'}{referenceOnly&&<span><MapPin size={11}/>定位参考点</span>}</div>
      <p className="summary">{card.summary}</p>
      <div className="map-extent-description" data-representation={representation}>
        <strong><MapPin size={12}/>{representationLabels[representation]}</strong>
        {focusedPart
          ? <p>当前只标出选中的一处{partLabel}。这张卡片介绍的范围包括 {bindings.length} 处{partLabel}。</p>
          : <p>{scopeNote||'地图用于地理定位，具体范围与来源口径见资料说明。'}</p>}
      </div>
      {(focusedPart||observations.length>0)&&<div className="map-observations">
        {focusedPart&&<button onClick={()=>onPick(card.id)}><LocateFixed size={14}/>查看全部{partLabel}</button>}
        {observations.map(item=><button key={item.label} onClick={()=>onObserve(item)}>{item.layer?<Layers size={14}/>:<LocateFixed size={14}/>} {item.label}</button>)}
        {observations.map(({feature,layer})=>feature&&(!layer||layers[layer])&&<p key={feature.id}>{feature.description}<button onClick={()=>onPick(feature.id)}>{feature.label}</button></p>)}
      </div>}
      {(card.id==='yangtze'||card.id==='river-han-270'||selection.featureId==='river-han-270')&&<RiverTraceEntry onExplore={camera=>onObserve({label:'沿河探索',camera,layer:'rivers',sources:[]})}/>}
      {card.id==='sichuan-basin'&&<SichuanComparison/>}
      <ShapeComparison placeId={card.id} featureId={selection.featureId||bindings?.[0]||card.id}/>
      <div className="card-actions"><button className="favorite-button" aria-pressed={favorite} onClick={onFavorite}><Bookmark size={14} fill={favorite?'currentColor':'none'}/>{favorite?'已收藏':'收藏地点'}</button><button onClick={onLocate}><LocateFixed size={14}/>定位</button><button aria-label="加入两地对比" onClick={onCompare}><ArrowLeftRight size={14}/>对比</button><button aria-label="分享这个地点" onClick={onShare}><Share2 size={15}/></button></div>
      {card.mediaIds?.[0]&&<ReadingFigure id={card.mediaIds[0]} compact/>}
      {onReadTopic&&<section className="card-topic-reading" aria-label="相关图文专题">{topics.filter(topic=>card.readingTopicIds?.includes(topic.id)||topic.stops.includes(card.id)).slice(0,3).map(topic=><button key={topic.id} onClick={()=>onReadTopic(topic.id)}><BookOpen size={14}/>{topic.title}<ArrowRight size={13}/></button>)}</section>}
      <PlaceStoryLinks id={card.id}/>
      <dl className="facts">{card.facts.map(f=><div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
      {!mobileLayout&&coreExplanation}
      <details className="place-expanded-details"><summary>展开地点介绍</summary>
      {detail&&<section className="reading-section climate-specific"><h3>{detail.code} · {detail.title}</h3><p>{detail.description}</p><h4>季节变化</h4><p>{detail.seasons}</p><h4>景观与生活</h4><p>{detail.landscape}</p><div className="tag-list">{detail.examples.map((e,i)=><span key={i}>{e}</span>)}</div></section>}
      {mobileLayout&&coreExplanation}
      {card.sections?.map((s,i)=><section key={i} className="reading-section"><h3>{s.title}</h3><p>{s.body}</p></section>)}
      {card.category!=='climate'&&<section className="reading-section" data-testid="card-climate"><h3><CloudSun size={14}/>定位点的长期气候</h3>{classification?<><button className="probe-climate" onClick={()=>onClimate(classification.code)}><i style={{background:classification.color}}/><span><strong>{classification.code} · {classification.name}</strong><small>查看气候特征与成因</small></span><ArrowRight size={15}/></button>{coordinateDetail&&<details className="climate-method"><summary>季节与温湿特点</summary><p>{coordinateDetail.seasons}</p></details>}</>:<p>{grid.error||(!grid.data?'正在读取分类格网…':'定位点所在格网暂无气候分类（海洋或无资料格网）。')}</p>}<p className="data-caption">Beck V3 · 1991–2020 · 0.5° 格网（对应定位点所在网格）。{isPeakLocation(card.id)&&'同一格网可能包含山谷和高峰，分类只反映这一带的气候，不能代表峰顶。'}</p>{grid.error&&<button className="text-button" onClick={grid.retry}>重试气候分类</button>}</section>}
      {monthlyUnavailable(monthly.data,card)&&<p className="data-caption">这个定位点所在的半度格网缺少完整的气候资料，无法绘制当地的月气温与降水图。</p>}
      {climate&&<section className="reading-section"><h3>月气候参考 · {climate.name}</h3>{climateNote&&<p className="data-caption">{climateNote}</p>}<ClimateChart place={climate}/><button className="secondary-button" onClick={()=>onFindClimate(climate.id)}>找相近纬度的地方</button></section>}
      {countryId&&<CountryContext countryId={countryId}/>} 
      <section className="reading-section connections"><h3><Layers size={15}/>看看它们的联系</h3>{card.connections.map((c,i)=><p key={i}><span>{String(i+1).padStart(2,'0')}</span>{c}</p>)}{!!related.length&&<button className="secondary-button" onClick={()=>onRelations([card.id,...related])}>在地图上看这些联系 <Layers size={14}/></button>}</section>
      {!!(card.questions?.length||detail?.questions.length)&&<section className="reading-section observation-questions"><h3>带着问题观察</h3>{[...(detail?.questions||[]),...(card.questions||[])].map((q,i)=><p key={i}><span>{i+1}</span>{q}</p>)}</section>}
      {!!related.length&&<section className="reading-section"><h3>相关地点 · 继续探索</h3><div className="related">{related.map(id=><button key={id} onClick={()=>onPick(id)}>{cardsById.get(id)!.name}<ArrowRight size={12}/></button>)}</div></section>}
      <details className="sources" key={card.id+':'+(selection.subtype||'')}><summary>核对资料 <span>{sources.length} 项来源</span><ChevronDown size={13}/></summary>{sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title}<ArrowRight size={12}/></a>)}</details>
      </details>
      {monthly.error&&<p className="resource-error">{monthly.error}<button onClick={monthly.retry}>重试月气候资料</button></p>}
      </>}
      {(favorite||note)&&<PlaceNote key={card.id} note={note} onSave={onNote}/>}
    </div>
  </aside>
}
