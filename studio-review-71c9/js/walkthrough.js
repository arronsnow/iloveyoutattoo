/* Separate, browser-only walkthrough. No account or publishing endpoints. */
(()=>{
  'use strict';
  window.ILYTPreview=true;
  window.ILY_DEMO_HOST=false;
  const base='/studio-review-71c9';
  const realFetch=fetch.bind(window);
  const localPath=p=>p===base||p.startsWith(base+'/');
  const initial=()=>({docs:{},images:{},history:[]});
  let state=initial(),db;
  function request(r){
    return new Promise((resolve,reject)=>{
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(r.error);
    });
  }
  const loaded=(async()=>{
    const open=indexedDB.open('ily-studio-review-71c9',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('workspace');
    db=await request(open);
    state=await request(db.transaction('workspace').objectStore('workspace').get('current'))||initial();
  })().catch(()=>{db=null;});
  function save(value){
    if(!db)return Promise.reject(Error('Storage is unavailable. Allow site storage in this browser to save test changes.'));
    return new Promise((resolve,reject)=>{
      const transaction=db.transaction('workspace','readwrite');
      transaction.oncomplete=()=>{state=value;resolve();};
      transaction.onabort=()=>reject(Error('Could not save the preview on this device. Try a smaller upload.'));
      transaction.objectStore('workspace').put(value,'current');
    });
  }
  window.fetch=async(input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    const route=url.pathname.replace(/^\//,'');
    if(url.origin!==location.origin||(init?.method||input.method||'GET')!=='GET'||!/^(data|thumbs)\/[a-z0-9/-]+\.json$/.test(route))
      return new Response(null,{status:403});
    await loaded;
    if(Object.hasOwn(state.docs,route))return Response.json(state.docs[route]);
    return realFetch(base+'/'+route,{cache:'no-store',credentials:'omit'});
  };
  const image=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{...image,set(value){
    image.set.call(this,typeof value==='string'&&Object.hasOwn(state.images,value)?state.images[value]:value);
  }});
  const review={
    async commit(files,batch={}){
      await loaded;
      const next=structuredClone(state),changes=[];
      for(const [path,json] of Object.entries(files)){
        const after=JSON.parse(json);
        changes.push({path,before:batch.expected?.[path]??null,after});
        next.docs[path]=after;
      }
      Object.assign(next.images,batch.images||{});
      next.history.unshift({id:crypto.randomUUID(),date:new Date().toISOString(),by:'This browser',title:'Preview edit',changes});
      next.history=next.history.slice(0,15);
      await save(next);
      return {mode:'preview',count:changes.length};
    },
    async history(id){
      await loaded;
      return id?state.history.find(row=>row.id===id):{list:state.history.map(({changes,...r})=>({...r,paths:changes.map(c=>c.path)}))};
    }
  };
  window.StudioWalkthrough=review;
  const destination=a=>{
    if(!a||!a.hasAttribute('href')||a.hasAttribute('download'))return;
    const url=new URL(a.href,location.href);
    if(url.origin===location.origin&&!localPath(url.pathname)&&/^\/(?:$|(?:admin|aftercare|about|team|events|store|artist|piercing|booking|piercingbooking|portfolio|flash|guests)\/)/.test(url.pathname)) {
      url.pathname=base+url.pathname;
      a.href=url.href;
    }
  };
  const pause=e=>{
    const a=e.target.closest?.('a[href]');
    if(!a||a.hasAttribute('download'))return;
    destination(a);
    const url=new URL(a.href,location.href);
    if(url.origin!==location.origin||!localPath(url.pathname)){
      e.preventDefault();
      if(!a.closest('.goods-card,.store-item,#products')){
        const t=document.getElementById('review-text');
        if(t){t.textContent='External links paused';setTimeout(()=>t.textContent='Test preview',2400);}
      }
    }
  };
  for(const action of ['click','auxclick'])document.addEventListener(action,pause,true);
  new MutationObserver(entries=>{
    for(const e of entries){
      if(e.type==='attributes'&&e.target.tagName==='A')destination(e.target);
      for(const n of e.addedNodes)if(n.nodeType===1){
        if(n.tagName==='A')destination(n);
        n.querySelectorAll('a[href]').forEach(destination);
      }
    }
  }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['href']});
  document.addEventListener('DOMContentLoaded',()=>{
    if(window.parent!==window)return;
    const strip=document.getElementById('review-strip');
    if(!strip)return;
    const reset=document.getElementById('review-reset');
    reset.onclick=async()=>{
      if(!confirm('Clear all test edits and photos saved in this browser? The customer site stays unchanged.'))return;
      await loaded;
      if(db)await save(initial());
      localStorage.removeItem('ily-review-theme-71c9');
      sessionStorage.removeItem('ily-plan-preview');
      location.reload();
    };
  });
})();
