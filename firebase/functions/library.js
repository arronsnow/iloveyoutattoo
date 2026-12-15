// The original public files are the recovery set. New uploads go directly
// through the editor's scoped publishing paths and never enter this set.
import {readFile} from 'node:fs/promises';
import {bucket,db,studioProject} from './services.js';
import {digest,requireOk,requireOwner} from './model.js';

const files=JSON.parse(await readFile(new URL('./shared/originals.json',import.meta.url),'utf8'));
const inventory=new Map(files.map(r=>[r.path,r]));
const prefix='studio-originals-v1/';
const verified=db.doc('studioSetup/mediaVerification');
const matches=(row,bytes)=>bytes?.length===row.bytes&&digest(bytes)===row.sha256;
const source=row=>'/initial-media/'+row.file;
const object=row=>bucket().file(prefix+row.file);
// A replacement can have exactly the same length as the verified photo.
// Bind proof to the immutable object generation as well as the release hash.
const proofFor=(row,meta)=>meta?.generation&&Number(meta.size)===row.bytes?
  row.sha256+':'+String(meta.generation):null;

async function backup(row){
  // The release host and paths come exclusively from the server build.
  if(process.env.FIRESTORE_EMULATOR_HOST||process.env.STUDIO_PRIVATE_PREVIEW==='1'){
    return readFile(new URL('../site/initial-media/'+row.file,import.meta.url));
  }
  requireOk(/^[a-z0-9-]+$/.test(studioProject),'Check Firebase project configuration.',503);
  const r=await fetch('https://'+studioProject+'.web.app'+source(row),{redirect:'error',signal:AbortSignal.timeout(15000)});
  requireOk(r.ok,'The initial Hosting release is unavailable. Finish the release and retry.',503);
  return Buffer.from(await r.arrayBuffer());
}
export async function serveOriginal(path,res){
  const row=inventory.get(path);
  if(!row)return false;
  let bytes;
  try{[bytes]=await object(row).download();}
  catch(e){
    if(Number(e.code)!==404)throw e;
  }
  if(!matches(row,bytes)){
    // Never fill the bucket from a visitor request. Use the reviewed
    // fallback during initial setup or if a file is missing or damaged.
    res.set('Cache-Control','no-store').redirect(302,source(row));
    return true;
  }
  res.set('Content-Type',row.mime).set('Cache-Control','public,max-age=86400,immutable').send(bytes);
  return true;
}

async function verifyOne(row){
  const dest=object(row);
  let meta;
  try{[meta]=await dest.getMetadata();}
  catch(err){
    if(Number(err.code)!==404)throw err;
    const bytes=await backup(row);
    requireOk(matches(row,bytes),'The release and the original photo list differ. Check the release.',409);
    try{
      await dest.save(bytes,{contentType:row.mime,resumable:false,preconditionOpts:{ifGenerationMatch:0}});
    }catch(err){if(Number(err.code)!==412)throw err;}
    [meta]=await dest.getMetadata();
  }
  const proof=proofFor(row,meta);
  const [current]=await dest.download();
  requireOk(proof&&matches(row,current),'Storage differs at '+row.file+'. No file was overwritten.',409);
  return {...row,proof};
}
// Called only by the authenticated owner route or the staging operator's
// local import. Neither routine is an exported HTTP function.
export async function originalStatus(){
  const [proof,[objects]]=await Promise.all([verified.get(),bucket().getFiles({prefix})]);
  const checks=proof.data()?.checks||{};
  const present=new Map(objects.map(f=>[f.name,f.metadata]));
  return {files:files.map(r=>{
    const proof=proofFor(r,present.get(prefix+r.file));
    return {path:r.path,file:r.file,ready:!!proof&&checks[r.file]===proof};
  })};
}
export async function verifyBatch(paths){
  requireOk(Array.isArray(paths)&&paths.length>0&&paths.length<=6&&
    new Set(paths).size===paths.length,'Choose one to six originals.');
  const group=paths.map(path=>inventory.get(path));
  requireOk(group.every(Boolean),'Unknown original asset.');
  const result=await Promise.all(group.map(verifyOne));
  await verified.set({checks:Object.fromEntries(result.map(r=>[r.file,r.proof]))},{merge:true});
  return {verified:result.map(r=>r.path)};
}
export async function library(actor,method,body){
  requireOwner(actor);
  requireOk(process.env.STUDIO_SPARK_LOCAL!=='1','Use the hosted editor to manage cloud files.',409);
  if(method==='GET')return originalStatus();
  requireOk(method==='POST','Unsupported action.',405);
  return verifyBatch(body?.files);
}
