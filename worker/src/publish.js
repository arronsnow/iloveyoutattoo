/* A single public revision for an owner's reviewed edits and images.
   An artist continues to use the separately scoped /save and /upload routes. */
import '../../js/catalog.js';
import '../../js/discovery.js';
import '../../js/connections.js';
import { commitFiles, readFile, head } from './github.js';

export const jsonKey = /^data\/(artists|site|theme|sections|reviews|events|store|aftercare|galleries\/[a-z0-9-]+)\.json$/;
const mediaKey = /^\/images\/(?:[a-zA-Z0-9 _-]+\/)+studio_[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpeg|webp|png)$/;
const conflict = 'Someone changed this content after you opened it. Keep this tab open, compare the latest website in another tab and reapply your edits there.';
const bad = (error, status = 400) => ({error, status});
const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
function parsePhoto(src, url) {
  const ext = mediaKey.exec(src)?.[1];
  if (!ext || typeof url !== 'string' || !url.startsWith('data:image/' + ext + ';base64,')) return null;
  const payload = url.slice(url.indexOf(',') + 1);
  if (!payload || payload.length > 8000000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload) || payload.length % 4) return null;
  const bytes = atob(payload.slice(0,24));
  if (ext === 'jpeg' && !bytes.startsWith('\xff\xd8\xff')) return null;
  if (ext === 'png' && !bytes.startsWith('\x89PNG\r\n\x1a\n')) return null;
  if (ext === 'webp' && !(bytes.startsWith('RIFF') && bytes.slice(8,12)==='WEBP')) return null;
  return { content: payload, encoding:'base64' };
}

// Match host registrations and checkout links at the exact revision that
// will be used as the commit parent, even if only one document was edited.
export async function paymentIssue(env,files,revision,expected) {
  const site='data/site.json',store='data/store.json';
  if(!Object.hasOwn(files,site)&&!Object.hasOwn(files,store))return '';
  if(!Object.hasOwn(files,store)&&expected&&
    JSON.stringify(JSON.parse(files[site]).checkoutProviders)===JSON.stringify(expected[site]?.checkoutProviders))return '';
  const load=async path=>JSON.parse(Object.hasOwn(files,path)?files[path]:await readFile(env,path,revision));
  const [settings,items]=await Promise.all([load(site),load(store)]);
  if(!settings||!items)return 'Reload the catalog and studio settings before publishing.';
  return globalThis.StudioCatalog.check(items,settings);
}

export async function publish(env,user,body) {
  if (user?.role !== 'owner') return bad('Owner access required.',403);
  const {files,expected,images={}} = body || {};
  if (!record(files) || !record(expected) || !record(images) || !Object.keys(files).length) {
    return bad('No changes to publish.');
  }
  const batch = {}, referenced = new Set();
  for (const [p,text] of Object.entries(files)) {
    if (!jsonKey.test(p) || typeof text !== 'string' || !Object.hasOwn(expected,p)) return bad('Unexpected content type.');
    let doc;
    try { doc=JSON.parse(text); } catch { return bad('Check your edited content.'); }
    if(p==='data/aftercare.json'){
      const problem=globalThis.StudioLinks.careIssue(doc,expected[p]);
      if(problem)return bad(problem);
    }
    if (p === 'data/site.json') {
      const problem = globalThis.StudioLinks.check(doc);
      if (problem) return bad(problem);
    }
    if (p === 'data/store.json') {
      const problem = globalThis.StudioCatalog.check(doc);
      if (problem) return bad(problem);
    }
    if (p.startsWith('data/galleries/')) {
      if (!Array.isArray(doc?.photos)) return bad('Invalid photo list.');
      for (const value of doc.photos) {
        const src=typeof value === 'string' ? value : value?.src;
        if (!src?.startsWith('/images/') || src.includes('..')) return bad('Invalid gallery path.');
        referenced.add(src);
        if(value?.thumb){
          if(typeof value.thumb!=='string'||!mediaKey.test(value.thumb)||value.thumb.includes('..')||
             value.thumb.slice(0,value.thumb.lastIndexOf('/'))!==src.slice(0,src.lastIndexOf('/')))return bad('Invalid thumbnail.');
          referenced.add(value.thumb);
        }
      }
      const issue=globalThis.Discovery.problem(doc.photos.map(v=>typeof v==='string'?{src:v}:v));
      if(issue)return bad(issue);
    } else if (expected[p] === null) return bad('Only new galleries may be created.');
    batch[p]={content:text,encoding:'utf-8'};
  }
  for (const [src,url] of Object.entries(images)) {
    const blob = parsePhoto(src,url);
    if (!blob || !referenced.has(src)) return bad('Check the selected photos. Use JPEG, PNG or WebP.');
    batch[src.slice(1)] = blob;
  }
  const revision = await head(env);
  // Compare against the same revision we will use as the parent. GitHub's
  // non-forced ref update protects the interval between the read and write.
  const checks=await Promise.all(Object.keys(files).map(async p=>{
    const raw=await readFile(env,p,revision);
    return raw === null ? expected[p] === null :
      JSON.stringify(JSON.parse(raw)) === JSON.stringify(expected[p]);
  }));
  if(checks.includes(false))return bad(conflict,409);
  const issue=await paymentIssue(env,files,revision,expected);
  if(issue)return bad(issue);
  try {
    const result=await commitFiles(env,batch,'Studio update by ' + user.name,
      {name:user.name,email:user.email},revision);
    return {ok:true,...result};
  } catch(e) {
    if (e.githubStatus === 409 || e.githubStatus === 422) return bad(conflict,409);
    throw e;
  }
}
