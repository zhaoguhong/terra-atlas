import {useCallback, useEffect, useRef, useState} from 'react'
import {Crosshair, Grip, Maximize, X} from 'lucide-react'
import * as maplibre from 'maplibre-gl'
import type {GeoJSONSource, StyleSpecification} from 'maplibre-gl'
import type {Feature, FeatureCollection, Geometry} from 'geojson'
import {greatCircleRoute, type Coordinate} from '../lib/measure'
import type {Hillshade} from '../lib/route-hillshade'
import {coordinateLabel, maxRouteLatitude, maxWaypoints, type RoutePoint} from '../lib/route-profile'
import {fitPlannerRoute} from '../lib/route-camera'
import {packedPath, unpackJson} from '../lib/packed-json'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

maplibre.setWorkerUrl(workerUrl)

type Props = {
  host?:maplibre.Map|null
  shade?:Hillshade
  reference?:RoutePoint[]
  editing?:boolean
  points:(RoutePoint|null)[]
  inspected:Coordinate|null
  interval?:RoutePoint[]
  frameInterval?:boolean
  choosing:string|null
  dark:boolean
  onPick:(point:Coordinate)=>void
  onInspect?:(index:number,at?:Coordinate)=>void
  onEdit:(points:(RoutePoint|null)[])=>void
  onCancel:()=>void
}
const base=import.meta.env.BASE_URL
const shadeLayer='route-hillshade'
function removeShade(map:maplibre.Map){
  if(map.getLayer(shadeLayer))map.removeLayer(shadeLayer)
  if(map.getSource(shadeLayer))map.removeSource(shadeLayer)
}
const collection=(features:Feature<Geometry>[]):FeatureCollection<Geometry>=>({type:'FeatureCollection',features})
const marker=(coordinate:Coordinate, properties:Record<string,unknown>={}):Feature<Geometry>=>({
  type:'Feature',properties,geometry:{type:'Point',coordinates:coordinate},
})
const palette=(dark:boolean)=>({ocean:dark?'#19292b':'#dbe9ed',land:dark?'#435045':'#dedfc4',line:dark?'#7c8878':'#8a917d',outline:dark?'#18221b':'#fff9e3',route:dark?'#ffae87':'#a5452c'})
const wrap=(lon:number)=>(lon%360+540)%360-180
const clampLat=(lat:number)=>Math.max(-maxRouteLatitude,Math.min(maxRouteLatitude,lat))

function routeFeatures(points:(RoutePoint|null)[]){
  const features:Feature<Geometry>[]=[]
  points.forEach((point,index)=>{
    if(!point)return
    features.push(marker(point.coordinate,{index}))
    const previous=points[index-1]
    if(previous)features.push({
      type:'Feature',properties:{index},
      geometry:{type:'MultiLineString',coordinates:greatCircleRoute([previous.coordinate,point.coordinate])},
    })
  })
  return collection(features)
}

export default function RoutePlannerMap({host, shade, editing=true, reference, points, inspected, interval, frameInterval, choosing, dark, onPick, onInspect, onEdit, onCancel}:Props){
  const container=useRef<HTMLDivElement>(null)
  const map=useRef<maplibre.Map|null>(null)
  const pickRef=useRef(onPick)
  const choosingRef=useRef(choosing)
  const editRef=useRef(onEdit)
  editRef.current=onEdit
  const inspectRef=useRef(onInspect)
  inspectRef.current=onInspect
  const [dragHint,setDragHint]=useState('')
  const lastFit=useRef<RoutePoint[]>([])
  const pins=useRef<maplibre.Marker[]>([])
  const [ready,setReady]=useState(false)
  const [failed,setFailed]=useState(false)
  const [baseFailed,setBaseFailed]=useState(false)
  const [borderAttempt,retryBorders]=useState(0)
  const [attempt,setAttempt]=useState(0)
  const writes=useRef(new WeakMap<GeoJSONSource,number>())
  const writeOverlay=useCallback((instance:maplibre.Map,id:string,data:FeatureCollection)=>{
    const source=instance.getSource<GeoJSONSource>(id)
    if(!source)return
    const revision=(writes.current.get(source)??0)+1
    writes.current.set(source,revision)
    void source.setData(data).catch(()=>{
      if(map.current!==instance||instance.getSource(id)!==source||writes.current.get(source)!==revision)return
      setReady(false)
      setFailed(true)
    })
  },[])
  pickRef.current=onPick
  choosingRef.current=editing?choosing:null
  useEffect(()=>{
    const colors=palette(document.documentElement.dataset.theme==='dark')
    const empty=collection([])
    const style:StyleSpecification={version:8,sources:{
      relief:{type:'raster',tiles:[new URL(base+'terrain/{z}/{x}/{y}.jpg',location.origin).href.replace(/%7B/g,'{').replace(/%7D/g,'}')],tileSize:512,maxzoom:4,attribution:'地形 © Natural Earth'},
      borders:{type:'geojson',data:empty},
      'route-reference':{type:'geojson',data:empty},
      'route-interval':{type:'geojson',data:empty},
      route:{type:'geojson',data:empty},
      cursor:{type:'geojson',data:empty},
    },layers:[
      {id:'ocean',type:'background',paint:{'background-color':colors.ocean}},
      {id:'land',type:'fill',source:'borders',paint:{'fill-color':colors.land}},
      {id:'relief',type:'raster',source:'relief',paint:{'raster-opacity':.8,'raster-fade-duration':0}},
      {id:'borders',type:'line',source:'borders',paint:{'line-color':colors.line,'line-opacity':.5,'line-width':.65}},
      {id:'route-back',type:'line',source:'route',filter:['==',['geometry-type'],'LineString'],paint:{'line-width':5,'line-color':colors.outline},layout:{'line-join':'round','line-cap':'round'}},
      {id:'route-line',type:'line',source:'route',filter:['==',['geometry-type'],'LineString'],paint:{'line-width':2.5,'line-color':colors.route},layout:{'line-join':'round','line-cap':'round'}},
      {id:'route-reference',type:'line',source:'route-reference',paint:{'line-width':2,'line-dasharray':[3,3],'line-color':'#3275a1'}},
      {id:'route-interval',type:'line',source:'route-interval',paint:{'line-width':4,'line-color':'#215f89'},layout:{'line-join':'round'}},
      {id:'endpoints',type:'circle',source:'route',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':6,'circle-color':colors.route,'circle-stroke-color':colors.outline,'circle-stroke-width':2}},
      {id:'cursor',type:'circle',source:'cursor',paint:{'circle-radius':6,'circle-color':'#fef8e3','circle-stroke-color':colors.route,'circle-stroke-width':3}},
    ]}
    if(host!==undefined){
      if(!host){setReady(false);return}
      map.current=host
      const sources=['route','route-reference','route-interval','cursor']
      const routeLayers=style.layers.filter(layer=>'source' in layer&&sources.includes(String(layer.source)))
      // On context loss MapLibre detaches the style. A restored snapshot can
      // already contain the route, but not edits made during the interruption.
      const install=()=>{
        for(const name of sources)if(!host.getSource(name))host.addSource(name,{type:'geojson',data:empty})
        for(const layer of routeLayers)if(!host.getLayer(layer.id))host.addLayer(layer)
        if(host.getLayoutProperty('cursor','visibility')==='none')host.setLayoutProperty('cursor','visibility','visible')
        setFailed(false)
        setReady(true)
      }
      const suspend=()=>setReady(false)
      host.on('webglcontextlost',suspend)
      host.on('style.load',install)
      if(host.getLayer('relief'))install()
      else suspend()
      host.on('click',pick)
      return ()=>{
        host.off('click',pick)
        host.off('webglcontextlost',suspend)
        host.off('style.load',install)
        pins.current.forEach(pin=>pin.remove());pins.current=[]
        const remove=()=>{
          removeShade(host)
          for(const layer of [...routeLayers].reverse())if(host.getLayer(layer.id))host.removeLayer(layer.id)
          for(const name of sources)if(host.getSource(name))host.removeSource(name)
        }
        if(host.getLayer('relief'))remove()
        else host.once('style.load',remove)
        map.current=null
      }
    }
    function pick(event:maplibre.MapMouseEvent){
      if(choosingRef.current)pickRef.current([+wrap(event.lngLat.lng).toFixed(6),clampLat(+event.lngLat.lat.toFixed(6))])
    }
    let instance:maplibre.Map
    try {
      instance=new maplibre.Map({container:container.current!,style,center:[104,34],zoom:2.5,minZoom:0,maxZoom:13,attributionControl:false,dragRotate:false,touchPitch:false,locale:{'Map.Title':'选线地图'}})
    } catch {setFailed(true);return}
    // Start shared routes at the actual bounds, before MapLibre schedules
    // raster tiles for the default nationwide view.
    const initial=points.filter((point):point is RoutePoint=>point!==null)
    lastFit.current=initial.length>=2?initial:[]
    if(lastFit.current.length)fitPlannerRoute(instance,interval&&interval.length>1?interval:initial,undefined,true)
    setBaseFailed(false)
    map.current=instance
    instance.addControl(new maplibre.NavigationControl({showCompass:false}),'top-right')
    instance.addControl(new maplibre.ScaleControl({unit:'metric'}),'bottom-right')
    instance.getCanvas().addEventListener('webglcontextlost',contextLost)
    function contextLost(){setReady(false);setFailed(true)}
    const styleTimer=window.setTimeout(()=>setFailed(true),15000)
    const styleFailed=()=>setFailed(true)
    instance.on('error',styleFailed)
    instance.once('style.load',()=>{
      clearTimeout(styleTimer)
      instance.off('error',styleFailed)
      setFailed(false)
      setReady(true)
    })
    instance.on('click',pick)
    return ()=>{
      clearTimeout(styleTimer)
      instance.getCanvas().removeEventListener('webglcontextlost',contextLost)
      pins.current.forEach(pin=>pin.remove());pins.current=[]
      instance.remove();map.current=null
    }
  },[attempt,host])

  useEffect(()=>{
    const instance=map.current
    if(!ready||!instance||!instance.getLayer('relief'))return
    // A restored WebGL style has the image coordinates but no pixel data.
    removeShade(instance)
    if(!shade)return
    const {width,height,coordinates,rgba}=shade
    instance.addSource(shadeLayer,{type:'image',coordinates})
    instance.getSource<maplibre.ImageSource>(shadeLayer)!.updateImage({image:new ImageData(rgba,width,height)})
    instance.addLayer({type:'raster',id:shadeLayer,source:shadeLayer,minzoom:shade.zoom-3,
      paint:{'raster-fade-duration':0}},host?'population-raster':'borders')
    return ()=>{
      if(map.current===instance&&instance.getLayer('relief'))removeShade(instance)
    }
  },[ready,host,shade])

  useEffect(()=>{
    const instance=map.current
    if(!ready||!shade||!instance?.getLayer(shadeLayer))return
    instance.setPaintProperty(shadeLayer,'raster-opacity',[
      'interpolate',['linear'],['zoom'],shade.zoom-3,0,shade.zoom-1.5,dark?.58:.88,
    ])
  },[ready,host,shade,dark])

  // Retry just the standalone background. Recreating the map would lose the
  // reader's current camera and request terrain tiles all over again.
  useEffect(()=>{
    if(host!==undefined||!ready||!map.current)return
    const source=map.current.getSource<GeoJSONSource>('borders')
    if(!source)return
    const abort=new AbortController()
    setBaseFailed(false)
    fetch(base+'data/'+packedPath('countries.geojson'),{signal:abort.signal})
      .then(response=>{if(!response.ok)throw Error('Missing borders');return unpackJson(response)})
      .then(data=>{
        if(abort.signal.aborted)return
        if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||!data.features.length)throw Error('Invalid borders')
        return source.setData(data)
      })
      .catch(()=>{if(!abort.signal.aborted)setBaseFailed(true)})
    return ()=>abort.abort()
  },[host,ready,borderAttempt])

  useEffect(()=>{
    if(!ready||!map.current)return
    writeOverlay(map.current,'route-reference',collection(reference?[{type:'Feature',properties:{},geometry:{
      type:'MultiLineString',coordinates:greatCircleRoute(reference.map(point=>point.coordinate)),
    }}]:[]))
  },[reference,ready,host,writeOverlay])

  useEffect(()=>{
    if(!ready||!map.current?.getLayer('cursor'))return
    const colors=palette(dark), instance=map.current
    if(host===undefined){
      instance.setPaintProperty('ocean','background-color',colors.ocean)
      instance.setPaintProperty('land','fill-color',colors.land)
      instance.setPaintProperty('borders','line-color',colors.line)
      instance.setPaintProperty('relief','raster-brightness-max',dark?.65:1)
    }
    for(const [layer,property,color] of [['route-reference','line-color',dark?'#87bce2':'#3275a1'],['route-back','line-color',colors.outline],['route-line','line-color',colors.route],['endpoints','circle-color',colors.route],['endpoints','circle-stroke-color',colors.outline],['cursor','circle-stroke-color',colors.route]] as const){
      instance.setPaintProperty(layer,property,color)
    }
  },[ready,dark,host])

  useEffect(()=>{
    if(!ready||!map.current)return
    const instance=map.current
    pins.current.forEach(pin=>pin.remove())
    pins.current=points.flatMap((point,index)=>{
      if(!point)return []
      const element=document.createElement('span')
      element.dataset.index=String(index)
      element.className='planner-pin'
      element.textContent=index===0?'起点':index===points.length-1?'终点':String(index)
      element.setAttribute('aria-hidden','true')
      return [new maplibre.Marker({element,anchor:'bottom',offset:[0,-9]}).setLngLat(point.coordinate).addTo(instance)]
    })
    const placed=points.filter((point):point is RoutePoint=>point!==null)
    writeOverlay(instance,'route',routeFeatures(points))
    if(host)return
    if(!placed.length){lastFit.current=[];return}
    if(placed.length===1){
      if(!lastFit.current.includes(placed[0]) && !instance.getBounds().contains(placed[0].coordinate))
        instance.easeTo({center:placed[0].coordinate,zoom:Math.max(instance.getZoom(),3.5)})
    } else if(placed.length!==lastFit.current.length||placed.some((point,i)=>point!==lastFit.current[i])) {
      fitPlannerRoute(instance,placed)
    }
    lastFit.current=placed
  },[points,ready,host,writeOverlay])

  useEffect(()=>{
    const instance=map.current
    if(!instance||!ready||!editing||choosing||!points.some(Boolean))return
    const canvas=instance.getCanvas()
    const canInsert=points.length<maxWaypoints+2
    type Hit={index:number;insert:boolean}
    type Gesture={hit:Hit;id:number;start:[number,number];moved:boolean}
    let gesture:Gesture|null=null
    const local=(event:PointerEvent):[number,number]=>{
      const rect=canvas.getBoundingClientRect()
      return [event.clientX-rect.left,event.clientY-rect.top]
    }
    function hitTest([x,y]:[number,number],touch:boolean):Hit|null{
      if(!instance!.getLayer('endpoints'))return null
      const radius=touch?15:7
      const nearby=instance!.queryRenderedFeatures([[x-radius,y-radius],[x+radius,y+radius]],{layers:['endpoints','route-line']})
      const node=nearby.find(feature=>feature.layer.id==='endpoints')
      if(node)return {index:Number(node.properties.index),insert:false}
      if(!canInsert&&!inspectRef.current)return null
      const line=nearby.find(feature=>feature.layer.id==='route-line')
      return line?{index:Number(line.properties.index),insert:true}:null
    }
    function down(event:PointerEvent){
      if(gesture||!event.isPrimary||event.button!==0)return
      const start=local(event),hit=hitTest(start,event.pointerType==='touch')
      if(!hit)return
      gesture={id:event.pointerId,start,hit,moved:false}
      if(hit.insert&&!canInsert)return // Leave panning to MapLibre when full.
      event.preventDefault()
      instance!.stop()
      canvas.setPointerCapture(event.pointerId)
      canvas.style.cursor='grabbing'
    }
    function edited(event:PointerEvent,hit:Hit){
      const position=instance!.unproject(local(event))
      const coordinate:Coordinate=[+wrap(position.lng).toFixed(6),Math.max(-maxRouteLatitude,Math.min(maxRouteLatitude,+position.lat.toFixed(6)))]
      const updated=[...points]
      updated.splice(hit.index,hit.insert?0:1,{name:coordinateLabel(coordinate),coordinate})
      return updated
    }
    function move(event:PointerEvent){
      if(!gesture){
        if(event.pointerType==='mouse'){
          const hit=hitTest(local(event),false)
          canvas.style.cursor=hit?(hit.insert&&!canInsert?'pointer':'grab'):''
        }
        return
      }
      if(event.pointerId!==gesture.id)return
      const [x,y]=local(event)
      if(!gesture.moved){
        if(Math.hypot(x-gesture.start[0],y-gesture.start[1])<5)return
        if(gesture.hit.insert&&!canInsert){finish();return}
        gesture.moved=true
        setDragHint(gesture.hit.insert?'松开添加途经点':'松开保存位置')
        if(instance!.getLayer('cursor'))instance!.setLayoutProperty('cursor','visibility','none')
      }
      const updated=edited(event,gesture.hit)
      writeOverlay(instance!,'route',routeFeatures(updated))
      if(!gesture.hit.insert){
        pins.current.find(pin=>Number(pin.getElement().dataset.index)===gesture!.hit.index)?.setLngLat(updated[gesture.hit.index]!.coordinate)
      }
    }
    function finish(event?:PointerEvent){
      if(!gesture||(event&&event.pointerId!==gesture.id))return
      const {id,hit,moved,start}=gesture
      gesture=null
      if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
      canvas.style.cursor=''
      if(!moved){
        if(event?.type==='pointerup'){
          const at=instance!.unproject(start)
          inspectRef.current?.(hit.index,hit.insert?[wrap(at.lng),at.lat]:undefined)
        }
        return
      }
      setDragHint('')
      if(instance!.getLayer('cursor'))instance!.setLayoutProperty('cursor','visibility','visible')
      if(event?.type==='pointerup'){
        const updated=edited(event,hit)
        lastFit.current=updated.filter((point):point is RoutePoint=>!!point)
        editRef.current(updated)
      }else{
        writeOverlay(instance!,'route',routeFeatures(points))
        const original=points[hit.index]
        if(original&&!hit.insert)pins.current.find(pin=>Number(pin.getElement().dataset.index)===hit.index)?.setLngLat(original.coordinate)
      }
    }
    function escape(event:KeyboardEvent){if(event.key==='Escape')finish()}
    // MapLibre listens for legacy touch/mouse events on the canvas parent.
    function blockMapStart(event:Event){if(gesture&&(!gesture.hit.insert||canInsert)){event.preventDefault();event.stopPropagation()}}
    const listeners=new AbortController()
    const options={signal:listeners.signal}
    canvas.addEventListener('pointerdown',down,options)
    canvas.addEventListener('pointermove',move,options)
    for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)canvas.addEventListener(type,finish,options)
    canvas.addEventListener('touchstart',blockMapStart,{...options,passive:false})
    canvas.addEventListener('mousedown',blockMapStart,options)
    window.addEventListener('keydown',escape,options)
    return ()=>{listeners.abort();if(map.current===instance)finish();canvas.style.cursor=''}
  },[ready,points,choosing,editing,host,writeOverlay])

  useEffect(()=>{
    if(!ready||!map.current)return
    writeOverlay(map.current,'cursor',collection(
      inspected&&Math.abs(inspected[1])<=maxRouteLatitude?[marker(inspected)]:[],
    ))
  },[inspected,ready,host,writeOverlay])

  useEffect(()=>{
    if(ready&&!host&&map.current&&frameInterval&&interval&&interval.length>1)fitPlannerRoute(map.current,interval)
  },[ready,host,frameInterval,interval])

  useEffect(()=>{
    const instance=map.current
    if(!ready||!instance)return
    const active=dragHint?undefined:interval
    writeOverlay(instance,'route-interval',collection(active&&active.length>1?[{
      type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:greatCircleRoute(active.map(point=>point.coordinate))},
    }]:[]))
    if(!active?.length)return
    const first=active[0].coordinate,second=active.length>1?active.at(-1)!.coordinate:undefined
    const markers=[first,second].flatMap((point,i)=>{
      if(!point||Math.abs(point[1])>maxRouteLatitude)return []
      const element=document.createElement('span')
      element.className='planner-map-sample'
      element.textContent=i?'乙':'甲'
      element.setAttribute('aria-hidden','true')
      return [new maplibre.Marker({element}).setLngLat(point).addTo(instance)]
    })
    return ()=>{markers.forEach(marker=>marker.remove())}
  },[ready,host,interval,dragHint,writeOverlay])

  return <div className="planner-map-wrap" data-choosing={!!choosing}>
    {host===undefined&&<div className="planner-map" ref={container} aria-label="路线选点地图"/>}
    {ready&&choosing&&<div className="planner-map-pick">
      <div role="status"><Crosshair size={15}/> 点按地图选{choosing}</div>
      <button aria-label="取消地图选点" onClick={onCancel}><X size={15}/></button>
    </div>}
    {ready&&choosing&&<button className="planner-map-center" onClick={()=>{
      const center=map.current?.getCenter()
      if(center)onPick([wrap(center.lng),clampLat(center.lat)])
    }}>选取地图中心</button>}
    {ready&&!choosing&&points.some(Boolean)&&<div className="planner-map-fit">
      <button onClick={event=>{
        if(map.current)fitPlannerRoute(map.current,points.filter((point):point is RoutePoint=>!!point),event.currentTarget.closest('.atlas-route-panel'))
      }}><Maximize size={15}/> 查看全线</button>
      {interval&&interval.length>1&&<button onClick={event=>{
        if(map.current)fitPlannerRoute(map.current,interval,event.currentTarget.closest('.atlas-route-panel'))
      }}>查看区间</button>}
    </div>}
    {ready&&!choosing&&!baseFailed&&points.some((p,i)=>p&&points[i-1])&&<p className="planner-map-hint" data-dragging={!!dragHint}>
      <Grip size={14}/>{dragHint||((onInspect?'点路线看高程 · ':'')+(points.length<maxWaypoints+2?'拖动连线加途经点':'途经点已满，可拖动圆点'))}
    </p>}
    {failed ? <div className="planner-map-status" role="status">地图暂时无法显示，仍可输入地名或坐标。 <button onClick={()=>{setReady(false);setFailed(false);setAttempt(n=>n+1)}}>重试</button></div> :
      !ready ? <div className="planner-map-status" role="status">正在打开地图…</div> :
      host!==undefined?null:<small className="planner-credit">
        {baseFailed&&<span role="status">边界暂不可用 <button onClick={()=>retryBorders(n=>n+1)}>重试边界</button></span>}
        底图 © Natural Earth{shade&&<span>高程 Mapzen / Tilezen</span>}
      </small>}
  </div>
}
