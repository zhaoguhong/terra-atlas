import {RotateCcw} from 'lucide-react'
import copy from '../../../data/reading/explore/map-projection.json'
import {useLabState} from '../../lib/lab-state'
import {compare,defaults,latitude,maxLat,rad,valid,type Comparison,type Settings} from './MapProjectionModel'
import {MapPair} from './MapProjectionViews'
import './MapProjection.css'

const rounded=(v:number,digits=2)=>String(Number(v.toFixed(digits)))
const ratio=(v:number)=>rounded(v,Math.abs(v-1)<.005?4:2)+' 倍'
const factor=(v:number)=>rounded(v,4)+' 倍'
const length=(v:number)=>Math.round(v).toLocaleString('zh-CN')+' 千米'
const area=(v:number)=>rounded(v/1e4,1)+' 万平方千米'

function Frames({values}:{values:Comparison}){
  // The same linear enlargement on both axes, on both maps. Use the bounds
  // of the finite projected patch, not a tangent scale at its centre.
  const scale=24/(20*rad)
  return <div className="mp-inset" aria-hidden="true">
    <svg viewBox="0 0 118 86">
      <path d="M4 81H114" stroke="currentColor" opacity=".45"/>
      {[values.reference,values.target].map((b,i)=>{
        const w=b.width*scale,h=b.rise*scale
        return <rect key={i} className={i?'mp-target':'mp-base'} x={(i?79:21)-w/2} y={81-h} width={w} height={h}/>
      })}
    </svg>
    <span>图上两框并排</span>
  </div>
}

function Method({values,projection}:{values:Comparison;projection:Settings['projection']}){
  const {target,reference}=values
  return <details className="mp-method">
    <summary>中心一点和整个框，各放大了多少？</summary>
    <p>{copy[projection]}</p>
    <p>橙框中心在{latitude(target.lat)}。按赤道比例尺衡量，东西方向的局部长度是实地的 {ratio(values.parallel)}，
      南北方向是 {ratio(values.meridian)}。两者相乘，得到这一点附近的面积放大倍数。</p>
    <div className="mp-factors">
      <div><span>中心一点</span><b>{factor(values.local)}</b></div>
      <div><span>2° × 2° 小框</span><b>{factor(values.small)}</b></div>
      <div><span>橙框整体</span><b>{factor(target.factor)}</b></div>
    </div>
    {projection==='mercator'&&<p>{copy.local} 蓝框虽然横跨赤道，整个框仍放大到约 {factor(reference.factor)}。</p>}
    <p>{copy.scale}</p>
    <p>{copy.geometry} 蓝框的球面面积约 {area(reference.surface)}，橙框约 {area(target.surface)}。</p>
    <p>{copy.extent}</p><p>{copy.limit}</p>
    <div className="mp-sources">{copy.sources.map(s=>
      <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>)}</div>
  </details>
}

export default function MapProjection(){
  const [state,set]=useLabState<Settings>('map-projection',defaults,valid)
  const {lat,projection,hold}=state
  const values=compare(state)
  const {reference,target}=values
  const move=(value:number)=>set(prev=>prev.lat===value?prev:{...prev,lat:value})
  return <section className="mp-lab" aria-label="地图投影对照">
    <header className="mp-heading">
      <h3>{copy.title}</h3>
      <button type="button" aria-label="重置投影实验" onClick={()=>set(defaults)}><RotateCcw size={15} aria-hidden="true"/>重置</button>
    </header>
    <p className="mp-hint">{copy.intro}</p>
    <div className="mp-work">
      <div className="mp-tabs">
        <div role="group" aria-label="两框的比较条件">
          <button type="button" aria-label="经纬跨度相同" aria-pressed={hold==='angles'} onClick={()=>set({...state,hold:'angles'})}>经纬跨度<span>相同</span></button>
          <button type="button" aria-label="球面面积相同" aria-pressed={hold==='area'} onClick={()=>set({...state,hold:'area'})}>球面面积<span>相同</span></button>
        </div>
        <div role="group" aria-label="平面图投影">
          <button type="button" aria-pressed={projection==='mercator'} onClick={()=>set({...state,projection:'mercator'})}>墨卡托</button>
          <button type="button" aria-pressed={projection==='lambert'} onClick={()=>set({...state,projection:'lambert'})}>等积圆柱</button>
        </div>
      </div>
      <div className="mp-diagram">
        <MapPair projection={projection} values={values} move={move}/>
        <div className="mp-legend">
          <span>赤道框 · 跨经度 20°</span><span>移动框 · 跨经度 {rounded(target.span)}°</span>
        </div>
      </div>
      <div className="mp-control">
        <label>
          <span>移动框中心<b>{latitude(lat)}</b></span>
          <input type="range" min={-maxLat} max={maxLat} step={1} value={lat}
            aria-label="移动框中心纬度" aria-valuetext={latitude(lat)} onChange={e=>move(Number(e.target.value))}/>
        </label>
        <div className="mp-latitudes" role="group" aria-label="快速选择纬度">
          {[-70,-60,0,60,70].map(v=>
            <button key={v} type="button" aria-pressed={lat===v} onClick={()=>move(v)}>{latitude(v)}</button>)}
        </div>
      </div>
      <div className="mp-results" aria-live="polite" aria-atomic="true">
        <div><span>沿纬线跨 1°</span><strong>{values.degree.toFixed(1)} 千米</strong></div>
        <div><span>球面面积比</span><strong>{ratio(values.surfaceRatio)}</strong></div>
        <div><span>图上面积比</span><strong>{ratio(values.mapRatio)}</strong></div>
      </div>
    </div>
    <div className="mp-explanation">
      <Frames values={values}/>
      <div>
        <p>{copy[hold]} 沿中心纬线，蓝框宽约 {length(reference.midLength)}，橙框宽约 {length(target.midLength)}。</p>
        <p>{lat===0?'两框中心都在赤道上，球面面积相等，画在同一幅图上也一样大。':<>
          在{projection==='mercator'?'墨卡托图':'等积圆柱图'}上，{hold==='angles'?'两框一样宽':<>橙框的宽是蓝框的 <b>{ratio(values.widthRatio)}</b></>}，
          橙框的高是蓝框的 <b>{ratio(values.heightRatio)}</b>。
          {projection==='lambert'?'两框的面积比与球面一致。':hold==='angles'?'实地更小的橙框，画到图上反而更大。':'实地面积相等的两块地方，在图上却有了大小之分。'}
        </>}</p>
      </div>
    </div>
    <Method values={values} projection={projection}/>
  </section>
}
