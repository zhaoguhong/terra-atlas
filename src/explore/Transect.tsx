import {memo, useMemo, useRef} from 'react'
import {ArrowLeftRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Layers, Minus, Pin, Plus, RefreshCw, Waves, X} from 'lucide-react'
import story from '../../data/reading/explore/transect.json'
import provenance from '../../data/reading/explore/transect-sources.json'
import {useLocalJson} from '../lib/local-json'
import {SectionPlot} from './transect/SectionPlot'
import {
  chapterList, clamp, climateName, count, layers, mapLink, meanProfile, meridian, metricValue,
  placed, position, route, visible, type Dataset, type Metric, type Site,
} from './transect/model'
import type {StoryProps} from './types'
import './transect/transect.css'

const pinAt = (point:Site|null)=>point ? [point.band.lat,point.lon].join(',') : 'off'
const distance = (km:number)=>Math.round(km).toLocaleString('zh-CN')+' 千米'
function printed(site:Site,metric:Metric) {
  const value=site.cell?.[metric.id]
  return value==null ? '—' : metricValue(value,metric.id)+' '+metric.unit
}

function RiverBend({data,site,choose}:{data:Dataset;site:Site;choose:(index:number)=>void}) {
  const x = (lon:number)=>(lon-110.54)/.21*360
  const y = (lat:number)=>(31.05-lat)*2000
  const crossings = data.lines[1].rivers.filter(r=>r.name==='长江' && x(r.lon)>0 && x(r.lon)<360)
  return <figure className="tr-bend">
    <svg viewBox="0 0 360 200" role="img" aria-label="长江干流局部河湾。北纬 31° 与河道有三个交点。">
      <polyline className="tr-flow" points={data.bend.map(([lon,lat])=>x(lon)+','+y(lat)).join(' ')}/>
      <path d="M0 100H360" stroke="var(--tr-hot)" strokeDasharray="5 4" fill="none"/>
      <text x="10" y="121">31°N</text>
      <text x="298" y="26">北 ↑</text>
      <text x="54" y="43">长江</text>
      {crossings.map((p,index)=>{
        const active=site.band.lat===31 && position(p.lon)===site.index
        return <g key={p.lon} transform={'translate('+x(p.lon)+' 100)'}>
          <circle r={active?6:4.5} fill={active?'var(--tr-hot)':'var(--tr-river)'} stroke="var(--surface)" strokeWidth="2"/>
          <text textAnchor="middle" y={index===1?-18:29}>{index+1}</text>
        </g>
      })}
      <path d="M12 169v5h90v-5" stroke="currentColor" fill="none"/>
      <text x="57" y="191" textAnchor="middle">5 千米</text>
    </svg>
    <figcaption>沿北纬 31°，选一个交点看附近的海拔</figcaption>
    <div className="tr-crossings">
      {crossings.map((p,i)=><button key={p.lon} onClick={()=>choose(position(p.lon))}
        aria-pressed={site.band.lat===31 && position(p.lon)===site.index}>{i+1} · {p.lon.toFixed(2)}°E</button>)}
    </div>
    <a className="tr-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
  </figure>
}

function Readings({site,anchor,metric,swap,clear}:{site:Site;anchor:Site|null;metric:Metric;swap:()=>void;clear:()=>void}) {
  const diff = anchor?.height!=null && site.height!=null ? Math.abs(anchor.height-site.height) : null
  const parallel = anchor && anchor.band===site.band
  return <aside className="tr-reading" aria-label="两地读数">
    {anchor ? <>
      <div className="tr-pin-head">
        <b>两地对照</b>
        <button onClick={swap}><ArrowLeftRight size={15}/>交换</button>
        <button onClick={clear}><X size={16}/>清除对照</button>
      </div>
      <table>
        <thead><tr>
          <th/>
          <th scope="col"><span className="tr-mark"/>当前位置</th>
          <th scope="col"><span className="tr-mark tr-mark-pin"/>对照点</th>
        </tr></thead>
        <tbody>
          <tr><th scope="row">经纬度</th>{[site,anchor].map((p,i)=><td key={i}>{p.longitude}<br/>{p.latitude}</td>)}</tr>
          <tr><th scope="row">海拔</th><td>{site.elevation}</td><td>{anchor.elevation}</td></tr>
          <tr><th scope="row">{metric.name}</th><td>{printed(site,metric)}</td><td>{printed(anchor,metric)}</td></tr>
        </tbody>
      </table>
      <div className="tr-diff">
        {parallel && <span>沿纬线相距 {distance(Math.abs(anchor.index-site.index)*site.band.kmPerDegree/100)}</span>}
        {diff!==null ? <b>高差 {diff.toLocaleString('zh-CN')} 米</b> : <span>水面或缺测点不计高差</span>}
      </div>
    </> : <p>选一处山脊或河谷，点「设为对照」，再沿剖面移动，就能比较两处的高度和气候。</p>}
    <a href={mapLink(site)}>在完整地图定位 {site.longitude}，{site.latitude}<ArrowUpRight size={15}/></a>
  </aside>
}

const Notes=memo(function Notes() {
  return <details className="tr-notes">
    <summary>怎样读图和复算这些数字？</summary>
    {story.methods.map(text=><p key={text}>{text}</p>)}
    <h3>制图数据与许可</h3>
    <ul>{provenance.sources.map(s=><li key={s.url}>
      <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> · {s.licenseUrl?<a href={s.licenseUrl} target="_blank" rel="noreferrer">{s.license}</a>:s.license}
      {s.attribution && <small>{s.attribution}</small>}
    </li>)}</ul>
    <h3>沿途地理资料</h3>
    <ul>{story.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
  </details>
})

export default function Transect(props:StoryProps) {
  const {data,error,retry}=useLocalJson<Dataset>('explore-data/transect/samples.json')
  if(!data)return <div className="tr-atlas tr-loading">
    <p>{story.introduction}</p>
    <div role="status">{error ? <>这份剖面暂时无法读取。<button onClick={retry}><RefreshCw size={15}/>重试剖面</button></> : '正在读取三条纬线的地形…'}</div>
  </div>
  return <ProfileReader {...props} data={data}/>
}

function ProfileReader({params,update,data}:StoryProps&{data:Dataset}) {
  const pane=useRef<HTMLElement>(null)
  const article=useRef<HTMLElement>(null)
  const {site,anchor,scene,metric,frame,stacked}=route(data,params)
  const {band,index}=site
  const showMean=params.get('mean')==='1'
  const mean=useMemo(()=>showMean?meanProfile(band):null,[showMean,band])
  const sceneIndex=chapterList.indexOf(scene)
  const {start,end,span,zoom}=frame
  const center=meridian(start+span/2)
  const offScene=site.lon!==scene.lon || band.lat!==31 || pinAt(anchor)!==scene.pair.join(',') || metric.id!==scene.metric
  const pinned=anchor?.index===index && anchor.band===band
  function move(i:number,lat=band.lat) {
    update({lat,lon:meridian(i),pin:pinAt(anchor),center:zoom===1?null:visible(frame,i)?center:meridian(i)})
  }
  function advance(direction:number) {
    const delta=clamp(start+direction*span/2,0,count-span)-start
    update({center:meridian(start+delta+span/2),lon:meridian(index+delta),pin:pinAt(anchor)})
  }
  function chooseScene(i:number,average=showMean) {
    update({scene:i+1,lat:null,lon:null,pin:null,metric:null,center:null,zoom:null,compare:null,mean:average?1:null})
  }
  function refocus() {
    pane.current?.focus({preventScroll:true})
    pane.current?.scrollIntoView({block:'start'})
  }
  function swap() {
    if(anchor)update({lat:anchor.band.lat,lon:anchor.lon,pin:pinAt(site),center:visible(frame,anchor.index)?center:null})
  }
  function read(i?:number) {
    if(i!==undefined)chooseScene(i)
    article.current?.focus({preventScroll:true})
    if((article.current?.getBoundingClientRect().top??0)<55 || i===undefined)article.current?.scrollIntoView({block:'start'})
  }
  const magnify=(n:number)=>update({zoom:n,center:n===1?null:site.lon})
  const changeBand=(lat:number)=>move(index,lat)
  return <div className="tr-atlas">
    <div className="tr-layout">
      <nav className="tr-stations" aria-label="北纬 31° 沿途七站">
        {chapterList.map(({label},i)=><button key={label} onClick={()=>chooseScene(i)} aria-current={sceneIndex===i?'step':undefined}>
          <span/>{label}
        </button>)}
      </nav>
      <button className="tr-short" onClick={()=>read()}>
        <span>{scene.title}</span><ChevronDown size={16}/>
      </button>
      <section className="tr-pane" ref={pane} tabIndex={-1} aria-label="地形剖面与格网读数">
        <div className="tr-tools">
          <div className="tr-bands" role="group" aria-label="剖面纬度">
            {data.lines.map(l=><button key={l.lat} aria-pressed={l===band} aria-label={'北纬 '+l.lat+'°'}
              className={stacked && l!==band?'tr-band-'+l.lat:''} onClick={()=>changeBand(l.lat)}>{l.lat}°N</button>)}
          </div>
          <button className="tr-stack" aria-pressed={stacked} onClick={()=>update({compare:stacked?0:1})}><Layers size={16}/>叠看三线</button>
          <span className="tr-total">全线 {distance(band.kmPerDegree*33)}</span>
          <div className="tr-zoom">
            <button aria-label="缩小剖面" disabled={zoom===1} onClick={()=>magnify(zoom===6?3:1)}><Minus size={16}/></button>
            <button aria-label="查看全线" onClick={()=>magnify(1)}>{zoom===1?'全线':zoom+'×'}</button>
            <button aria-label="放大剖面" disabled={zoom===6} onClick={()=>magnify(zoom===1?3:6)}><Plus size={16}/></button>
          </div>
        </div>
        {zoom!==1 && <div className="tr-pan">
          <button disabled={start===0} onClick={()=>advance(-1)}><ChevronLeft size={16}/>向西</button>
          <span>图宽 {distance(band.kmPerDegree*span/100)}</span>
          <button disabled={end===count} onClick={()=>advance(1)}>向东<ChevronRight size={16}/></button>
        </div>}
        <div className="tr-position">
          <div className="tr-nudge">
            <button aria-label="向西移一个样点" disabled={!index} onClick={()=>move(index-1)}><ChevronLeft size={16}/></button>
            <strong>{site.longitude}</strong>
            <button aria-label="向东移一个样点" disabled={index===count} onClick={()=>move(index+1)}><ChevronRight size={16}/></button>
          </div>
          <span className="tr-name">{site.region}{site.near && <span>{site.near.name}</span>}</span>
          <span className="tr-dist">从西端向东 {distance(index*band.kmPerDegree/100)}</span>
          <label className="tr-selector">
            <Waves size={16}/>河流交点
            <select aria-label="跳到河流交点" value={site.near?.lon??''} onChange={e=>move(position(Number(e.target.value)))}>
              <option value="" disabled>选一条河流</option>
              {band.rivers.map(r=><option key={r.lon} value={r.lon}>{r.name} · {r.lon.toFixed(3)}°E</option>)}
            </select>
          </label>
          <button className="tr-pin" aria-pressed={pinned}
            onClick={()=>update({pin:pinned?'off':pinAt(site)})}><Pin size={15}/>{pinned?'取消对照':'设为对照'}</button>
        </div>
        <SectionPlot data={data} site={site} anchor={anchor} frame={frame} metric={metric} stacked={stacked} mean={mean} move={move}/>
        <div className="tr-metrics" role="group" aria-label="切换格网指标">
          {layers.map(item=><button key={item.id} aria-pressed={item===metric} onClick={()=>update({metric:item.id})}>
            <span>{item.name}</span><b>{metricValue(site.cell?.[item.id],item.id)}</b><small>{item.unit}</small>
          </button>)}
        </div>
        <div className="tr-tip">
          <button aria-pressed={showMean} onClick={()=>update({mean:showMean?null:1})}>
            <i/>100 千米平均海拔
          </button>
          {mean && <b>{mean[index]===null?'样点不足':mean[index]+' 米'}</b>}
          <strong>{climateName(site.cell)}</strong>
        </div>
        <div className="tr-note">{mean && '紫线取东西各约 50 千米的平均海拔。'}拖动竖线或点选河名。海拔约每千米取一点，纵向放大。{metric.id==='population'?'2020 年人口密度':'1991–2020 年气候'}每格宽约 {distance(band.kmPerDegree/2)}。{site.water && site.cell && story.waterNote}</div>
      </section>
      <article className="tr-story" ref={article} tabIndex={-1}>
        <div className="tr-caption">
          <span>第 {sceneIndex+1} 站　31°N · {scene.lon.toFixed(2)}°E</span>
          <button onClick={()=>{if(offScene)chooseScene(sceneIndex);refocus()}}><RefreshCw size={14}/>{offScene?'恢复此站':'回到图上'}</button>
        </div>
        <h2>{scene.title.split('，').map((part,i,parts)=><span key={part}>{part}{i<parts.length-1?'，':''}</span>)}</h2>
        <p>{scene.text}</p>
        {sceneIndex===4 && <RiverBend data={data} site={site} choose={i=>{move(i,31);refocus()}}/>}
        <p>{scene.more}</p>
        <div className="tr-go">
          <button onClick={()=>read(sceneIndex-1)} disabled={!sceneIndex}><ChevronLeft size={16}/>上一站</button>
          <button onClick={()=>read((sceneIndex+1)%chapterList.length)}>
            {sceneIndex===chapterList.length-1?'回到高原':'下一站 · '+chapterList[sceneIndex+1].label}<ChevronRight size={16}/>
          </button>
        </div>
      </article>
      <Readings site={site} anchor={anchor} metric={metric} swap={swap} clear={()=>update({pin:'off'})}/>
    </div>
    <section className="tr-compare">
      <div>
        <h2>在 {site.longitude} 这条经线上</h2>
        <p>向北挪一度，差不多是 111 千米。选一条纬线，把同一经度上的山地、平地和水域放在一起看。</p>
      </div>
      <table>
        <thead><tr><th scope="col">纬度</th><th scope="col">位置</th><th scope="col">海拔</th><th scope="col">{metric.name}</th></tr></thead>
        <tbody>{data.lines.map(l=>{
          const p=placed(l,index)
          return <tr key={l.lat} className={l===band?'tr-row-on':''}>
            <th scope="row"><button onClick={()=>{changeBand(l.lat);refocus()}} aria-label={'查看北纬 '+l.lat+'° 的剖面'}>{p.latitude}<ArrowUpRight size={14}/></button></th>
            <td>{p.area||p.water||'—'}</td><td>{p.elevation}</td><td>{printed(p,metric)}</td>
          </tr>
        })}</tbody>
      </table>
    </section>
    <div className="tr-essay">
      <h2>三级阶梯有多平？</h2>
      <p>{story.conclusion}</p>
      <p>{story.average}</p>
      <button className="tr-lesson" onClick={()=>{chooseScene(1,true);refocus()}}>看大渡河谷的平均海拔<ArrowUpRight size={16}/></button>
      <Notes/>
    </div>
  </div>
}
