import assert from 'node:assert/strict'
import china from '../data/reading/china-river-cards.mjs'
import world from '../data/reading/world-river-cards.mjs'
import lakes from '../data/reading/lake-cards.mjs'
import mountains from '../data/reading/mountain-cards.mjs'
import groups from '../data/reading/natural-cases.mjs'

export const naturalCards = [...china, ...world, ...lakes, ...mountains]
export const naturalInputs = [
  'scripts/add-natural-cases.mjs', 'data/reading/place-card.mjs', 'data/reading/natural-cases.mjs',
  'data/reading/china-river-cards.mjs', 'data/reading/world-river-cards.mjs',
  'data/reading/lake-cards.mjs', 'data/reading/mountain-cards.mjs',
]
export const naturalRevision = {
  version: 'natural-cases-2026-12-12', reviewedAt: '2026-12-12',
  placeIds: naturalCards.map(item => item.id),
  geometrySources: ['rivers', 'lakes', 'regions'].map(name => 'public/data/' + name + '.geojson'),
  processing: '原创中文讲解与问题按 CC BY 4.0 发布。所引资料仅用于核实事实，原文权利归各自作者。定位点取自 Natural Earth 河线顶点或水面与山地参考面内点，底图版本与公共领域声明见地理数据来源清单。辽河旧道与现河口不符，只保留上游定位点。山地面仅作概化标注参考。',
}

export function installNaturalCards(knowledge, bindings) {
  for (const {featureIds, ...card} of naturalCards) {
    const index = knowledge.findIndex(item => item.id === card.id)
    if (index === -1) knowledge.push(card)
    else knowledge[index] = card
    bindings[card.id] = featureIds
  }
}

// Add the allowed geography before validating edited text. A missing, moved or
// extra ID in a chapter still fails the same editorial identity checks.
export function addNaturalCases(topics, articles, byId) {
  const assigned = new Set()
  for (const [topicId, partId, after, key, title, ids] of groups) {
    const topic = topics.find(t => t.id === topicId)
    const article = articles.find(a => a.id === topicId)
    const index = topic.modules.findIndex(item => item.id === partId + '-' + after)
    assert(index >= 0, 'Missing case group ' + after)
    const anchor = topic.modules[index]
    topic.modules.splice(index + 1, 0, {id: partId + '-' + key, title, stops: ids, partTitle: anchor.partTitle})
    topic.stops.push(...ids)
    article.sections.push({id: partId + '-module-' + key, partId, caseIds: ids})
    for (const id of ids) {
      assert(!assigned.has(id), 'Duplicate natural case ' + id)
      assigned.add(id)
      const card = byId.get(id)
      topic.reading.keywords.push(card.name)
      for (const source of card.sources) {
        if (!article.sources.some(item => item.url === source.url)) article.sources.push(source)
      }
    }
    topic.reading.keywords = [...new Set(topic.reading.keywords)]
  }
  assert.deepEqual(assigned, new Set(naturalRevision.placeIds))
}
