import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import { StoreProvider } from './state/store.jsx';
import { ThemeProvider } from './components/ThemePicker.jsx';
import './styles.css';
import './themes.css';
import './interactions.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <StoreProvider>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </StoreProvider>
    </HashRouter>
  </React.StrictMode>,
);
