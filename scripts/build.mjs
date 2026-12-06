import {cp,mkdir,rm} from 'node:fs/promises';
import {build} from 'esbuild';
import './build-shared-modules.mjs';
await build({entryPoints:['frontend/blob-client.mjs'],bundle:true,format:'iife',outfile:'dist/blob-client.js',minify:true,target:'es2022'});

const pdfRoot=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const pdfOutput=new URL('../dist/vendor/pdfjs/',import.meta.url);
await rm(pdfOutput,{recursive:true,force:true});
await mkdir(pdfOutput,{recursive:true});
for(const name of ['cmaps','standard_fonts','wasm','LICENSE'])await cp(new URL(name,pdfRoot),new URL(name,pdfOutput),{recursive:true});
for(const name of ['pdf.min.mjs','pdf.worker.min.mjs'])await cp(new URL('build/'+name,pdfRoot),new URL(name,pdfOutput));
