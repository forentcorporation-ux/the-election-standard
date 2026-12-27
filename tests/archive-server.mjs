import worker from '../worker/index.js';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const env={ASSETS:{async fetch(request){
 const url=new URL(request.url);
 let file=url.pathname==='/'?'/index.html':url.pathname;
 if(file==='/midterms'||file==='/midterms.html')return Response.redirect(new URL('/results-2026'+url.search,url),301);
 if(!file.includes('.'))file+='.html';
 const type={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',svg:'image/svg+xml'}[file.split('.').pop()];
 try{return new Response(await readFile('dist'+file),{headers:{'Content-Type':(type||'application/octet-stream')+'; charset=utf-8'}})}
 catch{return new Response('missing',{status:404})}
}}};
createServer(async(req,res)=>{
 try{
 const result=await worker.fetch(new Request('http://127.0.0.1:8788'+req.url),env);
 res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch(e){console.error(e);res.writeHead(500);res.end()}
}).listen(8788,'127.0.0.1');
