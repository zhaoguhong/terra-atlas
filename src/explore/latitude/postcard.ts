import type {ClimatePlace} from '../../types'
import {latitude, longitude, monthValue, name, plotScale, series, unit, type Metric} from './model'
import {createFrame, midpoint, project, texture} from './projection'

const ink = '#102f39', muted = '#536968', paper = '#faf9f5'
const accents = ['#117269','#ad4d24']
const font = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif'

function symbol(ctx: CanvasRenderingContext2D,x: number,y: number,r: number,i: number,color: string) {
  ctx.beginPath()
  if (i) {
    ctx.moveTo(x-r,y)
    ctx.lineTo(x,y-r)
    ctx.lineTo(x+r,y)
    ctx.lineTo(x,y+r)
    ctx.closePath()
  } else ctx.arc(x,y,r,0,2*Math.PI)
  ctx.fillStyle = color
  ctx.fill()
}

async function inset(ctx: CanvasRenderingContext2D,sites: ClimatePlace[]) {
  const [a,b] = sites
  const size = 350
  const lon = b ? midpoint(a.coordinates[0],b.coordinates[0]) : a.coordinates[0]
  const lat = Math.abs(a.coordinates[1]) < 5 ? 0 : a.coordinates[1]*.88
  const point = project(lon,lat)
  const globe = document.createElement('canvas')
  globe.width = globe.height = size
  const surface = globe.getContext('2d')!
  // A missing relief tile need not prevent saving the series and coordinates.
  const terrain = await texture(false).catch(()=>null)
  if (terrain) createFrame(size,lat,terrain)(surface,lon)
  else {
    surface.fillStyle = '#15556b'
    surface.beginPath()
    surface.arc(size/2,size/2,size/2,0,Math.PI*2)
    surface.fill()
  }
  ctx.save()
  ctx.translate(667,30)
  ctx.drawImage(globe,0,0)
  ctx.beginPath()
  ctx.arc(size/2,size/2,size/2,0,Math.PI*2)
  ctx.strokeStyle = '#8fb6b9'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  let pen = false
  for (let x=-180; x<=180; x++) {
    const p = point(x,a.coordinates[1])
    if (p.front) {
      if (pen) ctx.lineTo(p.x*size/100,p.y*size/100)
      else ctx.moveTo(p.x*size/100,p.y*size/100)
    }
    pen = p.front
  }
  ctx.strokeStyle = ink
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.strokeStyle = '#ffdf90'
  ctx.lineWidth = 3
  ctx.stroke()
  sites.forEach((site,i)=>{
    const p = point(...site.coordinates)
    if (!p.front) return
    symbol(ctx,p.x*size/100,p.y*size/100,13,i,ink)
    symbol(ctx,p.x*size/100,p.y*size/100,9,i,i?'#ffbc75':'#69e6d6')
  })
  ctx.restore()
}

export async function postcard(sites: ClimatePlace[],month: number,metric: Metric) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法绘制对照图')
  const values = sites.map(p=>series(p,metric))
  const selected = values.map(v=>v[month-1])
  const rainfall = metric==='rain'
  const two = sites.length===2
  const label = (s: string,x: number,y: number,size: number,color: string,weight=500,maxWidth=970) => {
    ctx.fillStyle = color
    ctx.font = weight+' '+size+'px '+font
    ctx.fillText(s,x,y,maxWidth)
  }
  ctx.fillStyle = paper
  ctx.fillRect(0,0,1080,1350)
  ctx.fillStyle = ink
  ctx.fillRect(0,0,1080,411)
  await inset(ctx,sites)
  label('山河图　／　沿着一条纬线环游世界',60,82,27,'#b2d5d6')
  label(month+' 月'+(rainfall?'降水量':'平均气温'),60,185,59,'#ffffff',650)
  label((two?'相差 '+monthValue(Math.abs(selected[0]-selected[1])):monthValue(selected[0]))+' '+unit(metric),60,277,58,'#ffdf90',650,560)
  label('金线经过 '+latitude(sites[0].coordinates[1])+(two?'　两地纬度差 '+Math.abs(sites[0].coordinates[1]-sites[1].coordinates[1]).toFixed(2)+'°':''),60,353,27,'#d2e3e2')
  sites.forEach((site,i) => {
    const x = 60+(two?493:0)*i
    symbol(ctx,x+11,487,12,i,accents[i])
    label(name(site),x+38,501,37,ink,650,420)
    label(latitude(site.coordinates[1])+'   '+longitude(site.coordinates[0]),x,553,26,muted)
    label(monthValue(selected[i])+' '+unit(metric),x,638,58,accents[i],650,438)
  })
  const {ticks,top,bottom} = plotScale(values,metric)
  const x = (i: number) => 120+(i+.5)*75
  const y = (v: number) => 725+344*(top-v)/(top-bottom)
  ctx.fillStyle = '#e9eee7'
  ctx.fillRect(x(month-1)-37,691,74,444)
  ctx.textAlign = 'right'
  for (const n of ticks) {
    ctx.fillStyle = n===0?'#879998':'#d9ded9'
    ctx.fillRect(120,y(n),900,2)
    label(String(n),102,y(n)+9,24,muted)
  }
  ctx.textAlign = 'center'
  for(let i=0;i<12;i++) label(String(i+1),x(i),1118,26,month===i+1?ink:muted,month===i+1?700:450)
  ctx.textAlign = 'left'
  values.forEach((data,i)=>{
    ctx.fillStyle = ctx.strokeStyle = accents[i]
    if (!rainfall) {
      ctx.setLineDash(i?[14,9]:[])
      ctx.beginPath()
      data.forEach((v,n)=>ctx.lineTo(x(n),y(v)))
      ctx.lineWidth = 5
      ctx.stroke()
    }
    data.forEach((v,n)=>{
      if (rainfall) ctx.fillRect(x(n)+(two?(i?2:-25):-11),y(v),23,y(0)-y(v))
      else symbol(ctx,x(n),y(v),n===month-1?11:6,i,accents[i])
    })
  })
  ctx.fillStyle = '#d9ded9'
  ctx.fillRect(60,1170,960,2)
  const displaced = sites.filter(s => s.sampling!=='containing grid cell')
  label(displaced.length ? displaced.map(name).join('、')+'取自附近的陆地格网。' : '逐月气候值取自参考点所在格网。',60,1220,26,ink)
  label('1991–2020 年 · 0.5° 格网平均 · Beck 等 (2023) V3 · CC BY 4.0',60,1272,25,muted)
  label('doi:10.1038/s41597-023-02549-6　／　地形与陆地轮廓　Natural Earth',60,1314,23,muted)
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('无法生成图片')),'image/png'))
}
