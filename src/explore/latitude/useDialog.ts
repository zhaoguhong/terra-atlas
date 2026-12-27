import {useLayoutEffect, useRef} from 'react'

export function useDialog() {
  const panel = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = panel.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open','')
    return () => {
      if(dialog.open && dialog.close) dialog.close()
    }
  },[])
  return panel
}
