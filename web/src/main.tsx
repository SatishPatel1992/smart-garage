import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { BranchProvider } from './context/BranchContext';
import { warnIfProductionMissingApiUrl } from './config/api';
import PwaInstallPrompt from './components/PwaInstallPrompt';
import './index.css';

document.title = 'Autocare';

warnIfProductionMissingApiUrl();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js?v=7').catch((error: unknown) => {
      console.error('Unable to register the app service worker:', error);
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <BranchProvider>
          <App />
          <PwaInstallPrompt />
        </BranchProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
