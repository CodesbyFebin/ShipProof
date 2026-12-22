import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({resolve:{alias:{'@forge/bridge':fileURLToPath(new URL('./bridge.ts',import.meta.url))}},server:{host:'127.0.0.1',port:4173,strictPort:true}});
