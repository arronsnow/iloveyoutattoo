import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {refs,db,bucket} from './services.js';
import {artistScope,digest,validPath,mediaPath,requireOk,requireOwner,key,validate,assertWrite,map,image,slug} from './model.js';
export const content=path=>refs.content.doc(key(path));
const unpack=s=>s.exists?JSON.parse(s.data().payload):null;
export async function read(path){
  requireOk(validPath(path),'Page not found.',404);
  const result=unpack(await content(path).get());
  requireOk(result,'Page not found.',404);
  return result;
}
export async function picture(path,res){
  requireOk(mediaPath.test(path),'Image not found.',404);
  const doc=await refs.media.doc(key(path)).get();
  requireOk(doc.exists,'Image not found.',404);
  const {object,mime}=doc.data();
  const [data]=await bucket().file(object).download();
  res.set('Content-Type',mime).set('Cache-Control','public,max-age=86400,immutable').send(data);
}
async function upload(images,docs){
  const allowed=new Set();
  for(const [path,doc] of docs)if(path.startsWith('data/galleries/')){
    for(const photo of doc.photos){
      if(typeof photo==='string')allowed.add(photo);
      else {allowed.add(photo.src);if(photo.thumb)allowed.add(photo.thumb);}
    }
  }
  const entries=Object.entries(images);
  requireOk(entries.length<=60,'Publish at most 30 full-size uploads and their previews at once.');
  const files=entries.map(([src,url])=>{
    requireOk(allowed.has(src),'Unreferenced image.');
    const path=src.slice(1);
    const {bytes,mime}=image(path,url);
    const object='studio/'+digest(path)+'/'+digest(bytes);
    return {path,object,mime,bytes};
  });
  for(let n=0;n<files.length;n+=4){
    await Promise.all(files.slice(n,n+4).map(async f=>{
      try{
        await bucket().file(f.object).save(f.bytes,{resumable:false,contentType:f.mime,preconditionOpts:{ifGenerationMatch:0}});
      }catch(e){if(Number(e.code)!==412)throw e;}
    }));
  }
  return files;
}
export async function publish(actor,{files,expected,images={}},artistUpload=false){
  requireOk(map(files)&&map(expected)&&map(images)&&Object.keys(files).length>0,'Empty update.');
  const docs=[];
  for(const [path,raw] of Object.entries(files)){
    requireOk(validPath(path)&&typeof raw==='string'&&Object.hasOwn(expected,path),'Reload the editor to review this update.');
    let doc;
    try{doc=JSON.parse(raw);}catch{requireOk(false,'Invalid content.');}
    docs.push([path,validate(path,doc)]);
    if(artistUpload)assertWrite(actor,path,expected[path],doc,{uploaded:Object.keys(images)});
  }
  requireOk(docs.length<=70,'Split this update into smaller batches.');
  if(Object.keys(images).length&&!artistUpload)requireOwner(actor);
  const stored=await upload(images,docs);
  const change=refs.history.doc();
  await db.runTransaction(async tx=>{
    const current=await tx.get(refs.staff.doc(actor.uid));
    requireOk(current.exists&&isDeepStrictEqual(current.data(),actor.record),'Staff permissions changed. Sign in again.',403);
    let portfolio;
    if(actor.role==='artist'){
      const roster=unpack(await tx.get(content('data/artists.json')));
      const scope=artistScope(roster,actor.artist);
      requireOk(isDeepStrictEqual(scope,actor.galleries),'Your portfolio assignment changed. Sign in again.',403);
      if(docs.some(([path])=>path==='data/artists.json')){
        const member=roster.find(a=>a.slug===actor.artist);
        portfolio=unpack(await tx.get(content('data/galleries/'+(member.gallery||member.slug)+'.json')));
      }
    }
    const before=await tx.getAll(...docs.map(([path])=>content(path)));
    const existing=stored.length?await tx.getAll(...stored.map(f=>refs.media.doc(key(f.path)))):[];
    for(const entry of existing)requireOk(!entry.exists,'An image already exists at this address.',409);
    docs.forEach(([path,after],i)=>{
      const old=unpack(before[i]);
      requireOk(old!==null||path.startsWith('data/galleries/'),'Set up the initial studio content first.',409);
      assertWrite(actor,path,old,after,{portfolio,uploaded:stored.map(f=>'/'+f.path)});
      requireOk(isDeepStrictEqual(old,expected[path]),'Another editor changed this content. Reload and review the latest version.',409);
    });
    // A provider can be created and linked in the same publication. Verify
    // against the final versions, including unchanged documents, before writes.
    const edits=new Map(docs),siteKey='data/site.json',storeKey='data/store.json';
    if(edits.has(siteKey)||edits.has(storeKey)){
      const final=async path=>edits.has(path)?edits.get(path):unpack(await tx.get(content(path)));
      const [settings,products]=await Promise.all([final(siteKey),final(storeKey)]);
      requireOk(settings&&products,'Reload the catalog before publishing.',409);
      const issue=StudioCatalog.check(products,settings);
      requireOk(!issue,issue);
    }
    docs.forEach(([path,after],i)=>{
      const payload=JSON.stringify(after);
      tx.set(content(path),{path,payload});
      const prev=before[i].data()?.payload??'null';
      tx.create(change.collection('before').doc(key(path)),{payload:prev});
      tx.create(change.collection('after').doc(key(path)),{payload});
    });
    for(const {path,object,mime} of stored)tx.create(refs.media.doc(key(path)),{object,mime});
    tx.create(change,{paths:docs.map(([path])=>path),title:artistUpload?'Photo upload':'Studio update',
      by:actor.name||'Studio staff',date:new Date().toISOString()});
  });
  return {ok:true,sha:change.id,files:docs.length};
}
export async function addPhoto(actor,{gallery,dataUrl,caption,destination}){
  requireOk(slug(gallery)&&typeof dataUrl==='string','Select an image.');
  requireOk(actor.role==='owner'||Object.hasOwn(actor.galleries,gallery),'This gallery is unassigned.',403);
  const path='data/galleries/'+gallery+'.json';
  const before=await read(path);
  const ext=/^data:image\/(jpeg|png|webp);/.exec(dataUrl)?.[1];
  const src='/images/'+gallery+'/studio_'+randomUUID()+'.'+ext;
  const ph={src,added:Discovery.now().slice(0,10),caption:typeof caption==='string'?caption.slice(0,250):''};
  if(destination){
    requireOk(slug(destination),'Invalid destination.');
    if(gallery==='events')ph.eventId=destination;
    else if(gallery==='store')ph.productId=destination;
    else if(gallery==='zoie-piercing'&&['ears','face','jewelry'].includes(destination))ph.collection=destination;
    else if(['flash','healed','unlisted'].includes(destination))ph.kind=destination;
    else requireOk(false,'Unknown destination.');
  }
  const after={...before,photos:[...before.photos,ph]};
  const result=await publish(actor,{files:{[path]:JSON.stringify(after)},expected:{[path]:before},images:{[src]:dataUrl}},true);
  return {...result,path:src,photos:after.photos};
}
export async function history(actor,id){
  requireOwner(actor);
  if(!id){
    const snapshot=await refs.history.orderBy('date','desc').limit(30).get();
    return {list:snapshot.docs.map(doc=>({id:doc.id,...doc.data()}))};
  }
  requireOk(/^[a-zA-Z0-9]{20}$/.test(id),'Invalid update.');
  const change=refs.history.doc(id),doc=await change.get();
  requireOk(doc.exists,'Update missing.',404);
  const paths=doc.data().paths;
  const rows=await db.getAll(...paths.flatMap(path=>['before','after'].map(v=>change.collection(v).doc(key(path)))));
  return {changes:paths.map((path,i)=>({path,before:unpack(rows[2*i]),after:unpack(rows[2*i+1])}))};
}
