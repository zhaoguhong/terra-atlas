export const normalize = (s: string) => s.toLowerCase().normalize('NFKD')
  .replace(/([a-z])[\u0300-\u036f]+/g,'$1').replace(/[\s\-_'’().,·]/g, '')

type SearchEntry<T> = { value: T; name: string; terms: string[] }
export type SearchIndex<T> = readonly SearchEntry<T>[]

export function createSearchIndex<T>(values: readonly T[], namesFor: (value: T) => readonly (string | undefined)[]): SearchIndex<T> {
  return values.map(value => {
    const names = namesFor(value)
    return {value, name: normalize(names[0] || ''), terms: [...new Set(names.filter((name): name is string => !!name).map(normalize))]}
  })
}

/** Keep source order for ties without sorting thousands of substring hits. */
export function routeSuggestions<T>(index:SearchIndex<T>,query:string,limit=6):T[]{
  const text=normalize(query)
  if(!text||limit<=0)return []
  const exact:T[]=[],alias:T[]=[],prefix:T[]=[],part:T[]=[]
  for(const {name,terms,value} of index){
    if(name===text){
      exact.push(value)
      if(exact.length===limit)break
    }else if(exact.length+alias.length>=limit)continue
    else if(terms.includes(text))alias.push(value)
    else if(prefix.length<limit&&terms.some(term=>term.startsWith(text)))prefix.push(value)
    else if(prefix.length+part.length<limit&&terms.some(term=>term.includes(text)))part.push(value)
  }
  return [...exact,...alias,...prefix,...part].slice(0,limit)
}

export function createFeatureCardIndex<T extends {id: string}>(cards: readonly T[], bindings: Record<string, readonly string[]>): Map<string, T> {
  const index = new Map<string, T>()
  for (const card of cards) for (const id of bindings[card.id] || []) {
    // Shared features keep the first curated card, as in the original catalog.
    if (!index.has(id)) index.set(id, card)
  }
  return index
}

/** Exact place names precede substring matches; curated entries win equal matches. */
export function searchCatalogGroups<C extends {name: string}, G>(query: string, curated: SearchIndex<C>, references: SearchIndex<C>, features: SearchIndex<G>, limit = 10) {
  const q = normalize(query.trim())
  if (!q || limit <= 0) return {named:[],partial:[]}
  const exact:(C|G)[]=[],aliases:(C|G)[]=[],partial:(C|G)[]=[]
  const curatedNames=new Set<string>()
  // Scan a large city or transit index only once. Within each match class
  // keep source priority, then the source's own ordering for homonyms.
  const append=(entry:SearchEntry<C|G>)=>{
    if(entry.name===q)exact.push(entry.value)
    else if(aliases.length<limit&&entry.terms.includes(q))aliases.push(entry.value)
    else if(partial.length<limit&&entry.terms.some(term=>term.includes(q)))partial.push(entry.value)
    else return false
    return true
  }
  for(const entry of curated)if(append(entry))curatedNames.add(entry.value.name)
  for(const entry of features){
    if(exact.length>=limit)break
    append(entry)
  }
  for(const entry of references){
    if(exact.length>=limit)break
    if(!curatedNames.has(entry.value.name))append(entry)
  }
  const named=[...exact,...aliases].slice(0,limit)
  return {named,partial:partial.slice(0,limit-named.length)}
}

export function searchCatalog<C extends {name: string}, G>(query: string, curated: SearchIndex<C>, references: SearchIndex<C>, features: SearchIndex<G>, limit = 10): (C | G)[] {
  const {named,partial}=searchCatalogGroups(query,curated,references,features,limit)
  return [...named,...partial]
}

// A late index may push the chosen item below the result limit. Keep that
// object in the list until the user changes the query, dismisses or chooses.
export function keepSearchChoice<T extends {id:string}>(hits:T[],choice:{item:T;index:number}|null){
  if(!choice)return {results:hits,index:0}
  const found=hits.findIndex(hit=>hit.id===choice.item.id)
  if(found!==-1)return {results:hits,index:found}
  const index=Math.min(choice.index,hits.length)
  return {results:[...hits.slice(0,index),choice.item,...hits.slice(index)],index}
}
