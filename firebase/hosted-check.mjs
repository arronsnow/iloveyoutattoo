// Local checks only. No login, billing, resource creation or release.
import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const file=name=>readFile(join(root,name),'utf8');
export async function checkHosted(){
  const [alias,config,auth,robots,files,firestore,storage]=await Promise.all([
    file('.firebaserc'),file('firebase.json'),file('site/js/admin-config.js'),file('site/robots.txt'),
    readdir(join(root,'site'),{recursive:true}),file('firestore.rules'),file('storage.rules')
  ]);
  const {hosting,functions}=JSON.parse(config);
  assert.equal(JSON.parse(alias).projects.staging,'ilytattoo-staging');
  assert.equal(hosting.public,'site');
  assert.equal(functions[0].codebase,'studio');
  assert.equal(functions[0].runtime,'nodejs24');
  for(const path of ['/api/**','/data/**','/images/**','/thumbs/**']){
    const rewrite=hosting.rewrites.find(r=>r.source===path);
    assert.deepEqual(rewrite?.function,{functionId:'studio',region:'us-east1'});
  }
  for(const rules of [firestore,storage]){
    assert.deepEqual(rules.match(/allow [^;]*;/g),['allow read, write: if false;']);
  }
  assert.match(auth,/ILY_STAGING=true/);
  assert.match(auth,/ILY_FIREBASE=true/);
  assert.doesNotMatch(auth,/SPARK_LOCAL|workers\.dev/);
  assert.match(robots,/Disallow: \/\s*$/);
  const paths=files.map(s=>s.replaceAll('\\','/'));
  const thumb=/^initial-media\/\d+\.json$/;
  for(const path of paths) {
    if(thumb.test(path)){
      const pack=JSON.parse(await file('site/'+path));
      assert.ok(Object.entries(pack).every(([src,img])=>src.startsWith('/images/')&&img.startsWith('data:image/webp;base64,')),path);
    }else assert.doesNotMatch(path,/^(data|functions|worker|studioSetup|sitemap\.xml)(\/|$)|\.(?:json|mjs|env|log|pem|key)$/i);
  }
  assert.ok(paths.includes('admin/index.html')&&!paths.some(p=>/^(images|thumbs)\//.test(p)));
  const records=JSON.parse(await file('functions/shared/originals.json'));
  assert.ok(records.length>0&&records.every(r=>paths.includes('initial-media/'+r.file)));
  assert.ok(records.some(r=>r.path==='images/hero-team.jpg'));
  let bytes=0;
  for(const path of paths){
    const info=await stat(join(root,'site',path));
    if(!info.isFile())continue;
    bytes+=info.size;
    if(!path.endsWith('.html'))continue;
    const html=await file('site/'+path);
    assert.match(html,/name="robots" content="noindex/,path);
    if(path.startsWith('admin/'))assert.match(html,/firebase-session\.js[^]*admin-auth\.js/,path);
    else assert.match(html,/ILYTPreview=true;window.ILY_DEMO_HOST=false/,path);
  }
  console.log('Staging ready for review. Static size '+(bytes/1e6).toFixed(2)+' MB. No release performed by this check.');
}
