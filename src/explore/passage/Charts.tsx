import {memo, useMemo, useRef, useState} from 'react'
import {ArrowUp, RotateCcw, ZoomIn, ZoomOut} from 'lucide-react'
import data from '../../../data/reading/explore/passage-routes.json'
import {WideFigure} from '../wide-figure'
import {asset,coord,detailShip,position,project,sharedWater,track,type Branch,type Filter,type Frame,type Port,type Site} from './model'

const {world} = data
const grid = [
  ...[-20,0,20,40,60,80,100,120,140].map(x => [[x,-42],[x,60]]),
  ...[-40,-20,0,20,40,60].map(y => [[-26,y],[152,y]])
].map(([a,b]) => 'M'+coord(project(world,a[0],a[1]))+'L'+coord(project(world,b[0],b[1]))).join('')

const worldNames = [
  ['非洲',16,12,'land'],['亚洲',87,44,'land'],['欧洲',40,53,'land'],
  ['大西洋',-11,-22,'sea'],['印度洋',80,-22,'sea'],['赤道',141,0,'equator'],
  ['曼德海峡',43.32,12.53,'small below'],['马六甲海峡',100.64,3.20,'small above'],
  ['好望角',18.47,-34.35,'above'],['苏伊士运河',32.34,30.65,'above'],
  ['直布罗陀',-5.6,35.95,'below']
] as const

const rect = (frame: Frame) => '0 0 '+frame.width+' '+frame.height
const coordinates = (frame: Frame, lon: number, lat: number) => position(frame,project(frame,lon,lat))

function MapImage({name,frame,eager=false}: {name: string; frame: Frame; eager?: boolean}) {
  const [failed,setFailed] = useState(false)
  const [attempt,retry] = useState(0)
  if (failed) return <div className="passage-error" role="alert">
    <span>地形底图暂时无法显示</span>
    <button onClick={() => {setFailed(false);retry(n=>n+1)}}><RotateCcw size={15}/>重试底图</button>
  </div>
  return <img key={attempt} src={asset(name)} alt="" width={frame.width} height={frame.height}
    loading={eager?'eager':'lazy'} decoding="async" onError={()=>setFailed(true)} draggable="false"/>
}

const MainLabels = memo(function MainLabels({port}: {port: Port}) {
  const [lon,lat] = data.ports[port.id as keyof typeof data.ports]
  const [x,y] = data.ports.rotterdam
  return <div className="passage-labels" aria-hidden="true">
    {worldNames.map(([title,u,v,kind]) => <span key={title} className={'passage-label '+kind+(title==='马六甲海峡' && port.id==='jeddah'?' omit':'')}
      style={coordinates(world,u,v)}>{title}</span>)}
    <span className={'passage-label port-'+port.id+' port'} style={coordinates(world,lon,lat)}>{port.name}</span>
    <span className="passage-label port port-rotterdam" style={coordinates(world,x,y)}>鹿特丹</span>
  </div>
})

type Route = ReturnType<typeof track>
type Boat = ReturnType<Route['at']>

function Line({path,boat,branch}: {path: string; boat: Boat; branch: Branch}) {
  return <g className={'passage-track '+branch}>
    <path className="passage-casing" d={path}/>
    <path className="passage-future" d={path}/>
    <path className="passage-sailed" d={boat.progress}/>
  </g>
}

function Ship({boat,kind,arrived}: {boat: Boat; kind: Filter; arrived: boolean}) {
  return <span className={'passage-ship '+kind+(arrived?' in-port':'')} style={position(world,boat.head)} aria-hidden="true">
    {!arrived && <svg viewBox="0 0 22 34" style={{transform:'rotate('+boat.bearing+'rad)'}}>
      <path d="M11 2 Q17 5 18 11 L18 29 Q11 32 4 29 L4 11 Q5 5 11 2Z" fill="currentColor" stroke="#112f43" strokeWidth="2"/>
      {kind==='both' && <path d="M11 3 Q17 6 17 11 L17 28 Q14 29 11 29 Z" fill="var(--sea-amber)"/>}
      <path d="M7 13H15M7 17H15M7 23H15" stroke="#183747" strokeWidth="2"/>
    </svg>}
  </span>
}

export function SeaChart({port,sailed,show}: {port: Port; sailed: number; show: Filter}) {
  const paths = useMemo(() => ({suez:track(port,'suez'),cape:track(port,'cape'),shared:sharedWater(port)}),[port])
  const a = paths.suez.at(sailed), b = paths.cape.at(sailed)
  const [zoom,setZoom] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const together = show==='both' && Math.hypot(a.head.x-b.head.x,a.head.y-b.head.y)<world.width*.019
  function magnify() {
    if (!zoom) requestAnimationFrame(() => {
      const box = viewport.current
      if (!box) return
      const center = show==='cape' ? b.head : a.head
      box.scrollTo({left:center.x/world.width*box.scrollWidth-box.clientWidth/2,top:center.y/world.height*box.scrollHeight-box.clientHeight/2})
    })
    setZoom(!zoom)
  }
  return <div className="passage-chart" data-zoom={zoom}>
    <div className="passage-ocean" ref={viewport} tabIndex={zoom?0:undefined}
      role="region" aria-label={port.name+'到鹿特丹的两条航线示意'+(zoom?'，可上下左右移动地图':'')}>
      <WideFigure label="两条航线" enabled={!zoom} center={port.id==='jeddah' ? .25 : .8}>
      <div className="passage-plane" style={{aspectRatio:world.width+' / '+world.height}}>
        <MapImage name="seas" frame={world} eager/>
        <svg viewBox={rect(world)} aria-hidden="true" className="passage-paths">
          <path className="passage-grid" d={grid}/>
          <path className="passage-grid equator" d={'M0 '+project(world,0,0).y+'h'+world.width}/>
          {show!=='suez' && <Line path={paths.cape.path} boat={b} branch="cape"/>}
          {show!=='cape' && <Line path={paths.suez.path} boat={a} branch="suez"/>}
          {show==='both' && <path className="passage-common" d={paths.shared}/>}
        </svg>
        <MainLabels port={port}/>
        {together ? <Ship boat={a} kind="both" arrived={sailed===port.cape}/> : <>
          {show!=='cape' && <Ship boat={a} kind="suez" arrived={sailed>=port.suez}/>}
          {show!=='suez' && <Ship boat={b} kind="cape" arrived={sailed===port.cape}/>}
        </>}
      </div>
      </WideFigure>
    </div>
    <button className="passage-zoom" aria-label={zoom?'缩回全程':'放大航线图'} aria-pressed={zoom} onClick={magnify}>
      {zoom?<ZoomOut size={19}/>:<ZoomIn size={19}/>}
    </button>
    {zoom && <span className="passage-pan">拖动地图查看</span>}
  </div>
}

export function CloseUp({site,spot,seek}: {site: Site; spot: number; seek: (n: number)=>void}) {
  const frame = data.places[site.id as keyof typeof data.places]
  const [west,south,east,north] = frame.bounds
  const size = site.id==='cape'?100:50
  const width = size / (111.32 * Math.cos((north+south)/2 * Math.PI/180) * (east-west)) * 100
  const branch: Branch = site.id==='cape'?'cape':'suez'
  const path = 'M'+frame.route.map(([lon,lat])=>coord(project(frame,lon,lat))).join('L')
  const ship = detailShip(frame,spot)
  return <>
    <WideFigure label={site.label+'附近地形与航线'}>
    <div className="passage-plane passage-local" role="group" aria-label={site.label+'附近地形与航线'}
    style={{aspectRatio:frame.width+' / '+frame.height}}>
    <MapImage name={site.id} frame={frame}/>
    <svg className="passage-paths" viewBox={rect(frame)} aria-hidden="true">
      <g className={'passage-track '+branch}>
        <path className="passage-casing" d={path}/>
        <path className="passage-sailed" d={path}/>
      </g>
    </svg>
    {site.labels.map(([title,u,v,kind]) => <span key={title} className={'passage-label '+kind}
      style={coordinates(frame,Number(u),Number(v))}>{title}</span>)}
    <span className="passage-local-ship" aria-hidden="true" style={position(frame,ship.point)}>
      <svg viewBox="0 0 22 34" style={{transform:'rotate('+ship.bearing+'rad)'}}>
        <path d="M11 2 Q17 5 18 11 L18 29 Q11 32 4 29 L4 11 Q5 5 11 2Z" fill="#fffbe8" stroke="#112f43" strokeWidth="2"/>
        <path d="M7 13H15M7 17H15M7 23H15" stroke="#183747" strokeWidth="2"/>
      </svg>
    </span>
    <span className="passage-distance" style={{width:width+'%'}}><span>约 {size} 公里</span></span>
    <span className="passage-north"><ArrowUp size={17}/>北</span>
    </div>
    </WideFigure>
    <div className="passage-local-progress">
      <span>{site.from}</span>
      <input type="range" min="0" max="100" step="1" value={spot} onChange={e=>seek(Number(e.target.value))}
        aria-valuetext={'从'+site.from+'驶向'+site.to+'，图示路线的 '+spot+'%'} aria-label="沿局部航线移动船只"/>
      <span>{site.to}</span>
    </div>
  </>
}
