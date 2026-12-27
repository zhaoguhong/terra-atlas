import {MapPin} from 'lucide-react'
import geo from '../../../data/reading/explore/qinling-geo.json'
import {comparison, hasPick, month, mark, pickLatitude, type FrameProps} from './model'

const {stations, plain, huai} = geo.climate
const labels = ['西安','分水岭附近','汉中']
const months = Array.from({length:12},(_,i) => i+1)
const colors = ['var(--ql-ochre)', 'var(--ql-slate)', 'var(--ql-blue)']
const tenth = (n: number) => n.toFixed(1).replace('-', '−')

export function Climate({params, update}: FrameProps) {
  const n = month(params)
  const rain = params.get('metric') === 'rain'
  const scale = rain ? [160,120,80,40,0] : [30,20,10,0,-10]
  const low = scale[scale.length-1], span = scale[0] - low
  const toY = (value: number) => 100 * (scale[0] - value) / span
  const toX = (index: number) => 100 * (index + .5) / 12
  const unit = rain ? '毫米' : '°C'
  const values = stations.map(station => rain ? station.rain : station.temperature)
  return <div className="qinling-climate-frame">
    <div className="climate-toolbar">
      <div className="view-tabs" role="group" aria-label="比较气候">
        <button aria-pressed={!rain} onClick={() => update({metric:null})}>月均温</button>
        <button aria-pressed={rain} onClick={() => update({metric:'rain'})}>月降水</button>
      </div>
      <span>1991–2020 年平均</span>
    </div>
    <div className="climate-values" aria-live="polite" aria-atomic="true">
      {stations.map((s,i) => <div key={i} style={{color:colors[i]}}>
        <span><i/>{labels[i]}</span>
        <strong>{tenth(values[i][n-1])}<small>{unit}</small></strong>
        <span>年降水 {Math.round(s.annual)} 毫米</span>
      </div>)}
    </div>
    <div className="climate-chart-wrap">
      <div className="qinling-climate-chart">
        {scale.map(level => <div className="climate-grid" key={level} style={{top:toY(level)+'%'}}><span>{level}</span></div>)}
        <div className="month-band" style={{left:toX(n-1)+'%'}}/>
        <svg viewBox="0 0 120 100" preserveAspectRatio="none" aria-hidden="true">
          {values.map((series, i) => rain ? series.map((rainfall,j) =>
            <rect key={i+'-'+j} x={10*j+1.25+i*2.6} y={toY(rainfall)} width="2.3" height={100-toY(rainfall)} opacity={j===n-1?1:.72} fill={colors[i]}/>)
            : <path key={i} d={'M'+series.map((temperature,j) => [toX(j)*1.2,toY(temperature)].join(',')).join('L')}
              fill="none" stroke={colors[i]} strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>)}
        </svg>
        {!rain && values.map((series, i) => <i key={i} className="temperature-spot" style={{left:toX(n-1)+'%',top:toY(series[n-1])+'%',background:colors[i]}}/>)}
        <div className="climate-months">{months.map(m => <span data-on={n===m} key={m}>{m}</span>)}</div>
        <input className="chart-scrubber" type="range" min="1" max="12" step="1" value={n}
          aria-label="在图中选择月份" aria-valuetext={n+'月'} onChange={e => update({month:Number(e.target.value)})}/>
      </div>
    </div>
    <label className="month-control">
      <output>{n} 月</output>
      <input type="range" min="1" max="12" step="1" value={n} aria-label="秦岭南北的月份" aria-valuetext={n+'月'}
        onChange={e => update({month:Number(e.target.value)})}/>
    </label>
    <div className="map-credits"><span>Beck V3 · 1991–2020 · 0.5° 格网</span><span>三处为剖面沿线样格</span></div>
  </div>
}

export function Huai({params, update}: FrameProps) {
  const picked = pickLatitude(params)
  const selected = mark(params)
  const {first} = comparison[selected]
  const original = plain[picked]
  return <div className="qinling-plain">
    <div className="plain-head"><span>东经 {huai[0]}°</span><span>由北向南，每格 0.5°</span></div>
    <div className="view-tabs" role="group" aria-label="对照平原上的三处位置">
      {comparison.map(({name},i) => <button key={i} aria-pressed={selected===i} onClick={() => update({mark:i})}>{name}</button>)}
    </div>
    <table className="plain-cells" aria-label="沿东经 115.75 度的十个气候格网">
      <thead><tr><th>北纬</th><th>一月均温</th><th>年降水量</th></tr></thead>
      <tbody>{plain.map(({latitude,january,annual},i) =>
        <tr key={i} data-pick={i===picked} data-on={i===first || i===first+1} className={i===first?'plain-boundary':''}>
          <th scope="row">{i===picked && <MapPin size={14} aria-label="初选位置"/>}{latitude.toFixed(2)}°</th>
          <td>
            <span className="plain-bar"><i style={{width:Math.abs(january)*100/4+'%',left:january<0?(1+january)*25+'%':'25%',background:january<0?'var(--ql-blue)':'var(--ql-ochre)'}}/></span>
            {tenth(january)}°C
          </td>
          <td>
            <span className="plain-bar moisture"><i style={{width:annual*100/1400+'%'}}/></span>
            {Math.round(annual)} mm
          </td>
        </tr>)}</tbody>
    </table>
    <div className="plain-result" role="status">
      <span><MapPin size={15}/>{hasPick(params)?'初选':'参考'} {original.latitude.toFixed(2)}°N</span>
      <span>{comparison[selected].text} <strong>{selected===2 ? '约 '+huai[1].toFixed(2)+'°N' : plain[first+1].latitude+'°–'+plain[first].latitude+'°N 之间'}</strong></span>
    </div>
    <div className="map-credits"><span>Beck V3 · 1991–2020 · 0.5° 格网</span><span>淮河据 Natural Earth</span></div>
  </div>
}
