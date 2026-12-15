(async()=>{
'use strict';
const {node,link,plan,save,track}=StudioVisit;
const $=id=>document.getElementById(id),grid=$('grid'),detail=$('piece'),brief=$('brief')
const icon=(path,fill='none',size=21)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+fill+'" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
const heart=on=>icon('M12 21S2 15 2 8.5C2 2.8 8.3 1.3 12 6c3.7-4.7 10-3.2 10 2.5C22 15 12 21 12 21Z',on?'currentColor':'none')
const x=icon('M6 6l12 12M6 18 18 6','none',18)
const arrow=icon('M5 19 19 5M6 5h13v13','none',19)
$('openPlan').insertAdjacentHTML('beforeend',arrow)
$('prev').innerHTML=icon('M20 12H4m7-7-7 7 7 7')
$('next').innerHTML=icon('M4 12h16m-7-7 7 7-7 7')
for(const d of [brief,detail]){
 const close=d.querySelector('.close')
 close.innerHTML=x;close.onclick=()=>d.close()
 d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})
}
const flash=$('content').dataset.mode==='flash';
const people=await window.studioArtists;
let failed=0;
const works=(await Promise.all(people.map(async a=>{
  try{return Discovery.catalog(a,await Studio.gallery(a.gallery||a.slug));}
  catch{failed++;return [];}
}))).flat().sort((a,b)=>a.rank-b.rank);
const tabs=flash?['All designs',...Discovery.states]:['All work',...Discovery.tags];
if(!flash && works.some(w=>w.healed))tabs.push('Healed');
const prefs=plan();
let filter=0,view=[],current=0,timer,manual=!!prefs.choice,limit=24;
let saved=(prefs.picks||[]).map(id=>works.find(w=>w.id===id)).filter(w=>w&&canPick(w)).slice(0,3);
function canPick(w){return !w.status||w.status==='Available';}
const codes=w=>w.artist+' '+(w.image.startsWith('/images/demo-')?'sample':w.number);
const human=w=>people.find(p=>p.slug===w.slug);
const price=w=>[w.status,w.price?'$'+w.price:'',w.size].filter(Boolean).join(' · ');
function by(w,text){
 const box=node('div','by'),img=new Image(),person=human(w);
 img.alt='';StudioMedia.set(img,Studio.portraitPath(person)||'/images/logo-transparent.png');
 Studio.framePortrait(img,person);
 const label=node('div');
 label.append(node('strong','',w.artist),node('span','',text));box.append(img,label);
 return box;
}
function persist(){
 const ok=save({note:'',picks:saved.map(w=>w.id),idea:$('idea').value,where:$('where').value,size:$('size').value,choice:$('choice').value,manual});
 if(!ok)$('feedback').textContent='Storage is unavailable. Copy your note before leaving this page.';
 return ok;
}
const notify=s=>{clearTimeout(timer);$('toast').textContent=s;timer=setTimeout(()=>$('toast').textContent='',2500)}
for(const p of people){
 if(works.some(w=>w.slug===p.slug && (flash ? w.kind==='Flash' : w.kind!=='Flash'))) $('person').add(new Option(p.name,p.slug));
 $('choice').add(new Option(p.name,p.name))
}
manual=!!prefs.manual;
for(const field of ['where','size','idea','choice']){
 $(field).value=prefs[field]||'';
 $(field).addEventListener('input',persist);
}
$('flashFilters').hidden=!flash;
for(const size of new Set(works.filter(w=>w.size).map(w=>w.size)))$('dimension').add(new Option(size,size));
for(const id of ['dimension','budget','person'])$(id).onchange=()=>{limit=24;draw()};
$('loadMore').onclick=()=>{const start=limit;limit+=24;draw();grid.children[start]?.querySelector('button').focus()};
tabs.forEach((t,i)=>{
 const b=document.createElement('button');b.textContent=t;b.onclick=()=>{filter=i;limit=24;draw()}
 $('tabs').append(b)
})
function draw(){
 const artist=$('person').value
 view=Discovery.visible(works,{artist,group:filter?tabs[filter]:'',size:$('dimension').value,budget:$('budget').value,flash});
 Array.from($('tabs').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===filter));
 $('matches').textContent=(failed?'Some galleries could not load. ':'')+Math.min(limit,view.length)+' of '+view.length+(view.length===1?' piece':' pieces');
 $('empty').hidden=!!view.length;
 $('loadMore').hidden=limit>=view.length;
 const none=flash&&!works.some(w=>w.kind==='Flash');
 $('error').textContent=none?'No flash is listed at the moment. Ask about upcoming designs or browse current work.':'No pieces match these filters. Try another selection.';
 $('reset').hidden=none;
 grid.replaceChildren();
 view.slice(0,limit).forEach((w,i)=>{
   const a=node('article'),picture=node('button','picture'),img=new Image();
   img.alt=w.title;window.StudioThumb(img,{src:w.image,thumb:w.thumb});img.loading=i<4?'eager':'lazy';
   picture.setAttribute('aria-label','Open '+w.title+' by '+w.artist);picture.append(img);
   if(w.healed||w.kind!=='Tattoo')picture.append(node('span','mark',w.healed?'Fresh + healed':w.status||w.kind));
   const button=node('button'),meta=node('div','meta'),pick=node('button','save');
   button.append(by(w,price(w)||w.title));button.insertAdjacentHTML('beforeend',arrow);
   meta.append(button);button.onclick=picture.onclick=()=>show(i);
   pick.hidden=!canPick(w);
   pick.onclick=()=>toggle(w);
   a.append(picture,pick,meta);grid.append(a);
 });
 refresh();
}
$('reset').onclick=()=>{filter=0;limit=24;for(const id of ['person','dimension','budget'])$(id).value='';draw()}
function refresh(){
 $('total').textContent=saved.length
 $('saved').setAttribute('aria-label','View saved work and notes, '+saved.length+' saved')
 $('saved').querySelector('svg')?.remove()
 $('saved').insertAdjacentHTML('afterbegin',heart(saved.length>0))
 grid.querySelectorAll('.save').forEach((b,i)=>{
   const item=view[i],on=saved.includes(item)
   b.setAttribute('aria-label',(on?'Remove ':'Save ')+item.title+' by '+item.artist)
   b.setAttribute('aria-pressed',on);b.innerHTML=heart(on)
 })
 if(detail.open)updatePick()
 if(!manual)$('choice').value=saved.length&&saved.every(w=>w.artist===saved[0].artist)?saved[0].artist:''
}
function toggle(w){
 if(saved.includes(w)){saved=saved.filter(s=>s!==w);if(!detail.open&&!brief.open)notify('Removed from your picks.')}
 else if(saved.length<3){saved.push(w);if(!detail.open)notify('Saved · '+saved.length+' of 3 picks')}
 else {openBrief();$('feedback').textContent='You have three picks. Remove one to make room for another.';return}
 refresh();persist();
 if(saved.includes(w))track('save',w.slug,w.number);
}
function updatePick(){
 const on=saved.includes(view[current]);
 $('pick').hidden=!canPick(view[current]);
 $('pick').setAttribute('aria-pressed',on)
 $('pick').innerHTML=heart(on)+(on?'Saved · Remove':'Save as inspiration')
 $('goNotes').hidden=!saved.length
 $('notesLink').textContent='Plan a consult with '+saved.length+(saved.length===1?' pick':' picks')+' →'
}
function show(i){
 current=(i+view.length)%view.length
 const w=view[current]
 StudioMedia.set($('big'),w.image);$('big').alt=w.title+' by '+w.artist
 $('category').textContent=w.kind+' · '+(w.image.startsWith('/images/demo-')?'Sample':w.number)
 $('pieceTitle').textContent=w.title
 const person=human(w);
 const social=Studio.instagram(w.ig);
 const byline=by(w,person.ig?'@'+person.ig:person.role);
 $('profile').replaceChildren(byline,link('Profile →',StudioVisit.profile(w.slug)));
 if(social){
   const out=link('Instagram ↗',social);
   out.target='_blank';out.rel='noopener noreferrer';
   byline.querySelector('span').replaceChildren(out);
 }
 $('info').textContent=flash?price(w)+(canPick(w)?'. Save to request this design. The artist will confirm availability.':'. This design is no longer open for requests.'):
   w.kind==='Illustration'?'This is a drawing. Ask about a custom design inspired by it.':'Use this piece as a reference. Tell the artist which details you love.';
 $('healed').hidden=$('compare').hidden=!w.healed;
 if(w.healed){
   StudioMedia.set($('healed'),w.healed);$('healed').alt='Healed '+w.title;
   const slider=$('compare').querySelector('input');slider.value='50';
   slider.oninput=()=>$('healed').parentElement.style.setProperty('--split',slider.value+'%');
   slider.oninput();
 }
 track('piece',w.slug,w.number);
 $('more').textContent='More from '+w.artist
 $('place').textContent=current+1+' of '+view.length
 $('prev').hidden=$('next').hidden=view.length===1
 updatePick()
 if(!detail.open)detail.showModal()
 detail.scrollTop=0
}
$('prev').onclick=()=>show(current-1)
$('next').onclick=()=>show(current+1)
detail.addEventListener('keydown',e=>{if(e.key==='ArrowRight')show(current+1);if(e.key==='ArrowLeft')show(current-1)})
$('more').onclick=()=>{
 detail.close();filter=0;$('person').value=view[current].slug;limit=24;$('budget').value=$('dimension').value='';draw()
 document.querySelector('.filters').scrollIntoView();$('person').focus({preventScroll:true})
}
$('pick').onclick=()=>toggle(view[current])
$('top').onclick=()=>{window.scrollTo(0,0);$('tabs').firstElementChild.focus({preventScroll:true})}
$('choice').onchange=()=>{manual=true;persist()}
function references(){
 const refs=$('refs')
 refs.replaceChildren()
 if(!saved.length){
  const b=document.createElement('button');b.className='prompt';b.innerHTML=heart(false)+' Choose references from the portfolio'
  b.onclick=()=>brief.close();refs.append(b)
 }
 saved.forEach((w,i)=>{
  const box=document.createElement('div')
  box.className='ref'
  const img=new Image();StudioMedia.set(img,w.image);img.alt='';
  const b=node('button');b.setAttribute('aria-label','Remove '+w.title);b.innerHTML=x;
  box.append(img,b,node('strong','',w.artist),node('small','',w.title));
  box.querySelector('button').onclick=()=>{toggle(w);edit();(refs.querySelectorAll('button')[i]||refs.querySelector('button'))?.focus()}
  refs.append(box)
 })
}
function edit(){$('review').hidden=true;$('draft').hidden=false;$('feedback').textContent='';references()}
function openBrief(){if(detail.open)detail.close();edit();if(!brief.open)brief.showModal();brief.scrollTop=0}
$('saved').onclick=$('notesLink').onclick=$('openPlan').onclick=openBrief
$('back').onclick=()=>brief.close()
$('edit').onclick=()=>{edit();$('idea').focus()}
$('make').onclick=()=>{
 const idea=$('idea').value.trim(),where=$('where').value.trim(),size=$('size').value.trim(),artist=$('choice').value
 if(!idea&&!saved.length){$('feedback').textContent='Describe your idea or save a piece to start your note.';$('idea').focus();return}
 const lines=[saved.some(w=>w.kind==='Flash')?'I’d like to ask about the availability of the flash below.':'I’d like to talk about a custom tattoo.',artist?'I’m interested in working with '+artist+'.':'I’d love help choosing an artist.']
 if(idea)lines.push('',idea)
 if(where)lines.push('Placement — '+where)
 if(size)lines.push('Approximate size — '+size)
 if(saved.length)lines.push('','References from the studio portfolio',...saved.map(w=>'• '+codes(w)+' — '+w.title+' ('+w.kind.toLowerCase()+')'+(w.kind==='Flash'?' · '+price(w):'')))
 $('note').value=lines.join('\n');
 persist();
 const stored=save({note:$('note').value});
 $('continue').href=stored?'/booking/#plan':'/booking/';
 track('plan',people.find(p=>p.name===artist)?.slug||'');
 $('feedback').textContent=stored?'':'Copy your note first. This tab cannot save it.';$('draft').hidden=true;$('review').hidden=false;$('note').focus()
}
$('copy').onclick=async()=>{
 const note=$('note');note.focus();note.select()
 try{await navigator.clipboard.writeText(note.value);$('feedback').textContent='Copied. Paste your note into a consultation request.'}
 catch{let ok=false;try{ok=document.execCommand('copy')}catch{}$('feedback').textContent=ok?'Note copied.':'Select Copy on your device to copy the highlighted note.'}
}
function route(){
 const hash=location.hash.slice(1);
 if(hash.startsWith('artist-') && [...$('person').options].some(o=>o.value===hash.slice(7)))$('person').value=hash.slice(7);
 draw();
 if(hash.startsWith('piece-')){
   let id;
   try{id=decodeURIComponent(hash.slice(6));}catch{return;}
   const index=view.findIndex(w=>w.id===id);
   if(index>=0)show(index);
   else notify('This piece is no longer listed. Browse other work below.');
 }else if(hash==='saved')openBrief();
}
route();
window.addEventListener('hashchange',route);

})().catch(()=>{document.getElementById('matches').textContent='Could not load the portfolio. Please refresh or contact the studio.';});
