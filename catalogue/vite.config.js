import {defineConfig} from 'vite';

export default defineConfig({
  base: './',
  server: {proxy: {'/api': process.env.FESTFLOW_BACKEND || 'http://localhost:3000'}}
});
