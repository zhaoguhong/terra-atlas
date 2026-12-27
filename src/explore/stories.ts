import records from '../../data/reading/explore/stories.json'
import links from '../../data/reading/explore/reading-links.json'

export const stories = records
export type Story = typeof stories[number]
export function storyPath(id: string,hash?:string) {
  const base = import.meta.env.BASE_URL
  return base + 'explore/' + id + '/'+(hash?'#'+hash:'')
}
// Additional links preserve the referring chapter, even in a new tab.
// Only registered combinations may set a reading destination.
export function chapterStories(topic:string,chapter:string){
  return links.filter(link=>link.topic===topic&&link.chapter===chapter).map(link=>({
    story:stories.find(s=>s.id===link.story)!,
    href:storyPath(link.story)+'?from='+link.topic+'.'+link.chapter+'#'+link.hash,
    label:link.label,
  }))
}
export function readingOrigin(id:string,search:string){
  const from=new URLSearchParams(search).get('from')
  const link=links.find(s=>s.story===id&&s.topic+'.'+s.chapter===from)
  return link&&{href:import.meta.env.BASE_URL+'topics/'+link.topic.replace(/^map-/,'')+'/#'+link.chapter,label:link.label}
}

export const storyReading = (story: Story) =>
  import.meta.env.BASE_URL + 'topics/' + story.topic.replace(/^map-/, '') + '/#' + story.chapter
