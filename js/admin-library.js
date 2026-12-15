/* Owner tools for moving and reusing the original studio library. */
window.StudioLibrary=(()=>{
  'use strict';
  const A=window.ILYAuth,D=window.ILYData;
  const root=document.getElementById('media-library');
  const node=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text)n.textContent=text;
    return n;
  };
  const button=(title,fn)=>{
    const b=node('button','adm-mini-btn',title);
    b.type='button';b.onclick=fn;return b;
  };
  let running=false,stop=false;
  async function open(gallery,render){
    const pages=window.ILY_PAGES_EDITS&&!window.ILY_FIREBASE;
    if((!pages&&!window.ILY_FIREBASE)||window.ILY_SPARK_LOCAL||!A.isOwner()||running)return;
    root.hidden=false;
    const status=node('p','adm-hint','Checking Firebase Storage…');
    status.setAttribute('role','status');
    const tools=node('div','desk-actions');
    const indicator=node('progress','media-progress');
    root.replaceChildren(node('h3','',pages?'Photo library':'Original photo library'),status,indicator,tools);
    try{
      let files;
      if(pages){
        const index=await fetch('/data/original-photos.json',{cache:'no-cache'});
        if(!index.ok)throw Error('The photo list could not load.');
        const paths=new Set(await index.json());
        for(const id of D.GALLERIES){
          for(const row of D.baseline('gallery:'+id)?.photos||[]){
            const src=Studio.photo(row)?.src;
            if(src?.startsWith('/images/'))paths.add(src.slice(1));
          }
        }
        files=[...paths].map(path=>({path}));
      }else ({files}=await A.backend.originals());
      const photos=files.filter(r=>/\.(jpg|jpeg|png|webp)$/i.test(r.path));
      if(pages){
        indicator.hidden=true;
        status.textContent=photos.length+' pictures available. Pick one below or upload a new one. Published photos appear on the website immediately after it rebuilds. Firebase checks for new uploads daily.';
      }else{
      const remaining=files.filter(r=>!r.ready);
      indicator.max=files.length;
      const update=()=>{
        indicator.value=files.length-remaining.length;
        status.textContent=indicator.value+' of '+files.length+' originals verified in Storage · '+photos.length+' pictures, thumbnail packs and video. New uploads save separately when published.';
      };
      update();
      const transfer=button(remaining.length?'Import missing originals':'Verify all files',async()=>{
        if(running)return;
        if(!confirm('Copy missing originals to Firebase Storage and verify the copies? Existing files and website edits will stay in place. Storage and transfer usage may apply.'))return;
        if(!remaining.length)remaining.push(...files);
        running=true;stop=false;transfer.disabled=true;
        const pause=button('Pause after this batch',()=>{stop=true;pause.disabled=true;});
        tools.append(pause);
        try{
          while(remaining.length&&!stop){
            const batch=remaining.slice(0,6).map(r=>r.path);
            const {verified}=await A.backend.importMedia(batch);
            if(!batch.every(p=>verified.includes(p)))throw Error('The last batch did not finish.');
            remaining.splice(0,batch.length);update();
          }
          running=false;await open(gallery,render);
        }catch(e){
          running=false;pause.remove();transfer.disabled=false;
          transfer.textContent='Resume verification';
          status.textContent=e.message+' You can resume without replacing any files.';
        }
      });
      tools.append(transfer);
      }
      const details=node('details','original-picker');
      const find=node('input','');find.type='search';find.placeholder='Search filenames or folders';
      find.setAttribute('aria-label','Search original photos');
      const grid=node('div','original-grid');
      const note=node('p','adm-hint','Choose a photo to add it to the selected gallery as a draft.');
      note.setAttribute('role','status');
      details.append(node('summary','',pages?'Reuse a photo':'Reuse an original photo'),find,note,grid);
      root.append(details);
      let limit=24;
      function draw(){
        grid.replaceChildren();
        const matches=photos.filter(r=>r.path.toLowerCase().includes(find.value.trim().toLowerCase()));
        for(const r of matches.slice(0,limit)){
          const src='/'+r.path;
          const name=r.path.slice(7);
          const b=button('',()=>{
            const slug=gallery(),album=D.get('gallery:'+slug);
            if(!album||!A.isOwner())return;
            if(album.photos.some(p=>Studio.photo(p).src===src)){note.textContent='Already in this gallery.';return;}
            const choice=document.getElementById('upload-to').value;
            const entry={src};
            if(slug==='events'||slug==='store'){
              if(!choice){note.textContent='Choose an event or product under Add photos to first.';return;}
              entry[slug==='events'?'eventId':'productId']=choice;
            }else if(slug==='zoie-piercing'){
              if(Object.hasOwn(Studio.piercingGroups,choice))entry.collection=choice;
            }else if(['flash','healed','unlisted'].includes(choice))entry.kind=choice;
            album.photos.unshift(entry);D.touch();render();
            note.textContent='Added '+name+' to the draft. Review and publish when ready.';
          });
          b.title=name;b.setAttribute('aria-label','Add '+name);
          const img=node('img','');img.alt='';img.loading='lazy';
          if(window.StudioThumb)StudioThumb(img,{src});else img.src=src;
          b.append(img,node('small','',name.split('/').pop()));grid.append(b);
        }
        if(matches.length>limit)grid.append(button('More photos',()=>{limit+=24;draw();}));
        if(!matches.length)grid.append(node('p','adm-hint','No matches.'));
      }
      details.ontoggle=()=>{if(details.open)draw();};
      find.oninput=()=>{limit=24;draw();};
    }catch(err){
      status.textContent=err.message;indicator.hidden=true;
      tools.append(button('Try again',()=>open(gallery,render)));
    }
  }
  return {open};
})();
