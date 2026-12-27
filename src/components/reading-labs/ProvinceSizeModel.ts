import type {Feature,Polygon,MultiPolygon,Position} from 'geojson'

export type Outline = Feature<Polygon|MultiPolygon,{id:string;name:string;code?:string}>
export type Collection = {features:Outline[]}
export const earthRadius=6371.0088
const rad=Math.PI/180
type Point=[number,number]
type Bounds={left:number;right:number;top:number;bottom:number}

function bounds(rings:Position[][]):Bounds {
  const box={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}
  for(const ring of rings)for(const [x,y] of ring){
    box.left=Math.min(box.left,x)
    box.right=Math.max(box.right,x)
    box.top=Math.min(box.top,y)
    box.bottom=Math.max(box.bottom,y)
  }
  return box
}

// Rotate the centre to (0,0,1). The two remaining axes point east and north.
// In this frame Lambert's equal-area scale factor is sqrt(2 / (1 + z)).
// We also measure signed solid angle via consecutive pairs of vertices, so
// the area comparison stays independent of path rounding and screen size.
function projectPolygon(polygon:Position[][],lon:number,lat:number){
  const sin=Math.sin(lat*rad),cos=Math.cos(lat*rad)
  let area=0
  const rings=polygon.map((ring,index)=>{
    let omega=0
    let last:[number,number,number]|undefined
    const points:Point[]=ring.map(([lng,latitude])=>{
      const lambda=(lng-lon)*rad,phi=latitude*rad
      const a=Math.cos(phi)*Math.cos(lambda),b=Math.sin(phi)
      const x=Math.cos(phi)*Math.sin(lambda),y=cos*b-sin*a,z=sin*b+cos*a
      if(last)omega+=2*Math.atan2(last[0]*y-last[1]*x,(1+last[2])*(1+z)+last[0]*x+last[1]*y)
      last=[x,y,z]
      const k=earthRadius*Math.sqrt(2/(1+z))
      return [x*k,-y*k]
    })
    area+=(index===0?1:-1)*Math.abs(omega)*earthRadius**2
    return points
  })
  return {rings,area}
}

export function outlineShape(feature:Outline){
  const geom=feature.geometry
  let polygons=geom.type==='Polygon'?[geom.coordinates]:geom.coordinates
  const france=feature.properties.id==='country-fra'
  if(france){
    // Compare mainland France in Europe, without the overseas polygons or Corsica.
    const ranked=polygons.map(polygon=>({polygon,area:projectPolygon(polygon,...centre([polygon])).area}))
    polygons=[ranked.sort((a,b)=>b.area-a.area)[0].polygon]
  }
  const origin=centre(polygons)
  const projected=polygons.map(polygon=>projectPolygon(polygon,...origin))
  const box=bounds(projected.flatMap(p=>p.rings))
  const cx=(box.left+box.right)/2,cy=(box.top+box.bottom)/2
  const path=projected.flatMap(p=>p.rings.map(ring=>ring.map(([x,y],i)=>
    (i===0?'M':'L')+Math.round((x-cx)*100)/100+' '+Math.round((y-cy)*100)/100).join('')+'Z')).join('')
  return {
    path,origin,name:france?'法国欧洲大陆部分':feature.properties.name,
    width:box.right-box.left,height:box.bottom-box.top,
    area:projected.reduce((total,p)=>total+p.area,0),
  }
}

function centre(polygons:Position[][][]):Point{
  const box=bounds(polygons.flat())
  // The curated set contains only regional extents clear of the date line.
  return [(box.left+box.right)/2,(box.top+box.bottom)/2]
}

export type Shape=ReturnType<typeof outlineShape>

export function layoutOutlines(a:Shape,b:Shape,apart:boolean){
  const gap=Math.max(a.width,b.width)*.09
  const w=apart?a.width+gap+b.width:Math.max(a.width,b.width)
  const h=Math.max(a.height,b.height)
  const width=Math.max(w,h*1.35)*1.09,height=width/1.35
  const left=apart?-(b.width+gap)/2:0,right=apart?(a.width+gap)/2:0
  const ideal=width*.25,base=10**Math.floor(Math.log10(ideal))
  const bar=(ideal>=5*base?5:ideal>=2*base?2:1)*base
  return {left,right,bar,width,height,viewBox:[-width/2,-height/2,width,height].join(' ')}
}
