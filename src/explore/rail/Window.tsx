import {ArrowUpRight} from 'lucide-react'
import {useId, type KeyboardEvent} from 'react'
import {area, coordinates, names, nameAt, options, share, size, totalCells, type Result, type Slot} from './model'
import type {Track} from './tracks'
import MapCanvas, {type Layers} from './MapCanvas'
import {directions} from './Overview'

const choices = options.map(({id, name}) => <option value={id} key={id}>{name}</option>)

function Bar({title, value, total, combined}: {title: string; value: number; total: number; combined: string}) {
  return <div className="rr-measure">
    <span>{title}</span>
    <strong>{combined}</strong>
    <div><i style={{width:(total ? 100 * value / total : 0) + '%'}}/></div>
  </div>
}

type Props = {
  slot: Slot; site: number; change: (slot: Slot, id: number) => void
  layers: Layers; layer: number; selected?: Track; hidden: boolean
  detail?: HTMLImageElement; mean?: number
  result: Result; inspect: (slot: Slot, cell: number | null) => void; inspected?: number
}

export default function Window({slot, site, change, layers, layer, selected, hidden, result, inspect, inspected, detail, mean}: Props) {
  const {count, near, total, lost, removed} = result
  const {lat, lng} = coordinates(site)
  const url = import.meta.env.BASE_URL + '#layers=terrain,highspeedRail,cities&lng=' + lng + '&lat=' + lat + '&z=6.5'
  const label = slot.toUpperCase()
  const hint = useId()
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') inspect(slot, null)
    const delta = directions[event.key]
    if (!delta) return
    event.preventDefault()
    const cell = inspected ?? Math.floor(totalCells / 2)
    const x = cell % size + delta[0], y = Math.floor(cell / size) + delta[1]
    if (x >= 0 && x < size && y >= 0 && y < size) inspect(slot, y * size + x)
  }
  return <section className="rr-window" data-slot={slot} aria-label={label + ' 框 · ' + nameAt(site)}>
    <div className="rr-city">
      <b>{label}</b>
      <select value={site} onChange={event => change(slot, Number(event.target.value))} aria-label={label + ' 框附近城市'}>
        {!names.has(site) && <option value={site}>自选位置</option>}
        {choices}
      </select>
      <a href={url} aria-label={'在完整地图查看 ' + label + ' 框中心'} title={'在完整地图查看 ' + lng + '°E ' + lat + '°N'}>
        <span>全图</span><ArrowUpRight size={16}/>
      </a>
    </div>
    <button className="rr-square" type="button" aria-label={'查看 ' + label + ' 框内的方格'} aria-describedby={hint}
      onClick={event => {
        if (event.detail === 0) return inspect(slot, inspected ?? Math.floor(totalCells / 2))
        const rect = event.currentTarget.getBoundingClientRect()
        const x = Math.floor((event.clientX - rect.left) * size / rect.width)
        const y = Math.floor((event.clientY - rect.top) * size / rect.height)
        if (x >= 0 && x < size && y >= 0 && y < size) inspect(slot, y * size + x)
      }} onKeyDown={key}>
      <MapCanvas layers={layers} layer={layer} index={site} result={result} detail={detail} selected={selected} hidden={hidden}/>
      {inspected !== undefined && <span className="rr-cell" style={{
        left:(inspected % size) * 100 / size + '%', top:Math.floor(inspected / size) * 100 / size + '%',
        width:100 / size + '%', height:100 / size + '%'
      }}/>}
    </button>
    <span className="rr-sr" id={hint}>每边 180 千米。点按方格或按方向键逐格查看。中心在东经 {lng} 度，北纬 {lat} 度。</span>
    <div className="rr-reading">
      <Bar title="近线格数" value={count} total={totalCells} combined={count + ' / ' + totalCells}/>
      <Bar title="格内人口占比" value={near} total={total} combined={share(near, total)}/>
      <p className="rr-density"><span>全框密度</span>
        <span>{total > 0 && total / area < .5 ? '<1' : Math.round(total / area).toLocaleString('zh-CN')} 人/km²</span>
      </p>
      {mean !== undefined && <p className="rr-density rr-elevation"><span>格内平均高差</span>
        <span>{mean < 5 ? '不足 5' : '约 ' + Math.round(mean / 10) * 10} 米</span>
      </p>}
      {!count && !lost && <p className="rr-density">此处仅统计图上收录的高铁。</p>}
      {hidden && <p className="rr-lost">
        {lost === 0 ? '格数不变' : '少 ' + lost + ' 格'}
        {lost > 0 && total > 0 && <span><b> · </b>人口占比{!removed ? '不变' : '下降 ' +
          (removed / total < .0005 ? '不足 0.1' : (100 * removed / total).toFixed(1)) + ' 个百分点'}</span>}
      </p>}
    </div>
  </section>
}
