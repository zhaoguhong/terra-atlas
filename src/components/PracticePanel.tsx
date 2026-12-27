import {use} from 'react'
import {ArrowRight, X} from 'lucide-react'
import {withPlaceNotes} from '../lib/place-notes'
import type {PlaceGroup} from '../lib/place-groups'
import type {Knowledge} from '../types'

type Props = {
  card: Knowledge
  group: Promise<PlaceGroup>|undefined
  current: number
  count: number
  revealed: boolean
  onReveal: () => void
  onClose: () => void
  onNext: () => void
}

export default function PracticePanel({card, group, current, count, revealed, onReveal, onClose, onNext}: Props) {
  const {name, questions, sections, formation} = withPlaceNotes(card,group&&use(group))
  return <aside className="practice-panel panel" aria-label="探索回顾">
    <div className="knowledge-top">
      <span>回顾 {current} / {count}</span>
      <button className="icon-button" aria-label="退出回顾" onClick={onClose}><X size={17}/></button>
    </div>
    <div>
      <h2>{name}</h2>
      <p>{questions?.[0] || '它在哪里？它与周围地形、气候或人的生活有什么联系？'}</p>
      {revealed && <p className="practice-answer">{sections?.[0]?.body || formation}</p>}
      <button className="secondary-button" onClick={onReveal}>展开解释并在地图上看</button>
      <button className="text-button" onClick={onNext}>{current < count ? '下一处' : '完成回顾'}<ArrowRight size={14}/></button>
    </div>
  </aside>
}
