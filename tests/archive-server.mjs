import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {env} from '../scripts/preview.mjs';
import {onRequest} from '../functions/[[path]].js';
const redirects=(await readFile('dist/_redirects','utf8')).trim().split('\n').map(line=>line.split(/\s+/));
const {include}=JSON.parse(await readFile('dist/_routes.json'));
createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://127.0.0.1:8788');
  const request=new Request(url);
  const redirect=redirects.find(([from])=>from===url.pathname);
  const routed=include.some(path=>path.endsWith('*')?url.pathname.startsWith(path.slice(0,-1)):url.pathname===path);
  const result=redirect?Response.redirect(new URL(redirect[1]+url.search,url),Number(redirect[2])):
    routed?await onRequest({request,env}):await env.ASSETS.fetch(request);
  res.writeHead(result.status,Object.fromEntries(result.headers));
  res.end(Buffer.from(await result.arrayBuffer()));
 }catch(e){console.error(e);res.writeHead(500);res.end()}
}).listen(8788,'127.0.0.1');
