// Gallery records keep portable site paths. The image loader chooses the host
// and falls back to the same path on Pages when a copy is still pending.
window.StudioMedia=(()=>{
  const host='https://ilytattoo-staging.web.app';
  const live=()=>location.origin==='https://iloveyou.tattoo'&&!window.ILYTPreview&&!window.ILYDraftView&&!window.previewAssets;
  const sources=new WeakMap(),delayed=new WeakMap();
  const observer=typeof IntersectionObserver==='function'&&new IntersectionObserver(changes=>{
    for(const {target,isIntersecting} of changes)if(isIntersecting){
      observer.unobserve(target);
      delayed.get(target)?.();
    }
  },{rootMargin:'350px'});
  function set(img,path){
    sources.get(img)?.();
    if(!live()||typeof path!=='string'||!/^\/images\/[a-z0-9_ .\/-]+\.(?:png|jpe?g|webp)$/i.test(path)||path.includes('..')){
      img.src=path;
      return;
    }
    const remote=new URL(path,host).href;
    let timer;
    function remove(){
      clearTimeout(timer);
      if(observer)observer.unobserve(img);
      delayed.delete(img);sources.delete(img);
      img.removeEventListener('error',fallback,true);
      img.removeEventListener('load',remove);
    }
    function fallback(event){
      if(img.src!==remote){remove();return;}
      event?.stopImmediatePropagation();
      remove();
      img.src=path;
    }
    function start(){timer=setTimeout(fallback,5500);}
    sources.set(img,remove);
    img.addEventListener('error',fallback,true);
    img.addEventListener('load',remove);
    img.referrerPolicy='no-referrer';
    img.src=remote;
    if(img.loading==='lazy'&&observer){
      delayed.set(img,start);
      observer.observe(img);
    }else start();
  }
  async function pack(path){
    for(const url of live()?[host+path,path]:[path]){
      try{
        const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)});
        if(res.ok)return await res.json();
      }catch{}
    }
    return {};
  }
  return {set,pack};
})();
/* Small immutable preview batches for the original shop and guest albums.
   Load a batch only near the viewport. Full-size images stay in the viewer. */
window.StudioThumb = (()=>{
  const cache=new Map();
  const pending=new WeakMap();
  function batch(src){
    const m=/^\/images\/(the shop\/about|guests\/guests)_(\d{3})\.jpg$/.exec(src);
    if(!m)return '';
    const album=m[1]==='guests/guests'?'guests':'shop';
    if(!Number(m[2])||Number(m[2])>(album==='shop'?183:35))return '';
    return '/thumbs/'+album+'-'+Math.floor((Number(m[2])-1)/6)+'.json';
  }
  function load(img){
    const data=pending.get(img);
    if(!data)return;
    const {src,key}=data;
    if(!cache.has(key))cache.set(key,StudioMedia.pack(key));
    cache.get(key).then(pack=>{
      if(pending.get(img)!==data)return;
      img.onerror=()=>{img.onerror=null;StudioMedia.set(img,src);};
      if(typeof pack[src]==='string'&&pack[src].startsWith('data:image/webp;base64,'))img.src=pack[src];
      else {img.onerror=null;StudioMedia.set(img,src);}
    });
  }
  const observer=typeof IntersectionObserver==='function' && new IntersectionObserver(entries=>{
    entries.forEach(e=>{if(e.isIntersecting){observer.unobserve(e.target);load(e.target);}});
  },{rootMargin:'600px'});
  return (img,photo)=>{
    const {src,thumb}=typeof photo==='string'?{src:photo}:photo;
    img.loading='lazy';img.decoding='async';
    if(observer)observer.unobserve(img);
    pending.delete(img);
    if(window.previewAssets || !src){img.src=src;return;}
    if(thumb && typeof thumb==='string' && thumb.startsWith('/images/')){
      img.onerror=()=>{img.onerror=null;StudioMedia.set(img,src);};StudioMedia.set(img,thumb);return;
    }
    const key=batch(src);
    if(!key){StudioMedia.set(img,src);return;}
    pending.set(img,{src,key});
    if(observer)observer.observe(img);else load(img);
  };
})();
