import {useMemo,useRef,useState,type PointerEvent} from 'react'
import {Minus,Plus,RotateCcw} from 'lucide-react'
import {greatCircleDistance,type Coordinate} from '../lib/measure'
import {useLocalJson} from '../lib/learning'
import {mercatorX,mercatorY,outlineGeometry,outlines,placeOffset,polarOffset,unproject,type Outline,type ShapeCollection} from '../lib/shape-comparison'

const width=640,height=400
const chinaCenter:Coordinate=[117.8,35.2]
const towns:{name:string;point:Coordinate}[]=[
  {name:'北京',point:[116.40,39.90]},{name:'上海',point:[121.47,31.23]},
  {name:'武汉',point:[114.31,30.59]},{name:'济南',point:[117.00,36.67]},
]
const groups=[['countries','岛屿与大陆'],['lakes','湖泊'],['learning-provinces','省级行政区']]
const options=groups.map(([source,title])=><optgroup key={source} label={title}>{outlines.filter(shape=>shape.source===source).map(shape=><option key={shape.id} value={shape.id}>{shape.name}</option>)}</optgroup>)
const bounded=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n))

export default function ShapeComparisonBoard({initial,mapCenter}:{initial:Outline;mapCenter?:Coordinate}){
  const [moving,setMoving]=useState(initial)
  const [targetId,setTargetId]=useState('east-china')
  const target=outlines.find(item=>item.id===targetId)
  return <>
    <div className="shape-pickers">
      <label><i/>移动轮廓<select aria-label="移动轮廓" value={moving.id} onChange={event=>setMoving(outlines.find(shape=>shape.id===event.target.value)!)}>{options}</select></label>
      <label><i/>放到哪里<select aria-label="放到哪里" value={targetId} onChange={event=>setTargetId(event.target.value)}>
        <option value="east-china">中国东部</option>
        {mapCenter&&Math.abs(mapCenter[1])<75&&<option value="map-center">当前地图中心</option>}{options}
      </select></label>
    </div>
    <LoadedComparison key={moving.id+'-'+targetId} moving={moving} target={target} region={targetId==='map-center'?mapCenter!:chinaCenter} eastChina={targetId==='east-china'}/>
    <details className="shape-source"><summary>比例尺与轮廓来源</summary><p>按球面距离整体平移和旋转，保留轮廓内部各点的距离。底图采用墨卡托投影，比例尺随纬度变化。岛屿取主岛海岸，湖泊及行政区沿用本站概化边界。</p><a href={import.meta.env.BASE_URL+'data/sources.json'} target="_blank" rel="noreferrer">Natural Earth 岛屿与湖泊 ↗</a> · <a href={import.meta.env.BASE_URL+'data/learning-data-sources.json'} target="_blank" rel="noreferrer">省级边界与处理记录 ↗</a></details>
  </>
}
function LoadedComparison({moving,target,region,eastChina}:{moving:Outline;target?:Outline;region:Coordinate;eastChina:boolean}){
  const path=(shape:Outline)=>'data/'+shape.source+'.geojson'
  const a=useLocalJson<ShapeCollection>(path(moving)),b=useLocalJson<ShapeCollection>(target?path(target):null)
  const original=useMemo(()=>a.data&&outlineGeometry(moving,a.data),[a.data,moving])
  const reference=useMemo(()=>target&&b.data&&outlineGeometry(target,b.data),[target,b.data])
  if(a.error||b.error)return <div className="shape-status" role="alert">轮廓未能加载。<button onClick={()=>{a.retry();if(target)b.retry()}}>重新读取</button></div>
  if(!a.data||target&&!b.data)return <p className="shape-status" role="status">正在读取轮廓…</p>
  if(!original||target&&!reference)return <p className="shape-status" role="alert">此要素缺少可对应的轮廓。</p>
  return <BoardMap shape={moving.name} original={original} reference={reference||undefined} targetName={target?.name} region={region} eastChina={eastChina}/>
}
type OutlineGeometry=NonNullable<ReturnType<typeof outlineGeometry>>
function BoardMap({shape,original,reference,targetName,region,eastChina}:{
  shape:string;original:OutlineGeometry;reference?:OutlineGeometry;targetName?:string;region:Coordinate;eastChina:boolean
}){
  const center=reference?.center??region
  const [anchor,setAnchor]=useState<Coordinate>(center)
  const [angle,setAngle]=useState(0),[zoom,setZoom]=useState(1)
  const [tileError,setTileError]=useState(false),[attempt,setAttempt]=useState(0)
  const drag=useRef<{id:number;dx:number;dy:number}|null>(null)
  // Allow room for both shapes even if the source is much larger than the target.
  const extent=Math.max(original.extentKm,reference?.extentKm??0,eastChina?640:0)
  const scale=height/(extent*2.6)*40030.23*Math.cos(center[1]*Math.PI/180)*zoom
  const worldLeft=mercatorX(center[0])-width/(2*scale),worldTop=mercatorY(center[1])-height/(2*scale)
  function project([lon,lat]:Coordinate):Coordinate{
    const offset=(lon-center[0])/360
    return [width/2+(offset-Math.round(offset))*scale,(mercatorY(lat)-worldTop)*scale]
  }
  function moveTo(x:number,y:number){
    const p=unproject(worldLeft+bounded(x,0,width)/scale,bounded(worldTop+bounded(y,0,height)/scale,0,1))
    setAnchor(p)
  }
  const frame=useMemo(()=>original.rings.map(ring=>ring.map(point=>polarOffset(original.center,point))),[original])
  const moved=useMemo(()=>frame.map(ring=>ring.map(offset=>placeOffset(offset,anchor,angle))),[frame,anchor,angle])
  function path(rings:Coordinate[][]){
    return rings.map(ring=>ring.map((point,i)=>{const [x,y]=project(point);return (i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)}).join('')+'Z').join('')
  }
  function local(event:PointerEvent<SVGSVGElement>):Coordinate{
    const matrix=event.currentTarget.getScreenCTM()!
    const pt=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse())
    return [pt.x,pt.y]
  }
  const [ax,ay]=project(anchor)
  const tileZoom=bounded(Math.ceil(Math.log2(scale/512)),0,4),count=2**tileZoom,size=scale/count
  const tiles=[]
  for(let x=Math.floor(worldLeft*count);x<Math.ceil((worldLeft+width/scale)*count);x++){
    for(let y=Math.max(0,Math.floor(worldTop*count));y<Math.min(count,Math.ceil((worldTop+height/scale)*count));y++){
      const tileX=(x%count+count)%count
      tiles.push(<image key={x+'-'+y+'-'+attempt} href={import.meta.env.BASE_URL+'terrain/'+tileZoom+'/'+tileX+'/'+y+'.jpg'+(attempt?'?retry='+attempt:'')} x={(x/count-worldLeft)*scale} y={(y/count-worldTop)*scale} width={size+.04} height={size+.04} onError={()=>setTileError(true)}/>)
    }
  }
  const centerKmPerUnit=greatCircleDistance(center,unproject(mercatorX(center[0])+1/scale,mercatorY(center[1])))
  const scaleKm=[1,2,5,10,20,50,100,200,500,1000,2000].filter(k=>k/centerKmPerUnit<=110).at(-1)??1
  function reset(){setAnchor(center);setZoom(1);setAngle(0)}
  return <>
    <div className="shape-map-wrap">
      <svg className="shape-map" viewBox={'0 0 '+width+' '+height} role="group" tabIndex={0} aria-label={'拖动'+shape+'轮廓，方向键微调'} aria-describedby="shape-move-help"
        onPointerDown={event=>{
          if(!event.isPrimary||event.button!==0)return
          const [x,y]=local(event),onShape=event.target instanceof Element&&!!event.target.closest('.moving-outline')
          drag.current={id:event.pointerId,dx:onShape?ax-x:0,dy:onShape?ay-y:0}
          event.currentTarget.setPointerCapture(event.pointerId)
          if(!onShape)moveTo(x,y)
        }}
        onPointerMove={event=>{if(drag.current?.id===event.pointerId){const [x,y]=local(event);moveTo(x+drag.current.dx,y+drag.current.dy)}}}
        onLostPointerCapture={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}
        onKeyDown={event=>{
          const steps:Record<string,Coordinate>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
          const step=steps[event.key]
          if(step){event.preventDefault();moveTo(ax+step[0]*(event.shiftKey?40:6),ay+step[1]*(event.shiftKey?40:6))}
        }}>
        {tiles}
        {reference&&<path className="fixed-outline" d={path(reference.rings)} fillRule="evenodd"/>}
        <path className="moving-outline" d={path(moved)} fillRule="evenodd"/>
        <circle className="shape-center" cx={ax} cy={ay} r="3.5"/>
        {eastChina&&towns.map(town=>{const [x,y]=project(town.point);return <g className="shape-town" key={town.name} transform={'translate('+x+' '+y+')'}><circle r="3"/><text x="6" y="4">{town.name}</text></g>})}
      </svg>
      <div className="shape-zoom"><button aria-label="放大轮廓地图" disabled={zoom>=4} onClick={()=>setZoom(z=>Math.min(4,z*1.5))}><Plus size={16}/></button><button aria-label="缩小轮廓地图" disabled={zoom<=.6} onClick={()=>setZoom(z=>Math.max(.6,z/1.5))}><Minus size={16}/></button></div>
      <div className="shape-ruler" style={{width:(scaleKm/centerKmPerUnit)/width*100+'%'}}><span>{scaleKm} 公里</span></div>
    </div>
    {tileError&&<p role="status">部分地形底图未载入。<button onClick={()=>{setTileError(false);setAttempt(i=>i+1)}}>重试底图</button></p>}
    <div className="shape-tools"><label>旋转 <output>{angle}°</output><input type="range" min="-180" max="180" step="1" value={angle} aria-label="轮廓旋转角度" onChange={event=>setAngle(Number(event.target.value))}/></label>
      <button className="secondary-button" onClick={reset}><RotateCcw size={14}/>复位</button></div>
    <p className="shape-hint" id="shape-move-help">拖动橙色轮廓，或点按地图放置。{targetName?'蓝线标出'+targetName+'。':''}比例尺取地图中央纬度。</p>
  </>
}
