'use client';

import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error, errorInfo: null };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '2rem',
          background: 'rgba(244, 67, 54, 0.1)',
          border: '1px solid rgba(244, 67, 54, 0.3)',
          borderRadius: '20px',
          margin: '1rem 0',
          backdropFilter: 'blur(15px)',
          textAlign: 'center'
        }}>
          <h2 style={{
            color: '#ff6b6b',
            marginBottom: '1rem',
            fontSize: '1.5rem',
            fontWeight: '600'
          }}>
            🚨 Oops! Something went wrong
          </h2>
          <p style={{
            color: 'rgba(255, 255, 255, 0.8)',
            marginBottom: '1.5rem',
            fontSize: '1rem'
          }}>
            The voice assistant encountered an unexpected error. Don't worry, you can try again!
          </p>
          <details style={{
            whiteSpace: 'pre-wrap',
            fontSize: '0.8rem',
            color: 'rgba(255, 255, 255, 0.6)',
            textAlign: 'left',
            background: 'rgba(0, 0, 0, 0.2)',
            padding: '1rem',
            borderRadius: '12px',
            marginBottom: '1.5rem'
          }}>
            <summary style={{ cursor: 'pointer', marginBottom: '0.5rem', fontWeight: '500' }}>
              🔍 Technical Details
            </summary>
            <div style={{ marginTop: '0.5rem' }}>
              <strong>Error:</strong> {this.state.error?.toString()}
            </div>
            {this.state.errorInfo && (
              <div style={{ marginTop: '0.5rem' }}>
                <strong>Component Stack:</strong>
                {this.state.errorInfo.componentStack}
              </div>
            )}
          </details>
          <button
            onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
            style={{
              padding: '0.75rem 2rem',
              background: 'rgba(244, 67, 54, 0.2)',
              color: '#ff6b6b',
              border: '1px solid rgba(244, 67, 54, 0.3)',
              borderRadius: '12px',
              cursor: 'pointer',
              fontSize: '1rem',
              fontWeight: '500',
              backdropFilter: 'blur(10px)',
              transition: 'all 0.3s ease'
            }}
            onMouseEnter={(e) => {
              e.target.style.background = 'rgba(244, 67, 54, 0.3)';
              e.target.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.target.style.background = 'rgba(244, 67, 54, 0.2)';
              e.target.style.transform = 'translateY(0)';
            }}
          >
            🔄 Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
