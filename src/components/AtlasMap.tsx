import {pickMapFeature} from '../lib/map-picking'
import {readLocalJson} from '../lib/learning'
import {namedRiver} from '../lib/river-names'
import {packedPath,unpackJson} from '../lib/packed-json'
import {createBasinRegions} from '../lib/basin-regions'
import {readBaseGeometry} from '../lib/map-base-cache'
import {sourceForId} from '../lib/map-source'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import * as maplibre from 'maplibre-gl'
import { type Map as GLMap, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import bindings from '../data/feature-bindings.json'
import marineLabels from '../data/marine-labels.json'
import naturalLabels from '../data/region-labels.json'
import { categoryInfo, dataCard, knowledge, cardsById, matchCard } from '../lib/catalog'
import { boundaryReference, geometryBounds, mapPadding, outsideMercator, wrapLongitude, type Bounds } from '../lib/geo'
import { greatCircleRoute, routeDistance, type Coordinate } from '../lib/measure'
import {landscapeLayoutQuery} from '../lib/mobile-layout'
import {applyMapAppearance} from '../lib/map-appearance'
import { createOnlineMap } from '../lib/online-map'
import {createTransportMap,hubViewChanged} from '../lib/transport-map'
import {addAtlasLayers, applyLayers, files, filterMapPlaces} from '../lib/map-layers'
import {basePalette, thematicModes} from '../lib/map-presentation'
import {presentationForMember} from '../lib/topic-presentation'
import {memberLegendSymbol} from '../lib/map-legend'
import type { Camera, GeoProperties, LayerState, MapDisplay, MapProbe, OnlineMapStatus, Selection, ThematicState, Topic, View } from '../types'

maplibre.setWorkerUrl(workerUrl)
type Collection = FeatureCollection<Geometry, GeoProperties>
type Data = Record<string, Collection>
export interface Measurement { distanceKm: number; points: Coordinate[] }
export interface AtlasHandle {
  map: GLMap; data: Data;
  locate: (selection: Selection, options?: {animate?:boolean}) => void;
  retry: () => Promise<void>;
  resize: () => void;
  reframe: (selection?: Selection | null, camera?: Camera, display?: MapDisplay) => void;
  focusView: (view: View) => void;
  showRelations: (ids: string[], options?: {fit?: boolean}) => Promise<void>;
  resolveFeature: (id: string) => Promise<{properties: GeoProperties; source: string} | null>;
  clearMeasurement: () => void;
  ensureElevation: (coordinates: Coordinate) => Promise<void>;
  sampleElevation: (coordinates: Coordinate) => number | null;
  elevation?: ElevationManifest;
}
export interface ElevationRegion {
  id: string; name: string; bounds: Bounds; minzoom: number; maxzoom: number; tileSize: number; tileUrl: string;
  pixelSpacingMetersAtCenter: number; nominalSourceQualityMeters?: number;
  grid: {path: string; sha256: string; decodedSha256: string; width: number; height: number; zoom: number; tileX: number; tileY: number};
}
export interface ElevationManifest { id: string; note: string; attribution: string; regions: ElevationRegion[] }
declare global { interface Window { __terraAtlas?: AtlasHandle } }
export type BasinStatus = 'off'|'loading'|'ready'|'error'
interface Props {
  onLanguageAreas?: (rows:GeoProperties[])=>void;
  onBasinStatus?: (status:BasinStatus)=>void;
  selectedTransportId?: string;
  onTransportSelect?: (id:string, coordinates:Coordinate)=>void;
  embedded?: boolean;
  appearance: 'light' | 'dark';
  layers: LayerState; opacity: number; selection: Selection | null; camera: Camera;
  display: MapDisplay; onOnlineStatus: (status: OnlineMapStatus) => void;
  mode?: 'explore' | 'probe' | 'measure' | 'route'; thematic?: ThematicState;
  topic?:Topic|null;
  onSelect: (s: Selection) => void; onCamera: (c: Camera) => void;
  onReady: (h: AtlasHandle) => void; onStatus: (s: string) => void; onCatalog: (p: GeoProperties[]) => void;
  onVisible?: (bounds: Bounds) => void; onProbe?: (probe: MapProbe) => void;
  onMeasurement?: (measurement: Measurement) => void;
}
interface ReligionCountry { countryId: string; scope: string; shares: Record<string, number | null>; largestReportedCategory: string | null }
interface HumanData { religion?: { categories: {id: string; color: string}[]; countries: ReligionCountry[] } }
const point = (coordinates: Coordinate, properties: GeoProperties): Feature<Geometry, GeoProperties> => ({type: 'Feature', geometry: {type: 'Point', coordinates}, properties})
const featureBindings = bindings as Record<string, string[]>
const elevationCoverage: Bounds[] = [[86.65, 27.75, 87.2, 28.35], [138.45, 35.1, 139.05, 35.65]]
const inside = (coordinates: Coordinate, bounds: Bounds) => coordinates[0] >= bounds[0] && coordinates[0] <= bounds[2] && coordinates[1] >= bounds[1] && coordinates[1] <= bounds[3]
function sourcesForSelection(selection: Selection) {
  if (selection.source && files[selection.source]) return [selection.source]
  return [...new Set((featureBindings[selection.card.id] || []).map(sourceForId).filter((v): v is string => !!v))]
}
function layerSources(layers:LayerState, thematic?:ThematicState) {
  const names: string[] = []
  if (layers.mountains) names.push('peaks', 'summits')
  if (layers.rivers) names.push('rivers')
  if (layers.lakes) names.push('lakes')
  if (layers.climate) names.push('climate')
  if (layers.provinces) names.push('provinces')
  if(layers.cities)names.push('cities')
  if(layers.basins)names.push('basins')
  if(layers.plates)names.push('plates')
  if (layers.language) names.push(thematicModes(thematic).languageMode==='overview'?'countries':thematicModes(thematic).languageMode==='points'?'languages':'language-areas')
  if (layers.religion) names.push('human')
  return names
}
function selectionIds(selection:Selection) {
  return selection.featureId ? [selection.featureId] : featureBindings[selection.card.id] || []
}
function relationSources(ids: string[]) {
  return ids.flatMap(id => {
    const card = cardsById.get(id)
    return card ? sourcesForSelection({card}) : [sourceForId(id)].filter((name): name is string => !!name)
  })
}
const featureIndexes=new WeakMap<Collection,Map<string,Feature<Geometry,GeoProperties>>>()
function indexedFeature(collection:Collection|undefined,id:string){
  if(!collection)return
  let index=featureIndexes.get(collection)
  if(!index){
    index=new Map(collection.features.map(feature=>[feature.properties.id,feature]))
    featureIndexes.set(collection,index)
  }
  return index.get(id)
}
const referenceSources = new Set(['regions','study-regions','marine-regions','landform-regions','strait-regions'])
function featuresForSelection(data: Data, selection: Selection): Feature<Geometry, GeoProperties>[] {
  return selectionIds(selection).flatMap(id=>{
    const name=selection.source||sourceForId(id)
    const feature=name&&indexedFeature(data[name],id)
    return feature?[{...feature,properties:{...feature.properties,referenceExtent:referenceSources.has(name!)}}]:[]
  })
}
// Only the visible marine label is a hit target. Fetch the polygon on demand.
const seas = marineLabels.map(label => point(label.center as Coordinate, {
  id:label.id, name:label.name, nameEn:label.nameEn, geoSource:'marine-regions',
  category:'terrain', curated:false, minZoom:Math.max(2.6, label.minZoom), rank:label.rank+3,
}))
// Keep label metadata outside the tile worker. A rendered point can have
// stringified properties, and its geometry is not the region geometry.
const regionLabels = naturalLabels.map(({id,name,nameEn,center,rank,minZoom,kind}) =>
  point(center as Coordinate, {id,name,nameEn,rank,minZoom,geoSource:'regions',
    category:kind === 'range' || kind === 'mountain' ? 'mountains' : 'terrain', curated:false, color:'#726c54'}))
function labels(data: Data, members: string[] = []): Collection {
  const curated = knowledge.filter(k => !members.includes(k.id) && !['climate', 'religion', 'population', 'language', 'human'].includes(k.category)).map(k => point(k.coordinates, {
    id: k.id, name: k.name.split('：')[0], nameEn: k.englishName, category: k.category, curated: true,
    color: categoryInfo[k.category]?.color || '#63816b', rank: k.region === 'china' ? 1 : 2,
    // At continental scales a cluster of fourteen nearby summits can fall on
    // a single pixel. Dedicated topic symbols and selections remain unfiltered.
    minZoom: k.id.startsWith('summit-') ? 3.2
      : ['yangtze','yellow-river','tibetan-plateau','sichuan-basin','tarim-basin','northeast-china-plain','north-china-plain'].includes(k.id) ? 1.8
      : k.category === 'mountains' ? 1.7 : 2.3,
  }))
  const peakLabels = (data.peaks?.features || []).filter(f => /[\u3400-\u9fff]/.test(f.properties.name) && !matchCard(f.properties) && f.properties.center)
    .map(f => point(f.properties.center!, {...f.properties, geoSource: 'peaks', category: 'mountains', curated: false, color: categoryInfo.mountains.color}))
  return {type: 'FeatureCollection', features: [...regionLabels, ...peakLabels, ...seas, ...curated]}
}
function selectionGeometry(data: Data, selection: Selection | null): Collection {
  let features: Feature<Geometry, GeoProperties>[] = []
  if (selection && !selection.transport) {
    features = featuresForSelection(data, selection)
    if (!features.length) features = [point(selection.card.coordinates, {id: selection.card.id, name: selection.card.name, nameEn: selection.card.englishName})]
  }
  return {type: 'FeatureCollection', features}
}
export default function AtlasMap(props: Props) {
  const container = useRef<HTMLDivElement>(null)
  const current = useRef(props); current.current = props
  const mapRef = useRef<GLMap | null>(null)
  const selectionRef = useRef<(() => void) | null>(null)
  const [attempt, setAttempt] = useState(0)
  const recovery = useRef<{camera:Camera; measurement:Coordinate[]; relations:string[]} | null>(null)
  const ensureRef = useRef<((names: string[], ids?:string[]) => Promise<void>) | null>(null)
  const religionRef = useRef<(() => void) | null>(null)
  const relationRef = useRef<(() => void) | null>(null)
  const onlineRef = useRef<ReturnType<typeof createOnlineMap> | null>(null)
  const transportRef = useRef<ReturnType<typeof createTransportMap> | null>(null)
  useEffect(() => {
    let disposed = false, initialized = false, readyReported = false
    const previous = recovery.current
    const camera = previous?.camera ?? props.camera
    let human: HumanData | undefined, relationIds = previous?.relations ?? [], measurementPoints = previous?.measurement ?? []
    let contextLost = false
    let restoring: Promise<void> | undefined, releaseStyle: (()=>void) | undefined
    let hoverFrame=0,pointer:maplibre.Point|undefined
    let frameRequest = 0, cameraRequestEpoch = 0, catalogDirty = true
    let pendingLocateEpoch: number | undefined
    let pendingReframeCamera: Camera | undefined
    let preserveCameraOnResize=false
    let elevationManifestPromise: Promise<ElevationManifest | null> | null = null
    const elevationGrids = new Map<string, DataView>(), elevationPending = new Map<string, Promise<void>>()
    const abort = new AbortController(), pending = new Map<string, Promise<void>>(), failed = new Set<string>(), loaded = new Set<string>()
    const data: Data = {}
    let map: GLMap
    try {
      map = new maplibre.Map({
        container: container.current!, center: camera.center, zoom: camera.zoom,
        // Dateline-crossing bounds require the neighbouring real world copy;
        // otherwise valid Aleutian / Russian geometry ends at a blank 180° edge.
        bearing: camera.bearing || 0, minZoom: -1.2, maxZoom: 11.5, renderWorldCopies: true,
        pitch: props.display.terrain3d ? camera.pitch || 0 : 0,
        maxPitch: 60, maxTileCacheSize: 64, maxTileCacheZoomLevels: 3,
        transformConstrain: (center, zoom) => ({center: new maplibre.LngLat(wrapLongitude(center.lng), Math.max(-85, Math.min(85, center.lat))), zoom: Math.max(-1.2, Math.min(11.5, zoom))}),
        dragRotate: false, touchPitch: false, attributionControl: false,
        cooperativeGestures: !!props.embedded,
        locale: {
          'CooperativeGesturesHandler.WindowsHelpText':'按住 Ctrl 并滚动以缩放地图',
          'CooperativeGesturesHandler.MacHelpText':'按住 ⌘ 并滚动以缩放地图',
          'CooperativeGesturesHandler.MobileHelpText':'使用双指移动地图',
          'Map.Title':props.embedded?'配图中的交互式地理地图':'交互式地理地图',
        },
        localIdeographFontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        style: {version: 8, sources: {}, layers: [{id: 'ocean', type: 'background', paint: {'background-color': basePalette[props.appearance].ocean}}]},
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      current.current.onStatus(/WebGL|GPU|context/i.test(message) ? '当前浏览器的图形加速不可用，请开启硬件加速或换用现代浏览器。精选知识和资料来源仍可浏览。' : '地图初始化失败，请重试。精选知识和资料来源仍可浏览。')
      abort.abort(); return
    }
    mapRef.current = map
    map.addControl(new maplibre.ScaleControl({maxWidth: 100, unit: 'metric'}), 'bottom-right')
    const status = () => {
      if (disposed || !readyReported || contextLost) return
      const names: Record<string, string> = {places:'地名',selection:'选中地点',relations:'关联地点','relation-labels':'关联地点标注',religion:'宗教',measurement:'测距',transport:'中国交通线路','landform-regions':'中国地貌参考范围','marine-regions':'海域概化参考范围','strait-regions':'白令海峡水域分区','study-regions':'四大地理区参考范围',cities:'城市与首都',basins:'流域分区',plates:'板块边界',land: '陆地', countries: '国家轮廓', regions: '自然区域', rivers: '河流', lakes: '湖泊', peaks: '山峰', summits: '主题山峰', climate: '气候', provinces: '中国省区', languages: '语言参考点', 'language-areas':'语言区域', human: '宗教', gazetteer: '地名搜索', elevation: '局部高程', 'elevation-everest-samples': '珠峰高程', 'elevation-fuji-samples': '富士山高程'}
      current.current.onStatus(failed.size ? `部分图层加载失败（${[...failed].map(name => names[name] || name).join('、')}）。其他图层仍可探索，可点击重试。` : 'ready')
    }
    // A stale worker response must not make a newer successful overlay fail.
    const writes = new Map<string, number>()
    function writeOverlay(name: string, collection: FeatureCollection) {
      if (disposed || contextLost) return
      const source = map.getSource(name) as GeoJSONSource | undefined
      if (!source) return
      const version = (writes.get(name) ?? 0) + 1
      writes.set(name, version)
      void source.setData(collection).then(() => {
        if (!disposed && writes.get(name) === version && failed.delete(name)) status()
      }).catch(() => {
        if (disposed || contextLost || writes.get(name) !== version) return
        failed.add(name)
        status()
      })
    }
    map.on('webglcontextlost', () => {
      if (disposed) return
      contextLost = true
      restoring ??= new Promise<void>(resolve => {releaseStyle = resolve})
      submittedBasins = undefined
      cancelAnimationFrame(hoverFrame)
      hoverFrame = 0
      current.current.onStatus('地图绘制暂时中断，正在等待浏览器恢复。也可以重试以重新打开地图。')
    })
    map.on('webglcontextrestored', () => {
      // MapLibre rebuilds the style asynchronously from its last snapshot.
      // Apply any changes the user made while that snapshot was unavailable.
      function resume() {
        if (disposed || !contextLost) return
        contextLost = false
        releaseStyle?.()
        releaseStyle = restoring = undefined
        if (!initialized) return
        const active = current.current
        onlineRef.current?.setAppearance(active.appearance)
        transportRef.current?.update(active.layers, active.appearance, active.selectedTransportId ?? active.selection?.transport?.id)
        refresh()
        updateMeasurement()
        const selected = active.selection
        const sources = selected ? sourcesForSelection(selected) : []
        void ensure(['land', 'countries', ...layerSources(active.layers, active.thematic),
          ...sources, ...relationSources(relationIds)]).then(status)
        if (selected?.source === 'basins') void ensure(sources, selectionIds(selected))
      }
      if (map.getLayer('relief')) resume()
      else map.once('style.load', resume)
    })
    map.on('error', event => {
      if (disposed || contextLost) return
      if (onlineRef.current?.handleError(event) || transportRef.current?.handleError(event)) return
      if (/WebGL|GPU|context/i.test(event.error.message)) current.current.onStatus('当前浏览器的图形加速不可用，请开启硬件加速或换用现代浏览器。')
      else if (initialized) current.current.onStatus('部分地图资源加载失败。已保留可用图层，可点击重试。')
      else current.current.onStatus('地图样式加载失败。已保留阅读内容，请重试。')
    })
    const viewport = ():Bounds => {
      const bounds = map.getBounds()
      return [bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()]
    }
    const emitVisible = () => {
      const bounds = map.getBounds()
      current.current.onVisible?.([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()])
      if(initialized && !contextLost && current.current.layers.basins) void loadBasins()
      if (initialized && current.current.layers.terrain && map.getZoom() >= 5 && elevationCoverage.some(region => region[0] <= bounds.getEast() && region[2] >= bounds.getWest() && region[1] <= bounds.getNorth() && region[3] >= bounds.getSouth())) void loadElevationManifest()
    }
    map.on('moveend', () => {
      if (disposed) return
      const active=current.current
      if (initialized && hubViewChanged(map,active.layers,!active.topic)) filterMapPlaces(map,active.layers,active.topic)
      const c = map.getCenter(); current.current.onCamera({center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch()}); emitVisible()
    })
    map.on('zoomend', () => { if (initialized && !disposed) filterMapPlaces(map, current.current.layers, current.current.topic) })
    const catalog = () => {
      if (!catalogDirty || props.embedded) return
      const entries = new Map<string, GeoProperties>()
      for(const properties of basins.catalog())entries.set(properties.id,properties)
      Object.entries(data).filter(([name]) => !['land', 'climate', 'religion', 'population'].includes(name)).forEach(([name, collection]) => collection.features.forEach(feature => entries.set(feature.properties.id, {...feature.properties, geoSource: name, geometryType: feature.geometry.type})))
      current.current.onCatalog([...entries.values()])
      catalogDirty = false
    }
    const updateReligion = () => {
      if (!initialized || contextLost || !human?.religion || !data.countries) return
      const religion = human.religion, index = new Map(religion.countries.map(country => [country.countryId, country]))
      const colors = new Map(religion.categories.map(category => [category.id, category.color])), choice = current.current.thematic?.religion || 'largest'
      const features = data.countries.features.map(feature => {
        const country = index.get(feature.properties.id)
        const category = choice === 'largest' ? country?.largestReportedCategory : choice
        const share = category ? country?.shares[category] : null
        const eligible = country?.scope === 'population' && typeof share === 'number' && Number.isFinite(share) && share >= 0 && share <= 100 && !!category && colors.has(category)
        return {...feature, geometry: (feature.properties.statisticsGeometry as Geometry | undefined) || feature.geometry, properties: {...feature.properties, eligible, share: eligible ? share : 0, religionColor: eligible ? colors.get(category!)! : '#dce3dc'}}
      })
      data.religion = {type: 'FeatureCollection', features}
      writeOverlay('religion', data.religion)
      map.setPaintProperty('religion-fill', 'fill-color', choice === 'largest' ? ['get', 'religionColor'] : ['interpolate', ['linear'], ['get', 'share'], 0, '#f4f1e8', 100, colors.get(choice) || '#786590'])
    }
    const updateRelations = () => {
      if (disposed || contextLost) return []
      const features: Feature<Geometry, GeoProperties>[] = []
      const memberLabels: Feature<Geometry, GeoProperties>[] = []
      for (const id of relationIds) {
        const card = cardsById.get(id)
        if (card) {
          const presentation=presentationForMember(current.current.topic||null,card)
          const presentationKind=memberLegendSymbol(presentation)
          const symbolId=`topic-${presentationKind}-${presentation.color.slice(1)}`
          if(['peak','port','city'].includes(presentationKind)&&!map.hasImage(symbolId)){
            const canvas=document.createElement('canvas');canvas.width=24;canvas.height=24
            const context=canvas.getContext('2d')!;context.fillStyle=presentation.color;context.strokeStyle='#fffaf0';context.lineWidth=2
            context.beginPath()
            if(presentationKind==='peak'){context.moveTo(12,3);context.lineTo(22,21);context.lineTo(2,21);context.closePath()}
            else if(presentationKind==='port'){context.moveTo(12,2);context.lineTo(22,12);context.lineTo(12,22);context.lineTo(2,12);context.closePath()}
            else context.rect(4,4,16,16)
            context.fill();context.stroke();map.addImage(symbolId,context.getImageData(0,0,24,24),{pixelRatio:2})
          }
          const appearance={topicMemberId:card.id,topicColor:presentation.color,presentationKind,symbolId}
          const found = featuresForSelection(data, {card})
          features.push(...(found.length ? found : [point(card.coordinates, {id: card.id, name: card.name, nameEn: card.englishName})]).map(feature => ({...feature, properties: {...feature.properties, ...appearance}})))
          memberLabels.push(point(card.coordinates, {id: card.id, name: card.name, nameEn: card.englishName, ...appearance}))
        } else {
          const source = sourceForId(id)
          const feature = source && indexedFeature(data[source], id)
          if (feature) features.push({...feature, properties: {...feature.properties,
            referenceExtent:referenceSources.has(source!)}})
        }
      }
      const unique = [...new Map(features.map(feature => [feature.properties.id, feature])).values()]
      writeOverlay('relations', {type:'FeatureCollection', features:unique})
      writeOverlay('relation-labels', {type:'FeatureCollection', features:memberLabels})
      return unique
    }
    const drawSelection = () => writeOverlay('selection', selectionGeometry(data, current.current.selection))
    const drawPlaces = () => writeOverlay('places', labels(data, relationIds))
    const refresh = () => {
      if (!initialized || disposed || contextLost) return
      drawPlaces()
      drawSelection()
      updateRelations()
      updateReligion()
      applyLayers(map, current.current.layers, current.current.opacity, current.current.thematic, current.current.topic)
      onlineRef.current?.update(current.current.display)
      catalog()
    }
    // Coalesce downloads in one frame. A new basin, for example, has no
    // bearing on place labels, the selected river or a religion metric.
    let refreshFrame = 0
    const changed = new Set<string>()
    const scheduleRefresh = (source: string) => {
      changed.add(source)
      if (refreshFrame) return
      refreshFrame = requestAnimationFrame(() => {
        refreshFrame = 0
        if (disposed || contextLost) return
        const selection = current.current.selection
        if (changed.has('peaks')) drawPlaces()
        if (selection && sourcesForSelection(selection).some(name => changed.has(name))) drawSelection()
        if (relationIds.some(id => (featureBindings[id] ?? [id]).some(key => changed.has(sourceForId(key) ?? '')))) updateRelations()
        if (changed.has('countries') || changed.has('human')) updateReligion()
        changed.clear()
        catalog()
      })
    }
    selectionRef.current = drawSelection
    relationRef.current = () => { if (relationIds.length) updateRelations() }
    religionRef.current = updateReligion
    async function readFile(path:string, signal=abort.signal, size?:(bytes:number)=>void) {
      const response = await fetch(import.meta.env.BASE_URL+'data/'+packedPath(path), {signal})
      if (!response.ok) throw new Error(path+' '+response.status)
      return unpackJson(response,size)
    }
    const basins=createBasinRegions(path=>readFile(path),import.meta.env.PROD)
    let basinStatus:BasinStatus='off', basinEpoch=0, basinPaint:Promise<void>|undefined, readyOnRender=false
    let submittedBasins:Collection|undefined, failedViewport:string|undefined
    const failedBasinIds=new Set<string>()
    function reportBasin(value:BasinStatus) {
      if(disposed || basinStatus===value)return
      basinStatus=value; current.current.onBasinStatus?.(value)
    }
    map.on('render',()=>{
      if(readyOnRender && current.current.layers.basins && map.isSourceLoaded('basins')){
        readyOnRender=false; reportBasin('ready')
      }
    })
    async function loadBasins(ids:string[] = [], retry=false) {
      const bounds=ids.length?null:viewport()
      if(bounds && (!current.current.layers.basins || (!retry && failedViewport!==undefined && failedViewport===basins.scope(bounds))))return
      if(bounds)failedViewport=undefined
      const epoch=bounds?++basinEpoch:basinEpoch
      if(bounds && (!basins.covered(bounds) || basinStatus==='off' || basinStatus==='error')){
        readyOnRender=false; reportBasin('loading')
      }
      let success=true
      try { await basins.load(bounds,ids) } catch { success=false }
      if (restoring) await restoring
      if(disposed)return
      const collection=basins.collection()
      if(data.basins!==collection) {
        data.basins=collection; catalogDirty=true; scheduleRefresh('basins')
      }
      let painting:Promise<void>|undefined
      try {
        if(submittedBasins!==collection){
          basinPaint=(map.getSource('basins') as GeoJSONSource).setData(collection)
          submittedBasins=collection
        }
        painting=basinPaint
        await painting
      } catch {
        success=false
        if(painting===basinPaint)submittedBasins=undefined
      }
      if(disposed)return
      if(ids.length){
        for(const id of ids) { if(success)failedBasinIds.delete(id);else failedBasinIds.add(id) }
      } else if(epoch!==basinEpoch || !current.current.layers.basins) return
      if(bounds){
        failedViewport=success?undefined:basins.scope(bounds)
        if(success){
          if(basinStatus!=='ready'){readyOnRender=true; map.triggerRepaint()}
        }else{ readyOnRender=false; reportBasin('error') }
      }
      if(failedBasinIds.size || basinStatus==='error')failed.add('basins')
      else failed.delete('basins')
      status()
    }
    const load = (name: string, ids?:string[]): Promise<void> => {
      if (name==='basins') return loadBasins(ids?.filter(id=>sourceForId(id)==='basins'))
      if (loaded.has(name)) return Promise.resolve()
      if (pending.has(name)) return pending.get(name)!
      if (!files[name]) return Promise.resolve()
      const request = (async () => {
        try {
          const path=files[name]
          const value = name==='land' || name==='countries'
            ? await readBaseGeometry(path,abort.signal,async (signal,size)=>{
              const value=await readFile(path,signal,size)
              if(value.type!=='FeatureCollection' || !Array.isArray(value.features))throw new Error('Invalid '+name)
              return value as Collection
            }) as Collection
            : name==='cities'||name==='human' ? await readLocalJson<any>('data/'+path) : await readFile(path)
          if (disposed) return
          if (name === 'human') {
            if (!value.religion || !Array.isArray(value.religion.countries) || !Array.isArray(value.religion.categories)) throw new Error('Invalid human data')
            human = value as HumanData
          } else {
            if (value.type !== 'FeatureCollection' || !Array.isArray(value.features)) throw new Error(`Invalid ${name}`)
            const collection = value as Collection
            const normalized: Collection = {...collection, features: collection.features.map(feature => {
              if (name === 'rivers') return {...feature, properties: namedRiver(feature.properties)}
              if (feature.properties.center) return feature
              const geometry = feature.geometry
              const center = geometry.type === 'Point' ? geometry.coordinates as Coordinate
                : name === 'plates' ? boundaryReference(geometry) : undefined
              return center ? {...feature, properties: {...feature.properties, center}} : feature
            })}
            data[name] = normalized
            // Populate the picker as soon as decoding finishes. Waiting for
            // WebGL to paint the layer needlessly blocks local searches.
            if(name==='language-areas')current.current.onLanguageAreas?.(normalized.features.map(f=>f.properties))
            if (!['land', 'climate', 'religion', 'population'].includes(name)) catalogDirty = true
            // MapLibre destroys the style on context loss. Retain a response
            // that arrives in the meantime and submit it to the rebuilt source.
            if (restoring) await restoring
            if (disposed) return
            const source = map.getSource(name) as GeoJSONSource | undefined
            if (!source) throw new Error('Missing layer source')
            const paint = source.setData(normalized)
            if (name === 'countries') {
              const statistics = map.getSource('country-statistics') as GeoJSONSource
              await Promise.all([paint, statistics.setData({type:'FeatureCollection', features:normalized.features.map(
                feature => ({...feature,geometry:(feature.properties.statisticsGeometry as Geometry | undefined) || feature.geometry})
              )})])
            } else await paint
          }
          if (disposed) return
          loaded.add(name); failed.delete(name); scheduleRefresh(name); status()
        } catch (error) {
          if (!disposed && (error as Error).name !== 'AbortError') { failed.add(name); status() }
        } finally { pending.delete(name) }
      })()
      pending.set(name, request); return request
    }
    const ensure = async (names: string[],ids?:string[]) => {
      if(!current.current.layers.basins && basinStatus!=='off'){
        ++basinEpoch; readyOnRender=false; failedViewport=undefined; reportBasin('off')
        if(!failedBasinIds.size){failed.delete('basins');status()}
      }
      await Promise.allSettled([...new Set(names)].map(name=>load(name,ids)))
    }
    ensureRef.current = ensure
    const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
    const scheduleFrame = (callback: () => void) => {
      cancelAnimationFrame(frameRequest)
      frameRequest = requestAnimationFrame(() => { frameRequest = requestAnimationFrame(() => { if (!disposed) callback() }) })
    }
    const fit = (features: Feature[], duration = 850, vertex?:Coordinate) => {
      const bounds = geometryBounds(features)
      if (!bounds) return
      const padding = mapPadding(map.getContainer())
      if(vertex&&!outsideMercator(vertex[1])){
        // The reference is a real vertex, often off the box center. Each of
        // the two opposite corners must fit in half the available viewport.
        // One zoom level out halves both projected distances.
        const [west,south,east,north]=bounds
        const x=Math.min(east,Math.max(west,vertex[0]+360*Math.round(((west+east)/2-vertex[0])/360)))
        const center:Coordinate=[x,vertex[1]]
        const options={padding,absolutePadding:true}
        const sw=map.cameraForBounds([[west,south],center],options)?.zoom
        const ne=map.cameraForBounds([center,[east,north]],options)?.zoom
        if(sw!==undefined&&ne!==undefined){
          map.easeTo({center:vertex,zoom:Math.min(6.7,sw-1,ne-1),bearing:0,padding,duration:reducedMotion()?0:duration,essential:true})
          return
        }
      }
      if (bounds[2] - bounds[0] < .005 && bounds[3] - bounds[1] < .005) map.flyTo({center: [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2], zoom: 5.5, padding, duration: reducedMotion() ? 0 : duration, essential: true})
      else map.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], {padding, absolutePadding: true, maxZoom: 6.7, duration: reducedMotion() ? 0 : duration, essential: true})
    }
    const updateMeasurement = () => {
      const features: Feature[] = measurementPoints.map((coordinates, index) => ({type: 'Feature', geometry: {type: 'Point', coordinates}, properties: {label: String(index + 1)}}))
      const lines = greatCircleRoute(measurementPoints)
      if (lines.length) features.unshift({type: 'Feature', geometry: {type: 'MultiLineString', coordinates: lines}, properties: {}})
      writeOverlay('measurement', {type:'FeatureCollection', features})
      current.current.onMeasurement?.({distanceKm: routeDistance(measurementPoints), points: measurementPoints.map(point => [...point] as Coordinate)})
    }
    const sha256 = async (buffer: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(value => value.toString(16).padStart(2, '0')).join('')
    function loadElevationManifest(): Promise<ElevationManifest | null> {
      if (elevationManifestPromise) return elevationManifestPromise
      elevationManifestPromise = (async () => {
        try {
          const response = await fetch(`${import.meta.env.BASE_URL}elevation/source.json`, {signal: abort.signal})
          if (!response.ok) throw new Error('Elevation manifest unavailable')
          const manifest = await response.json() as ElevationManifest
          if (manifest.id !== 'mapzen-local-srtm-elevation' || !Array.isArray(manifest.regions)) throw new Error('Invalid elevation manifest')
          if (restoring) await restoring
          if (disposed) return null
          handle.elevation = manifest
          for (const region of manifest.regions) {
            const id = `elevation-${region.id}`
            if (!map.getSource(id)) map.addSource(id, {type: 'raster-dem', tiles: [`${location.origin}${import.meta.env.BASE_URL}elevation/${region.tileUrl}`], tileSize: region.tileSize, encoding: 'terrarium', minzoom: region.minzoom, maxzoom: region.maxzoom, bounds: region.bounds, attribution: manifest.attribution})
            if (!map.getLayer(id)) map.addLayer({id, type: 'hillshade', source: id, minzoom: 5, paint: {'hillshade-exaggeration': .55, 'hillshade-shadow-color': '#384435', 'hillshade-highlight-color': '#fffbe6', 'hillshade-accent-color': '#78836c', 'hillshade-illumination-direction': 315}}, 'population-raster')
          }
          failed.delete('elevation'); applyLayers(map, current.current.layers, current.current.opacity, current.current.thematic, current.current.topic); status()
          return manifest
        } catch (error) {
          if (!disposed && (error as Error).name !== 'AbortError') { elevationManifestPromise = null; failed.add('elevation'); status() }
          return null
        }
      })()
      return elevationManifestPromise
    }
    async function ensureElevation(coordinates: Coordinate) {
      if (!elevationCoverage.some(bounds => inside(coordinates, bounds))) return
      const manifest = await loadElevationManifest()
      const region = manifest?.regions.find(region => inside(coordinates, region.bounds))
      if (!region || elevationGrids.has(region.id)) return
      if (elevationPending.has(region.id)) return elevationPending.get(region.id)
      const request = (async () => {
        try {
          const response = await fetch(`${import.meta.env.BASE_URL}elevation/${region.grid.path}`, {signal: abort.signal})
          if (!response.ok) throw new Error('Elevation sample grid unavailable')
          const received = await response.arrayBuffer(), receivedHash = await sha256(received)
          // Vite and some static hosts send Content-Encoding:gzip, which fetch decodes.
          // Verify the exact decoded hash in that case; never decompress it twice.
          let buffer: ArrayBuffer
          if (receivedHash === region.grid.decodedSha256) buffer = received
          else if (receivedHash === region.grid.sha256) buffer = await new Response(new Blob([received]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
          else throw new Error('Elevation sample hash mismatch')
          if (buffer.byteLength !== region.grid.width * region.grid.height * 2 || await sha256(buffer) !== region.grid.decodedSha256) throw new Error('Elevation decoded hash mismatch')
          if (disposed) return
          elevationGrids.set(region.id, new DataView(buffer)); failed.delete(`elevation-${region.id}-samples`); status()
        } catch (error) {
          if (!disposed && (error as Error).name !== 'AbortError') { failed.add(`elevation-${region.id}-samples`); status() }
        } finally { elevationPending.delete(region.id) }
      })()
      elevationPending.set(region.id, request)
      return request
    }
    const handle: AtlasHandle = {
      map, data, resize:resizeMap,
      resolveFeature: async id => {
        const source = sourceForId(id)
        if (!source) return null
        await load(source,[id])
        if (disposed) return null
        if (source==='basins'?failedBasinIds.has(id):failed.has(source)) throw new Error('地点资料暂未能加载')
        const feature = indexedFeature(data[source],id)
        return feature ? {properties: {...feature.properties,geometryType:feature.geometry.type}, source} : null
      },
      locate: (selection, options) => {
        const duration=options?.animate===false?0:850
        preserveCameraOnResize=false
        const epoch = ++cameraRequestEpoch
        cancelAnimationFrame(frameRequest)
        pendingLocateEpoch = epoch
        pendingReframeCamera = undefined
        const allowEmptySelection = !current.current.selection
        const isCurrent = () => {
          const active = current.current.selection
          return !disposed && epoch === cameraRequestEpoch && (active
            ? active.card.id === selection.card.id && active.source === selection.source && active.featureId === selection.featureId
              && active.card.coordinates[0] === selection.card.coordinates[0] && active.card.coordinates[1] === selection.card.coordinates[1]
            : allowEmptySelection)
        }
        void ensure(sourcesForSelection(selection),selectionIds(selection)).then(() => {
          if (disposed || epoch !== cameraRequestEpoch) { if (pendingLocateEpoch === epoch) pendingLocateEpoch = undefined; return }
          scheduleFrame(() => {
            if (pendingLocateEpoch === epoch) pendingLocateEpoch = undefined
            if (!isCurrent()) return
            if (selection.transport) {
              const [west,south,east,north] = selection.transport.bounds
              map.resize()
              const target=map.cameraForBounds([[west,south],[east,north]],{padding:mapPadding(map.getContainer()),absolutePadding:true,maxZoom:10})
              if(target)map.easeTo({...target,duration:reducedMotion()?0:duration,essential:true})
              return
            }
            const features = featuresForSelection(data, selection), hasArea = features.some(feature => feature.geometry.type !== 'Point' && feature.geometry.type !== 'MultiPoint')
            // A generalized reference area can stop short of its real label point
            // (e.g. the Arctic). Fit both, without altering the displayed geometry.
            if (hasArea && selection.source === 'plates') fit(features,duration,selection.card.coordinates)
            else if (hasArea) fit([...features,point(selection.card.coordinates,{id:selection.card.id,name:selection.card.name,nameEn:selection.card.englishName})],duration)
            else {
              const peak = selection.card.category === 'mountains' && (selection.source === 'peaks' || sourcesForSelection(selection).some(source => ['peaks', 'summits'].includes(source)))
              const covered = elevationCoverage.some(bounds => inside(selection.card.coordinates, bounds))
              map.flyTo({center: selection.card.coordinates, zoom: selection.card.mapZoom ?? (peak ? covered ? 9 : 6.5 : selection.card.category === 'climate' ? 3 : 4.5), padding: mapPadding(map.getContainer()), duration: reducedMotion() ? 0 : duration, essential: true})
            }
          })
        })
      },
      reframe: (selection, camera, display) => {
        if (camera) {
          preserveCameraOnResize=true
          ++cameraRequestEpoch; pendingLocateEpoch = undefined
          pendingReframeCamera = camera
          if ((display ?? current.current.display).terrain3d) onlineRef.current?.setRequestedPitch(camera.pitch ?? 0)
        } else if (pendingLocateEpoch === cameraRequestEpoch) {
          // A pending locate will read the latest panel padding when its data
          // arrives. A sheet resize must not replace that requested location.
          return
        }
        const epoch = cameraRequestEpoch
        // A React sheet/layout effect can follow URL restoration in the same frame.
        // Keep its explicit camera until the panel layout has actually been applied.
        const requested = camera || pendingReframeCamera
        scheduleFrame(() => {
          if (epoch !== cameraRequestEpoch) return
          const target = requested?.center || (!preserveCameraOnResize?selection?.card.coordinates:undefined) || [map.getCenter().lng, map.getCenter().lat] as Coordinate
          map.jumpTo({center: target, zoom: requested?.zoom ?? map.getZoom(), bearing: requested?.bearing ?? map.getBearing(), pitch: (display ?? current.current.display).terrain3d ? requested?.pitch ?? map.getPitch() : 0, padding: mapPadding(map.getContainer())})
          if (pendingReframeCamera === requested) pendingReframeCamera = undefined
        })
      },
      focusView: view => {
        preserveCameraOnResize=false
        ++cameraRequestEpoch
        cancelAnimationFrame(frameRequest);pendingLocateEpoch=undefined;pendingReframeCamera=undefined
        map.stop()
        // Closing the landscape panel widens the canvas before its ResizeObserver fires.
        map.resize()
        const target=map.cameraForBounds(view==='china'?[[73,17],[136,54]]:[[-179,-58],[179,82]],{padding:mapPadding(map.getContainer()),absolutePadding:true,maxZoom:view==='china'?3.4:1.5})
        if(target)map.easeTo({...target,duration:reducedMotion()?0:800,essential:true})
      },
      retry: async () => {
        if (contextLost) {
          recovery.current = {
            camera: {center:map.getCenter().toArray(), zoom:map.getZoom(), bearing:map.getBearing(), pitch:map.getPitch()},
            measurement: measurementPoints,
            relations: relationIds,
          }
          current.current.onStatus('loading')
          setAttempt(value => value + 1)
          return
        }
        onlineRef.current?.retry()
        transportRef.current?.retry()
        const retries = [...failed]
        await ensure(retries.filter(name => name!=='basins' && files[name]))
        if(retries.includes('basins') && current.current.layers.basins)await loadBasins([],true)
        if(failedBasinIds.size)await loadBasins([...failedBasinIds])
        if (retries.includes('elevation')) await loadElevationManifest()
        for (const region of handle.elevation?.regions || []) if (retries.includes(`elevation-${region.id}-samples`)) await ensureElevation([(region.bounds[0] + region.bounds[2]) / 2, (region.bounds[1] + region.bounds[3]) / 2])
        // Raster requests are owned by MapLibre; resetting their public URL list
        // retries failed tiles without destroying the map or downloaded GeoJSON.
        const rasters: [string, string][] = [['relief', `${location.origin}${import.meta.env.BASE_URL}terrain/{z}/{x}/{y}.jpg`], ['population-raster', `${location.origin}${import.meta.env.BASE_URL}population/{z}/{x}/{y}.png`], ...(handle.elevation?.regions || []).map(region => [`elevation-${region.id}`, `${location.origin}${import.meta.env.BASE_URL}elevation/${region.tileUrl}`] as [string, string])]
        for (const [id, url] of rasters) if (map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none') (map.getSource(id) as maplibre.RasterTileSource | undefined)?.setTiles([url])
        if (retries.includes('measurement')) updateMeasurement()
        refresh(); status()
      },
      showRelations: async (ids, options) => {
        const epoch = ++cameraRequestEpoch
        map.stop()
        cancelAnimationFrame(frameRequest); pendingLocateEpoch = undefined
        pendingReframeCamera = undefined
        const next = [...new Set(ids)]
        const changed = next.length !== relationIds.length || next.some((id,index)=>id !== relationIds[index])
        relationIds = next
        // Replace the previous theme immediately, even while its new data loads.
        updateRelations()
        // Avoid rebuilding the label tiles for camera-only share links.
        if (changed) drawPlaces()
        const names = relationSources(relationIds)
        await ensure(names,relationIds.flatMap(id=>featureBindings[id]||[id]))
        if (disposed || epoch !== cameraRequestEpoch) return
        const features = updateRelations()
        if (features.length && options?.fit !== false) scheduleFrame(() => { if (epoch === cameraRequestEpoch) fit(features, 700) })
      },
      clearMeasurement: () => { measurementPoints = []; updateMeasurement() },
      ensureElevation,
      sampleElevation: coordinates => {
        const region = handle.elevation?.regions.find(region => inside(coordinates, region.bounds))
        if (!region) return null
        const grid = elevationGrids.get(region.id)
        if (!grid) return null
        const size = 256 * 2 ** region.grid.zoom
        const x = Math.floor((coordinates[0] + 180) / 360 * size - region.grid.tileX * 256)
        const y = Math.floor((1 - Math.asinh(Math.tan(coordinates[1] * Math.PI / 180)) / Math.PI) / 2 * size - region.grid.tileY * 256)
        if (x < 0 || x >= region.grid.width || y < 0 || y >= region.grid.height) return null
        const value = grid.getInt16((y * region.grid.width + x) * 2, true)
        return value === -32768 ? null : value
      },
    }
    async function setup() {
      // A style error may never be followed by load. Offer a retry on a
      // stalled start too, without discarding a late successful first frame.
      if (!map.isStyleLoaded()) await new Promise<void>(resolve => {
        const timer=window.setTimeout(()=>{
          if(!disposed&&!contextLost)current.current.onStatus('地图样式加载超时。已保留阅读内容，请重试。')
        },15000)
        function finish(){
          clearTimeout(timer)
          map.off('load',finish)
          abort.signal.removeEventListener('abort',finish)
          resolve()
        }
        abort.signal.addEventListener('abort',finish,{once:true})
        map.on('load',finish)
      })
      if (disposed) return
      addAtlasLayers(map, current.current.opacity)
      const transport = createTransportMap(map, error => {
        if (error) failed.add('transport'); else failed.delete('transport')
        status()
      })
      transportRef.current = transport
      transport.update(current.current.layers, current.current.appearance, current.current.selectedTransportId ?? current.current.selection?.transport?.id)
      onlineRef.current = createOnlineMap(map, state => current.current.onOnlineStatus(state), current.current.appearance)
      if (props.display.terrain3d) onlineRef.current.setRequestedPitch(camera.pitch ?? 0)
      applyMapAppearance(map,current.current.appearance)
      initialized = true; if(!props.embedded)window.__terraAtlas = handle; refresh()
      const pick = (point: maplibre.Point, lng: number) => pickMapFeature(
        map, point, lng, current.current.onTransportSelect ? transport : undefined, props.embedded,
      )
      map.on('click', event => {
        if(contextLost || current.current.mode==='route')return
        // Clicks on an adjacent world copy refer to the same canonical place.
        const coordinates: Coordinate = [wrapLongitude(event.lngLat.lng), event.lngLat.lat]
        if (current.current.mode === 'measure') { measurementPoints.push(coordinates); updateMeasurement(); return }
        if (current.current.mode === 'probe') { current.current.onProbe?.({coordinates}); return }
        const feature = pick(event.point, event.lngLat.lng)
        if (!feature) { current.current.onProbe?.({coordinates}); return }
        if (feature.source === 'transport') {
          current.current.onTransportSelect?.(feature.properties.id, coordinates)
          return
        }
        const raw = feature.properties as GeoProperties
        if (typeof raw.topicMemberId === 'string') {
          const card = cardsById.get(raw.topicMemberId)
          if (card) { current.current.onSelect({card}); return }
        }
        const source = feature.source === 'places' ? typeof raw.geoSource === 'string' ? raw.geoSource : sourceForId(raw.id) || 'regions' : feature.source
        const sourceFeature = indexedFeature(data[source],raw.id)
        const label = sourceFeature ? undefined
          : source === 'marine-regions' ? marineLabels.find(item=>item.id===raw.id)
          : source === 'regions' ? naturalLabels.find(item=>item.id===raw.id) : undefined
        const properties:GeoProperties = label ? {...label,center:label.center as Coordinate}
          : {...(sourceFeature?.properties || raw),geometryType:sourceFeature?.geometry.type || feature.geometry.type}
        if (feature.source === 'climate') {
          const card = cardsById.get(`climate-${String(properties.family).toLowerCase()}`)
          if (card) current.current.onSelect({card: {...card, coordinates}, source: 'climate', featureId: properties.id, subtype: `${properties.code} · ${properties.name}`})
        } else {
          const card = cardsById.get(properties.id) || matchCard(properties)
          current.current.onSelect(card ? {card, ...(feature.source !== 'places' ? {source, featureId: properties.id, geographic: true} : {})}
            : {card: dataCard(properties, properties.center || coordinates, source), source, featureId: properties.id, geographic: true})
        }
      })
      const hover=document.createElement('div')
      hover.className='atlas-hover-name'
      abort.signal.addEventListener('abort', () => hover.remove(), {once: true})
      hover.hidden=true
      hover.setAttribute('aria-hidden','true')
      map.getContainer().append(hover)
      const hideHover=()=>{
        cancelAnimationFrame(hoverFrame);hoverFrame=0
        hover.hidden=true
        if(current.current.mode!=='route')map.getCanvas().style.cursor=current.current.mode&&current.current.mode!=='explore'?'crosshair':''
      }
      map.on('movestart',hideHover)
      map.on('webglcontextlost', hideHover)
      map.getCanvas().addEventListener('mouseleave',hideHover,{signal:abort.signal})
      map.on('mousemove',event=>{
        if(current.current.mode&&current.current.mode!=='explore'||map.isMoving()||!matchMedia('(hover:hover)').matches){
          hideHover();return
        }
        pointer=event.point
        if(hoverFrame)return
        hoverFrame=requestAnimationFrame(()=>{
          hoverFrame=0
          if(disposed||contextLost||map.isMoving()||!pointer)return
          const feature=pick(pointer,map.unproject(pointer).lng)
          const member = feature?.properties?.topicMemberId
          const name = (member && cardsById.get(member)?.name) || feature?.properties?.name || feature?.properties?.nameEn
          map.getCanvas().style.cursor=feature?'pointer':''
          hover.hidden=!name
          if(name){
            hover.textContent=String(name)
            hover.style.left=Math.max(0,Math.min(pointer.x+12,map.getContainer().clientWidth-hover.offsetWidth-4))+'px'
            hover.style.top=Math.max(0,Math.min(pointer.y+14,map.getContainer().clientHeight-hover.offsetHeight-4))+'px'
          }
        })
      })
      await ensure(['land', 'countries'])
      if (disposed) return
      if (previous) {
        recovery.current = null
        updateMeasurement()
        if (relationIds.length) void handle.showRelations(relationIds, {fit:false})
      }
      readyReported = true; current.current.onReady(handle); status(); emitVisible()
      void ensure(layerSources(current.current.layers,current.current.thematic))
      const selection=current.current.selection
      if(selection)void ensure(sourcesForSelection(selection),selectionIds(selection))
    }
    void setup().catch(error => { if (!disposed && (error as Error).name !== 'AbortError') current.current.onStatus('地图初始化失败。已保留知识内容，请重试。') })
    let resizeDeferred=false
    function resizeMap(){
      const element=map.getContainer(),style=getComputedStyle(element)
      // Full reading hides the left map; keep its camera and last usable size.
      if(disposed||contextLost||!element.clientWidth||!element.clientHeight||style.visibility==='hidden'||style.display==='none')return
      map.resize()
      if(!initialized)return
      const selection=current.current.selection
      if(preserveCameraOnResize){handle.reframe(null);return}
      if(!matchMedia(landscapeLayoutQuery).matches){if(selection)handle.reframe(selection);return}
      // Updating padding with jumpTo interrupts the current camera animation.
      // Let terrain tilt / navigation finish before reframing a resized sidebar.
      if(map.isMoving()){
        if(!resizeDeferred){resizeDeferred=true;map.once('moveend',()=>{resizeDeferred=false;resizeMap()})}
        return
      }
      const padding=mapPadding(element)
      map.jumpTo({padding})
      if(selection){
        const point=map.project(selection.card.coordinates)
        if(point.x<padding.left||point.x>element.clientWidth-padding.right||point.y<padding.top||point.y>element.clientHeight-padding.bottom)handle.reframe(selection)
      }
    }
    const resize = new ResizeObserver(resizeMap)
    resize.observe(container.current!)
    return () => {
      releaseStyle?.()
      disposed = true; cancelAnimationFrame(hoverFrame); cancelAnimationFrame(refreshFrame); abort.abort(); cancelAnimationFrame(frameRequest); resize.disconnect(); onlineRef.current?.destroy(); onlineRef.current = null; transportRef.current = null; map.remove(); mapRef.current = null; ensureRef.current = null; religionRef.current = null
      relationRef.current = null; selectionRef.current = null
      if (window.__terraAtlas === handle) delete window.__terraAtlas
    }
  }, [attempt])
  useEffect(() => {
    const map = mapRef.current
    if (!map?.getLayer('relief')) return
    applyLayers(map, props.layers, props.opacity, props.thematic, props.topic)
  }, [props.layers, props.opacity, props.thematic, props.topic])
  useEffect(() => {
    if (!mapRef.current?.getLayer('relief')) return
    void ensureRef.current?.(layerSources(props.layers,props.thematic))
  }, [props.layers,props.thematic?.languageMode])
  useEffect(() => {
    if (!mapRef.current?.getLayer('relief')) return
    transportRef.current?.update(props.layers,props.appearance,props.selectedTransportId ?? props.selection?.transport?.id)
  }, [props.layers,props.appearance,props.selectedTransportId,props.selection?.transport?.id])
  useEffect(()=>{relationRef.current?.()},[props.topic])
  useEffect(() => { religionRef.current?.() }, [props.thematic?.religion])
  useEffect(() => {
    if (mapRef.current?.getLayer('relief')) onlineRef.current?.update(props.display)
  }, [props.display])
  useEffect(() => {
    if (mapRef.current?.getLayer('relief')) onlineRef.current?.setAppearance(props.appearance)
  }, [props.appearance])
  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('selection')) return
    selectionRef.current?.()
    if (props.selection) void ensureRef.current?.(sourcesForSelection(props.selection),selectionIds(props.selection))
  }, [props.selection])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (props.mode === 'measure'||props.mode==='route') map.doubleClickZoom.disable(); else map.doubleClickZoom.enable()
    map.getCanvas().style.cursor = props.mode && props.mode !== 'explore' ? 'crosshair' : ''
  }, [props.mode, attempt])
  return <div ref={container} className="atlas-map" aria-label={props.embedded?'配图中的交互式地理地图':'交互式地理地图'} data-testid="atlas-map" data-embedded={props.embedded||undefined}/>
}
