/* Optional aggregate counters. No visitor identifier, request URL or form data
   belongs in this table. Counts describe interactions, not unique visitors. */
const events = new Set(['artist','piece','save','plan','consult','piercing','checkout','inquiry']);
export function metric(data) {
  if (!data || typeof data!=='object' || !events.has(data.event) ||
      Object.keys(data).some(k=>!['event','slug','item'].includes(k)))return null;
  const {event,slug='',item=''}=data;
  if(typeof slug!=='string'||typeof item!=='string'||!/^[a-z0-9-]{0,64}$/.test(slug) || !/^[a-zA-Z0-9_-]{0,8}$/.test(item))return null;
  if(['piece','save'].includes(event)?!slug||!item:item)return null;
  if(event==='artist'&&!slug)return null;
  if(!['piece','save','artist','consult','plan'].includes(event)&&slug)return null;
  return {event,slug,item};
}
export async function record(request,env){
  if(!env.ACTIVITY||!env.ALLOWED_ORIGIN||request.headers.get('Origin')!==env.ALLOWED_ORIGIN)return {status:404};
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return {status:400};
  const body=await request.text();
  let m;
  try{if(body.length<=220)m=metric(JSON.parse(body));}catch{}
  if(!m)return {status:400};
  const db=env.ACTIVITY;
  await db.batch([
    db.prepare("INSERT INTO activity (day,event,slug,item,n) VALUES (date('now'),?,?,?,1) ON CONFLICT(day,event,slug,item) DO UPDATE SET n=n+1").bind(m.event,m.slug,m.item),
    db.prepare("DELETE FROM activity WHERE day<date('now','-29 days')")
  ]);
  return {ok:true};
}
export async function report(env,user){
  if(!user)return {status:401};
  if(user.role!=='owner')return {status:403};
  if(!env.ACTIVITY)return {enabled:false,rows:[]};
  const {results}=await env.ACTIVITY.prepare("SELECT event,slug,item,sum(n) AS count FROM activity WHERE day>=date('now','-29 days') GROUP BY event,slug,item ORDER BY count DESC").all();
  return {enabled:true,rows:results};
}
