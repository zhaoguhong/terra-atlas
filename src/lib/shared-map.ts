import type {Camera,LayerState,ThematicState} from '../types'
import {defaultLayers,validCamera,validDisplay,validThematic} from './storage'
import {legacyTopic} from './theme-state'
import {topicForSelection,topicLayers} from './topics'

// Use the same validated settings before the first MapLibre frame and when
// following another link in an existing tab. Place lookup can finish later.
export function sharedMapSettings(params:URLSearchParams,fallback:LayerState){
  const enabled=new Set((params.get('layers')||'').split(','))
  const layers=params.has('layers')
    ? Object.fromEntries(Object.keys(defaultLayers).map(key=>[key,enabled.has(key)])) as unknown as LayerState
    : fallback
  const topic=topicForSelection(params.has('topic')?params.get('topic'):legacyTopic(layers),params.get('place'))
  const display=validDisplay({basemap:params.get('basemap'),terrain3d:params.get('terrain3d')==='1'})
  const camera:Camera={
    center:[Number(params.get('lng')),Number(params.get('lat'))],zoom:Number(params.get('z')),
    pitch:display.terrain3d?Number(params.get('pitch')||0):0,
    ...(params.has('bearing')?{bearing:Number(params.get('bearing'))}:{}),
  }
  const hasCamera=['lng','lat','z'].every(key=>params.get(key)?.trim())&&validCamera(camera)
  const opacity=Number(params.get('opacity'))
  return {
    topic,display,layers:topicLayers(layers,topic),camera:hasCamera?camera:null,
    opacity:opacity>=.15&&opacity<=.85?opacity:undefined,
  }
}

export function sharedThematic(params:URLSearchParams,current:ThematicState){
  const id=params.get('place'),opacity=Number(params.get('humanOpacity'))
  return validThematic({
    ...current,religion:params.get('religion')||current.religion,language:params.get('language')||current.language,
    opacity:opacity>=.15&&opacity<=.9?opacity:current.opacity,
    climateMode:params.get('climateMode')??current.climateMode,
    languageMode:params.get('languageMode')??(id?.startsWith('language-')&&!id.startsWith('language-area-')?'points':current.languageMode),
    languageId:params.get('languageId')??current.languageId,
  })
}
