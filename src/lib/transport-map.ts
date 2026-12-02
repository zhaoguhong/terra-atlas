import type {ExpressionSpecification, FilterSpecification, ErrorEvent, VectorTileSource, LayerSpecification, Map as GLMap, MapGeoJSONFeature, Point} from 'maplibre-gl'
import type {LayerState, ResolvedAppearance, TransportKind} from '../types'
import {registerTransportProtocol, resetTransportArchive} from './transport-protocol'
import {transportClasses} from './transport-style'

// Draw broad highway casings beneath thinner rails when their corridors overlap.
const kinds: TransportKind[] = ['expressway', 'rail', 'highspeed']
const source = 'transport'
const sourceLayer = 'routes'

// Stable Natural Earth city IDs; use a small set of hubs at the national scale.
const hubIds = [
  'city-ne-1159151595', // 北京
  'city-ne-1159151605', // 上海
  'city-ne-1159151331', // 广州
  'city-ne-1159151533', // 成都
  'city-ne-1159151367', // 武汉
  'city-ne-1159151375', // 郑州
  'city-ne-1159151363', // 西安
  'city-ne-1159151321', // 兰州
  'city-ne-1159151531', // 乌鲁木齐
  'city-ne-1159151371', // 昆明
  'city-ne-1159151397', // 哈尔滨
  'city-ne-1159151377', // 沈阳
  'city-ne-1159151323', // 南宁
  'city-ne-1159150879', // 拉萨
  'city-ne-1159151567', // 台北
]
const promotedCities = new WeakSet<GLMap>()
function transportHubView(map:GLMap, layers:LayerState, exploring:boolean) {
  if (!exploring || !layers.cities || map.getZoom()>=5 || !kinds.some(kind=>layers[transportClasses[kind].layer])) return false
  const {lng,lat}=map.getCenter()
  // On short landscape screens the padded national view can center east of China.
  return (lng>=73 && lng<=136 && lat>=17 && lat<=54) || map.getBounds().contains([104,35])
}

export function hubViewChanged(map:GLMap, layers:LayerState, exploring:boolean) {
  return promotedCities.has(map)!==transportHubView(map,layers,exploring)
}

export function filterCities(map:GLMap, layers:LayerState, exploring:boolean) {
  const zoom=map.getZoom()
  const overview=transportHubView(map,layers,exploring)
  const byZoom:ExpressionSpecification=['<=',['get','minZoom'],zoom]
  const hub:ExpressionSpecification=['in',['get','id'],['literal',hubIds]]
  const filter:FilterSpecification=overview ? hub : byZoom
  for (const id of ['city-dots','city-labels','city-hit']) if (map.getLayer(id)) map.setFilter(id,filter)
  if (map.getLayer('relations-area') && overview!==promotedCities.has(map)) {
    // Labels closer to the top of the style win symbol collisions. Restore the
    // original position when returning to a topic or zooming into a region.
    map.moveLayer('city-labels',overview?'relations-area':'city-hit')
    map.setLayoutProperty('city-labels','text-variable-anchor',overview?['top','bottom','left','right']:undefined)
    map.setLayoutProperty('city-labels','text-padding',overview?3:8)
    map.setLayoutProperty('city-labels','symbol-sort-key',overview?['case',['in',['get','id'],['literal',hubIds.slice(0,6)]],0,1]:undefined)
    if (overview) promotedCities.add(map); else promotedCities.delete(map)
  }
  return overview
}

const palettes = {
  light: {roadCenter:'#fff1bb', halo:'#fffbec', selected:'#582459'},
  dark: {roadCenter:'#453114', halo:'#192922', selected:'#fff0a8'},
}
const zoomWidth = (overview:number, regional:number, local:number):ExpressionSpecification =>
  ['interpolate',['linear'],['zoom'],2,overview,5.5,regional,10,local]
const kindIs = (kind: TransportKind):ExpressionSpecification => ['==', ['get','kind'], kind]
const labelText: ExpressionSpecification = ['case',
  ['all', ['==',['get','kind'],'expressway'], ['!=',['coalesce',['get','ref'],''],'']], ['get','ref'],
  ['get','name'],
]

function styleLayers(appearance:ResolvedAppearance): LayerSpecification[] {
  const palette = palettes[appearance]
  const routeColor = (kind:TransportKind) => appearance === 'dark' ? transportClasses[kind].dark : transportClasses[kind].color
  const result: LayerSpecification[] = []
  for (const kind of kinds) {
    const filter:FilterSpecification = ['all',kindIs(kind),['any',['==',['get','major'],true],['>=',['zoom'],5]]]
    const paint = {
      'line-color':routeColor(kind),
      'line-width':kind === 'highspeed' ? zoomWidth(.9,1.7,3.7) : kind === 'rail' ? zoomWidth(.7,1.4,2.6) : zoomWidth(.75,1.65,3.9),
    }
    result.push({
      id:'transport-line-'+kind, type:'line', source, 'source-layer':sourceLayer, filter,
      layout:{'line-cap':kind === 'rail' ? 'butt' : 'round', 'line-join':'round'},
      paint:kind === 'rail' ? {...paint,'line-dasharray':[3,1.8]} : paint,
    })
    if (kind === 'expressway') result.push({
      id:'transport-road-center', type:'line', source, 'source-layer':sourceLayer, filter, minzoom:7,
      layout:{'line-cap':'round','line-join':'round'},
      paint:{'line-color':palette.roadCenter,'line-width':zoomWidth(0,.25,1.45)},
    })
  }
  for (const halo of [true,false]) result.push({
    id:halo ? 'transport-selected-halo' : 'transport-selected', type:'line', source, 'source-layer':sourceLayer,
    filter:['==',['get','id'],''],
    layout:{'line-cap':'round','line-join':'round'},
    paint:{'line-color':halo ? palette.halo : palette.selected,
      'line-width':halo ? zoomWidth(4.3,6,8.5) : zoomWidth(2.4,3.4,5)},
  })
  for (const kind of kinds) result.push({
    id:'transport-label-'+kind, type:'symbol', source, 'source-layer':sourceLayer, minzoom:6,
    filter:['all',kindIs(kind),['!=',['get','unnamed'],true]],
    layout:{'symbol-placement':'line','symbol-spacing':300,'text-field':labelText,'text-font':['sans-serif'],
      'text-size':zoomWidth(10,11,13),'text-offset':[0,-.7],'text-padding':6,'text-max-angle':25,
      'symbol-sort-key':['case',['==',['get','major'],true],0,1]},
    paint:{'text-color':routeColor(kind),'text-halo-color':palette.halo,'text-halo-width':1.7},
  })
  return result
}

export function createTransportMap(map:GLMap, onFailure:(failed:boolean)=>void) {
  const url = new URL(import.meta.env.BASE_URL+'data/transport/network.pmtiles',location.href).href
  const archiveUrl = 'pmtiles://'+url
  let hitLayers:string[] = [], lineLayers:string[] = [], labelLayers:string[] = []
  let currentAppearance: ResolvedAppearance | undefined, currentKinds = '', currentSelection: string | undefined
  let failed=false
  let styles: LayerSpecification[] = []

  function update(layers:LayerState, appearance:ResolvedAppearance, selected?:string) {
    const visible = kinds.filter(kind=>layers[transportClasses[kind].layer]), key=visible.join(',')
    if (key===currentKinds && selected===currentSelection && appearance===currentAppearance) return
    const appearanceChanged=appearance!==currentAppearance, selectionChanged=selected!==currentSelection || key!==currentKinds
    currentKinds=key; currentSelection=selected; currentAppearance=appearance
    if (!visible.length) {
      if (map.getSource(source)) {
        if (failed || !map.isSourceLoaded(source)) resetTransportArchive(url)
        for (const spec of styles) map.removeLayer(spec.id)
        map.removeSource(source)
      }
      if (failed) { failed=false; onFailure(false) }
      styles=[]; lineLayers=[]; labelLayers=[]; hitLayers=[]
      return
    }
    if (!styles.length || appearanceChanged) styles=styleLayers(appearance)
    if (!map.getSource(source)) {
      registerTransportProtocol()
      map.addSource(source,{type:'vector',url:archiveUrl})
      for (const spec of styles) map.addLayer(spec,'city-dots')
    } else if (appearanceChanged) {
      for (const spec of styles) for (const [property,value] of Object.entries(spec.paint || {})) {
        if (property.endsWith('color')) map.setPaintProperty(spec.id,property as 'line-color'|'text-color'|'text-halo-color',value)
      }
    }
    if (!selectionChanged) return
    for (const kind of kinds) {
      for (const id of ['transport-line-'+kind,'transport-label-'+kind,...(kind==='expressway'?['transport-road-center']:[])]) {
        map.setLayoutProperty(id,'visibility',visible.includes(kind)?'visible':'none')
      }
    }
    const filter:FilterSpecification=['all',['==',['get','id'],selected||''],['in',['get','kind'],['literal',visible]]]
    for (const id of ['transport-selected','transport-selected-halo']) map.setFilter(id,filter)
    lineLayers=visible.map(kind=>'transport-line-'+kind)
    if (selected) lineLayers.push('transport-selected')
    labelLayers=visible.map(kind=>'transport-label-'+kind)
    hitLayers=[...lineLayers,...labelLayers]
  }

  function pick(point:Point, longitude:number, radius:number):string|undefined {
    if (!lineLayers.length) return
    const label=map.queryRenderedFeatures(point,{layers:labelLayers})[0]
    if (label) return label.properties.id
    const candidates=map.queryRenderedFeatures([[point.x-radius,point.y-radius],[point.x+radius,point.y+radius]],{layers:lineLayers})
    let closest:string|undefined, shortest=Infinity
    for (const feature of candidates) {
      const distance = lineDistance(map, feature, point, longitude)
      if (distance<shortest) { shortest=distance; closest=feature.properties.id }
    }
    return shortest<=radius*radius ? closest : undefined
  }

  return {
    update, pick,
    hitLayers:()=>hitLayers,
    handleError(event:ErrorEvent) {
      if ((event as ErrorEvent & {sourceId?:string}).sourceId!==source) return false
      if (!failed && map.getSource(source)) { failed=true; onFailure(true) }
      return true
    },
    retry() {
      if (!failed) return
      resetTransportArchive(url)
      failed=false; onFailure(false)
      ;(map.getSource(source) as VectorTileSource|undefined)?.setUrl(archiveUrl)
    },
  }
}

// Vector tiles clip routes at their boundaries. Compare each visible piece in
// screen pixels so a wide touch target still chooses the nearer parallel line.
function lineDistance(map:GLMap, feature:MapGeoJSONFeature, point:Point, longitude:number) {
  const geometry=feature.geometry
  const lines=geometry.type==='LineString'?[geometry.coordinates]:geometry.type==='MultiLineString'?geometry.coordinates:[]
  let shortest=Infinity
  for (const line of lines) {
    let prev:Point|undefined
    for (const [lng,lat] of line) {
      const next=map.project([lng+360*Math.round((longitude-lng)/360),lat])
      if (prev) {
        const dx=next.x-prev.x, dy=next.y-prev.y, length=dx*dx+dy*dy
        const t=length?Math.max(0,Math.min(1,((point.x-prev.x)*dx+(point.y-prev.y)*dy)/length)):0
        const x=prev.x+t*dx-point.x, y=prev.y+t*dy-point.y
        shortest=Math.min(shortest,x*x+y*y)
      }
      prev=next
    }
  }
  return shortest
}
