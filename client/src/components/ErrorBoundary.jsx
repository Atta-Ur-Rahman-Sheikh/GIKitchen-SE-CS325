import { Component } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { openFeedback } from './Feedback.jsx';

// Catches render errors in a page so one broken screen doesn't blank the whole app.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('GIKitchen page crashed:', error, info?.componentStack);
  }

  componentDidUpdate(prev) {
    // Navigating to another page clears the error.
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const loadFailed = /dynamically imported module|loading chunk|module script/i.test(this.state.error?.message);
    return (
      <div className="empty pixel" role="alert" style={{ maxWidth: 520, margin: '20px auto' }}>
        <Sprite name="pot" size={80} />
        <h2>{loadFailed ? 'Page unavailable' : 'Oops, something burnt'}</h2>
        <p className="muted">{loadFailed ? 'Check your connection and reload to get the latest version.' : 'This page hit a problem. Try again, or go back home.'}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => loadFailed ? window.location.reload() : this.setState({ error: null })}>
            {loadFailed ? 'Reload page' : 'Try again'}
          </button>
          <Link className="btn white" to="/">Home</Link>
        </div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button className="btn sm white" onClick={() => openFeedback({ kind: 'bug', text: `This page crashed: ${String(this.state.error?.message || this.state.error).slice(0, 300)}

What I was doing: ` })}>Tell us what happened</button>

        </div>
      </div>
    );
  }
}
