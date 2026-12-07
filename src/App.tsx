import {resolveTopicReference,migrateReadingProgress} from './lib/topic-redirects'
import {lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore,type CSSProperties} from 'react'
import {ArrowDown,ArrowLeftRight,ArrowRight,Bookmark,BookOpen,Check,ChevronLeft,Compass,Download,Globe2,Info,Layers,LocateFixed,MapPin,MoreHorizontal,Mountain,Pin,Plus,Ruler,Search,Share2,Shuffle,Trash2,Upload,Users,Languages,Church,Waves,X,ZoomIn,ZoomOut,CloudSun,Grid2X2,TrainFront,Route,TrainTrack} from 'lucide-react'
import type {AtlasHandle,Measurement} from './components/AtlasMap'
import {sourceForId} from './lib/map-source'
import {homePath,topicsPath,topicPath,topicRoute,normalizeLegacyReadingUrl,followTopicLink} from './lib/topic-url'
const RoutePlanner=lazy(()=>import('./RoutePlanner'))
const AtlasMap=lazy(()=>import('./components/AtlasMap'))
const KnowledgePanel=lazy(()=>import('./components/KnowledgePanel'))
const AtlasInfo=lazy(()=>import('./components/AtlasInfo'))
import TopicPanel from './components/TopicPanel'
import DiscoveryQuestions from './components/DiscoveryQuestions'
import ShapeComparison from './components/ShapeComparison'
import HomeRouteCard from './components/HomeRouteCard'
import './components/TopicReading.css'
import './components/Fieldwork.css'
import MobileSheetHandle from './components/MobileSheetHandle'
import MapLegend from './components/MapLegend'
import {categoryInfo,curatedSearchIndex,dataCard,knowledge,cardsById,matchCard} from './lib/catalog'
import {namedRiver} from './lib/river-names'
import {readingMatches,coordinateMatches,type ReadingHit,type CoordinateHit} from './lib/exploration-search'
import {createSearchIndex,searchCatalog,normalize} from './lib/search'
import SearchResultLabel from './components/SearchResultLabel'
import {selectionRepresentation} from './lib/geometry-presentation'
import {resolveTransport,transportClasses,transportIndexPath,transportKinds,transportSearchFeature,transportSelection} from './lib/transport'
import type {TransportRoute} from './types'
import {addSavedView,defaultLayers,loadPreferences,parsePreferences,createPreferenceWriter,mergeReadingProgress,validCamera,validDisplay,validThematic,type SavedField,type Preferences} from './lib/storage'
import {climateReference,distanceKm,numberText,readLocalJson,useLocalJson,type HumanData} from './lib/learning'
import {topicForSelection,topicLayers,topicMapMembers,topics} from './lib/topics'
import {distributionIds,legacyTopic,singleOverlay,topicOverlays} from './lib/theme-state'
import type {Camera,Category,ReadingProgress,ClimateSeries,GeoProperties,Knowledge,LayerState,MapDisplay,MapProbe,OnlineMapStatus,SavedView,Selection,ThematicState,TopicArticle,Topic,TopicGroup,TopicOverlay,TopicScope,View} from './types'
import climateLegend from '../public/data/climate-legend.json'
import bindings from './data/feature-bindings.json'
import familyMetadata from '../public/data/learning-language-families.json'
import {majorLanguages,languageOverview,thematicModes,type LanguageAreaMeta} from './lib/map-presentation'
import {buildMapLegend} from './lib/map-legend'
import {getTopicPresentation} from './lib/topic-presentation'
import {mobileLayoutQuery,useLandscapeLayout,useMobileLayout} from './lib/mobile-layout'
import {useReadingPosition} from './lib/reading-position'
import {loadReadingResume,saveReadingResume} from './lib/reading'
import {useAppearance} from './lib/appearance'
import {coordinatesInBounds} from './lib/discovery'
import {rehydrateSelection,rehydrateSelectionTrail,restorePlaceCoordinates} from './lib/selection-restoration'

const TopicReader=lazy(()=>import('./components/TopicReader'))

const ProbePanel=lazy(()=>import('./components/ProbePanel'))

const ClimateFinder=lazy(()=>import('./components/ClimateFinder'))
const ObservationBooks=lazy(()=>import('./components/ObservationBooks'))
const ComparePanel=lazy(()=>import('./components/ComparePanel'))

const EarthLab=lazy(()=>import('./components/EarthLab'))

type LayerKey=keyof LayerState
type BookReview={bookId:string;viewId:string;showNote:boolean}
type NavigationEntry={bookReview?:BookReview|null;routeEditing?:boolean;topicId:string|null;library:boolean;view:View;topicScope:TopicScope;topicGroup:TopicGroup|'all';topicQuery:string;selection:Selection|null;trail:Selection[];layers:LayerState;camera:Camera;thematic:ThematicState;opacity:number;display:MapDisplay;panelOpen?:boolean;tab:'explore'|'topics'|'saved';studyScreen?:'map'|'library'|'article';readerTopicId?:string|null;readerReturn?:boolean;readerProgress?:ReadingProgress;mobileLayers?:boolean;sheet?:'peek'|'half'|'full'}
const basicLayers:LayerKey[]=['terrain','mountains','rivers','lakes','cities','basins','plates','borders','provinces','grid']
const layerInfo={
  highspeedRail:{name:'高铁',label:'高铁',description:'高速铁路线路',icon:TrainFront},
  conventionalRail:{name:'普速铁路',label:'普速铁路',description:'干线与地方铁路',icon:TrainTrack},
  expressways:{name:'高速公路',label:'高速公路',description:'国家高速与地方高速',icon:Route},
  terrain:{name:'地形底图',label:'地形',description:'土地覆盖配色与地形阴影',icon:Compass},
  mountains:{name:'山脉',label:'山脉',description:'山系、自然地区与山峰',icon:Mountain},
  rivers:{name:'河流',label:'河流',description:'概化河道与主要水系',icon:Waves},
  lakes:{name:'湖泊',label:'湖泊',description:'湖面、水库及水域轮廓',icon:Waves},
  climate:{name:'气候',label:'气候',description:'长期分类 · 1991–2020',icon:CloudSun},
  population:{name:'人口分布',label:'人口分布',description:'GHS-POP · 2020 · 0.5°',icon:Users},
  religion:{name:'宗教构成',label:'宗教构成',description:'国家资料 · 各条目年份',icon:Church},
  language:{name:'语言分布',label:'语言分布',description:'国家通用语言 · 地方语言与方言',icon:Languages},
  cities:{name:'主要城市与首都',label:'城市与首都',description:'代表城市点 · 源版本首都标记',icon:MapPin},
  basins:{name:'流域与分水岭',label:'流域与分水岭',description:'三级汇水分区与概化分界',icon:Waves},
  plates:{name:'板块边界',label:'板块边界',description:'汇聚、分离与转换边界',icon:Globe2},
  borders:{name:'国家轮廓',label:'国家轮廓',description:'辅助定位的国家／地区范围',icon:Globe2},
  provinces:{name:'中国省区',label:'中国省区',description:'省级参考范围与名称',icon:MapPin},
  grid:{name:'经纬网',label:'经纬网',description:'赤道、回归线与经纬位置',icon:Grid2X2},
} satisfies Record<LayerKey,{name:string;label:string;description:string;icon:typeof Compass}>
const sourceFor=(p:GeoProperties)=>sourceForId(p.id)||(p.kind==='river'?'rivers':p.kind==='lake'?'lakes':p.kind==='country'?'countries':'regions')
// getRandomValues also works on ordinary HTTP origins.
const newNavigationEntryId=()=>crypto.getRandomValues(new Uint32Array(4)).join('-')
function countryFor(selection:Selection|null){
  if(!selection)return null
  const chinaRegionStats:Record<string,string>={'taiwan-province':'country-twn','taiwan-region':'country-twn','hong-kong':'country-hkg','macao':'country-mac'}
  if(chinaRegionStats[selection.card.id])return chinaRegionStats[selection.card.id]
  if(selection.source==='countries')return selection.featureId||selection.card.id
  if(selection.card.id.startsWith('country-'))return selection.card.id
  return (bindings as Record<string,string[]>)[selection.card.id]?.find(id=>id.startsWith('country-'))||null
}

export default function App(){
  const [initialArticle]=useState<TopicArticle|undefined>(()=>{try{return JSON.parse(document.getElementById('initial-article')?.textContent||'null')||undefined}catch{return undefined}})
  const [entryRoute]=useState(()=>topicRoute(location.pathname))
  const [restoredNavigation]=useState<NavigationEntry|null>(()=>{
    const saved=history.state?.terraAtlasNavigation as NavigationEntry|undefined
    const legacyReload=history.state?.terraAtlasUrl===undefined&&(performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined)?.type==='reload'
    // History belongs to this browser entry, so another tab or a newly opened
    // share link cannot replace the page being refreshed.
    return (history.state?.terraAtlasUrl===location.href||legacyReload)&&saved&&validCamera(saved.camera)
      &&['map','library','article'].includes(saved.studyScreen||'')
      &&(saved.studyScreen!=='article'||topicForSelection(saved.readerTopicId)?.reading)?saved:null
  })
  const [storedPreferences]=useState(loadPreferences)
  const [preferenceWriter]=useState(()=>createPreferenceWriter(storedPreferences))
  const [storageWarning,setStorageWarning]=useState(false)
  const storageMessage='浏览器无法保存记录，本页的修改仍可导出备份。'
  const [initial]=useState(()=>{
    const preferences={...storedPreferences}
    if(!restoredNavigation&&entryRoute?.topic){
      preferences.topicId=entryRoute.topic.id
      const sectionId=location.hash.slice(1)
      preferences.readingProgress={...preferences.readingProgress,[entryRoute.topic.id]:{sectionId:/^[a-z][a-z0-9-]{0,79}$/.test(sectionId)?sectionId:"introduction",offset:0,updatedAt:Date.now()}}
    }
    const lastCapture=restoredNavigation?loadReadingResume(history.state?.terraAtlasEntryId,restoredNavigation.readerTopicId):undefined
    const progress=lastCapture&&lastCapture.updatedAt>(restoredNavigation?.readerProgress?.updatedAt||0)?lastCapture:restoredNavigation?.readerProgress
    const saved=restoredNavigation?parsePreferences({...preferences,...restoredNavigation,readingProgress:{...preferences.readingProgress,...(restoredNavigation.readerTopicId&&progress?{[restoredNavigation.readerTopicId]:progress}:{})}}):preferences
    const restoredTopic=topicForSelection(saved.topicId,restoredNavigation?.selection?.card.id)
    saved.topicId=restoredTopic?.id||null;saved.layers=topicLayers(saved.layers,restoredTopic)
    if(restoredNavigation||!location.hash)return saved
    const params=new URLSearchParams(location.hash.slice(1)),display=validDisplay({basemap:params.get('basemap'),terrain3d:params.get('terrain3d')==='1'})
    return {...saved,display,camera:{...saved.camera,pitch:display.terrain3d?saved.camera.pitch??0:0}}
  })
  const [appearance,setAppearance,resolvedAppearance]=useAppearance(initial.appearance)
  const [layers,setLayers]=useState(initial.layers)
  const [view,setView]=useState<View>(initial.view)
  const [camera,setCamera]=useState(initial.camera)
  const [mapStartCamera,setMapStartCamera]=useState(initial.camera)
  const sharedRecords=useSyncExternalStore(preferenceWriter.subscribe,preferenceWriter.snapshot,preferenceWriter.snapshot)
  function savedField<K extends SavedField>(key:K){
    const update=(action:Preferences[K]|((current:Preferences[K])=>Preferences[K]))=>{
      setStorageWarning(!preferenceWriter.update(key,action))
    }
    return [sharedRecords[key],update] as const
  }
  const [favorites,setFavorites]=savedField('favorites')
  const [savedTopics,setSavedTopics]=savedField('savedTopics')
  const [readingProgress,setReadingProgress]=useState(initial.readingProgress)
  const [studyScreen,setStudyScreen]=useState<'map'|'library'|'article'>(restoredNavigation?.studyScreen||entryRoute?.screen||'map')
  const [readerSession,setReaderSession]=useState(0)
  const [mapStarted,setMapStarted]=useState(studyScreen==='map')
  useEffect(()=>{if(studyScreen==='map')setMapStarted(true)},[studyScreen])
  const [readerTopicId,setReaderTopicId]=useState<string|null>(()=>{const id=restoredNavigation?.readerTopicId;if(!id)return entryRoute?.topic?.id||null;const resumed=loadReadingResume(history.state?.terraAtlasEntryId,id);return resolveTopicReference(id,(resumed&&resumed.updatedAt>(restoredNavigation?.readerProgress?.updatedAt||0)?resumed:restoredNavigation?.readerProgress)?.sectionId).topicId})
  const [readerReturn,setReaderReturn]=useState(!!restoredNavigation?.readerReturn)
  const reportReading=useCallback((id:string,value:ReadingProgress,flush=false)=>{
    const next={...pendingPreferences.current.readingProgress,[id]:value}
    pendingPreferences.current={...pendingPreferences.current,readingProgress:next};setReadingProgress(next)
    saveReadingResume(history.state?.terraAtlasEntryId,id,value)
    if(flush){
      setStorageWarning(!preferenceWriter.save(pendingPreferences.current))
      const entry=history.state?.terraAtlasNavigation as NavigationEntry|undefined
      if(entry?.readerTopicId===id)history.replaceState({...history.state,terraAtlasNavigation:{...entry,readerProgress:value}},'')
    }
  },[])
  const [placeNames,setPlaceNames]=savedField('placeNames')
  const [savedViews,setSavedViews]=savedField('savedViews')
  const [books,setBooks]=savedField('books')
  const [bookEditor,setBookEditor]=useState<{bookId:string;viewId:string}|null>(null)
  const [bookReview,setBookReview]=useState<BookReview|null>(restoredNavigation?.bookReview??null)
  const book=books.find(b=>b.id===bookReview?.bookId)
  const bookPages=book?.views.flatMap(id=>savedViews.find(v=>v.id===id)??[])??[]
  const pageNumber=bookPages.findIndex(v=>v.id===bookReview?.viewId)
  const bookPage=bookPages[pageNumber]
  const [finder,setFinder]=useState<string|null>(null)
  const [notes,setNotes]=savedField('notes')
  const [collections,setCollections]=savedField('collections')
  const [opacity,setOpacity]=useState(initial.opacity)
  const [thematic,setThematic]=useState<ThematicState>(initial.thematic)
  const [display,setDisplay]=useState<MapDisplay>(initial.display)
  const [basinStatus,setBasinStatus]=useState<'off'|'loading'|'ready'|'error'>('off')
  const [onlineStatus,setOnlineStatus]=useState<OnlineMapStatus>({detail:'off',terrain:'off'})
  const [selection,setSelection]=useState<Selection|null>(()=>rehydrateSelection(restoredNavigation?.selection))
  const [memberTrail,setMemberTrail]=useState<Selection[]>(()=>rehydrateSelectionTrail(restoredNavigation?.trail))
  const [probe,setProbe]=useState<MapProbe|null>(null)
  const [query,setQuery]=useState('')
  const [searchOpen,setSearchOpen]=useState(false)
  const [moreOpen,setMoreOpen]=useState(false)
  const [searchIndex,setSearchIndex]=useState(0)
  const [tab,setTab]=useState<'explore'|'topics'|'saved'>(restoredNavigation?.tab||(!entryRoute&&!location.hash?'explore':initial.topicId?'topics':'explore'))
  const [loadedFeatures,setLoadedFeatures]=useState<GeoProperties[]>([])
  const [compareOpen,setCompareOpen]=useState(false)
  const [needsGazetteer,setNeedsGazetteer]=useState(false)
  useEffect(()=>{if(searchOpen||compareOpen||tab==='saved')setNeedsGazetteer(true)},[searchOpen,compareOpen,tab])
  const gazetteer=useLocalJson<GeoProperties[]>(needsGazetteer?'data/gazetteer.json':null)
  const catalog=useMemo(()=>{
    const entries=new Map((gazetteer.data||[]).map(item=>[item.id,namedRiver(item)]))
    for(const feature of loadedFeatures)entries.set(feature.id,feature)
    return [...entries.values()]
  },[gazetteer.data,loadedFeatures])
  const [topicLibrary,setTopicLibrary]=useState(restoredNavigation?.library??!initial.topicId)
  const [topicGroup,setTopicGroup]=useState<TopicGroup|'all'>(restoredNavigation?.topicGroup||'all')
  const [topicScope,setTopicScope]=useState<TopicScope>(restoredNavigation?.topicScope||'all')
  const [topicQuery,setTopicQuery]=useState(restoredNavigation?.topicQuery||'')
  const [mobileLayers,setMobileLayers]=useState(restoredNavigation?.mobileLayers??false)
  const [mapSettingsOpen,setMapSettingsOpen]=useState(false)
  const layerPanelRef=useRef<HTMLElement>(null)
  const [explorerOpen,setExplorerOpen]=useState(true)
  const [explorerPinned,setExplorerPinned]=useState(false)
  const [panelOpen,setPanelOpen]=useState(restoredNavigation?.panelOpen??true)
  const [sheet,setSheet]=useState<'peek'|'half'|'full'>(restoredNavigation?.sheet||'half')
  const mobileLayout=useMobileLayout()
  const landscapeLayout=useLandscapeLayout()
  const topicPanelRef=useRef<HTMLElement>(null)
  const topicScrollRef=useRef<HTMLDivElement>(null)
  const layerTrigger=useRef<HTMLButtonElement>(null)
  const topicTrigger=useRef<HTMLButtonElement>(null)
  const explorerReturn=useRef<{tab:'explore'|'topics'|'saved';library:boolean;focus:HTMLElement|null;scroll:number;width:number;block:number;offset:number;height:number}|null>(null)
  const changeSheet=useCallback((next:'peek'|'half'|'full')=>{
    if(matchMedia(mobileLayoutQuery).matches&&next==='peek'){
      const panel=document.querySelector<HTMLElement>('.mobile-reading-sheet:not(.embedded)')
      if(panel?.contains(document.activeElement))panel.querySelector<HTMLButtonElement>('.mobile-sheet-handle')?.focus({preventScroll:true})
    }
    setSheet(next)
  },[])
  const [modal,setModal]=useState<'sources'|'climate'|null>(null)
  const [article,setArticle]=useState<string|null>(null)
  const [status,setStatus]=useState('loading')
  const [retry,setRetry]=useState(0)
  const [toast,setToast]=useState('')
  const [undo,setUndo]=useState<{message:string;restore:()=>void}|null>(null)
  const [activeCategory,setActiveCategory]=useState<Category|'all'>('all')
  const [discoveryBatch,setDiscoveryBatch]=useState(0)
  const [bounds,setBounds]=useState<[number,number,number,number]|null>(null)
  const [activeTopic,setActiveTopic]=useState<string|null>(initial.topicId)
  const [compareMonth,setCompareMonth]=useState(1)
  const [compareIds,setCompareIds]=useState<string[]>([])
  const [compareSelections,setCompareSelections]=useState<Selection[]>([])
  const [compareMapVisible,setCompareMapVisible]=useState(false)
  const compareReturnPanel=useRef(false)
  const [mode,setMode]=useState<'explore'|'probe'|'measure'|'route'>(restoredNavigation?.routeEditing?'route':'explore')
  const [routeStarted,setRouteStarted]=useState(()=>{
    try{return !!restoredNavigation?.routeEditing||!!sessionStorage.getItem('atlas-map-route')&&!location.hash}catch{return false}
  })
  const routeOpen=mode==='route'&&studyScreen==='map'
  function openRoute(){
    if(studyScreen!=='map')pushNavigation()
    setStudyScreen('map');setRouteStarted(true);setMode('route')
    setPanelOpen(false);setMobileLayers(false);setMapSettingsOpen(false)
    setSearchOpen(false);setCompareOpen(false);setProbe(null);setPractice(null)
    setMoreOpen(false)
  }
  function collapseRoute(){
    setMode('explore')
    requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.atlas-route-launch')?.focus({preventScroll:true}))
  }
  const [measurement,setMeasurement]=useState<Measurement>({distanceKm:0,points:[]})
  const [collectionName,setCollectionName]=useState('')
  const [viewName,setViewName]=useState('')
  const [practice,setPractice]=useState<{ids:string[];index:number;revealed:boolean}|null>(null)
  const atlas=useRef<AtlasHandle|null>(null)
  const pendingMapView=useRef<((handle:AtlasHandle)=>void)|null>(null)
  const readingTrigger=useRef<HTMLElement|null>(null)
  const attribution=useRef<HTMLDivElement>(null)
  const [attributionHeight,setAttributionHeight]=useState(11)
  const searchBox=useRef<HTMLDivElement>(null)
  const headerMore=useRef<HTMLDivElement>(null)
  const moreTrigger=useRef<HTMLButtonElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const importInput=useRef<HTMLInputElement>(null)
  const hashApplied=useRef(restoredNavigation||entryRoute?location.hash:'')
  const sharedPlaceRequest=useRef(0)
  const pendingPickIdRequest=useRef(0)
  const retrySharedPlace=useRef<(()=>void)|null>(null)
  const [sharedPlaceError,setSharedPlaceError]=useState('')
  const [urlHash,setUrlHash]=useState(location.hash)
  const restoreHash=useRef<(h:AtlasHandle)=>void>(()=>{})
  const navigation=useRef<NavigationEntry|null>(null)
  const restoredHistoryHash=useRef<string|null>(null)
  const monthly=useLocalJson<ClimateSeries>(mapStarted?'data/learning-climate.json':null)
  const human=useLocalJson<HumanData>(mapStarted&&layers.religion?'data/learning-human.json':null)
  const languageMeta=useLocalJson<LanguageAreaMeta>(mapStarted&&layers.language&&thematicModes(thematic).languageMode!=='overview'?'data/language-areas-meta.json':null)
  const [languageQuery,setLanguageQuery]=useState('')
  const referenceIndex=useMemo(()=>createSearchIndex((monthly.data?.places||[]).map(climateReference),p=>[p.name]),[monthly.data])
  const featureIndex=useMemo(()=>createSearchIndex(catalog.filter(p=>!matchCard(p)&&(!p.id.startsWith('language-')||(thematicModes(thematic).languageMode==='points'?!p.id.startsWith('language-area-'):p.id.startsWith('language-area-')))),p=>[p.name,p.nameEn,...(p.aliases||[])]),[catalog,thematic.languageMode])
  const routeIndex=useLocalJson<TransportRoute[]>(searchOpen?transportIndexPath:null)
  const routeSearch=useMemo(()=>createSearchIndex((routeIndex.data||[]).filter(r=>!r.unnamed).map(transportSearchFeature),r=>[r.name,...r.aliases||[]]),[routeIndex.data])
  const searchable=useMemo(()=>[...featureIndex,...routeSearch],[featureIndex,routeSearch])
  const allResults=useMemo(()=>{
    const matches=searchCatalog(query,curatedSearchIndex,referenceIndex,searchable)
    const term=normalize(query.trim())
    if(!term)return matches
    const exact=routeSearch.filter(entry=>entry.terms.includes(term)).map(entry=>entry.value)
    const ids=new Set(exact.map(r=>r.id))
    const coordinates=coordinateMatches(query)
    if(coordinates.length)return coordinates
    return [...[...exact,...matches.filter(r=>!ids.has(r.id))].slice(0,10),...readingMatches(topics,term)]
  },[query,referenceIndex,searchable,routeSearch])
  const list=useMemo(()=>knowledge.filter(k=>k.category!=='climate'&&(activeCategory==='all'||k.category===activeCategory)&&(view==='world'||k.region==='china')),[activeCategory,view])
  const suggestions=useMemo(()=>{
    const candidates=list.filter(k=>!selection||k.id!==selection.card.id)
    const inView=(k:Knowledge)=>bounds&&coordinatesInBounds(k.coordinates,bounds)
    const related=new Set(selection?.card.relatedIds||[])
    const ranked=[...candidates].sort((a,b)=>Number(related.has(b.id))-Number(related.has(a.id))||Number(!!inView(b))-Number(!!inView(a))||distanceKm(a.coordinates,camera.center)-distanceKm(b.coordinates,camera.center))
    const start=ranked.length?(discoveryBatch*3)%ranked.length:0
    return [...ranked.slice(start),...ranked.slice(0,start)].slice(0,5)
  },[list,bounds,selection,camera.center,discoveryBatch])
  const languageFamilies=familyMetadata.families
  const topic=topicForSelection(activeTopic)
  const readerTopic=topicForSelection(readerTopicId)
  const explorerBusy=compareOpen||!!probe||((!topic||tab==='explore')&&!!selection&&panelOpen)
  const desktopExplorerCollapsed=!mobileLayout&&(!explorerOpen||(!explorerPinned&&explorerBusy))
  const modes=thematicModes(thematic)
  const languageOptions=useMemo(()=>[...majorLanguages.filter(category=>category.areaMembers.some(id=>languageMeta.data?.languages.some(language=>language.id===id&&(thematic.language==='all'||language.familyId===thematic.language)))).map(category=>({id:category.id,name:category.name+'（合并显示）',nameEn:category.id,familyId:thematic.language})),...(languageMeta.data?.languages||[])].filter(language=>(thematic.language==='all'||language.familyId===thematic.language)&&(!languageQuery||`${language.name} ${language.nameEn} ${language.id}`.toLowerCase().includes(languageQuery.toLowerCase())||language.id===modes.languageId)),[languageMeta.data,thematic.language,languageQuery,modes.languageId])
  const transportVisible=transportKinds.some(kind=>layers[transportClasses[kind].layer])
  const legend=useMemo(()=>buildMapLegend({appearance:resolvedAppearance,layers,thematic,topic,selection,human:human.data,languageMeta:languageMeta.data}),[resolvedAppearance,layers,thematic,topic,selection,human.data,languageMeta.data])
  const topicPresentation=getTopicPresentation(topic)
  const error=status!=='loading'&&status!=='ready'
  const onlineError=onlineStatus.detail==='error'||onlineStatus.terrain==='error'
  navigation.current={bookReview,routeEditing:routeOpen,topicId:activeTopic,library:topicLibrary,view,topicScope,topicGroup,topicQuery,selection,trail:memberTrail,layers,camera,thematic,opacity,display,panelOpen,tab,studyScreen,readerTopicId,readerReturn,readerProgress:readerTopicId?readingProgress[readerTopicId]:undefined,mobileLayers,sheet}

  useEffect(()=>{
    const path=studyScreen==='article'&&readerTopicId?topicPath(readerTopicId):studyScreen==='library'?topicsPath:homePath
    if(location.pathname!==path){
      history.replaceState(history.state,'',path)
      hashApplied.current='';setUrlHash('')
    }
    const canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]')
    const pageUrl = new URL(path, canonical?.href || location.href).href
    const pageTopic=studyScreen==='article'?readerTopic:null
    let schema=document.querySelector<HTMLScriptElement>('#topic-structured-data')
    if(pageTopic){
      if(!schema){schema=document.createElement('script');schema.id='topic-structured-data';schema.type='application/ld+json';document.head.append(schema)}
      schema.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:pageTopic.title,description:pageTopic.description,inLanguage:'zh-CN',mainEntityOfPage:pageUrl,author:{'@type':'Organization',name:'山河图'}})
    }else schema?.remove()
    document.title=pageTopic?`${pageTopic.title} · 山河图`:studyScreen==='library'?'学主题 · 山河图':'山河图 · Terra Atlas'
    if (canonical) canonical.href = pageUrl
    document.querySelector('meta[name=description]')?.setAttribute('content',pageTopic?.description||'山河图 Terra Atlas：自由探索中国与世界的自然、人文地理。')
    // A fresh share link must finish applying before its initial state is saved.
    if(studyScreen==='map'&&location.hash&&hashApplied.current!==location.hash)return
    history.replaceState({...history.state,terraAtlasEntryId:history.state?.terraAtlasEntryId||newNavigationEntryId(),terraAtlasUrl:location.href,terraAtlasNavigation:navigation.current},'')
  },[activeTopic,topicLibrary,view,topicScope,topicGroup,topicQuery,selection,memberTrail,layers,camera,thematic,opacity,display,panelOpen,tab,studyScreen,readerTopicId,readerReturn,mobileLayers,sheet,routeOpen,bookReview])
  useEffect(()=>{
    const restore=(event:PopStateEvent)=>{
      const saved=event.state?.terraAtlasNavigation as NavigationEntry|undefined
      if(!saved||!validCamera(saved.camera))return
      const restored=topicForSelection(saved.topicId,saved.selection?.card.id)
      const restoredSelection=rehydrateSelection(saved.selection)
      const readingRoute=saved.readerTopicId?resolveTopicReference(saved.readerTopicId,saved.readerProgress?.sectionId):null
      if(saved.studyScreen==='article'&&navigation.current?.studyScreen==='map')focusAfterRender(()=>readingTrigger.current?.isConnected?readingTrigger.current:null)
      setBookReview(saved.bookReview??null);setFinder(null);setBookEditor(null)
      setMode(saved.routeEditing?'route':'explore');if(saved.routeEditing)setRouteStarted(true)
      setStudyScreen(saved.studyScreen||'map');setReaderTopicId(readingRoute?.topicId||null);setReaderReturn(!!saved.readerReturn)
      if(saved.readerTopicId&&saved.readerProgress)setReadingProgress(current=>migrateReadingProgress({...current,[saved.readerTopicId!]:saved.readerProgress!}))
      restoredHistoryHash.current=location.hash;hashApplied.current=location.hash
      setThematic(saved.thematic);setOpacity(saved.opacity);setDisplay(saved.display)
      cancelSharedPlace();setActiveTopic(restored?.id||null);setTopicLibrary(saved.library);setView(saved.view);setSelection(restoredSelection);setMemberTrail(rehydrateSelectionTrail(saved.trail))
      setTopicScope(saved.topicScope||'all');setTopicGroup(saved.topicGroup||'all');setTopicQuery(saved.topicQuery||'')
      setLayers(topicLayers(saved.layers,restored));setTab(saved.tab==='explore'?'explore':saved.tab==='saved'?'saved':'topics');setExplorerOpen(true);setPanelOpen(saved.panelOpen??true);setSheet(saved.sheet||'half');setProbe(null);setCompareOpen(false);setSearchOpen(false);setMobileLayers(saved.mobileLayers??(saved.tab==='explore'?!(saved.panelOpen??false):saved.tab==='saved'||saved.library&&saved.tab==='topics'))
      void atlas.current?.showRelations(restored?topicMapMembers(restored):[],{fit:false})
      const restoreView=(handle:AtlasHandle)=>handle.reframe(restoredSelection,saved.camera,saved.display)
      if(atlas.current)restoreView(atlas.current)
      else pendingMapView.current=restoreView
    }
    window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)
  },[])

  function preferences():Preferences{return {appearance,favorites,savedTopics,readingProgress,placeNames,savedViews,books,layers,camera,view,opacity,thematic,display,notes,collections,topicId:activeTopic}}
  const pendingPreferences=useRef(preferences())
  pendingPreferences.current=preferences()
  const persist=useCallback(()=>setStorageWarning(!preferenceWriter.save(pendingPreferences.current)),[])
  // Persist navigation and records immediately; coalesce high-frequency opacity sliders.
  useEffect(persist,[appearance,favorites,savedTopics,readingProgress,placeNames,savedViews,books,notes,collections,layers,view,display,activeTopic,thematic.religion,thematic.language,thematic.climateMode,thematic.languageMode,thematic.languageId,persist])
  useEffect(()=>{const timer=setTimeout(persist,600);return()=>clearTimeout(timer)},[camera,persist])
  useEffect(()=>{const timer=setTimeout(persist,250);return()=>clearTimeout(timer)},[opacity,thematic.opacity,persist])
  useEffect(()=>{const flush=()=>persist();const hidden=()=>{if(document.visibilityState==='hidden')flush()};window.addEventListener('pagehide',flush);document.addEventListener('visibilitychange',hidden);return()=>{window.removeEventListener('pagehide',flush);document.removeEventListener('visibilitychange',hidden)}},[persist])
  useEffect(()=>{
    if(tab!=='saved'||status!=='ready')return
    let cancelled=false
    const missing=favorites.filter(id=>!placeNames[id])
    if(missing.length)void Promise.all(missing.map(async id=>{try{const s=await resolveSelection(id);return s?[id,s.card.name]:null}catch{return null}})).then(entries=>{if(!cancelled)setPlaceNames(names=>({...names,...Object.fromEntries(entries.filter((entry):entry is string[]=>!!entry))}))})
    return()=>{cancelled=true}
  },[tab,status,favorites])
  useEffect(()=>{if(!undo)return;const timer=setTimeout(()=>setUndo(null),8000);return()=>clearTimeout(timer)},[undo])
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4000);return()=>clearTimeout(timer)},[toast])
  useEffect(()=>{
    if(!attribution.current)return
    const element=attribution.current
    const resize=new ResizeObserver(()=>setAttributionHeight(Math.ceil(element.getBoundingClientRect().height)))
    resize.observe(element)
    return()=>resize.disconnect()
  },[])
  useEffect(()=>{
    const close=(e:PointerEvent)=>{if(!searchBox.current?.contains(e.target as Node))setSearchOpen(false)}
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){
        if(document.querySelector('dialog[open]'))return
        if(moreOpen){e.preventDefault();setMoreOpen(false);moreTrigger.current?.focus({preventScroll:true});return}
        if(searchOpen){e.preventDefault();setSearchOpen(false);if(matchMedia(mobileLayoutQuery).matches)moreTrigger.current?.focus({preventScroll:true});return}
        if(modal||article){setModal(null);setArticle(null);return}
        if(mapSettingsOpen){e.preventDefault();closeMapSettings();return}
        if(mobileLayers){e.preventDefault();closeExplorer();return}
      }
      if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();setMoreOpen(false);setSearchOpen(true);input.current?.focus()}
    }
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',key)
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key)}
  },[moreOpen,searchOpen,mobileLayers,mapSettingsOpen,tab,topicLibrary,modal,article])
  useEffect(()=>{
    setMoreOpen(false)
    if(mobileLayout&&headerMore.current?.querySelector('.header-actions')?.contains(document.activeElement))moreTrigger.current?.focus({preventScroll:true})
    if(!mobileLayout&&document.activeElement===moreTrigger.current)headerMore.current?.querySelector<HTMLButtonElement>('.header-actions button:not(.mobile-only)')?.focus({preventScroll:true})
  },[mobileLayout,landscapeLayout])
  useEffect(()=>{
    if(!moreOpen)return
    const dismiss=(restoreFocus=false)=>{setMoreOpen(false);if(restoreFocus)moreTrigger.current?.focus({preventScroll:true})}
    const outside=(event:PointerEvent)=>{if(!headerMore.current?.contains(event.target as Node))dismiss()}
    const resize=()=>dismiss(!!headerMore.current?.contains(document.activeElement))
    document.addEventListener('pointerdown',outside);window.addEventListener('resize',resize)
    return()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',resize)}
  },[moreOpen])
  useEffect(()=>{
    if(!modal&&!article)return
    const previous=document.activeElement as HTMLElement
    const dialog=document.querySelector('.modal') as HTMLElement
    const controls=()=>Array.from(dialog.querySelectorAll<HTMLElement>('button,a,input,select,textarea,[tabindex="0"]')).filter(e=>!e.hasAttribute('disabled'))
    controls()[0]?.focus()
    const trap=(e:KeyboardEvent)=>{if(e.key!=='Tab')return;const c=controls();if(e.shiftKey&&document.activeElement===c[0]){e.preventDefault();c.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===c.at(-1)){e.preventDefault();c[0]?.focus()}}
    document.addEventListener('keydown',trap);return()=>{document.removeEventListener('keydown',trap);previous?.focus()}
  },[modal,article])
  useEffect(()=>{
    const restore=()=>{
      if(restoredHistoryHash.current===location.hash){restoredHistoryHash.current=null;return}
      restoredHistoryHash.current=null
      const legacy=normalizeLegacyReadingUrl()
      if(legacy){
        cancelSharedPlace();setActiveTopic(legacy.topic.id);setTab('topics');setTopicLibrary(false)
        setLayers(current=>topicLayers(current,legacy.topic));setReaderTopicId(legacy.topic.id);setReaderReturn(false);setStudyScreen('article')
        reportReading(legacy.topic.id,{sectionId:legacy.chapter||'introduction',offset:0,updatedAt:Date.now()});setReaderSession(value=>value+1)
        return
      }
      if(topicRoute(location.pathname)){
        const chapter=location.hash.slice(1)
        if(chapter&&readerTopicId){reportReading(readerTopicId,{sectionId:chapter,offset:0,updatedAt:Date.now()});setReaderSession(value=>value+1)}
        return
      }
      cancelSharedPlace();hashApplied.current='';setUrlHash(location.hash)
      if(atlas.current)restoreHash.current(atlas.current)
    }
    window.addEventListener('hashchange',restore)
    return()=>{sharedPlaceRequest.current++;pendingPickIdRequest.current++;window.removeEventListener('hashchange',restore)}
  },[readerTopicId])
  useEffect(()=>{if(studyScreen==='map'&&atlas.current&&location.hash&&hashApplied.current!==location.hash)applyHash(atlas.current)},[urlHash])
  useEffect(()=>{if(panelOpen&&selection&&!landscapeLayout)atlas.current?.reframe(selection)},[sheet,panelOpen,desktopExplorerCollapsed,attributionHeight,landscapeLayout])

  function cancelSharedPlace(){pendingMapView.current=null;setMapSettingsOpen(false);sharedPlaceRequest.current++;pendingPickIdRequest.current++;retrySharedPlace.current=null;setSharedPlaceError('')}
  function locateWhenReady(place:Selection){
    // On first entry there is no previous map view to animate from.
    const animate=!!atlas.current
    // The selected point can render while the base layers are still loading.
    // Start at its requested scale so the first visible frame is already local.
    if(!mapStarted&&place.card.mapZoom!==undefined&&selectionRepresentation(place)==='point'){
      setMapStartCamera({...camera,center:place.card.coordinates,zoom:place.card.mapZoom})
    }
    const locate=(handle:AtlasHandle)=>handle.locate(place,{animate})
    pendingMapView.current=locate
    requestAnimationFrame(()=>{
      if(atlas.current&&pendingMapView.current===locate){pendingMapView.current=null;locate(atlas.current)}
    })
  }
  function pushNavigation(){
    const map=atlas.current?.map,entry=navigation.current
    if(!entry)return
    const live=map?{...entry,camera:{center:map.getCenter().toArray() as [number,number],zoom:map.getZoom(),bearing:map.getBearing(),pitch:map.getPitch()}}:entry
    history.replaceState({...history.state,terraAtlasEntryId:history.state?.terraAtlasEntryId||newNavigationEntryId(),terraAtlasUrl:location.href,terraAtlasNavigation:live},'')
    history.pushState({...history.state,terraAtlasEntryId:newNavigationEntryId(),terraAtlasUrl:location.href,terraAtlasNavigation:live},'')
  }
  function retryMap(){
    if(monthly.error)monthly.retry()
    if(atlas.current)void atlas.current.retry().then(()=>retrySharedPlace.current?.())
    else{setRetry(v=>v+1);setStatus('loading')}
  }
  function enableFor(card:Knowledge){
    setLayers(l=>{
      if(card.category==='regions')return {...l,borders:true}
      if(card.category==='human'||topicOverlays.includes(card.category as TopicOverlay))return l
      return {...l,[card.category]:true}
    })
  }
  function pick(s:Selection,fly=true){if(mode==='route')setMode('explore');
    setStudyScreen('map');setReaderReturn(false)
    explorerReturn.current=null
    if(s.source==='languages')setThematic(current=>({...current,languageMode:'points'}))
    if(s.source==='language-areas')setThematic(current=>({...current,languageMode:'areas'}))
    cancelSharedPlace()
    const inTopic=!!topic&&tab!=='explore'
    const distribution=tab!=='explore'&&!topic&&topicOverlays.includes(s.card.category as TopicOverlay)?topicForSelection(distributionIds[s.card.category as TopicOverlay]):null
    if(distribution)startTopic(distribution)
    else if(selection?.card.id!==s.card.id){pushNavigation();if(inTopic&&selection)setMemberTrail(trail=>[...trail,selection].slice(-30))}
    if(inTopic||distribution){setTab('topics');setTopicLibrary(false);setExplorerOpen(true)}
    setSelection(s);setPanelOpen(true);setProbe(null);setMobileLayers(false);setSearchOpen(false);setQuery('');setCompareOpen(false);setSheet('half')
    if(!inTopic&&!distribution){enableFor(s.card);if(s.card.region)setView(s.card.region)}
    if(s.transport)setLayers(l=>({...l,[transportClasses[s.transport!.kind].layer]:true}))
    if(fly){
      const nearby=s.source==='cities'&&transportVisible
      locateWhenReady(nearby?{...s,card:{...s.card,mapZoom:8}}:s)
    }
  }
  function pickResult(result:Knowledge|GeoProperties|ReadingHit|CoordinateHit){
    if(result.id.startsWith('coordinate:')){
      const {coordinate}=result as CoordinateHit
      pushNavigation();cancelSharedPlace();setStudyScreen('map');setMode('explore')
      setSelection(null);setCompareOpen(false);setPanelOpen(false);setMobileLayers(false)
      setSearchOpen(false);setQuery('');setProbe({coordinates:coordinate})
      const target={...camera,center:coordinate,zoom:Math.max(6,camera.zoom)}
      if(atlas.current)atlas.current.reframe(null,target)
      else {setMapStartCamera(target);pendingMapView.current=handle=>handle.reframe(null,target)}
      return
    }
    if('topic' in result){
      const hit=result as ReadingHit
      setQuery('');openReading(hit.topic,hit.sectionId)
      return
    }
    if(result.id.startsWith('transport-')){
      const route=routeIndex.data?.find(r=>r.id===result.id)
      if(route)pick(transportSelection(route))
      return
    }
    if('summary' in result)pick({card:result as Knowledge})
    else{const p=result as GeoProperties;pick({card:matchCard(p)||dataCard(p,p.center||camera.center,sourceFor(p)),featureId:p.id,source:sourceFor(p),geographic:true})}
  }
  async function resolveSelection(id:string,featureId?:string):Promise<Selection|null>{
    if(id.startsWith('transport-'))return resolveTransport(id)
    const card=cardsById.get(id)
    if(card&&!featureId)return {card}
    const reference=monthly.data?.places.find(p=>p.id===id)
    if(reference&&!featureId)return {card:climateReference(reference)}
    if(id.startsWith('climate-place-')&&!featureId){
      const data=await readLocalJson<ClimateSeries>('data/learning-climate.json')
      const place=data.places.find(p=>p.id===id)
      return place?{card:climateReference(place)}:null
    }
    // The map owns the source-to-ID mapping and loads disabled layers on demand.
    const found=await atlas.current?.resolveFeature(featureId||id)
    if(!found)return card?{card}:null
    const {properties:p,source}=found
    return {card:card||matchCard(p)||dataCard(p,p.center||camera.center,source),featureId:p.id,source,geographic:true}
  }
  async function pickId(id:string){
    cancelSharedPlace()
    const request=pendingPickIdRequest.current
    try{
      const selected=await resolveSelection(id)
      if(request!==pendingPickIdRequest.current)return
      if(selected)pick(selected)
      else setToast('未找到这个地理对象，可重新搜索名称。')
    }catch{if(request===pendingPickIdRequest.current)setToast('资料暂未能加载，请重试')}
  }
  async function pickTransport(id:string,coordinates:[number,number]){
    cancelSharedPlace()
    const request=pendingPickIdRequest.current
    try{
      const result=await resolveTransport(id,coordinates)
      if(request!==pendingPickIdRequest.current)return
      if(result)pick(result,false)
      else setToast('未找到这条线路的资料。')
    }catch{if(request===pendingPickIdRequest.current)setToast('线路资料加载失败，请再点一次线路。')}
  }
  function showTransportNetwork(extent:'china'|'hexi',options:{recordHistory?:boolean;preserveFilters?:boolean}={}){
    if(options.recordHistory!==false)pushNavigation()
    cancelSharedPlace()
    setView('china');setStudyScreen('map');setReaderReturn(false);setActiveTopic(null);setTab('explore');setTopicLibrary(true);setMemberTrail([])
    setSelection(null);setProbe(null);setCompareOpen(false);setPanelOpen(false);setMobileLayers(false);setMode('explore')
    setLayers(l=>({...singleOverlay(l,null),cities:true,...(options.preserveFilters?{}:{highspeedRail:true,conventionalRail:true,expressways:true})}))
    void atlas.current?.showRelations([],{fit:false})
    const frame=(handle:AtlasHandle)=>{
      if(extent==='china')handle.focusView('china')
      else handle.reframe(null,{center:[100.44,38.92],zoom:mobileLayout?5.5:6.1})
    }
    pendingMapView.current=frame
    requestAnimationFrame(()=>{
      if(atlas.current&&pendingMapView.current===frame){pendingMapView.current=null;frame(atlas.current)}
    })
  }
  function focusMap(v:View){
    setStudyScreen('map');setReaderReturn(false)
    pushNavigation();cancelSharedPlace();setView(v);setMoreOpen(false);setSearchOpen(false)
    atlas.current?.focusView(v)
  }
  function goHome(){
    setStudyScreen('map');setReaderReturn(false)
    atlas.current?.clearMeasurement()
    pushNavigation();setMemberTrail([]);setTab('explore');setMobileLayers(false);setExplorerOpen(true);setExplorerPinned(false);setPanelOpen(false);setMode('explore');setPractice(null);setQuery('');setActiveCategory('all');setDiscoveryBatch(0);setSheet('half')
    cancelSharedPlace()
    history.replaceState(history.state,'',location.pathname+location.search);hashApplied.current='';setUrlHash('')
    setView('china');setSelection(null);setProbe(null);setCompareOpen(false);setActiveTopic(null);setTopicLibrary(true);setTopicScope('all');setTopicGroup('all');setTopicQuery('');setMoreOpen(false);setSearchOpen(false);setLayers(l=>singleOverlay(l,null));void atlas.current?.showRelations([],{fit:false})
    requestAnimationFrame(()=>atlas.current?.focusView('china'))
  }
  function toggleLayer(key:LayerKey){
    setLayers(l=>({...l,[key]:!l[key]}))
    if(selection?.transport&&transportClasses[selection.transport.kind].layer===key&&layers[key]){
      setSelection(null);setPanelOpen(false)
    }
  }
  function changeDisplay(next:MapDisplay){
    setDisplay(next)
    if(!next.terrain3d)setCamera(c=>({...c,pitch:0}))
  }
  function favorite(){
    if(!selection)return
    const id=selection.card.id
    setPlaceNames(names=>({...names,[id]:selection.card.name}))
    setFavorites(f=>favorites.includes(id)?f.filter(i=>i!==id):[...new Set([...f,id])]);setToast(favorites.includes(id)?'已移出收藏':'已收藏这个地方')
  }
  function saveView(){
    const map=atlas.current?.map
    const liveCamera=map?{center:map.getCenter().toArray() as [number,number],zoom:map.getZoom(),bearing:map.getBearing(),pitch:map.getPitch()}:camera
    const name=viewName.trim()||((view==='china'?'中国':'世界')+' · '+(selection?.card.name||topic?.title||camera.center[0].toFixed(1)+'° / '+camera.center[1].toFixed(1)+'°'))
    const next:SavedView={id:'view-'+newNavigationEntryId(),name,camera:{...liveCamera,pitch:display.terrain3d?liveCamera.pitch??0:0},layers,view,opacity,thematic,display,topicId:activeTopic,place:selection?.card.id,featureId:selection?.featureId,subtype:selection?.subtype,placeCoordinates:selection?.card.coordinates}
    let added=false
    const currentBooks=preferenceWriter.current().books
    setSavedViews(views=>{
      const result=addSavedView(views,currentBooks,next)
      added=result!==views
      return result
    })
    if(added)setViewName('')
    setToast(added?'当前视图已保存，可在收藏中找回':'已保存 40 个带批注或已编入册中的视图。请先移除一个不用的视图。')
  }
  async function restore(saved:SavedView,fromBook=false){
    if(!fromBook||!bookReview)pushNavigation()
    setMemberTrail([])
    cancelSharedPlace()
    const savedDisplay=validDisplay(saved.display)
    const restoredTopic=topicForSelection(saved.topicId,saved.place)
    setActiveTopic(restoredTopic?.id||null);setTopicLibrary(!restoredTopic);setTab(restoredTopic?'topics':'explore');setExplorerOpen(true)
    void atlas.current?.showRelations(restoredTopic?topicMapMembers(restoredTopic):[],{fit:false})
    setDisplay(savedDisplay);setLayers(topicLayers(saved.layers,restoredTopic));setView(saved.view);setOpacity(saved.opacity??.48);setThematic(saved.thematic||initial.thematic);setMobileLayers(false);setCompareOpen(false);setProbe(null)
    const request=pendingPickIdRequest.current
    const savedCamera={...saved.camera,pitch:savedDisplay.terrain3d?saved.camera.pitch??0:0}
    setSelection(null);setPanelOpen(true);setMode('explore');setPractice(null);setSheet('half')
    atlas.current?.reframe(null,savedCamera,savedDisplay)
    try{
      const selected=saved.place?await resolveSelection(saved.place,saved.featureId):null
      if(request!==pendingPickIdRequest.current)return
      const s=selected?{...selected,...(saved.subtype?{subtype:saved.subtype}:{}),...(saved.placeCoordinates?{card:{...selected.card,coordinates:restorePlaceCoordinates(selected.card,saved.placeCoordinates)}}:{})}:null
      setSelection(s);atlas.current?.reframe(s,savedCamera,savedDisplay)
      setToast(saved.place&&!s?'地图已恢复，但未找到保存的地点。':'已恢复保存的视图')
    }catch{if(request===pendingPickIdRequest.current)setToast('地图已恢复，地点资料加载失败；可再次打开这个视图重试。')}
  }

  function readBook(bookId:string,viewId:string){
    const view=savedViews.find(v=>v.id===viewId)
    if(!view)return
    setBookEditor(null)
    setBookReview({bookId,viewId,showNote:false})
    void restore(view,true)
  }
  function addCollection(){
    if(!collectionName.trim()){setToast('先为这组收藏起个名字。');return}
    setCollections(c=>[...c,{id:'collection-'+newNavigationEntryId(),name:collectionName.trim().slice(0,80),places:[...favorites]}]);setCollectionName('');setToast('已将当前收藏保存为主题集合')
  }
  function exportRecords(){
    persist()
    const saved=preferenceWriter.current()
    const blob=new Blob([JSON.stringify({format:'terra-atlas-records',version:2,exportedAt:new Date().toISOString(),preferences:saved},null,2)],{type:'application/json'})
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='山河图-探索记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setToast('探索记录已导出')
  }
  async function importRecords(file?:File){
    if(!file)return
    try{
      if(file.size>2_000_000)throw new Error('记录文件过大')
      const raw=JSON.parse(await file.text());if(raw.format!=='terra-atlas-records'||!raw.preferences)throw new Error('请使用山河图导出的记录文件')
      const p=parsePreferences(raw.preferences)
      const stored=preferenceWriter.importRecords(p)
      setStorageWarning(!stored)
      setReadingProgress(current=>mergeReadingProgress(current,preferenceWriter.current().readingProgress))
      setToast(stored?'已合并收藏、阅读进度与保存视图':storageMessage)
    }catch(e){setToast(e instanceof Error?e.message:'记录未能导入')}
    if(importInput.current)importInput.current.value=''
  }
  async function share(){
    if(studyScreen==='article'&&readerTopicId){
      const section=pendingPreferences.current.readingProgress[readerTopicId]?.sectionId
      const url=location.origin+topicPath(readerTopicId)+(section&&section!=='introduction'?'#'+section:'')
      try{await navigator.clipboard.writeText(url);setToast('阅读链接已复制')}catch{setToast('分享地址：'+url)}
      return
    }
    const center=atlas.current?.map.getCenter().toArray()||camera.center,zoom=atlas.current?.map.getZoom()??camera.zoom
    const bearing=atlas.current?.map.getBearing()??camera.bearing??0,pitch=display.terrain3d?(atlas.current?.map.getPitch()??camera.pitch??0):0
    const params=new URLSearchParams({lng:center[0].toFixed(4),lat:center[1].toFixed(4),z:zoom.toFixed(2),bearing:bearing.toFixed(2),pitch:pitch.toFixed(2),basemap:display.basemap,terrain3d:display.terrain3d?'1':'0',view,layers:Object.keys(layers).filter(k=>layers[k as LayerKey]).join(','),opacity:String(opacity),religion:thematic.religion,language:thematic.language,humanOpacity:String(thematic.opacity),climateMode:modes.climateMode,languageMode:modes.languageMode,languageId:modes.languageId})
    params.set('topic',activeTopic||'')
    if(selection){params.set('place',selection.card.id);params.set('plng',String(selection.card.coordinates[0]));params.set('plat',String(selection.card.coordinates[1]));if(selection.featureId){params.set('feature',selection.featureId);params.set('source',selection.source||'')}if(selection.subtype)params.set('subtype',selection.subtype)}
    const url=location.origin+homePath+'#'+params.toString()
    try{await navigator.clipboard.writeText(url);setToast('探索链接已复制')}catch{location.hash=params.toString();setToast('链接已写入地址栏，可直接复制网址')}
  }
  function applyHash(handle:AtlasHandle){
    if(!location.hash||hashApplied.current===location.hash)return
    // Restore settings once. Resolving a place must never replay those settings.
    const hash=location.hash,request=++sharedPlaceRequest.current
    pendingPickIdRequest.current++
    hashApplied.current=hash;retrySharedPlace.current=null;setSharedPlaceError('')
    const params=new URLSearchParams(location.hash.slice(1)),id=params.get('place')
    const network=params.get('network')
    if((network==='china'||network==='hexi')&&!id&&!params.has('layers')&&!params.has('lng')){
      showTransportNetwork(network,{recordHistory:false})
      return
    }
    const returning=history.state?.terraAtlasReadingMap?.hash===hash&&readerTopicId===history.state?.terraAtlasReadingMap?.topicId
    if(returning)history.replaceState({...history.state,terraAtlasReadingMap:undefined},'')
    else setReaderTopicId(null)
    setStudyScreen('map');setReaderReturn(returning)
    const coordinatesFor=(fallback:[number,number]):[number,number]=>{
      const lng=Number(params.get('plng')),lat=Number(params.get('plat'))
      return params.has('plng')&&params.has('plat')&&[lng,lat].every(Number.isFinite)&&Math.abs(lng)<=180&&Math.abs(lat)<=85?[lng,lat]:fallback
    }
    const hashDisplay=validDisplay({basemap:params.get('basemap'),terrain3d:params.get('terrain3d')==='1'})
    setDisplay(hashDisplay)
    const reference=monthly.data?.places.find(p=>p.id===id)
    const card=(id?cardsById.get(id):null)||(reference?climateReference(reference):null)
    const p=catalog.find(p=>p.id===id||p.id===params.get('feature'))
    let selected:Selection|null=null
    if(card){
      selected={card:{...card,coordinates:restorePlaceCoordinates(card,coordinatesFor(card.coordinates))},...(params.get('feature')?{featureId:params.get('feature')!,source:sourceForId(params.get('feature')!)}:{}),...(params.get('subtype')?{subtype:params.get('subtype')!}:{})}
    }else if(p)selected={card:matchCard(p)||dataCard(p,p.center||camera.center,sourceFor(p)),source:sourceFor(p),featureId:p.id,geographic:true}
    setSelection(selected);setMemberTrail([]);setPanelOpen(true);setProbe(null);setCompareOpen(false);setExplorerOpen(true);setSheet('half');setSearchOpen(false);setMobileLayers(false)
    const enabled=params.has('layers')?new Set((params.get('layers')||'').split(',')):null
    const hashLayers=enabled?Object.fromEntries(Object.keys(defaultLayers).map(k=>[k,enabled.has(k)])) as unknown as LayerState:initial.layers
    const restoredTopic=topicForSelection(params.has('topic')?params.get('topic'):legacyTopic(hashLayers),id)
    setActiveTopic(restoredTopic?.id||null);setTopicLibrary(!restoredTopic);setTab(!restoredTopic&&id?.startsWith('transport-')?'explore':'topics');setLayers(topicLayers(hashLayers,restoredTopic))
    void handle.showRelations(restoredTopic?topicMapMembers(restoredTopic):[],{fit:false})
    const alpha=Number(params.get('opacity'));if(params.has('opacity')&&alpha>=.15&&alpha<=.85)setOpacity(alpha)
    const humanAlpha=Number(params.get('humanOpacity'));setThematic(t=>validThematic({...t,religion:params.get('religion')||t.religion,language:params.get('language')||t.language,opacity:params.has('humanOpacity')&&humanAlpha>=.15&&humanAlpha<=.9?humanAlpha:t.opacity,...(params.has('climateMode')?{climateMode:params.get('climateMode')}:{}),...(params.has('languageMode')?{languageMode:params.get('languageMode')}:id?.startsWith('language-')&&!id.startsWith('language-area-')?{languageMode:'points'}:{}),...(params.has('languageId')?{languageId:params.get('languageId')}: {})}))
    const c:Camera={center:[Number(params.get('lng')),Number(params.get('lat'))],zoom:Number(params.get('z')),pitch:hashDisplay.terrain3d?Number(params.get('pitch')||0):0,...(params.has('bearing')?{bearing:Number(params.get('bearing'))}:{})}
    const hasCamera=params.has('lng')&&params.has('lat')&&params.has('z')&&validCamera(c)
    if(hasCamera){handle.reframe(selected,c,hashDisplay);setView(params.get('view')==='world'?'world':'china')}
    if(id&&!selected){
      const isCurrent=()=>sharedPlaceRequest.current===request&&location.hash===hash&&atlas.current===handle
      const resolve=async():Promise<Selection|null>=>{
        if(id.startsWith('transport-')){
          const selection=await resolveTransport(id)
          return selection?{...selection,card:{...selection.card,coordinates:coordinatesFor(selection.card.coordinates)}}:null
        }
        if(id.startsWith('climate-place-')){
          const series=await readLocalJson<ClimateSeries>('data/learning-climate.json')
          const place=series.places.find(p=>p.id===id)
          return place?{card:{...climateReference(place),coordinates:coordinatesFor(place.coordinates)}}:null
        }
        for(const featureId of new Set([id,params.get('feature')].filter((v):v is string=>!!v))){
          const found=await handle.resolveFeature(featureId)
          if(!isCurrent())return null
          if(found){
            const {properties:p,source}=found
            if(source==='climate'){
              const card=knowledge.find(k=>k.id===`climate-${String(p.family).toLowerCase()}`)
              if(card)return {card:{...card,coordinates:coordinatesFor(p.center||camera.center)},source,featureId:p.id,subtype:`${p.code} · ${p.name}`}
            }
            return {card:matchCard(p)||dataCard(p,p.center||camera.center,source),source,featureId:p.id,geographic:true}
          }
        }
        return null
      }
      const restorePlace=()=>{void resolve().then(s=>{
        if(!isCurrent())return
        retrySharedPlace.current=null
        if(!s){setSharedPlaceError('分享链接中的地点已不存在或无法识别，仍可继续探索地图。');return}
        setSharedPlaceError('');setSelection(s);setPanelOpen(true)
        // reframe preserves both a queued shared camera and a newer live view.
        handle.reframe(s)
      }).catch(()=>{if(isCurrent())setSharedPlaceError('分享地点的资料暂未能加载，可重试资料或搜索其他地点。')})}
      retrySharedPlace.current=restorePlace
      restorePlace()
    }
  }
  restoreHash.current=applyHash
  function ready(handle:AtlasHandle){
    atlas.current=handle;handle.map.on('movestart',event=>{if(event.originalEvent)pendingPickIdRequest.current++})
    if(studyScreen==='map'&&location.hash&&hashApplied.current!==location.hash)applyHash(handle)
    else{
      if(topic)void handle.showRelations(topicMapMembers(topic),{fit:false})
      const pending=pendingMapView.current
      if(pending){pendingMapView.current=null;pending(handle)}
      else if(selection)handle.reframe(selection,camera,display)
    }
  }
  function onCatalog(items:GeoProperties[]){setLoadedFeatures(items)}
  function openReading(t:Topic,sectionId?:string){
    if(sectionId){reportReading(t.id,{sectionId,offset:0,updatedAt:Date.now()});setReaderSession(value=>value+1)}
    if(activeTopic!==t.id)startTopic(t)
    else pushNavigation()
    cancelSharedPlace();setReaderTopicId(t.id);setStudyScreen('article');setReaderReturn(false);setMobileLayers(false);setSearchOpen(false);setMoreOpen(false);setMapSettingsOpen(false)
  }
  function returnToReading(){if(readerTopicId){
    pushNavigation();cancelSharedPlace();setStudyScreen('article');setReaderReturn(false)
    const source=history.state?.terraAtlasArticleSource
    if(source?.topicId===readerTopicId&&/^#[a-z][a-z0-9-]{0,79}$/.test(source.hash))history.replaceState(history.state,'',topicPath(readerTopicId)+source.hash)
    focusAfterRender(()=>{
      if(readingTrigger.current?.isConnected)return readingTrigger.current
      const reader=document.querySelector<HTMLElement>('.topic-reading-page:not([hidden])')
      const id=pendingPreferences.current.readingProgress[readerTopicId]?.sectionId
      const section=id&&reader?.querySelector<HTMLElement>('[data-reading-section="'+CSS.escape(id)+'"]')
      return (section&&(section.querySelector<HTMLElement>('h2:not([hidden]),h1')||section))||reader?.querySelector<HTMLElement>('h1')
    })
  }}
  function readingMap(id?:string,trigger?:HTMLElement){
    const card=id?cardsById.get(id):null
    if(id&&!card)return
    const source={topicId:readerTopicId,hash:location.hash}
    readingTrigger.current=trigger||(document.activeElement instanceof HTMLElement?document.activeElement:null)
    if(card){if(selection?.card.id===card.id)pushNavigation();pick({card})}
    else{
      pushNavigation();cancelSharedPlace();setStudyScreen('map')
      const legacy=history.state?.terraAtlasReadingMap
      if(legacy?.topicId===readerTopicId&&typeof legacy.hash==='string'){
        history.replaceState(history.state,'',homePath+legacy.hash);hashApplied.current='';setUrlHash(legacy.hash)
      }
    }
    history.replaceState({...history.state,terraAtlasArticleSource:source,...(card?{terraAtlasReadingMap:undefined}:{})},'')
    setTab('topics');setTopicLibrary(false);setMobileLayers(false);setPanelOpen(true);setReaderReturn(true)
  }
  function showMapScreen(){if(mode==='route')setMode('explore');pushNavigation();cancelSharedPlace();setPanelOpen(!!topic||!!selection);setStudyScreen('map');setReaderReturn(!!readerTopicId);setTopicLibrary(false);setTab(topic?'topics':'explore');setMobileLayers(false);setSearchOpen(false);setExplorerOpen(true)}
  function saveTopic(){if(readerTopicId)setSavedTopics(ids=>savedTopics.includes(readerTopicId)?ids.filter(id=>id!==readerTopicId):[...new Set([...ids,readerTopicId])])}
  function startTopic(t:Topic){
    setStudyScreen('map');setReaderReturn(false)
    explorerReturn.current=null
    pushNavigation();setMemberTrail([])
    cancelSharedPlace()
    setActiveTopic(t.id);setTopicLibrary(false);setTab('topics');if(!t.shared)setView(t.region);setSelection(null);setProbe(null);setCompareOpen(false);setMobileLayers(false);setExplorerOpen(true);setPanelOpen(true);setSheet('half');setMode('explore')
    setLayers(l=>topicLayers(l,t));setThematic(current=>({...current,religion:'largest',language:'all',languageId:'all',...(t.id==='map-language'?{languageMode:'overview' as const}:{})}));setLanguageQuery('')
    requestAnimationFrame(()=>void atlas.current?.showRelations(topicMapMembers(t),{fit:t.kind!=='distribution'}))
  }
  function topicOverview(){setStudyScreen('map');setReaderReturn(false);pushNavigation();setMemberTrail([]);cancelSharedPlace();setSelection(null);setProbe(null);setCompareOpen(false);setTopicLibrary(false);setMobileLayers(false);setPanelOpen(true);setSheet('half');if(topic)requestAnimationFrame(()=>void atlas.current?.showRelations(topicMapMembers(topic),{fit:topic.kind!=='distribution'}))}
  function focusAfterRender(target:()=>HTMLElement|null|undefined){
    const previous=document.activeElement
    requestAnimationFrame(()=>{
      if(document.activeElement!==previous&&document.activeElement!==document.body)return
      target()?.focus({preventScroll:true})
    })
  }
  function closeMapSettings(){
    setMapSettingsOpen(false)
    focusAfterRender(()=>document.querySelector<HTMLElement>('.map-tools')?.inert?document.querySelector<HTMLButtonElement>('.mobile-reading-sheet .mobile-sheet-handle'):layerTrigger.current)
  }
  function openMapSettings(){if(mode==='route')setMode('explore');
    setStudyScreen('map');setReaderReturn(!!readerTopicId)
    setMapSettingsOpen(true)
    focusAfterRender(()=>layerPanelRef.current?.querySelector<HTMLButtonElement>('[aria-label="关闭图层面板"]'))
  }
  function showExplorerTab(next:'saved'){if(mode==='route')setMode('explore');
    setStudyScreen('map');setReaderReturn(false)
    if(mobileLayout&&!mobileLayers){
      const scroll=topicScrollRef.current,box=scroll?.getBoundingClientRect()
      const nav=scroll?.querySelector<HTMLElement>('.topic-sticky-nav')
      const edge=box&&nav&&getComputedStyle(nav).position==='sticky'?Math.max(4,nav.getBoundingClientRect().bottom-box.top+4):4
      const blocks=Array.from(scroll?.querySelectorAll<HTMLElement>('p,h2,h3,h4,li,figure')||[])
      const block=box?blocks.findIndex(element=>{const rect=element.getBoundingClientRect();return rect.height>0&&rect.bottom>box.top+edge&&rect.top<box.bottom}):-1
      const rect=blocks[block]?.getBoundingClientRect()
      explorerReturn.current={tab,library:topicLibrary,focus:document.activeElement instanceof HTMLElement?document.activeElement:null,scroll:scroll?.scrollTop||0,width:scroll?.clientWidth||0,block,offset:rect&&box?rect.top-box.top-edge:0,height:rect?.height||0}
    }
    cancelSharedPlace();setTab(next);setMobileLayers(true);setExplorerOpen(true);if(!mobileLayout)setExplorerPinned(true)
    if(mobileLayout)focusAfterRender(()=>topicPanelRef.current?.querySelector<HTMLButtonElement>('.panel-tabs>button[aria-pressed="true"]'))
  }
  function closeExplorer(){
    const previous=explorerReturn.current;explorerReturn.current=null
    const dismissalFocus=document.activeElement
    setMobileLayers(false)
    if(previous){setTab(previous.tab);setTopicLibrary(previous.library)}
    else if(topic&&tab==='topics')setPanelOpen(false)
    requestAnimationFrame(()=>{
      const scroll=topicScrollRef.current
      if(previous?.tab==='topics'&&!previous.library&&scroll){
        scroll.scrollTop=previous.scroll
        if(scroll.clientWidth!==previous.width&&previous.block>=0){
          const block=scroll.querySelectorAll<HTMLElement>('p,h2,h3,h4,li,figure')[previous.block]
          const box=scroll.getBoundingClientRect(),nav=scroll.querySelector<HTMLElement>('.topic-sticky-nav')
          const edge=nav&&getComputedStyle(nav).position==='sticky'?Math.max(4,nav.getBoundingClientRect().bottom-box.top+4):4
          if(block){const rect=block.getBoundingClientRect();scroll.scrollTop+=rect.top-box.top-edge-(previous.offset<0&&previous.height?previous.offset/previous.height*rect.height:previous.offset)}
        }
      }
      if(document.activeElement!==dismissalFocus&&document.activeElement!==document.body)return
      const candidates=[previous?.focus,topicPanelRef.current?.querySelector<HTMLButtonElement>('.mobile-sheet-handle'),topicPanelRef.current?.querySelector<HTMLButtonElement>('.panel-tabs>button[aria-pressed="true"]'),topicTrigger.current,layerTrigger.current]
      candidates.find(element=>element!==document.body&&element?.isConnected&&element.getClientRects().length&&getComputedStyle(element).visibility!=='hidden'&&!element.closest('[inert]'))?.focus({preventScroll:true})
    })
  }
  function headerAction(action:()=>void){setMoreOpen(false);if(mobileLayout)moreTrigger.current?.focus({preventScroll:true});action()}
  function showMapTopicLibrary(){if(mode==='route')setMode('explore');
    if(studyScreen!=='map'||!topicLibrary||tab!=='topics')pushNavigation()
    cancelSharedPlace();explorerReturn.current=null
    setStudyScreen('map');setReaderReturn(false);setTopicLibrary(true);setTab('topics')
    setPanelOpen(false);setCompareOpen(false);setProbe(null);setMapSettingsOpen(false)
    setSearchOpen(false);setExplorerOpen(true);setMobileLayers(true)
    focusAfterRender(()=>topicPanelRef.current?.querySelector<HTMLButtonElement>('.panel-tabs>button[aria-pressed="true"]'))
  }
  function showTopicLibrary(){if(mode==='route')setMode('explore');setStudyScreen('library');setReaderReturn(false);if(!mobileLayout&&explorerBusy)setExplorerPinned(true);explorerReturn.current=null;if(studyScreen!=='library'||!topicLibrary||tab!=='topics')pushNavigation();cancelSharedPlace();setTopicLibrary(true);setTab('topics');if(topic)setPanelOpen(true);setExplorerOpen(true);setMobileLayers(true);if(mobileLayout)focusAfterRender(()=>topicPanelRef.current?.querySelector<HTMLButtonElement>('.panel-tabs>button[aria-pressed="true"]'))}
  function showDiscoveries(){if(mode==='route')setMode('explore');
    setStudyScreen('map');setReaderReturn(false)
    if(tab!=='explore')pushNavigation()
    explorerReturn.current=null;cancelSharedPlace();setTab('explore');setPanelOpen(false);setExplorerOpen(true);setMobileLayers(true);setProbe(null);setCompareOpen(false);setSearchOpen(false)
    requestAnimationFrame(()=>{if(topicScrollRef.current)topicScrollRef.current.scrollTop=0})
    if(mobileLayout)focusAfterRender(()=>topicPanelRef.current?.querySelector<HTMLButtonElement>('.panel-tabs>button[aria-pressed="true"]'))
  }
  function resumeTopic(){setStudyScreen('map');setReaderReturn(false);explorerReturn.current=null;cancelSharedPlace();setTab('topics');setTopicLibrary(false);setPanelOpen(true);setExplorerOpen(true);setMobileLayers(false);setProbe(null);setCompareOpen(false);setSheet(value=>value==='peek'?'half':value);if(mobileLayout)focusAfterRender(()=>topicPanelRef.current?.querySelector<HTMLButtonElement>('.mobile-sheet-handle'))}
  function previousMember(){
    const previous=memberTrail.at(-1);if(!previous)return
    pushNavigation();cancelSharedPlace();setMemberTrail(trail=>trail.slice(0,-1));setSelection(previous);setPanelOpen(true);setProbe(null);setCompareOpen(false);setSheet('half')
    requestAnimationFrame(()=>atlas.current?.locate(previous))
  }
  function showTopicMap(){cancelSharedPlace();changeSheet('peek');requestAnimationFrame(()=>{if(selection)atlas.current?.locate(selection);else if(topic)void atlas.current?.showRelations(topicMapMembers(topic),{fit:topic.kind!=='distribution'})})}
  function exitTopic(){pushNavigation();setMemberTrail([]);cancelSharedPlace();setActiveTopic(null);setTopicLibrary(true);setSelection(null);setProbe(null);setCompareOpen(false);setLayers(l=>singleOverlay(l,null));void atlas.current?.showRelations([],{fit:false});setTab('explore');setMobileLayers(false)}
  function relations(ids:string[]){
    cancelSharedPlace()
    const cards=ids.map(id=>cardsById.get(id)).filter((k):k is Knowledge=>!!k)
    const actual=cards.filter(k=>!['climate','population','religion','language','human'].includes(k.category))
    setLayers(l=>({...l,terrain:true,borders:true,...Object.fromEntries(actual.filter(k=>['mountains','rivers','lakes'].includes(k.category)).map(k=>[k.category,true]))}))
    void atlas.current?.showRelations(actual.map(k=>k.id));setToast('已突出相关地点，观察它们的位置与相互关系')
  }
  function openCompare(id?:string){if(mode==='route')setMode('explore');
    setStudyScreen('map');setReaderReturn(!!readerTopicId)
    cancelSharedPlace()
    if(!compareOpen)compareReturnPanel.current=panelOpen
    if(id&&selection?.card.id===id)setCompareSelections(previous=>[selection,...previous.filter(place=>place.card.id!==id)].slice(0,20))
    setCompareIds(ids=>id?[id,ids.find(other=>other&&other!==id)||'']:ids.length===2?ids:['',''])
    setCompareMapVisible(false);setCompareOpen(true);setPanelOpen(false);setProbe(null);setMobileLayers(false)
  }
  function probeClimate(code:string,coordinates:[number,number]){
    const group=knowledge.find(k=>k.id==='climate-'+code[0].toLowerCase()),legend=climateLegend.find(c=>c.code===code)
    if(group)pick({card:{...group,coordinates},subtype:code+' · '+(legend?.name||'')},false)
  }
  function startPractice(){
    setStudyScreen('map');setReaderReturn(!!readerTopicId)
    cancelSharedPlace()
    const pool=favorites.map(id=>cardsById.get(id)).filter((k):k is Knowledge=>!!k)
    const cards=(pool.length?pool:suggestions).slice(0,5)
    if(!cards.length)return
    setPractice({ids:cards.map(k=>k.id),index:0,revealed:false});setSelection(null);setPanelOpen(false);setMobileLayers(false);setToast('先想一想，再展开解释；可以随时继续探索')
  }
  const practiceCard=practice?knowledge.find(k=>k.id===practice.ids[practice.index]):null
  const topicReaderOpen=!!topic&&tab==='topics'&&!topicLibrary&&panelOpen&&!compareOpen&&!probe&&!mobileLayers
  const standaloneReaderOpen=!!selection&&panelOpen&&(!topic||tab==='explore')&&!compareOpen&&!probe&&!mobileLayers
  const readingSheetOpen=topicReaderOpen||standaloneReaderOpen
  const fullReader=mobileLayout&&readingSheetOpen&&sheet==='full'&&!mapSettingsOpen
  const sidePanel=mapSettingsOpen?'library':readingSheetOpen?sheet:mobileLayers?'library':undefined
  useReadingPosition(topicScrollRef,topicReaderOpen?`${topic!.id}:${selection?.card.id||'overview'}:${selection?.subtype||''}`:null)
  useEffect(()=>{
    if(!landscapeLayout||fullReader)return
    const frame=requestAnimationFrame(()=>atlas.current?.resize())
    return()=>cancelAnimationFrame(frame)
  },[landscapeLayout,fullReader,sidePanel])
  useEffect(()=>{
    const elements=Array.from(document.querySelectorAll<HTMLElement>('.map-stage .maplibregl-map,.map-tools,.map-legend,.topic-launch'))
    const mapCovered=fullReader||(mobileLayout&&compareOpen&&!compareMapVisible)
    const moveFocus=mapCovered&&elements.some(element=>element.contains(document.activeElement))
    if(moveFocus)document.querySelector<HTMLButtonElement>(compareOpen?'.compare-panel .knowledge-top button':'.mobile-reading-sheet .mobile-sheet-handle')?.focus({preventScroll:true})
    for(const element of elements)element.inert=mapCovered
    return()=>{for(const element of elements)element.inert=false}
  },[fullReader,mobileLayout,compareOpen,compareMapVisible])
  useEffect(()=>{
    const elements=Array.from(document.querySelectorAll<HTMLElement>('.map-stage>.knowledge-panel,.map-stage>.compare-panel,.map-stage>.probe-panel,.map-stage>.practice-panel,.map-stage>.measurement-panel'))
    for(const element of elements)element.inert=mobileLayout&&(mobileLayers||mapSettingsOpen)
    return()=>{for(const element of elements)element.inert=false}
  },[mobileLayout,mobileLayers,mapSettingsOpen,selection,compareOpen,probe,practice,mode])
  const detail=selection&&panelOpen&&!compareOpen&&!probe?<Suspense fallback={<aside className={`knowledge-panel panel sheet-${sheet}${topic&&tab!=='explore'?' embedded':' mobile-reading-sheet'}`} aria-busy="true"><p role="status">正在打开地点资料…</p></aside>}><KnowledgePanel embedded={!!topic&&tab!=='explore'} selection={selection} note={notes[selection.card.id]||''} onNote={text=>setNotes(previous=>{
    const next={...previous}
    if(text)next[selection.card.id]=text
    else delete next[selection.card.id]
    return next
  })} favorite={favorites.includes(selection.card.id)} countryId={countryFor(selection)} sheet={sheet} onSheet={changeSheet} onClose={()=>topic&&tab!=='explore'?topicOverview():setPanelOpen(false)} onFavorite={favorite} onLocate={()=>{if(mobileLayout)changeSheet('peek');requestAnimationFrame(()=>atlas.current?.locate(selection))}} onShare={()=>void share()} onFindClimate={setFinder} onCompare={()=>openCompare(selection.card.id)} onPick={pickId} onRelations={relations} layers={layers} onObserve={({layer,camera:target})=>{
      pushNavigation();cancelSharedPlace()
      if(layer)setLayers(current=>({...current,[layer]:true}))
      if(mobileLayout)changeSheet('peek')
      requestAnimationFrame(()=>atlas.current?.reframe(null,target,display))
    }} onClimate={setArticle} onReadTopic={id=>{const entry=topicForSelection(id);if(entry)openReading(entry)}}/></Suspense>:null

  const renderLayerRow=(key:LayerKey)=>{const layer=layerInfo[key],Icon=layer.icon;return <label key={key} className={['layer-row',layers[key]?'enabled':''].join(' ')}><span className={'layer-icon '+key}><Icon size={18} strokeWidth={1.6}/></span><span className="layer-copy"><strong>{layer.name}</strong><small>{layer.description}</small></span><input type="checkbox" aria-label={layer.label+'图层'} checked={layers[key]} onChange={()=>toggleLayer(key)}/><span className="toggle"/></label>}

  const recentReading=Object.entries(readingProgress).sort((a,b)=>b[1].updatedAt-a[1].updatedAt).map(([id])=>topicForSelection(id)).find(Boolean)
  const topicControls=<div className="topic-map-controls">
    {layers.climate&&<div className="thematic-control"><label>气候展示<select aria-label="气候展示方式" value={modes.climateMode} onChange={event=>setThematic(value=>({...value,climateMode:event.target.value as 'groups'|'types'}))}><option value="groups">A–E 五大类</option><option value="types">详细气候类型</option></select></label></div>}
{layers.climate&&<div className="opacity-control"><label htmlFor="climate-opacity">气候透明度 <span>{Math.round(opacity*100)}%</span></label><input id="climate-opacity" type="range" min=".15" max=".85" step=".05" value={opacity} onChange={e=>setOpacity(Number(e.target.value))}/><button className="text-button" onClick={()=>setModal('climate')}>查看 30 类气候图例 <ArrowRight size={13}/></button></div>}

            {layers.religion&&<div className="thematic-control"><label>宗教着色<select aria-label="宗教着色指标" value={thematic.religion} onChange={e=>setThematic(t=>({...t,religion:e.target.value}))}><option value="largest">已报告比例最高的类别</option>{human.data?.religion.categories.map(c=><option key={c.id} value={c.id}>{c.name} · 已报告比例</option>)}</select></label><p className="data-caption">各条目时期和口径不同；国家着色不能代表其内部所有地区或居民。</p></div>}
            {layers.language&&<div className="thematic-control">
              <label>语言展示<select aria-label="语言展示方式" value={modes.languageMode} onChange={e=>{setThematic(t=>({...t,languageMode:e.target.value as ThematicState['languageMode'],...((t.languageMode==='overview'||e.target.value==='overview')?{language:'all',languageId:'all'}:{})}));setLanguageQuery('')}}><option value="overview">国家主要通用语言</option><option value="areas">地方语言与方言区域</option><option value="families">语系概览</option><option value="points">语言参考点</option></select></label>
              {modes.languageMode==='overview'?<>
                <label>语言筛选<select aria-label="国家通用语言筛选" value={modes.languageId} onChange={e=>setThematic(t=>({...t,languageId:e.target.value}))}><option value="all">全部主要通用语言</option>{majorLanguages.filter(category=>languageOverview.countries.some(country=>country.displayId===category.id)).map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
                <p className="data-caption">国家尺度的通用语言概览；汉语统一显示。多语国家点开可查看其他语言；地方语言与方言可切换查看。</p>
              </>:<>
                <label>语系筛选<select aria-label="语言语系筛选" value={thematic.language} onChange={e=>{setThematic(t=>({...t,language:e.target.value,languageId:'all'}));setLanguageQuery('')}}><option value="all">全部语系与分类</option>{languageFamilies.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
                {modes.languageMode!=='points'&&<>
                  <label>查找语言<input aria-label="查找区域语言" placeholder="中文、英文名称或编号" value={languageQuery} onChange={event=>setLanguageQuery(event.target.value)}/></label>
                  <label>具体语言<select aria-label="区域语言筛选" value={modes.languageId} onChange={event=>setThematic(value=>({...value,languageId:event.target.value}))}><option value="all">全部语言区域</option>{languageOptions.map(language=><option key={language.id} value={language.id}>{language.name}</option>)}</select></label>
                  <p className="data-caption">{languageMeta.error||'2007图集参考范围；汉语方言按同色合并。范围可重叠，部分地区未覆盖。'}</p>{languageMeta.error&&<button onClick={languageMeta.retry}>重试语言目录</button>}
                </>}
                <p className="data-caption">{modes.languageMode==='points'?'Glottolog参考点表示语种记录位置，点密度不表示人数。':'点击区域查看具体语言、方言与来源；颜色不表示人数或官方地位。'}</p>
              </>}
              <button className="text-button" onClick={()=>{setThematic(value=>({...value,language:'all',languageId:'all'}));setLanguageQuery('')}}>显示全部语言</button>
            </div>}
            {(layers.population||layers.religion||layers.language&&modes.languageMode!=='points')&&<div className="opacity-control"><label htmlFor="human-opacity">色层透明度 <span>{Math.round(thematic.opacity*100)}%</span></label><input id="human-opacity" type="range" min=".15" max=".9" step=".05" value={thematic.opacity} onChange={e=>setThematic(t=>({...t,opacity:Number(e.target.value)}))}/></div>}
    {topicPresentation.caseNote&&<p className="topic-presentation-note">{topicPresentation.caseNote}</p>}

  </div>

  const discoveries=<section className="nearby-exploration" aria-label="附近探索">
    <div className="nearby-heading"><h2><Compass size={16}/>{selection?'接着探索':'从附近开始'}</h2><button disabled={!list.length}  aria-label="随机探索一个地方" onClick={()=>{const pool=list.filter(k=>k.id!==selection?.card.id);if(pool.length)pick({card:pool[Math.floor(Math.random()*pool.length)]})}}><Shuffle size={14}/>随机去一处</button></div>
    <p>移动地图，优先发现附近有讲解的地方。</p>
    <div className="suggestions">{suggestions.slice(0,3).map(k=><button key={k.id} onClick={()=>pick({card:k})}><span className="suggestion-dot" style={{background:categoryInfo[k.category].color}}/><span><strong>{k.name}</strong><small>{categoryInfo[k.category].name} · {k.location.split('。')[0].slice(0,26)}</small></span><ArrowRight size={14}/></button>)}</div>
    <div className="discovery-actions"><button onClick={()=>{setDiscoveryBatch(batch=>batch+1);requestAnimationFrame(()=>topicScrollRef.current?.querySelector('.discovery-panel .suggestions>button')?.scrollIntoView({block:'nearest'}))}} disabled={list.filter(k=>k.id!==selection?.card.id).length<=3}><Shuffle size={14}/>换一批</button><span aria-live="polite">{list.length?`当前范围共 ${list.length} 处精选内容`:'当前范围暂无这类内容，可换个分类或查看全球。'}</span></div>
    <details className="nearby-filters"><summary>筛选附近内容 · {activeCategory==='all'?'全部':categoryInfo[activeCategory].name}</summary><div className="category-filter">{(['all','mountains','terrain','rivers','lakes','regions','human','population','religion','language'] as const).map(c=><button aria-pressed={activeCategory===c} key={c} onClick={()=>{setActiveCategory(c);setDiscoveryBatch(0)}}>{c==='all'?'全部':categoryInfo[c].name}</button>)}</div></details>
    <DiscoveryQuestions bounds={bounds} center={camera.center} appearance={resolvedAppearance} onExplore={target=>{
      exitTopic();setPanelOpen(false);setMode('explore');setLayers(l=>({...l,rivers:true,lakes:true}))
      atlas.current?.reframe(null,target,display)
    }}/>
  </section>

  const mapStatus=(status==='loading'||error||sharedPlaceError)&&<div className={'map-status panel '+(error||sharedPlaceError?'error':'')} role="status">{status==='loading'?<><span className="loading-dot"/>正在打开地图…</>:error?<><Info size={16}/><span>{status}</span><button onClick={retryMap}>重试</button></>:<><Info size={16}/><span>{sharedPlaceError}</span>{retrySharedPlace.current&&<button onClick={retryMap}>重试</button>}<button aria-label="关闭分享提示" onClick={()=>setSharedPlaceError('')}>关闭</button></>}</div>

  const renderTopicPanel=(library:boolean)=><TopicPanel readingProgress={readingProgress} mapMode={studyScreen==='map'} scope={topicScope} query={topicQuery} topic={topic} library={library} group={topicGroup} selection={panelOpen&&!compareOpen&&!probe?selection:null} controls={topicControls} learningTools={topic&&['earth-seasons','earth-map-reading'].includes(topic.id)?<Suspense fallback={<p role="status">正在加载观察工具…</p>}><EarthLab topicId={topic.id}/></Suspense>:null} detail={detail} onScope={setTopicScope} onQuery={setTopicQuery} onGroup={setTopicGroup} onStart={startTopic} onRead={openReading} onLibrary={showMapTopicLibrary} onBack={previousMember} canGoBack={memberTrail.length>0} onShowMap={showTopicMap} onExit={exitTopic} onPick={pickId} onOverview={topicOverview} onSave={saveView} onShare={()=>void share()} sheet={sheet} onSheet={changeSheet}/>
  return <div className="app" data-study-screen={studyScreen} style={{'--map-attribution-height':`${attributionHeight}px`} as CSSProperties} data-map-status={status} data-detail-status={onlineStatus.detail} data-terrain-status={onlineStatus.terrain}>
    <header className="header" onClickCapture={()=>{if(bookReview)setBookReview(null)}}>
      <button className="brand" onClick={goHome} aria-label="山河图首页"><span className="brand-mark"><Mountain size={25} strokeWidth={1.4}/><span/></span><span><strong>山河图</strong><small>TERRA ATLAS</small></span></button>
      <nav className="study-navigation" aria-label="浏览方式"><button aria-current={studyScreen==='map'?'page':undefined} onClick={showMapScreen}>看地图</button><a href={topicsPath} aria-current={studyScreen!=='map'?'page':undefined} onClick={event=>followTopicLink(event,showTopicLibrary)}>学主题</a></nav>
      <div className="map-view-actions" role="group" aria-label="地图定位"><button onClick={()=>focusMap('china')} title="将地图定位到中国"><MapPin size={14}/>定位中国</button><button onClick={()=>focusMap('world')} title="查看全球地图"><Globe2 size={14}/>全球视野</button></div>
      <div className={`search-box ${mobileLayout&&searchOpen?'mobile-search-open':''}`} ref={searchBox} onBlur={event=>{if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget))setSearchOpen(false)}}><Search size={18}/><input ref={input} role="combobox" aria-autocomplete="list" aria-expanded={searchOpen&&!!query.trim()} aria-controls={searchOpen&&query.trim()?"place-search-results":undefined} aria-activedescendant={searchOpen&&query.trim()&&allResults[searchIndex]?`place-result-${searchIndex}`:undefined} aria-label="搜索地理对象" placeholder={mobileLayout&&!searchOpen?'搜索':'搜索地点、线路、专题或坐标…'} value={query} onFocus={()=>{setSearchOpen(true);setMoreOpen(false)}} onChange={e=>{setQuery(e.target.value);setSearchOpen(true);setMoreOpen(false);setSearchIndex(0)}} onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(e.key==='ArrowDown'){e.preventDefault();setSearchIndex(i=>Math.max(0,Math.min(i+1,allResults.length-1)))}if(e.key==='ArrowUp'){e.preventDefault();setSearchIndex(i=>Math.max(0,i-1))}if(e.key==='Enter'&&allResults[searchIndex])pickResult(allResults[searchIndex])}}/>{query?<button className="icon-button search-clear" aria-label="清空搜索" onClick={()=>{setQuery('');input.current?.focus()}}><X size={16}/></button>:<kbd>⌘ K</kbd>}{mobileLayout&&searchOpen&&<button className="icon-button search-close" aria-label="关闭搜索" onClick={()=>{setSearchOpen(false);moreTrigger.current?.focus({preventScroll:true})}}><ChevronLeft size={20}/></button>}
        {searchOpen&&query.trim()&&<div className="search-results" id="place-search-results" role="listbox" aria-label="搜索结果">{allResults.length?allResults.map((r,i)=><button key={r.id} id={`place-result-${i}`} role="option" aria-selected={searchIndex===i} tabIndex={-1} onMouseDown={event=>event.preventDefault()} className={searchIndex===i?'focused':''} onClick={()=>pickResult(r)}><SearchResultLabel result={r}/><ArrowRight size={15}/></button>):(!gazetteer.data&&!gazetteer.error||!routeIndex.data&&!routeIndex.error)?<div className="empty-result" role="status">正在读取搜索索引…</div>:<div className="empty-result"><Search size={22}/><strong>没有找到“{query}”</strong><span>试试中文、英文名称或主题，如“昆仑山”“人口”“Alps”。</span></div>}{gazetteer.error&&<button type="button" onClick={gazetteer.retry}>重试地名索引</button>}{routeIndex.error&&<button type="button" className="text-button" onClick={routeIndex.retry}>重试线路索引</button>}<div className="search-foot">↑ ↓ 选择，Enter 打开 · 坐标可输入经度、纬度</div></div>}
      </div>
      <div className="header-more-wrap" ref={headerMore} onBlur={event=>{
        // A breakpoint can hide the focused control before the layout effect runs.
        if(event.target instanceof HTMLElement&&!event.target.getClientRects().length){
          const replacement=matchMedia(mobileLayoutQuery).matches?moreTrigger.current:headerMore.current?.querySelector<HTMLButtonElement>('.header-actions button:not(.mobile-only)')
          replacement?.focus({preventScroll:true});setMoreOpen(false);return
        }
        if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget))setMoreOpen(false)
      }}>
        <button ref={moreTrigger} className="icon-button header-more" aria-label="更多操作" aria-expanded={moreOpen} aria-controls="header-actions" onClick={()=>{setMoreOpen(open=>!open);setSearchOpen(false)}}><MoreHorizontal size={22}/></button>
        <div id="header-actions" className={`header-actions ${moreOpen?'mobile-open':''}`}><button className="icon-button mobile-only" aria-label="定位中国" onClick={()=>focusMap('china')}><MapPin size={17}/><span>定位中国</span></button><button className="icon-button mobile-only" aria-label="全球视野" onClick={()=>focusMap('world')}><Globe2 size={17}/><span>全球视野</span></button><button className="icon-button compare-launch" aria-label="打开两地对比" onClick={()=>headerAction(()=>openCompare())}><ArrowLeftRight size={19}/><span className="header-action-label">两地对比</span></button><button className="icon-button" aria-label="打开收藏" onClick={()=>headerAction(()=>showExplorerTab('saved'))}><Bookmark size={19}/><span className="header-action-label">我的收藏</span></button><button className="icon-button" aria-label="分享当前地图" onClick={()=>headerAction(()=>void share())}><Share2 size={19}/><span className="header-action-label">分享当前地图</span></button><button className="icon-button" aria-label="资料与关于" onClick={()=>headerAction(()=>setModal('sources'))}><Info size={19}/><span className="header-action-label">资料与关于</span></button><label className="appearance-control"><span>外观</span><select aria-label="外观模式" value={appearance} onChange={event=>setAppearance(event.target.value as typeof appearance)}><option value="system">跟随系统</option><option value="light">日间</option><option value="dark">夜间</option></select></label></div>
      </div>
    </header>
    <main data-book-review={!!bookPage||undefined} inert={studyScreen!=='map'} className="map-stage" data-route-open={routeOpen||undefined} data-reading-sheet={readingSheetOpen&&!mapSettingsOpen?sheet:undefined} data-side-panel={sidePanel} data-map-settings={mapSettingsOpen||undefined}>
      <Suspense fallback={null}>{mapStarted&&<AtlasMap appearance={resolvedAppearance} key={retry} topic={topic} layers={layers} opacity={opacity} camera={mapStartCamera} selection={selection} selectedTransportId={selection?.transport?.id} onTransportSelect={pickTransport} thematic={thematic} display={display} onOnlineStatus={setOnlineStatus} onBasinStatus={setBasinStatus} mode={mode} onSelect={s=>pick(s,false)} onCamera={next=>setCamera(previous=>
        Math.abs(previous.center[0]-next.center[0])<1e-8&&Math.abs(previous.center[1]-next.center[1])<1e-8&&
        previous.zoom===next.zoom&&(previous.bearing??0)===(next.bearing??0)&&(previous.pitch??0)===(next.pitch??0)?previous:next)} onReady={ready} onStatus={setStatus} onCatalog={onCatalog} onVisible={setBounds} onProbe={p=>{cancelSharedPlace();setProbe(p);setPanelOpen(false);setCompareOpen(false);setMobileLayers(false)}} onMeasurement={setMeasurement}/>}</Suspense>
      <div className="map-vignette"/>
      {routeStarted&&<Suspense fallback={routeOpen?<div className="map-status" role="status">正在打开路线编辑器…</div>:null}>
        <RoutePlanner appearance={resolvedAppearance} host={atlas.current?.map??null} open={routeOpen} onCollapse={collapseRoute}/>
      </Suspense>}
      <aside id="explorer-panel" ref={topicPanelRef} inert={mobileLayout&&mapSettingsOpen} className={['explorer','panel',mobileLayers?'mobile-open':'',topicReaderOpen?'topic-active mobile-reading-sheet sheet-'+sheet:'',desktopExplorerCollapsed?'desktop-collapsed':''].join(' ')} aria-label="探索与主题">
        {topicReaderOpen&&<MobileSheetHandle sheet={sheet} title={selection?.card.name||topic!.title} panelRef={topicPanelRef} scrollRef={topicScrollRef} onSheet={changeSheet} contentId="topic-reading-content"/>}
        <div className="panel-tabs"><button aria-pressed={tab==='explore'} onClick={showDiscoveries}><Compass size={14}/>随便看看</button><button aria-pressed={tab==='topics'} onClick={showMapTopicLibrary}><BookOpen size={14}/>主题地图</button><button aria-pressed={tab==='saved'} onClick={()=>showExplorerTab('saved')}><Bookmark size={14}/>收藏{favorites.length>0&&<sup>{favorites.length}</sup>}</button><button className="mobile-only icon-button" aria-label="关闭探索面板" onClick={closeExplorer}><X size={17}/></button><button className="desktop-only pin-explorer icon-button" aria-label="固定探索面板" aria-pressed={explorerPinned} title={explorerPinned?'取消固定，阅读地点时自动收起':'固定探索面板，阅读地点时保持展开'} onClick={()=>setExplorerPinned(value=>!value)}><Pin size={15}/></button><button className="desktop-only collapse-explorer icon-button" aria-label="收起探索面板" onClick={()=>setExplorerOpen(false)}><ChevronLeft size={17}/></button></div>
        {mobileLayers&&mapStatus}
        <div className="explorer-scroll" ref={topicScrollRef} id="topic-reading-content" inert={mobileLayout&&topicReaderOpen&&sheet==='peek'}>
          {tab==='topics'&&studyScreen==='map'&&renderTopicPanel(topicLibrary)}
          {tab==='explore'&&<div className="discovery-panel">{recentReading&&<a className="resume-reading" href={topicPath(recentReading.id)} onClick={event=>followTopicLink(event,()=>openReading(recentReading))}><BookOpen size={16}/><span>继续上次阅读 · {recentReading.title}</span><ArrowRight size={14}/></a>}
            <div className="discovery-scope" role="group" aria-label="随便看看范围">{(['china','world'] as const).map(scope=><button key={scope} aria-pressed={view===scope} onClick={()=>{setView(scope);setDiscoveryBatch(0)}}>{scope==='china'?'中国':'全球'}</button>)}</div>
            {discoveries}
            <HomeRouteCard onOpen={openRoute} base={import.meta.env.BASE_URL}/>
            {view==='china'&&(transportVisible?<section className="transport-switches" aria-label="中国交通路网">
              <div><strong><Route size={16}/>中国交通路网</strong><button onClick={()=>showTransportNetwork('china',{preserveFilters:true})}>全国视野</button></div>
              <div role="group" aria-label="选看交通线路">{transportKinds.map(kind=>{
                const {label,layer,color,dark}=transportClasses[kind]
                return <button key={kind} aria-pressed={layers[layer]} onClick={()=>toggleLayer(layer)}><i className={kind==='rail'?'dashed':''} style={{borderColor:resolvedAppearance==='dark'?dark:color}}/>{label}</button>
              })}</div>
              <button className="transport-example" onClick={()=>showTransportNetwork('hexi',{preserveFilters:true})}><MapPin size={13}/>河西走廊 <ArrowRight size={13}/></button>
            </section>:<button className="transport-launch" onClick={()=>showTransportNetwork('china')}><Route size={19}/><span>中国交通路网<small>高铁、普速铁路与高速公路</small></span><ArrowRight size={16}/></button>)}
            <div className="discovery-experiments"><ShapeComparison mapCenter={camera.center}/><button className="secondary-button" onClick={()=>setFinder('climate-place-beijing')}><Search size={14}/>按条件找地方</button></div>
            <section className="featured-topics" aria-label="换条线索探索"><div className="section-label"><BookOpen size={14}/><span>换条线索探索</span></div>{topics.filter(t=>t.region===view&&!t.shared).slice(0,2).map(t=><button key={t.id} onClick={()=>startTopic(t)}><span>{t.title}</span><ArrowRight size={14}/></button>)}<button className="text-button" onClick={showMapTopicLibrary}>浏览全部 {topics.length} 个主题 <ArrowRight size={13}/></button></section>
            {topic&&<button className="topic-resume" onClick={resumeTopic}><BookOpen size={15}/><span>继续主题 · {topic.title}</span><ArrowRight size={14}/></button>}
          </div>}
          {tab==='saved'&&<>
            <div className="explorer-intro"><p>保存在当前浏览器。<br/>导出文件可以在另一台设备导入。</p></div>
            <div className="record-actions"><button onClick={exportRecords}><Download size={14}/>导出记录</button><button onClick={()=>importInput.current?.click()}><Upload size={14}/>导入记录</button><input ref={importInput} type="file" accept=".json,application/json" hidden aria-label="导入探索记录文件" onChange={e=>void importRecords(e.target.files?.[0])}/></div>
            <div className="section-label"><Bookmark size={14}/><span>收藏地点</span><small>{favorites.length}</small></div>
            <div className="saved-list">{favorites.length?favorites.map(id=>{const k=cardsById.get(id),p=catalog.find(p=>p.id===id),r=monthly.data?.places.find(p=>p.id===id);return <div key={id}><button onClick={()=>pickId(id)}><MapPin size={14}/><span>{k?.name||p?.name||r?.name||placeNames[id]||'已保存的地理对象'}</span></button><button className="icon-button" aria-label={'移除收藏 '+(k?.name||p?.name||placeNames[id]||id)} onClick={()=>{const index=favorites.indexOf(id);setFavorites(f=>f.filter(v=>v!==id));setUndo({message:'已移除收藏',restore:()=>setFavorites(f=>f.includes(id)?f:[...f.slice(0,index),id,...f.slice(index)])})}}><Trash2 size={13}/></button></div>}):<p className="empty-saved">打开地点卡片，收藏想继续研究的地方。</p>}</div>
            <button className="secondary-button practice-launch" onClick={startPractice}><BookOpen size={14}/>用收藏或附近地点回顾一下</button>
            <section className="saved-reading-topics"><div className="section-label saved-section"><BookOpen size={14}/><span>收藏的专题</span></div>{savedTopics.length?savedTopics.map(id=>{const item=topicForSelection(id);return item?<button key={id} onClick={()=>openReading(item)}><BookOpen size={14}/>{item.title}<ArrowRight size={13}/></button>:null}):<p className="data-caption">阅读专题时可以收藏，之后从这里继续。</p>}{Object.keys(readingProgress).length>0&&<><div className="section-label saved-section"><BookOpen size={14}/><span>最近阅读</span></div>{Object.entries(readingProgress).sort((a,b)=>b[1].updatedAt-a[1].updatedAt).slice(0,5).map(([id])=>{const item=topicForSelection(id);return item?<button key={id} onClick={()=>openReading(item)}>{item.title}<ArrowRight size={13}/></button>:null})}</>}</section>
            <div className="section-label saved-section"><Layers size={14}/><span>主题集合</span></div><div className="name-control"><input aria-label="新收藏集合名称" placeholder="如：河流与城市" value={collectionName} onChange={e=>setCollectionName(e.target.value)}/><button aria-label="将当前收藏保存为集合" onClick={addCollection}><Plus size={16}/></button></div>
            <div className="collection-list">{collections.map(c=><details key={c.id}><summary>{c.name}<small>{c.places.length}个地点</small></summary>{c.places.map(id=><button key={id} onClick={()=>pickId(id)}>{cardsById.get(id)?.name||catalog.find(p=>p.id===id)?.name||placeNames[id]||id}</button>)}<button className="text-button" onClick={()=>setCollections(v=>v.filter(x=>x.id!==c.id))}>删除集合</button></details>)}</div>
            <div className="section-label saved-section"><MapPin size={14}/><span>保存的地图视图</span></div><div className="name-control"><input aria-label="地图视图名称" placeholder="给当前视图起个名字" value={viewName} onChange={e=>setViewName(e.target.value)}/><button aria-label="保存命名地图视图" onClick={saveView}><Plus size={16}/></button></div>
            <button className="secondary-button" onClick={()=>setBookEditor({bookId:'',viewId:''})}><BookOpen size={15}/>编辑地图观察册</button>
            <div className="saved-list">{savedViews.length?savedViews.map(v=><div key={v.id}><button onClick={()=>restore(v)}><MapPin size={14}/><span>{v.name}</span></button><button className="icon-button" aria-label={'删除视图 '+v.name} onClick={()=>{const index=savedViews.indexOf(v);setSavedViews(a=>a.filter(x=>x.id!==v.id));setUndo({message:'已删除视图',restore:()=>setSavedViews(a=>a.some(x=>x.id===v.id)?a:[...a.slice(0,index),v,...a.slice(index)].slice(0,40))})}}><Trash2 size={13}/></button></div>):<p className="empty-saved">主题、底图、辅助图层、透明度、地点和位置会一起保存。</p>}</div>
          </>}
        </div>
        <div className="explorer-foot"><span><i/>本地资料 · 自由探索</span></div>
      </aside>
      {desktopExplorerCollapsed&&<button className="reopen-explorer panel desktop-only" aria-label="展开探索面板" onClick={()=>{setExplorerOpen(true);setExplorerPinned(true)}}><BookOpen size={16}/>探索</button>}
      {(!topic||tab==='explore')&&detail}
      {((selection&&!panelOpen)||topic&&!panelOpen)&&(!mobileLayout||!topic)&&!probe&&!compareOpen&&<button className="reopen-card panel" onClick={()=>{setPanelOpen(true);if(topic&&tab!=='explore'){setTab('topics');setTopicLibrary(false)}}}><BookOpen size={14}/>{tab==='explore'?selection?.card.name:topic?.title||selection?.card.name}<ArrowDown size={13}/></button>}
      {probe&&<Suspense fallback={<p className="map-status" role="status">正在加载点查…</p>}><ProbePanel probe={probe} atlas={atlas.current} onClose={()=>setProbe(null)} onClimate={probeClimate} onPlace={pickId}/></Suspense>}
      {finder!==null&&<Suspense fallback={null}><ClimateFinder initialId={finder} onClose={()=>setFinder(null)} onCompare={(a,b,month)=>{if(month!==undefined)setCompareMonth(month);setFinder(null);openCompare();setCompareIds([a,b])}}/></Suspense>}
      {bookEditor&&<Suspense fallback={null}><ObservationBooks startAt={bookEditor} books={books} views={savedViews} update={setBooks} annotate={(id,observation)=>setSavedViews(items=>items.map(v=>v.id===id?{...v,observation}:v))} onRead={readBook} onClose={()=>setBookEditor(null)}/></Suspense>}
      {bookReview&&book&&bookPage&&<aside className="book-review panel" aria-label="翻阅地图观察册">
        <header><h3>{book.name}</h3><button aria-label="结束翻阅" className="icon-button" onClick={()=>{setBookReview(null);showExplorerTab('saved');setBookEditor({bookId:book.id,viewId:bookPage.id})}}><X size={17}/></button></header>
        <p>{pageNumber+1} / {bookPages.length} · {bookPage.name}</p>
        {bookReview.showNote&&<p>{bookPage.observation}</p>}
        <div className="book-controls"><button disabled={pageNumber===0} onClick={()=>readBook(book.id,bookPages[pageNumber-1].id)}>上一页</button>
          {bookPage.observation&&<button aria-pressed={bookReview.showNote} onClick={()=>setBookReview({...bookReview,showNote:!bookReview.showNote})}>{bookReview.showNote?'隐藏批注':'查看批注'}</button>}
          <button disabled={pageNumber===bookPages.length-1} onClick={()=>readBook(book.id,bookPages[pageNumber+1].id)}>下一页</button></div>
      </aside>}
      {compareOpen&&<Suspense fallback={<p className="map-status" role="status">正在加载对比…</p>}><ComparePanel month={compareMonth} setMonth={setCompareMonth} onFindClimate={setFinder} showingMap={mobileLayout&&compareMapVisible} onResume={()=>setCompareMapVisible(false)} ids={compareIds} additionalPlaces={compareSelections.map(place=>place.card)} onChange={setCompareIds} onClose={()=>{setCompareOpen(false);setPanelOpen(compareReturnPanel.current&&(!!selection||!!topic))}} onLocate={card=>{cancelSharedPlace();compareReturnPanel.current=true;const place=compareSelections.find(place=>place.card.id===card.id)||{card};setSelection(place);if(mobileLayout)setCompareMapVisible(true);locateWhenReady(place)}}/></Suspense>}
      {practice&&practiceCard&&<aside className="practice-panel panel" aria-label="探索回顾"><div className="knowledge-top"><span>回顾 {practice.index+1} / {practice.ids.length}</span><button className="icon-button" aria-label="退出回顾" onClick={()=>setPractice(null)}><X size={17}/></button></div><div><h2>{practiceCard.name}</h2><p>{practiceCard.questions?.[0]||'它在哪里？它与周围地形、气候或人的生活有什么联系？'}</p>{practice.revealed&&<p className="practice-answer">{practiceCard.sections?.[0]?.body||practiceCard.formation}</p>}<button className="secondary-button" onClick={()=>{setPractice(p=>p?{...p,revealed:true}:p);atlas.current?.locate({card:practiceCard})}}>展开解释并在地图上看</button><button className="text-button" onClick={()=>practice.index+1<practice.ids.length?setPractice(p=>p?{...p,index:p.index+1,revealed:false}:p):(setPractice(null),setToast('回顾完成，可以继续探索'))}>{practice.index+1<practice.ids.length?'下一处':'完成回顾'}<ArrowRight size={14}/></button></div></aside>}
      {mobileLayout&&studyScreen==='map'&&tab==='explore'&&!mobileLayers&&!readingSheetOpen&&!mapSettingsOpen&&recentReading&&<a className="home-reading-resume panel" href={topicPath(recentReading.id)} onClick={event=>followTopicLink(event,()=>openReading(recentReading))}><BookOpen size={16}/><span>继续上次阅读 · {recentReading.title}</span><ArrowRight size={14}/></a>}
      {mobileLayout&&!mapSettingsOpen&&!mobileLayers&&!readingSheetOpen&&!compareOpen&&!probe&&!practice&&mode==='explore'&&<button ref={topicTrigger} className="topic-launch panel" aria-label="打开主题探索" aria-controls="explorer-panel" onClick={()=>tab==='explore'?showDiscoveries():topic?resumeTopic():showTopicLibrary()}><Compass size={18}/><span>{tab==='explore'?'随便看看':topic?'继续探索 · '+topic.title:'探索地图'}</span><ArrowRight size={15}/></button>}
      {mapSettingsOpen&&<aside id="map-layer-panel" ref={layerPanelRef} className="layer-panel panel" aria-labelledby="map-layer-heading">
        <div className="layer-panel-heading"><div><Layers size={17}/><h2 id="map-layer-heading">图层与底图</h2></div><button className="icon-button" aria-label="关闭图层面板" onClick={closeMapSettings}><X size={18}/></button></div>
        <div className="layer-panel-scroll">
            <section className="map-display" aria-label="底图与地形">
              <div className="basemap-switch" aria-label="底图选择"><button aria-label="自然地理底图" aria-pressed={display.basemap==='natural'} onClick={()=>changeDisplay({...display,basemap:'natural'})}>自然地理</button><button aria-label="在线详细地图" aria-pressed={display.basemap==='detail'} onClick={()=>changeDisplay({...display,basemap:'detail'})}>在线详细地图</button></div>
              <label className="terrain-display"><span><Mountain size={15}/>三维地形</span><input type="checkbox" aria-label="三维地形" checked={display.terrain3d} onChange={e=>changeDisplay({...display,terrain3d:e.target.checked})}/><span className="toggle"/></label>
              <p className="data-caption">详细地图与三维地形需联网，按当前视野加载。</p>
              {(onlineStatus.detail==='loading'||onlineStatus.terrain==='loading')&&<p className="online-map-message" role="status">{onlineStatus.detail==='loading'?'正在加载详细地图…':'正在加载三维地形…'}</p>}
              {onlineError&&<div className="online-map-error" role="status">{onlineStatus.detail==='error'&&<p>在线详细地图暂未能加载，基础地图继续可用。<button aria-label="重试在线地图" onClick={()=>void atlas.current?.retry()}>重试</button></p>}{onlineStatus.terrain==='error'&&<p>三维地形暂不可用，当前显示二维地图。<button aria-label="重试三维地形" onClick={()=>void atlas.current?.retry()}>重试</button></p>}</div>}
            </section>
            <div className="section-label"><Route size={14}/><span>中国交通</span><button className="transport-overview" onClick={()=>showTransportNetwork('china')}>看全国路网 <ArrowRight size={12}/></button></div>
            <div className="layers-list">{transportKinds.map(kind=>renderLayerRow(transportClasses[kind].layer))}</div>
            <button className="transport-example" onClick={()=>showTransportNetwork('hexi')}><MapPin size={14}/>看河西走廊的铁路与高速 <ArrowRight size={13}/></button>
            <div className="section-label"><Layers size={14}/><span>辅助图层</span><small>可叠加</small></div>
            <div className="layers-list">{basicLayers.map(renderLayerRow)}</div>
            {layers.cities&&<p className="data-caption">城市随缩放逐步显示。首都符号来自Natural Earth固定版本，并非实时迁都状态。</p>}
            {layers.basins&&<p className="data-caption">BasinATLAS第3级汇水分区，部分单元为沿海汇水分组；不全是完整大河流域。分界经概化，不表示精确山脊。</p>}
            {layers.plates&&<p className="data-caption">USGS概化板块边界；颜色区分边界类型，不表示地震活动或风险。</p>}
            <div className="section-label"><Layers size={14}/><span>分布主题</span><small>单选</small></div>
            <div className="distribution-shortcuts">{topicOverlays.map(overlay=><button key={overlay} aria-pressed={activeTopic===distributionIds[overlay]} onClick={()=>startTopic(topicForSelection(distributionIds[overlay])!)}>{categoryInfo[overlay].name}</button>)}</div>
        </div>
      </aside>}
      <div className="map-tools panel" data-layout={mobileLayout?'mobile':'desktop'} aria-label="地图工具"><button ref={layerTrigger} title="图层与底图" aria-label="打开图层面板" aria-expanded={mapSettingsOpen} aria-controls="map-layer-panel" onClick={()=>mapSettingsOpen?closeMapSettings():openMapSettings()}><Layers size={18}/></button><button className="atlas-route-launch" aria-label="画路线" aria-pressed={routeOpen} onClick={()=>routeOpen?collapseRoute():openRoute()}><Route size={18}/><span aria-hidden="true">画路线</span></button><button aria-label="放大地图" onClick={()=>atlas.current?.map.zoomIn()}><ZoomIn size={18}/></button><button aria-label="缩小地图" onClick={()=>atlas.current?.map.zoomOut()}><ZoomOut size={18}/></button><button aria-label="位置点查工具" aria-pressed={mode==='probe'} onClick={()=>{setMode(m=>m==='probe'?'explore':'probe');setToast('点击地图，查看气候和人口密度')}}><LocateFixed size={18}/></button><button aria-label="测距工具" aria-pressed={mode==='measure'} onClick={()=>{setMode(m=>m==='measure'?'explore':'measure');setProbe(null);setToast('依次点击地图测量约数距离')}}><Ruler size={18}/></button></div>
      {mode==='measure'&&<div className="measurement-panel panel"><Ruler size={16}/><span>{measurement.points.length<2?'依次点选地图上的位置':numberText(measurement.distanceKm,' km')}<small>球面大圆约数 · 不含地形高差</small></span><button onClick={()=>{atlas.current?.clearMeasurement();setMeasurement({distanceKm:0,points:[]})}}>清空</button><button aria-label="结束测距" onClick={()=>setMode('explore')}><X size={15}/></button></div>}
      <MapLegend {...legend} basinStatus={layers.basins?basinStatus:'off'} onRetryBasins={retryMap} onEntryClick={id=>{
        const [_,kind,...parts]=id.split(':');const value=parts.join(':')
        if(kind==='climate'){if(value.length===1)pick({card:knowledge.find(card=>card.id==='climate-'+value.toLowerCase())!});else setArticle(value)}
        if(kind==='family'){setThematic(current=>({...current,language:current.language===value?'all':value,languageId:'all'}));setLanguageQuery('')}
        if(kind==='language'){setThematic(current=>({...current,language:'all',languageId:current.languageId===value?'all':value}));setLanguageQuery('')}
      }}/>
      {!mobileLayers&&mapStatus}
      <div ref={attribution} className="map-attribution"><span>Natural Earth · 局部高程 Mapzen/Tilezen</span>{display.basemap==='detail'&&onlineStatus.detail!=='error'&&onlineStatus.detail!=='off'&&<span className="online-map-attribution">详细地图：<a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></span>}{display.terrain3d&&onlineStatus.terrain!=='error'&&onlineStatus.terrain!=='off'&&<span className="online-map-attribution">高程：<a href="https://mapterhorn.com/attribution/" target="_blank" rel="noopener noreferrer">Mapterhorn</a></span>}{transportVisible&&<span className="transport-attribution">交通 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap 贡献者</a> · ODbL</span>}{layers.climate&&<span>气候：Beck V3 · CC BY 4.0</span>}{layers.population&&<span>人口：JRC GHS-POP 2020</span>}{layers.language&&<span>语言：{modes.languageMode==='overview'?'Unicode CLDR 48':modes.languageMode==='points'?'Glottolog 5.3':'Glottography · 2007图集'}</span>}{layers.basins&&<span>流域：BasinATLAS · Linke et al. (2019) · CC BY 4.0</span>}{layers.plates&&<span>板块：USGS · Bird (2003)</span>}<button onClick={()=>setModal('sources')}>资料与许可</button></div>
      {studyScreen==='map'&&(undo||toast||storageWarning)&&<div className="toast panel" role="status"><Check size={15}/>{storageWarning?storageMessage:undo?undo.message:toast}{undo&&<button onClick={()=>{undo.restore();setUndo(null);setToast('已撤销删除')}}>撤销</button>}</div>}
      {readerReturn&&readerTopic&&<button className="reading-return-button" onClick={returnToReading}><BookOpen size={16}/>返回刚才的阅读 · {readerTopic.title}<ArrowRight size={14}/></button>}
    </main>
    {studyScreen==='library'&&<section className="study-library" aria-label="学习主题目录">{renderTopicPanel(true)}</section>}
    {studyScreen!=='map'&&(toast||storageWarning)&&<div className="toast panel reading-toast" role="status"><Check size={15}/>{storageWarning?storageMessage:toast}</div>}
    {readerTopic&&<Suspense fallback={studyScreen==='article'?<section className="topic-reading-page"><p className="reading-loading" role="status">正在打开专题…</p></section>:null}><TopicReader key={readerTopic.id+readerSession} topic={readerTopic} initialArticle={initialArticle?.id===readerTopic.id?initialArticle:undefined} visible={studyScreen==='article'} progress={readingProgress[readerTopic.id]} saved={savedTopics.includes(readerTopic.id)} onProgress={reportReading} onBack={()=>readingMap()} onLibrary={showTopicLibrary} onMap={readingMap} onRead={openReading} onSave={saveTopic} onShare={()=>void share()}/></Suspense>}
    {(modal||article)&&<div className="modal-backdrop" onClick={()=>{setModal(null);setArticle(null)}}><div className="modal panel" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={e=>e.stopPropagation()}><button className="modal-close icon-button" aria-label="关闭对话框" onClick={()=>{setModal(null);setArticle(null)}}><X size={20}/></button>
      <Suspense fallback={<p id="modal-title" role="status">正在打开资料…</p>}><AtlasInfo article={article} modal={modal} onNote={setArticle} onLegend={()=>{setArticle(null);setModal('climate')}} onReadClimate={()=>{setArticle(null);setModal(null);openReading(topicForSelection('map-climate')!)}}/></Suspense>
    </div></div>}
  </div>
}
