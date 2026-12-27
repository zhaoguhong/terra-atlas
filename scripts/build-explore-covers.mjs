// Render tiny map covers from the same projections and local observations as the
// interactive lessons. No WebGL, terrain layers or population grids in the library.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const server=await createServer({cacheDir:'node_modules/.vite-explore-covers',logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
const browser=await chromium.launch()
try{
  await server.listen()
  const page=await browser.newPage()
  const origin=server.resolvedUrls.local[0]
  await page.route(origin,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html></html>'}))
  await page.goto(origin)
  const images=await page.evaluate(async()=>{
    const globe=await import('/src/explore/latitude/projection.ts')
    const {hu,width,height}=await import('/src/explore/population/grid.ts')
    const raster=await globe.texture(false)
    const canvas=document.createElement('canvas')
    const w=canvas.width=360,h=canvas.height=276
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    const encode=()=>canvas.toDataURL('image/webp',.83).split(',')[1]
    function line(points,color,size){
      ctx.beginPath()
      for(const [x,y] of points)ctx.lineTo(x,y)
      ctx.strokeStyle=color
      ctx.lineWidth=size
      ctx.lineJoin='round'
      ctx.stroke()
    }
    function pin(x,y){
      ctx.beginPath()
      ctx.arc(x,y,7,0,Math.PI*2)
      ctx.fillStyle='#fff7cc'
      ctx.fill()
      ctx.strokeStyle='#243c35'
      ctx.lineWidth=3
      ctx.stroke()
    }
    function earth(cx,cy,size,lon,lat){
      const layer=document.createElement('canvas')
      layer.width=layer.height=size
      globe.createFrame(size,lat,raster)(layer.getContext('2d'),lon)
      ctx.fillStyle='#10303d'
      ctx.fillRect(0,0,w,h)
      ctx.drawImage(layer,cx-size/2,cy-size/2)
      const globePoint=globe.project(lon,lat)
      return (x,y)=>{
        const pt=globePoint(x,y)
        return pt.front?[cx+(pt.x-50)*size/100,cy+(pt.y-50)*size/100]:null
      }
    }
    const centered=earth(180,171,337,115,19)
    const parallel=Array.from({length:361},(_,i)=>centered(i+115-180,34.34)).filter(Boolean)
    line(parallel,'#15291e90',8)
    line(parallel,'#ffdd90',4)
    pin(...centered(108.94,34.34))
    const latitude=encode()
    // Northern solstice viewed from the terminator. Sunlight comes from the left.
    const angle=23.44*Math.PI/180,cx=224,cy=138,r=111
    earth(cx,cy,2*r,22,0)
    ctx.save()
    const layer=document.createElement('canvas')
    layer.width=layer.height=2*r
    layer.getContext('2d').drawImage(canvas,cx-r,cy-r,2*r,2*r,0,0,2*r,2*r)
    ctx.fillStyle='#10303d'
    ctx.fillRect(0,0,w,h)
    ctx.translate(cx,cy)
    ctx.rotate(-angle)
    ctx.drawImage(layer,-r,-r)
    line([[0,-r-33],[0,r+33]],'#fff4c1',3.5)
    ctx.restore()
    ctx.beginPath()
    ctx.arc(cx,cy,r,-Math.PI/2,Math.PI/2)
    ctx.fillStyle='#07121cbd'
    ctx.fill()
    const sun=ctx.createRadialGradient(0,cy,19,0,cy,116)
    sun.addColorStop(0,'#ffc552')
    sun.addColorStop(1,'#f4892c00')
    ctx.fillStyle=sun
    ctx.fillRect(0,0,w,h)
    ctx.beginPath()
    ctx.arc(-30,cy,77,0,2*Math.PI)
    ctx.fillStyle='#ffdf83'
    ctx.fill()
    for(let y=cy-90;y<=cy+90;y+=30) line([[58,y],[104,y]],'#ffc96e',2)
    const seasons=encode()
    for(const layer of ['relief.webp','density.png']){
      const image=new Image()
      image.src='/src/explore/population/'+layer
      await image.decode()
      ctx.drawImage(image,0,0,w,h)
    }
    const ends=hu.map(p=>[p.x/width*w,p.y/height*h])
    line(ends,'#fff6cd',9)
    line(ends,'#944039',4)
    for(const [x,y] of ends)pin(x,y)
    const population=encode()
    async function photo(file){
      const img=new Image()
      img.src='/'+file
      await img.decode()
      return img
    }
    const json=path=>fetch('/'+path).then(r=>r.json())
    const grainData=await import('/src/explore/grain/model.ts')
    const outlines=grainData.drawProvinces(await json('data/learning-provinces.geojson'))
    ctx.fillStyle='#d2e6e0'
    ctx.fillRect(0,0,w,h)
    ctx.save()
    const scale=h/grainData.height
    ctx.translate((w-grainData.width*scale)/2,0)
    ctx.scale(scale,scale)
    for(const province of outlines){
      const region=grainData.lastYear.regions[province.id]
      const path=new Path2D(province.d)
      ctx.fillStyle=region?grainData.shade(region.values[1],grainData.metrics[0]):'#f6f7ed'
      ctx.fill(path,'evenodd')
      ctx.strokeStyle='#f9fbeb'
      ctx.lineWidth=2
      ctx.stroke(path)
    }
    ctx.restore()
    const grain=encode()
    const {drawNetwork}=await import('/src/explore/rail/tracks.ts')
    const {unpackJson}=await import('/src/lib/packed-json.ts')
    const tracks=await unpackJson(await fetch('/explore-data/rail/tracks.json.gz'))
    const frame={x:176,y:66,w:264,h:202}
    ctx.drawImage(await photo('src/explore/population/relief.webp'),frame.x*4,frame.y*4,frame.w*4,frame.h*4,0,0,w,h)
    drawNetwork(ctx,tracks,frame,w,h)
    const rail=encode()
    const basin=await photo('src/explore/sichuan/relief.webp')
    const {places}=(await import('/src/explore/sichuan/sample.json')).default
    const {rivers:basinRivers}=await json('explore-data/sichuan/rivers.json')
    const basinScale=h/basin.naturalHeight
    const basinCrop=(basin.naturalWidth*basinScale-w)/2
    ctx.drawImage(basin,-basinCrop,0,basin.naturalWidth*basinScale,h)
    for(const river of basinRivers)for(const segment of river.lines){
      const points=[]
      for(let j=0;j<segment.length;j+=2)points.push([segment[j]*basinScale/100-basinCrop,segment[j+1]*basinScale/100])
      line(points,'#126185',river.name==='长江'?3.3:2)
    }
    for(const p of places)if(['chengdu','chongqing','danba','yibin'].includes(p.id))pin(p.x*basinScale-basinCrop,p.y*basinScale)
    const sichuan=encode()
    ctx.drawImage(await photo('explore-data/transect/relief.webp'),640,0,986,756,0,0,w,h)
    line([[0,h/2],[w,h/2]],'#172e31b8',7)
    line([[0,h/2],[w,h/2]],'#fff4a7',2.6)
    const transect=encode()
    const hexiLeft=300,hexiWidth=1290*w/h
    for(const name of ['relief.webp','crops.png']){
      const img=await photo('explore-data/hexi/'+name)
      ctx.drawImage(img,hexiLeft/2200*img.width,0,hexiWidth/2200*img.width,img.height,0,0,w,h)
    }
    const basins=await json('explore-data/hexi/rivers.geojson')
    for(const {geometry} of basins.features)if(geometry.type==='MultiLineString'){
      for(const branch of geometry.coordinates){
        const pts=branch.map(([lon,lat])=>[((lon-93.5)*200-hexiLeft)/hexiWidth*w,(41.5-lat)/5*h])
        line(pts,'#fff8dc',3.8)
        line(pts,'#16618c',2)
      }
    }
    const hexi=encode()
    // Show where the Han meets the Yangtze and where the ships part off Africa.
    const river=await import('/src/explore/river.ts')
    const channels=river.waterways(await json('explore-data/yangtze/reaches.geojson'))
    const sx=1470,sy=220,sw=1180,sh=sw*h/w
    ctx.drawImage(await photo('explore-data/terrain/yangtze.webp'),sx,sy,sw,sh,0,0,w,h)
    const reach=({x,y})=>[(x-sx)/sw*w,(y-sy)/sh*h]
    for(const channel of [channels.han,channels.main])line(channel.points.map(reach),'#fff6e7',6.5)
    line(channels.han.points.map(reach),'#0c8193',3.2)
    line(channels.main.points.map(reach),'#0c5281',3.8)
    pin(...reach(channels.junction))
    const yangtze=encode()
    const {track,parse,sharedWater}=await import('/src/explore/passage/model.ts')
    const {port}=parse(new URLSearchParams())
    const world=await photo('explore-data/passage/seas.webp')
    ctx.drawImage(world,0,0,world.height*w/h,world.height,0,0,w,h)
    ctx.save()
    ctx.scale(h/world.height,h/world.height)
    for(const [path,stroke] of [[track(port,'cape').path,'#b75026'],[track(port,'suez').path,'#0c4f87'],[sharedWater(port),'#16564d']]){
      const route=new Path2D(path)
      ctx.lineWidth=6*world.height/h
      ctx.strokeStyle='#fff7dc'
      ctx.stroke(route)
      ctx.lineWidth=3*world.height/h
      ctx.strokeStyle=stroke
      ctx.stroke(route)
    }
    ctx.restore()
    const passage=encode()
    const oceanMap=await import('/src/explore/ocean/field.ts')
    const {position,preset}=await import('/src/explore/ocean/model.ts')
    const sea=document.createElement('canvas')
    sea.width=1440
    sea.height=720
    oceanMap.paint(sea.getContext('2d'),await oceanMap.fetchMonth(9,new AbortController().signal),true)
    ctx.fillStyle='#dfddd4'
    ctx.fillRect(0,0,w,h)
    // Keep the equator horizontal and crop the Pacific with square cells.
    const crop=2.5,x0=(sea.width-w*crop)/2+60,y0=(sea.height-h*crop)/2
    ctx.drawImage(sea,x0,y0,w*crop,h*crop,0,0,w,h)
    const dots=preset('pacific').map(cell=>{
      const [u,v]=position(cell,true)
      return [(u*sea.width-x0)/crop,(v*sea.height-y0)/crop]
    })
    line(dots,'#fffcdf',2)
    for(const [x,y] of dots)pin(x,y)
    const ocean=encode()
    return {latitude,seasons,population,grain,rail,sichuan,hexi,transect,yangtze,passage,ocean}
  })
  const manifest={}
  for(const [id,encoded] of Object.entries(images)){
    const path='media/previews/interactive-'+id+'.webp'
    const buf=Buffer.from(encoded,'base64')
    const sources={
      population:['src/explore/population/sample.json','src/explore/population/relief.webp','src/explore/population/density.png'],
      hexi:['public/explore-data/hexi/relief.webp','public/explore-data/hexi/crops.png','public/explore-data/hexi/rivers.geojson'],
      transect:['public/explore-data/transect/relief.webp'],
      grain:['data/reading/explore/grain-stats.json','public/data/learning-provinces.geojson'],
      rail:['src/explore/population/relief.webp','public/explore-data/rail/tracks.json.gz'],
      sichuan:['src/explore/sichuan/relief.webp','src/explore/sichuan/sample.json','public/explore-data/sichuan/rivers.json'],
      yangtze:['public/explore-data/terrain/yangtze.webp','public/explore-data/yangtze/reaches.geojson'],
      ocean:['src/explore/ocean/grids/sst-09.bin.gz','src/explore/ocean/samples.json'],
      passage:['public/explore-data/passage/seas.webp','data/reading/explore/passage-routes.json'],
    }[id]||['public/explore-data/terrain/globe.webp']
    const inputs={}
    for(const file of sources)inputs[file]=hash(await readFile(file))
    await writeFile('public/'+path,buf)
    manifest[id]={path,width:360,height:276,inputs,sha256:hash(buf)}
    console.log(path,buf.length)
  }
  // The directory's miniatures are 74–175 CSS pixels wide. Keep the much
  // larger maps and imagery for the reader. Do not crop geographic coverage.
  for(const [id,file,width] of [
    ['qinling','explore-data/terrain/divide.webp',660],
    ['route','media/routes/qinling-relief.webp',156],
    ['satellite','media/previews/mamore-1985.webp',300],
    ['provinces','media/previews/relief-sichuan.webp',292],
    ['china-seasons','media/previews/hainan-clouds.webp',320],
  ]){
    const {encoded,height}=await page.evaluate(async({file,width})=>{
      const image=new Image()
      image.src='/'+file
      await image.decode()
      const canvas=document.createElement('canvas')
      canvas.width=width
      canvas.height=Math.round(image.naturalHeight*width/image.naturalWidth)
      const ctx=canvas.getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(image,0,0,width,canvas.height)
      return {encoded:canvas.toDataURL('image/webp',.76).split(',')[1],height:canvas.height}
    },{file,width})
    const path='media/previews/interactive-'+id+'.webp'
    const buf=Buffer.from(encoded,'base64')
    await writeFile('public/'+path,buf)
    manifest[id]={path,width,height,inputs:{['public/'+file]:hash(await readFile('public/'+file))},sha256:hash(buf)}
    console.log(path,buf.length)
  }
  await writeFile('data/reading/explore/story-covers.json',JSON.stringify(manifest,null,2)+'\n')
} finally {
  await browser.close()
  await server.close()
}
