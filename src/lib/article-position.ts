import type {ReadingProgress} from '../types'

const inset=18
const fraction=(n:number)=>Math.max(0,Math.min(1,n))
export const chapterTop=(panel:HTMLElement,node:HTMLElement)=>
  node.getBoundingClientRect().top-panel.getBoundingClientRect().top+panel.scrollTop
export const chapterNodes=(panel:HTMLElement)=>Array.from(panel.querySelectorAll<HTMLElement>('[data-reading-section]'))
const anchors=(node:HTMLElement)=>Array.from(node.querySelectorAll<HTMLElement>('[data-reading-anchor]'))

/** Only inspect the visible chapter on a scroll frame. A long article can have
 * dozens of sections and hundreds of paragraph, figure and case anchors. */
export function positionAt(panel:HTMLElement,blocks:HTMLElement[]):ReadingProgress|undefined{
  const edge=panel.getBoundingClientRect().top+inset
  let lo=0,hi=blocks.length
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(blocks[mid].getBoundingClientRect().top<=edge+1)lo=mid+1
    else hi=mid
  }
  const block=blocks[Math.max(0,lo-1)]
  if(!block?.offsetHeight)return
  const items=anchors(block)
  let target:HTMLElement|undefined
  if(block.dataset.readingSection==='sources'){
    // Source rows are a vertical list. Locate one citation in long lists
    // without measuring every preceding link on each scroll event.
    let from=0,to=items.length
    while(from<to){
      const middle=(from+to)>>1
      // WebKit rounds scrollTop to whole CSS pixels. Allow the same
      // single pixel as chapter detection, so re-sharing never walks upward.
      if(items[middle].getBoundingClientRect().bottom<=edge+1)from=middle+1
      else to=middle
    }
    if(items[from]&&items[from].getBoundingClientRect().top<=edge+48)target=items[from]
  }else target=items.find(item=>{
    const rect=item.getBoundingClientRect()
    return edge>=rect.top-48&&edge<rect.bottom
  })
  const rect=target?.getBoundingClientRect()
  const anchor=target&&rect?.height?{
    id:target.dataset.readingAnchor!,offset:fraction((edge-rect.top)/rect.height),
    ...(rect.top>edge?{gap:rect.top-edge}:{}),
  }:undefined
  return {
    sectionId:block.dataset.readingSection!,...(anchor?{anchor}:{}),updatedAt:Date.now(),
    ...(blocks.at(-1)?.querySelector('details[open]')&&blocks.at(-1)?.dataset.readingSection==='sources'?{sourcesOpen:true}:{}),
    offset:fraction((edge-block.getBoundingClientRect().top)/block.offsetHeight),
  }
}

export function linkPosition(panel:HTMLElement,link:HTMLElement):ReadingProgress|undefined{
  const section=link.closest<HTMLElement>('[data-reading-section]')
  if(!panel.clientHeight||!section?.offsetHeight||!link.dataset.readingAnchor)return
  const top=panel.getBoundingClientRect().top
  return {
    sectionId:section.dataset.readingSection!,updatedAt:Date.now(),
    ...(panel.querySelector('.article-sources details[open]')?{sourcesOpen:true}:{}),
    offset:fraction((top+inset-section.getBoundingClientRect().top)/section.offsetHeight),
    anchor:{id:link.dataset.readingAnchor,offset:0,viewport:fraction((link.getBoundingClientRect().top-top)/panel.clientHeight)},
  }
}

export function scrollFor(panel:HTMLElement,blocks:HTMLElement[],progress:ReadingProgress):number{
  const element=blocks.find(b=>b.dataset.readingSection===progress.sectionId)
  if(!element)return 0
  const {anchor}=progress
  const target=anchor&&anchors(element).find(item=>item.dataset.readingAnchor===anchor.id)
  if(!target)return chapterTop(panel,element)+progress.offset*element.offsetHeight-inset
  const top=chapterTop(panel,target)
  if(anchor.viewport!==undefined){
    const room=Math.max(0,panel.clientHeight-target.offsetHeight)
    return top-Math.min(room,anchor.viewport*panel.clientHeight)
  }
  return top+anchor.offset*target.getBoundingClientRect().height-(anchor.gap||0)-inset
}
