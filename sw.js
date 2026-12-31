/* Service worker de Genefit: permite instalar la app y abrirla sin señal.
   - La página se pide primero a internet (así siempre llega la versión nueva) y,
     si no hay señal, se usa la copia guardada.
   - Librerías, letras y fotos de ejercicios se guardan la primera vez.
   - Los datos de Firebase NO pasan por aquí: Firebase tiene su propio modo sin señal. */
const VERSION = 'gf-v39';
const SHELL = ['./', './index.html', './manifest.webmanifest', './pasos.json', './reporte-pdf.js', './icons/icon-192.png', './icons/icon-512.png', './icons/genesis-retrato.jpg', './icons/genesis-afiche.jpg',
  ...['rayo', 'mancuerna', 'barras', 'chat', 'gente', 'tarjeta', 'lista', 'pesa', 'meta', 'calendario', 'campana', 'bascula'].flatMap(k => ['c', 'f', 'm'].map(t => `./icons/3d/${k}-${t}.webp`)), ...['copa', 'fuego', 'curita'].map(k => `./icons/3d/${k}-c.webp`),
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js'];
const GUARDAR = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/|raw\.githubusercontent\.com\/yuhonas\/|cdn\.jsdelivr\.net\/gh\/yuhonas\/)/;
const MAX_FOTOS = 400;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION && x !== 'gf-fotos' && x !== 'gf-datos').map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});

async function recortar() {
  const c = await caches.open('gf-fotos'), k = await c.keys();
  for (let i = 0; i < k.length - MAX_FOTOS; i++) await c.delete(k[i]);
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  // Página: primero internet (preguntando siempre si hay versión nueva), si no, la copia.
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      // Solo se guarda la app (no otras páginas como /precios/) como copia sin señal.
      const esApp = /\/(index\.html)?$/.test(url.pathname) && !/\/precios\//.test(url.pathname);
      if (res.ok && esApp) { const copia = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copia)); }
      return res;
    }).catch(() => caches.match('./index.html', { ignoreSearch: true })));
    return;
  }
  // Videos 3D: directo a la red. El navegador los pide por partes y esas partes no se pueden guardar.
  if (url.origin === location.origin && url.pathname.endsWith('.mp4')) return;
  // Archivos propios (íconos, manifiesto, pasos.json): copia y se actualiza por detrás.
  if (url.origin === location.origin) {
    e.respondWith(caches.match(r).then(hit => {
      const red = fetch(r).then(res => { if (res.ok) { const c2 = res.clone(); caches.open(VERSION).then(c => c.put(r, c2)); } return res; });
      return hit || red;
    }));
    return;
  }
  // Librerías, letras y fotos de ejercicios: se guardan una vez.
  if (GUARDAR.test(r.url)) {
    const esFoto = /\.(jpg|png)$/.test(url.pathname);
    const cache = esFoto ? 'gf-fotos' : VERSION;
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') { const c2 = res.clone(); caches.open(cache).then(c => c.put(r, c2)).then(() => esFoto && recortar()); }
      return res;
    })));
  }
});

// Recordatorio de entreno. El aviso llega vacío y el texto se arma aquí, con lo que la app dejó guardado en este teléfono.
const FRASES = ['Cada sesión suma. ¡Vamos con todo!', 'Llegar ya es ganar la mitad.', 'Hoy das un paso más hacia tu meta.', 'Tu esfuerzo de hoy se nota mañana.',
  'Tienes más fuerza de la que crees.', 'Un día a la vez, un kilo a la vez.', 'Tu yo de mañana te lo va a agradecer.'];
const horaTxt = h => { const H = +h.slice(0, 2), x = H % 12 || 12; return `${x === 1 ? 'a la' : 'a las'} ${x}:${h.slice(3)} ${H < 12 ? 'a. m.' : 'p. m.'}`; };
function textoRecordatorio(r, ahora = new Date()) {
  for (let i = 0; i < 2 && r; i++) {
    const d = new Date(ahora); d.setDate(d.getDate() + i); const h = r.horas?.[(d.getDay() + 6) % 7]; if (!h) continue;
    d.setHours(+h.slice(0, 2), +h.slice(3), 0, 0); const falta = d - ahora;
    if (falta > 0 && falta < 14 * 36e5) return { t: `¡Hola, ${r.n}!`, b: `${i ? 'Mañana' : 'Hoy'} tienes entrenamiento ${horaTxt(h)} con Gene. ${i ? 'Descansa bien y deja lista tu ropa.' : FRASES[Math.floor(+ahora / 864e5) % FRASES.length]}` };
  }
  return { t: r?.n ? `¡Hola, ${r.n}!` : '¡Hola!', b: 'Se acerca tu entrenamiento con Gene. Abre Genefit para ver la hora.' };
}
self.addEventListener('push', e => {
  e.waitUntil(caches.open('gf-datos').then(c => c.match('./recordatorio.json')).then(r => r && r.json()).catch(() => null).then(r => {
    const m = textoRecordatorio(r);
    return self.registration.showNotification(m.t, { body: m.b, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', tag: 'entreno', renotify: true, vibrate: [200, 100, 200] });
  }));
});

// Al tocar un aviso (descanso terminado, recordatorio), volver a la app.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
