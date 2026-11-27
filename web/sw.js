const NAME = "parkinmotion-v12";
const ASSETS = ["./", "index.html", "styles.css", "manifest.webmanifest", "icon.svg", "calibration.json", "js/app.js", "js/config.js", "js/capture.js", "js/sensors.js", "js/metrics.js", "js/storage.js", "js/charts.js", "js/tapping.js", "js/demo.js", "js/drawing.js", "js/evidence.js", "js/pattern.js", "js/replay.js", "js/hero.js", "js/share.js", "js/vault.js", "js/settings.js"];

self.addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
