// Use the exported HTTPS function directly on loopback for CI runners without
// Unix sockets. Auth, Firestore, Storage and their rules are real emulators.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import express from 'express';
assert.equal(process.env.GCLOUD_PROJECT,'demo-ily-studio');
for(const k of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST']){
  assert.match(process.env[k]||'',/^(127\.0\.0\.1|localhost):\d+$/,k);
}
process.env.FUNCTIONS_EMULATOR='true';
const {studio}=await import('../index.js');
const server=express().use(express.static(fileURLToPath(new URL('../../site',import.meta.url))))
  .use(express.json({limit:'30mb'})).use(studio).listen(5000,'127.0.0.1',()=>{
    const command=process.argv.slice(2);
    const proc=spawn(command[0]||process.execPath,command.length?command.slice(1):['functions/test/emulators.mjs'],{stdio:'inherit'});
    proc.on('exit',code=>server.close(()=>process.exit(code??1)));
  });
