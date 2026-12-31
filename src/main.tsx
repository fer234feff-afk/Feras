import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

function syncSocialAndCanonicalMeta() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const origin = window.location.origin;
    const currentUrl = `${origin}${window.location.pathname}`;
    const absoluteOgImage = `${origin}/og-image.jpg`;

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = currentUrl;

    const setMeta = (selector: string, content: string, attr: 'property' | 'name', key: string) => {
      let meta = document.querySelector<HTMLMetaElement>(selector);
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute(attr, key);
        document.head.appendChild(meta);
      }
      meta.content = content;
    };

    setMeta('meta[property="og:url"]', currentUrl, 'property', 'og:url');
    setMeta('meta[property="og:image"]', absoluteOgImage, 'property', 'og:image');
    setMeta('meta[name="twitter:image"]', absoluteOgImage, 'name', 'twitter:image');
  } catch {
    // Ignore meta sync failures in restricted browser environments.
  }
}

syncSocialAndCanonicalMeta();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
