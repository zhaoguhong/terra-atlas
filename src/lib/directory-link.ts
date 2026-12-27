import type {TopicScope,TopicGroup} from '../types'

type Filters={scope:TopicScope;group:TopicGroup|'all';onlyActivities:boolean;query:string}

// Keep a shared search in the fragment, local to the browser. Ordinary typing
// only updates the current tab's history state.
export function filterHash({scope,group,onlyActivities,query}:Filters) {
  const params=new URLSearchParams()
  if(scope!=='all')params.set('scope',scope)
  if(group!=='all')params.set('group',group)
  if(onlyActivities)params.set('activities','1')
  if(query.trim())params.set('q',query.trim().slice(0,256))
  const hash=params.toString()
  return hash?'#'+hash:''
}

export function readFilters(hash:string,groups:{id:TopicGroup}[]):Filters{
  const params=new URLSearchParams(hash.replace(/^#/,''))
  const scope=params.get('scope')
  return {
    scope:scope==='china'||scope==='world'?scope:'all',
    group:groups.find(g=>g.id===params.get('group'))?.id??'all',
    onlyActivities:params.get('activities')==='1',
    query:(params.get('q')||'').slice(0,256)
  }
}
