import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

// Ship the complete runtime dependency license notices with each static build.
await copyFile(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), new URL('../public/third-party-notices.txt', import.meta.url))
await mkdir(new URL('../public/licenses/', import.meta.url), { recursive: true })
for (const [source, target] of [
  ['LICENSE', 'LICENSE'],
  ['LICENSES/CC-BY-4.0.txt', 'CC-BY-4.0.txt'],
]) {
  await copyFile(new URL('../' + source, import.meta.url), new URL('../public/licenses/' + target, import.meta.url))
}
const contentLicense = await readFile(new URL('../LICENSE-CONTENT.md', import.meta.url), 'utf8')
const images = JSON.parse(await readFile(new URL('../src/data/reading-media.json', import.meta.url), 'utf8')).filter(image => image.kind === 'photo')
const satellite = JSON.parse(await readFile(new URL('../data/reading/explore/satellite.json', import.meta.url), 'utf8'))
const previews = JSON.parse(await readFile(new URL('../data/reading/explore/previews.json', import.meta.url), 'utf8'))
const miniatures = JSON.parse(await readFile(new URL('../data/reading/explore/story-covers.json', import.meta.url), 'utf8'))
const reduced = new Set(Object.values(previews).filter(entry=>!entry.native).map(entry => entry.cover))
const figures = images.map(image => [
  image.title, '文件：' + image.path,
  ...(reduced.has(image.id) ? ['目录缩略图：media/previews/' + image.id + '.webp（等比例缩小，转为 WebP）'] : []),
  ...Object.values(miniatures).filter(m => Object.hasOwn(m.inputs,'public/media/previews/'+image.id+'.webp'))
    .map(m=>'互动目录缩略图：'+m.path+'（等比例缩小）'),
  ...(image.originalUrl&&image.processing?['原始文件：'+image.originalUrl,'处理：'+image.processing]:[]),
  '作者：' + image.author, '原作：' + image.sourceUrl, '许可：' + image.license + ' — ' + image.licenseUrl,
].join('\n'))
const observations = satellite.sites.map(site => [
  site.name + ' · ' + site.sensor, '作者：' + site.author, '处理：' + site.processing,
  ...site.frames.map(frame => frame.date + ' · ' + frame.path + '\n原图：' + frame.originalUrl),
].join('\n'))
await writeFile(new URL('../public/licenses/reading-images.txt', import.meta.url), [
  '山河图 · 专题照片署名',
  '实景照片来自 Wikimedia Commons、NOAA 和公开授权的研究论文，卫星影像与国际空间站摄影来自 NASA。原图和目录缩略图保留各自许可。逐图处理方式见 data/reading-sources.json 和 data/explore-sources.json。',
  ...figures,
  '互动地理 · 卫星影像对照\n' + satellite.license + ' — ' + satellite.licenseUrl,
  ...observations,
].join('\n\n') + '\n')
await writeFile(new URL('../public/licenses/LICENSE-CONTENT.md', import.meta.url), contentLicense
  .replaceAll('(LICENSES/CC-BY-4.0.txt)', '(CC-BY-4.0.txt)')
  .replaceAll('(public/data/', '(../data/')
  .replaceAll('(public/explore-data/', '(../explore-data/')
  .replaceAll('(THIRD_PARTY_NOTICES.md)', '(../third-party-notices.txt)'))
