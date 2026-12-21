import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { demanderStockagePersistant } from './storage';
import './styles.css';

demanderStockagePersistant();

// En ligne uniquement : permet l'installation sur l'écran d'accueil et l'usage sans connexion.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
