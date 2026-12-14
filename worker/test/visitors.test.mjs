import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const json = key => JSON.parse(read('data/' + key + '.json'));
const pages = ['', 'team/', 'piercing/', 'guests/', 'events/', 'about/', 'aftercare/', 'store/', 'booking/', 'piercingbooking/'];
const home = read('index.html');
const ctx = {window:{},URL};
vm.runInNewContext(read('js/content.js'), ctx);
const { Studio } = ctx.window;

test('all visitor pages include contact details and both consultation routes in the same navigation', () => {
  for (const page of pages) {
    const html = read(page + 'index.html');
    const nav = html.match(/<nav id="main-nav".*?<\/nav>/s)?.[0];
    assert.match(nav, /href="\/booking\/".*href="\/piercingbooking\/"/s, page);
    assert.equal(nav.match(/aria-current="page"/g)?.length,1,page);
    assert.match(nav, /class="pop-menu nav-dropdown-menu-inner"/,page);
    assert.match(html, /<main id="content"/,page);
    assert.match(html, /href="\/css\/public.css"/,page);
    for (const field of ['mapHref','phoneHref','emailHref','social.instagram','social.facebook']) {
      assert.ok(html.includes('data-site-href="' + field + '"'), page + field);
    }
  }
  assert.ok(!read('admin/index.html').includes('/css/public.css'));
});

test('the owner can reorder or hide every homepage section without duplicating it', () => {
  const keys = json('sections').home.map(row => row.id);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual([...home.matchAll(/data-section="(.*?)"/g)].map(m => m[1]),keys);
  assert.ok(home.indexOf('data-section-end') > home.lastIndexOf('data-section="'));
  assert.ok(home.indexOf('data-section-end') < home.indexOf('</main>'));
});

test('a chosen shop cover survives reordering and reverts to the team photo on removal', () => {
  const site = {coverPhoto:'/images/the shop/photo.jpg'};
  const gallery = ['/images/the shop/second.jpg', {src:site.coverPhoto, caption:'Photo caption'}];
  assert.equal(Studio.coverPhoto(site,gallery).caption,'Photo caption');
  assert.equal(Studio.coverPhoto(site,gallery.reverse()).src,site.coverPhoto);
  assert.equal(Studio.coverPhoto(site, [site.coverPhoto]).src,site.coverPhoto);
  const safe = '/images/hero-team.jpg';
  assert.equal(Studio.coverPhoto(site,[]).src,safe);
  assert.equal(Studio.coverPhoto({},gallery).src,safe);
  assert.equal(Studio.coverPhoto({coverPhoto:'https://example.org/img'},['https://example.org/img']).src,safe);
});

test('artist filters respect the current roster and search names, styles, roles and handles', () => {
  const roster = [{name:'Drew',style:'Bold color',role:'Artist',ig:'draws'}, {name:'Morgan',role:'Piercer'}];
  for (const term of ['dreW', ' bold COLOR ', 'draws']) assert.equal(Studio.searchArtists(roster,term)[0],roster[0]);
  assert.equal(Studio.searchArtists(roster,'piercer')[0],roster[1]);
  assert.equal(Studio.searchArtists(roster,'no match').length,0);
  assert.equal(Studio.searchArtists(roster,'').length,2);
});

test('published address, hours, directions and two-line headline follow studio settings', async () => {
  const keys = ['address.city','address.locality','walkIns','secondLine'];
  const elements = keys.map(k => ({getAttribute:()=>k,replaceChildren(...children){this.parts=children;}}));
  const map = {getAttribute:()=> 'mapHref',setAttribute:(key,value)=>{map[key]=value;}};
  const source = {address:{city:'Testville',street:'123 A & B',state:'TN',zip:'12345'},secondLine:'made with care.',
    hours:[{day:'Wednesday',appointmentOnly:true},{day:'Thursday',open:'1pm',close:'5pm'}]};
  const page = {window:{},fetch:async()=>Response.json(source),encodeURIComponent,
    document:{createElement:()=>({}), querySelectorAll:q=>q==='[data-site]'?elements:q==='[data-site-href]'?[map]:[]}};
  vm.runInNewContext(read('js/site.js'),page);
  await page.window.studioSite;
  assert.equal(elements[0].textContent,'Testville');
  assert.equal(elements[1].textContent,'Testville, TN');
  assert.equal(elements[2].textContent,'Thursday, 1pm – 5pm');
  assert.equal(elements[3].parts[1].textContent,'care.');
  assert.equal(new URL(map.href).searchParams.get('query'),'123 A & B, Testville, TN 12345');
});

test('review area has no hardcoded testimonials or rating on a failed fetch',()=>{
  assert.ok(!home.includes('class="review-card"'));
  assert.match(home,/<div hidden class="reviews-slider"/);
  assert.ok(!home.includes('Google Rating'));
  assert.ok(home.includes('data-site-href="social.googleReview"'));
});
