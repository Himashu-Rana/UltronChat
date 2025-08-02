'use client';

import { useEffect, useState, useRef } from 'react';
import { register } from '@/lib/serviceWorkerRegistration';
import { offlineManager } from '@/lib/offlineManager';
import VoiceAssistant from '@/components/VoiceAssistant';
import ErrorBoundary from '@/components/ErrorBoundary';
import DebugConsole from '@/components/DebugConsole';

export default function Home() {
  const [isOnline, setIsOnline] = useState(true);
  const [isServiceWorkerRegistered, setIsServiceWorkerRegistered] = useState(false);
  const [canWorkOffline, setCanWorkOffline] = useState(false);
  const [cacheStatus, setCacheStatus] = useState<any>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const serviceWorkerRef = useRef<any>(null);

  useEffect(() => {
    // Catch unhandled promise rejections
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.error('Unhandled promise rejection:', event.reason);
      setErrors(prev => [...prev, `Promise rejection: ${event.reason}`]);
    };

    // Catch JavaScript errors
    const handleError = (event: ErrorEvent) => {
      console.error('JavaScript error:', event.error);
      setErrors(prev => [...prev, `JS Error: ${event.message}`]);
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    window.addEventListener('error', handleError);

    // Setup offline manager
    const unsubscribe = offlineManager.onOfflineStatusChange((offline) => {
      setIsOnline(!offline);
    });

    // Initialize offline capabilities
    const initializeOfflineCapabilities = async () => {
      try {
        // Check if we can work offline
        const canWork = await offlineManager.canWorkOffline();
        setCanWorkOffline(canWork);

        // Get cache status
        const status = await offlineManager.getCacheStatus();
        setCacheStatus(status);

        console.log('Offline capabilities initialized:', { canWork, status });
      } catch (error) {
        console.error('Failed to initialize offline capabilities:', error);
        setErrors(prev => [...prev, `Offline init error: ${error}`]);
      }
    };

    // Register service worker
    try {
      const wb = register();
      if (wb) {
        serviceWorkerRef.current = wb;
        setIsServiceWorkerRegistered(true);
        // Initialize offline capabilities after service worker is ready
        setTimeout(initializeOfflineCapabilities, 1000);
      }
    } catch (error) {
      console.error('Service worker registration failed:', error);
      setErrors(prev => [...prev, `SW Error: ${error}`]);
    }

    // Initial status check
    setIsOnline(!offlineManager.getOfflineStatus());

    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      window.removeEventListener('error', handleError);
      unsubscribe();
    };
  }, []);

  const handleClearCache = async () => {
    try {
      await offlineManager.clearCache();
      setCacheStatus(null);
      setCanWorkOffline(false);
      setErrors(prev => [...prev, 'Cache cleared successfully']);
    } catch (error) {
      setErrors(prev => [...prev, `Cache clear error: ${error}`]);
    }
  };

  const handleRefreshCache = async () => {
    try {
      await offlineManager.cacheEssentialAssets();
      const status = await offlineManager.getCacheStatus();
      setCacheStatus(status);
      const canWork = await offlineManager.canWorkOffline();
      setCanWorkOffline(canWork);
      setErrors(prev => [...prev, 'Cache refreshed successfully']);
    } catch (error) {
      setErrors(prev => [...prev, `Cache refresh error: ${error}`]);
    }
  };

  const handleForceRefresh = async () => {
    try {
      // Clear all caches
      await offlineManager.clearCache();
      
      // Unregister service worker
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (let registration of registrations) {
          await registration.unregister();
        }
      }
      
      // Force page reload
      window.location.reload();
    } catch (error) {
      setErrors(prev => [...prev, `Force refresh error: ${error}`]);
    }
  };

  return (
    <main>
      <div className="container">
        <div className="app-header">
          <h1 className="app-title">Ultron Voice AI</h1>
          <p className="app-subtitle">Advanced Conversational Assistant with Real-time Speech Processing</p>

          <div className="status-indicators">
            <div className="status-indicator">
              <span>{isOnline ? '🟢' : '🔴'}</span>
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </div>
            <div className="status-indicator">
              <span>{isServiceWorkerRegistered ? '✅' : '❌'}</span>
              <span>Service Worker</span>
            </div>
            <div className="status-indicator">
              <span>{canWorkOffline ? '📦' : '📭'}</span>
              <span>Offline Ready</span>
            </div>
          </div>

          {cacheStatus && (
            <div className="cache-status">
              <h3>Cache Status</h3>
              <p>Total Caches: {cacheStatus.totalCaches}</p>
              <div className="cache-controls">
                <button onClick={handleRefreshCache} className="cache-button refresh">
                  🔄 Refresh Cache
                </button>
                <button onClick={handleClearCache} className="cache-button clear">
                  🗑️ Clear Cache
                </button>
                <button onClick={handleForceRefresh} className="cache-button force-refresh">
                  💥 Force Refresh
                </button>
              </div>
            </div>
          )}
        </div>

        {!isOnline && (
          <div style={{
            background: 'rgba(255, 193, 7, 0.1)',
            border: '1px solid rgba(255, 193, 7, 0.3)',
            borderRadius: '16px',
            padding: '1.5rem',
            margin: '1rem 0',
            backdropFilter: 'blur(10px)'
          }}>
            <h3 style={{ color: '#ffc107', marginBottom: '1rem', fontSize: '1.1rem' }}>📡 Offline Mode</h3>
            <p style={{ color: 'rgba(255, 255, 255, 0.9)', marginBottom: '1rem' }}>
              You&apos;re currently offline, but the app can still function with cached resources. 
              {canWorkOffline ? ' All core features are available!' : ' Some features may be limited.'}
            </p>
          </div>
        )}

        {errors.length > 0 && (
          <div style={{
            background: 'rgba(244, 67, 54, 0.1)',
            border: '1px solid rgba(244, 67, 54, 0.3)',
            borderRadius: '16px',
            padding: '1.5rem',
            margin: '1rem 0',
            backdropFilter: 'blur(10px)'
          }}>
            <h3 style={{ color: '#ff6b6b', marginBottom: '1rem', fontSize: '1.1rem' }}>⚠️ System Alerts</h3>
            {errors.map((error, index) => (
              <div key={index} style={{
                fontSize: '0.9rem',
                marginBottom: '0.5rem',
                color: 'rgba(255, 255, 255, 0.9)',
                padding: '0.5rem',
                background: 'rgba(255, 255, 255, 0.05)',
                borderRadius: '8px'
              }}>
                {error}
              </div>
            ))}
            <button
              onClick={() => setErrors([])}
              style={{
                padding: '0.75rem 1.5rem',
                background: 'rgba(244, 67, 54, 0.2)',
                color: '#ff6b6b',
                border: '1px solid rgba(244, 67, 54, 0.3)',
                borderRadius: '12px',
                cursor: 'pointer',
                fontSize: '0.9rem',
                fontWeight: '500',
                backdropFilter: 'blur(10px)',
                transition: 'all 0.3s ease'
              }}
              onMouseEnter={(e) => {
                const target = e.target as HTMLButtonElement;
                target.style.background = 'rgba(244, 67, 54, 0.3)';
                target.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                const target = e.target as HTMLButtonElement;
                target.style.background = 'rgba(244, 67, 54, 0.2)';
                target.style.transform = 'translateY(0)';
              }}
            >
              🗑️ Clear Alerts
            </button>
          </div>
        )}

        <ErrorBoundary>
          <VoiceAssistant />
        </ErrorBoundary>

        <DebugConsole />
      </div>
    </main>
  );
}
