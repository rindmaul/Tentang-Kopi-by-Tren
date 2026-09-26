const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=__dirname;
const three=path.resolve(root,'../../node_modules/three');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.glb':'model/gltf-binary','.png':'image/png'};
http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  const vendor=url.pathname.startsWith('/vendor/three/');
  const base=vendor?three:root;
  const name=vendor?url.pathname.slice('/vendor/three/'.length):url.pathname==='/'?'preview.html':url.pathname.slice(1);
  const file=path.resolve(base,name);
  if(!file.startsWith(base+path.sep)){res.writeHead(403);res.end();return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});
}).listen(4176,'127.0.0.1',()=>console.log('TREN Lite preview: http://127.0.0.1:4176'));
