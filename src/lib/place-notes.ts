import notes from '../data/place-notes.json'
import type {Knowledge} from '../types'

// Both the card and the recall exercise read the same deferred text.
export function withPlaceNotes(card: Knowledge): Knowledge {
  const entry = (notes as Record<string, Pick<Knowledge, 'sections' | 'questions'>>)[card.id]
  return entry ? {...card, ...entry} : card
}
