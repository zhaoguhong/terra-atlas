import {majorLanguages,type LanguageAreaMeta} from './map-presentation.ts'
import type {GeoProperties} from '../types'

export type LanguageRow=Pick<LanguageAreaMeta['languages'][number],'id'|'name'|'nameEn'|'familyId'>

// Both the 2007 areas and Glottolog points already carry the same reviewed
// names and family codes. Do not populate an area filter from points.
export function languageRows(features:GeoProperties[]):LanguageRow[]|null{
  const rows:LanguageRow[]=[]
  for(const p of features){
    if(p.id.startsWith('language-area-')&&typeof p.glottocode==='string'&&typeof p.familyId==='string'){
      rows.push({id:p.glottocode,name:p.name,nameEn:p.nameEn,familyId:p.familyId})
    }
  }
  return rows.length?rows:null
}

export function languageKey(text:string){
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ')
}

export function filterableLanguages(rows:LanguageRow[],family:string){
  const scope=family==='all'?rows:rows.filter(r=>r.familyId===family)
  const ids=new Set(scope.map(r=>r.id))
  const groups=majorLanguages.filter(g=>g.areaMembers.some(id=>ids.has(id)))
    .map(g=>({id:g.id,name:g.name+'（合并显示）',nameEn:g.id}))
  return [...groups,...scope].map(({id,name,nameEn})=>({
    id,name,key:languageKey(name+' '+nameEn+' '+id),
  }))
}
