import { useId, useState } from 'react'
import { MoveHorizontal } from 'lucide-react'
import route from '../data/qinling-route.json'
import './QinlingRouteProfile.css'

const { samples, divideIndex } = route
const lengthKm = samples[samples.length - 1].km
const ceiling = Math.ceil(Math.max(...samples.map(point => point.elevation)) / 1000) * 1000
const distanceTicks = [0, 50, 100, 150, lengthKm]
const heightTicks = Array.from({ length: ceiling / 1000 + 1 }, (_, index) => index * 1000)
const dividePercent = samples[divideIndex].km / lengthKm * 100
const terrainLine = samples.map(({ km, elevation }, index) =>
  `${index === 0 ? 'M' : 'L'}${(km / lengthKm * 1000).toFixed(2)},${(100 - elevation / ceiling * 100).toFixed(2)}`
).join(' ')
const terrainArea = `${terrainLine} L1000,100 H0 Z`
const format = new Intl.NumberFormat('zh-CN')

type Props = {
  picking:boolean
  guess?:number
  progress: number
  onCommit: () => void
  onSeek: (fraction: number) => void
}

export default function QinlingRouteProfile({ progress, picking, guess, onSeek, onCommit }: Props) {
  const id = useId()
  const [hover,setHover]=useState<number|null>(null)
  const preview=hover===null?null:samples[hover]
  const position = Math.min(1, Math.max(0, progress))
  const distance = position * lengthKm
  const end = Math.max(1, samples.findIndex(sample => sample.km >= distance))
  const before = samples[end - 1]
  const after = samples[end]
  const fraction = (distance - before.km) / (after.km - before.km)
  const elevation = before.elevation + (after.elevation - before.elevation) * fraction
  const meters = Math.round(elevation / 10) * 10

  return <figure className="qinling-profile" aria-label="西安至汉中沿线地形剖面">
    <figcaption className="qinling-profile-heading">
      <div><h2>沿线地形剖面</h2><span className="qinling-profile-hint"><MoveHorizontal size={14} aria-hidden="true" />拖动查看沿途地形</span></div>
      <div className="qinling-profile-values" aria-hidden="true">
        <span>距西安 <b>{distance.toFixed(1)}</b> 公里</span>
        <span>海拔约 <b>{format.format(meters)}</b> 米</span>
      </div>
    </figcaption>

    <div className="qinling-profile-frame">
      <div className="qinling-profile-area" onPointerMove={event=>{
          if(event.pointerType!=='mouse'||event.buttons){setHover(null);return}
          const rect=event.currentTarget.getBoundingClientRect()
          const fraction=Math.min(1,Math.max(0,(event.clientX-rect.left)/rect.width))
          setHover(Math.round(fraction*(samples.length-1)))
        }} onPointerDown={()=>setHover(null)} onPointerLeave={()=>setHover(null)}>
        {!picking&&<span className="qinling-profile-divide" style={{ left: `${dividePercent}%` }}><span>秦岭分水岭附近</span></span>}
        {guess!==undefined&&<span className="qinling-guess" style={{left:guess*100+'%'}} title="你的落点"/>}
        <span className="qinling-height-unit">海拔 / 米</span>
        {heightTicks.map(height => <div className="qinling-profile-grid" key={height} style={{ bottom: `${height / ceiling * 100}%` }}>
          <span>{format.format(height)}</span>
        </div>)}
        <svg className="qinling-profile-terrain" aria-hidden="true" viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id={`${id}-wash`} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
              <stop offset="0" stopColor="var(--route-green)" stopOpacity=".46"/>
              <stop offset="1" stopColor="var(--route-green)" stopOpacity=".1"/>
            </linearGradient>
            <clipPath id={`${id}-travelled`}><rect width={position * 1000} height="100" /></clipPath>
          </defs>
          <path d={terrainArea} fill={`url(#${id}-wash)`} />
          <path d={terrainLine} fill="none" stroke="var(--route-green)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <g clipPath={`url(#${id}-travelled)`}>
            <path d={terrainArea} fill="var(--route-accent)" opacity=".14" />
            <path d={terrainLine} fill="none" stroke="var(--route-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        <i className="qinling-profile-marker" aria-hidden="true" style={{ left: `${position * 100}%` }}>
          <i style={{ bottom: `${elevation / ceiling * 100}%` }}/>
        </i>
        {preview&&<div className="route-profile-preview" aria-hidden="true" style={{left:preview.km/lengthKm*100+'%'}}><span data-end={preview.km>lengthKm*.50}>{preview.km.toFixed(1)} 公里 · 约 {Math.round(preview.elevation/10)*10} 米</span></div>}
        <input className="qinling-profile-scrubber" type="range" min={0} max={1000} step={1} value={Math.round(position * 1000)}
          aria-label={picking?'选择分水岭落点':'沿地形剖面移动'} aria-valuetext={`距西安 ${distance.toFixed(1)} 公里，海拔约 ${meters} 米`}
          onKeyUp={onCommit} onPointerUp={onCommit} onBlur={onCommit}
          onChange={event => onSeek(Number(event.currentTarget.value) / 1000)} />
      </div>
      <div className="qinling-profile-axis" aria-hidden="true">
        {distanceTicks.map(km => <span key={km} style={{ left: `${km / lengthKm * 100}%` }}>
          {km === 0 ? '西安 · 0' : km === lengthKm ? `汉中 · ${Math.round(km)} 公里` : km}
        </span>)}
      </div>
    </div>
  </figure>
}
