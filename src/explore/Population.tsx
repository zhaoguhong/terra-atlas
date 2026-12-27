import {useMemo, useRef} from 'react'
import {ArrowRight, Check, ChevronRight, MapPin, RotateCcw} from 'lucide-react'
import text from '../../data/reading/explore/population.json'
import type {StoryProps} from './types'
import DensityMap from './population/DensityMap'
import {
  density, divide, gap, half, huOffset, measure, offsetMax, offsetMin, place,
  remainder, total, windowDensity, type Split,
} from './population/grid'
import {readView, steps, type Model, type Scene} from './population/experiment'
import './population/population.css'

const format = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 0})
const percent = (v: number) => v === 0 || v === 1 ? (v * 100) + '%'
  : v < .0005 ? '<0.1%' : v > .9995 ? '>99.9%' : (v * 100).toFixed(1) + '%'
const integer = (v: number | null) => v === null ? '—' : v > 0 && v < .5 ? '<1' : format.format(v)
type PanelProps = {model: Model; update: StoryProps['update']; go: (scene: Scene) => void}

function Row({label, share}: {label: string; share: number}) {
  return <div className="hu-row" data-metric={label}>
    <div><strong className="hu-tone-0">{percent(1-share)}</strong><span>{label}</span><strong className="hu-tone-1">{percent(share)}</strong></div>
    <span aria-hidden="true"><i style={{width: (1 - share) * 100 + '%'}}/></span>
  </div>
}
function Distribution({model, split}: {model: Model; split: Split}) {
  const [first, second] = model.selectedLine.names
  return <section className="hu-result" aria-label="分界线两侧的格网统计" aria-live="polite" aria-atomic="true">
    <div className="hu-sides">
      <span className="hu-tone-0">{first}侧</span><small>图中样本占比 · 2020</small><span className="hu-tone-1">{second}侧</span>
    </div>
    <Row label="面积" share={split.area / total.area}/>
    <Row label="人口" share={split.people / total.people}/>
    <div className="hu-density"><span>{integer(density(remainder(split)))}</span><small>人 / 平方千米</small><span>{integer(density(split))}</span></div>
  </section>
}

function Challenge({model, update, go}: PanelProps) {
  const split = measure(model.selectedLine)
  const a = split.people < total.people / 2 ? remainder(split) : split
  const denser = model.selectedLine.names[a === split ? 1 : 0]
  const area = a.area / total.area
  const people = a.people / total.people
  const success = area < .4995 && people >= .9
  const tip = area > .9995 ? '把线移向地图中间，让它穿过有居民的地方。'
    : people < .9 ? '再看看东部密集的城镇，能把更多人分在同一侧吗？'
    : success ? denser + '侧只占 ' + percent(area) + ' 的面积，却集中了 ' + percent(people) + ' 的人口。'
    : denser + '侧的人口已超过九成。试着把线往' + denser + '移，缩小这一侧的面积。'
  return <>
    <div className="hu-intro"><h2>{text.challenge}</h2></div>
    <div className="hu-analysis">
      <Distribution model={model} split={split}/>
      <p className="hu-tip" data-reached={success || undefined}>{success && <Check size={17}/>}{tip}</p>
      <div className="hu-controls">
        <button className="hu-go" onClick={() => go(2)}>对照胡焕庸线<ArrowRight size={17}/></button>
        {model.drawn && <button className="hu-reset" onClick={() => update({line:null})}><RotateCcw size={14}/>重新试</button>}
      </div>
    </div>
  </>
}

const landmarks = ['成都','西安','北京','哈尔滨','昆明','重庆','武汉','上海','广州','兰州','拉萨']
function crossing(shift: number) {
  const moved = landmarks.map(name => ({name, d: huOffset(place(name))}))
    .filter(({d}) => d * (d - shift) < 0).sort((a,b) => Math.abs(a.d)-Math.abs(b.d))
  if (!moved.length) return '线挪动了，格网的归属也会改变。继续移动，看看哪些城市会留在线的另一边。'
  return moved.slice(0,4).map(item => item.name).join('、') + (moved.length > 4 ? '等' : '')
    + '的定位点已经从' + (shift > 0 ? '东南侧划到了西北侧。' : '西北侧划到了东南侧。')
}
function Reference({model, update, go}: PanelProps) {
  const {shift, drawn, showGuess} = model
  const midpoints = useMemo(() => [half('area'), half('people')], [])
  const presets: [number, string][] = [[midpoints[0], '平分面积'],[0, '胡焕庸线'],[midpoints[1], '平分人口']]
  const position = shift === 0 ? '黑河至腾冲' : '向' + (shift < 0 ? '西北' : '东南') + '平移约 ' + format.format(Math.abs(shift)) + ' 千米'
  const previous = drawn && measure(divide(drawn))
  const halfTip = '平分面积和人口的两条线相隔约 ' + format.format(midpoints[1] - midpoints[0]) + ' 千米。'
  function choose(d: number) { update({shift:d || null, compare:null}) }
  return <>
    <div className="hu-intro"><h2>平分面积和人口，差多远？</h2>
      <p>{text.origin}</p>
    </div>
    <div className="hu-analysis">
      <div className="hu-tabs" role="group" aria-label="选择分界线">
        {presets.map(([value, title]) => <button key={title} aria-pressed={shift === value} onClick={() => choose(value)}>{title}</button>)}
      </div>
      <Distribution model={model} split={measure(model.selectedLine)}/>
      <label className="hu-range" htmlFor="hu-shift"><span>西北</span><strong>{position}</strong><span>东南</span>
        <input type="range" min={offsetMin} max={offsetMax} step={1} id="hu-shift" aria-label="平移胡焕庸线" aria-valuetext={position}
          value={shift} onChange={event => choose(Number(event.target.value))}/>
      </label>
      {previous && <label className="hu-compare">
        <input type="checkbox" checked={showGuess} onChange={() => update({compare: showGuess ? null : 1, shift: null})}/>
        叠加我画的线
      </label>}
      <p className="hu-tip">{showGuess && previous ? '你画的线把 ' + percent(Math.max(previous.people, total.people - previous.people) / total.people)
        + ' 的人口分在同一侧，占图中面积的 ' + percent((previous.people >= total.people / 2 ? previous.area : total.area - previous.area) / total.area) + '。'
        : shift === midpoints[0] ? halfTip + '面积各占一半时，东南侧住了超过九成的人。'
        : shift === midpoints[1] ? halfTip + '人口各占一半时，东南侧的面积已经不到两成。'
        : shift ? crossing(shift) : text.observation}</p>
      <button className="hu-go" onClick={() => go(3)}>看清线两侧的山河<ArrowRight size={17}/></button>
    </div>
  </>
}

function Local({model, update, go}: PanelProps) {
  const {selected, pair, original} = model
  return <>
    <div className="hu-intro">
      <div className="hu-tabs" role="group" aria-label="选择局部对照">
        {text.cases.map(item => <button key={item.id} aria-pressed={item === selected}
          onClick={() => update({region:item.id, boxes:null})}>{item.name}</button>)}
      </div>
      <h2>{selected.title}</h2>
    </div>
    <div className="hu-analysis">
      <div className="hu-samples" aria-live="polite" aria-label="两个方框的平均人口密度">
        {pair.map((point,i) => <div key={i} className={'hu-tone-'+i}>
          <span>{i === 0 ? 'A' : 'B'} · {gap(original[i],point) ? '自选位置' : selected.pair[i]+'附近'}</span>
          <strong>{integer(windowDensity(point))}</strong>
        </div>)}
      </div>
      <small>单位为人 / 平方千米。每框 60 × 60 千米，按格网对齐。</small>
      <p className="hu-explanation">{selected.text}</p>
      <button className="hu-reset" onClick={() => go(1)}><RotateCcw size={14}/>回去再画一次</button>
    </div>
  </>
}

function Credits({model}: {model: Model}) {
  const [lng,lat,z] = model.scene === 3 ? model.selected.map : [104.3, 35.5, 3.1]
  const mapLink = import.meta.env.BASE_URL + '#topic=map-population&layers=terrain,population,cities,borders&lng=' + lng + '&lat=' + lat + '&z=' + z
  return <aside className="hu-credits">
    <div><span>人口格网估算 · GHS-POP 2020　地形 · Natural Earth</span>
      <a href={mapLink}><MapPin size={14}/>在完整地图上看{model.scene === 3 ? model.selected.name : '人口分布'}<ChevronRight size={14}/></a>
    </div>
    <details>
      <summary>数据来源与计算方法</summary>
      {text.method.map(p => <p key={p}>{p}</p>)}
      <p>颜色从浅到深表示人口密度从低到高。只对人口为正的格网上色，底图颜色在叠看时会透出。参考线连接黑河和腾冲，局部图中的虚线也表示这条线。</p>
      <ul>{text.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a>
        {source.licenseUrl ? <> · <a href={source.licenseUrl} target="_blank" rel="noreferrer">{source.license}</a></> : source.license ? ' · ' + source.license : null}
        {source.processing && <span>。{source.processing}</span>}
      </li>)}</ul>
    </details>
  </aside>
}

export default function Population({params, update}: StoryProps) {
  const model = readView(params)
  const head = useRef<HTMLElement>(null)
  function go(scene: Scene) {
    if (scene === model.scene) return
    update({step: scene, shift:null, compare:scene === 2 && model.drawn ? 1 : null, boxes:null})
    head.current?.scrollIntoView({block:'start', behavior:'auto'})
    head.current?.querySelectorAll('button')[scene - 1]?.focus({preventScroll:true})
  }
  return <div className="hu-lab" data-step={model.scene}>
    <nav className="hu-steps" ref={head} aria-label="人口探索进度">
      {steps.map((title, i) => <button key={title} aria-current={model.scene === i+1 ? 'step' : undefined}
        onClick={() => go((i + 1) as Scene)}><span>0{i + 1}</span>{title}</button>)}
    </nav>
    <div className="hu-plate">
      <DensityMap key={model.scene + model.selected.id} model={model} update={update}/>
      {model.scene === 1 ? <Challenge {...{model,update,go}}/> :
        model.scene === 2 ? <Reference {...{model,update,go}}/> : <Local {...{model,update,go}}/>}
    </div>
    <Credits model={model}/>
  </div>
}
