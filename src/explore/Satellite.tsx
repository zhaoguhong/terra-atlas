import {useState} from 'react'
import {MapPin, ArrowUpRight} from 'lucide-react'
import text from '../../data/reading/explore/satellite.json'
import type {StoryProps} from './types'
import {read, type Site} from './satellite/model'
import {Inspector, Viewer} from './satellite/Viewer'
import './satellite/satellite.css'

function Notes({site,moved}:{site: Site; moved:boolean}) {
  const [lng,lat,z] = site.map
  const source = text.sources.find(item=>item.id===site.id)!
  const href = import.meta.env.BASE_URL+'#view='+(site.id==='tarim'?'china':'world')+'&lng='+lng+'&lat='+lat+'&z='+z+'&layers=terrain,rivers,lakes,cities'
  return <section className="sat-notes" aria-label="解读和资料">
    <div className="sat-read">
      <article>
        {(!moved || site.frames.length>2) && <p>{site.explanation}</p>}
        <p>{site.caveat}</p>
      </article>
      <aside>
        <small className="sat-mobile-caption">{site.region} · {site.sensor}<br/>{site.author}</small>
        <a href={href}><MapPin size={16}/>在地图上看{site.name}一带</a>
        <a href={source.url} target="_blank" rel="noreferrer">{source.title}<ArrowUpRight size={15}/></a>
      </aside>
    </div>
    <details>
      <summary>这些影像能对多准？</summary>
      <p>{site.processing}</p>
      <p>{text.alignment}</p>
      <p>{text.color}</p>
    </details>
    <details>
      <summary>拍摄日期、原图与资料来源</summary>
      <p>{site.author}　·　<a href={text.licenseUrl} target="_blank" rel="noreferrer">{text.license} ↗</a></p>
      <ul>{site.frames.map(f=><li key={f.date}><a href={f.originalUrl} target="_blank" rel="noreferrer">{f.date} 原图 ↗</a>　{f.alt}</li>)}</ul>
      <ul>{text.sources.map(s=><li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a></li>)}</ul>
    </details>
  </section>
}

export default function Satellite({params, update}:StoryProps) {
  const [attempt,setAttempt] = useState(0)
  const view = read(params)
  const {site,moved} = view
  return <div className="sat-story" data-site={site.id}>
    <nav className="sat-sites" aria-label="选择卫星观测地点">
      {text.sites.map((s,i)=><button key={s.id} aria-label={s.name} aria-current={site===s?'location':undefined}
        onClick={()=>{if(site!==s) update({site:s.id,date:null,cut:null,spot:null,zoom:null,window:null})}}>
        <span aria-hidden="true">0{i+1}</span><strong>{s.name}</strong><small>{s.tag}</small>
      </button>)}
    </nav>
    <div className="sat-work">
      <div className="sat-heading"><small>{site.region}</small><h2>{site.title}</h2></div>
      <Viewer key={site.id+attempt} {...{view,update}} retry={()=>setAttempt(n=>n+1)}/>
      <Inspector key={attempt} {...{view,update}}/>
    </div>
    <Notes site={site} moved={moved}/>
  </div>
}
