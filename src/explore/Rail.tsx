import {useEffect, useMemo, useRef, useState} from 'react'
import {ArrowUp, ArrowUpRight, ChevronDown, Download, Eye, EyeOff, X} from 'lucide-react'
import text from '../../data/reading/explore/rail.json'
import {sources as dataSources} from '../../data/reading/explore/rail-sources.json'
import type {StoryProps} from './types'
import {loadLayers, loadTerrain, type Layers, type Terrain} from './rail/MapCanvas'
import {byName, candidates, cellsFor, coordinates, indexByCell, isValid, layers as layerLabels, measure,
  nameAt, palette, parse, radii, share, size, slots, totalCells, type Cells, type Result, type Slot} from './rail/model'
import {railPath, type Track} from './rail/tracks'
import Overview, {type Preview} from './rail/Overview'
import Window from './rail/Window'
import './rail/rail.css'

const references: {title: string; url: string; license?: string; licenseUrl?: string}[] = [...text.sources, ...dataSources]
const cases = text.pairs.map(pair => ({...pair, left:byName(pair.a), right:byName(pair.b)}))
const base = import.meta.env.BASE_URL

function Legend({layer, hidden, selected}: {layer: number; hidden: boolean; selected?: Track}) {
  return <div className="rr-legend">
    <span><i className="rr-line-key"/>高铁图线</span>
    {selected && !hidden && <span><i className="rr-line-key rr-emphasis"/>{selected.name}</span>}
    {layer === 2 ? <span><i className="rr-block-key"/>近线格</span>
      : <span><i className="rr-dot-key"/>近线格心</span>}
    {hidden && <span><i className="rr-stripe-key"/>不再计入</span>}
    {layer === 0 && <span className="rr-palette">人口稀<span>
      {palette.map(({min, color}) => <i key={min} style={{background:color}}/>)}
    </span>密</span>}
  </div>
}

function Contrast({a, b}: {a: Result; b: Result}) {
  const gap = Math.abs(a.count - b.count)
  const more = a.count > b.count ? 'A' : 'B'
  const difference = 100 * Math.abs(a.near / a.total - b.near / b.total)
  const people = a.near / a.total > b.near / b.total ? 'A' : 'B'
  if (!a.total || !b.total) return <p className="rr-contrast">有一框的人口估计为零，暂时无法比较两框的人口占比。</p>
  return <p className="rr-contrast">
    {gap ? more + ' 框比另一框多 ' + gap + ' 个近线格。' : '两框靠近图线的格数相同。'}
    {difference < .05 ? '这些格子里的人口占比几乎一样。'
      : difference < 1 ? '两框的近线人口占比相差不到 1 个百分点。'
      : '按人口比，' + people + ' 框的近线人口占比高约 ' + Math.round(difference) + ' 个百分点。'}
  </p>
}

type Inspection = {slot: Slot; cell: number}
const inspectAt = (params: URLSearchParams): Inspection | null => {
  const mark = params.get('cell')?.match(/^([ab])(\d{1,3})$/)
  if (!mark || Number(mark[2]) >= totalCells) return null
  return {slot:mark[1] as Slot, cell:Number(mark[2])}
}

function Inspect({focus, rows, hidden, move, close, terrain}: {
  terrain?: Int32Array
  focus: Inspection; rows: Cells; hidden?: Track; move: (slot: Slot, id: number) => void; close: () => void
}) {
  const {slot, cell} = focus
  const {n, tracks, id} = rows[cell]
  const visible = tracks.filter(track => track !== hidden)
  const names = Array.from(new Set(visible.map(track => track.name)))
  const {lat, lng} = coordinates(id)
  return <div className="rr-inspect">
    <div role="status">
      <strong>{slot.toUpperCase()} 框 · 第 {Math.floor(cell / size) + 1} 行第 {cell % size + 1} 列</strong>
      <span>{lng}°E，{lat}°N</span>
      <span>估计人口 {n < 10000 ? n.toLocaleString('zh-CN') + ' 人' : (n / 10000).toFixed(1) + ' 万人'}</span>
      {terrain && <span>格内高差{terrain[id] < 5 ? '不足 5' : '约 ' + Math.round(terrain[id] / 10)*10} 米</span>}
      <p>{names.length ? '计入的图线有' + names.slice(0, 3).join('、') + (names.length > 3 ? '等。' : '。')
        : tracks.length ? '隐藏所选图线后，这一格不再计入。' : '格心到已收录的图线超过所选距离。'}</p>
    </div>
    {isValid(id) && <button onClick={() => move(slot, id)}>移到这格</button>}
    <button aria-label="关闭方格详情" onClick={close}><X size={18}/></button>
  </div>
}

function Lab({params, update, layers}: StoryProps & {layers: Layers}) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const workspace = useRef<HTMLDivElement>(null)
  const view = parse(params)
  const {km, layer} = view
  const [terrainData, setTerrain] = useState<Terrain>()
  const [terrainError, setTerrainError] = useState(false)
  useEffect(() => {
    if (layer !== 1 || terrainData || terrainError) return
    const controller = new AbortController()
    loadTerrain(controller.signal).then(data => {
      if (!controller.signal.aborted) setTerrain(data)
    }).catch(() => {
      if (!controller.signal.aborted) setTerrainError(true)
    })
    return () => controller.abort()
  }, [layer, terrainData, terrainError])
  const terrain = layer === 1 ? terrainData : undefined
  const mean = (cells: Cells) => terrain && cells.reduce((sum, cell) => sum + terrain.terrain[cell.id], 0) / totalCells
  const a = preview?.slot === 'a' ? preview.id : view.a
  const b = preview?.slot === 'b' ? preview.id : view.b
  const pair = cases.find(item => item.left === a && item.right === b)
  const lookup = useMemo(() => indexByCell(layers.tracks, km), [layers, km])
  const left = useMemo(() => cellsFor(a, lookup), [a, lookup])
  const right = useMemo(() => cellsFor(b, lookup), [b, lookup])
  const choices = useMemo(() => candidates(left, right), [left, right])
  const selected = choices.find(item => item.track.id === (view.route ?? pair?.route))?.track || choices[0]?.track
  const hidden = Boolean(selected && !preview && view.hidden && selected.id === view.route)
  const omission = hidden ? selected : undefined
  const first = useMemo(() => measure(left, omission), [left, omission])
  const second = useMemo(() => measure(right, omission), [right, omission])
  const stats = {a:first, b:second}
  const sites = {a, b}
  const map = {layers, layer, selected, hidden}
  const focus = preview ? null : inspectAt(params)
  const change = (slot: Slot, id: number) => update({[slot]:id, route:null, hide:null, cell:null})
  const inspect = (slot: Slot, cell: number | null) => update({cell:cell === null ? null : slot + cell})
  function followExample() {
    const patch = pair === cases[0] ? {b:byName('徐州'), route:'dda6d81ba75de9a3', km:24, layer:0}
      : pair === cases[1] ? {b:b - 5, route:null, km:24, layer:1}
      : {b, route:pair?.route ?? null, km:12, layer:1}
    update({...patch, hide:null, cell:null})
    workspace.current?.focus({preventScroll:true})
    workspace.current?.scrollIntoView({block:'start'})
  }
  const incomplete = choices.some(({track}) => track.id === '27c6c9bca3a1c31d')
  return <div className="rr-story">
    <header className="rr-head">
      <h2>{text.lead}</h2>
      <nav aria-label="选择对照案例">
        {cases.map(item => <button key={item.b} aria-pressed={pair === item}
          onClick={() => update({a:item.left, b:item.right, km:null, route:null, hide:null, cell:null})}>
          {item.a} · {item.b}
        </button>)}
      </nav>
    </header>
    <div className="rr-layout">
      <Overview {...map} sites={sites} change={change} preview={setPreview}>
        <Contrast a={first} b={second}/>
      </Overview>
      <div className="rr-lab" ref={workspace} tabIndex={-1} role="group" aria-label="比较两个方框">
        <div className="rr-tools">
          <div className="rr-range">
            <span>格心距图线 ≤</span>
            <div role="group" aria-label="格心到图线的距离">
              {radii.map(value => <button key={value} aria-pressed={km === value} aria-label={value + ' 千米'}
                onClick={() => update({km:value})}>{value}</button>)}
            </div>
            <span>千米</span>
          </div>
          <div role="group" aria-label="观察图层">
            {layerLabels.map((label, index) => <button key={label} aria-pressed={layer === index}
              onClick={() => update({layer:index})}>{label}</button>)}
          </div>
        </div>
        <div className="rr-windows">
          {slots.map(slot => <Window key={slot} slot={slot} site={sites[slot]} {...map} change={change}
            detail={terrain?.detail} mean={mean(slot === 'a' ? left : right)} result={stats[slot]} inspected={focus?.slot === slot ? focus.cell : undefined} inspect={inspect}/>)}
        </div>
        <div className="rr-sr" role="status">{!preview && slots.map(slot => {
          const result = stats[slot]
          return slot.toUpperCase() + ' 框' + nameAt(sites[slot]) + '，近线 ' + result.count + ' 格，格内人口占比 ' +
            share(result.near, result.total) + '。'
        })}</div>
        {focus && <Inspect focus={focus} terrain={terrain?.terrain} rows={focus.slot === 'a' ? left : right} hidden={omission} move={change}
          close={() => inspect(focus.slot, null)}/>}
        <Legend layer={layer} hidden={hidden} selected={selected}/>
        <p className="rr-caption">每框边长 180 千米。人口占比用近线格的人数除以全框人数。点一格看附近的图线，到车站的路程需另算。</p>
        {layer === 1 && <p className="rr-terrain" role="status">
          {terrain ? '每格取 144 个地表样点，算出高低之差再求全框平均。列车走桥隧，实际爬升会不同。' :
            terrainError ? <>高程数据未加载，暂时只显示地形底图。 <button onClick={() => setTerrainError(false)}>重试高程</button></> :
            '正在读取地形高差…'}
        </p>}
        {selected ? <div className="rr-experiment">
          <div className="rr-switch">
            <label><span>选一条图线</span>
              <select value={selected.id} aria-label="选择要隐藏的图线"
                onChange={event => update({route:event.target.value, hide:null})}>
                {choices.map(({track, label}) => <option key={track.id} value={track.id}>{label}</option>)}
              </select>
            </label>
            <button onClick={() => update({route:selected.id, hide:hidden ? null : 1})}>
              {hidden ? <Eye size={16}/> : <EyeOff size={16}/>}{hidden ? '恢复图线' : '隐藏图线'}
            </button>
            <a href={base + '#place=transport-rail-' + selected.id} aria-label={'在完整地图查看' + selected.name}>
              线路全图<ArrowUpRight size={15}/>
            </a>
          </div>
          <p>{hidden ? '只移去这组线段，仍靠近其他图线的格子继续计入。' :
            '同一格靠近多条线只算一次。隐藏其中一条，看看哪些格子会留下。'}</p>
          {incomplete && (hidden || selected.id === '27c6c9bca3a1c31d') &&
            <p className="rr-note">{text.shortTrack}</p>}
        </div> : <p className="rr-empty">{text.missing}</p>}
        <p className="rr-credit">高铁 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · ODbL 1.0</p>
      </div>
    </div>
    <article className="rr-essay">
      {pair ? <>
        <h2>{pair.title}</h2>
        <p>{pair.text}</p><p>{pair.detail}</p>
        <div className="rr-tip">{pair.try}
          <button onClick={followExample}>{pair.action}<ArrowUp size={16}/></button>
        </div>
      </> : <>
        <h2>连成一片，还是排成一串？</h2>
        <p>{text.custom}</p>
      </>}
      <p>{text.synthesis}</p>
      <a className="rr-other" href={base + 'explore/population/#step=2'}>接着看胡焕庸线两侧的人口差异<ArrowUpRight size={16}/></a>
      <details>
        <summary>怎么数格子，资料从哪里来？<ChevronDown size={18}/></summary>
        {text.method.map(item => <p key={item}>{item}</p>)}
        <ul>{references.map(source =>
          <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
            {source.license && <> · {source.licenseUrl
              ? <a href={source.licenseUrl} target="_blank" rel="noreferrer">{source.license}</a> : source.license}</>}
          </li>)}</ul>
        <div className="rr-download">
          <a download href={railPath}><Download size={16}/>下载高铁图线与格号 · JSON.gz · ODbL 1.0</a>
          <a href={base + 'data/transport/rail-sources.json'} target="_blank" rel="noreferrer">本站铁路分类与来源</a>
        </div>
      </details>
    </article>
  </div>
}

export default function Rail(props: StoryProps) {
  const [layers, setLayers] = useState<Layers>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loadLayers(controller.signal).then(data => {
      if (!controller.signal.aborted) setLayers(data)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])
  if (failed) return <section className="rr-retry" role="alert">
    <p>地图资料加载不完整，暂时无法比较。</p>
    <button onClick={() => {setFailed(false); setAttempt(attempt + 1)}}>重新加载地图</button>
  </section>
  return layers ? <Lab layers={layers} {...props}/> : <p role="status" className="story-wait">正在叠合高铁、地形和人口图…</p>
}
