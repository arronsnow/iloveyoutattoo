window.StudioVisit=(()=>{
  'use strict';
  const node=(type,cls,text)=>{
    const el=document.createElement(type);
    el.className=cls||'';
    if(text)el.textContent=text;
    return el;
  };
  function link(title,url,cls='text-link'){
    const a=node('a',cls,title);a.href=url;return a;
  }
  const query = new URLSearchParams(window.previewRoute?.search || location.search);
  const profile = slug=>'/artist/?id='+encodeURIComponent(slug);
  const scope=window.ILYTPreview?'preview':'visitor';
  function read(){
    try{return JSON.parse(sessionStorage.getItem('ily-plan-'+scope))||{};}catch{return {};}
  }
  function save(value){
    if (window.ilyPlan) {Object.assign(window.ilyPlan,value);return true;}
    try{sessionStorage.setItem('ily-plan-'+scope,JSON.stringify({...read(),...value}));return true;}catch{return false;}
  }
  function plan(){return window.ilyPlan||read();}
  const track=(event,slug='',item='')=>window.studioActivity?.(event,slug,item);
  async function copy(text,output) {
    try {await navigator.clipboard.writeText(text);output.textContent='Copied';}
    catch {
      const temp=node('textarea');temp.value=text;temp.setAttribute('aria-label','Copy this text');
      output.after(temp);temp.select();let ok=false;
      try{ok=document.execCommand('copy');}catch{}
      if(ok){temp.remove();output.textContent='Copied';}
      else output.textContent='Select the text below to copy';
    }
  }
  function jsonLD(data){
    const el=node('script');el.type='application/ld+json';el.textContent=JSON.stringify(data);document.head.append(el);
  }
  function hours(a,parent,onBoard=false) {
    const box=node('div','today-details');
    function update(){
      const date=Discovery.now(),walk=Discovery.today(a,date),slot=Discovery.opening(a,date);
      if(!walk&&!slot){box.remove();return;}
      box.replaceChildren();
      if(walk)box.append(node('span','','Today · '+walk));
      if(slot)box.append(link('Ask about '+slot+' ET →','/booking/#opening-'+a.slug));
      if(!box.parentNode)parent.append(box);
      if(!onBoard)setTimeout(()=>{if(box.isConnected)update()},60000);
    }
    update();
  }
  async function init(){
    const note=document.getElementById('consult-note');
    const first=document.getElementById('first-visit');
    if(first){
      const expand=()=>{if(location.hash==='#first-visit')first.open=true;};
      expand();window.addEventListener('hashchange',expand);
    }
    const data=plan();
    if(note&&data.note&&location.hash==='#plan'){
      note.hidden=false;
      const box=node('textarea');box.value=data.note;box.readOnly=true;box.rows=5;box.setAttribute('aria-label','Your consultation note');
      const copyBtn=node('button','btn-gold','Copy for the form');
      copyBtn.onclick=()=>copy(box.value,copyBtn);
      const clear=node('button','text-link','Clear my note');
      clear.onclick=()=>{save({note:'',idea:'',where:'',size:'',choice:'',picks:[]});note.replaceChildren();note.hidden=true;};
      note.append(node('h2','','Your consultation note'),node('p','','Copy this into the request form. The studio sees it only when you submit the form.'),box,copyBtn,clear);
    }
    const site=await window.studioSite;
    if(note && !note.hidden && site?.routing?.tattooForm?.mode==='inbox' && (window.ILY_FIREBASE||window.ILYTPreview)){
      const info=note.querySelector('p');
      if(info)info.textContent='Your note is filled in below. Edit it before you send.';
      note.querySelector('button:last-child')?.addEventListener('click',()=>{
        const input=document.querySelector('.studio-request textarea');
        if(input)input.value='';
      });
    }
    if(!site)return;
    if(document.querySelector('.front-cover')){
      const a=site.address||{};
      jsonLD({'@context':'https://schema.org','@type':'TattooParlor',name:site.name,url:'https://iloveyou.tattoo/',
        telephone:site.phone,image:'https://iloveyou.tattoo/images/hero-team.jpg',
        address:{'@type':'PostalAddress',streetAddress:a.street,addressLocality:a.city,addressRegion:a.state,postalCode:a.zip,addressCountry:'US'},
        sameAs:[site.social?.instagram,site.social?.facebook].filter(Boolean)});
    }
    const list=await window.studioArtists;
    const board=document.querySelector('.availability-board');
    function refresh(){
      if(!board)return;
      const local=Discovery.now();
      const current=list.filter(a=>Discovery.today(a,local)||Discovery.opening(a,local));
      board.hidden=!current.length;
      board.replaceChildren();
      if(!current.length)return;
      board.append(node('h2','','Walk-ins & openings'),node('p','','Maryville time · Call the shop to confirm before heading over.'));
      const line=node('div','availability-list');
      for(const a of current){
        const item=node('div');
        item.append(link(a.name,profile(a.slug)));
        hours(a,item,true);line.append(item);
      }
      board.append(line);
    }
    refresh();
    if(board)setInterval(refresh,60000);
    const reminder=document.getElementById('consult-artist');
    if(reminder){
      const update=()=>{
        const a=list.find(a=>location.hash==='#opening-'+a.slug);
        if(!a)return;
        const slot=Discovery.opening(a);
        reminder.hidden=false;
        reminder.textContent=slot?'Mention '+a.name+' and '+slot+' ET in your request. The studio will confirm availability.':'This opening has passed or changed. Ask '+a.name+' about another date.';
      };
      update();window.addEventListener('hashchange',update);setInterval(update,60000);
      track('consult',list.find(a=>['#artist-'+a.slug,'#opening-'+a.slug].includes(location.hash))?.slug || '');
    }
    if(document.body.classList.contains('page-piercingbooking'))track('piercing');
  }
  document.addEventListener('DOMContentLoaded',()=>init().catch(()=>{}));
  return {node,link,query,profile,copy,plan,save,hours,jsonLD,track};
})();
