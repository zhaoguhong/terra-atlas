import {seaSources, shortSource} from './china-near-seas-sources.mjs'

const depthSource = shortSource(seaSources.bulletin)
export const chinaSeasArticle = {
  id: 'china-near-seas', title: '中国近海、海峡与岛屿', presentation: 'essay', updatedAt: '2026-12-01',
  introduction: '黄河、长江和珠江都向海里送水，河口外的海却各有模样。黄河流进被两座半岛环抱的渤海，长江口外是东海宽广的大陆架，珠江的几条水道则分别通向南海。把陆上的河流向海上多追一程，就能把近海、海峡和岛屿放回同一张地图。',
  sections: [
    {id:'four-seas',title:'从渤海到南海，海底怎样变深',caseIds:['bohai-sea','yellow-sea','east-china-sea','south-china-sea'],
      paragraphs:[
        '中国大陆东侧和东南侧的海水向太平洋敞开。从北向南，渤海藏在辽东半岛和山东半岛之间，黄海位于中国大陆与朝鲜半岛之间。到了长江口，海岸转向西南，外面是东海。再往南，珠江口和海南岛面向南海，海面一直伸向中南半岛和东南亚的岛屿。',
        '海岸以下，陆地常会以缓坡向水下延伸很远，形成大陆架。渤海和黄海都是陆架浅海。东海也有很宽的陆架，靠近琉球群岛的一侧却有深得多的冲绳海槽。南海四周的浅海向中央海盆倾斜，海盆里大片平坦海底上方的水柱厚达四五千米。',
        '把整片海摊开来平均，浅海底占多大面积、深海槽或海盆占多大面积，都会影响结果。因此，图中的东海平均水深远大于黄海，长江口外仍有大片浅水。南海的平均值最高，走进海南岛的海湾，同样会遇到滩地和浅水。'
      ], mediaIds:['china-near-seas-map'], mediaAfterParagraph:{'china-near-seas-map':0},
      visuals:[{kind:'bars',title:'四个海区的平均水深',unit:'米',
        rows:[{label:'渤海',value:18,place:'bohai-sea'},{label:'黄海',value:44,place:'yellow-sea'},{label:'东海',value:370,place:'east-china-sea'},{label:'南海',value:1212,place:'south-china-sea'}],
        note:'各海区统一采用自然资源部《2023年中国海洋生态预警监测公报》第一章第3页的平均值。海图上某一处的实际水深要看当地海底地形。',sources:[depthSource]}]},
    {id:'bohai-gateway',title:'两座半岛围出的海，向哪里开口',caseIds:['bohai-strait','yellow-river'],
      paragraphs:[
        '渤海的岸线向三个方向凹入陆地。西侧是天津濒临的渤海湾，北面是辽东湾，南面是山东北岸的莱州湾。北面的辽东半岛向西南伸，南面的山东半岛向东伸，两个伸进海里的陆地把渤海与黄海隔开了大半。半岛远端之间还留有水面，渤海海峡便开在这里。来自内陆的黄河水汇入渤海，和海水混合后可以经过这个出口同黄海交换。',
        '黄河带来的泥沙有一部分沉在河口，久而久之，陆地便从山东北岸伸入渤海。新陆地也会后退。1996年，黄河下游经人工改道转向东北。对照改道前后的卫星影像，新口门一侧伸出陆地，失去泥沙接济的旧口门却有岸段遭到侵蚀。同一片三角洲，一头在长，另一头可以在退。'
      ],mediaIds:['relief-shandong'],mediaAfterParagraph:{'relief-shandong':0}},
    {id:'yellow-sea-flats',title:'黄海西岸，候鸟等潮退',caseIds:['yellow-sea'],
      paragraphs:[
        '从山东半岛外侧往南，到江苏盐城一带，海岸铺展成很缓的泥滩。附近和远方的河流把细颗粒送到海里，潮水和沿岸水流又将它们搬运、分选。有些岸段的泥沙逐渐积厚，低潮时大片滩面就会露出来。因而一张影像拍在涨潮时，另一张拍在退潮时，图上看起来的水边可能相距很远。',
        '退潮把埋在潮间带里的食物送到鸟喙够得着的地方。迁徙途中的鸻鹬类在裸露的泥滩取食，涨潮后到较高的地面歇息。它们要在这里补足飞往下一站所需的能量。保护一处候鸟停歇地，既要有退潮后能觅食的滩，也要有高潮时仍露出水面的栖息处。'
      ]},
    {id:'yangtze-zhoushan',title:'长江口以南，舟山群岛散在杭州湾外',caseIds:['east-china-sea','yangtze-delta','ningbo-zhoushan-port'],
      paragraphs:[
        '长江向东穿过三角洲平原，到上海一带分汊入海。江水从狭窄河道进入开阔的东海，淡水开始与海水混合。继续沿岸向南，紧邻长江口的是杭州湾，舟山群岛散布在杭州湾外缘。长江口、杭州湾、舟山群岛在地图上挨得很近，一个是大河出口，一个是海岸向陆地凹入的海湾，还有一个由许多露出海面的岛屿组成。',
        '舟山岛是群岛里最大的一座。它的北面还有岱山岛、衢山岛，更远处是嵊泗列岛。水道可以从岛与岛之间穿过，港口也就有机会同时接入顺着大陆海岸南北来往的航线和通往长江流域的水路。要解释宁波舟山港为什么建在这里，既要看岛间的港湾，也要看群岛身后的河口和大陆。'
      ]},
    {id:'taiwan-strait',title:'台湾岛的两岸，朝向不同的海',caseIds:['taiwan-strait','taiwan-region'],
      paragraphs:[
        '福建沿岸与台湾岛西岸之间，是一道大致沿东北—西南方向延伸的浅海水道。沿台湾海峡往东北可以进入开阔的东海，往西南通向南海北部。对沿海航行的船来说，海峡顺着两岸延伸。若从福建去台湾岛，方向便转为横过海峡。同一道水，对两种行程有不同的意义。',
        '再把目光从海峡移到岛的另一侧。台湾岛的山地大致沿岛身伸展，西侧为较宽的平原，隔着海峡与福建沿岸相对。跨过山地到东岸，迎面已经是开阔的太平洋。岛屿在这里构成两种海面之间清楚可见的陆地。'
      ],mediaIds:['relief-taiwan-province'],mediaAfterParagraph:{'relief-taiwan-province':1}},
    {id:'hainan-and-south-china-sea',title:'从珠江口到海南岛，陆岸转向北部湾',caseIds:['south-china-sea','pearl-delta','qiongzhou-strait','hainan-island'],
      paragraphs:[
        '珠江在三角洲分成多条水道，分别注入南海。沿广东海岸向西，到了向南突出的雷州半岛，大陆和近旁的海南岛看起来几乎可以连上。到了半岛南端的徐闻，陆路却被东西向的琼州海峡截断。向南渡海，北岸的半岛换成了南岸的海南岛。沿海峡向西走，水面则在北部湾展开。',
        '海南岛以南，海面向外延伸，水下先是环岛的浅水，远处才是深海盆地。沿岸生活接触到的往往是珠江口的潮水、渡船横过的海峡、渔港边的浅湾。它们都在南海，却与海盆中央相隔很远。从河口、海峡到深海，各处的水深和同陆地的联系都在变化。'
      ]},
  ],
  questions:[{question:'东海的平均水深比黄海大得多，为什么长江口外仍有大片浅水？',answer:'平均值包含整个海区。东海西部有宽广的大陆架，靠近琉球群岛一侧还有深海槽；两者共同影响平均水深。'}],
  sources:Object.values(seaSources).map(shortSource),
}

export const chinaSeasGuide = {
  summary:'黄河在山东北岸入渤海，长江到上海一带入东海，珠江沿三角洲水道进入南海。把三处河口连起来，中国大陆东侧的海岸轮廓就有了几个好记的落点。北面两座半岛围出浅海，东南沿岸岛屿渐多，到了海南岛，海岸转向北部湾。',
  sections:[
    {sectionId:'bohai-gateway', title:'渤海的出口在哪里', body:'山东半岛与辽东半岛向海里伸出，隔着渤海海峡相望。开口以西是渤海，向东则进入中国大陆与朝鲜半岛之间的黄海。黄河在渤海岸边落下泥沙，潮流继续搬运其中一部分。'},
    {sectionId:'four-seas', title:'岛外的海能有多深', body:'渤海和黄海铺展在平缓的大陆架上。到了东海，长江口外的浅水陆架仍很宽，靠琉球群岛一侧却有深海槽。再向南，南海中部有深达数千米的海盆，沿海南岛一带仍能见到浅湾。'},
    {sectionId:'hainan-and-south-china-sea', title:'顺着海峡走，还是横过海峡', body:'台湾岛与福建之间的海峡沿东北—西南方向延伸，南端通向南海。海南岛北边的琼州海峡却近乎东西向。船从雷州半岛去海南岛要向南横渡，沿着海峡向西航行才会进入北部湾。'},
  ],
  cases:[{id:'bohai-strait',prompt:'比较山东半岛、辽东半岛和渤海东侧开口的位置。'},{id:'taiwan-strait',prompt:'比较台湾岛的西岸与东岸各自面对的水面。'},{id:'qiongzhou-strait',prompt:'观察雷州半岛、海南岛和西侧北部湾怎样相接。'}],
}
