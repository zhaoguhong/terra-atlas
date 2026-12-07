import review from '../../public/data/river-names.json' with {type:'json'}

const names=new Map(review.flatMap(group=>group.rivers.map(river=>[river.id,{...river,source:group.source}] as const)))
export const riverNameSource=(id:string)=>names.get(id)?.source
export function namedRiver<T extends {id:string;name:string;nameEn?:string;aliases?:string[]}>(item:T):T {
  const entry=names.get(item.id)
  if(!entry||item.nameEn!==entry.original)return item
  return {...item,name:entry.name,aliases:[...new Set([entry.name,item.name,...item.aliases||[]])]}
}
