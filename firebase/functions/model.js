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
const sharedGalleries=new Set(['shop','guests','store','events','zoie-piercing']);
export function artistScope(team,id){
  const artist=team.find(a=>a.slug===id);
  const gallery=artist?.gallery||artist?.slug;
  requireOk(slug(id)&&slug(gallery)&&!sharedGalleries.has(gallery)&&
    team.filter(a=>(a.gallery||a.slug)===gallery).length===1,
    'Ask the owner to check this artist’s portfolio assignment.',403);
  const scope={[gallery]:null};
  if(id==='zoie')scope['zoie-piercing']=null;
  return scope;
}
const photoRecord=p=>typeof p==='string'?{src:p}:p;
const editableProfile=new Set(['name','photo','portraitFocus','pos','ig','style','hours','walkIns','bio','walkToday','walkDate','opening']);
const photoFields=new Set(['kind','freshSrc','title','status','size','price','tags','spotlight','instagram','caption','collection']);
const omit=(record,keys)=>Object.fromEntries(Object.entries(record).filter(([k])=>!keys.has(k)));
export function assertWrite(actor,path,old,doc,{uploaded=[],portfolio}={}){
  if(path==='data/aftercare.json'){
    requireOk(actor.role==='owner'&&actor.canApproveCare===true,'Only the shop owner can approve aftercare.',403);
    const issue=StudioLinks.careIssue(doc,old);
    requireOk(!issue,issue);
    return;
  }
  if(actor.role==='owner')return;
  const deny=ok=>requireOk(ok,'This login cannot edit that content.',403);
  deny(actor.role==='artist'&&slug(actor.artist));
  if(path==='data/artists.json'){
    deny(Array.isArray(old)&&Array.isArray(doc)&&doc.length===old.length);
    let found=false;
    const allowed=new Set(editableProfile);
    if(actor.artist==='zoie')allowed.add('piercingIntro');
    for(let i=0;i<old.length;i++){
      const a=old[i],b=doc[i];
      if(a.slug!==actor.artist)deny(isDeepStrictEqual(a,b));
      else{
        found=true;
        deny(isDeepStrictEqual(omit(a,allowed),omit(b,allowed)));
        if(b.photo&&a.photo!==b.photo)deny(portfolio?.photos.some(p=>photoRecord(p).src===b.photo));
        for(const k of allowed){
          if(isDeepStrictEqual(a[k],b[k])||b[k]===undefined)continue;
          if(k==='bio')deny(Array.isArray(b[k])&&b[k].every(s=>typeof s==='string'));
          else if(k==='portraitFocus'&&map(b[k]))deny(Number.isFinite(b[k].x)&&Number.isFinite(b[k].y));
          else deny(typeof b[k]==='string');
        }
        if(b.ig&&b.ig!==a.ig)deny(/^@?[a-z0-9._]{1,30}$/i.test(b.ig));
      }
    }
    deny(found);return;
  }
  deny(!!old&&Object.keys(actor.galleries||{}).some(id=>path==='data/galleries/'+id+'.json'));
  const {photos:before,...meta}=old,{photos:after,...next}=doc;
  deny(isDeepStrictEqual(meta,next)&&Array.isArray(before)&&Array.isArray(after));
  const sources=new Map(before.map(photoRecord).map(p=>[p.src,p]));
  const originals=new Set(sources.keys());
  for(const entry of after){
    const p=photoRecord(entry),prior=sources.get(p.src);
    if(!prior){deny(uploaded.includes(p.src));continue;}
    deny(isDeepStrictEqual(omit(prior,photoFields),omit(p,photoFields)));
    if(p.freshSrc)deny(originals.has(p.freshSrc));
    for(const k of photoFields)if(p[k]!==undefined&&!isDeepStrictEqual(p[k],prior[k]))deny(typeof p[k]==='string');
    sources.delete(p.src);
  }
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
  if(path==='data/aftercare.json'){
    const issue=StudioLinks.careIssue(doc);
    requireOk(!issue,issue);
  }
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
