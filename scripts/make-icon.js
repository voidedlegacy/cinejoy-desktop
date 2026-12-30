'use strict';

// Renders build/icon.png (1024px) from the SVG below. Run: npm run icon
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1a211c"/>
      <stop offset="1" stop-color="#090b0a"/>
    </linearGradient>
    <linearGradient id="lime" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#c4ff8f"/>
      <stop offset="1" stop-color="#6fe82a"/>
    </linearGradient>
  </defs>
  <rect x="100" y="100" width="824" height="824" rx="186" fill="url(#bg)"/>
  <rect x="102" y="102" width="820" height="820" rx="184" fill="none" stroke="#2b352e" stroke-width="4"/>
  <path d="M512 248 736 326v178c0 134-92 234-224 290-132-56-224-156-224-290V326z"
        fill="rgba(149,255,80,0.10)" stroke="url(#lime)" stroke-width="36" stroke-linejoin="round"/>
  <path d="M462 410 462 614 632 512z" fill="url(#lime)" stroke="url(#lime)" stroke-width="28" stroke-linejoin="round"/>
</svg>`;

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });
  const page = `<body style="margin:0;background:transparent">${SVG}</body>`;
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const image = (await window.webContents.capturePage()).resize({ width: 1024, height: 1024 });
  const output = path.join(__dirname, '..', 'build', 'icon.png');
  fs.writeFileSync(output, image.toPNG());
  console.log(`Wrote ${output}`);
  app.quit();
});
