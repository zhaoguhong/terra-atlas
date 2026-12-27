import type {Category,Knowledge,PlaceNotes} from '../types'

export type PlaceGroup=Record<string,PlaceNotes>
const groups=new Map<Category,Promise<PlaceGroup>>()

// Start the panel and its text together. Both the card and the review
// exercise share the same promise for a category, including during rendering.
export function loadPlaceGroup(card:Knowledge){
  if('sources' in card)return
  const category=card.category
  let group=groups.get(category)
  if(!group){
    group=import(`../data/place-notes/places-${category}.json`,{with:{type:'json'}}).then(module=>module.default)
    // The user might close the panel before its component has mounted.
    // React still receives the rejected promise if the panel is visible.
    group.catch(()=>{})
    groups.set(category,group)
  }
  return group
}
