import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './styles.css';
import { AuthProvider } from './auth';
import { ToastProvider } from './components/Toast';
import { App } from './App';
import { reloadOnceForNewVersion } from './components/ErrorBoundary';
import { LocaleProvider } from './i18n';

const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 15_000 } } });

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}><BrowserRouter><ToastProvider><AuthProvider><LocaleProvider><App /></LocaleProvider></AuthProvider></ToastProvider></BrowserRouter></QueryClientProvider>
  </React.StrictMode>,
);

// A new version was published while this page was open: vite could not load a page file, so reload once.
window.addEventListener('vite:preloadError', (e) => { if (reloadOnceForNewVersion('dynamically imported module')) e.preventDefault(); });

// Offline page, asset cache and web push. Skipped in dev so hot reload isn't cached.
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });

// Tables become stacked cards on phones: copy each column heading onto its cells so the cards can show it as a small label.
function labelTables() {
  document.querySelectorAll<HTMLTableElement>('table.table').forEach((t) => {
    const heads = [...t.querySelectorAll('thead th')].map((h) => (h.textContent ?? '').trim());
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', (heads[i] ?? '') === 'Actions' ? '' : heads[i] ?? ''); }));
  });
}
new MutationObserver(labelTables).observe(document.body, { childList: true, subtree: true });
