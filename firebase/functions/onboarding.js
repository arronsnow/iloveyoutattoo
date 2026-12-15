// A project administrator supplies the two identifiers in a server-only
// document. Signing up for Firebase alone can never grant a studio role.
import {readFile} from 'node:fs/promises';
import {auth,db,refs} from './services.js';
import {key,validate,requireOk} from './model.js';

const normalized=v=>typeof v==='string'?v.trim().toLowerCase():'';
const denied='This account does not have studio access.';
export const reservation=db.doc('studioSetup/firstOwner');
export function matches(record,identity){
  return !!record && !Object.hasOwn(record,'activatedAt') &&
    !!identity?.uid && record.uid===identity.uid && !!normalized(identity.email) &&
    normalized(record.email)===normalized(identity.email);
}

export async function initializeOwner(owner,{manual=false}={}){
  requireOk(owner?.emailVerified===true&&normalized(owner.email)&&!owner.disabled,
    'Choose an enabled owner who has verified their email.',403);
  const data=JSON.parse(await readFile(new URL('./shared/initial.json',import.meta.url),'utf8'));
  const rows=Object.entries(data).map(([path,doc])=>({path,payload:JSON.stringify(validate(path,doc))}));
  requireOk(rows.length>0&&data['data/site.json']&&data['data/artists.json'],'Initial content missing.',500);
  const user={role:'owner',name:owner.displayName||'Studio owner',email:normalized(owner.email),galleries:{},artist:null};
  await db.runTransaction(async tx=>{
    const [pending,staff,content]=await Promise.all([
      tx.get(reservation),tx.get(refs.staff.limit(1)),tx.get(refs.content.limit(1))
    ]);
    requireOk(staff.empty&&content.empty,'Studio is already initialized. Nothing overwritten.',409);
    // An existing assignment also constrains explicit command-line setup.
    requireOk((manual&&!pending.exists)||matches(pending.data(),owner),denied,403);
    for(const row of rows)tx.create(refs.content.doc(key(row.path)),row);
    tx.create(refs.staff.doc(owner.uid),user);
    if(pending.exists)tx.update(reservation,{activatedAt:new Date().toISOString()});
  });
  return {files:rows.map(r=>r.path),user};
}

export async function activateReservedOwner(id){
  const pending=(await reservation.get()).data();
  requireOk(matches(pending,id),denied,403);
  const owner=await auth.getUser(id.uid);
  requireOk(matches(pending,owner)&&!owner.disabled,denied,403);
  requireOk(id.email_verified===true&&owner.emailVerified===true,
    'Verify this email address and sign in again to finish setting up Studio Manager.',428);
  return (await initializeOwner(owner)).user;
}
