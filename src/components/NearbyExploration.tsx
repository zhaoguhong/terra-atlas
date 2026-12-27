import {useRef} from 'react'
import {ArrowRight, Compass, Globe2, MapPin, Mountain, RefreshCw, Shuffle, Waves} from 'lucide-react'
import type {Category, Knowledge, View} from '../types'
import {categoryInfo} from '../lib/catalog'
import {stories} from '../explore/stories'

const categories = ['all','mountains','terrain','rivers','lakes','regions','human','population','religion','language'] as const
const markers: Partial<Record<Category, typeof MapPin>> = {mountains:Mountain, terrain:Mountain, rivers:Waves, lakes:Waves, regions:Globe2}

type Props = {
  candidates: Knowledge[]
  suggestions: Knowledge[]
  hasSelection: boolean
  view: View
  category: Category | 'all'
  visibleOnly: boolean
  onView: (view: View) => void
  onCategory: (category: Category | 'all') => void
  onVisibleOnly: (visibleOnly: boolean) => void
  onNext: () => void
  onPick: (card: Knowledge) => void
}

export default function NearbyExploration({
  candidates, suggestions, hasSelection, view, category, visibleOnly,
  onView, onCategory, onVisibleOnly, onNext, onPick,
}: Props) {
  const list = useRef<HTMLDivElement>(null)
  const randomPick = () => {
    if (candidates.length) onPick(candidates[Math.floor(Math.random() * candidates.length)])
  }
  function next() {
    onNext()
    requestAnimationFrame(() => list.current?.firstElementChild?.scrollIntoView({block:'nearest'}))
  }
  return <section className="nearby-exploration" aria-label="附近探索">
    <div className="nearby-controls">
      <div className="discovery-scope" role="group" aria-label="随便看看范围">
        {(['china', 'world'] as const).map(scope =>
          <button key={scope} aria-pressed={view === scope} onClick={() => onView(scope)}>
            {scope === 'china' ? '中国' : '全球'}
          </button>)}
      </div>
      <label title="按地点的参考坐标筛选"><input type="checkbox" checked={visibleOnly}
        onChange={event => onVisibleOnly(event.target.checked)}/>只看图内</label>
    </div>
    <div className="nearby-heading">
      <h2><Compass size={17}/>{hasSelection ? '接着探索' : visibleOnly ? '图内的地点' : '从附近开始'}</h2>
      <button disabled={!candidates.length} aria-label="随机探索一个地方" onClick={randomPick}><Shuffle size={14}/>随机去一处</button>
    </div>
    <div className="suggestions" ref={list}>
      {suggestions.slice(0,3).map(card => {
        const {color, name} = categoryInfo[card.category]
        const Marker = markers[card.category] ?? MapPin
        return <button key={card.id} onClick={() => onPick(card)}>
          <span className="place-marker" style={{color}}><Marker size={17}/></span>
          <span><strong>{card.name}</strong><small>{[name, ...card.tags?.slice(0,2) || []].join(' · ')}</small></span>
          <ArrowRight size={14}/>
        </button>
      })}
    </div>
    {candidates.length ? <div className="discovery-actions">
      <span aria-live="polite">{visibleOnly ? '图内参考点' : view === 'china' ? '中国' : '全球'} · {candidates.length} 处可探索</span>
      <button onClick={next} disabled={candidates.length <= 3}><RefreshCw size={13}/>换一批</button>
    </div> : <div className="nearby-empty" role="status">
      <p>{visibleOnly ? '当前视野里没有符合条件的参考点。' : '这个分类下没有其他地点。'}</p>
      <button onClick={() => {onCategory('all'); onVisibleOnly(false)}}>查看全部分类和范围</button>
    </div>}
    <div className="nearby-footer">
      <details className="nearby-filters"><summary>筛选附近内容 · {category==='all'?'全部':categoryInfo[category].name}</summary>
        <div className="category-filter">{categories.map(key =>
          <button aria-pressed={category===key} key={key} onClick={() => onCategory(key)}>
            {key === 'all' ? '全部' : categoryInfo[key].name}
          </button>)}</div>
      </details>
      <a href={import.meta.env.BASE_URL+'explore/'}>互动地理 · {stories.length} 部 <ArrowRight aria-hidden="true" size={14}/></a>
    </div>
  </section>
}
