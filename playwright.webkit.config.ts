import {defineConfig} from '@playwright/test'
import base from './playwright.config'

// Use the same three layouts as the main suite. Keep the browser reports
// separate so a local WebKit pass cannot erase the Chromium evidence.
export default defineConfig({
  ...base,
  testMatch:[
    '**/language-areas.spec.ts','**/china-terrain-reading.spec.ts',
    '**/story-*.spec.ts','**/topic-library.spec.ts','**/world-globe.spec.ts','**/reading-lab-*.spec.ts',
    '**/route-*.spec.ts','**/map-route.spec.ts','**/natural-labels.spec.ts','**/marine-hydrology.spec.ts','**/mobile-header.spec.ts',
    '**/reading-continuity*.spec.ts','**/reading-map-controls.spec.ts','**/reading-reload.spec.ts','**/navigation-races.spec.ts','**/share-restoration.spec.ts','**/records-multitab.spec.ts',
    '**/discovery-questions.spec.ts','**/study-dialog.spec.ts','**/place-notes.spec.ts','**/history-writes.spec.ts',
  ],
  outputDir:process.env.EVIDENCE_DIR||'.local/verification/webkit/browser',
  reporter:[['list'],['json',{outputFile:process.env.RESULT_FILE||'.local/verification/webkit/results.json'}]],
  use:{
    ...base.use,browserName:'webkit',channel:undefined,
    // WebKit trace frames can exhaust WindowServer surfaces while the display sleeps
    // (microsoft/playwright#43066). Keep action snapshots and explicit screenshots.
    ...(process.platform === 'darwin'
      ? { trace: { mode: 'retain-on-failure', screenshots: false } }
      : {}),
  },
})
