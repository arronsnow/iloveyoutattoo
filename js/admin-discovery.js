window.StudioTools=(()=>{
  'use strict';
  const D=window.ILYData, A=window.ILYAuth;
  const node=(tag,cls='',text='')=>{
    const item=document.createElement(tag);
    item.className=cls;item.textContent=text;return item;
  };
  function button(text,fn,cls='desk-link'){
    const b=node('button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  function schedule(a,field,choices){
    const box=node('details','day-editor');
    const name=a.name+' · ';
    const local=Discovery.now();
    box.append(node('summary','',Discovery.today(a,local)||Discovery.opening(a,local)||'Daily status & opening'));
    const daily=choices(a,'walkToday',name+'Today',[['','No daily notice'],...['Walk-ins welcome','Call first','Fully booked'].map(v=>[v,v])],()=>{
      a.walkDate=a.walkToday?Discovery.now().slice(0,10):'';
      box.querySelector('summary').textContent=Discovery.today(a)||Discovery.opening(a)||'Daily status & opening';
    });
    daily.querySelector('select').value=Discovery.today(a,local);
    const slot=field(a,'opening',name+'Next opening',{hint:'Maryville time. Clears from the site when the start time passes.'});
    const input=slot.querySelector('input');input.type='datetime-local';
    input.addEventListener('input',()=>box.querySelector('summary').textContent=Discovery.today(a)||Discovery.opening(a)||'Daily status & opening');
    box.append(daily,node('small','','Only for today. Expires at midnight in Maryville.'),slot);
    return box;
  }
  function photo(cell,ph,arr,index,attach,field,choices){
    const details=node('details','art-fields');
    const more=node('div');
    const summary=node('summary');
    const text=(key,title,opts={})=>{
      const f=field(ph,key,title,{...opts,onInput:attach});
      f.querySelector('input,textarea').setAttribute('aria-label',title+' for photo '+(index+1));return f;
    };
    function draw(){
      more.replaceChildren();
      details.hidden=['unlisted','portrait'].includes(ph.kind);
      const state=Discovery.availability(ph);
      summary.textContent=ph.kind==='flash'?state+' · Flash details':ph.kind==='healed'?'Pair with fresh work':'Title & filters';
      if(ph.kind==='healed'){
        const items=arr.map(Studio.photo).filter(x=>x.src!==ph.src && Discovery.isWork(x));
        const pair=choices(ph,'freshSrc','Fresh photo',[['','Select a matching piece'],...items.map(x=>[x.src,Discovery.ref(x.src)+' · '+(x.title||x.src.split('/').pop())])],attach);
        more.append(pair,node('small','','Use two approved photos of the same tattoo. Unpaired images stay hidden.'));
        return;
      }
      more.append(text('title','Piece title'));
      if(ph.kind==='flash'){
        const s=choices(ph,'status','Design status',Discovery.states.map(v=>[v,v]),()=>{
          attach();summary.textContent=Discovery.availability(ph)+' · Flash details';
        });
        s.querySelector('select').value=state;
        more.append(s,text('size','Design size',{placeholder:'3–4 inches'}),text('price','Price in USD',{placeholder:'Ask the artist'}));
      }else{
        const options=node('fieldset','tag-list');
        options.append(node('legend','','Portfolio filters'));
        const values=new Set((ph.tags||'').split(',').map(x=>x.trim()).filter(Boolean));
        for(const tag of Discovery.tags){
          const choice=node('label');const check=node('input');check.type='checkbox';check.checked=values.has(tag);
          check.onchange=()=>{if(check.checked)values.add(tag);else values.delete(tag);ph.tags=[...values].join(', ');attach();};
          choice.append(check,tag);options.append(choice);
        }
        more.append(options,text('spotlight','Portfolio position',{placeholder:'Optional, 1 is first'}));
      }
    }
    details.append(summary,more);cell.append(details);
    draw();
    return ()=>{draw();details.open=!details.hidden;};
  }
  function dashboard(root,team,photos,go,gallery){
    const now=Discovery.now(),day=now.slice(0,10);
    const all=team.map(a=>({a,photos:photos(a.gallery||a.slug).map(Studio.photo)}));
    const inventory=all.flatMap(x=>x.photos.filter(p=>p.kind==='flash').map(p=>({...p,a:x.a})));
    const slots=team.filter(a=>Discovery.opening(a,now));
    const walk=team.filter(a=>Discovery.today(a,now)==='Walk-ins welcome');
    const area=node('section','studio-pulse');
    const panels=node('div','pulse-numbers');
    const count=(name,n,open)=>{const b=button('',open,'pulse-number');b.append(node('strong','',String(n)),node('span','',name));panels.append(b);};
    count('Taking walk-ins',walk.length,()=>go('schedule'));
    count('Upcoming openings',slots.length,()=>go('schedule'));
    const available=inventory.filter(p=>Discovery.availability(p)==='Available');
    count('Available flash',available.length,()=>gallery(available[0]?.a.gallery||team[0]?.gallery||'shop'));
    const events=(D.get('events')||[]).filter(e=>!e.hidden&&(e.end||e.start)>=day).sort((a,b)=>a.start.localeCompare(b.start));
    count('Upcoming events',events.length,()=>go('events'));
    const band=node('div','pulse-row');
    const next=node('div','desk-card pulse-card');
    next.append(node('h3','','On the calendar'));
    const upcoming=[...events.map(e=>({date:e.start,caption:e.name,panel:'events'})),
      ...slots.map(a=>({date:a.opening,caption:a.name+' · '+Discovery.opening(a,now),panel:'schedule'})),
      ...photos('guests').map(Studio.photo).filter(p=>p.visitDate>=day).map(p=>({date:p.visitDate,caption:p.caption||'Guest artist',panel:'guests'}))]
      .sort((a,b)=>a.date.localeCompare(b.date));
    if(!upcoming.length)next.append(node('p','','No upcoming events, guest visits or openings listed.'));
    for(const r of upcoming.slice(0,5))next.append(button(r.date.slice(0,10)+' · '+r.caption,()=>go(r.panel)));
    const refresh=node('details','pulse-review');
    const check=all.filter(row=>Discovery.recent(row.photos,now));
    refresh.append(node('summary','',check.length+' portfolios to review'));
    for(const row of check)
      refresh.append(button(row.a.name+' · '+(row.photos.some(Discovery.isWork)?Discovery.recent(row.photos,now):'No work added'),()=>gallery(row.a.gallery||row.a.slug)));
    next.append(refresh);
    const inventoryBox=node('details','pulse-review');
    inventoryBox.append(node('summary','',inventory.length+' flash designs'));
    for(const p of inventory)inventoryBox.append(button([p.a.name,p.title||Discovery.ref(p.src),Discovery.availability(p)].join(' · '),()=>gallery(p.a.gallery)));
    next.append(inventoryBox);
    const insights=node('div','desk-card pulse-card');
    insights.append(node('h3','','Website activity'));
    const enabled=D.get('site')?.analytics?.enabled;
    const preview=A.isOffline();
    function show(rows){
      const sum=event=>rows.filter(r=>r.event===event).reduce((n,r)=>n+Number(r.count),0);
      const leader=event=>rows.filter(r=>r.event===event).sort((a,b)=>b.count-a.count)[0];
      const names=slug=>team.find(a=>a.slug===slug)?.name||'Artist';
      const best=leader('artist'),work=leader('piece');
      insights.append(node('p','',preview?'This demo tab only':'Last 30 days · Visitors who opted in'));
      insights.append(node('strong','activity-total',sum('piece')+' piece views · '+sum('save')+' saves'));
      if(best)insights.append(node('p','','Most viewed artist · '+names(best.slug)+' ('+best.count+')'));
      if(work){
        const p=all.find(r=>r.a.slug===work.slug)?.photos.find(p=>Discovery.ref(p.src)===work.item);
        insights.append(node('p','','Most viewed work · '+names(work.slug)+' / '+(p?.title||work.item)+' ('+work.count+')'));
      }
      insights.append(node('p','',sum('plan')+' notes prepared · '+(sum('consult')+sum('piercing'))+' consult page views · '+sum('checkout')+' checkout clicks'));
      insights.append(node('small','','Page views and clicks do not confirm bookings or payments.'));
    }
    if(preview)show(window.ilyMetrics||[]);
    else if(enabled && D.get('site')?.activityReports && D.backend?.stats)D.backend.stats().then(result=>{
      if(!result.enabled)insights.append(node('p','','Studio counters are not connected. Check your Google Analytics reports.'));
      else show(result.rows);
    }).catch(()=>insights.append(node('p','','Activity reports unavailable.')));
    else insights.append(node('p','',enabled?'Turn on studio counters below to see activity here.':'Optional analytics are off. Enable visitor consent in Connections to start measuring interest.'));
    const settings=D.get('site');
    if(settings){
      const label=node('label','report-toggle');
      const report=node('input');report.type='checkbox';report.checked=settings.activityReports===true;
      report.onchange=()=>{settings.activityReports=report.checked;D.touch();};
      label.append(report,' Count activity in Studio Manager');
      insights.append(label,node('small','',window.ILY_FIREBASE?'Uses Firestore when analytics is enabled and visitors consent.':'Requires the activity database, analytics enabled and visitor consent.'));
    }
    insights.append(button('Analytics settings →',()=>go('connections')));
    band.append(next,insights);area.append(panels,band);root.append(area);
  }
  return {schedule,photo,dashboard};
})();
