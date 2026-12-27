// This is also the source used by the original transport and trade article.
export const beringArticleSource = {
  title: 'NASA · Ice and Clouds in the Bering Strait',
  url: 'https://science.nasa.gov/earth/earth-observatory/ice-and-clouds-in-the-bering-strait-42464/'
}

// The SeaVoX water-body division and the university's mooring survey
// describe different scales. Keep the position and the depth tied to A2-09.
export function beringStraitCard(reference) {
  return {
    id: 'bering-strait',
    name: '白令海峡：连接两洋与两洲',
    englishName: 'Bering Strait',
    aliases: ['白令'],
    category: 'regions',
    region: 'world',
    coordinates: reference.center,
    summary: '亚洲和北美洲的大陆海岸在这里相距八十多公里。白令海峡把两岸隔开，海水却能穿过这道窄口，从太平洋流进北冰洋。上一次冰期，海面降得比海峡的底还低，两洲曾在这里连成一片。',
    location: '西岸是俄罗斯的楚科奇半岛，东岸是美国阿拉斯加的苏厄德半岛。海峡南接白令海，北通楚科奇海。大、小迪奥米德岛把中间的海面分成东西两条主水道。',
    formation: '白令海峡横跨一片宽阔的大陆架，水深大约 50 米。冰期里，降在陆地上的积雪年复一年压成冰，大量水留在冰盖里，海面随之下降。冰盖消融后，海水重新漫过大陆架，淹没了两洲之间的低地。',
    connections: [
      '大、小迪奥米德岛只隔约 4 公里，国际日期变更线却从中间穿过。隔海相望时，西边的大岛往往已经是东边小岛的明天。',
      '太平洋一侧的海面通常略高，海水总体向北流。强风有时会让水流短暂地掉转方向。',
      '北上的海水把热量和营养盐带进楚科奇海，影响海冰消融和浮游生物的生长。'
    ],
    relatedIds: ['pacific-ocean', 'arctic-ocean', 'usa', 'russia'],
    facts: [
      {label: '相邻海域', value: '南侧白令海，北侧楚科奇海'},
      {label: '两座岛的间距', value: '约 4 千米'},
      {label: '东水道 A2-09 站水深', value: reference.station.depthMeters + ' 米'}
    ],
    sources: [
      {title: '英国海洋数据中心 · SeaVoX v19 水域分区（2023，CC BY 4.0）', url: reference.homepage},
      {title: 'Marine Regions · 白令海峡水域记录 24122', url: reference.gazetteer},
      {title: '华盛顿大学 · 2010 年白令海峡航次报告与 A2-09 站位表', url: reference.station.source},
      {title: 'NOAA · 白令海峡东水道的宽度、水深与海流', url: 'https://www.fisheries.noaa.gov/feature-story/strait-connecting-pacific-and-arctic-oceans-larger-previously-measured'},
      {title: 'Woodgate 等 · 太平洋通往北冰洋的水道', url: 'https://www.pmel.noaa.gov/rusalca/sites/default/files/atoms/files/THE_PACIFIC_GATEWAY_TO_THE_ARCTIC.pdf'},
      {title: '美国国家公园管理局 · 冰期的白令陆桥', url: 'https://www.nps.gov/subjects/beringia/about.htm'},
      {title: 'NASA · 迪奥米德群岛与国际日期变更线', url: 'https://science.nasa.gov/earth/earth-observatory/yesterday-and-tomorrow-islands-91638/'},
      beringArticleSource
    ],
    geometryNote: reference.geometryNote,
    sections: [
      {
        title: '冰期露出了多大一片陆地',
        body: '末次盛冰期，全球海面比今天低了一百多米。今天海峡下方的浅海底露了出来，南边的白令海和北边的楚科奇海也有大片海床露出水面。这片南北绵延上千公里的陆地长着草、莎草和矮灌木。猛犸象和其他动物可以在这里觅食、迁徙，早期人群也曾在这里生活。今天留在水面上的迪奥米德群岛，当时只是陆地上的高处。'
      },
      {
        title: '海水怎样穿过两条水道',
        body: '要知道每天有多少水流向北冰洋，光量两岸之间的距离还不够。岛屿占去了一部分宽度，水下还有深浅不同的沟槽和浅滩。研究人员在海底固定仪器，连续记录不同深度的流速和方向。东水道的 A2-09 站水深 57 米，旁边的 A2W-09 站水深 54 米。把各处水流的速度和它们穿过的断面面积合起来，才能估算整条水道的流量。'
      }
    ],
    questions: [
      '末次盛冰期的海面比今天低一百多米，为什么露出的陆地会远远超出今天海峡的两岸？',
      '如果两条水道一样宽，流过的水量就一定相同吗？还需要量什么？'
    ],
    tags: ['海陆变化', '洋区联系', '北极'],
    mediaIds: ['bering-ice']
  }
}
