import {createHash} from 'node:crypto'
import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'
import {contours,grids,profile,valid,type Grid} from '../src/components/reading-labs/ContoursModel'

const url='/topics/earth-map-reading/?activity=1#earth-map-reading-section-3'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const map=(lab:Locator)=>lab.getByRole('slider',{name:'在等高线图上移动剖面线'})
const section=(lab:Locator)=>lab.getByRole('slider',{name:'沿剖面选点'})
const value=(lab:Locator)=>lab.locator('.ct-readout b')
test.use({reducedMotion:'reduce'})

// Hashes of the sampled elevations independently decoded from the two
// original Terrarium PNGs. Heights are signed int16 LE in row-major order.
const digests=[
  '5e6eb246cd0d0b51920632bf78e770639cea8296711c1854db4ad24ae5fc6b8d',
  'ce13477dc510196772adb66f964d8d7495e1ca3b1ee3224e16aade2a6d36ba27',
  'e5bec75e3efdbb23f66babf5abe9a2154fd3100a594feb0c219969500789fe95',
]

function heightAt(g:Grid,x:number,y:number){
  const i=Math.min(g.xmax-1,Math.floor(x)),j=Math.min(g.ymax-1,Math.floor(y))
  const dx=x-i,dy=y-j
  const top=g.heights[j],bottom=g.heights[j+1]
  return (1-Math.max(dx,dy))*top[i]+Math.min(dx,dy)*bottom[i+1]+Math.abs(dx-dy)*(dx>dy?top[i+1]:bottom[i])
}

test('Fuji grids agree with the source tiles and the crater has two closed 3600 m contours',()=>{
  for(const [i,grid] of grids.entries()){
    const cells=grid.heights.flat()
    const raw=Buffer.alloc(cells.length*2)
    cells.forEach((h,j)=>raw.writeInt16LE(h,2*j))
    expect(createHash('sha256').update(raw).digest('hex')).toBe(digests[i])
    let error=0
    for(const [h,points] of contours(grid)){
      expect(h%grid.interval).toBe(0)
      for(let j=0;j<points.length;j+=2)error=Math.max(error,Math.abs(heightAt(grid,points[j],points[j+1])-h))
    }
    expect(error).toBeLessThan(1e-8)
  }
  const line=profile(grids[0],32)
  expect([line[8]-line[0],line[40]-line[32]]).toEqual([154,573])
  const edges=contours(grids[1]).get(3600)!
  const graph=new Map<string,string[]>()
  const vertex=(i:number)=>edges[i].toFixed(6)+','+edges[i+1].toFixed(6)
  for(let i=0;i<edges.length;i+=4){
    const p=vertex(i),q=vertex(i+2)
    graph.set(p,[...graph.get(p)||[],q])
    graph.set(q,[...graph.get(q)||[],p])
  }
  expect(Array.from(graph.values()).every(adj=>adj.length===2)).toBe(true)
  let components=0
  const seen=new Set<string>()
  for(const v of graph.keys()){
    if(seen.has(v))continue
    components++
    const todo=[v]
    while(todo.length){
      const id=todo.pop()!
      if(!seen.has(id)){seen.add(id);todo.push(...graph.get(id)!)}
    }
  }
  expect(components).toBe(2)
  expect(valid({scene:2,cut:10,point:25})).toBe(false)
  expect(valid({scene:1,cut:32.5,point:1})).toBe(false)
})

async function ready(page:Page){
  await articleReady(page,'earth-map-reading')
  const lab=page.locator('#earth-map-reading-section-3 .ct-lab')
  await expect(lab).toBeVisible()
  await lab.locator('.ct-pair').evaluate(el=>el.scrollIntoView({block:'center'}))
  await expect.poll(()=>lab.locator('canvas').evaluate(c=>(c as HTMLCanvasElement).getContext('2d')!.getImageData(200,110,1,1).data[3])).toBe(255)
  const fits=await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!,pair=el.querySelector('.ct-pair')!
    const margin=el.getBoundingClientRect()
    return body.scrollWidth<=body.clientWidth+1&&el.scrollWidth<=el.clientWidth+1&&
      pair.clientHeight<=body.clientHeight+2&&Array.from(el.querySelectorAll('button')).every(b=>{
        const rect=b.getBoundingClientRect()
        return rect.left>=margin.left&&rect.right<=margin.right&&rect.height>=40
      })
  })
  expect(fits).toBe(true)
  return lab
}

async function pick(plot:Locator,x:number,y:number,touch:boolean){
  const box=(await plot.boundingBox())!
  const position={x:x*box.width,y:y*box.height}
  if(touch)await plot.tap({position})
  else await plot.click({position})
}

async function check(lab:Locator,scene:number,cut:number,point:number){
  const g=grids[scene]
  await expect(value(lab)).toHaveText(String(profile(g,cut)[point]))
  await expect(section(lab)).toHaveAttribute('aria-valuenow',String(point))
  await expect(map(lab)).toHaveAttribute('aria-valuenow',String(g.vertical?cut:g.limit-cut))
  const [top,bottom]=await lab.locator('.ct-plot').evaluateAll(panels=>panels.map(p=>{
    const node=p.getBoundingClientRect()
    const dot=p.querySelector('.ct-target')!.getBoundingClientRect()
    return [(dot.left+dot.width/2-node.left)/node.width,(dot.top+dot.height/2-node.top)/node.height]
  }))
  expect(top[0]).toBeCloseTo((g.vertical?cut:point)/g.xmax,2)
  expect(top[1]).toBeCloseTo((g.vertical?point:cut)/g.ymax,2)
  expect(bottom[0]).toBeCloseTo(point/g.end,2)
  const ticks=(await lab.locator('.ct-tick').allTextContents()).map(Number)
  expect(bottom[1]).toBeCloseTo((Math.max(...ticks)-profile(g,cut)[point])/(Math.max(...ticks)-Math.min(...ticks)),2)
}

test('Fuji map and profile share a sample on tap, drag and arrow keys, including a north-south cut',async({page,hasTouch})=>{
  const assets:string[]=[]
  page.on('request',r=>{if(r.url().includes('/elevation/'))assets.push(r.url())})
  await page.goto(url)
  const lab=await ready(page)
  await check(lab,0,32,36)
  await pick(map(lab),.25,.375,hasTouch)
  await check(lab,0,24,24)
  await pick(section(lab),.625,.5,hasTouch)
  await check(lab,0,24,60)
  if(!hasTouch){
    const b=(await section(lab).boundingBox())!
    await page.mouse.move(b.x+b.width*.6,b.y+b.height*.5)
    await page.mouse.down()
    await page.mouse.move(b.x+b.width*.25,b.y+b.height*.5,{steps:7})
    await page.mouse.up()
    await check(lab,0,24,24)
  }
  await button(lab,'缓坡段').click()
  await check(lab,0,32,4)
  await expect(value(lab)).toHaveText('1444')
  await button(lab,'山顶火口').click()
  await check(lab,1,16,24)
  await expect(value(lab)).toHaveText('3531')
  await button(lab,'西侧口缘').click()
  await expect(value(lab)).toHaveText('3704')
  await button(lab,'东侧口缘').click()
  await expect(value(lab)).toHaveText('3716')
  await button(lab,'西坡沟谷').click()
  await expect(value(lab)).toHaveText('2801')
  await map(lab).press('ArrowRight')
  await check(lab,2,19,12)
  await map(lab).press('ArrowDown')
  await check(lab,2,19,13)
  await section(lab).press('ArrowLeft')
  await check(lab,2,19,12)
  await pick(map(lab),.25,.75,hasTouch)
  await check(lab,2,9,18)
  await pick(section(lab),.25,.5,hasTouch)
  await check(lab,2,9,6)
  await section(lab).press('Home')
  await check(lab,2,9,0)
  await section(lab).press('End')
  await check(lab,2,9,24)
  expect(assets).toEqual([])
})

test('Fuji in a narrow dark reader restores both axes after reload and leaves a copied link untouched',async({page,context,hasTouch})=>{
  const current=page.viewportSize()!
  await page.setViewportSize(!hasTouch?{width:820,height:900}:current.width>current.height?{width:568,height:320}:{width:320,height:670})
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto(url)
  const lab=await ready(page)
  await button(lab,'西坡沟谷').click()
  await button(lab,'谷北侧').click()
  await expect(value(lab)).toHaveText('2909')
  await button(lab,'谷南侧').click()
  await expect(value(lab)).toHaveText('2903')
  await map(lab).press('ArrowLeft')
  await check(lab,2,17,16)
  await page.reload()
  await ready(page)
  await check(lab,2,17,16)
  const fresh=await context.newPage()
  await fresh.goto(page.url())
  await check(await ready(fresh),0,32,36)
  await fresh.close()
  await page.bringToFront()
  await button(lab,'还原富士山剖面').click()
  await check(lab,0,32,36)
  await lab.locator('summary').click()
  await expect(lab.locator('details')).toContainText('3776 米')
  await expect(lab.getByRole('link',{name:/Terrain Tiles/})).toBeVisible()
})
