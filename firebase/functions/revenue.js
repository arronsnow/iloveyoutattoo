// Server-owned reservations are the only standing grants. Staff records
// may carry a revocable view grant, never the right to delegate it.
import {requireOk} from './model.js';

export function revenueRole(id,record,manager,developer){
  if(!id?.uid||!id.email_verified||!record||record.pending||
    record.email!==id.email?.trim().toLowerCase())return 'none';
  const reserved=r=>r?.activatedAt&&r.uid===id.uid&&r.email?.trim().toLowerCase()===record.email;
  if(record.role==='owner'){
    if(reserved(manager))return 'manage';
    if(reserved(developer))return 'view';
    if(!manager&&!developer&&record.initialManager===true)return 'manage';
  }
  return (record.role==='artist'||record.role==='viewer')&&record.revenueView===true?'view':'none';
}
export function requireManager(actor){
  requireOk(actor?.role==='owner'&&actor.revenue==='manage','Shop manager access required.',403);
}
export function summary(tickets,start,end){
  const r=StudioLedger.report(tickets,start,end);
  // Only figures, never ticket IDs, receipt references, names or staff details.
  return {gross:r.gross,refunds:r.refunds,net:r.net,deposits:r.deposits,due:r.due,open:r.open,
    methods:[...r.methods.values()].map(({name,gross,refunds,net})=>({name,gross,refunds,net}))};
}
