// Only a project administrator can reserve an initial owner. No email, UID
// or password for these accounts is included in the application bundle.
import {readFile} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
import {auth,db,refs} from './services.js';
import {key,validate,requireOk} from './model.js';

const normalized=v=>typeof v==='string'?v.trim().toLowerCase():'';
const denied='This account does not have studio access.';
export const reservation=db.doc('studioSetup/firstOwner');
export const shopOwner=db.doc('studioSetup/shopOwner');
export const reservations=[reservation,shopOwner];
export const unusedPassword=()=>randomBytes(36).toString('base64url')+'7!aZ';
export function matches(record,identity){
  return !!record && !Object.hasOwn(record,'activatedAt') &&
    !!identity?.uid && record.uid===identity.uid && !!normalized(identity.email) &&
    normalized(record.email)===normalized(identity.email);
}
const setupMessage='Your temporary password has expired. Choose Send setup email, set a private password from the link and sign in again.';

// Invalidate the shared credential before verification or any studio access.
// A short lease prevents two tabs from invalidating a replacement password.
// A failed Auth call leaves the role locked and permits a later retry.
async function retireTemporaryPassword(id){
  const lease=randomUUID();
  await db.runTransaction(async tx=>{
    const doc=(await tx.get(shopOwner)).data();
    requireOk(matches(doc,id),denied,403);
    requireOk(!doc.retiredAt,setupMessage,412);
    requireOk(!doc.rotatingUntil || doc.rotatingUntil<Date.now(),'Account setup is in progress. Try again in a minute.',409);
    tx.update(shopOwner,{lease,rotatingUntil:Date.now()+60000});
  });
  await auth.updateUser(id.uid,{password:unusedPassword()});
  await auth.revokeRefreshTokens(id.uid);
  await db.runTransaction(async tx=>{
    const doc=(await tx.get(shopOwner)).data();
    requireOk(matches(doc,id)&&doc.lease===lease,denied,403);
    tx.set(shopOwner,{uid:doc.uid,email:doc.email,retiredAt:Math.floor(Date.now()/1000)});
  });
  requireOk(false,setupMessage,412);
}
function freshPassword(doc,id){
  return Number.isSafeInteger(doc.retiredAt)&&id?.firebase?.sign_in_provider==='password'&&
    Number.isSafeInteger(id.auth_time)&&id.auth_time>doc.retiredAt;
}

export async function initializeOwner(owner,{manual=false,id}={}){
  requireOk(owner?.emailVerified===true&&normalized(owner.email)&&!owner.disabled,
    'Choose an enabled owner who has verified their email.',403);
  const data=JSON.parse(await readFile(new URL('./shared/initial.json',import.meta.url),'utf8'));
  const rows=Object.entries(data).map(([path,doc])=>({path,payload:JSON.stringify(validate(path,doc))}));
  requireOk(rows.length>0&&data['data/site.json']&&data['data/artists.json'],'Initial content missing.',500);
  const template={role:'owner',name:owner.displayName||'Studio owner',email:normalized(owner.email),galleries:{},artist:null};
  const result=await db.runTransaction(async tx=>{
    const user={...template};
    const [pending,staff,content,prior]=await Promise.all([
      tx.getAll(...reservations),tx.get(refs.staff.limit(1)),tx.get(refs.content.limit(1)),tx.get(refs.staff.doc(owner.uid))
    ]);
    const initial=staff.empty&&content.empty;
    requireOk(initial||(!manual&&!staff.empty&&!content.empty),'Studio is already initialized. Nothing overwritten.',409);
    const eligible=pending.filter(d=>matches(d.data(),owner));
    const assignment=eligible[0];
    requireOk(!prior.exists&&(eligible.length===1||(manual&&!pending.some(d=>d.exists))),denied,403);
    if(assignment?.ref.path===shopOwner.path){
      requireOk(!manual&&matches(assignment.data(),id)&&freshPassword(assignment.data(),id),denied,403);
      user.name=owner.displayName||'Jenni';
      user.artist='jenni';
    }
    if(initial&&manual&&!assignment)user.initialManager=true;
    if(initial)for(const row of rows)tx.create(refs.content.doc(key(row.path)),row);
    tx.create(refs.staff.doc(owner.uid),user);
    if(assignment)tx.update(assignment.ref,{activatedAt:new Date().toISOString()});
    return {files:initial?rows.map(r=>r.path):[],user};
  });
  return result;
}

export async function activateReservedOwner(id){
  const pending=(await db.getAll(...reservations)).filter(d=>matches(d.data(),id));
  requireOk(pending.length===1,denied,403);
  const doc=pending[0].data();
  const owner=await auth.getUser(id.uid);
  requireOk(matches(doc,owner)&&!owner.disabled,denied,403);
  if(pending[0].ref.path===shopOwner.path){
    if(!doc.retiredAt)await retireTemporaryPassword(id);
    requireOk(freshPassword(doc,id),setupMessage,412);
  }
  requireOk(id.email_verified===true&&owner.emailVerified===true,
    'Verify this email address and sign in again to finish setting up Studio Manager.',428);
  return (await initializeOwner(owner,{id})).user;
}
