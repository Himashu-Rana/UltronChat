'use client';

import { useState, useEffect } from 'react';

interface DebugLog {
  timestamp: string;
  level: 'log' | 'error' | 'warn' | 'info';
  message: string;
}

export default function DebugConsole() {
  const [logs, setLogs] = useState<DebugLog[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    // Override console methods to capture logs
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;
    const originalInfo = console.info;

    const addLog = (level: DebugLog['level'], ...args: any[]) => {
      const message = args.map(arg => 
        typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
      ).join(' ');
      
      setLogs(prev => [...prev.slice(-99), {
        timestamp: new Date().toLocaleTimeString(),
        level,
        message
      }]);
    };

    console.log = (...args) => {
      originalLog(...args);
      addLog('log', ...args);
    };

    console.error = (...args) => {
      originalError(...args);
      addLog('error', ...args);
    };

    console.warn = (...args) => {
      originalWarn(...args);
      addLog('warn', ...args);
    };

    console.info = (...args) => {
      originalInfo(...args);
      addLog('info', ...args);
    };

    return () => {
      console.log = originalLog;
      console.error = originalError;
      console.warn = originalWarn;
      console.info = originalInfo;
    };
  }, []);

  const getLogColor = (level: DebugLog['level']) => {
    switch (level) {
      case 'error': return '#ff6b6b';
      case 'warn': return '#ffd93d';
      case 'info': return '#4fc3f7';
      default: return '#ffffff';
    }
  };

  return (
    <div className="debug-console">
      <button
        className="debug-toggle"
        onClick={() => setIsOpen(!isOpen)}
      >
        🐛 Debug ({logs.length}) {isOpen ? '▼' : '▲'}
      </button>

      {isOpen && (
        <div style={{
          position: 'absolute',
          bottom: '60px',
          right: '0',
          width: '450px',
          height: '350px',
          background: 'rgba(0, 0, 0, 0.9)',
          border: '1px solid rgba(255, 255, 255, 0.2)',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6)',
          backdropFilter: 'blur(20px)'
        }}>
          <div style={{
            background: 'rgba(255, 255, 255, 0.05)',
            padding: '1rem',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <span style={{
              fontSize: '0.9rem',
              fontWeight: '600',
              color: 'white'
            }}>
              🔧 Debug Console
            </span>
            <button
              onClick={() => setLogs([])}
              style={{
                background: 'rgba(244, 67, 54, 0.2)',
                color: '#ff6b6b',
                border: '1px solid rgba(244, 67, 54, 0.3)',
                borderRadius: '8px',
                padding: '0.25rem 0.75rem',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: '500',
                backdropFilter: 'blur(10px)',
                transition: 'all 0.3s ease'
              }}
              onMouseEnter={(e) => {
                e.target.style.background = 'rgba(244, 67, 54, 0.3)';
              }}
              onMouseLeave={(e) => {
                e.target.style.background = 'rgba(244, 67, 54, 0.2)';
              }}
            >
              🗑️ Clear
            </button>
          </div>

          <div style={{
            height: '280px',
            overflowY: 'auto',
            padding: '1rem',
            fontSize: '0.75rem',
            fontFamily: 'Monaco, "Cascadia Code", "Roboto Mono", monospace',
            lineHeight: '1.4'
          }}>
            {logs.length === 0 ? (
              <div style={{
                color: 'rgba(255, 255, 255, 0.4)',
                textAlign: 'center',
                padding: '2rem',
                fontStyle: 'italic'
              }}>
                📝 No logs yet... Interact with the app to see debug info
              </div>
            ) : (
              logs.map((log, index) => (
                <div key={index} style={{
                  marginBottom: '0.5rem',
                  color: getLogColor(log.level),
                  borderLeft: `2px solid ${getLogColor(log.level)}`,
                  paddingLeft: '0.75rem',
                  background: `${getLogColor(log.level)}10`,
                  borderRadius: '4px',
                  padding: '0.5rem 0.75rem'
                }}>
                  <span style={{
                    color: 'rgba(255, 255, 255, 0.5)',
                    fontSize: '0.7rem'
                  }}>
                    [{log.timestamp}]
                  </span>
                  <br />
                  <span>{log.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
