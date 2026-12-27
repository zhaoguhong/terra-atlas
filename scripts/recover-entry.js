// Installed ahead of module preloads, including on pages whose entry script
// may never run. WebKit can retain a failed module even across a full reload.
;(() => {
  const failed = new Set()
  async function retry(button) {
    if (button.disabled) return
    button.disabled = true
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4000)
    try {
      await Promise.allSettled([...failed].map(async url => {
        const response = await fetch(url, {cache:'reload', signal:controller.signal})
        if (response.ok) await response.arrayBuffer()
      }))
    } finally {
      clearTimeout(timer)
      button.disabled = false
      location.reload()
    }
  }
  function offerReload() {
    const host = document.querySelector('.static-navigation, .story-bar') || document.querySelector('#root:empty')
    if (!host || host.querySelector('[data-reload]')) return
    const button = document.createElement('button')
    button.textContent = '页面功能未加载，点此刷新'
    button.dataset.reload = ''
    host.append(button)
  }
  addEventListener('error', event => {
    const tag = event.target
    const script = tag instanceof HTMLScriptElement && tag.type === 'module'
    if (!script && !(tag instanceof HTMLLinkElement && ['modulepreload','stylesheet','preload'].includes(tag.rel))) return
    const url = new URL(script ? tag.src : tag.href, location.href)
    if (url.origin !== location.origin || !/\.(js|css)$/.test(url.pathname)) return
    failed.add(url.href)
    if (script) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',offerReload,{once:true})
      else offerReload()
    }
  },true)
  document.addEventListener('click',event => {
    if (event.target instanceof HTMLButtonElement && event.target.hasAttribute('data-reload')) {
      event.preventDefault()
      retry(event.target)
    }
  },true)
})()
