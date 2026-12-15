// The first verified owner creates the content records. Until then, the
// staging gallery may display the approved release without writing any data.
import {readFile} from 'node:fs/promises';
import {validPath} from './model.js';
const initial=JSON.parse(await readFile(new URL('./shared/initial.json',import.meta.url),'utf8'));

export async function publicContent(path,project,load,empty){
  try{return await load(path);}
  catch(e){
    if(project!=='ilytattoo-staging'||!e.studioError||e.status!==404||
        !validPath(path)||!Object.hasOwn(initial,path)||!await empty())throw e;
    return initial[path];
  }
}
