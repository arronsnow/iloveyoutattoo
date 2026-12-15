import {mkdir,readFile,writeFile,readdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

// Position in the original inventory gives each object a stable storage key.
// Reject unreviewed files, omissions and accidental renumbering at build time.
export async function prepareLibrary(root,site,shared,local){
  const inventory=JSON.parse(await readFile(join(root,'firebase/originals.json'),'utf8'));
  const found=(await Promise.all(['images','thumbs'].map(async folder=>
    (await readdir(join(root,folder),{recursive:true,withFileTypes:true}))
      .filter(e=>e.isFile()&&!e.name.startsWith('.')).map(e=>
        join(e.parentPath,e.name).slice(root.length+1).replaceAll('\\','/'))))).flat();
  if(found.length!==inventory.length||new Set(inventory).size!==found.length||found.some(p=>!inventory.includes(p)))
    throw Error('Original media inventory mismatch. Add new photos in Studio Manager.');
  const formats={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',json:'application/json',webm:'video/webm'};
  const records=[];
  const dir=join(site,'initial-media');
  if(!local)await mkdir(dir,{recursive:true});
  for(let i=0;i<inventory.length;i+=8){
    const group=await Promise.all(inventory.slice(i,i+8).map(async(path,j)=>{
      const ext=path.split('.').pop(),mime=formats[ext];
      if(!mime||!path.startsWith(ext==='json'?'thumbs/':'images/')||path.includes('..'))throw Error('Unexpected media type.');
      const file=String(i+j+1).padStart(3,'0')+'.'+ext;
      const bytes=await readFile(join(root,path));
      if(!bytes.length)throw Error('Empty media file '+path);
      if(ext==='json'){
        const thumbnails=Object.entries(JSON.parse(bytes.toString('utf8')));
        if(!thumbnails.length||thumbnails.some(([p,src])=>!inventory.includes(p.slice(1))||!src.startsWith('data:image/webp;base64,')))
          throw Error('Invalid preview pack '+path);
      }
      if(!local)await copyFile(join(root,path),join(dir,file));
      return {file,path,mime,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
    }));
    records.push(...group);
  }
  await writeFile(join(shared,'originals.json'),JSON.stringify(records));
}
