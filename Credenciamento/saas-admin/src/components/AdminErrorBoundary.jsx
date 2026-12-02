import React from 'react'
import './admin-error-boundary.css'

function getInitialState() {
  return {
    hasError: false,
    error: null
  }
}

class AdminErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = getInitialState()
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error
    }
  }

  componentDidCatch(error, errorInfo) {
    console.error('[AdminErrorBoundary] Falha ao renderizar a pagina.', error, errorInfo)
  }

  handleRetry = () => {
    this.props.onRetry?.()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="admin-error-boundary" role="alert" aria-live="assertive">
          <div className="admin-error-boundary__card">
            <span className="admin-error-boundary__eyebrow">Painel administrativo</span>
            <h1>Nao foi possivel carregar esta pagina.</h1>
            <p>
              O sistema encontrou um problema inesperado ao montar este modulo.
              Voce pode tentar novamente sem perder o restante da sessao.
            </p>

            <div className="admin-error-boundary__actions">
              <button
                type="button"
                className="admin-error-boundary__button admin-error-boundary__button--primary"
                onClick={this.handleRetry}
              >
                Tentar novamente
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default AdminErrorBoundary
