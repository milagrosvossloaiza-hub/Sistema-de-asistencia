const CACHE_NAME = 'controlasist-cache-v1';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/student.html',
  '/teacher.html',
  '/css/styles.css',
  '/js/app.js',
  '/js/student.js',
  '/js/teacher.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
];

// Instalar el Service Worker y almacenar recursos en caché
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('Almacenando estáticos en caché del Service Worker...');
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Activar el Service Worker y limpiar cachés antiguas
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('Eliminando caché antigua:', key);
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Estrategia: Network-First falling back to Cache (Red Primero con Respaldo de Caché)
// Es ideal para PWAs dinámicas, garantizando que el alumno use siempre el código más actualizado,
// pero respondiendo desde la caché local si no tiene datos móviles dentro de la escuela.
self.addEventListener('fetch', (e) => {
  // Ignorar peticiones API locales para no cachear peticiones dinámicas de asistencia
  if (e.request.url.includes('/api/')) {
    return;
  }

  e.respondWith(
    fetch(e.request)
      .then((response) => {
        // Clonar respuesta y guardar en caché si es válida
        if (response && response.status === 200 && response.type === 'basic') {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(e.request, responseToCache);
          });
        }
        return response;
      })
      .catch(() => {
        // Si falla la red (offline), buscar en caché
        return caches.match(e.request);
      })
  );
});
