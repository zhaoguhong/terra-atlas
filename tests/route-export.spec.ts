import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import routes from './fixtures/route-terrain/routes.json' with {type:'json'}

for(const atlas of [true,false]){
  test('profile CSV keeps the inspected Qinling samples and actual gaps in '+(atlas?'the atlas':'the standalone planner'),async({page},info)=>{
    const headers={'Access-Control-Allow-Origin':'*'}
    const missing='11/1638/819.png'
    await page.route('**/terrarium/**',route=>{
      const path=new URL(route.request().url()).pathname.split('/terrarium/')[1]
      if(!atlas&&path===missing)return route.fulfill({status:503,headers})
      return route.fulfill({headers,contentType:'image/png',path:resolve('tests/fixtures/route-terrain/tiles',path)})
    })
    if(atlas){
      await page.goto('./')
      await page.getByRole('button',{name:'画路线',exact:true}).click()
      await page.getByRole('group',{name:'载入示例路线'}).getByRole('button',{name:'西安至汉中'}).click()
      await page.getByRole('button',{name:'对照秦岭北坡的陡升'}).click()
    }else{
      await page.goto('./routes/#'+new URLSearchParams({points:JSON.stringify(routes.qinling),km:'[43.171,55.163]'}))
      await expect(page.getByRole('button',{name:/定位缺口/})).toBeVisible()
    }
    await page.locator('.planner-details summary').click()
    const event=page.waitForEvent('download')
    await page.getByRole('button',{name:'导出样点 CSV'}).click()
    const file=await event
    expect(file.suggestedFilename()).toBe('terra-atlas-profile.csv')
    const path=info.outputPath('profile.csv')
    await file.saveAs(path)
    const [header,...rows]=(await readFile(path,'utf8')).trim().split('\r\n').map(row=>row.split(','))
    expect(header.slice(1,5)).toEqual(['球面里程（公里）','经度','纬度','Terrarium 高程（米）'])
    expect(rows).toHaveLength(553)
    expect(rows.every((r,i)=>Number(r[0])===i&&r.length===header.length&&r[8]==='11'&&(!i||Number(r[1])>Number(rows[i-1][1])))).toBe(true)
    expect(rows.filter(r=>r[6]).map(r=>[r[0],r[6],Math.round(Number(r[4]))])).toEqual([['108','甲',496],['138','乙',2193]])
    expect(rows.filter(r=>r[7]).map(r=>[Number(r[2]),Number(r[3])])).toEqual(routes.qinling.map(p=>p.coordinate))
    expect(rows.filter(r=>r[4]===''&&r[5]==='缺测')).toHaveLength(atlas?0:11)
    expect(rows.filter(r=>r[4]==='0')).toHaveLength(0)
  })
}
