// public/sw.js
const CACHE_NAME = 'voice-assistant-v3';
const STATIC_CACHE_NAME = 'static-v3';
const DYNAMIC_CACHE_NAME = 'dynamic-v3';

// Static assets to cache immediately
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/sw.js',
  // Add more static assets as needed
];

// Dynamic assets that should be cached on first access
const CACHE_STRATEGIES = {
  // Cache first for static content
  CACHE_FIRST: [
    /\/_next\/static\//,
    /\.(?:js|css|woff|woff2|ttf|eot)$/,
    /\/models\//,
    /\.(png|jpg|jpeg|gif|svg|ico|webp)$/,
  ],
  // Network first for API calls
  NETWORK_FIRST: [
    /\/api\//,
    /generativelanguage\.googleapis\.com/,
  ],
  // Stale while revalidate for HTML pages
  STALE_WHILE_REVALIDATE: [
    /\.html$/,
    /^\/(?!api)/,
  ]
};

self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then((cache) => {
      console.log('Caching static assets...');
      return cache.addAll(STATIC_ASSETS);
    }).then(() => {
      console.log('Static assets cached successfully');
    }).catch(error => {
      console.error('Failed to cache static assets:', error);
    })
  );
  // Force the waiting service worker to become the active service worker
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('Service Worker activating...');
  // Clear old caches
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (![STATIC_CACHE_NAME, DYNAMIC_CACHE_NAME, CACHE_NAME].includes(cacheName)) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      console.log('Service Worker activated');
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Skip cross-origin requests unless they're API calls we want to cache
  if (url.origin !== self.location.origin && !shouldCacheExternal(url)) {
    return;
  }

  // Determine caching strategy based on request type
  if (matchesPattern(url, CACHE_STRATEGIES.NETWORK_FIRST)) {
    // Network first for API calls
    event.respondWith(networkFirst(request));
  } else if (matchesPattern(url, CACHE_STRATEGIES.CACHE_FIRST)) {
    // Cache first for static assets
    event.respondWith(cacheFirst(request));
  } else if (matchesPattern(url, CACHE_STRATEGIES.STALE_WHILE_REVALIDATE)) {
    // Stale while revalidate for HTML pages
    event.respondWith(staleWhileRevalidate(request));
  } else {
    // Default to cache first for everything else
    event.respondWith(cacheFirst(request));
  }
});

// Helper function to check if URL matches patterns
function matchesPattern(url, patterns) {
  return patterns.some(pattern => {
    if (pattern instanceof RegExp) {
      return pattern.test(url.pathname + url.search);
    }
    return url.pathname.includes(pattern);
  });
}

// Helper function to determine if external URLs should be cached
function shouldCacheExternal(url) {
  return url.hostname.includes('generativelanguage.googleapis.com') ||
         url.hostname.includes('googleapis.com');
}

// Cache first strategy - good for static assets
async function cacheFirst(request) {
  try {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }

    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const cache = await caches.open(DYNAMIC_CACHE_NAME);
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (error) {
    console.error('Cache first failed:', error);
    // Return offline fallback if available
    return getOfflineFallback(request);
  }
}

// Network first strategy - good for API calls
async function networkFirst(request) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      // Only cache successful API responses that aren't error responses
      if (!request.url.includes('api.openai.com') && !request.url.includes('generativelanguage.googleapis.com')) {
        const cache = await caches.open(DYNAMIC_CACHE_NAME);
        cache.put(request, networkResponse.clone());
      }
    }
    return networkResponse;
  } catch (error) {
    console.log('Network failed, trying cache for:', request.url);
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    // For API calls, return a meaningful offline response
    return getAPIOfflineFallback(request);
  }
}

// Stale while revalidate strategy - good for HTML pages
async function staleWhileRevalidate(request) {
  const cachedResponse = await caches.match(request);
  
  const fetchPromise = fetch(request).then(networkResponse => {
    if (networkResponse.ok) {
      const cache = caches.open(DYNAMIC_CACHE_NAME);
      cache.then(c => c.put(request, networkResponse.clone()));
    }
    return networkResponse;
  }).catch(() => cachedResponse);

  return cachedResponse || fetchPromise;
}

// Offline fallback for regular requests
async function getOfflineFallback(request) {
  if (request.destination === 'document') {
    const cache = await caches.open(STATIC_CACHE_NAME);
    return cache.match('/') || new Response('Offline - Please check your connection', {
      status: 503,
      statusText: 'Service Unavailable'
    });
  }
  
  return new Response('Offline', {
    status: 503,
    statusText: 'Service Unavailable'
  });
}

// Offline fallback for API requests
async function getAPIOfflineFallback(request) {
  if (request.url.includes('/api/chat')) {
    return new Response(JSON.stringify({
      reply: "I'm currently offline, but I can still help you! My voice recognition and speech synthesis work locally. What would you like to know?"
    }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200
    });
  }
  
  return new Response(JSON.stringify({
    error: 'Offline - This feature requires an internet connection'
  }), {
    headers: { 'Content-Type': 'application/json' },
    status: 503
  });
}

// Enhanced message handling for caching model files and offline management
self.addEventListener('message', (event) => {
  const { data } = event;
  
  if (data && data.type === 'CACHE_MODEL_FILES') {
    handleCacheModelFiles(event);
  } else if (data && data.type === 'CACHE_ESSENTIAL_ASSETS') {
    handleCacheEssentialAssets(event);
  } else if (data && data.type === 'GET_CACHE_STATUS') {
    handleGetCacheStatus(event);
  } else if (data && data.type === 'CLEAR_CACHE') {
    handleClearCache(event);
  }
});

// Cache model files (Whisper, TTS models, etc.)
async function handleCacheModelFiles(event) {
  try {
    const { urls } = event.data;
    
    // Validate input
    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      console.log('No model URLs provided for caching');
      event.ports[0].postMessage({ 
        status: 'success', 
        message: 'No model files to cache',
        cached: [] 
      });
      return;
    }
    
    const cache = await caches.open(DYNAMIC_CACHE_NAME);
    
    console.log('Caching model files:', urls);
    await cache.addAll(urls);
    
    event.ports[0].postMessage({ 
      status: 'success', 
      message: 'Model files cached successfully',
      cached: urls 
    });
  } catch (error) {
    console.error('Failed to cache model files:', error);
    event.ports[0].postMessage({ 
      status: 'error', 
      error: error.message 
    });
  }
}

// Cache essential assets for offline use
async function handleCacheEssentialAssets(event) {
  try {
    const { urls } = event.data;
    const cache = await caches.open(STATIC_CACHE_NAME);
    
    console.log('Caching essential assets:', urls);
    const results = await Promise.allSettled(
      urls.map(url => cache.add(url).catch(e => ({ url, error: e.message })))
    );
    
    const failed = results.filter(r => r.status === 'rejected').map(r => r.reason);
    
    event.ports[0].postMessage({ 
      status: failed.length === 0 ? 'success' : 'partial',
      message: `Cached ${results.length - failed.length}/${results.length} assets`,
      failed 
    });
  } catch (error) {
    console.error('Failed to cache essential assets:', error);
    event.ports[0].postMessage({ 
      status: 'error', 
      error: error.message 
    });
  }
}

// Get cache status
async function handleGetCacheStatus(event) {
  try {
    const cacheNames = await caches.keys();
    const cacheInfo = {};
    
    for (const cacheName of cacheNames) {
      const cache = await caches.open(cacheName);
      const keys = await cache.keys();
      cacheInfo[cacheName] = {
        size: keys.length,
        urls: keys.map(req => req.url)
      };
    }
    
    event.ports[0].postMessage({ 
      status: 'success', 
      caches: cacheInfo,
      totalCaches: cacheNames.length
    });
  } catch (error) {
    console.error('Failed to get cache status:', error);
    event.ports[0].postMessage({ 
      status: 'error', 
      error: error.message 
    });
  }
}

// Clear all caches
async function handleClearCache(event) {
  try {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.map(name => caches.delete(name)));
    
    event.ports[0].postMessage({ 
      status: 'success', 
      message: 'All caches cleared successfully' 
    });
  } catch (error) {
    console.error('Failed to clear cache:', error);
    event.ports[0].postMessage({ 
      status: 'error', 
      error: error.message 
    });
  }
}
