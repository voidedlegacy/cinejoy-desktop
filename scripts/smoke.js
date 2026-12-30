'use strict';

// Launches the real app, waits for the site, then saves screenshots and state.
// Run: npx electron scripts/smoke.js <output-dir>
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const outputDir = path.resolve(process.argv[2] || 'smoke-output');
const main = require('../src/main.js');

app.whenReady().then(() => {
  setTimeout(async () => {
    fs.mkdirSync(outputDir, { recursive: true });
    const { chromeView, siteView } = main.views();
    fs.writeFileSync(path.join(outputDir, 'toolbar.png'), (await chromeView.webContents.capturePage()).toPNG());
    fs.writeFileSync(path.join(outputDir, 'site.png'), (await siteView.webContents.capturePage()).toPNG());
    const state = { ...main.state(), url: siteView.webContents.getURL() };
    fs.writeFileSync(path.join(outputDir, 'state.json'), JSON.stringify(state, null, 2));
    console.log(JSON.stringify(state));
    app.exit(0);
  }, 20000);
});
