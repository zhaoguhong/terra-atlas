import rows from './QuakeDepthData.json'

// The catalog gives depths in km. Both views keep the same eastward x
// coordinate. Project the entire 3-degree latitude band into the section.
export const columns=[72,70,68,66]
const all=rows.map(([time,id,x,y,z,m,kind,horizontal,vertical,magError])=>{
  const lon=Number(x),lat=Number(y),depth=Number(z)
  return {
    time:String(time),id:String(id),lon,lat,depth,mag:Number(m),kind:String(kind),
    horizontal:Number(horizontal),vertical:Number(vertical),magError:Number(magError),
    east:(lon+72)/6,south:(-21-lat)/3,down:depth/300,
    segment:Math.min(2,Math.floor((lon+72)/2)),tone:Math.floor(depth/100),
  }
}).sort((a,b)=>a.lon-b.lon)
export type Quake=typeof all[number]
export const nearby=['us7000q1iy','us6000qucj'].map(id=>all.find(q=>q.id===id)!)
export const peer=(q:Quake)=>q===nearby[0]?nearby[1]:q===nearby[1]?nearby[0]:null

export const samples=[4,4.5,5].map(minimum=>{
  const events=all.filter(e=>e.mag>=minimum)
  const sections=['西段','中段','东段'].map((title,i)=>{
    const region=events.filter(e=>e.segment===i).sort((a,b)=>a.depth-b.depth)
    const n=region.length
    const left=region[Math.floor((n-1)/2)],right=region[Math.floor(n/2)]
    return {title,count:n,median:(left.depth+right.depth)/2,example:left}
  })
  return {
    minimum,events,sections,
    largest:events.reduce((a,b)=>b.mag>a.mag?b:a),
    deepest:events.reduce((a,b)=>b.depth>a.depth?b:a),
  }
})

const depthFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1})
export const km=(value:number)=>depthFormat.format(value)
export const location=(e:Quake)=>Math.abs(e.lat).toFixed(2)+'°S · '+Math.abs(e.lon).toFixed(2)+'°W'
export const label=(e:Quake)=>e.time.slice(0,10)+'，'+location(e)+'，震级 '+e.mag.toFixed(1)+' '+e.kind+'，深度 '+km(e.depth)+' 千米'
