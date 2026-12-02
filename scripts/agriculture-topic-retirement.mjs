import assert from 'node:assert/strict'

const regions='china-regions'
const terrain='world-terrain'
const ecosystems='world-ecosystems'
const cities='china-city-environment'
const north=[regions,'china-north-south-module-north']
const plains=[terrain,'world-plateaus-plains-module-plains']
const pasture=[regions,'china-regions-module-xilingol-pasture']
const irrigation=['drylands','china-dry-water-module-hetao-irrigation']
const diversion=['china-rivers','china-rivers-module-water-transfer']
const forest=[ecosystems,'world-ecosystems-module-forest-coffee']
const foodSupply=[cities,'section-4']
const rice=[regions,'china-regions-module-south']
const blackSoil=[ecosystems,'soil-land-module-case-northeast-blacksoil']

// Suffixes also identify reading links from before the three articles were consolidated.
const chapterTargets={
  'china-agriculture':{
    introduction:[regions,'china-regions-section-2'],
    'section-1':[regions,'china-north-south-section-2'],
    'section-2':blackSoil,
    'section-3':irrigation,
    'section-4':pasture,
    'module-northern-fields':north,
    'module-rice-water':rice,
    'module-oasis-pasture':pasture,
  },
  'world-agriculture-food':{
    introduction:[terrain,'world-plateaus-plains-section-3'],
    'section-1':[terrain,'world-plateaus-plains-section-3'],
    'section-2':plains,
    'section-3':foodSupply,
    'section-4':[ecosystems,'soil-land-section-4'],
    'module-staples':plains,
    'module-land-use':forest,
  },
  'china-food-water-cities':{
    introduction:foodSupply,
    'section-1':foodSupply,
    'section-2':[regions,'china-regions-section-2'],
    'section-3':diversion,
    'section-4':[cities,'module-province-background'],
    'module-food':north,
    'module-water':diversion,
    'module-markets':foodSupply,
  },
}
const caseTargets={
  'northeast-blacksoil':blackSoil,
  'north-china-plain':north,
  'rice-farming':rice,
  'yangtze-middle-lower-plain':rice,
  'hetao-irrigation':irrigation,
  'xilingol-pasture':pasture,
  'great-plains-wheat':plains,
  'mekong-delta-farming':plains,
  pampas:plains,
  'kafa-coffee':forest,
  'china-grain':north,
  'northeast-china-plain':north,
  'south-north-water':diversion,
  'yangtze-delta':['landform-landscapes','rivers'],
  'pearl-delta':[cities,'module-province-background'],
  'hong-kong':['china-provinces','province-hong-kong'],
  macao:['china-provinces','province-macao'],
}
const destination=([topicId,sectionId])=>({topicId,sectionId})
function route(target){
  const entry=destination(target)
  return {...entry,chapters:{introduction:entry,questions:entry}}
}

export function retireAgricultureTopic(topics,articles){
  const oldId='agriculture-food'
  const topicIndex=topics.findIndex(topic=>topic.id===oldId)
  const articleIndex=articles.findIndex(article=>article.id===oldId)
  assert(topicIndex>=0&&articleIndex>=0,'Agriculture revision requires the original topic and article')
  const oldArticle=articles[articleIndex]
  const redirects={[oldId]:route(chapterTargets['china-agriculture'].introduction)}
  for(const part of oldArticle.parts){
    const targets=chapterTargets[part.id]
    const partRoute=route(targets.introduction)
    redirects[part.id]=partRoute
    for(const section of oldArticle.sections.filter(section=>section.partId===part.id)){
      const suffix=section.id===part.sectionId?'introduction':section.id.slice(part.id.length+1)
      assert(targets[suffix],'Missing agriculture chapter destination '+section.id)
      const next=destination(targets[suffix])
      redirects[oldId].chapters[section.id]=next
      partRoute.chapters[section.id]=next
      partRoute.chapters[suffix]=next
      for(const caseId of section.caseIds||[]){
        const caseRoute=destination(caseTargets[caseId])
        redirects[oldId].chapters['case-'+caseId]=caseRoute
        partRoute.chapters['case-'+caseId]=caseRoute
      }
    }
  }
  // An old name entered into the catalogue should still find the most relevant reading.
  for(const [id,term] of [[regions,'农业与粮食系统'],[regions,'中国农业与牧业'],[terrain,'世界农业与粮食联系'],[cities,'粮食、水与城市一起看']]){
    topics.find(topic=>topic.id===id).reading.keywords.push(term)
  }
  topics.splice(topicIndex,1)
  articles.splice(articleIndex,1)
  return redirects
}
