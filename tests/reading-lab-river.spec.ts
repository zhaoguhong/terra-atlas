import {createHash} from 'node:crypto'
import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'
import {bands,cellAt,cellCenter,decode,maps,neighbor,scan,summarize,thresholds} from '../src/components/reading-labs/riverClimateModel'

// Hashes independently derived from the original BasinATLAS polygons rasterized
// on the Beck grid. A record is (local cell index, Jan...Dec) as 13 uint16 LE.
const raw = [
  'dde239d2d81b49cce3d4c70c83137e1188dbb572973eeec3635b9fc49d30b090',
  'd5baf64cf8b6baf38a7ac963c7109a07401cc02597c0bd688d39a22bd77d27dd',
  '32c12c3f2fa1db56c809054397cb059cded0fa5d1e33e6ebad5a5cfda34e4bdd',
  'a6f69bba02b4de11f377de97886dd600e30676608f25a46ec8e6c22a16d84634',
  '05b9753f2cbcab81890d843e0d4054bef56af3cd2bc27cd5403889706f76f672',
]

test('river climate: all grid cells, monthly readings and legend bands match the five original regions',()=>{
  expect(maps.map(m=>m.count)).toEqual([1019,1932,575,1388,1205])
  for(const [idx,map] of maps.entries()){
    const cells=decode(map), hash=createHash('sha256')
    expect(cells.filter(Boolean)).toHaveLength(map.count)
    for(const [i,rain] of cells.entries()){
      if(!rain)continue
      const record=Buffer.alloc(26)
      record.writeUInt16LE(i,0)
      rain.forEach((value,m)=>record.writeUInt16LE(value*16,2*(m+1)))
      hash.update(record)
    }
    expect(hash.digest('hex')).toBe(raw[idx])
    const visited=new Set<number>()
    let selected=-1
    for(let n=0;n<map.count;n++){selected=scan(cells,selected,1);visited.add(selected)}
    expect(visited.size).toBe(map.count)
    expect(selected).toBe(scan(cells,0,-1))
    expect(scan(cells,selected,1)).toBe(scan(cells,-1,1))
    for(const {lon,lat,cell} of map.points){
      expect(cellAt(map,2*(lon-map.west)/map.cols,2*(map.north-lat)/map.rows)).toBe(cell)
      const center=cellCenter(map,cell)
      expect(Math.abs(center.lon-lon)).toBeLessThanOrEqual(.25)
      expect(Math.abs(center.lat-lat)).toBeLessThanOrEqual(.25)
    }
    expect(neighbor(map,map.cols-1,'ArrowRight')).toBe(-1)
    expect(neighbor(map,map.cols,'ArrowLeft')).toBe(-1)
    for(let m=0;m<12;m++){
      const drawn=Array(cells.length).fill(-1)
      bands(map,cells,m).forEach((path,level)=>{
        for(const [,x,y,w] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+Z/g)){
          const start=Number(y)*map.cols+Number(x)
          drawn.fill(level,start,start+Number(w))
        }
      })
      expect(drawn).toEqual(cells.map(row=>row?thresholds.filter(n=>row[m]>=n).length-1:-1))
    }
  }
  const nile=decode(maps[0])
  expect(summarize(nile[maps[0].points[2].cell]!).total).toBe(1.5)
  expect(summarize(nile[maps[0].points[0].cell]!)).toEqual({total:1375.5625,wet:374.375,peaks:[7]})
})

const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const errors:string[]=[]
test.beforeEach(({page})=>{
  errors.length=0
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors).toEqual([]))

async function openLab(page:Page,direct=true){
  await page.goto('/topics/world-rivers/'+(direct?'?activity=1':'')+'#world-river-contrast-section-1')
  await articleReady(page,'world-rivers')
  const chapter=page.locator('[data-reading-section="world-river-contrast-section-1"]')
  const lab=chapter.getByRole('region',{name:'沿着大河看雨季'})
  await expect(lab).toBeVisible()
  await expect(chapter.getByRole('region',{name:'降水落地去向模拟器'})).toHaveCount(0)
  await expect(lab.locator('.rc-dot')).toHaveCount(3)
  await expect.poll(()=>lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  return lab
}

test('river climate: January and July update the map and city cells, persisting the month across rivers',async({page})=>{
  const lab=await openLab(page)
  const status=lab.getByRole('status'), time=lab.getByRole('slider',{name:'观察月份'})
  await expect(status).toContainText('阿斯旺')
  await expect(status).toContainText('全年 1.5 毫米')
  const values=lab.locator('.rc-plot strong')
  const contrasts=[
    ['尼罗河',['374.4','150.4','0.0'],['3.6','5.9','0.1']],
    ['亚马孙河',['303.0','20.2','86.4'],['30.9','301.2','215.3']],
    ['恒河',['219.6','210.7','284.4'],['20.3','14.8','11.4']],
    ['密西西比河',['76.4','107.3','109.9'],['12.6','90.2','144.1']],
    ['刚果河',['197.8','6.2','1.7'],['20.4','136.8','168.1']],
  ] as const
  for(const [name,july,january] of contrasts){
    await button(lab,name).click()
    await expect(time).toHaveValue('7')
    await expect(values).toHaveText(july.map(n=>n+'毫米'))
    const shapes=lab.locator('.rc-grid g')
    const summer=await shapes.innerHTML()
    await time.press('Home')
    await expect(values).toHaveText(january.map(n=>n+'毫米'))
    expect(await shapes.innerHTML()).not.toBe(summer)
    await button(lab,'上个月').click()
    await expect(time).toHaveAttribute('aria-valuetext','12 月')
    await button(lab,'下个月').click()
    await expect(time).toHaveValue('1')
    await time.press('End')
    for(let i=0;i<5;i++)await time.press('ArrowLeft')
  }
})

test('river climate: keyboard access includes isolated samples and very wet cells without shifting the controls',async({page})=>{
  const lab=await openLab(page)
  await button(lab,'恒河').click()
  const time=lab.getByRole('slider')
  await time.press('ArrowLeft')
  const grid=lab.locator('.rc-grid')
  const status=lab.getByRole('status')
  await button(lab,'定位 C 古瓦哈提').click()
  const offset=()=>lab.evaluate(el=>el.querySelector('.rc-pad')!.getBoundingClientRect().top-el.getBoundingClientRect().top)
  const start=await offset()
  await grid.press('ArrowDown')
  await grid.press('ArrowDown')
  await expect(status).toContainText('25.25°N 91.75°E')
  await expect(status).toContainText('6 月 1328.8 毫米')
  await expect(lab.locator('.rc-scale')).toContainText('1400 毫米')
  expect(Math.abs(await offset()-start)).toBeLessThanOrEqual(2)
  await grid.press('Enter')
  await expect(status).toContainText('坎普尔')
  await button(lab,'亚马孙河').click()
  await grid.press('Home')
  const first=await status.textContent()
  await grid.press('PageUp')
  const last=await status.textContent()
  expect(last).not.toBe(first)
  await grid.press('PageDown')
  await expect(status).toHaveText(first!)
  await grid.press('End')
  await expect(status).toHaveText(last!)
})

test('river climate: select an unmarked cell, move in half-degree steps and recover after a click outside the region',async({page},info)=>{
  const lab=await openLab(page,false)
  const grid=lab.getByRole('button',{name:/尼罗河降水图/})
  const status=lab.getByRole('status')
  const box=(await grid.boundingBox())!
  const position={x:box.width*(29.25-11)/41,y:box.height*(34-13.75)/40}
  if(info.project.use.hasTouch)await grid.tap({position})
  else await grid.click({position})
  await expect(status).toContainText('13.75°N 29.25°E')
  await expect(status).toContainText('7 月 100.1 毫米')
  await expect(lab.locator('.rc-plot')).toHaveCount(4)
  await grid.press('ArrowLeft')
  await expect(status).toContainText('13.75°N 28.75°E')
  await expect(status).toContainText('7 月 94.2 毫米')
  await button(lab,'向东一格').click()
  await button(lab,'向北一格').click()
  await expect(status).toContainText('14.25°N 29.25°E')
  await grid.click({position:{x:6,y:45}})
  await expect(status).toContainText('这里没有取样')
  await expect(status).toContainText('14.25°N 29.25°E')
  const site=button(lab,'定位 A 巴赫达尔')
  if(info.project.use.hasTouch)await site.tap()
  else await site.click()
  await expect(site).toHaveAttribute('aria-pressed','true')
  await expect(status).toContainText('全年 1375.6 毫米')
  await expect(status).not.toContainText('没有取样')
  await expect(lab.locator('.rc-plot')).toHaveCount(3)
})

test('river climate: direct bar selection, keyboard site changes and source notes explain spatial support',async({page})=>{
  const lab=await openLab(page)
  const bars=lab.locator('.rc-bars').nth(1)
  await bars.locator('span').nth(3).click()
  await expect(lab.getByRole('slider')).toHaveValue('4')
  await expect(lab.getByRole('status')).toContainText('朱巴')
  await button(lab,'定位 C 阿斯旺').press('Space')
  await expect(lab.getByRole('status')).toContainText('阿斯旺')
  await button(lab,'恒河').click()
  await expect(lab.getByRole('slider')).toHaveValue('4')
  await expect(lab.locator('.rc-explain')).toContainText('包括两河')
  await lab.locator('summary').click()
  const detail=lab.locator('.rc-method')
  await expect(detail).toContainText('立方米每秒')
  await expect(detail).toContainText('0.5°')
  await expect(detail).toContainText('4030025450')
  await expect(detail.locator('a[href^="https://"]')).toHaveCount(9)
})

test('river climate: city labels and controls fit the dark reading view at normal and narrow widths',async({page})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await openLab(page)
  for(const narrow of [false,true]){
    if(narrow)await page.setViewportSize({width:320,height:660})
    for(const river of await lab.locator('.rc-pick button').all()){
      await river.click()
      const problems=await lab.evaluate(async el=>{
        const errors:string[]=[]
        for(const site of el.querySelectorAll<HTMLButtonElement>('.rc-dot')){
          site.click()
          await new Promise(requestAnimationFrame)
          const frame=el.querySelector('.rc-map')!.getBoundingClientRect()
          const labels=Array.from(el.querySelectorAll('.rc-site,.rc-dot span,.rc-date,.rc-zero,.rc-north'))
            .map(e=>e.getBoundingClientRect()).filter(b=>b.height)
          labels.forEach((b,i)=>{
            if(b.left<frame.left-1||b.right>frame.right+1||b.top<frame.top-1||b.bottom>frame.bottom+1)errors.push('bounds '+i)
            for(const o of labels.slice(i+1))if(Math.min(b.right,o.right)-Math.max(b.left,o.left)>1&&
              Math.min(b.bottom,o.bottom)-Math.max(b.top,o.top)>1)errors.push('overlap '+i)
          })
          if(el.scrollWidth>el.clientWidth+1)errors.push('overflow')
          if(site.clientWidth<38||site.clientHeight<38)errors.push('small target')
        }
        return errors
      })
      expect(problems).toEqual([])
    }
  }
})
