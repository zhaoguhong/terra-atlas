import {useCallback, useEffect, useRef, useState} from 'react'
import {Crosshair, Grip, Maximize, X} from 'lucide-react'
import * as maplibre from 'maplibre-gl'
import type {GeoJSONSource, StyleSpecification} from 'maplibre-gl'
import type {Feature, FeatureCollection, Geometry} from 'geojson'
import {greatCircleRoute, type Coordinate} from '../lib/measure'
import {coordinateLabel, maxRouteLatitude, maxWaypoints, type RoutePoint} from '../lib/route-profile'
import {fitPlannerRoute} from '../lib/route-camera'
import {packedPath, unpackJson} from '../lib/packed-json'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

maplibre.setWorkerUrl(workerUrl)

type Props = {
  host?:maplibre.Map|null
  reference?:RoutePoint[]
  editing?:boolean
  points:(RoutePoint|null)[]
  inspected:Coordinate|null
  choosing:string|null
  dark:boolean
  onPick:(point:Coordinate)=>void
  onEdit:(points:(RoutePoint|null)[])=>void
  onCancel:()=>void
}
const base=import.meta.env.BASE_URL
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

export default function RoutePlannerMap({host, editing=true, reference, points, inspected, choosing, dark, onPick, onEdit, onCancel}:Props){
  const container=useRef<HTMLDivElement>(null)
  const map=useRef<maplibre.Map|null>(null)
  const pickRef=useRef(onPick)
  const choosingRef=useRef(choosing)
  const editRef=useRef(onEdit)
  editRef.current=onEdit
  const [dragHint,setDragHint]=useState('')
  const lastFit=useRef<RoutePoint[]>([])
  const pins=useRef<maplibre.Marker[]>([])
  const [ready,setReady]=useState(false)
  const [failed,setFailed]=useState(false)
  const [baseFailed,setBaseFailed]=useState(false)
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
      {id:'endpoints',type:'circle',source:'route',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':6,'circle-color':colors.route,'circle-stroke-color':colors.outline,'circle-stroke-width':2}},
      {id:'cursor',type:'circle',source:'cursor',paint:{'circle-radius':6,'circle-color':'#fef8e3','circle-stroke-color':colors.route,'circle-stroke-width':3}},
    ]}
    if(host!==undefined){
      if(!host){setReady(false);return}
      map.current=host
      const sources=['route','route-reference','cursor']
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
    const abort=new AbortController()
    let instance:maplibre.Map
    try {
      instance=new maplibre.Map({container:container.current!,style,center:[104,34],zoom:2.5,minZoom:0,maxZoom:13,attributionControl:false,dragRotate:false,touchPitch:false,locale:{'Map.Title':'选线地图'}})
    } catch {setFailed(true);return}
    lastFit.current=[]
    setBaseFailed(false)
    map.current=instance
    instance.addControl(new maplibre.NavigationControl({showCompass:false}),'top-right')
    instance.addControl(new maplibre.ScaleControl({unit:'metric'}),'bottom-right')
    instance.getCanvas().addEventListener('webglcontextlost',contextLost)
    function contextLost(){setReady(false);setFailed(true)}
    instance.once('style.load',()=>{
      setReady(true)
      fetch(base+'data/'+packedPath('countries.geojson'),{signal:abort.signal})
        .then(response=>{if(!response.ok)throw Error('Missing borders');return unpackJson(response)})
        .then(data=>{if(!abort.signal.aborted)return instance.getSource<GeoJSONSource>('borders')?.setData(data)})
        .catch(()=>{if(!abort.signal.aborted)setBaseFailed(true)})
    })
    instance.on('click',pick)
    return ()=>{
      abort.abort()
      instance.getCanvas().removeEventListener('webglcontextlost',contextLost)
      pins.current.forEach(pin=>pin.remove());pins.current=[]
      instance.remove();map.current=null
    }
  },[attempt,host])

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
      if(!canInsert)return null
      const line=nearby.find(feature=>feature.layer.id==='route-line')
      return line?{index:Number(line.properties.index),insert:true}:null
    }
    function down(event:PointerEvent){
      if(gesture||!event.isPrimary||event.button!==0)return
      const start=local(event),hit=hitTest(start,event.pointerType==='touch')
      if(!hit)return
      event.preventDefault()
      instance!.stop()
      gesture={id:event.pointerId,start,hit,moved:false}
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
        if(event.pointerType==='mouse')canvas.style.cursor=hitTest(local(event),false)?'grab':''
        return
      }
      if(event.pointerId!==gesture.id)return
      const [x,y]=local(event)
      if(!gesture.moved){
        if(Math.hypot(x-gesture.start[0],y-gesture.start[1])<5)return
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
      const {id,hit,moved}=gesture
      gesture=null
      if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
      canvas.style.cursor=''
      if(!moved)return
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
    function blockMapStart(event:Event){if(gesture){event.preventDefault();event.stopPropagation()}}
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
    {ready&&!choosing&&points.some(Boolean)&&<button className="planner-map-fit" onClick={event=>{
      if(map.current)fitPlannerRoute(map.current,points.filter((point):point is RoutePoint=>!!point),event.currentTarget.closest('.atlas-route-panel'))
    }}><Maximize size={15}/> 查看全线</button>}
    {ready&&!choosing&&points.some((p,i)=>p&&points[i-1])&&<p className="planner-map-hint" data-dragging={!!dragHint}>
      <Grip size={14}/>{dragHint||(points.length<maxWaypoints+2?'拖动线条添加途经点 · 拖动圆点调整位置':'途经点已满 · 拖动圆点调整位置')}
    </p>}
    {failed ? <div className="planner-map-status" role="status">地图暂时无法显示，仍可输入地名或坐标。 <button onClick={()=>{setReady(false);setFailed(false);setAttempt(n=>n+1)}}>重试</button></div> :
      !ready ? <div className="planner-map-status" role="status">正在打开地图…</div> :
      host!==undefined?null:<small className="planner-credit">{baseFailed?'边界图层暂不可用 · ':''}底图 © Natural Earth</small>}
  </div>
}
