import {auth,refs} from './services.js';
import {map,requireOwner,requireOk,slug} from './model.js';
import {read} from './content.js';
import {activateReservedOwner} from './onboarding.js';
const emailId=email=>String(email||'').trim().toLowerCase();
export async function session(req,activate=false) {
  const bearer=/^Bearer (.+)$/.exec(req.get('Authorization')||'')?.[1];
  let id;
  if(bearer){
    try{id=await auth.verifyIdToken(bearer,true);}catch{}
  }
  requireOk(id?.uid,'Sign in to Studio Manager.',401);
  const doc=await refs.staff.doc(id.uid).get();
  const record=!doc.exists&&activate?await activateReservedOwner(id):doc.data();
  requireOk(record&&['artist','owner'].includes(record.role)&&record.email===emailId(id.email),'This account does not have studio access.',403);
  return {uid:id.uid,record,...record};
}
export function publicUser(actor){
  const {name,email,role,artist,galleries}=actor;
  return {name,email,role,artist:artist||null,galleries:galleries||{}};
}
export async function staff(actor,method,body,email){
  requireOwner(actor);
  if(method==='GET'&&!email)return {users:(await refs.staff.get()).docs.filter(d=>d.get('role')!=='removed').map(d=>publicUser(d.data()))};
  const target=emailId(email||body.email);
  requireOk(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target),'Enter a valid staff email.');
  let existing;
  try{existing=await auth.getUserByEmail(target);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
  const stored=existing&&(await refs.staff.doc(existing.uid).get()).data();
  const removed=stored?.role==='removed'&&stored.email===target;
  const previous=removed?undefined:stored;
  if(method==='DELETE'&&email){
    requireOk(previous&&actor.uid!==existing.uid,'You cannot remove this login.',403);
    // Remove access before revoking sessions. Never delete an unrelated identity.
    await refs.staff.doc(existing.uid).set({role:'removed',email:target});
    await auth.revokeRefreshTokens(existing.uid);
    await auth.updateUser(existing.uid,{disabled:true});
    return {ok:true};
  }
  requireOk(method==='POST'&&!email,'Unknown staff operation.',404);
  requireOk(['owner','artist'].includes(body.role),'Choose an access level.');
  requireOk(!existing||actor.uid!==existing.uid||body.role==='owner','You cannot demote yourself.',403);
  requireOk(!existing||!!previous&&!existing.disabled||removed&&existing.disabled,'This identity is disabled or unassigned. Check its access in Firebase before proceeding.',409);
  if(!previous||body.password)requireOk(typeof body.password==='string'&&body.password.length>=10,'Set a password of at least 10 characters.');
  const record={name:String(body.name||target).slice(0,100),email:target,role:body.role,artist:null,galleries:{}};
  if(body.role==='artist'){
    const team=await read('data/artists.json');
    requireOk(team.some(a=>a.slug===body.artist),'Choose a current artist.');
    record.artist=body.artist;
    const allowed=new Set([...team.map(a=>a.gallery||a.slug),'zoie-piercing','shop','guests','store','events']);
    requireOk(map(body.galleries),'Check gallery assignments.');
    for(const g of Object.keys(body.galleries)){
      requireOk(slug(g)&&allowed.has(g),'Unknown gallery assignment.');
      record.galleries[g]=null;
    }
  }
  const args={displayName:record.name,disabled:false};
  if(body.password)args.password=body.password;
  const identity=existing?await auth.updateUser(existing.uid,args):await auth.createUser({...args,email:target});
  await refs.staff.doc(identity.uid).set(record);
  if(existing&&existing.uid!==actor.uid)await auth.revokeRefreshTokens(identity.uid);
  return {ok:true,created:!previous};
}
