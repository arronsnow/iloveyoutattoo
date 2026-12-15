// Copy only public uploads after the live site has published its galleries.
// No credentials are forwarded. Visitors cannot request a write or a remote fetch.
import {createHash} from 'node:crypto';

const prefix='pages-published-v1/';
const origin='https://iloveyou.tattoo/';
const types={jpeg:'image/jpeg',jpg:'image/jpeg',png:'image/png',webp:'image/webp'};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const segments=/^images\/(?:[a-zA-Z0-9 _-]{1,100}\/){1,4}upload_[a-z0-9]{6,14}_[a-z0-9]{1,8}\.(jpeg|jpg|png|webp)$/;
export const publishedType=path=>types[segments.exec(path)?.[1]]||null;

async function get(path,limit){
  const response=await fetch(new URL(path,origin),{redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok||Number(response.headers.get('content-length'))>limit)throw Error('Source unavailable.');
  let size=0;
  const parts=[];
  for await (const part of response.body){
    size+=part.length;
    if(size>limit)throw Error('Source too large.');
    parts.push(part);
  }
  return Buffer.concat(parts,size);
}
export function publishedPaths(galleries){
  const paths=new Set();
  for(const gallery of galleries){
    if(!Array.isArray(gallery?.photos))continue;
    for(const entry of gallery.photos){
      const src=typeof entry==='string'?entry:entry?.src;
      if(typeof src==='string'&&src.startsWith('/')&&publishedType(src.slice(1)))paths.add(src.slice(1));
    }
  }
  return [...paths];
}
export function validBytes(bytes,type){
  if(!bytes||bytes.length>6000000||bytes.length<12)return false;
  if(type==='image/jpeg')return bytes.subarray(0,3).toString('hex')==='ffd8ff';
  if(type==='image/png')return bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a';
  return type==='image/webp'&&bytes.toString('latin1',0,4)==='RIFF'&&bytes.toString('latin1',8,12)==='WEBP';
}
export async function copyPublished(bucket,request=get){
  const json=async path=>JSON.parse((await request(path,1000000)).toString());
  const roster=await json('data/artists.json');
  const names=new Set(['shop','guests','events','store','zoie-piercing']);
  for(const artist of roster.slice(0,80)){
    const slug=artist?.gallery||artist?.slug;
    if(typeof slug==='string'&&/^[a-z0-9-]{1,100}$/.test(slug))names.add(slug);
  }
  const groups=[];
  let unavailable=0;
  for(let i=0;i<names.size;i+=8){
    const albums=await Promise.allSettled([...names].slice(i,i+8).map(id=>json('data/galleries/'+id+'.json')));
    for(const r of albums)if(r.status==='fulfilled')groups.push(r.value);else unavailable++;
  }
  const paths=publishedPaths(groups);
  if(!paths.length)return {copied:0,remaining:0,unavailable};
  const [existing]=await bucket.getFiles({prefix});
  const already=new Set(existing.map(f=>f.name));
  const todo=paths.filter(path=>!already.has(prefix+path));
  let copied=0;
  for(let i=0;i<Math.min(96,todo.length);i+=4){
    await Promise.all(todo.slice(i,i+4).map(async path=>{
      try{
        const type=publishedType(path);
        const bytes=await request(path,6000000);
        if(!validBytes(bytes,type))throw Error('Invalid photo.');
        const dest=bucket.file(prefix+path),digest=hash(bytes);
        await dest.save(bytes,{resumable:false,contentType:type,validation:'crc32c',
          metadata:{metadata:{sha256:digest}},preconditionOpts:{ifGenerationMatch:0}});
        const [stored]=await dest.download();
        if(hash(stored)!==digest)throw Error('Verification failed.');
        copied++;
      }catch{unavailable++;}
    }));
  }
  return {copied,remaining:todo.length-copied,unavailable};
}
export async function servePublished(path,res,bucket){
  const type=publishedType(path);
  if(!type)return false;
  const src=bucket.file(prefix+path);
  try{
    const [meta]=await src.getMetadata();
    if(meta.contentType!==type||Number(meta.size)>6000000||!meta.metadata?.sha256)return false;
    const [bytes]=await src.download();
    if(!validBytes(bytes,type)||hash(bytes)!==meta.metadata.sha256)return false;
    res.set('Content-Type',type).set('Cache-Control','public,max-age=86400,immutable').send(bytes);
    return true;
  }catch(e){
    if(Number(e.code)===404)return false;
    throw e;
  }
}
