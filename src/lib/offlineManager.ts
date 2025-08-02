// src/lib/offlineManager.ts
import { Workbox } from 'workbox-window';

export class OfflineManager {
  private wb: Workbox | null = null;
  private isOffline = false;
  private listeners: Array<(isOffline: boolean) => void> = [];

  constructor() {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      this.wb = new Workbox('/sw.js');
      this.initializeServiceWorker();
      this.setupOfflineDetection();
    }
  }

  private async initializeServiceWorker() {
    if (!this.wb) return;

    try {
      await this.wb.register();
      console.log('Service Worker registered successfully');
      
      // Cache essential assets on first load
      await this.cacheEssentialAssets();
      
    } catch (error) {
      console.error('Service Worker registration failed:', error);
    }
  }

  private setupOfflineDetection() {
    const updateOfflineStatus = () => {
      const wasOffline = this.isOffline;
      this.isOffline = !navigator.onLine;
      
      if (wasOffline !== this.isOffline) {
        console.log(`App is now ${this.isOffline ? 'offline' : 'online'}`);
        this.notifyListeners();
      }
    };

    window.addEventListener('online', updateOfflineStatus);
    window.addEventListener('offline', updateOfflineStatus);
    updateOfflineStatus(); // Initial check
  }

  // Cache essential assets for offline use
  async cacheEssentialAssets() {
    if (!this.wb) return;

    const essentialAssets = [
      '/',
      '/manifest.json',
      '/sw.js',
      // Note: Next.js generates CSS files dynamically, so we'll cache them as they're requested
    ];

    try {
      const messageChannel = new MessageChannel();
      const response = await this.sendMessage({
        type: 'CACHE_ESSENTIAL_ASSETS',
        urls: essentialAssets
      }, messageChannel.port2);
      
      console.log('Essential assets cached:', response);
    } catch (error) {
      console.error('Failed to cache essential assets:', error);
    }
  }

  // Cache ML model files
  async cacheModelFiles(modelUrls: string[]) {
    if (!this.wb) return;

    // Validate input
    if (!modelUrls || modelUrls.length === 0) {
      console.log('No model URLs provided for caching');
      return { status: 'success', message: 'No models to cache' };
    }

    try {
      const messageChannel = new MessageChannel();
      const response = await this.sendMessage({
        type: 'CACHE_MODEL_FILES',
        urls: modelUrls
      }, messageChannel.port2);
      
      console.log('Model files cached:', response);
      return response;
    } catch (error) {
      console.error('Failed to cache model files:', error);
      throw error;
    }
  }

  // Get cache status
  async getCacheStatus() {
    if (!this.wb) return null;

    try {
      const messageChannel = new MessageChannel();
      const response = await this.sendMessage({
        type: 'GET_CACHE_STATUS'
      }, messageChannel.port2);
      
      return response;
    } catch (error) {
      console.error('Failed to get cache status:', error);
      return null;
    }
  }

  // Clear all caches
  async clearCache() {
    if (!this.wb) return;

    try {
      const messageChannel = new MessageChannel();
      const response = await this.sendMessage({
        type: 'CLEAR_CACHE'
      }, messageChannel.port2);
      
      console.log('Cache cleared:', response);
      return response;
    } catch (error) {
      console.error('Failed to clear cache:', error);
      throw error;
    }
  }

  // Send message to service worker
  private sendMessage(message: any, port?: MessagePort): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.wb) {
        reject(new Error('Service Worker not available'));
        return;
      }

      const messageChannel = new MessageChannel();
      const responsePort = port || messageChannel.port2;
      
      responsePort.onmessage = (event) => {
        if (event.data.status === 'error') {
          reject(new Error(event.data.error));
        } else {
          resolve(event.data);
        }
      };

      navigator.serviceWorker.ready.then((registration) => {
        registration.active?.postMessage(message, [messageChannel.port1]);
      });
    });
  }

  // Subscribe to offline status changes
  onOfflineStatusChange(callback: (isOffline: boolean) => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(listener => listener !== callback);
    };
  }

  private notifyListeners() {
    this.listeners.forEach(listener => listener(this.isOffline));
  }

  // Get current offline status
  getOfflineStatus() {
    return this.isOffline;
  }

  // Check if app can work offline
  async canWorkOffline() {
    const cacheStatus = await this.getCacheStatus();
    return cacheStatus && Object.keys(cacheStatus.caches || {}).length > 0;
  }
}

// Singleton instance
export const offlineManager = new OfflineManager();
