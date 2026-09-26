const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),three=path.resolve(__dirname,'../../node_modules/three');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.glb':'model/gltf-binary','.png':'image/png'};
http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');const vendor=u.pathname.startsWith('/vendor/three/');
 const base=vendor?three:root,name=vendor?u.pathname.slice(14):u.pathname==='/'?'tren-products/preview.html':u.pathname.slice(1),file=path.resolve(base,name);
 if(!file.startsWith(base+path.sep)){res.writeHead(403);res.end();return;}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});
}).listen(4177,'127.0.0.1',()=>console.log('TREN products: http://127.0.0.1:4177'));
