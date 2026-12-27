import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createServer} from 'vite'

// Vite's SSR loader uses exactly the same article renderer and assets as the app.
// No second copy of the prose or separate editorial template is maintained.
const outputRoot=process.argv[2]||'dist'
// Serve the static text and map shell without queuing render-blocking CSS
// behind every module preload. Keep Vite's original stylesheet cascade.
const generated=await readFile(resolve(outputRoot,'index.html'),'utf8')
const styles=/^[ \t]*<link rel="stylesheet"[^>]+>\r?\n/gm
function cssFirst(html) {
  const styleTags=html.match(styles)
  if(!styleTags?.length||!html.includes('<script type="module"'))throw Error('Missing Vite entry assets')
  return html.replace(styles,'').replace(/^[ \t]*<script type="module"/m, tag=>styleTags.join('')+tag)
}
const template=cssFirst(generated)
const base=template.match(/src="([^"]*)assets\/[^"/]+\.js"/)?.[1]||'/'
// Only standalone articles need the reader immediately. Follow its static
// dependencies, not optional activities, embedded maps or other lazy chunks.
const manifestPath=resolve(outputRoot,'.reader-assets.json')
const manifest=JSON.parse(await readFile(manifestPath,'utf8'))
await unlink(manifestPath)
function preload(root,html) {
  const links=new Set()
  const visited=new Set()
  function visit(key) {
    if(visited.has(key))return
    visited.add(key)
    const chunk=manifest[key]
    if(!chunk)throw new Error('Missing app entry '+key)
    if(!html.includes('"'+base+chunk.file+'"'))links.add(`<link rel="modulepreload" crossorigin href="${base}${chunk.file}">`)
    for(const css of chunk.css||[]){
      if(!html.includes('"'+base+css+'"'))links.add(`<link rel="preload" as="style" crossorigin href="${base}${css}">`)
    }
    for(const dependency of chunk.imports||[])visit(dependency)
  }
  visit(root)
  return links
}
const readerLinks=preload('src/components/TopicReader.tsx',template)
const libraryLinks=preload('src/components/TopicLibrary.tsx',template)
// A slow or failed application must not leave the static figures empty.
// The regular reader chooses the source in React when the viewport gets near.
function staticFigures(){
  window.addEventListener('load',()=>{
    const article=document.querySelector('.static-reader')
    if(!article)return
    const show=image=>{
      const small=image.parentElement.querySelector('[data-preview]')
      if(small){
        small.srcset=small.dataset.preview
        image.addEventListener('error',()=>small.remove(),{once:true})
      }
      image.src=image.dataset.figure
    }
    const images=article.querySelectorAll('img[data-figure]')
    if(!('IntersectionObserver' in window)){images.forEach(show);return}
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        observer.unobserve(entry.target)
        if(entry.target.isConnected)show(entry.target)
      }
    },{root:article.querySelector('.reading-body'),rootMargin:'480px 0px'})
    images.forEach(image=>observer.observe(image))
    const cleanup=new MutationObserver(()=>{
      if(!article.isConnected){observer.disconnect();cleanup.disconnect()}
    })
    cleanup.observe(article.parentNode,{childList:true})
  },{once:true})
}
// The SSR loader has a different dependency graph. Sharing the dev server's
// cache invalidates lazy browser modules (e.g. PMTiles) during a local build.
const server=await createServer({base,cacheDir:'node_modules/.vite-topic-pages',server:{middlewareMode:true,watch:null,hmr:false,ws:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'})
try {
  const {renderArticle,renderGallery}=await server.ssrLoadModule('/scripts/render-topics.tsx')
  const topics=JSON.parse(await readFile('src/data/topics.json','utf8'))
  const canonicalTag = /(<link rel="canonical" href=")([^"]+)/
  const origin = process.env.SITE_ORIGIN || template.match(canonicalTag)[2]
  const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))
  const path=topic=>base+'topics/'+topic.id.replace(/^map-/,'')+'/'
  const absolute=value=>new URL(value,origin).href
  const withCanonical = route => template.replace(canonicalTag, (_, prefix) => prefix + escape(absolute(route)))
  const links=`<nav class="static-navigation"><a href="${base}">山河图首页</a><a href="${base}topics/">学主题</a></nav>`
  const stories=JSON.parse(await readFile('data/reading/explore/stories.json','utf8'))
  const explore=base+'explore/'
  const storyLinks=(active)=>`<ul>${stories.filter(s=>s!==active).map(s=>`<li><a href="${explore}${s.id}/">${escape(s.title)}</a><p>${escape(s.description)}</p></li>`).join('')}</ul>`
  const urls=[base,base+'topics/',base+'routes/',base+'routes/qinling/']
  const paths=topics.filter(t=>t.reading).map(path)
  if(new Set(paths).size!==paths.length)throw new Error('Duplicate topic URL')
  async function page(route,title,description,body,article){
    const schema=article?{'@context':'https://schema.org','@type':'Article',headline:article.title,description,inLanguage:'zh-CN',dateModified:article.updatedAt,mainEntityOfPage:absolute(route),author:{'@type':'Organization',name:'山河图'}}:null
    let html=withCanonical(route).replace(/<title>.*?<\/title>/,`<title>${escape(title)} · 山河图</title>`).replace(/(<meta name="description" content=")[^"]*/,`$1${escape(description)}`)
    const content=article?`<div class="static-study">${links}${body}</div>`:links+body
    html=html.replace('</head>',()=>`${schema?`<script id="topic-structured-data" type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>`:''}</head>`).replace('<div id="root"></div>',()=>`<div id="root">${content}</div>`)
    // Reuse this response for the first interactive render; no duplicate JSON request.
    if(article)html=html.replace('</body>',()=>`<script id="initial-article" type="application/json">${JSON.stringify(article).replace(/</g,'\\u003c')}</script><script>(${staticFigures})()</script></body>`)
    const resources=article?readerLinks:libraryLinks
    html=html.replace('</head>',()=>[...resources,'</head>'].join('\n'))
    if(article)html=cssFirst(html.replaceAll('rel="preload" as="style"','rel="stylesheet"')
      .replace('</head>','<noscript><style>.static-reader img[data-figure]{display:none}</style></noscript></head>'))
    const output=resolve(outputRoot,route.slice(base.length),'index.html')
    await mkdir(resolve(output,'..'),{recursive:true});await writeFile(output,html)
  }
  for(const topic of topics){
    if(!topic.reading)continue
    const article=JSON.parse(await readFile(`public/reading/topics/${topic.id}.json`,'utf8'))
    await page(path(topic),topic.title,topic.description,await renderArticle(topic.id,article),article);urls.push(path(topic))
  }
  const storyTemplate=cssFirst(await readFile(resolve(outputRoot,'explore/index.html'),'utf8'))
  for(const story of [null,...stories]){
    const route=story?explore+story.id+'/':explore
    const title=story?.title||'互动地理'
    const description=story?.description||'沿秦岭看地势，顺长江追踪水路，用地球仪和卫星影像比较不同地方。'
    const related=story&&topics.find(t=>t.id===story.topic)
    const entry=story?'src/explore/'+story.id.split('-').map(part=>part[0].toUpperCase()+part.slice(1)).join('')+'.tsx':'src/explore/gallery/index.tsx'
    const resources=preload(entry,storyTemplate)
    const reading=related?`<a href="${path(related)}#${story.chapter}">阅读《${escape(related.title)}》</a>`:''
    const body=story
      ?`<main class="story-static"><h1>${escape(title)}</h1><p>${escape(description)}</p>${reading}<noscript><p>互动演示需要启用 JavaScript，也可以直接阅读图文专题。</p></noscript><h2>其他互动探索</h2>${storyLinks(story)}<a href="${explore}">全部互动</a></main>`
      :`<header class="story-bar"><a class="story-back" href="${base}topics/">← 学主题</a><h1>${escape(title)}</h1><a href="${base}">山河图首页</a></header><main class="story-main">${await renderGallery()}</main>`
    let html=storyTemplate.replace(/<title>.*?<\/title>/,`<title>${escape(title)} · 山河图</title>`)
      .replace(/(<meta name="description" content=")[^"]*/,`$1${escape(description)}`)
      .replace('</head>',()=>[`<link rel="canonical" href="${escape(absolute(route))}" />`,...resources,'</head>'].join('\n'))
      .replace('<div id="root"></div>',()=>`<div id="root">${story?links:''}${body}</div>`)
    if(!story)html=cssFirst(html.replaceAll('rel="preload" as="style"','rel="stylesheet"')).replace('</head>','<noscript><style>img[data-cover]:not([src]){display:none}</style></noscript></head>')
    const output=resolve(outputRoot,route.slice(base.length),'index.html')
    await mkdir(resolve(output,'..'),{recursive:true});await writeFile(output,html)
    urls.push(route)
  }
  // Static hosts need a real file at old reading URLs. The app resolves the
  // fragment to its exact new chapter; the link also works without JavaScript.
  const redirects=JSON.parse(await readFile('src/data/topic-redirects.json','utf8'))
  for(const [id,entry] of Object.entries(redirects)){
    if(topics.some(topic=>topic.id===id))continue
    const target=topics.find(topic=>topic.id===entry.topicId)
    const href=path(target)+'#'+entry.sectionId
    const html=withCanonical(path(target)).replace('<div id="root"></div>',
      `<div id="root"><main><a href="${escape(href)}">继续阅读《${escape(target.title)}》</a></main></div>`)
    const directory=resolve(outputRoot,'topics',id)
    await mkdir(directory,{recursive:true})
    await writeFile(resolve(directory,'index.html'),html)
  }
  await page(base+'topics/','学主题','从山川的形态，到气候与生活。沿着图文认识一个主题，再到地图中寻找它的位置。',`<main class="static-directory"><h1>学主题</h1><h2>互动探索</h2>${storyLinks()}<h2>全部专题</h2><ul>${topics.filter(t=>t.reading).map(t=>`<li><a href="${path(t)}">${escape(t.title)}</a><p>${escape(t.description)}</p></li>`).join('')}</ul></main>`)
  // Expose the directory even when JavaScript is unavailable on the map homepage.
  await writeFile(resolve(outputRoot,'index.html'),withCanonical(base).replace('<div id="root"></div>',`<div id="root">${links}</div>`))
  await writeFile(resolve(outputRoot,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url=>`<url><loc>${absolute(url)}</loc></url>`).join('')}</urlset>`)
  await writeFile(resolve(outputRoot,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${absolute(base+'sitemap.xml')}\n`)
  console.log(`Generated ${topics.length} articles, ${stories.length} interactive works and their directories with complete HTML, metadata and sitemap`)
} finally {await server.close()}
