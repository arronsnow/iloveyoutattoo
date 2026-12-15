import {cp,mkdir,rm,writeFile,readFile,readdir,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {prepareLibrary} from './library.mjs';
import {resolve,join} from 'node:path';
const here=fileURLToPath(new URL('.',import.meta.url));
const root=resolve(here,'..'),site=join(here,'site');
const demo=process.argv.includes('--demo');
const spark=process.argv.includes('--spark');
// Firebase CLI sets GCLOUD_PROJECT for both predeploy hooks.
const project='ilytattoo-staging';
const hosted=process.argv.includes('--hosted-staging')||(!demo&&!spark&&process.env.GCLOUD_PROJECT===project);
if([spark,demo,hosted].filter(Boolean).length>1)throw Error('Choose one rehearsal mode.');
if(hosted&&process.env.GCLOUD_PROJECT&&process.env.GCLOUD_PROJECT!==project)throw Error('Wrong staging project.');
const staging=spark||hosted;
const shared=join(here,'functions/shared');
await rm(site,{recursive:true,force:true});
await mkdir(site,{recursive:true});
await mkdir(shared,{recursive:true});
await Promise.all(['connections','catalog','discovery','ledger'].map(k=>cp(join(root,'js',k+'.js'),join(shared,k+'.js'))));
// The only files the server can import on first sign-in are the reviewed
// public website documents. Do not copy setup records into the web root.
const {validPath,validate}=await import('./functions/model.js');
const paths=(await readdir(join(root,'data'),{recursive:true}))
  .map(p=>'data/'+p.replaceAll('\\','/')).filter(validPath).sort();
const initial=await Promise.all(paths.map(async path=>
  [path,validate(path,JSON.parse(await readFile(join(root,path),'utf8')))]));
await writeFile(join(shared,'initial.json'),JSON.stringify(Object.fromEntries(initial)));
const pages=['','about','admin','aftercare','artist','booking','events','flash','guests','piercing','piercingbooking','portfolio','store','team'];
// Never publish the repository root. JSON, logs, backend source and secrets stay out.
await prepareLibrary(root,site,shared,spark);
const assets=['css','js',...(spark?['thumbs','images']:[]),'sitemap.xml','robots.txt',...pages.filter(Boolean)];
await Promise.all(assets.map(async name=>{
  const src=resolve(root,name);
  if(name==='images')await access(join(src,'hero-team.jpg'));
  await cp(src,join(site,name),{recursive:true,filter:path=>!path.split('/').pop().startsWith('.')});
}));
await cp(join(root,'index.html'),join(site,'index.html'));
const config="window.ILY_ADMIN_API=location.origin+'/api';window.ILY_FIREBASE=true;\n"+
  (staging?"window.ILY_STAGING=true;\n":"")+(spark?"window.ILY_SPARK_LOCAL=true;\n":"");
await writeFile(join(site,'js/admin-config.js'),config);
for(const page of ['index.html','theme.html']){
  const path=join(site,'admin',page);
  const html=await readFile(path,'utf8');
  const message=spark?'New uploads and visitor submissions are off.':'Uploads and staff invitations are real. Customer forms and checkout are in preview.';
  const pageHtml=staging?html.replace('<body>', '<body><div style="padding:10px 16px;background:#f0cc8c;color:#251905;text-align:center" role="status">Staging · Edits save to ilytattoo-staging. '+message+'</div>'):html;
  await writeFile(path,pageHtml.replace(/<script src="[^"]*js\/admin-auth.js"><\/script>/,'<script src="/js/firebase-session.js"></script>\n<script src="/js/admin-auth.js"></script>'));
}
await build({entryPoints:[join(here,'session.js')],bundle:true,minify:true,target:'es2020',platform:'browser',
  define:{STUDIO_DEMO:String(demo)},outfile:join(site,'js/firebase-session.js')});
if(hosted){
  // Keep the live homepage's public Maps browser configuration across Hosting releases.
  // Local checks do not need a connection. Stop a deployment if the asset cannot be preserved.
  if(process.env.GCLOUD_PROJECT===project){
    const response=await fetch('https://ilytattoo-staging.web.app/client-love.txt',{
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(25000)
    });
    const browserKey=response.ok?(await response.text()).trim():'';
    if(!/^AIza[\w-]{35}$/.test(browserKey))throw Error('Check the public Client Love configuration before deploying.');
    await writeFile(join(site,'client-love.txt'),browserKey+'\n');
  }
  await writeFile(join(site,'robots.txt'),'User-agent: *\nDisallow: /\n');
  await rm(join(site,'sitemap.xml'),{force:true});
}
if(demo||staging){
  for(const page of pages.filter(p=>p!=='admin')){
    const path=join(site,page,'index.html'),html=await readFile(path,'utf8');
    const content=hosted?html.replace(/<body[^>]*>/,body=>body+'<div style="padding:8px 16px;background:#f0cc8c;color:#251905;text-align:center">Staging preview · Bookings and checkout are off</div>'):html;
    await writeFile(path,content.replace('<head>',`<head><meta name="robots" content="noindex,nofollow"><script>window.ILYTPreview=true;window.ILY_DEMO_HOST=${demo};
    for(const type of ['click','auxclick'])document.addEventListener(type,e=>{const a=e.target.closest('a');if(a&&a.origin!==location.origin)e.preventDefault()},true);</script>`));
  }
}
if(hosted){
  const {checkHosted}=await import('./hosted-check.mjs');
  await checkHosted();
}
console.log('Built Firebase Hosting files for '+(spark?'private Spark staging':hosted?'the hosted staging preview':demo?'the local demo':'a dedicated Firebase project')+'.');
