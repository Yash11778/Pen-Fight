import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const backend=process.env.PEN_DEV_BACKEND||'http://127.0.0.1:3000';
export default defineConfig({
  plugins: [react()],
  server: {host:true, proxy:{'/dev-session':{target:backend,rewrite:()=> '/'},'/play':{target:backend.replace(/^http/,'ws'),ws:true},'/api':{target:backend}}},
});
