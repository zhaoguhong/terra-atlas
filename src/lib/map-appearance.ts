import type {Map as GLMap, AllPaintProperties} from 'maplibre-gl'
import type {ResolvedAppearance} from '../types'

import {basePalette} from './map-presentation'

// Only the basemap and label contrast change. Thematic data colors stay intact.
const nightPaint:Record<string,Record<string,unknown>>={
  ocean:{'background-color':basePalette.dark.ocean},
  'land-fill':{'fill-color':'#344a3d'},
  relief:{'raster-brightness-max':.34,'raster-saturation':-.12,'raster-opacity':.56},
  'river-lines':{'line-color':basePalette.dark.river},
  'lake-fill':{'fill-color':basePalette.dark.lake},
  'lake-lines':{'line-color':'#7cbdd6'},
  'measurement-line':{'line-color':'#e1b6ee'},
  'measurement-point':{'circle-color':'#bb83ce'},
  'country-borders':{'line-color':basePalette.dark.border},
  'province-lines':{'line-color':basePalette.dark.province},
  'online-detail-landcover':{'fill-color':['match',['get','class'],'wood','#365640','grass','#4c6042','sand','#6b6247','ice','#79918b','#4c5743']},
  'online-detail-urban':{'fill-color':'#5a584b'},
  'online-detail-water':{'fill-color':'#203d4b'},
  'online-detail-roads':{'line-color':['match',['get','class'],['motorway','trunk'],'#c88b55',['primary','secondary'],'#a89068','#829083']},
  'online-terrain-hillshade':{'hillshade-shadow-color':'#0b1712','hillshade-highlight-color':'#738476','hillshade-accent-color':'#3a5041'},
}
for(const id of ['city-labels','grid-labels','province-labels','language-labels','place-labels','relation-member-labels','measurement-label','online-place-labels']){
  nightPaint[id]={'text-color':'#e1e8d7','text-halo-color':'#17251e'}
}
const originals=new WeakMap<GLMap,Map<string,Record<string,unknown>>>()
export function applyMapAppearance(map:GLMap,appearance:ResolvedAppearance){
  let saved=originals.get(map)
  if(!saved){saved=new Map();originals.set(map,saved)}
  for(const [id,paint] of Object.entries(nightPaint)){
    if(!map.getLayer(id))continue
    if(!saved.has(id))saved.set(id,Object.fromEntries(Object.keys(paint).map(key=>[key,id==='ocean'?basePalette.light.ocean:map.getPaintProperty(id,key as keyof AllPaintProperties)??null])))
    for(const [key,value] of Object.entries(appearance==='dark'?paint:saved.get(id)!)){
      map.setPaintProperty(id,`${key}-transition` as keyof AllPaintProperties,{duration:0,delay:0})
      map.setPaintProperty(id,key as keyof AllPaintProperties,value as never)
    }
  }
}
