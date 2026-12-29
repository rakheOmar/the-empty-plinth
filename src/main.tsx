import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/polish-shell.css';
import './styles/polish-narrative.css';
import './styles/polish-investigation.css';
import './styles/polish-interview.css';
import './styles/polish-overlays.css';
import './styles/cinematic-theme.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
