import {useLayoutEffect,type RefObject} from 'react'

/** Native lazy loading can still transfer a long gallery on the first screen.
 * Both directories reserve the image boxes in CSS, then observe one viewport. */
export function useNearPreviews(ref:RefObject<HTMLElement|null>,enabled=true,key=''){
  useLayoutEffect(()=>{
    const list=ref.current
    if(!enabled||!list)return
    const images=list.querySelectorAll<HTMLImageElement>('img[data-cover]:not([src])')
    if(!images.length)return
    function load(image:HTMLImageElement){
      image.src=import.meta.env.BASE_URL+image.dataset.cover
      if(image.dataset.alt)image.alt=image.dataset.alt
    }
    if(!('IntersectionObserver' in window)){images.forEach(load);return}
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        observer.unobserve(entry.target)
        load(entry.target as HTMLImageElement)
      }
    },{root:list.closest('.study-library'),rootMargin:'100px 0px'})
    images.forEach(img=>observer.observe(img))
    return ()=>observer.disconnect()
  },[ref,enabled,key])
}
