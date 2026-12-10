export const DEV_MODE = typeof location !== 'undefined' && (new URLSearchParams(location.search).has('dev') || import.meta.env.DEV);
