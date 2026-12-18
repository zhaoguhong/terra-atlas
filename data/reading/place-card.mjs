// Authoring shorthand. Keep the published Knowledge shape identical to existing cards.
export function placeCard({facts, sections, sources, ...place}) {
  return {
    ...place,
    facts: facts.map(([label, value]) => ({label, value})),
    sections: sections.map(([title, body]) => ({title, body})),
    sources: sources.map(([title, url]) => ({title, url})),
  }
}
