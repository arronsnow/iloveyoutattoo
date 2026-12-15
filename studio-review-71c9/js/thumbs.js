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
    if(!cache.has(key))cache.set(key,fetch(key).then(r=>{
      if(!r.ok)throw Error();
      return r.json();
    }).catch(()=>({})));
    cache.get(key).then(pack=>{
      if(pending.get(img)!==data)return;
      img.onerror=()=>{img.onerror=null;img.src=src;};
      img.src=pack[src]||src;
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
      img.onerror=()=>{img.onerror=null;img.src=src;};img.src=thumb;return;
    }
    const key=batch(src);
    if(!key){img.src=src;return;}
    pending.set(img,{src,key});
    if(observer)observer.observe(img);else load(img);
  };
})();
