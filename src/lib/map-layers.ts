import type {Map as GLMap, ExpressionSpecification} from 'maplibre-gl'
import type {FeatureCollection, Geometry, Feature} from 'geojson'
import type {GeoProperties, LayerState, ThematicState, Topic} from '../types'
import {categoryInfo} from './catalog'
import {filterCities} from './transport-map'
import {TOPIC_MEMBER_COLOR, TOPIC_SELECTED_COLOR} from './topic-presentation'
import {basePalette, climateGroups, languageFamilies, languageOverview, areaLanguageColors,
  languageMembers, languageColor, otherLanguageColor, thematicModes} from './map-presentation'

type Collection = FeatureCollection<Geometry, GeoProperties>
const empty: Collection = { type: 'FeatureCollection', features: [] }
export const files: Record<string, string> = {
  land: 'land.geojson', countries: 'countries.geojson', regions: 'regions.geojson', rivers: 'rivers.geojson',
  lakes: 'lakes.geojson', peaks: 'peaks.geojson', summits: 'theme-peaks.geojson', climate: 'climate.geojson',
  provinces: 'learning-provinces.geojson', languages: 'learning-languages.geojson.gz', 'language-areas':'language-areas.geojson.gz',
  human: 'learning-human.json',
  cities:'auxiliary-cities.geojson',basins:'auxiliary-basins.geojson.gz',plates:'auxiliary-plates.geojson',
  'study-regions':'china-reference-regions.geojson',
  'marine-regions':'marine-reference-regions.geojson',
  'strait-regions':'strait-reference-regions.geojson',
  'landform-regions':'landform-reference-regions.geojson',
}

const categoryColor=(property:string,categories:readonly {id:string;color:string}[],fallback:string):ExpressionSpecification=>categories.length?['match',['get',property],categories[0].id,categories[0].color,...categories.slice(1).flatMap(category=>[category.id,category.color]),fallback]:['literal',fallback]

export function applyLayers(map: GLMap, layers: LayerState, opacity: number, thematic?: ThematicState, topic?:Topic|null) {
  const modes=thematicModes(thematic),languagePoints=layers.language&&modes.languageMode==='points'
  const visibility: Record<string, boolean> = {
    relief: layers.terrain, 'country-borders': layers.borders, 'country-hit': layers.religion || layers.language || layers.provinces,
    'river-lines': layers.rivers, 'river-hit': layers.rivers, 'lake-fill': layers.lakes, 'lake-lines': layers.lakes,
    'climate-fill': layers.climate, 'population-raster': layers.population, 'religion-fill': layers.religion,
    'province-fill': layers.provinces, 'province-lines': layers.provinces, 'province-labels': layers.provinces,
    'language-dots': languagePoints, 'language-labels': languagePoints, 'language-overview-fill':layers.language&&modes.languageMode==='overview', 'language-area-fill':layers.language&&!languagePoints&&modes.languageMode!=='overview', 'language-area-lines':layers.language&&!languagePoints&&modes.languageMode!=='overview', 'grid-lines': layers.grid, 'grid-labels': layers.grid,
    'city-dots':layers.cities,'city-labels':layers.cities,'city-hit':layers.cities,
    'basin-fill':layers.basins,'basin-lines':layers.basins,'plate-lines':layers.plates,'plate-hit':layers.plates,
  }
  Object.entries(visibility).forEach(([id, show]) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none') })
  filterMapPlaces(map,layers,topic)
  for (const id of ['elevation-everest', 'elevation-fuji']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', layers.terrain ? 'visible' : 'none')
  if (map.getLayer('climate-fill')) {
    map.setPaintProperty('climate-fill', 'fill-opacity', opacity)
    map.setPaintProperty('climate-fill','fill-color',modes.climateMode==='types'?['get','color']:categoryColor('family',climateGroups,'#8c9692'))
  }
  const humanOpacity = thematic?.opacity ?? .65
  if (map.getLayer('population-raster')) map.setPaintProperty('population-raster', 'raster-opacity', humanOpacity)
  if (map.getLayer('religion-fill')) map.setPaintProperty('religion-fill', 'fill-opacity', ['case', ['==', ['get', 'eligible'], true], humanOpacity, 0])
  const selectedFamily=thematic?.language&&thematic.language!=='all'?thematic.language:null
  const selectedLanguage=modes.languageId!=='all'?modes.languageId:null
  const familyColor:ExpressionSpecification=selectedFamily?['literal',languageFamilies.find(family=>family.id===selectedFamily)?.color||'#5878b5']:categoryColor('familyId',languageFamilies,otherLanguageColor)
  const areaColor:ExpressionSpecification=selectedLanguage?['literal',languageColor(selectedLanguage)===otherLanguageColor?'#5878b5':languageColor(selectedLanguage)]:modes.languageMode==='families'?familyColor:categoryColor('glottocode',areaLanguageColors,otherLanguageColor)
  for (const id of ['language-dots','language-labels','language-area-fill','language-area-lines']) if(map.getLayer(id)) {
    const filters:ExpressionSpecification[]=[]
    if(selectedFamily)filters.push(['==',['get','familyId'],selectedFamily])
    if(selectedLanguage)filters.push(['in',['get','glottocode'],['literal',languageMembers(selectedLanguage)]])
    map.setFilter(id,filters.length?['all',...filters]:null)
  }
  if(map.getLayer('language-dots'))map.setPaintProperty('language-dots','circle-color',selectedLanguage?['literal',languageColor(selectedLanguage)===otherLanguageColor?'#5878b5':languageColor(selectedLanguage)]:familyColor)
  if(map.getLayer('language-area-fill')){map.setPaintProperty('language-area-fill','fill-color',areaColor);map.setPaintProperty('language-area-fill','fill-opacity',humanOpacity)}
  if(map.getLayer('language-overview-fill')) {
    const countries=languageOverview.countries.filter(country=>country.displayId&&(selectedLanguage===null||country.displayId===selectedLanguage))
    map.setFilter('language-overview-fill',['in',['get','id'],['literal',countries.map(country=>country.countryId)]])
    map.setPaintProperty('language-overview-fill','fill-color',categoryColor('id',countries.map(country=>({id:country.countryId,color:languageColor(country.displayId!)})),otherLanguageColor))
    map.setPaintProperty('language-overview-fill','fill-opacity',humanOpacity)
  }
}

export function filterMapPlaces(map: GLMap, layers: LayerState, topic?: Topic | null) {
  const transportOverview = filterCities(map, layers, !topic)
  const enabled = layers.language?[]:Object.keys(categoryInfo).filter(k => k === 'regions' ? layers.provinces || layers.borders : layers[k as keyof LayerState])
  const shownAtZoom: ExpressionSpecification = ['<=', ['coalesce', ['get', 'minZoom'], 4], map.getZoom()]
  for (const id of ['place-dots', 'place-labels', 'place-hit']) if (map.getLayer(id)) {
    const filters: ExpressionSpecification[] = [['in', ['get', 'category'], ['literal', enabled]], shownAtZoom]
    if (transportOverview) filters.push(['any',['!=',['get','rank'],1],['in',['get','id'],['literal',['tian-shan','qinling','qilian','tibetan-plateau','sichuan-basin','yangtze','yellow-river']]]])
    if (id === 'place-dots') filters.push(['any', ['==', ['get', 'curated'], true], ['==', ['get', 'geoSource'], 'peaks']])
    // A hidden label has no dot. Do not let its invisible anchor intercept
    // clicks meant for an underlying river, lake or drainage area.
    if (id === 'place-hit') filters.push(['!', ['in', ['get', 'geoSource'], ['literal', ['regions','marine-regions']]]])
    map.setFilter(id, ['all', ...filters])
  }
}

function grid(): Collection {
  const features: Feature<Geometry, GeoProperties>[] = []
  for (let longitude = -180; longitude <= 180; longitude += 30) features.push({type: 'Feature', geometry: {type: 'LineString', coordinates: [[longitude, -85], [longitude, 85]]}, properties: {id: `longitude-${longitude}`, name: `${Math.abs(longitude)}°${longitude < 0 ? 'W' : longitude > 0 ? 'E' : ''}`, nameEn: '', special: false}})
  for (const latitude of [...Array.from({length: 11}, (_, i) => i * 15 - 75), -23.436, 23.436]) {
    const name = latitude === 0 ? '赤道 0°' : latitude === 23.436 ? '北回归线 ≈23.44°N' : latitude === -23.436 ? '南回归线 ≈23.44°S' : `${Math.abs(latitude)}°${latitude < 0 ? 'S' : 'N'}`
    const properties = {id: `latitude-${latitude}`, name, nameEn: '', special: latitude === 0 || Math.abs(latitude) === 23.436}
    features.push({type: 'Feature', geometry: {type: 'LineString', coordinates: [[-180, latitude], [180, latitude]]}, properties})
    features.push({type:'Feature', geometry:{type:'Point', coordinates:[0,latitude]}, properties})
  }
  return {type: 'FeatureCollection', features}
}

export function addAtlasLayers(map: GLMap, opacity: number) {
  const day = basePalette.light
  for (const name of Object.keys(files).filter(name => name!=='human')) map.addSource(name, {type: 'geojson', data: empty})
  for (const name of ['places', 'selection', 'relations', 'relation-labels', 'religion', 'measurement', 'country-statistics']) map.addSource(name, {type: 'geojson', data: empty})
  map.addSource('grid', {type: 'geojson', data: grid()})
  map.addSource('relief', {type: 'raster', tiles: [`${location.origin}${import.meta.env.BASE_URL}terrain/{z}/{x}/{y}.jpg`], tileSize: 512, minzoom: 0, maxzoom: 4})
  map.addSource('population-raster', {type: 'raster', tiles: [`${location.origin}${import.meta.env.BASE_URL}population/{z}/{x}/{y}.png`], tileSize: 256, minzoom: 0, maxzoom: 3})
  map.addLayer({id: 'land-fill', type: 'fill', source: 'land', paint: {'fill-color': '#e6e6d4'}})
  map.addLayer({id: 'relief', type: 'raster', source: 'relief', paint: {'raster-opacity': .76, 'raster-fade-duration': 120, 'raster-saturation': -.16}})
  map.addLayer({id: 'population-raster', type: 'raster', source: 'population-raster', paint: {'raster-opacity': .65, 'raster-resampling': 'nearest', 'raster-fade-duration': 0}})
  map.addLayer({id: 'religion-fill', type: 'fill', source: 'religion', paint: {'fill-color': ['get', 'religionColor'], 'fill-opacity': .65}})
  map.addLayer({id: 'climate-fill', type: 'fill', source: 'climate', paint: {'fill-color': ['get', 'color'], 'fill-opacity': opacity}})
  map.addLayer({id: 'country-hit', type: 'fill', source: 'countries', paint: {'fill-color': '#000000', 'fill-opacity': 0}})
  map.addLayer({id: 'country-borders', type: 'line', source: 'countries', filter: ['!=', ['get', 'kind'], 'region'], paint: {'line-color': day.border, 'line-width': .7, 'line-opacity': .55}})
  map.addLayer({id: 'province-fill', type: 'fill', source: 'provinces', paint: {'fill-color': '#79a687', 'fill-opacity': .12}})
  map.addLayer({id: 'province-lines', type: 'line', source: 'provinces', paint: {'line-color': day.province, 'line-width': ['interpolate', ['linear'], ['zoom'], 2, .6, 5, 1.3], 'line-opacity': .75}})
  map.addLayer({id: 'lake-fill', type: 'fill', source: 'lakes', paint: {'fill-color': day.lake, 'fill-opacity': .8}})
  map.addLayer({id: 'lake-lines', type: 'line', source: 'lakes', paint: {'line-color': '#4e879b', 'line-width': .8}})
  map.addLayer({id: 'river-lines', type: 'line', source: 'rivers', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': day.river, 'line-opacity': .85, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, ['case', ['<', ['get', 'rank'], 4], .85, .22], 5, ['case', ['<', ['get', 'rank'], 4], 2.2, 1.1], 7, 3]}})
  map.addLayer({id: 'river-hit', type: 'line', source: 'rivers', paint: {'line-color': day.river, 'line-opacity': 0, 'line-width': 12}})
  map.addLayer({id:'basin-fill',type:'fill',source:'basins',paint:{'fill-color':['coalesce',['get','color'],'#9ab6a4'],'fill-opacity':.09}},'country-borders')
  map.addLayer({id:'basin-lines',type:'line',source:'basins',paint:{'line-color':'#6b9290','line-width':['interpolate',['linear'],['zoom'],1,.7,5,1.4],'line-dasharray':[3,2],'line-opacity':.8}})
  const plateColor:ExpressionSpecification=['match',['get','boundaryType'],'convergent','#ba664d','divergent','#48859f','transform','#956eaa','#7c817b']
  map.addLayer({id:'plate-lines',type:'line',source:'plates',paint:{'line-color':plateColor,'line-width':['interpolate',['linear'],['zoom'],1,1.6,5,2.5],'line-opacity':.9}})
  map.addLayer({id:'plate-hit',type:'line',source:'plates',paint:{'line-opacity':0,'line-width':12}})
  map.addLayer({id:'city-dots',type:'circle',source:'cities',paint:{'circle-radius':['case',['get','capital'],4.5,2.7],'circle-color':['case',['get','capital'],'#455c6e','#ad8955'],'circle-stroke-color':'#fffaf0','circle-stroke-width':1.4}})
  map.addLayer({id:'city-labels',type:'symbol',source:'cities',layout:{'text-field':['get','name'],'text-font':['sans-serif'],'text-size':11,'text-anchor':'top','text-offset':[0,.6],'text-padding':8},paint:{'text-color':'#4f635b','text-halo-color':'#fffaf0','text-halo-width':1.8}})
  map.addLayer({id:'city-hit',type:'circle',source:'cities',paint:{'circle-radius':9,'circle-opacity':0}})
  map.addLayer({id: 'grid-lines', type: 'line', source: 'grid', filter: ['==', ['geometry-type'], 'LineString'], paint: {'line-color': ['case', ['==', ['get', 'special'], true], '#98633f', '#83968e'], 'line-width': ['case', ['==', ['get', 'special'], true], 1.3, .65], 'line-opacity': .65, 'line-dasharray': [4, 3]}})
  map.addLayer({id: 'grid-labels', type: 'symbol', source: 'grid', filter: ['==', ['geometry-type'], 'Point'], layout: {'text-field': ['get', 'name'], 'text-font': ['sans-serif'], 'text-size': 11, 'text-anchor': 'bottom', 'text-offset': [0, -.4]}, paint: {'text-color': '#7d6046', 'text-halo-color': '#fffaf0', 'text-halo-width': 2}})
  map.addLayer({id: 'province-labels', type: 'symbol', source: 'provinces', minzoom: 3, layout: {'text-field': ['get', 'name'], 'text-font': ['sans-serif'], 'text-size': 11, 'text-padding': 8}, paint: {'text-color': '#526d5a', 'text-halo-color': '#faf8ed', 'text-halo-width': 1.5}})
  map.addLayer({id: 'language-dots', type: 'circle', source: 'languages', minzoom: 2, paint: {'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 2.5, 5, 4, 7, 6], 'circle-color': ['coalesce', ['get', 'color'], '#688ca7'], 'circle-stroke-color': '#fcfaf2', 'circle-stroke-width': .8, 'circle-opacity': .85}})
  map.addLayer({id: 'language-labels', type: 'symbol', source: 'languages', minzoom: 5.5, layout: {'text-field': ['get', 'name'], 'text-font': ['sans-serif'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, .6], 'text-padding': 8}, paint: {'text-color': '#435f73', 'text-halo-color': '#faf8ed', 'text-halo-width': 1.5}})
  map.addLayer({id:'language-overview-fill',type:'fill',source:'country-statistics',paint:{'fill-color':otherLanguageColor,'fill-opacity':.72}},'country-borders')
  map.addLayer({id:'language-area-fill',type:'fill',source:'language-areas',paint:{'fill-color':otherLanguageColor,'fill-opacity':.72}},'country-borders')
  map.addLayer({id:'language-area-lines',type:'line',source:'language-areas',paint:{'line-color':'#f8f7f0','line-width':['interpolate',['linear'],['zoom'],1,.15,5,.65],'line-opacity':.55}},'country-borders')
  map.addLayer({id: 'place-dots', type: 'circle', source: 'places', paint: {'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['case',['==',['get','curated'],true],2.6,2.4], 4, ['case',['==',['get','curated'],true],3.8,2.4], 7, ['case',['==',['get','curated'],true],5,2.4]], 'circle-color': ['get', 'color'], 'circle-stroke-color': '#fcfaf2', 'circle-stroke-width': 1.3}})
  map.addLayer({id: 'place-labels', type: 'symbol', source: 'places', layout: {
    'text-field': ['get', 'name'], 'text-font': ['sans-serif'], 'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11.5, 4, 14, 7, 16],
    'text-variable-anchor': ['top','bottom','left','right'], 'text-radial-offset': .65, 'text-padding': 7, 'symbol-sort-key': ['case', ['==', ['get', 'curated'], true], 0, ['+', ['coalesce', ['get', 'rank'], 5], 1]],
    'text-max-width': 8, 'text-letter-spacing': .06,
  }, paint: {'text-color': ['match', ['get','category'], 'rivers', '#135c7b', 'lakes', '#1e6373', 'mountains', '#694930', '#335943'], 'text-halo-color': '#fafbf3', 'text-halo-width': 1.7, 'text-halo-blur': .4}})
  map.addLayer({id: 'place-hit', type: 'circle', source: 'places', paint: {'circle-radius': 12, 'circle-opacity': 0}})
  for (const [source, color] of [['relations', TOPIC_MEMBER_COLOR], ['selection', TOPIC_SELECTED_COLOR]]) {
    const memberColor=source==='relations'?['coalesce',['get','topicColor'],color] as ExpressionSpecification:color
    map.addLayer({id: `${source}-area`, type: 'fill', source, filter: ['==', ['geometry-type'], 'Polygon'], paint: {'fill-color': memberColor, 'fill-opacity': source==='relations'?.24:.15}})
    map.addLayer({id: `${source}-line`, type: 'line', source, filter: ['all', ['!=', ['geometry-type'], 'Point'], ['!=', ['get', 'referenceExtent'], true]], paint: {'line-color': memberColor, 'line-width': source === 'selection' ? ['interpolate',['linear'],['zoom'],1,2.4,5,3.5,9,4.5] : 2.2, 'line-opacity': .95}})
    map.addLayer({id: `${source}-reference`, type: 'line', source, filter: ['==', ['get', 'referenceExtent'], true], paint: {'line-color': memberColor, 'line-width': 2, 'line-dasharray': [3, 2], 'line-opacity': .8}})
    map.addLayer({id: `${source}-dot`, type: 'circle', source, filter:source==='relations'?['all',['==',['geometry-type'],'Point'],['!', ['in',['get','presentationKind'],['literal',['peak','port','city']]]]]:['==', ['geometry-type',], 'Point'], paint: {'circle-radius': source === 'selection' ? 8 : 6, 'circle-color': memberColor, 'circle-stroke-color': '#fffaf0', 'circle-stroke-width': 2.5}})
  }
  map.addLayer({id:'relations-symbols',type:'symbol',source:'relations',filter:['all',['==',['geometry-type'],'Point'],['in',['get','presentationKind'],['literal',['peak','port','city']]]],layout:{'icon-image':['get','symbolId'],'icon-size':1.15,'icon-allow-overlap':true}})
  map.addLayer({id: 'relation-member-hit', type: 'circle', source: 'relation-labels', paint: {'circle-radius': 12, 'circle-opacity': 0}})
  map.addLayer({id: 'relation-member-labels', type: 'symbol', source: 'relation-labels', layout: {'text-field': ['get', 'name'], 'text-font': ['sans-serif'], 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, .8], 'text-padding': 7, 'text-max-width': 8}, paint: {'text-color': ['coalesce',['get','topicColor'],'#745b32'], 'text-halo-color': '#fffaf0', 'text-halo-width': 2}})
  map.addLayer({id: 'measurement-line', type: 'line', source: 'measurement', filter: ['!=', ['geometry-type'], 'Point'], paint: {'line-color': '#704d7d', 'line-width': 2.5, 'line-dasharray': [2, 1]}})
  map.addLayer({id: 'measurement-point', type: 'circle', source: 'measurement', filter: ['==', ['geometry-type'], 'Point'], paint: {'circle-color': '#704d7d', 'circle-radius': 6, 'circle-stroke-width': 2, 'circle-stroke-color': '#fffaf0'}})
  map.addLayer({id: 'measurement-label', type: 'symbol', source: 'measurement', filter: ['==', ['geometry-type'], 'Point'], layout: {'text-field': ['get', 'label'], 'text-font': ['sans-serif'], 'text-size': 10, 'text-offset': [0, -1.3]}, paint: {'text-color': '#704d7d', 'text-halo-color': '#fffaf0', 'text-halo-width': 2}})
}
