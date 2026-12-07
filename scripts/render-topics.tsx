import {prerender} from 'react-dom/static'
import TopicReader from '../src/components/TopicReader'
import {topics} from '../src/lib/topics'
import type {TopicArticle} from '../src/types'
const noop=()=>{}
export async function renderArticle(id:string,article:TopicArticle){
  const topic=topics.find(item=>item.id===id)!
  const errors: unknown[] = []
  const {prelude} = await prerender(<fieldset disabled className="static-reader">
    <TopicReader topic={topic} initialArticle={article} visible saved={false} onProgress={noop} onBack={noop} onLibrary={noop} onMap={noop} onRead={noop} onSave={noop} onShare={noop}/>
  </fieldset>, {
    // Each topic is written as one static document, including lazy activities.
    progressiveChunkSize: Infinity,
    onError: error => { errors.push(error) },
  })
  if (errors.length) throw new AggregateError(errors, `Could not prerender topic ${id}`)
  return new Response(prelude).text()
}
