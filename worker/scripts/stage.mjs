/* Local rehearsal for the entire site and owner Worker. All changes, passwords,
   sessions, history and images live in this process and vanish on exit. */
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {extname} from 'node:path';
import worker from '../src/index.js';
import {hashPassword} from '../src/auth.js';

const root=new URL('../../',import.meta.url);
const key=()=>randomBytes(20).toString('hex');
const email='owner@studio.test',password=randomBytes(16).toString('hex');
const kv=new Map([['user:'+email,JSON.stringify({role:'owner',name:'Test owner',...(await hashPassword(password))})]]);
const USERS={
  async get(k,type){const v=kv.get(k);return v&&type==='json'?JSON.parse(v):v??null;},
  async put(k,v){kv.set(k,v);},async delete(k){kv.delete(k);},
  async list({prefix=''}){return {keys:Array.from(kv.keys()).filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true};}
};
const env={USERS,SESSION_SECRET:key(),GITHUB_BRANCH:'rehearsal',GITHUB_OWNER:'local',GITHUB_REPO:'preview'};
const revisions=new Map(),blobs=new Map(),trees=new Map(),history=[];
let current=key();
revisions.set(current,{sha:current,files:[],snapshot:new Map()});
async function fromFiles(path,revision=current){
  const edit=revisions.get(revision)?.snapshot.get(path);
  if(edit)return Buffer.from(edit.content,edit.encoding==='base64'?'base64':'utf8');
  if(!/^[a-zA-Z0-9_ .@/-]+$/.test(path)||path.includes('..')||path.startsWith('/')||path.includes('\\'))throw Error('Bad path');
  return readFile(new URL(path,root));
}
// Run only as a separate CLI process. No call can reach a remote repository.
globalThis.fetch=async(raw,init={})=>{
  const url=new URL(raw);
  const json=(v,status=200)=>Response.json(v,{status});
  const base='/repos/local/preview/';
  if(url.host!=='api.github.com'||!url.pathname.startsWith(base))throw Error('Offline staging only');
  const path=decodeURIComponent(url.pathname.slice(base.length));
  const body=init.body?JSON.parse(init.body):{};
  const sha=key();
  if(path==='git/ref/heads/rehearsal')return json({object:{sha:current}});
  if(path.startsWith('contents/')){
    const rev=url.searchParams.get('ref');
    try{return json({content:(await fromFiles(path.slice(9),rev==='rehearsal'?current:rev)).toString('base64')});}
    catch{return json({},404);}
  }
  if(path.startsWith('git/commits/'))return json({tree:{sha:path.split('/').pop()}});
  if(path==='git/blobs'){blobs.set(sha,body);return json({sha});}
  if(path==='git/trees'){trees.set(sha,body);return json({sha});}
  if(path==='git/commits'){
    const {base_tree,tree}=trees.get(body.tree);
    const snapshot=new Map(revisions.get(base_tree).snapshot);
    const files=[];
    for(const f of tree){
      let status='modified';
      try{await fromFiles(f.path,base_tree);}catch{status='added';}
      files.push({filename:f.path,status});
      snapshot.set(f.path,f.sha?blobs.get(f.sha):{content:f.content});
    }
    revisions.set(sha,{sha,files,snapshot,parents:[{sha:base_tree}],commit:{message:body.message,committer:{date:new Date().toISOString()}}});
    return json({sha});
  }
  if(path==='git/refs/heads/rehearsal'){
    if(body.force||revisions.get(body.sha)?.parents[0].sha!==current)return json({},409);
    current=body.sha;history.unshift(current);return json({ok:true});
  }
  const details=id=>{const {snapshot,...data}=revisions.get(id);return data;};
  if(path==='commits')return json(history.slice(0,30).map(details));
  if(path.startsWith('commits/'))return json(details(path.slice(8)));
  return json({},404);
};

const types={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',webm:'video/webm',xml:'application/xml',svg:'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{
    const url=new URL(req.url,env.ALLOWED_ORIGIN);
    if('http://'+req.headers.host!==env.ALLOWED_ORIGIN||url.origin!==env.ALLOWED_ORIGIN||
        (req.headers.origin&&req.headers.origin!==env.ALLOWED_ORIGIN)){res.writeHead(403);return res.end();}
    if(url.pathname.startsWith('/api/')){
      const chunks=[];let bytes=0;
      for await(const c of req){bytes+=c.length;if(bytes>32000000){res.writeHead(413);return res.end();}chunks.push(c);}
      const request=new Request(env.ALLOWED_ORIGIN+url.pathname.slice(4),{method:req.method,headers:req.headers,body:bytes?Buffer.concat(chunks):undefined});
      const response=await worker.fetch(request,env);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    let p=decodeURIComponent(url.pathname.slice(1));
    if(!p||p.endsWith('/'))p+='index.html';
    const type=types[extname(p).slice(1)];
    if(!type||p.includes('..')||p.startsWith('worker/')||p.startsWith('.')||p.includes('/.'))throw Error('Missing');
    let data=await fromFiles(p);
    if(p==='js/admin-config.js')data='window.ILY_ADMIN_API=location.origin+"/api";';
    if(type==='text/html'){
      res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; frame-src 'self' about:; connect-src 'self'; form-action 'self'");
      if(!p.startsWith('admin/'))data=data.toString().replace('<head>',`<head><script>
        window.ILYTPreview=true;
        document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.origin!==location.origin)e.preventDefault();},true);
      </script>`);
    }
    res.setHeader('Content-Type',type);res.end(data);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.PORT||0),'127.0.0.1',()=>{
  env.ALLOWED_ORIGIN='http://127.0.0.1:'+server.address().port;
  console.log('Private rehearsal only. No changes are written to GitHub.');
  console.log(env.ALLOWED_ORIGIN+'/admin/');
  console.log(email);
  console.log(password);
});
