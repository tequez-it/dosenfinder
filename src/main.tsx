import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app';
import { onUpdateReady } from './update';
import './styles.css';

// Service Worker: macht die App offline nutzbar und holt Updates automatisch.
registerSW({ immediate: true, onNeedReload: onUpdateReady });

render(<App />, document.getElementById('app')!);
