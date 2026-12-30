import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/assistant';
import './styles/base.css';
import './styles/search.css';
import './styles/list.css';
import './styles/map.css';
import './styles/pages.css';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
