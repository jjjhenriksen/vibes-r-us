import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import './styles.css';
import './christmas.css';
import './halloween.css';
import { BRAND } from '../shared/branding.js';
if (BRAND.accent) document.documentElement.style.setProperty('--accent', BRAND.accent);
createRoot(document.getElementById('root')).render(<App/>);
