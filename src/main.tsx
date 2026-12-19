import { render } from 'preact';
import './styles.css';
import { App } from './app';
import { appliquerTheme, themeChoisi } from './ui/base';
import { appliquerFond } from './lib/fond';

appliquerTheme(themeChoisi());
appliquerFond();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => appliquerTheme(themeChoisi()));

// Demande à garder les données même si l'appareil manque de place.
navigator.storage?.persist?.().catch(() => {});

render(<App />, document.getElementById('app')!);

// Hors ligne : le service worker garde l'appli en cache (seulement une fois publiée).
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js');
