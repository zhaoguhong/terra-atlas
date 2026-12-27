// Finalize the sharing metadata on every indexable page, then verify the
// publication from disk. This also runs for custom origins and subdirectories.
import assert from 'node:assert/strict'
import {readFile, writeFile, readdir, access} from 'node:fs/promises'
import {join} from 'node:path'

const root = process.argv[2] || 'dist'
const read = path => readFile(join(root, path), 'utf8')
const link = /<link rel="canonical" href="([^"]+)"/
const home = new URL((await read('index.html')).match(link)[1])
assert(['https:', 'http:'].includes(home.protocol) && !home.username && !home.password, 'Invalid public origin')
const urls = [...(await read('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
const topics = JSON.parse(await readFile('src/data/topics.json', 'utf8'))
const stories = JSON.parse(await readFile('data/reading/explore/stories.json', 'utf8'))
const paths = ['', 'topics/', 'routes/', 'routes/qinling/', ...topics.filter(t => t.reading).map(t => 'topics/'+t.id.replace(/^map-/,'')+'/'), 'explore/', ...stories.map(s=>'explore/'+s.id+'/')]
assert.deepEqual(urls, paths.map(path => new URL(path, home).href))
assert.equal(new Set(urls).size, paths.length)
assert((await read('robots.txt')).includes(new URL('sitemap.xml', home).href))
for (const path of paths) {
  const page = path+'index.html'
  const url = new URL(path, home).href
  let html = await read(page)
  if (path.startsWith('routes/') && !link.test(html)) {
    html = html.replace('</head>', '<link rel="canonical" href="'+url+'" />\n</head>')
  }
  assert.equal(html.match(link)?.[1], url, page)
  if (!path.startsWith('routes/')) {
    const lastStyle = html.lastIndexOf('<link rel="stylesheet"')
    assert(lastStyle >= 0 && lastStyle < html.indexOf('<script type="module"'), 'Styles must load before the module graph in '+page)
  }
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1]
  assert(title && description, page)
  const article = path.startsWith('topics/') && path !== 'topics/'
  assert.equal(/<link rel="modulepreload"[^>]+\/TopicReader-[^"]+\.js"/.test(html),article,'Unexpected reader loading in '+page)
  if (article) {
    const schema = JSON.parse(html.match(/id="topic-structured-data"[^>]*>(.*?)<\/script>/s)[1])
    assert.equal(schema.mainEntityOfPage, url, page)
    assert.equal(schema['@type'], 'Article')
    assert(schema.dateModified && html.includes('id="initial-article"'), page)
  }
  const tags = {type: article ? 'article' : 'website', site_name: '山河图', title, description, url}
  // Values from HTML have already been escaped for markup.
  const social = Object.entries(tags).map(([key,value]) =>
    '<meta property="og:'+key+'" content="'+value.replaceAll('"','&quot;')+'" />').join('\n')
  html = html.replace(/<meta property="og:(type|site_name|title|description|url)" content="[^"]*" \/>\n?/g, '')
    .replace('</head>', () => social+'\n</head>')
  assert(!html.includes(process.cwd()) && !/data-(stck|msg)=/.test(html), page)
  await writeFile(join(root,page),html)
}

async function checkTree(directory) {
  for (const entry of await readdir(join(root,directory), {withFileTypes:true})) {
    const path = join(directory, entry.name)
    assert(!entry.isSymbolicLink() && !entry.name.startsWith('.') &&
      !/^(raw|research|verification|deployment|node_modules|id_rsa|id_ed25519)$|\.(?:pem|key|p12|pfx|log|map)$/i.test(entry.name),
      'Unexpected private or development file in static build: '+path)
    if (entry.isDirectory()) await checkTree(path)
  }
}
await checkTree('')
await Promise.all(['third-party-notices.txt','licenses/LICENSE','licenses/LICENSE-CONTENT.md',
  'licenses/CC-BY-4.0.txt','licenses/reading-images.txt'].map(path=>access(join(root,path))))
console.log('Verified '+urls.length+' canonical pages, sitemap, export paths and bundled notices.')
