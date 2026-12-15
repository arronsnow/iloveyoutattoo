// Act as the recipient in the local Auth emulator. No real mail is sent.
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
export async function reset(email,newPassword){
  assert.equal(process.env.GCLOUD_PROJECT,'demo-ily-studio');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
  const host='http://127.0.0.1:9099';
  async function post(action,data){
    const res=await fetch(host+'/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-only',
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    assert.equal(res.status,200,action);
  }
  await post('sendOobCode',{requestType:'PASSWORD_RESET',email});
  const result=await fetch(host+'/emulator/v1/projects/demo-ily-studio/oobCodes');
  const {oobCodes}=await result.json();
  const message=oobCodes.find(m=>m.email===email&&m.requestType==='PASSWORD_RESET');
  assert.ok(message,'Missing reset message');
  // The first owner must authenticate in a later second than retirement.
  await wait(1050);
  await post('resetPassword',{oobCode:message.oobCode,newPassword});
}
