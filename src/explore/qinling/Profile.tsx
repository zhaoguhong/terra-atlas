import {MoveHorizontal} from 'lucide-react'
import profile from '../../data/qinling-route.json'
import {profileStart} from './terrain'

const {samples, divide} = profile
const last = samples.length - 1
const length = samples[last].km
const top = 3000
const graph = samples.map(({elevation},i) => i + ',' + (top - elevation)).join(' ')
const ridge = divide.km * 100 / length
const ticks = [0, 50, 100, 150, length]

/** The same horizontal projection as the relief in every camera angle.
 * Distances on both displays increase from Xi'an to Hanzhong. */
export function Profile({at, guessing, shown, select}: {
  at: number; guessing: boolean; shown: boolean; select: (index: number) => void
}) {
  const {km,elevation} = samples[at]
  const pct = at * 100 / last + '%'
  const caption = '距西安 ' + km.toFixed(1) + ' 公里，海拔约 ' + elevation + ' 米'
  return <div className="profile-stage">
    <div className="profile-caption">
      <span><MoveHorizontal size={15}/>{guessing ? '选择落点' : '拖动剖面'}</span>
      <span>距西安 <b>{km.toFixed(1)}</b> 公里 · 海拔约 <b>{elevation}</b> 米</span>
    </div>
    <div className="profile-drawing" style={{marginInline:profileStart+'%'}}>
      {[0,1000,2000,3000].map(level =>
        <div key={level} className="profile-grid" style={{bottom:level/top*100+'%'}}><span>{level}</span></div>)}
      <span className="profile-y">海拔 / 米</span>
      {ticks.map((km,i) =>
        <span key={km} className={'profile-x tick-'+i} style={{left:km/length*100+'%'}}>
          {i===0?'西安':i===ticks.length-1?'汉中 '+Math.round(length)+' 公里':km}
        </span>)}
      <svg aria-hidden="true" viewBox={'0 0 '+last+' '+top} preserveAspectRatio="none">
        <polygon points={'0,'+top+' '+graph+' '+last+','+top} fill="var(--green)" opacity=".17"/>
        <polyline points={graph} stroke="var(--green)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" fill="none"/>
        <polyline points={graph} stroke="var(--ql-ochre)" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none"
          style={{clipPath:'inset(0 '+(100-at*100/last)+'% 0 0)'}}/>
      </svg>
      {shown && <span className="profile-ridge" style={{left:ridge+'%'}}><b>分水岭</b></span>}
      <span className="profile-point" style={{left:pct}}><i style={{bottom:elevation/top*100+'%'}}/></span>
      <input type="range" min={0} max={last} step={1} value={at}
        aria-label={guessing?'选择分水岭落点':'沿秦岭剖面选点'}
        aria-valuetext={caption} onChange={e => select(Number(e.target.value))}/>
    </div>
  </div>
}
