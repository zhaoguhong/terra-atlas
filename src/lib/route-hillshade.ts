import {type planRouteTerrain,tileSize,cachedTerrainTile,terrainHeight} from './route-profile.ts'
import type {Coordinate} from './measure.ts'

type Plan=ReturnType<typeof planRouteTerrain>
export type Hillshade={
  width:number
  height:number
  zoom:number
  rgba:Uint8ClampedArray<ArrayBuffer>
  coordinates:[Coordinate,Coordinate,Coordinate,Coordinate]
}

const padding=192
const fade=76
const degrees=180/Math.PI

// Clip to the selected part of this route. Crossing the dateline or a
// very wide selection should never allocate a world-sized texture.
function shadeBounds(plan:Plan,pinned:number[]){
  if(pinned.length!==2||pinned[0]===pinned[1]||plan.zoom<7||plan.outside)return
  const from=Math.min(...pinned),to=Math.max(...pinned)
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(const [tile,cells] of plan.groups){
    const [,tx,ty]=tile.split('/').map(Number)
    for(const {index,offset} of cells){
      if(index<from||index>to)continue
      const x=tx*tileSize+offset/4%tileSize
      const y=ty*tileSize+Math.floor(offset/(4*tileSize))
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,y);bottom=Math.max(bottom,y)
    }
  }
  if(left>right)return
  const world=tileSize*2**plan.zoom
  left=Math.max(left-padding,0)
  top=Math.max(top-padding,0)
  const width=Math.min(world,right+padding+1)-left
  const height=Math.min(world,bottom+padding+1)-top
  if(Math.max(width,height)>2048||width*height>1024**2)return
  return {left,top,width,height,world}
}

const lat=(y:number,world:number)=>Math.atan(Math.sinh(Math.PI*(1-2*y/world)))

// Yield at bounded intervals so drawing a large corridor can span frames.
// The tile accessor is read-only. Only tiles in this plan are consulted.
export function* routeHillshade(plan:Plan,pinned:number[],getTile=cachedTerrainTile):Generator<void,Hillshade|undefined>{
  const bounds=shadeBounds(plan,pinned)
  if(!bounds)return
  const {left,top,width,height,world}=bounds
  const elevation=new Float32Array(width*height)
  const distance=new Uint8Array(width*height)
  for(const key of plan.groups.keys()){
    const [,tx,ty]=key.split('/').map(Number)
    const x0=tx*tileSize-left,y0=ty*tileSize-top
    if(x0>=width||x0+tileSize<=0||y0>=height||y0+tileSize<=0)continue
    const pixels=getTile(key)
    if(!pixels)continue
    for(let y=Math.max(1,y0);y<Math.min(height-1,y0+tileSize);y++){
      if(y%16===0)yield
      for(let x=Math.max(1,x0);x<Math.min(width-1,x0+tileSize);x++){
        const offset=((y-y0)*tileSize+x-x0)*4
        const z=terrainHeight(pixels,offset)
        if(z===null)continue
        const i=y*width+x
        elevation[i]=z
        distance[i]=fade
      }
    }
  }
  // Fade towards missing cells and the outer rim. Internal tile seams
  // have real neighbours on both sides, just like any other pixel.
  for(let i=width;i<distance.length-width;i++){
    if(i%16384===0)yield
    if(distance[i])distance[i]=Math.min(fade,distance[i-width]+1,distance[i-1]+1)
  }
  const rgba=new Uint8ClampedArray(width*height*4)
  let visible=false
  for(let y=height-2;y>0;y--){
    if(y%8===0)yield
    const span=4*Math.PI*6378137*Math.cos(lat(top+y+.5,world))/world
    for(let i=y*width+width-2;i>y*width;i--){
      if(!distance[i])continue
      const d=distance[i]=Math.min(distance[i],distance[i+width]+1,distance[i+1]+1)
      if(d<=1)continue
      const dx=(elevation[i+1]-elevation[i-1])/span
      const dy=(elevation[i+width]-elevation[i-width])/span
      // Northwest illumination at 45 degrees, relative to a level surface.
      const light=((dx+dy)*.5+Math.SQRT1_2)/Math.sqrt(1+dx*dx+dy*dy)-Math.SQRT1_2
      const t=(d-1)/(fade-1)
      const alpha=255*Math.min(.68,Math.abs(light)*(light>0?2.5:1.2))*t*t*(3-2*t)
      if(alpha<1)continue
      visible=true
      rgba[4*i]=light>0?255:18
      rgba[4*i+1]=light>0?253:46
      rgba[4*i+2]=light>0?229:49
      rgba[4*i+3]=alpha
    }
  }
  if(!visible)return
  const corner=(x:number,y:number):Coordinate=>[x*360/world-180,lat(y,world)*degrees]
  const coordinates:[Coordinate,Coordinate,Coordinate,Coordinate]=[
    corner(left,top),corner(left+width,top),corner(left+width,top+height),corner(left,top+height),
  ]
  return {rgba,width,height,coordinates,zoom:plan.zoom}
}
