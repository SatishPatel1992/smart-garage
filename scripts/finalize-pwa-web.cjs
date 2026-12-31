const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outputDir = path.join(root, 'dist');
const publicDir = path.join(root, 'web', 'public');
const assets = [
  ['favicon-32.png', 'favicon-32.png'],
  ['manifest.webmanifest', 'manifest.webmanifest'],
  ['pwa-icon-192.png', 'pwa-icon-192.png'],
  ['pwa-icon-512.png', 'pwa-icon-512.png'],
  ['apple-touch-icon.png', 'apple-touch-icon.png'],
  ['sw.js', 'sw.js'],
];

for (const [source, destination] of assets) {
  const sourcePath = path.join(publicDir, source);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Missing PWA asset: ${sourcePath}`);
  }
  fs.copyFileSync(sourcePath, path.join(outputDir, destination));
}

const htmlPath = path.join(outputDir, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
const headTags = [
  '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=18" />',
  '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=18" />',
  '<link rel="apple-touch-icon" sizes="192x192" href="/pwa-icon-192.png?v=18" />',
  '<link rel="manifest" href="/manifest.webmanifest?v=18" />',
  '<meta name="application-name" content="Autocare" />',
  '<meta name="apple-mobile-web-app-title" content="Autocare" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
];

const missingTags = headTags.filter((tag) => !html.includes(tag));
if (missingTags.length > 0) {
  if (!html.includes('</head>')) {
    throw new Error('Expo web export is missing its closing head tag.');
  }
  html = html.replace('</head>', `\n    ${missingTags.join('\n    ')}\n  </head>`);
}

const swRegistration = `<script>
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js?v=18').catch(function (error) {
        console.error('Unable to register the app service worker:', error);
      });
    });
  }
</script>`;

if (!html.includes("navigator.serviceWorker.register('/sw.js?v=18')")) {
  if (!html.includes('</body>')) {
    throw new Error('Expo web export is missing its closing body tag.');
  }
  html = html.replace('</body>', `\n    ${swRegistration}\n  </body>`);
}

const installBanner = `<style>
  #autocare-install-banner {
    position: fixed;
    left: 16px;
    right: 16px;
    bottom: 16px;
    z-index: 2147483647;
    display: none;
    align-items: center;
    justify-content: center;
    min-height: 52px;
    border: 0;
    border-radius: 14px;
    background: #f59e0b;
    color: #0f172a;
    font: 700 16px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  }
  #autocare-install-banner.is-visible {
    display: flex;
  }
</style>
<button id="autocare-install-banner" type="button">Install Autocare app</button>
<script>
  (function () {
    var banner = document.getElementById('autocare-install-banner');
    var installPrompt = null;

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      installPrompt = event;
      banner.classList.add('is-visible');
    });

    banner.addEventListener('click', function () {
      if (!installPrompt) return;
      installPrompt.prompt();
      installPrompt.userChoice.finally(function () {
        installPrompt = null;
        banner.classList.remove('is-visible');
      });
    });

    window.addEventListener('appinstalled', function () {
      installPrompt = null;
      banner.classList.remove('is-visible');
    });
  })();
</script>`;

if (!html.includes('id="autocare-install-banner"')) {
  if (!html.includes('</body>')) {
    throw new Error('Expo web export is missing its closing body tag.');
  }
  html = html.replace('</body>', `\n    ${installBanner}\n  </body>`);
}

fs.writeFileSync(htmlPath, html);
