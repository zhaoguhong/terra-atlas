import accounts from './explore/beijing-water.json' with {type:'json'}

const reviewedAt='2026-12-26'
const refs={
  bulletin:accounts.sources[4],
  yearbook:accounts.sources[5],
  route:{title:'北京市人民政府 · 从丹江口水库到团城湖',url:'https://www.beijing.gov.cn/ywdt/gzdt/202306/t20230622_3143285.html'},
  intake:{title:'水利部淮河水利委员会 · 南水北调中线陶岔渠首工程',url:'https://www.hrc.gov.cn/u/cms/www/201804/20084421efll.pdf#page=1'},
  han:{title:'武汉市硚口区人民政府 · 汉江下游与入江口',url:'https://www.qiaokou.gov.cn/qkxw/zwzt/xczt/cjzt/gzdt/202405/P020240511310619629026.pdf#page=4'},
  north:{title:'北京市水务局 · 京密引水渠的线路与供水历程',url:'https://swj.beijing.gov.cn/swdt/swyw/202606/t20260610_4693988.html'},
  reverse:{title:'北京市人民政府 · 当密云水库遇上“南水”',url:'https://www.beijing.gov.cn/ywdt/gzdt/202411/t20241126_3949726.html'},
  miyun:{title:'北京市水务局 · 密云水库的两座主坝和建库历程',url:'https://swj.beijing.gov.cn/swdt/swyw/202008/t20200819_1985953.html'},
  guanting:{title:'北京市水务局 · 永定河上的官厅水库',url:'https://swj.beijing.gov.cn/bmxx/shms/agzyjyjd/202306/t20230627_3147482.html'},
  release:{title:'北京市水务局 · 2025 年 7 月密云水库泄流调度',url:'https://swj.beijing.gov.cn/swdt/swyw/202507/t20250730_4161981.html'},
  reuse:{title:'北京市水务局 · 碧水再生水厂与玉带河',url:'https://swj.beijing.gov.cn/swdt/swyw/202509/t20250917_4203862.html'},
  aquifer:{title:'北京市水务局 · 如何补给密怀顺地下水源地',url:'https://swj.beijing.gov.cn/swdt/swyw/202412/t20241202_3954537.html'},
  geonames:{title:'GeoNames · 密云水库 2035741，CC BY 4.0',url:'https://www.geonames.org/2035741/miyun-shuiku.html'},
  lakes:{title:'Natural Earth · 1∶1000 万湖泊与水库',url:'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/'},
}
const evidence=keys=>keys.map(key=>refs[key])
export const beijingWaterReview={
  reviewedAt, topicId:'beijing-water', statistics:'data/reading/explore/beijing-water.json',
  processing:accounts.processing, sourceManifest:'/data/explore-sources.json',
  sources:Object.entries(refs).map(([key,source])=>({
    ...source,accessedAt:reviewedAt,
    ...(key==='geonames'?{license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
      inputVersion:'GeoNames 2035741 (H.RSV)',processing:'保留水库参考坐标，改为经度、纬度顺序。没有推测库岸。'}:
      key==='lakes'?{license:'Public domain',licenseUrl:'https://www.naturalearthdata.com/about/terms-of-use/',
        inputVersion:'natural-earth-10m-lakes，详见 /data/sources.json',processing:'核对水库名称、要素编号和库区内参考点，沿用站内概化水面。'}:
      {license:'原文权利归原发布者。仅引用事实与统计值。',inputVersion:source.title,
        processing:'核对地理位置、工程运行或年度统计口径，独立撰写正文与导读。'}),
  })),
}

export const beijingWaterArticle={
  id:'beijing-water', title:'北京的水从哪里来？',presentation:'essay',updatedAt:reviewedAt,
  introduction:'2015 年 9 月 11 日，一股水从北京城区往北走，沿着京密引水渠和管道，向山里的密云水库爬去。半个世纪前，北京人修这条渠，原本是为了把水库里的水送进城。那一天，谁把水流的方向调了过来？',
  sections:[
    {
      id:'mountains',title:'山里的水，怎样赶上城里的用水时间？',caseIds:['beijing','miyun-reservoir','guanting-reservoir'],
      paragraphs:[
        '从北京城往西，越过平原就进了西山。向北走，燕山山脉又绕到城市的东北方。夏天，一场大雨落在山间，坡上的水汇入沟谷，越来越多的支流把水送往山口。西北方向的永定河流到官厅山峡入口，遇上官厅水库。东北方向的白河和潮河各有一道主坝，两道坝拦住的水蓄在同一座密云水库里。',
        '北京的雨集中在一年中短短几个月。以 1956 至 2016 年为准，全市年平均降水量 569 毫米，其中 467 毫米落在 6 至 9 月。到了 2025 年，单是这四个月就下了 703 毫米，超过常年一整年。雨来得这么急，河槽里的流量可能在几小时内猛涨。城里的水厂却要在冬春少雨的日子也能供水。',
        '水库把一部分洪水留到日后再用，能蓄多久，还得看接下来的几年。2021 年北京降水量达 924 毫米，次年只有 482 毫米。密云水库 2022 年全年可利用来水量只有 2.77 亿立方米，年末仍蓄着 29.94 亿立方米。前几个雨季存下来的水，就这样跨过了一个干旱年份。',
        '把水留在山里，只解决了时间问题。1966 年京密引水渠二期工程通水后，密云水库的水能经怀柔水库，沿渠一路流到颐和园的团城湖。山里的雨和城区的水厂之间，有了一条长达一百多公里的通道。',
      ],
      mediaIds:['relief-beijing'],mediaAfterParagraph:{'relief-beijing':0},
    },
    {
      id:'canal',title:'汉江的水为什么能向北爬上山？',caseIds:['han-river','danjiangkou-reservoir','south-north-water'],
      paragraphs:[
        '从北京往南找这股逆行的水，源头要一直追到湖北和河南交界。汉江流出秦岭南侧的山地，经过丹江口水库，继续向东南，到武汉汇入长江。在水库东岸，河南淅川的陶岔渠首给库水开出了另一条去路。',
        '2014 年 12 月 12 日，南水北调中线一期工程通水。从陶岔出发的首批水沿总干渠北上，15 天后抵达北京团城湖。汉江天然河道的下游仍在武汉。是人修的引水渠，让一部分原本会顺汉江而下的水跨过分水岭，进入北方的城市。',
        '团城湖附近恰好是两条引水线路相遇的地方。南来的水可以分给城区水厂。水厂少从密云水库取一份，山里就能多留一份。到这里，水库已经从调水中受益，哪怕那一滴南来的水从没进过库。',
        '如果城区用过之后还有余量，调度人员还可以启动另一套设备。水从团城湖调节池出发，走一段京密引水渠，再走管道。沿途九级泵站逐级加压，合计抬高约 133 米，把水送进密云水库。2015 年 9 月那次反向输水，就是这样完成的。开动水泵消耗电能，换来的是在水库里多留一份往后可以调用的水。',
      ],
    },
    {
      id:'reservoirs',title:'一年多来二十多亿立方米水，年底却少了水',caseIds:['miyun-reservoir','guanting-reservoir'],
      paragraphs:[
        '到了 2025 年，密云水库全年可利用来水量达到 32.60 亿立方米，比上年多了 22.58 亿立方米。可到了年末，库里有水 34.10 亿立方米，比上年末还少了 0.28 亿立方米。要弄清这两组数，先得把时间拨回 7 月。',
        '那个月，潮白河流域连降暴雨。7 月 27 日下午 3 点，密云水库开始向下游泄水。水库拦洪时，每多存下一立方米水，能够容纳下一波洪水的空间就少了一立方米。调度人员既得留出这部分空间，还要顾及下游河道在那一刻能接住多大的流量。',
        '年末蓄水量是在一年最后一天给水库量一次水。全年的来水却是把一年中陆续来到的水加起来，统计里还含工程调入的水。这一年里，水库要向外供水、泄水，库面也有蒸发。只知道可利用来水量和年末蓄水量，分不出其中有多少水送进了水厂，更算不出哪一次洪水泄了多少。',
        '官厅水库也经历了一个来水丰沛的年份。2025 年它的可利用来水量为 22.91 亿立方米，超过上一年末蓄水量的三倍，年末蓄水量只比上年增加了 0.20 亿立方米。同一座水库，一年里可以迎来、送走好几倍于年末存量的水。',
      ],activity:'reservoirs',
    },
    {
      id:'allocation',title:'再生水排在第一，水都去了哪里？',caseIds:['beijing'],
      paragraphs:[
        '把视线移到通州。附近居民家里洗菜、洗衣排出的污水，顺着管网进了碧水再生水厂。污水在地下厂房里经过处理，达到相应用途的水质要求后，大部分补给了玉带河，另有一部分送去浇灌绿地、补充景观水或供工厂使用。原来一滴水在居民家中用过一回，还能在河道里再走一程。',
        '2025 年，北京全市实际配置了 42.33 亿立方米水。按水源分，地表水、地下水、再生水和南水北调水分别计量。排在第一位的是再生水，共 14.48 亿立方米。光是补给河湖就用了其中的 13 亿立方米，差不多占九成。回头看那条玉带河，便知道为什么再生水占比这么高，却不能把这个比例套在家里的水龙头上。',
        '换一个问法，这些水最终分给了哪些用途？同样的 42.33 亿立方米，按用途分，生活用水最多，其次是人工生态环境补水，余下的是工业和农业用水。这套数字计入了输水损失。生活用水还包含服务业等用水，不能直接除以人口，当成每家水表走过的水量。',
        '跨流域调水也有两个容易混淆的数字。2025 年，惠南庄泵站记录的南水北调进京水量为 8.79 亿立方米，公报里当年实际参与配置的南水北调水为 8.43 亿立方米。只把两个数相减，就断定差额都漏在了管道里，会把中途的蓄水和调度漏算进去。',
      ],activity:'city-water',
    },
    {
      id:'aquifer',title:'离开明渠的水，还能存进地下',caseIds:['north-china-plain','beijing'],
      paragraphs:[
        '沿着那股反向输送的水再走一趟。到怀柔，一部分水曾从分水口离开渠道，顺着牤牛河、怀河和潮白河往下游流。北京水务部门把水引到这里，想补给的是密云、怀柔、顺义一带的地下水源地。',
        '河床下面的砂和砾石之间有许多孔隙。河水面高于两岸地下水面，河床又透水时，水就能往下渗，沿着连通的孔隙补给含水层。等河水退去，沿岸地下水位高过河水面时，水又能慢慢渗回河道。一个地方能存下多少地下水，既受降雨和河道补给影响，也取决于水井抽走了多少。',
        '2024 年末，北京平原区的地下水面平均在地面以下 12.26 米。到 2025 年末，平均埋深缩小到 10.94 米，说明地下水位回升了 1.32 米。这项统计不含延庆盆地。平原各处回升幅度不同，仍有局部水位下降，全市平均值也无法把降雨、调水和少抽井水的贡献逐一分开。',
        '密云水库蓄水，岸边会留下高低不同的水痕。水存进地下，站在岸上却未必看得出来。到了少雨的冬春，一段河道如果还有地下水从两岸缓缓渗进来，水面上流过的，或许就有上个雨季留在砂砾间的水。',
      ],
      mediaIds:['diagram-groundwater-river'],mediaAfterParagraph:{'diagram-groundwater-river':1},
    },
  ],
  questions:[
    {question:'南水北调的水全送进城区水厂，山里的密云水库还能受益吗？',answer:'能。水厂改用一部分南来的水，原先需要从密云水库调出的水就可以留在库里。只有把南来的水直接送去山里储存，才需要启动反向输水工程。'},
    {question:'2025 年北京配置的每三份水里，约有一份是再生水。这能说明居民喝下的水也有同样的比例吗？',answer:'全市配置量包括给河湖补水、生产和生活等多种用途。公报单列的 14.48 亿立方米再生水中有 13 亿立方米补给河湖。要知道居民家中自来水的水源构成，得查供水厂的取水与供水记录。'},
    {question:'一座水库今年来水多，年末蓄水量为什么还可能比上年末低？',answer:'今年来水多，指这一年的流入比上一年多。比较两个年末的存量，还得算这一年供水、泄流、蒸发等带走的水。汛期为下一场洪水预留空间，水库就可能一边接纳洪水一边向下游泄流。'},
  ],
  sources:[...evidence(['bulletin','yearbook','north','miyun','guanting','route','intake','han','reverse','release','reuse','aquifer']),...accounts.sources.slice(0,4)],
}

export const beijingWaterGuide={
  summary:'从汉江边的丹江口，到燕山脚下的密云，两座相隔千里的水库在北京连了起来。',
  sections:[
    {title:'雨落山间',sectionId:'mountains',body:'北京的西面和北面是山地。白河、潮河把山里的雨水带进东北的密云水库，永定河流过西北的官厅水库。夏季短短几个月落下全年大部分的雨，水库能把一部分留到次年春天。'},
    {title:'两条水路在城里相遇',sectionId:'canal',body:'京密引水渠向南把水送到颐和园的团城湖。南水北调中线从丹江口水库引水北上，也抵达这里。南来的水能分担城区供水，有余量时还可以借九级泵站反向抬升，送进密云水库。'},
    {title:'用过的水重回河道',sectionId:'allocation',body:'通州居民家里排出的污水，经碧水再生水厂处理后，大部分流进玉带河。2025 年北京全市配置了 14.48 亿立方米再生水，其中 13 亿立方米用来补给河湖。'},
  ],
  cases:[
    {id:'danjiangkou-reservoir',prompt:'沿汉江找丹江口水库，顺着天然河道往下游，水会在哪座城市汇入长江？'},
    {id:'miyun-reservoir',prompt:'从密云水库向西南望，北京城与北部山地相隔多远？'},
    {id:'guanting-reservoir',prompt:'官厅和密云分别在北京城的哪个方向？两座水库接纳的是同一条河的水吗？'},
  ],
}

export const reservoirs=[
  {
    id:'miyun-reservoir',name:'密云水库',englishName:'Miyun Reservoir',aliases:['Miyun Shuiku','密云水库调蓄工程'],
    coordinates:[116.89642,40.50993],featureIds:[],mapZoom:9,
    geometryNote:'GeoNames 2035741 水库定位点。本站的 Natural Earth 湖泊数据未提供对应库区水面。',
    location:'北京东北部，燕山南麓，潮白河水系。',
    summary:'白河和潮河从不同的河谷进入密云水库。北京既能从这里引水进城，也能把南水北调中线的一部分来水反向送进库里。',
    formation:'两座主坝分别拦住白河和潮河，山间低地蓄起相连的水面。',
    sections:[
      ['两条河，一座水库','分隔河谷的山脊有高有低。水位上升，河水淹过低处，两条河谷中的水面连成一片，较高的山头仍能露出水面。蓄水量变化时，岸边的半岛和库中岛也会跟着变样。'],
      ['水为什么能往回走','京密引水渠从密云向城区送水。南水北调中线通水后，调度人员又能借助泵站和管道，把团城湖调节池的部分来水反向送到山里的水库。'],
    ],
    facts:[['竣工年份','1960 年'],['2025 年末蓄水量','34.10 亿立方米']],
    relatedIds:['beijing','guanting-reservoir','danjiangkou-reservoir'],tags:['潮河','白河','京密引水渠','调蓄'],
    questions:['水库的两座主坝各拦住了哪条河？','同一条引水渠为何能向两个方向输水？'],
    sources:evidence(['miyun','north','reverse','bulletin','geonames']),
  },
  {
    id:'guanting-reservoir',name:'官厅水库',englishName:'Guanting Reservoir',aliases:['Guanting Shuiku'],
    featureIds:['lake-1159125653'],mapZoom:9,geometryNote:'Natural Earth 概化水库水面，库岸随水位变化。',
    location:'北京西北，永定河进入官厅山峡的地方。',
    summary:'官厅水库在永定河上游拦蓄洪水。隔着北京北部的山地，东北方向的密云水库调节的是另一片流域的来水。',
    formation:'大坝设在山峡入口，河水被拦住后，在上游较开阔的谷地里展开。',
    sections:[
      ['把洪峰留在峡谷上游','一场大雨使上游支流同时涨水，洪峰顺河谷往下游走。水库先拦下一部分水，再逐步向下游释放，就能减小同一时刻涌入下游河道的流量。'],
      ['来得多，流走的也多','2025 年全年可利用来水量达到 22.91 亿立方米。年末蓄水量从上一年底的 6.67 亿立方米增至 6.87 亿立方米，两次年末存量之差远小于全年来水量。'],
    ],
    facts:[['竣工年份','1954 年'],['所在河流','永定河']],
    relatedIds:['beijing','miyun-reservoir','hebei'],tags:['永定河','官厅山峡','防洪'],
    questions:['峡谷入口处拦河筑坝，水面向哪一侧展开？','一年中先后进入水库的水量，能比年末蓄在库里的水量更大吗？'],
    sources:evidence(['guanting','yearbook','lakes']),
  },
  {
    id:'danjiangkou-reservoir',name:'丹江口水库',englishName:'Danjiangkou Reservoir',aliases:['Danjiangkou Shuiku','丹江口库区'],
    featureIds:['lake-1159125505'],mapZoom:8,geometryNote:'Natural Earth 概化水库水面。图中没有画引水线路。',
    location:'湖北、河南交界，汉江干流上。',
    summary:'丹江口水库的水可以沿汉江去武汉，也可以从东岸的陶岔渠首进入南水北调中线总干渠，流向北方。',
    formation:'汉江干流筑坝蓄水，库水沿干流和支流谷地向上游延伸，形成多条狭长的库湾。',
    sections:[
      ['库岸为什么这样曲折','水位抬高以后，原来的支流谷地变成一道道水湾。两条谷地之间较高的山脊伸入水面，形成半岛。水面由此分出许多枝杈。'],
      ['水从哪里离开水库','从大坝下泄的水沿汉江继续向下游流。另一部分水能从河南淅川的陶岔渠首进入人工渠道，沿南水北调中线北上，离开长江流域。'],
    ],
    facts:[['所在流域','长江流域'],['中线渠首','河南省淅川县陶岔村']],
    relatedIds:['han-river','south-north-water','miyun-reservoir'],tags:['汉江','南水北调','陶岔渠首','跨流域调水'],
    questions:['库区横跨哪两个省？','从丹江口水库流往武汉和北京的水，各走哪条水路？'],
    sources:evidence(['route','intake','han','lakes']),
  },
]
