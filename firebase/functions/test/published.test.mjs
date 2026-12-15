import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyPublished,publishedPaths,publishedType,servePublished,validBytes} from '../published.js';
const path='images/the shop/upload_abc12345_foobar.jpeg';
const jpeg=Buffer.from('ffd8ffe000104a46494600010101','hex');
test('only canonical published upload paths can be copied',()=>{
  assert.equal(publishedType(path),'image/jpeg');
  const bad=['../other','/images/foo/a.jpg','https://other.com/'+path,'/images/../../'+path,'/'+path+'?url=wrong','/'+path+'.html','/images/%2e%2e/upload_abc12345_test.png'];
  assert.deepEqual(publishedPaths([{photos:[...bad,'/'+path,{src:'/'+path},null]}]),[path]);
  assert.equal(validBytes(jpeg,'image/jpeg'),true);
  assert.equal(validBytes(jpeg,'image/webp'),false);
  assert.equal(validBytes(Buffer.from('<html>error</html>'),'image/jpeg'),false);
});
test('sync filters by published gallery, never overwrites and verifies a read back',async()=>{
  const objects=new Map();
  const bucket={
    getFiles:async()=>[[...objects.keys()].map(name=>({name}))],
    file:name=>({
      save:async(bytes,opts)=>{
        assert.equal(opts.preconditionOpts.ifGenerationMatch,0);assert.equal(opts.validation,'crc32c');
        objects.set(name,{bytes,opts});
      },
      getMetadata:async()=>[{contentType:'image/jpeg',size:jpeg.length,...objects.get(name).opts.metadata}],
      download:async()=>[objects.get(name).bytes]
    })
  };
  const calls=[];
  const request=async p=>{
    calls.push(p);
    if(p===path)return jpeg;
    return Buffer.from(JSON.stringify(p==='data/artists.json'?[{gallery:'artist'},{gallery:'../private'}]:
      {photos:p==='data/galleries/artist.json'?[{src:'/'+path}]:[]}));
  };
  assert.deepEqual(await copyPublished(bucket,request),{copied:1,remaining:0,unavailable:0});
  assert.equal((await copyPublished(bucket,request)).copied,0);
  assert.equal(calls.filter(p=>p===path).length,1);
  assert.ok(!calls.some(p=>p.includes('private')||p.includes('studio-uploads')));
  let body;
  const reply={set(){return this;},send(data){body=data;}};
  assert.equal(await servePublished(path,reply,bucket),true);
  assert.deepEqual(body,jpeg);
  objects.values().next().value.bytes=Buffer.from('ffd8ffe000104a46494600010102','hex');
  assert.equal(await servePublished(path,reply,bucket),false);
  assert.equal(await servePublished('private',reply,bucket),false);
});
