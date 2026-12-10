import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// Tier 1 Demo Key quota/auth detection before React mounts
declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

window.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const text = args.map((a) => String(a ?? '')).join(' ');
  if (text.includes('OverQuotaMapError') || text.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

createRoot(document.getElementById('root')!).render(<App />);
