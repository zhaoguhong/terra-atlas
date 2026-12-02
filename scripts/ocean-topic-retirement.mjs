import assert from 'node:assert/strict'

const retiredId = 'world-ocean-monsoon'
const oceans = sectionId => ({topicId: 'world-oceans', sectionId})
const climate = sectionId => ({topicId: 'map-climate', sectionId})

export function retireOceanTopic(topics, articles) {
  const oldTopic = topics.find(topic => topic.id === retiredId)
  const oldArticle = articles.find(article => article.id === retiredId)
  assert(oldTopic && oldArticle, 'Expected the original ocean and monsoon topic')

  const coast = climate('climate-causes-section-4')
  const peru = oceans('peru-upwelling')
  const antarctic = oceans('southern')
  const monsoon = climate('climate-causes-module-case-indian-monsoon')
  const deccan = climate('climate-causes-module-case-deccan-plateau')
  const atacama = climate('climate-causes-module-case-atacama-desert')
  const gulfStream = climate('climate-causes-module-case-gulf-stream')
  const chapters = {
    introduction: coast,
    questions: coast,
    'section-1': oceans('atlantic'),
    'section-2': peru,
    'section-3': monsoon,
    'section-4': atacama,
    'module-currents': peru,
    'module-coast-land': monsoon,
    'module-circumpolar': antarctic,
    currents: peru,
    'coast-land': monsoon,
    circumpolar: antarctic,
    'case-gulf-stream': gulfStream,
    'case-peru-upwelling': peru,
    'case-indian-monsoon': monsoon,
    'case-atacama-desert': atacama,
    'case-deccan-plateau': deccan,
    'case-southern-ocean': antarctic,
  }
  for (const section of oldArticle.sections) assert(chapters[section.id], 'Missing ocean chapter route ' + section.id)
  for (const id of oldTopic.stops) {
    const route = chapters['case-' + id]
    const article = articles.find(article => article.id === route?.topicId)
    assert(article?.sections.some(section => section.id === route.sectionId && section.caseIds?.includes(id)), 'Missing ocean map case ' + id)
  }

  const aliases = {
    'world-oceans': ['洋流', '秘鲁上升流', '厄尔尼诺', '南极绕极流'],
    'map-climate': ['印度季风', '西高止山', '德干高原'],
  }
  for (const [id, names] of Object.entries(aliases)) {
    const {reading} = topics.find(topic => topic.id === id)
    reading.keywords = [...new Set([...reading.keywords, oldArticle.title, ...names])]
  }
  topics.splice(topics.indexOf(oldTopic), 1)
  articles.splice(articles.indexOf(oldArticle), 1)
  return {[retiredId]: {...coast, chapters}}
}
