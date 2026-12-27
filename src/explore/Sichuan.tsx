import {useMemo, useRef} from 'react'
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, ChevronDown, Download, LocateFixed} from 'lucide-react'
import text from '../../data/reading/explore/sichuan.json'
import {sources} from '../../data/reading/explore/sichuan-sources.json'
import type {StoryProps} from './types'
import BasinMap, {riverSource} from './sichuan/BasinMap'
import {FindExceptions, RowProfile} from './sichuan/Charts'
import {
  cellName, classify, density, densityBands, groups, modes, move, number,
  places, position, read, small, wide, type Mode, type State, type Update
} from './sichuan/model'
import './sichuan/sichuan.css'

const base = import.meta.env.BASE_URL
const citations: {title: string; url: string; license?: string; licenseUrl?: string}[] = [...text.sources, ...sources]
const nearby = (state: State) => {
  const {at, cell} = state
  return at ? at.name + '附近' : cell.lon + '°E，' + cell.lat + '°N'
}
const shifts = [
  {dx:-1, dy:0, icon:ArrowLeft, label:'向左移一格'}, {dx:0, dy:-1, icon:ArrowUp, label:'向上移一格'},
  {dx:0, dy:1, icon:ArrowDown, label:'向下移一格'}, {dx:1, dy:0, icon:ArrowRight, label:'向右移一格'}
]
type Panel = {state: State; update: Update}

function Focus({state, update}: Panel) {
  const {cell, at, scale, mode} = state
  return <div className="sc-focus">
    <div className="sc-location">
      <div>
        <h2>{nearby(state)}</h2>
        <span>第 {cell.row + 1} 行第 {cell.column + 1} 列 · {number(scale.side**2)} 平方千米</span>
      </div>
      <select aria-label="定位到城市附近" value={at?.id ?? ''} onChange={event =>
        update({at:event.target.value, cell:null, guess:null})}>
        {!at && <option value="" disabled>自选格</option>}
        {places.map(town => <option key={town.id} value={town.id}>{town.name}</option>)}
      </select>
    </div>
    <div className="sc-stats" role="status" aria-label="当前方格的读数">
      <div><span>平均海拔</span><strong>{number(cell.mean)}</strong> 米</div>
      <div><span>格内高差</span><strong>{number(cell.rise)}</strong> 米</div>
      <div><span>人 / km²</span><strong>{mode === 'terrain' ? '？' : density(cell.density)}</strong></div>
    </div>
    <div className="sc-step">
      <div role="group" aria-label="移动观察位置">
        {shifts.map(({dx, dy, label, icon:Icon}) => {
          const next = move(state, dx, dy)
          return <button key={label} disabled={next === state.base} aria-label={label} onClick={() => update(position(next))}>
            <Icon size={16}/></button>
        })}
      </div>
      <a href={base + '#layers=terrain,rivers,cities&lng=' + cell.lon + '&lat=' + cell.lat + '&z=7.2'}>
        在地图打开<ArrowUpRight size={15}/>
      </a>
    </div>
  </div>
}

function Prediction({state, update}: Panel) {
  const {at, scale, cell, dense} = state
  const item = text.cases.find(c => c.at === at?.id)
  return <section className="sc-predict">
    <h3>这一格里，每平方千米住够 {number(dense)} 人了吗？</h3>
    <p>{item?.hint ?? '点地图换个地方，看看河道在哪里，周围的地势是开阔还是陡峭。'}</p>
    <div className="sc-guess">
      <button onClick={() => update({view:'people', guess:'high'})}>我猜够了</button>
      <button onClick={() => update({view:'people', guess:'low'})}>我猜没够</button>
    </div>
    <p className="sc-remark">格内高差取自 {scale.side ** 2} 个地表样点，最高与最低约差 {number(cell.rise)} 米。城市名只用来定位，读数算整格。</p>
  </section>
}

function Neighbours({state, update}: Panel) {
  const {scale, cell, dense, guess, at} = state
  const current = wide.cells[wide.indexOf(state.base)]
  const start = (current.row * small.columns + current.column) * 3
  const cells = Array.from({length:9}, (_, i) => small.cells[start + Math.floor(i / 3) * small.columns + i % 3])
  const high = cell.density >= dense
  const correct = (guess === 'high') === high
  const next = text.cases[(text.cases.findIndex(c => c.at === at?.id) + 1) % text.cases.length]
  return <section className="sc-numbers">
    <h3>{guess ? correct ? '猜对了。' : '这次猜反了。' : ''}每平方千米{high ? '至少' : '不足'} {number(dense)} 人</h3>
    <p>{text.cases.find(c => c.at === at?.id)?.answer ?? '把这一格放回周围的地形里，看看颜色较深的格子是沿河串起来，还是连成一片。'}</p>
    <div className="sc-nine">
      <div className="sc-mini" role="group" aria-label="查看大格中的九个小格">
        {cells.map(c => {
          let i = 0
          while (i+1 < densityBands.length && c.density >= densityBands[i+1].value) i++
          return <button key={c.id} style={{backgroundColor:densityBands[i].color, color:i > 2 ? '#fff' : '#243a30'}}
            data-focus={scale === small && cell.id === c.id}
            aria-label={cellName(c) + '所在小格，每平方千米 ' + density(c.density) + ' 人'}
            onClick={() => update({...position(c.base), scale:null})}>{density(c.density)}</button>
        })}
      </div>
      <div>
        <strong>九格合起来</strong>
        <p>每平方千米 {density(current.density)} 人，地表高差约 {number(current.rise)} 米。</p>
        <button onClick={() => update({scale:scale === small ? 36 : 12, guess:null})}>
          {scale === small ? '看 36 千米格' : '回到 12 千米格'}<ArrowRight size={14}/>
        </button>
      </div>
    </div>
    <p className="sc-remark">九宫格按地图方向排列，数字是每平方千米的人数。点小格可在地图上定位。</p>
    <div className="sc-next">
      <button className="sc-primary" onClick={() => update({view:'compare', guess:null, group:3})}>找起伏大、人口密的格子</button>
      <button onClick={() => update({view:null, at:next.at, cell:null, guess:null})}>再猜一处</button>
    </div>
  </section>
}

export default function Sichuan({params, update}: StoryProps) {
  const state = read(params)
  const {mode, scale, rise, dense} = state
  const classes = useMemo(() => classify(scale.cells, rise, dense), [scale, rise, dense])
  const workspace = useRef<HTMLDivElement>(null)
  const compare = mode === 'compare'
  const follow = (item: typeof text.story[number]) => {
    update({at:item.at, cell:null, view:item.view, guess:null, group:item.at === 'chongqing' ? 3 : null,
      scale:item === text.story[2] ? 36 : 12, zoom:null, rise:null, dense:null, cities:null, rivers:null})
    workspace.current?.focus({preventScroll:true})
    workspace.current?.scrollIntoView({block:'start'})
  }
  return <div className="sc-story">
    <h2 className="sc-lead">{text.lead}</h2>
    <div className="sc-workspace" tabIndex={-1} ref={workspace}>
      <div className="sc-tools">
        <nav aria-label="选择探索方式">
          {(Object.keys(modes) as Mode[]).map((view, i) => <button key={view} aria-label={modes[view]} aria-pressed={mode === view}
            onClick={() => update({view, guess:null})}><span>{i+1}</span>{modes[view]}</button>)}
        </nav>
        <div className="sc-town-list" role="group" aria-label="从四处地方开始">
          <LocateFixed size={15}/>
          {text.cases.map(c => <button key={c.at} aria-pressed={state.at?.id === c.at}
            onClick={() => update({at:c.at, cell:null, guess:null})}>{places.find(p => p.id === c.at)!.name}</button>)}
        </div>
        <div className="sc-scale" role="group" aria-label="方格边长">
          <span>边长</span>
          {[12, 36].map(km => <button key={km} aria-pressed={scale.side === km}
            onClick={() => update({scale:km, guess:null})}>{km} km</button>)}
        </div>
      </div>
      <div className="sc-view" data-compare={compare} data-mode={mode}>
        <BasinMap state={state} classes={classes} update={update}/>
        <div className="sc-panel">
          <Focus state={state} update={update}/>
          {mode === 'terrain' && <Prediction state={state} update={update}/>}
          {mode === 'people' && <Neighbours state={state} update={update}/>}
          {compare && <FindExceptions state={state} classes={classes} update={update}/>}
        </div>
        {!compare && <RowProfile state={state} update={update}/>}
        {compare && <div className="sc-highlight">
          <strong>{number(scale.cells.length)} 格</strong>
          <span>样区包括盆地周围的山地。{state.zoom && '放大后，统计仍按全图计算。'}{state.chosen === null ? '点散点图下的颜色，可在地图上单看一类。'
            : '图中突出显示“' + groups[state.chosen].title + '”的格子。灰淡的点是其他组。'}</span>
        </div>}
      </div>
    </div>
    <article className="sc-article">
      {text.story.map(item => <section key={item.title}>
        <h2>{item.title}</h2>
        {item.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        <button onClick={() => follow(item)}>{item.action}<ArrowUp size={15}/></button>
      </section>)}
      <nav aria-label="延伸探索">
        <a href={base + '#place=sichuan-basin'}>完整地图里的四川盆地<ArrowUpRight size={15}/></a>
        <a href={base + 'explore/population/#step=3&region=sichuan'}>丹巴和成都的人口对照<ArrowUpRight size={15}/></a>
        <a href={base + 'explore/rail/#a=94091&b=113535&layer=1'}>成都平原上的高铁网<ArrowUpRight size={15}/></a>
      </nav>
      <details>
        <summary>图上的数字怎样算？<ChevronDown size={18}/></summary>
        {text.method.map(p => <p key={p}>{p}</p>)}
        <ul>{citations.map(source => <li key={source.url}>
          <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
          {source.license && <> · {source.licenseUrl ? <a target="_blank" rel="noreferrer"
            href={source.licenseUrl}>{source.license}</a> : source.license}</>}
        </li>)}</ul>
        <a download href={riverSource}><Download size={15}/>下载河道数据 · ODbL 1.0</a>
      </details>
    </article>
  </div>
}
