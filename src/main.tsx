import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app';
import { onUpdateReady, runOnce } from './update';
import { recalcStoredWaypoints } from './db';
import './styles.css';

// Service Worker: macht die App offline nutzbar und holt Updates automatisch.
registerSW({ immediate: true, onNeedReload: onUpdateReady });

void runOnce('wegpunkte-0.8.2', recalcStoredWaypoints);

render(<App />, document.getElementById('app')!);
