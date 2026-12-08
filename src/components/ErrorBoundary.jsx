import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected render error' };
  }

  componentDidCatch(error, info) {
    console.error('JP InfoMap ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: 24,
            maxWidth: 480,
            margin: '48px auto',
            background: '#ffffff',
            borderRadius: 14,
            border: '1px solid #fecaca',
            boxShadow: '0 10px 28px rgba(15,23,42,0.1)',
          }}
        >
          <h2 style={{ margin: '0 0 8px', color: '#b91c1c', fontSize: 18 }}>
            JP InfoMap Pro — 介面載入異常
          </h2>
          <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475569' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            重新整理頁面 / Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
