import { restorePagesRoute } from './utils/appPaths';
import './index.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';

// Remove credentials saved by the former per-browser chat settings, even before login.
try { window.localStorage.removeItem('fl_gemini_chat_api_key'); } catch { /* Storage disabled */ }
restorePagesRoute();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);