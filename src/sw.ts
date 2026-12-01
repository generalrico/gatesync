/// <reference lib="webworker" />
import {precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL} from 'workbox-precaching';
import {registerRoute, NavigationRoute} from 'workbox-routing';
import {clientsClaim} from 'workbox-core';
declare const self: ServiceWorkerGlobalScope & typeof globalThis;
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));
clientsClaim();
// New versions activate on the next launch so a shift isn't interrupted.
