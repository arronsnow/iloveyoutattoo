import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import './shared/discovery.js';
import './shared/catalog.js';
import './shared/connections.js';
export const key=path=>Buffer.from(path).toString('base64url');
export const digest=data=>createHash('sha256').update(data).digest('hex');
export const slug=s=>typeof s==='string' && s.length<=100 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);
export const documentPath=/^data\/(artists|site|theme|sections|reviews|events|store|aftercare|galleries\/[a-z0-9-]{1,100})\.json$/;
export const mediaPath=/^images\/(?:[a-zA-Z0-9 _-]+\/)+studio_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(webp|jpeg|png)$/;
export const map=v=>!!v && typeof v==='object' && !Array.isArray(v);
export function requireOk(ok,message='Check your changes.',status=400){
  if(!ok)throw Object.assign(new Error(message),{status,studioError:true});
}
export function requireOwner(user){
  requireOk(user?.role==='owner','Owner access required.',403);
}
export function validPath(path) {
  return documentPath.test(path) && !path.includes('..');
}
export function assertWrite(actor,path,old,doc){
  if(actor.role==='owner')return;
  const allowed=actor.role==='artist' && !!actor.artist;
  const deny=ok=>requireOk(ok,'This login cannot edit that content.',403);
  deny(allowed);
  if(path==='data/artists.json'){
    deny(Array.isArray(old)&&Array.isArray(doc)&&doc.length===old.length);
    let found=false;
    for(let i=0;i<old.length;i++){
      const a=old[i],b=doc[i];
      if(a.slug!==actor.artist)deny(isDeepStrictEqual(a,b));
      else{
        found=true;
        const locked=record=>Object.fromEntries(Object.entries(record).filter(([k])=>
          !['name','photo','portraitFocus','pos','ig','style','role','hours','walkIns','bio','piercingIntro'].includes(k)));
        deny(isDeepStrictEqual(locked(a),locked(b)));
      }
    }
    deny(found);return;
  }
  deny(!!old && Object.keys(actor.galleries||{}).some(id=>path==='data/galleries/'+id+'.json'));
}
function checkInput(value){
  if(value && typeof value==='object'){
    for(const [name,item] of Object.entries(value)){
      requireOk(!['__proto__','prototype','constructor'].includes(name),'Invalid field name.');
      requireOk(!/^(password|accessToken|refreshToken|clientSecret|privateKey|apiSecret|serviceAccount)$/i.test(name),'Do not publish private credentials.');
      checkInput(item);
    }
  }
}
export function validate(path,doc){
  requireOk(validPath(path),'Unknown document.');
  requireOk(Buffer.byteLength(JSON.stringify(doc))<770000,'This gallery is too large. Split it into smaller collections.',413);
  checkInput(doc);
  const list=/^data\/(artists|events|aftercare|store)\.json$/.test(path);
  requireOk(list?Array.isArray(doc)&&doc.every(map):map(doc),'Unexpected document structure.');
  if(path==='data/site.json'){
    const problem=StudioLinks.check(doc);
    requireOk(!problem,problem);
    requireOk(Array.isArray(doc.hours)&&typeof doc.name==='string','Check the studio name and hours.');
  }
  if(path==='data/store.json'){
    const problem=StudioCatalog.check(doc);requireOk(!problem,problem);
  }
  if(path==='data/artists.json'){
    requireOk(new Set(doc.map(a=>a.slug)).size===doc.length && doc.every(a=>slug(a.slug)&&a.name&&(!a.gallery||slug(a.gallery))&&
      (!a.bio||Array.isArray(a.bio))&&(!a.photo||/^(?:\/images\/[a-zA-Z0-9 _./-]+|[a-zA-Z0-9 _.-]+)$/.test(a.photo)&&!a.photo.includes('..'))),'Check names, IDs and portraits.');
  }
  if(path.startsWith('data/galleries/')){
    requireOk(Array.isArray(doc.photos),'Invalid gallery.');
    const photos=doc.photos.map(p=>typeof p==='string'?{src:p}:p);
    requireOk(photos.every(p=>map(p)&&[p.src,...(p.thumb?[p.thumb]:[])].every(s=>
      typeof s==='string' && /^\/images\/[a-zA-Z0-9 _./-]+$/.test(s)&&!s.includes('..'))),'Invalid photo path.');
    const problem=Discovery.problem(photos);requireOk(!problem,problem);
  }
  return doc;
}
export function image(path,url){
  const type=mediaPath.exec(path)?.[1];
  requireOk(type && typeof url==='string'&&url.startsWith('data:image/'+type+';base64,'),'Select a JPEG, PNG or WebP photo.');
  const data=url.split(',')[1];
  requireOk(data && data.length<=8000000 && /^[a-zA-Z0-9+/]+={0,2}$/.test(data),'Image exceeds the upload limit or is invalid.');
  const bytes=Buffer.from(data,'base64');
  requireOk(type==='jpeg'?bytes.slice(0,3).toString('hex')==='ffd8ff':type==='png'?
    bytes.slice(0,8).toString('hex')==='89504e470d0a1a0a':
    bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP','Invalid image file.');
  return {bytes,mime:'image/'+type};
}
export const requestTypes={tattoo:'tattooForm',piercing:'piercingForm',guest:'guestForm'};
export const statuses=['New','In touch','Scheduled','Closed'];
export function parseInquiry(input){
  const text=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
  const name=text(input.name,90),email=text(input.email,180).toLowerCase(),description=text(input.description,1800);
  requireOk(typeof input.type==='string'&&Object.hasOwn(requestTypes,input.type)&&input.consent===true&&!input.website&&name&&description&&
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),'Complete the contact fields and consent box.');
  return {name,email,description,type:input.type,status:'New',created:new Date().toISOString()};
}
