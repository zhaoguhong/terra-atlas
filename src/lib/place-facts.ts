import facts from '../data/place-facts.json' with {type:'json'}
import type {Knowledge,PlaceFacts} from '../types'

export function withPlaceFacts(card:Knowledge):Knowledge & PlaceFacts {
  if('facts' in card)return card
  const entry=(facts as Record<string,PlaceFacts>)[card.id]
  if(!entry)throw new Error('缺少地点资料 '+card.id)
  return {...card,...entry}
}
