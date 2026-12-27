import copy from '../../../data/reading/explore/contours.json' with {type:'json'}
import data from './ContoursData.json' with {type:'json'}

export type View={scene:number;cut:number;point:number}
export const grids=data.grids.map(({deltas,...grid})=>{
  const heights=deltas.map(row=>{
    let z=0
    return row.map(d=>z+=d)
  })
  const xmax=heights[0].length-1,ymax=heights.length-1
  return {...grid,heights,xmax,ymax,end:grid.vertical?ymax:xmax,limit:grid.vertical?xmax:ymax}
})
export type Grid=typeof grids[number]
export function preset(scene:number,point=copy.scenes[scene].point){
  return {scene,cut:copy.scenes[scene].cut,point}
}
export function valid(v:View){
  if(!v||!Number.isInteger(v.scene)||!Number.isInteger(v.cut)||!Number.isInteger(v.point))return false
  const grid=grids[v.scene]
  return !!grid&&v.cut>=0&&v.cut<=grid.limit&&v.point>=0&&v.point<=grid.end
}
export function profile(g:Grid,cut:number){
  return g.vertical?g.heights.map(row=>row[cut]):g.heights[cut]
}
export function coordinate(g:Grid,x:number,y:number){
  const lon=(g.x0+x*g.stride+.5)*360/data.world-180
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*(g.y0+y*g.stride+.5)/data.world)))
  return {lon,lat:lat*180/Math.PI,metres:40075016.686*Math.cos(lat)*g.stride/data.world}
}

export function keyboard(v:View,map:boolean,key:string){
  const g=grids[v.scene]
  const next={...v}
  const delta=key==='ArrowRight'||key==='ArrowUp'?1:-1
  if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(key)){
    if(!map)next.point+=delta
    else if(key==='ArrowLeft'||key==='ArrowRight')next[g.vertical?'cut':'point']+=delta
    else next[g.vertical?'point':'cut']-=delta
  }else if(['Home','End','PageUp','PageDown'].includes(key)){
    const n=map?g.limit:g.end
    const inverted=map&&!g.vertical
    const current=map?v.cut:v.point
    const step=key==='PageUp'?4:-4
    const updated=key==='Home'?0:key==='End'?n:Math.max(0,Math.min(n,(inverted?n-current:current)+step))
    next[map?'cut':'point']=inverted?n-updated:updated
  }else return
  return valid(next)?next:v
}

// Use the same NW-SE diagonal for each cell's two triangles. Intersections
// on horizontal/vertical edges therefore match the interpolated profiles.
type Vertex=[number,number,number]
type XY=[number,number]
function cross(a:Vertex,b:Vertex,h:number):XY{
  const t=(h-a[2])/(b[2]-a[2])
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
}
export function contours(g:Grid){
  const paths=new Map<number,number[]>()
  function triangle(v:Vertex[]){
    const [low,middle,high]=v.sort((a,b)=>a[2]-b[2])
    for(let h=g.interval*(1+Math.floor(low[2]/g.interval));h<=high[2];h+=g.interval){
      const p=cross(low,high,h)
      const q=h<=middle[2]?cross(low,middle,h):cross(middle,high,h)
      if(p[0]===q[0]&&p[1]===q[1])continue
      if(!paths.has(h))paths.set(h,[])
      paths.get(h)!.push(p[0],p[1],q[0],q[1])
    }
  }
  for(let y=0;y<g.ymax;y++)for(let x=0;x<g.xmax;x++){
    const a:Vertex=[x,y,g.heights[y][x]],c:Vertex=[x+1,y+1,g.heights[y+1][x+1]]
    triangle([a,[x+1,y,g.heights[y][x+1]],c])
    triangle([a,[x,y+1,g.heights[y+1][x]],c])
  }
  return paths
}

// Choose label positions near uncluttered parts of actual contour lines.
const labels=[
  [[1600,12,48],[2200,22,15],[3000,58,21],[2000,77,51]],
  [[3100,7,23],[3400,38,10],[3600,24,13],[3600,26,23]],
  [[2400,5,5],[2700,12,18],[3000,23,5],[3300,30,17]],
]
export function anchors(paths:Map<number,number[]>,scene:number){
  return labels[scene].map(([level,u,v])=>{
    const segments=paths.get(level)!
    let x=0,y=0,dist=Infinity
    for(let i=0;i<segments.length;i+=2){
      const dx=segments[i]-u,dy=segments[i+1]-v
      if(dx*dx+dy*dy<dist){
        dist=dx*dx+dy*dy
        x=segments[i]
        y=segments[i+1]
      }
    }
    return {level,x,y}
  })
}
