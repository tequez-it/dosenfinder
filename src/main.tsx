import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app';
import { onUpdateReady, runOnce } from './update';
import { addAttributeKeys, recalcStoredWaypoints } from './db';
import { watchBrokenImages } from './images';
import './styles.css';

// Service Worker: macht die App offline nutzbar und holt Updates automatisch.
registerSW({ immediate: true, onNeedReload: onUpdateReady });

watchBrokenImages();
void runOnce('wegpunkte-0.8.2', recalcStoredWaypoints);
void runOnce('attribute-0.10', addAttributeKeys);

render(<App />, document.getElementById('app')!);
