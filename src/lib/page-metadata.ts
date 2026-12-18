import {useEffect} from 'react'
import type {Topic} from '../types'
import {homePath, topicPath, topicsPath} from './topic-url'

/** Update document metadata only when the public page changes. Never put a
 * shared map hash, coordinates, or a reader's local progress in a canonical URL. */
export function usePageMetadata(screen: 'library' | 'article' | 'map', reader: Topic | null) {
  useEffect(() => {
    const topic = screen === 'article' ? reader : null
    const path = topic ? topicPath(topic.id) : screen === 'library' ? topicsPath : homePath
    const canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]')
    const url = new URL(path, canonical?.href || location.href).href
    const title = topic ? topic.title+' · 山河图' : screen === 'library' ? '学主题 · 山河图' : '山河图 · Terra Atlas'
    const description = topic?.description || (screen === 'library'
      ? '浏览山河图的地理专题，按地区和分类查找文章、章节与地图案例。'
      : '山河图 Terra Atlas：在地图上自由探索中国与世界的山脉、河流、湖泊、地形与气候，发现山河之间的联系。')
    document.title = title
    if (canonical) canonical.href = url
    document.querySelector('meta[name=description]')?.setAttribute('content', description)
    for (const [key,value] of Object.entries({title, description, url, type:topic?'article':'website'})) {
      document.querySelector('meta[property="og:'+key+'"]')?.setAttribute('content', value)
    }
    let schema = document.querySelector<HTMLScriptElement>('#topic-structured-data')
    if (!topic) { schema?.remove(); return }
    if (!schema) {
      schema = document.createElement('script')
      schema.id = 'topic-structured-data'
      schema.type = 'application/ld+json'
      document.head.append(schema)
    }
    schema.textContent = JSON.stringify({
      '@context':'https://schema.org', '@type':'Article', headline:topic.title, description,
      inLanguage:'zh-CN', mainEntityOfPage:url, dateModified:topic.reading?.updatedAt,
      author:{'@type':'Organization', name:'山河图'},
    })
  }, [screen,reader])
}
