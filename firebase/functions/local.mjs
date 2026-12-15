// Only for the private developer preview. Excluded from the deployed Functions.
import express from 'express';
import {fileURLToPath} from 'node:url';
export function localGateway(config,handler,{storage=false}={}){
  const app=express();
  const host='127.0.0.1:5080',origin='http://'+host;
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    res.set('Cache-Control','no-store').set('X-Content-Type-Options','nosniff')
      .set('Content-Security-Policy',"frame-ancestors 'self'").set('Referrer-Policy','no-referrer');
    if(req.headers.host!==host || (req.headers.origin&&req.headers.origin!==origin) ||
        (!['GET','HEAD'].includes(req.method)&&req.headers.origin!==origin))
      return res.status(403).json({error:'Open the staging site on this computer.'});
    next();
  });
  app.get('/__/firebase/init.json',(_req,res)=>res.json(config));
  app.use(express.static(fileURLToPath(new URL('../site/',import.meta.url)),{cacheControl:false}));
  app.use(express.json({limit:storage?'30mb':'4mb'}));
  app.use((req,res,next)=>{
    if(req.method==='POST'&&/^\/api\/(requests|activity)\/?$/.test(req.path))
      return res.status(409).json({error:'Visitor submissions are disabled in staging.'});
    if(!storage&&req.method==='POST'&&(/^\/api\/upload\/?$/.test(req.path)||Object.keys(req.body?.images||{}).length))
      return res.status(409).json({error:'Photo uploads are disabled in the Spark rehearsal.'});
    next();
  });
  app.use(handler);
  return app;
}
