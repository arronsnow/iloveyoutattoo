// Only local emulator identities and sample receipts reach these pages.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';

export async function checkScreens({email,artist,viewer,password}){
  assert.equal(process.env.GCLOUD_PROJECT,'demo-ily-studio');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
  const {chromium}=createRequire(join(process.env.STUDIO_BROWSER_CHECKS,'package.json'))('playwright-core');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  const host='http://127.0.0.1:5000';
  async function signIn(address,width){
    const ctx=await browser.newContext({viewport:{width,height:940}});
    await ctx.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(['data:','blob:'].includes(url.protocol)||[host,'http://127.0.0.1:9099'].includes(url.origin))return route.continue();
      return route.abort();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message.slice(0,120)));
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(host+'/admin/');
    await page.locator('#gate-email').fill(address);
    await page.locator('#gate-password').fill(password);
    await page.locator('#gate-submit').click();
    await page.locator('#workspace:not([inert])').waitFor();
    await page.locator('#gate').waitFor({state:'hidden'});
    return page;
  }
  async function panel(page,key){
    const menu=page.locator('#menu');
    if(await menu.isVisible()&&await menu.getAttribute('aria-expanded')!=='true')await menu.click();
    await page.locator('[data-panel="'+key+'"]').click();
  }
  try{
    const manager=await signIn(email,1440);
    await manager.locator('.studio-pulse').waitFor();
    await panel(manager,'finance');
    await manager.locator('#fin-new:enabled').waitFor();
    assert.ok(await manager.getByRole('button',{name:'Export CSV'}).isVisible());
    await panel(manager,'overview');
    await manager.getByRole('button',{name:'Edit Savannah',exact:true}).click();
    assert.equal(await manager.locator('#artist-list .open').getAttribute('data-artist'),'savannah');
    await panel(manager,'overview');
    await manager.getByRole('button',{name:'Edit Ve',exact:true}).click();
    assert.equal(await manager.locator('#artist-list .open').getAttribute('data-artist'),'ve');
    await panel(manager,'overview');
    await manager.getByLabel('Flash artist',{exact:true}).selectOption('ve');
    await manager.getByRole('button',{name:'Manage available flash →'}).click();
    assert.equal(await manager.locator('#gallery-pick').inputValue(),'ve');
    assert.equal(await manager.locator('#upload-to').inputValue(),'flash');
    await panel(manager,'aftercare');
    const firstGuide=manager.locator('#guide-list .adm-item').first();
    await firstGuide.getByRole('button',{name:'Edit',exact:true}).click();
    await firstGuide.getByRole('button',{name:/Approve guide/}).click();
    assert.match(await manager.locator('#guide-progress').textContent(),/^1 of 4 approved/);
    await firstGuide.getByLabel('Short description').fill('New draft');
    assert.match(await manager.locator('#guide-progress').textContent(),/^0 of 4 approved/);
    await manager.locator('#save').click();
    assert.ok(await manager.locator('#confirm-save').isDisabled());
    await manager.locator('#edit-again').click();
    await manager.locator('#revert').click();
    console.log('Profile shortcuts, artist flash and guide approval controls passed');
    const member=await signIn(artist,390);
    await member.locator('#artist-list .adm-item').first().waitFor();
    assert.ok(await member.locator('[data-panel="finance"]').evaluate(n=>n.hidden));
    const guest=await signIn(viewer,390);
    await guest.locator('.fin-metrics').waitFor();
    assert.equal(await guest.locator('#nav button:not([hidden])').count(),1);
    assert.equal(await guest.locator('.fin-row').count(),0);
    assert.equal(await guest.locator('#fin-new').isVisible(),false);
    assert.equal(await guest.getByText('Export CSV').count(),0);
    assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await panel(manager,'users');
    await manager.getByRole('button',{name:'Share revenue',exact:true}).click();
    await manager.getByRole('button',{name:'Revoke revenue',exact:true}).waitFor();
    await member.reload();
    await member.locator('#artist-list .adm-item').first().waitFor();
    await member.clock.install();
    await panel(member,'finance');
    await member.locator('.fin-metrics').waitFor();
    assert.equal(await member.locator('.fin-row').count(),0);
    await manager.getByRole('button',{name:'Revoke revenue',exact:true}).click();
    await manager.getByRole('button',{name:'Share revenue',exact:true}).waitFor();
    await member.clock.fastForward(31000);
    await member.getByText('Revenue access required.',{exact:true}).waitFor();
    assert.equal(await member.locator('.fin-metrics').count(),0);
    await member.getByRole('button',{name:'Check access',exact:true}).click();
    await member.getByText('Revenue access required.',{exact:true}).waitFor();
    assert.equal(await member.locator('.fin-metrics').count(),0);
    console.log('Owner, mobile artist and revenue-only viewer screens passed');
    await panel(manager,'photos');
    await manager.locator('#media-library summary').click();
    await manager.locator('#gallery-pick').selectOption('guests');
    await manager.getByLabel('Search original photos').fill('artists/cory');
    await manager.getByRole('button',{name:'Add artists/cory.jpg',exact:true}).click();
    await manager.getByText(/Added artists\/cory.jpg to the draft/).waitFor();
    assert.equal(await manager.locator('#photo-grid img').first().getAttribute('src'),'/images/artists/cory.jpg');
    assert.equal((await (await manager.request.get(host+'/data/galleries/guests.json')).json()).photos.length,35);
    assert.deepEqual(errors,[]);
    console.log('Reusing an original from the frontend creates an unpublished draft');
  }finally{await browser.close();}
}
