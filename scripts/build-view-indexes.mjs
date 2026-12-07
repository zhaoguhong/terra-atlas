import {readFileSync, writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
function index(path, rows) {
  if (process.argv.includes('--check')) assert.deepEqual(read(path), rows, path + ' is stale')
  else writeFileSync(path, JSON.stringify(rows) + '\n')
}

// Preserve complete attribution and processing records in the source manifests.
const fields = ['id','path','kind','title','alt','caption','author','license','licenseUrl','sourceUrl','width','height','placeIds','comparison']
const media = read('src/data/reading-media.json').map(item =>
  Object.fromEntries(fields.filter(key => key in item).map(key => [key, item[key]])))
index('src/data/reading-figures.json', media)

const {note, categories, countries} = read('public/data/language-overview.json')
index('src/data/language-colors.json', {note, categories, countries: countries.map(({countryId, displayId}) => ({countryId, displayId}))})
