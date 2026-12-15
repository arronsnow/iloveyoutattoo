import {cp,mkdir,rm,writeFile,readFile,readdir,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {resolve,join} from 'node:path';
const here=fileURLToPath(new URL('.',import.meta.url));
const root=resolve(here,'..'),site=join(here,'site');
const demo=process.argv.includes('--demo');
const spark=process.argv.includes('--spark');
if(spark&&demo)throw Error('Choose one rehearsal mode.');
const shared=join(here,'functions/shared');
await rm(site,{recursive:true,force:true});
await mkdir(site,{recursive:true});
await mkdir(shared,{recursive:true});
await Promise.all(['connections','catalog','discovery'].map(k=>cp(join(root,'js',k+'.js'),join(shared,k+'.js'))));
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
const assets=['css','js','thumbs','images','sitemap.xml','robots.txt',...pages.filter(Boolean)];
await Promise.all(assets.map(async name=>{
  const src=resolve(root,name);
  if(name==='images')await access(join(src,'hero-team.jpg'));
  await cp(src,join(site,name),{recursive:true,filter:path=>!path.split('/').pop().startsWith('.')});
}));
await cp(join(root,'index.html'),join(site,'index.html'));
const config="window.ILY_ADMIN_API=location.origin+'/api';window.ILY_FIREBASE=true;\n"+(spark?"window.ILY_SPARK_LOCAL=true;\n":"");
await writeFile(join(site,'js/admin-config.js'),config);
for(const page of ['index.html','theme.html']){
  const path=join(site,'admin',page);
  const html=await readFile(path,'utf8');
  const pageHtml=spark?html.replace('<body>', '<body><div style="padding:10px 16px;background:#f0cc8c;color:#251905;text-align:center" role="status">Staging · Edits save to ilytattoo-staging. New uploads and visitor submissions are off.</div>'):html;
  await writeFile(path,pageHtml.replace(/<script src="[^"]*js\/admin-auth.js"><\/script>/,'<script src="/js/firebase-session.js"></script>\n<script src="/js/admin-auth.js"></script>'));
}
await build({entryPoints:[join(here,'session.js')],bundle:true,minify:true,target:'es2020',platform:'browser',
  define:{STUDIO_DEMO:String(demo)},outfile:join(site,'js/firebase-session.js')});
if(demo||spark){
  for(const page of pages.filter(p=>p!=='admin')){
    const path=join(site,page,'index.html'),html=await readFile(path,'utf8');
    await writeFile(path,html.replace('<head>',`<head><script>window.ILYTPreview=true;window.ILY_DEMO_HOST=${demo};
    document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.origin!==location.origin)e.preventDefault()},true);</script>`));
  }
}
console.log('Built Firebase Hosting files for '+(spark?'private Spark staging':demo?'the local demo':'a dedicated Firebase project')+'.');
