import review from '../../public/data/river-names.json' with {type:'json'}

interface RiverName {
  name:string
  original:string
  note?:string
  discard?:string[]
  source:{title:string;url:string}
}
const names=new Map<string,RiverName>(review.flatMap(group=>group.rivers.map(river=>[river.id,{...river,source:group.source}] as const)))
export const riverNameSource=(id:string)=>names.get(id)?.source
export const riverNameNote=(id:string)=>names.get(id)?.note
export function namedRiver<T extends {id:string;name:string;nameEn?:string;aliases?:string[]}>(item:T):T {
  const entry=names.get(item.id)
  if(!entry||item.nameEn!==entry.original)return item
  // Keep the original label searchable, but not a disproven translation.
  const aliases=[entry.name,entry.original,item.name,...item.aliases||[]].filter(name=>!entry.discard?.includes(name))
  return {...item,name:entry.name,aliases:[...new Set(aliases)]}
}
