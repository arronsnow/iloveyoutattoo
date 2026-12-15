import {isDeepStrictEqual} from 'node:util';
import {auth,refs,db} from './services.js';
import {map,requireOwner,requireOk,artistScope} from './model.js';
import {read,content} from './content.js';
import {requireManager,revenueRole} from './revenue.js';
import {activateReservedOwner,unusedPassword,shopOwner,reservation} from './onboarding.js';

const emailId=email=>String(email||'').trim().toLowerCase();
const denied='This account does not have studio access.';
const teamPath='data/artists.json';
const verify='Verify your email and sign in again to finish setting up Studio Manager.';

export async function session(req,activate=false) {
  const bearer=/^Bearer (.+)$/.exec(req.get('Authorization')||'')?.[1];
  let id;
  if(bearer){
    try{id=await auth.verifyIdToken(bearer,true);}catch{}
  }
  requireOk(id?.uid,'Sign in to Studio Manager.',401);
  const ref=refs.staff.doc(id.uid);
  const doc=await ref.get();
  let record=!doc.exists&&activate?await activateReservedOwner(id):doc.data();
  requireOk(record&&['artist','owner','viewer'].includes(record.role)&&record.email===emailId(id.email),denied,403);
  requireOk(id.email_verified===true,verify,428);
  if(record.role==='artist'){
    const scope=artistScope(await read(teamPath),record.artist);
    requireOk(isDeepStrictEqual(record.galleries,scope),'Your portfolio assignment changed. Contact the owner.',403);
  }
  if(record.pending){
    requireOk(activate,denied,403);
    const live=await auth.getUser(id.uid);
    requireOk(!live.disabled&&live.emailVerified&&record.email===emailId(live.email),denied,403);
    // A concurrent removal or reassignment must never be overwritten.
    await db.runTransaction(async tx=>{
      requireOk(isDeepStrictEqual((await tx.get(ref)).data(),record),denied,403);
      tx.update(ref,{pending:false});
    });
    record={...record,pending:false};
  }
  const assignments=record.role==='owner'?await db.getAll(shopOwner,reservation):[];
  const revenue=revenueRole(id,record,...assignments.map(d=>d.data()));
  requireOk(record.role!=='viewer'||revenue==='view',denied,403);
  const shop=assignments[0]?.data();
  const canApproveCare=record.role==='owner'&&!!(
    (shop?.activatedAt&&shop.uid===id.uid&&emailId(shop.email)===record.email)||
    (assignments.every(d=>!d.exists)&&record.initialManager===true));
  return {...record,record,uid:id.uid,revenue,canApproveCare};
}

export function publicUser(actor){
  const {name,email,role,artist,galleries}=actor;
  return {name,email,role,artist:artist||null,galleries:galleries||{},pending:!!actor.pending,
    revenue:actor.revenue||'none',revenueView:actor.revenueView===true,canApproveCare:actor.canApproveCare===true};
}

export async function staff(actor,method,body,email){
  requireOwner(actor);
  if(method==='GET'&&!email)return {users:(await refs.staff.get()).docs.filter(d=>d.get('role')!=='removed').map(d=>publicUser(d.data()))};
  const target=emailId(email||body?.email);
  requireOk(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target),'Enter a valid staff email.');
  let existing;
  try{existing=await auth.getUserByEmail(target);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
  const stored=existing&&(await refs.staff.doc(existing.uid).get()).data();
  if(method==='PATCH'&&email){
    requireManager(actor);
    requireOk(typeof body.revenueView==='boolean'&&Object.keys(body).length===1,'Choose view access.');
    requireOk(existing&&!existing.disabled&&stored?.role==='artist'&&!stored.pending&&stored.email===target,'Choose an active artist.',403);
    await db.runTransaction(async tx=>{
      const member=refs.staff.doc(existing.uid);
      const [me,current]=await tx.getAll(refs.staff.doc(actor.uid),member);
      requireOk(isDeepStrictEqual(me.data(),actor.record)&&isDeepStrictEqual(current.data(),stored),'Staff changed. Reload first.',409);
      tx.update(member,{revenueView:body.revenueView});
      tx.create(db.collection('studioAccessLog').doc(),{by:actor.uid,target:existing.uid,view:body.revenueView,at:Date.now()});
    });
    return {ok:true};
  }
  if(method==='DELETE'&&email){
    if(stored?.role==='viewer'||stored?.revenueView)requireManager(actor);
    requireOk(['artist','viewer'].includes(stored?.role)&&stored.email===target&&actor.uid!==existing.uid,'Only staff accounts can be removed here.',403);
    // Remove permissions first. Disabled identities retain a private marker.
    await refs.staff.doc(existing.uid).set({role:'removed',email:target});
    await auth.revokeRefreshTokens(existing.uid);
    await auth.updateUser(existing.uid,{disabled:true});
    return {ok:true};
  }
  requireOk(method==='POST'&&!email,'Unknown staff operation.',404);
  const viewer=body.role==='viewer';
  if(viewer)requireManager(actor);
  requireOk(viewer||body.role==='artist','Owner access is managed separately.',403);
  requireOk(!['revenueView','revenue','initialManager'].some(k=>Object.hasOwn(body,k)),'Use the separate revenue control.',403);
  requireOk(!Object.hasOwn(body,'password'),'Artists choose their own password using the email link.');
  const removed=stored?.role==='removed'&&stored.email===target&&existing.disabled;
  requireOk(!existing||removed,'That email is already registered. Check Staff access or contact the project administrator.',409);
  const team=await read(teamPath);
  const galleries=viewer?{}:artistScope(team,body.artist);
  requireOk(!Object.hasOwn(body,'galleries')||(map(body.galleries)&&Object.keys(body.galleries).every(g=>Object.hasOwn(galleries,g))),
    'Only this artist’s own galleries can be assigned.',403);
  const artist=team.find(a=>a.slug===body.artist);
  const record=viewer?{name:'Revenue viewer',email:target,role:'viewer',artist:null,galleries:{},pending:true,revenueView:true}:
    {name:artist.name,email:target,role:'artist',artist:artist.slug,galleries,pending:true};
  // Provision disabled first. The generated secret is discarded. A Firebase
  // reset link lets the recipient choose a private password after assignment.
  const args={displayName:record.name,disabled:true,emailVerified:false,password:unusedPassword()};
  const identity=existing?await auth.updateUser(existing.uid,args):await auth.createUser({...args,email:target});
  const ref=refs.staff.doc(identity.uid);
  try{
    await db.runTransaction(async tx=>{
      const [admin,member,roster,duplicates]=await Promise.all([
        tx.get(refs.staff.doc(actor.uid)),tx.get(ref),tx.get(content(teamPath)),
        viewer?{empty:true}:tx.get(refs.staff.where('artist','==',artist.slug).limit(1))
      ]);
      requireOk(isDeepStrictEqual(admin.data(),actor.record),denied,403);
      requireOk(duplicates.empty&&isDeepStrictEqual(member.data(),stored),'This artist already has access. Refresh Staff access.',409);
      requireOk(isDeepStrictEqual(team,JSON.parse(roster.get('payload'))),'The team changed. Refresh and try again.',409);
      tx.set(ref,record);
    });
  }catch(error){
    // Only clean up a disabled identity created by this failed request.
    if(!existing&&!(await ref.get()).exists)await auth.deleteUser(identity.uid);
    throw error;
  }
  try{await auth.updateUser(identity.uid,{disabled:false});}
  catch(error){
    await ref.set({role:'removed',email:target});
    throw error;
  }
  return {ok:true,created:true};
}
