// Compose the same labelled SVG for the article, static fallback and zoom.
// Refer to measured grids, never interpolate a current, shoreline or slab.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const root='data/reading/field-studies/'
const gridPath=root+'grids.json'
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const grids=read(gridPath)
const ne='ca96624a56bd078437bca8184e78163e5039ad19'
const cities='public/data/auxiliary-cities.geojson',peaks='public/data/peaks.geojson'
const cc='https://creativecommons.org/licenses/by/4.0/'
const cityURL='https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/'
const oceanURL='https://doi.org/10.25921/RE9P-PT57'
const quakeURL='https://doi.org/10.5066/F7MS3QZH'
const fonts="'PingFang SC','Noto Sans CJK SC','Microsoft YaHei',sans-serif"
const fmt=n=>Number(n.toFixed(1))
const paper='#faf9f2',ink='#112e37'
const text=(x,y,label,size=32,anchor='middle',weight=600,fill=ink,halo='none')=>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" fill="${fill}" stroke="${halo}" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${label}</text>`
const rect=(x,y,w,h,fill,opacity=1)=>`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="${fill}" opacity="${opacity}"/>`
const circle=(x,y,r,fill,stroke='#fff',width=3)=>`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
const line=(x,y,x2,y2,stroke,extra='')=>`<path d="M${fmt(x)} ${fmt(y)} L${fmt(x2)} ${fmt(y2)}" stroke="${stroke}" stroke-width="2" ${extra}/>`
function panel([west,south,east,north],x,y,w,h){
  return {
    X:lon=>x+(lon-west)*w/(east-west),Y:lat=>y+(north-lat)*h/(north-south),
    image:layer=>`<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" style="image-rendering:pixelated" href="data:image/png;base64,${layer.png}"/>`,
  }
}
function scale(layer,y){
  const dx=916/layer.colors.length
  return layer.colors.map((c,i)=>rect(42+i*dx,y,dx+.3,26,'#'+c)).join('')+
    layer.breaks.map((v,i)=>text(42+(i+1)*dx,y+60,v,30)).join('')
}

function geography(articleId,featurePath){
  const relevant=read(root+articleId+'.json').places
  const candidates=new Map(read(featurePath).features.map(f=>[f.properties.id,f]))
  return relevant.filter(p=>p.cityId||p.featureIds.length).map(p=>{
    const id=p.cityId||p.featureIds[0],feature=candidates.get(id)
    assert.equal(feature.properties.name,p.name)
    assert.equal(feature.geometry.type,'Point')
    return {id,card:p.id,name:p.name,xy:feature.geometry.coordinates}
  })
}
function map(grid,features,{id,title,alt,height,content,versions,sources,...details}){
  const featureIds=features.map(f=>f.id)
  const path=features[0].id.startsWith('city-')?cities:peaks
  const locked=grid.inputs.filter(p=>p.startsWith('data/raw/'))
  return {
    id,title,alt,kind:'map',path:'media/reading/'+id+'.svg',width:1000,height,
    license:'CC BY 4.0',licenseUrl:cc,sourceUrl:sources[0],sourceUrls:sources,
    placeIds:features.map(f=>f.card),featureIds,
    inputs:[{path:gridPath,sha256:hash(gridPath)},{path,sha256:hash(path),featureIds},
      ...grid.inputs.filter(p=>p.startsWith('public/')).map(path=>({path,sha256:grids.locks[path]}))],
    rawInputs:locked.map(path=>({path,sha256:grids.locks[path]})),
    inputVersions:[...versions.map(([id,version,license])=>({id,version,license})),
      {id:path===cities?'natural-earth-10m-populated-places':'natural-earth-10m-elevation-points',version:ne,license:'Public domain'}],
    ...details,
    svg:`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}" viewBox="0 0 1000 ${height}" role="img" font-family="${fonts}"><title>${title}</title><desc>${alt}</desc>${rect(0,0,1000,height,paper)}${content}</svg>\n`,
  }
}

function atlantic(grid){
  const ports=geography('atlantic-winter',cities)
  const {X,Y,image}=panel(grid.bounds,24,90,952,584)
  const y=Y(grid.samples[0][1])
  const labels=['1 月','7 月']
  return grid.months.map((layer,i)=>{
    const [a,b]=layer.temps,month=labels[i]
    const title=month+'的北大西洋海面温度'
    const alt=`${month}，北纬 47.875° 西侧样点为 ${a}℃，东侧样点为 ${b}℃，东侧高 ${(b-a).toFixed(1)}℃。`
    const content=[
      text(35,60,month+'平均海温（℃）',42,'start',700),
      text(967,58,'1991—2020 年',31,'end',500),
      image(layer),
      line(X(ports[0].xy[0]),y,X(ports[1].xy[0]),y,'#142f43','stroke-dasharray="8 7"'),
      ...ports.map(({name,xy:[x,z]},j)=>circle(X(x),Y(z),8,ink)+text(X(x)+(j?5:-5),Y(z)+51,name,34,'middle',650,ink,paper)),
      ...grid.samples.map(([x],j)=>{
        const cx=X(x)
        return line(cx,y-15,cx,y-60,ink)+circle(cx,y,12,paper,ink,5)+
          `<rect x="${fmt(cx-80)}" y="${fmt(y-122)}" width="160" height="65" rx="12" fill="#102c3c"/>`+
          text(cx,y-76,layer.temps[j]+'℃',40,'middle',700,'#fff')
      }),
      text(500,632,'北大西洋',37,'middle',600,ink,paper),
      scale(layer,695),
    ].join('')
    return map(grid,ports,{
      id:i?'atlantic-sea-july':'atlantic-sea-january',title,alt,height:780,content,
      caption:alt+'空心圆标出海面网格中心，实心点标出港口。灰色为海温数据未覆盖的陆地等区域。',
      sources:[oceanURL,'https://psl.noaa.gov/data/gridded/data.noaa.oisst.v2.highres.html',cityURL],
      versions:[['noaa-oisst','v2.1 · PSL 1991–2020 monthly means, 0.25°','Public domain']],
      author:'山河图制图 · Huang 等（2020）、NOAA NCEI / PSL、Natural Earth',
      processing:'用 NOAA PSL 提供的 1991—2020 年 0.25° OISST 月平均气候值，按同一色标显示西经 80° 至东经 12°、北纬 29° 至 67°。等距圆柱投影。样点同在北纬 47.875°，分别在西经 50.125°、10.125°。保留原资料掩膜和海冰区估值，海面温度不代表空气温度或海流速度。',
      ...(!i?{comparison:{
        otherId:'atlantic-sea-july',labels,title:'同一条纬线上，海水相差几度？',
        prompt:'沿虚线比较两个空心圆。到了夏天，哪一边的海面升温更多？',
      }}:{}),
    })
  })
}

function japan(grid){
  const peaksInBand=geography('japan-arc',peaks)
  const {X,Y,image}=panel(grid.bounds,105,90,864,278)
  const [mountain]=peaksInBand
  const depthY=d=>494+d*1.9
  const color=d=>d<70?'#a83424':'#392b78'
  const dots=profile=>grid.events.map(([lon,lat,depth])=>
    circle(X(lon),profile?depthY(depth):Y(lat),5,color(depth),paper,.8)
  ).join('')
  const content=[
    text(34,58,'本州东北的震中',41,'start',700),
    circle(483,45,10,color(35)),text(502,56,'浅于 70 km',30,'start'),
    circle(738,45,10,color(75)),text(757,56,'70 km 及以上',30,'start'),
    image(grid),
    ...[38,39,40].map(lat=>text(88,Y(lat)+10,lat+'°N',27,'end',500)),
    text(X(140.22),Y(38.55)+11,'本州',33,'middle',700,ink,paper),
    text(X(145.37),Y(39.5)+11,'太平洋',33,'middle',600,ink,paper),
    ...[138,140,142,144,146].map(lon=>
      line(X(lon),90,X(lon),368,'#fff','stroke-opacity=".55" stroke-dasharray="5 5"')+
      text(X(lon),407,lon+'°E',29,'middle',550)),
    `<g opacity=".88">${dots(false)}</g>`,
    line(X(140.35),Y(39.81),X(mountain.xy[0]),Y(mountain.xy[1]),ink),
    circle(X(mountain.xy[0]),Y(mountain.xy[1]),8,ink),
    text(X(139.84),Y(39.8)+10,mountain.name,30,'middle',650,ink,paper),
    text(34,467,'同一批地震的震源深度',36,'start',700),
    text(963,466,'2015—2024 年 · 378 次',29,'end',500),
    rect(105,494,864,304,'#ecece6'),
    ...grid.bins.map(bin=>rect(X(bin.left),494,X(bin.left+1)-X(bin.left),304,'#d3dfdd')),
    ...[0,40,80,120,160].map(d=>line(105,depthY(d),969,depthY(d),'#fff')+text(90,depthY(d)+10,d,28,'end',500)),
    ...[138,140,142,144,146].map(lon=>line(X(lon),494,X(lon),798,'#fff')),
    text(90,844,'km',27,'end',600),
    text(105,844,'西',30,'start'),text(968,844,'东',30,'end'),
    text(537,844,'按上图经度排列，越往下越深',28,'middle',500),
    `<g opacity=".88">${dots(true)}</g>`,
  ].join('')
  return map(grid,peaksInBand,{
    id:'tohoku-depth',title:'日本本州东北的震中与震源深度',height:870,content,
    alt:'本州东北横跨北纬 38° 至 40° 的地带内，同样 378 次地震按地面位置和震源深度画两遍。较深的紫点集中在西侧，东面的太平洋一侧大多是较浅的红点。',
    caption:'上图的点标出震中，下图保留各点的经度，把南北位置换成震源深度。两条底色较深的竖带就是文中比较的两个经度区间。深度方向有所放大。',
    sources:[quakeURL,'https://doi.org/10.25921/fd45-gt74','https://raw.githubusercontent.com/nvkelso/natural-earth-vector/'+ne+'/geojson/ne_10m_geography_regions_elevation_points.geojson'],
    versions:[['usgs-comcat','2015–2024 UTC · reviewed · 2026-12-26','Public domain'],['etopo','ETOPO 2022 v1 · 60 arc-seconds surface','CC0 1.0']],
    author:'山河图制图 · USGS ComCat、NOAA NCEI、Natural Earth',
    processing:'按北纬 38°—40°、东经 138°—146° 查询 2015—2024 年 UTC 震级至少 4.5、经过审核的地震。379 条中保留位置和震级均由 USGS 提供的 378 条，包括 mb、mwr 和 mww。沿纬线方向投影，不校正目录完整性或拟合板片。上图用 ETOPO 2022 的 60 角秒高程分层设色，等距圆柱投影。下图以经度和震源深度定位。',
    catalogueQuery:'https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&starttime=2015-01-01T00:00:00&endtime=2024-12-31T23:59:59.999&minlatitude=38&maxlatitude=40&minlongitude=138&maxlongitude=146&minmagnitude=4.5&eventtype=earthquake&reviewstatus=reviewed&orderby=time-asc',
  })
}

function australia(grid){
  const places=geography('australia-coast',cities)
  const {X,Y,image}=panel(grid.bounds,26,90,948,820)
  const placements={
    sydney:[-24,5,'end'], darwin:[28,15,'start'], perth:[24,7,'start'], melbourne:[-22,34,'end'],
  }
  const labels=['年降水量','人口密度']
  return [grid.rain,grid.population].map((layer,i)=>{
    const title=i?'澳大利亚 2020 年的人口密度':'澳大利亚 1991—2020 年的平均年降水量'
    const content=[
      text(36,58,i?'人口密度（人 / km²）':'年降水量（毫米）',40,'start',700),
      text(965,58,i?'2020 年':'1991—2020 年',31,'end',500),
      image(layer),
      ...places.map(({card,name,xy:[x,y]})=>{
        const [dx,dy,anchor]=placements[card]
        return circle(X(x),Y(y),9,ink)+text(X(x)+dx,Y(y)+dy,name,37,anchor,700,ink,paper)
      }),
      scale(layer,936),
    ].join('')
    const sources=read('data/reading/explore/australia-coast.json').sources
    const ref=sources.find(s=>s.url.includes(i?'ghs_pop':'figshare.com'))
    const coast=sources.find(s=>s.url.endsWith('10m-admin-1-states-provinces/'))
    const raw=grid.inputs.filter(path=>!path.endsWith(i?'.zip':'learning-population.json'))
    return map({...grid,inputs:raw},places,{
      id:i?'australia-population':'australia-rain',title,height:1024,content,
      alt:i?'澳大利亚的高人口密度网格集中在东南沿海和西南的珀斯附近，北部达尔文周边只有少数网格人口较多。':'澳大利亚北端和东部沿海降水丰沛，向内陆明显减少，西南角的珀斯一带又多起来。',
      caption:i?'颜色表示每平方千米平均有多少人居住，沿海格子的面积包括水面。达尔文附近人口较多的格子，远不及悉尼到墨尔本沿线分布得广。':'年降水量取 12 个月的多年平均值相加。北部的深色地带比东南沿海宽，其中不少地方一年里的雨集中在短短几个月。',
      sources:[ref.url,coast.url,cityURL],
      versions:[[i?'ghs-pop':'beck-precipitation',ref.inputVersion,ref.license],['natural-earth-10m-admin-1',ne,'Public domain']],
      author:'山河图制图 · '+(i?'欧盟委员会联合研究中心（JRC）':'Beck 等（2023）')+'、Natural Earth',
      processing:'等距圆柱投影。大陆与塔斯马尼亚主岛采用 Natural Earth 一级行政区几何合并后的两大外环，显示格中心在陆地内的 0.5° 网格。城市标注使用独立的聚落定位点。'+(i?'GHS-POP R2023A 的 2020 年 30 角秒人口估计，按像元中心归入格网后除以完整格网面积。与正文沿海分带的原始像元统计分别计算。':'Beck 等 V3 的 1991—2020 年 0.5° 月降水量集合平均值按格相加。'),
      ...(!i?{comparison:{otherId:'australia-population',labels,title:'人口最密的地方，雨也最多吗？',prompt:'先找北面的达尔文，再找东南部的悉尼和墨尔本。两张图的城市和网格位置完全相同。'}}:{}),
    })
  })
}

export function fieldMaps(){
  return [...atlantic(grids.atlantic),japan(grids.japan),...australia(grids.australia)]
}
