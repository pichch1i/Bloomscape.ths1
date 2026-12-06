import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

class AppLoadBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    const isThai = document.documentElement.lang === 'th'
    return (
      <main className="app-loading">
        <p role="alert">{isThai ? 'เปิดหน้านี้ไม่สำเร็จ' : 'Could not load this page.'}</p>
        <button type="button" onClick={() => window.location.reload()}>
          {isThai ? 'โหลดหน้าใหม่' : 'Reload page'}
        </button>
      </main>
    )
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppLoadBoundary><App /></AppLoadBoundary>
  </StrictMode>,
)
