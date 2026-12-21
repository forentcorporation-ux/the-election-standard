// Local adapter for the production Worker. Start through sites-preview.
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import worker from '../worker/index.js';
export const env={ASSETS:{async fetch(request){
 let pathname=decodeURIComponent(new URL(typeof request==='string'?request:request.url).pathname);
 let file=path.resolve('dist','.'+pathname);
 if(!file.startsWith(path.resolve('dist')+path.sep)&&file!==path.resolve('dist'))return new Response('Not found',{status:404});
 try{if((await stat(file)).isDirectory())file=await stat(file+'.html').then(()=>file+'.html',()=>path.join(file,'index.html'));}catch{if(!path.extname(file))file+='.html';}
 try{const body=await readFile(file),extension=path.extname(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.xml':'application/xml','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'}[extension]||'application/octet-stream';return new Response(body,{headers:{'Content-Type':type}});}catch{return new Response('Not found',{status:404});}
}}};
if(process.argv[1]===new URL(import.meta.url).pathname)http.createServer(async(req,res)=>{
 try{const result=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method}),env);res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));}catch(e){console.error(e);res.writeHead(500);res.end('Request failed');}
}).listen(Number(process.env.PORT||4173),'0.0.0.0',()=>console.log('Election routes preview ready'));
