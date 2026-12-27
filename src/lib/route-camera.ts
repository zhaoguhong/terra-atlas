import type {Map} from 'maplibre-gl'
import {greatCircleRoute} from './measure'
import {maxRouteLatitude,type RoutePoint} from './route-profile'

export function fitPlannerRoute(map:Map,points:RoutePoint[],panel?:HTMLElement|null,immediate=false){
  if(!points.length)return
  const canvas=map.getCanvas().getBoundingClientRect()
  const margin=Math.min(55,canvas.width/8,canvas.height/10)
  const padding={top:margin,right:margin,bottom:margin,left:margin}
  if(!panel){
    // Leave room for the start/end labels, scale, credits and zoom controls
    // in the standalone map, especially on short landscape screens.
    padding.top=Math.max(margin,Math.min(46,canvas.height*.18))
    padding.bottom=Math.max(margin,Math.min(74,canvas.height*.27))
    padding.right=Math.max(margin,Math.min(56,canvas.width*.18))
  }else{
    const stage=panel.closest('.map-stage')
    const tools=stage?.querySelector('.map-tools')?.getBoundingClientRect()
    const legend=stage?.querySelector('.map-legend')?.getBoundingClientRect()
    if(tools){
      if(tools.height>tools.width)padding.right=Math.max(margin,canvas.right-tools.left+24)
      else padding.top=Math.max(margin,tools.bottom-canvas.top+28)
    }
    if(legend?.height)padding.bottom=Math.max(margin,canvas.bottom-legend.top+20)
    const box=panel.getBoundingClientRect()
    if(box.width>canvas.width*.74)padding.bottom=Math.min(canvas.height*.66,canvas.bottom-box.top+24)
    else padding.left=Math.min(canvas.width*.58,box.right-canvas.left+26)
  }
  const first=points[0].coordinate
  let west=first[0],east=west,south=first[1],north=south,reference=west
  for(const [longitude,latitude] of greatCircleRoute(points.map(point=>point.coordinate)).flat()){
    reference=longitude+360*Math.round((reference-longitude)/360)
    const lat=Math.max(-maxRouteLatitude,Math.min(maxRouteLatitude,latitude))
    west=Math.min(west,reference);east=Math.max(east,reference)
    south=Math.min(south,lat);north=Math.max(north,lat)
  }
  const camera=map.cameraForBounds([[west,south],[east,north]],{padding,maxZoom:points.length===1?Math.max(4,map.getZoom()):11,bearing:map.getBearing()})
  if(camera)map.easeTo({...camera,duration:immediate||matchMedia('(prefers-reduced-motion: reduce)').matches?0:400})
}
