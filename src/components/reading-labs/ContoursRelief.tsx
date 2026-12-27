import {memo,useEffect,useRef} from 'react'
import {coordinate,type Grid} from './ContoursModel'

const terrain=[[960,130,171,152],[1800,185,197,155],[2600,226,206,150],[3320,224,172,122],[3820,255,245,213]]
function paint(target:HTMLCanvasElement,g:Grid,lines:Map<number,number[]>){
  const ctx=target.getContext('2d')
  if(!ctx)return
  // A coarse image for tint and light, finer strokes for the contour lines.
  const tint=document.createElement('canvas')
  tint.width=432
  tint.height=288
  const brush=tint.getContext('2d')
  if(!brush)return
  const image=brush.createImageData(tint.width,tint.height)
  const step=coordinate(g,0,g.ymax/2).metres
  const shade=g.heights.map((row,y)=>row.map((h,x)=>{
    const dx=((row[x+1]??h)-(row[x-1]??h))/2
    const dy=((g.heights[y+1]?.[x]??h)-(g.heights[y-1]?.[x]??h))/2
    return 50*((step*Math.SQRT2+dx+dy)/Math.hypot(step,dx,dy)-1.16)
  }))
  let pixel=0
  for(let j=0;j<tint.height;j++)for(let i=0;i<tint.width;i++){
    const u=(i+.5)*g.xmax/tint.width,v=(j+.5)*g.ymax/tint.height
    const x=Math.floor(u),y=Math.floor(v),a=u-x,b=v-y
    const interpolate=(z:number[][])=>a>b?
      z[y][x]*(1-a)+z[y][x+1]*(a-b)+z[y+1][x+1]*b :
      z[y][x]*(1-b)+z[y+1][x]*(b-a)+z[y+1][x+1]*a
    const h=interpolate(g.heights),light=interpolate(shade)
    let k=1
    while(k<terrain.length-1&&h>terrain[k][0])k++
    const lo=terrain[k-1],hi=terrain[k],t=(h-lo[0])/(hi[0]-lo[0])
    for(let c=1;c<=3;c++)image.data[pixel++]=lo[c]+(hi[c]-lo[c])*t+light
    image.data[pixel++]=255
  }
  brush.putImageData(image,0,0)
  ctx.drawImage(tint,0,0,target.width,target.height)
  const scale=target.width/g.xmax
  ctx.lineCap='round'
  for(const [h,segments] of lines){
    const major=h%(g.interval*2)===0
    ctx.strokeStyle=major?'#493421':'#65482c'
    ctx.lineWidth=major?3:2.1
    ctx.beginPath()
    for(let i=0;i<segments.length;i+=4){
      ctx.moveTo(segments[i]*scale,segments[i+1]*scale)
      ctx.lineTo(segments[i+2]*scale,segments[i+3]*scale)
    }
    ctx.stroke()
  }
}

export const Relief=memo(function Relief({grid,lines}:{grid:Grid;lines:Map<number,number[]>}){
  const canvas=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{if(canvas.current)paint(canvas.current,grid,lines)},[grid,lines])
  return <canvas ref={canvas} width={864} height={576} aria-hidden="true"/>
})
