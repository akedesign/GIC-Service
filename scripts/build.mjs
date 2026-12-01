import {build} from 'esbuild';
await build({entryPoints:['frontend/blob-client.mjs'],bundle:true,format:'iife',outfile:'dist/blob-client.js',minify:true,target:'es2022'});
