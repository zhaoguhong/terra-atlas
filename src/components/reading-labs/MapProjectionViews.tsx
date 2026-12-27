import {memo,useEffect,useLayoutEffect,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react'
import {centre,clampLat,invert,latitude,mapAspect,mapLimit,maxLat,northing,rad,
  type Box,type Comparison,type Projection} from './MapProjectionModel'

type Coast=typeof import('./WorldGlobeModel')
type View=Projection|'globe'
type Views={values:Comparison;projection:Projection;move:(latitude:number)=>void}
const radius=180
const mapY=(lat:number,view:View)=>view==='globe'?-radius*Math.sin(lat*rad):-northing(lat,view)/rad
const edge=(view:View)=>view==='globe'?radius:-mapY(mapLimit,view)
const mapX=(lon:number,lat:number,view:View)=>view==='globe'?radius*Math.sin(lon*rad)*Math.cos(lat*rad):lon

// With an equatorial viewpoint a parallel is a horizontal segment and a
// meridian is a half ellipse. Use the same projection for frames and coasts.
function outline(box:Box,view:View){
  const {west,east,north,south}=box
  const point=(lon:number,lat:number)=>mapX(lon,lat,view)+' '+mapY(lat,view)
  function side(lon:number,to:number){
    const rx=Math.abs(mapX(lon,0,view))
    if(view!=='globe'||rx<1e-9)return 'L'+point(lon,to)
    const sweep=(to===south)===(lon>0)
    return 'A'+rx+' '+radius+' 0 0 '+(sweep?1:0)+' '+point(lon,to)
  }
  return 'M'+point(west,north)+'L'+point(east,north)+side(east,south)+'L'+point(west,south)+side(west,north)+'Z'
}

function drawCoast(ctx:CanvasRenderingContext2D,view:View,data:Coast){
  const {width,height}=ctx.canvas
  const half=edge(view)
  const left=centre-(view==='globe'?90:180),right=2*centre-left
  ctx.clearRect(0,0,width,height)
  ctx.fillStyle='#dfc998'
  for(let row=0;row<height;row++){
    const lat=invert((1-2*(row+.5)/height)*(view==='globe'?1:half*rad),view==='globe'?'lambert':view)
    const cuts=data.rows[data.parallel(lat)]
    const column=(lon:number)=>Math.round(width*(.5+mapX(lon-centre,lat,view)/(2*radius)))
    for(let i=0;i<cuts.length;i+=2){
      // The visible interval may continue across the antimeridian.
      for(let turn=0;turn<=360;turn+=360){
        const from=Math.max(left,cuts[i]/data.lonScale-180+turn)
        const to=Math.min(right,cuts[i+1]/data.lonScale-180+turn)
        if(from>=to)continue
        const x=column(from)
        ctx.fillRect(x,row,column(to)-x,1)
      }
    }
  }
}

const Background=memo(function Background({view,coast}:{view:View;coast?:Coast}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const half=edge(view),globe=view==='globe'
  const width=globe?560:760
  useLayoutEffect(()=>{
    const ctx=canvas.current?.getContext('2d')
    if(ctx&&coast)drawCoast(ctx,view,coast)
  },[coast,view])
  return <>
    <canvas className="mp-land" aria-hidden="true" width={width} height={Math.round(width*half/radius)} ref={canvas}/>
    <svg viewBox={[-radius,-half,2*radius,2*half].join(' ')} className="mp-grid" fill="none" aria-hidden="true">
      {globe?[15,30,45,60,75].map(lon=><ellipse key={lon} rx={mapX(lon,0,view)} ry={radius}/>):
        [-150,-120,-90,-60,-30,30,60,90,120,150].map(x=><path key={x} d={'M'+x+' '+(-half)+'V'+half}/>)}
      <path d={'M0 '+(-half)+'V'+half}/>
      {[-60,-30,0,30,60].map(lat=>{
        const y=mapY(lat,view),x=globe?radius*Math.cos(lat*rad):radius
        return <path key={lat} className={lat===0?'mp-equator':undefined} d={'M'+(-x)+' '+y+'H'+x}/>
      })}
    </svg>
  </>
})

function Panel({view,coast,values,move}:{view:View;coast?:Coast}&Omit<Views,'projection'>){
  const {reference,target}=values
  const half=edge(view)
  const x=mapX(target.offset,target.lat,view),y=mapY(target.lat,view)
  const active=useRef<{id:number;origin:number;shift:number;grip:boolean;drag:boolean}|undefined>(undefined)
  const title=view==='globe'?'球面正射图':view==='mercator'?'球面墨卡托图':'等积圆柱图'
  function select(e:PointerEvent<HTMLDivElement>,shift:number){
    const b=e.currentTarget.getBoundingClientRect()
    const v=1-2*(e.clientY-shift-b.top)/b.height
    const lat=view==='globe'?invert(v,'lambert'):invert(v*half*rad,view)
    move(clampLat(lat))
  }
  function start(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0||!e.isPrimary)return
    const b=e.currentTarget.getBoundingClientRect()
    const grip=(e.target as Element).classList.contains('mp-handle')
    if(!grip&&view==='globe'&&Math.hypot((e.clientX-b.left)*2/b.width-1,(e.clientY-b.top)*2/b.height-1)>1)return
    active.current={id:e.pointerId,origin:e.clientY,shift:grip?e.clientY-b.top-(.5+y/(2*half))*b.height:0,grip,drag:false}
    e.currentTarget.setPointerCapture(e.pointerId)
    if(!grip&&e.pointerType==='mouse')select(e,0)
  }
  function drag(e:PointerEvent<HTMLDivElement>){
    const point=active.current
    if(!point||point.id!==e.pointerId)return
    if(Math.abs(point.origin-e.clientY)>3)point.drag=true
    if(point.drag&&(point.grip||e.pointerType!=='touch'))select(e,point.shift)
  }
  function end(e:PointerEvent<HTMLDivElement>){
    const point=active.current
    if(point&&e.pointerId===point.id&&!point.grip&&!point.drag)select(e,0)
    active.current=undefined
  }
  function keys(e:KeyboardEvent){
    const v=target.lat,step=e.shiftKey?5:1
    const next:Record<string,number>={ArrowLeft:v-step,ArrowDown:v-step,ArrowRight:v+step,ArrowUp:v+step,
      PageUp:v+10,PageDown:v-10,Home:-maxLat,End:maxLat}
    if(!Object.prototype.hasOwnProperty.call(next,e.key))return
    e.preventDefault()
    move(clampLat(next[e.key]))
  }
  return <div className={'mp-panel mp-'+view}>
    <strong>{title}</strong>
    <div className="mp-plate">
      {view==='lambert'&&<small>北纬 80°</small>}
      <div className="mp-surface" style={{aspectRatio:String(radius/half)}}
        tabIndex={0} role="slider" aria-label={'在'+title+'选纬度'} aria-valuemin={-maxLat} aria-valuemax={maxLat}
        aria-valuenow={target.lat} aria-valuetext={latitude(target.lat)} aria-orientation="vertical"
        onPointerDown={start} onPointerMove={drag} onPointerUp={end} onKeyDown={keys}
        onPointerCancel={()=>{active.current=undefined}} onLostPointerCapture={()=>{active.current=undefined}}>
        <Background view={view} coast={coast}/>
        <svg className="mp-marks" aria-hidden="true" viewBox={[-radius,-half,2*radius,2*half].join(' ')}>
          <path className="mp-guide" d={'M-180 '+y+'H180'}/>
          {[reference,target].map((b,i)=>{
            const d=outline(b,view)
            return <g key={i}>
              <path d={d} className="mp-halo"/>
              <path d={d} className={i?'mp-target':'mp-base'}/>
            </g>
          })}
        </svg>
        <span className="mp-handle" aria-hidden="true" style={{left:(.5+x/(2*radius))*100+'%',top:(.5+y/(2*half))*100+'%'}}/>
      </div>
      {view==='lambert'&&<small>南纬 80°</small>}
    </div>
  </div>
}

export function MapPair({values,move,projection}:Views){
  const [coast,setCoast]=useState<Coast>()
  const [missing,setMissing]=useState(false)
  const root=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    let active=true
    const load=()=>import('./WorldGlobeModel').then(data=>{if(active)setCoast(data)})
      .catch(()=>{if(active)setMissing(true)})
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer?.disconnect();void load()}
    },{root:root.current?.closest('.reading-body'),rootMargin:'380px 0px'})
    if(observer&&root.current)observer.observe(root.current)
    else void load()
    return ()=>{active=false;observer?.disconnect()}
  },[])
  return <div ref={root}>
    <div className="mp-pair" style={{gridTemplateColumns:'1fr '+mapAspect('mercator')+'fr'}}>
      <Panel view="globe" values={values} coast={coast} move={move}/>
      <Panel view={projection} values={values} coast={coast} move={move}/>
    </div>
    {missing&&<small role="status">海岸线暂时无法加载，仍可用经纬网对照。</small>}
  </div>
}
