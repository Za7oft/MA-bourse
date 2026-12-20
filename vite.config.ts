import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' : l'application fonctionne quelle que soit l'adresse où elle est publiée.
export default defineConfig({ base: './', plugins: [react()] });
