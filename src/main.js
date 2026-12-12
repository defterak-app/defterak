/**
 * Entry point.
 *
 * The page loads this one module; everything else is imported from here. There
 * is deliberately no global namespace: if you need to reach the app from the
 * console, call createApp() yourself.
 */

import { createApp } from './app.js';

createApp();
