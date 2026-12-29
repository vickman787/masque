import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '../lib/theme.css';
import { guardGlobalWebSocket } from '../lib/wsGuard';

guardGlobalWebSocket(() => undefined);
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
