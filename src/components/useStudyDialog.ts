import {useLayoutEffect,useRef} from 'react'

// showModal moves focus synchronously. Wait until the title and close button
// exist, even when the activity itself is still loading inside Suspense.
export function useStudyDialog(open:boolean){
  const ref=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const dialog=ref.current
    if(open&&dialog&&!dialog.open)dialog.showModal()
  },[open])
  return ref
}
