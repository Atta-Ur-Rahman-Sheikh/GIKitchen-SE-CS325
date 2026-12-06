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

  resetData = () => {
    try { ['gikitchen:v1', 'gikitchen:guest', 'gikitchen:draft'].forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty pixel" role="alert" style={{ maxWidth: 520, margin: '20px auto' }}>
        <Sprite name="pot" size={80} />
        <h2>Oops, something burnt</h2>
        <p className="muted">This page hit a problem. Try again, or go back home.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => this.setState({ error: null })}>Try again</button>
          <Link className="btn white" to="/">Home</Link>
        </div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button className="btn sm white" onClick={() => openFeedback({ kind: 'bug', text: `This page crashed: ${String(this.state.error?.message || this.state.error).slice(0, 300)}

What I was doing: ` })}>Tell us what happened</button>
          <button className="btn sm white" onClick={this.resetData}>Still broken? Reset saved data</button>
        </div>
      </div>
    );
  }
}
