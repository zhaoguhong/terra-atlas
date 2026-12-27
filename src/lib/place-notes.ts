import type {Knowledge,PlaceCard} from '../types'
import type {PlaceGroup} from './place-groups'
import {withPlaceFacts} from './place-facts.ts'

// Both the card and the recall exercise read the same deferred text.
export function withPlaceNotes(card: Knowledge, notes?: PlaceGroup): PlaceCard {
  if ('sources' in card) return card
  const entry = notes?.[card.id]
  if (!entry) throw new Error('缺少地点讲解 '+card.id)
  return {...withPlaceFacts(card), ...entry}
}
