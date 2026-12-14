import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import worker from '../src/index.js';
import { issueToken } from '../src/auth.js';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
function editor() {
  const context = vm.createContext({
    URL, crypto, console, ILYAuth: { isOwner: () => true, ownGalleries: () => [] },
    fetch: async path => Response.json(JSON.parse(read(path.slice(1))))
  });
  context.window = context;
  for (const script of ['content', 'admin-data']) vm.runInContext(read('js/' + script + '.js'), context);
  return context;
}

test('photo order round-trips across the public gallery, admin and GitHub', async () => {
  const { Studio, ILYData: data } = editor();
  await data.loadAll();
  const original = JSON.parse(read('data/galleries/shop.json')).photos;
  const photos = data.get('gallery:shop').photos;
  assert.equal(photos.length, original.length);
  assert.equal(photos[0], original.at(-1));
  assert.equal((await Studio.gallery('shop'))[0].src, photos[0]);
  assert.equal(data.isDirty(), false);
  photos.unshift(photos.pop());
  data.backend = { commit(files) {
    const saved = JSON.parse(files['data/galleries/shop.json']).photos;
    assert.equal(saved.at(-1), original[0]);
    assert.deepEqual(Studio.order('shop', saved), photos);
  }};
  await data.save();
  assert.equal(data.isDirty(), false);
});

test('saving a new artist includes an empty gallery and supports first upload', async () => {
  const { ILYData: data } = editor();
  await data.loadAll();
  const a = { slug: 'demo', name: 'Demo', gallery: '' };
  data.get('artists').push(a);
  let files;
  data.backend = { commit(batch) { files = batch; } };
  await data.save();
  assert.match(a.gallery, /^demo-[a-f0-9]{8}$/);
  assert.deepEqual(JSON.parse(files[data.path('gallery:' + a.gallery)]).photos, []);
  assert.ok(data.GALLERIES.includes(a.gallery));
  assert.equal(data.folder(a.gallery), 'tattoo galleries/' + a.gallery);
  assert.equal(data.isDirty(), false);
});

test('Instagram and Jotform destinations stay on their respective services', () => {
  const { Studio } = editor();
  assert.equal(Studio.instagram('@guest'), 'https://www.instagram.com/guest/');
  assert.equal(Studio.instagram('https://instagram.com.example.org/test'), '');
  assert.equal(Studio.link('http://example.org'), '');
  assert.equal(Studio.link('https://form.jotform.com/123', 'jotform.com'), 'https://form.jotform.com/123');
  assert.equal(Studio.link('https://anotherjotform.com/123', 'jotform.com'), '');
});

for (const [gallery, destination, field] of [
  ['events', 'event-1', 'eventId'], ['store', 'tees', 'productId'],
  ['gia', 'flash', 'kind'], ['ve', 'unlisted', 'kind']
]) {
  test('upload commits image and ' + destination + ' metadata together', async t => {
    const env = {
      SESSION_SECRET: 'test-only', GITHUB_OWNER: 'test', GITHUB_REPO: 'test',
      USERS: { get: async () => ({ name: 'Local test', role: 'owner' }) }
    };
    const token = await issueToken({ email: 'test@example.org' }, env.SESSION_SECRET);
    let manifest, tree;
    t.mock.method(globalThis, 'fetch', async (url, opts) => {
      const path = new URL(url).pathname;
      if (path.includes('/contents/')) {
        const text = read('data/galleries/' + gallery + '.json');
        return Response.json({ content: Buffer.from(text).toString('base64') });
      }
      if (path.includes('/git/ref/')) return Response.json({ object: { sha: 'head' } });
      if (path.endsWith('/git/commits/head')) return Response.json({ tree: { sha: 'base' } });
      if (path.endsWith('/git/blobs')) {
        const blob = JSON.parse(opts.body);
        if (blob.encoding === 'utf-8') manifest = JSON.parse(blob.content);
      }
      if (path.endsWith('/git/trees')) tree = JSON.parse(opts.body).tree;
      return Response.json({ sha: 'saved' });
    });
    const request = new Request('https://example.org/upload', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token },
      body: JSON.stringify({ gallery, galleryDir: gallery, destination, dataUrl: 'data:image/jpeg;base64,AA==' })
    });
    const response = await worker.fetch(request, env);
    const result = await response.json();
    assert.equal(response.status, 200, result.error);
    assert.equal(manifest.photos.at(-1)[field], destination);
    assert.equal(manifest.photos.at(-1).src, result.path);
    assert.deepEqual(tree.map(item => item.path), [result.path.slice(1), 'data/galleries/' + gallery + '.json']);
  });
}

test('portrait focus accepts bounded percentage points and ignores invalid values', () => {
  const {Studio} = editor();
  assert.deepEqual({...Studio.portraitPoint('0% 100%')},{x:0,y:100});
  assert.deepEqual({...Studio.portraitPoint('47% 21%')},{x:47,y:21});
  for (const input of ['101% 3%', '10% -5%', 'top', '2 3', undefined]) {
    assert.equal(Studio.portraitPoint(input),null);
  }
});

test('the same portrait point centers in different frames without adding blank edges', () => {
  const {Studio} = editor();
  for (const [w,h] of [[64,560],[300,560],[80,80],[390,290],[1000,300]]) {
    const focus = {x:56,y:29};
    const scale = Math.max(w/1000,h/1500);
    const position = Studio.portraitPosition(focus,1000,1500,w,h).split(' ').map(parseFloat);
    for (const [axis,size,frame,value] of [[0,1000,w,focus.x],[1,1500,h,focus.y]]) {
      const extent = size * scale;
      const offset = (extent-frame) * position[axis]/100;
      const ideal = extent*value/100 - frame/2;
      assert.ok(position[axis] >= 0 && position[axis] <= 100);
      assert.ok(Math.abs(offset - Math.max(0, Math.min(extent-frame,ideal))) < .01);
    }
  }
  assert.equal(Studio.portraitPosition({x:0,y:0},0,0,64,560),'50% 50%');
});

test('framing saves with artist data and stays attached to the same portrait only', async () => {
  const {Studio,ILYData:data} = editor();
  await data.loadAll();
  const artist = data.get('artists')[0];
  artist.portraitFocus = '42% 25%';
  let saved;
  data.backend = {commit(files){
    assert.deepEqual(Object.keys(files),['data/artists.json']);
    saved = JSON.parse(files['data/artists.json'])[0];
  }};
  await data.save();
  assert.equal(saved.portraitFocus,'42% 25%');
  assert.equal(saved.photo,artist.photo);
  Studio.changePortrait(saved,artist.photo);
  assert.equal(saved.portraitFocus,'42% 25%');
  saved.pos = '48% 25%';
  Studio.changePortrait(saved,'/images/artists/new.jpg');
  assert.equal(Studio.portraitPath(saved),'/images/artists/new.jpg');
  assert.equal(saved.portraitFocus,undefined);
  assert.equal(saved.pos,undefined);
  Studio.changePortrait(saved,'');
  assert.equal(Studio.portraitPath(saved),'');
});
