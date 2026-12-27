export type Appearance = 'system' | 'light' | 'dark'
export type ResolvedAppearance = Exclude<Appearance, 'system'>
export type Category = 'mountains' | 'terrain' | 'rivers' | 'lakes' | 'climate' | 'population' | 'religion' | 'language' | 'regions' | 'human'
export type View = 'china' | 'world'
export type TopicScope = View | 'all'
export interface MapObservation {
  label:string; camera:Camera; layer?:keyof LayerState
  feature?:{id:string; label:string; description:string}
  sources:{title:string;url:string}[]
}
interface PlaceOverview {
  id: string; name: string; englishName: string; aliases: string[]; category: Category;
  coordinates: [number, number]; summary: string;
  region?: View; relatedIds?: string[]; geometryNote?: string; tags?: string[];
  mapZoom?: number; mapRole?: 'place' | 'concept'; mediaIds?: string[]; readingTopicIds?:string[];
  geometryType?: string;
  cityId?:string; country?:string; capital?:boolean;
}
export interface PlaceFacts {
  formation: string; facts: { label: string; value: string }[];
}
export interface PlaceNotes {
  location: string; connections: string[]; sources: { title: string; url: string }[];
  sections?: { title: string; body: string }[]; questions?: string[]; mapObservations?: MapObservation[];
}
// Search and the map need only the overview. Generated feature cards already
// carry their own details, without an entry in the curated place files.
export type PlaceCard = PlaceOverview & PlaceFacts & PlaceNotes
export type Knowledge = PlaceOverview | PlaceCard
export interface LayerState { terrain: boolean; mountains: boolean; rivers: boolean; lakes: boolean; climate: boolean; borders: boolean; population: boolean; religion: boolean; language: boolean; provinces: boolean; grid: boolean; cities: boolean; basins: boolean; plates: boolean; highspeedRail:boolean; conventionalRail:boolean; expressways:boolean }
export interface MapDisplay { basemap: 'natural' | 'detail'; terrain3d: boolean }
export interface OnlineMapStatus { detail: 'off' | 'loading' | 'ready' | 'error'; terrain: 'off' | 'loading' | 'ready' | 'error' }
export interface Camera { center: [number, number]; zoom: number; bearing?: number; pitch?: number }
export interface SavedView { observation?:string; id: string; name: string; camera: Camera; layers: LayerState; view: View; opacity?: number; thematic?: ThematicState; place?: string; featureId?: string; subtype?: string; placeCoordinates?: [number,number]; display?: MapDisplay; topicId?: string | null }
export type TransportKind = 'highspeed' | 'rail' | 'expressway'
export interface TransportRoute {
  id:string; name:string; kind:TransportKind; ref?:string; major:boolean; center:[number,number]; bounds:[number,number,number,number]
  aliases?:string[]; from?:string; to?:string; cities?:string[]; region?:string; sourceUrl?:string; unnamed?:boolean
}
export interface Selection { transport?:TransportRoute; card: Knowledge; featureId?: string; source?: string; subtype?: string; geographic?: boolean }
export interface ThematicState { religion: string; language: string; opacity: number; climateMode?: 'groups'|'types'; languageMode?: 'overview'|'areas'|'families'|'points'; languageId?: string }
export type TopicGroup = 'regions' | 'landforms' | 'water' | 'climate' | 'people' | 'resources' | 'earth'
export type TopicKind = 'collection' | 'distribution' | 'connections'
export type TopicOverlay = 'climate' | 'population' | 'religion' | 'language'
export type TopicVisual = {kind:'bars';title:string;unit:string;rows:{label:string;value:number;place?:string}[];note:string;sources:{title:string;url:string}[]} | {kind:'comparison';title:string;columns:string[];rows:string[][];note?:string} | {kind:'plates';title:string;note:string}
export interface Topic {
  id: string; title: string; description: string; question: string; stops: string[]; layers: string[]; region: View;
  group: TopicGroup; kind: TopicKind; shared?: boolean; overlay: TopicOverlay | null;
  geometryNote?: string;
  visuals?: TopicVisual[];
  modules?: {id: string; partTitle?:string; title: string; description?: string; stops: string[]}[];
  reading?: {updatedAt?:string;activities?:{kind:ReadingActivityKind;sectionId:string}[];parts?:ReadingPart[];chapters?:{id:string;title:string}[];coverId:string; keywords:string[]; highlights?:string[]; minutes:number; relatedTopicIds:string[]};
}
export interface TopicGuide {
  takeaway: string
  sections: {title: string; body: string}[]
  sources: {title: string; url: string}[]
  explanations: Record<string, string>
  descriptions: Record<string, string>
  geometryNote?: string
  mapGuide?: {summary?:string;sections:{sectionId:string;title:string;body:string}[];cases:{id:string;prompt:string}[]};
}
export interface ReadingProgress {
  sectionId:string; offset:number; updatedAt:number; sourcesOpen?:boolean
  anchor?:{id:string; offset:number; gap?:number; viewport?:number}
}
export interface ReadingPart {id:string;title:string;sectionId:string;description:string;keywords:string[]}
export type ReadingActivityKind =
  | 'continent-globe' | 'ocean-globe'
  | 'storm-peak' | 'urban-rain'
  | 'polar-ice' | 'arctic-trend'
  | 'river-climate'
  | 'city-shape' | 'quake-depth' | 'cyclone-history'
  | 'province-size'
  | 'sichuan-tibet'
  | 'coast-measure'
  | 'mountain-rain'
  | 'sahara-amazon'
  | 'china-seasons'
  | 'sea-level'
  | 'atacama-coast'
  | 'nile-desert'
  | 'australia-coast'
  | 'japan-arc'
  | 'atlantic-winter'
  | 'climate-class'
  | 'city-water' | 'reservoirs'
  | 'power-loss'
  | 'migration'
  | 'noon-shadow' | 'solar-clock'
  | 'baseflow' | 'lake-salt'
  | 'map-projection'
  | 'enso-history'
  | 'contours'
  | 'forests-climate-compare' | 'altitude-climate-compare' | 'regional-climate-compare' | 'provinces-climate-compare'
  | 'basin-climate-compare'
  | 'shelf-profile' | 'strait-crossing' | 'ridge-trench'
  | 'religion-share' | 'generation' | 'daylight' | 'map-scale'
  | 'china-climate-compare' | 'qinling-divide' | 'china-season-slice' | 'sichuan-relief-compare'
  | 'world-climate-compare' | 'drylands-climate-compare' | 'season-snow-callout' | 'china-steps-profile'
  | 'yangtze-trace-lab' | 'plate-boundary-lab' | 'landform-agent-lab' | 'water-balance-lab'
  | 'weather-front-lab' | 'population-country-compare' | 'language-family-explorer' | 'maritime-chokepoint-lab'
export interface TopicArticle {
  sectionSources?:Record<string,number[]>
  id:string; title:string; introduction:string; updatedAt:string; parts?:ReadingPart[]; presentation?:'essay';
  sections:{id:string; title:string; paragraphs:string[]; continuation?:boolean; partId?:string; mediaIds?:string[]; mediaAfterParagraph?:Record<string,number>; mediaPlacement?:'before-text'; activity?:ReadingActivityKind; visuals?:TopicVisual[]; caseIds?:string[]; mapLabels?:Record<string,string>; terms?:{term:string;definition:string}[]}[];
  questions:{question:string;answer:string}[];
  sources:{title:string;url:string}[];
}
export interface ReadingMedia {
  id:string; path:string; kind:'photo'|'diagram'|'map'|'illustration'; title:string; alt:string; caption:string;
  author:string; license:string; sourceUrl:string; width:number; height:number;
  comparison?:{title:string;prompt:string;labels:[string,string];otherId:string};
  sourceUrls?:string[]; placeIds?:string[]; licenseUrl?:string;
}
export interface ClimateNote { code: string; title: string; description: string; seasons: string; landscape: string; examples: string[]; questions: string[]; sources: {title:string;url:string}[]; sections?:{title:string;body:string}[]; mediaIds?:string[]; readingTopicIds?:string[] }
export interface ClimatePlace { id: string; name: string; coordinates: [number,number]; sampleCoordinates: [number,number]; sampleDistanceKm: number; referenceCardId?:string; sourceCityId?:string; inChina?:boolean; waterReference?:boolean; climateValue?:number; temperature: number[]; precipitation: number[]; [key:string]: unknown }
export interface ClimateSeries { period: string; resolution?: number; resolutionDegrees?: number; sourceId: string; unavailablePointIds?:string[]; places: ClimatePlace[]; [key:string]:unknown }
export interface MapProbe { coordinates: [number,number] }
export interface GeoProperties {
  id: string; name: string; nameEn: string; aliases?: string[]; kind?: string; subkind?: string;
  center?: [number, number]; rank?: number; minZoom?: number; code?: string; family?: string; color?: string;
  [key: string]: unknown;
}
