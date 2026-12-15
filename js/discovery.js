/* The owner editor and visitor pages interpret the same portfolio records. */
globalThis.Discovery = (() => {
  'use strict';
  const tags = ['Black & gray','Color','Florals','Animals','Tiny tattoos','Illustrations'];
  const states = ['Available','Reserved','Claimed'];
  const isWork = p => !p.kind || p.kind==='work';
  const ref = src => (src.split('/').pop().split('.')[0].replace(/^.*?_([0-9]{3,})$/,'$1').slice(-8));
  function availability(photo) {
    return states.includes(photo.status) ? photo.status : photo.status ? 'Reserved' : 'Available';
  }
  function catalog(person, photos) {
    const healed = new Map(photos.filter(p=>p.kind==='healed' && p.freshSrc).map(p=>[p.freshSrc,p.src]));
    return photos.filter(p => isWork(p)||p.kind==='flash').map(photo=>{
      const labels = String(photo.tags||'').split(',').map(t=>t.trim()).filter(Boolean);
      const flash = photo.kind==='flash';
      const kind = flash ? 'Flash' : labels.includes('Illustrations') ? 'Illustration' : 'Tattoo';
      const number = ref(photo.src);
      const amount = Number(photo.price);
      return {id:photo.src, image:photo.src, thumb:photo.thumb, number, kind, artist:person.name, slug:person.slug,
        title:photo.title || photo.caption || kind+' '+number,
        groups:labels, rank:Number(photo.spotlight)||999, ig:photo.instagram||person.ig,
        healed:isWork(photo) ? healed.get(photo.src) : undefined, size:flash ? photo.size || '' : '',
        status:flash ? availability(photo) : '', price:flash && Number.isFinite(amount) && amount>0 ? amount : null};
    });
  }
  function visible(items,{artist='',group='',size='',budget='',flash=false}) {
    return items.filter(w=>(flash ? w.kind==='Flash' : w.kind!=='Flash') &&
      (!artist||artist===w.slug) && (!group||(flash ? w.status===group :
        group==='Healed' ? w.healed : w.groups.includes(group))) &&
      (!size||w.size===size) && (!budget||(w.price && w.price<=Number(budget))));
  }
  const time = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  function now(date=new Date()) {
    const p = Object.fromEntries(time.formatToParts(date).map(t=>[t.type,t.value]));
    return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
  }
  function opening(a,local=now()) {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(a.opening||'')||a.opening<=local) return '';
    return new Date(a.opening+':00Z').toLocaleString('en-US',{timeZone:'UTC',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  }
  function today(a,local=now()) {
    return a.walkDate===local.slice(0,10) && ['Walk-ins welcome','Call first','Fully booked'].includes(a.walkToday) ? a.walkToday : '';
  }
  function recent(photos,local=now()){
    const dates = photos.filter(isWork).map(p=>p.added).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d||'')).sort();
    return !dates.length ? 'Check last update' : Date.parse(local.slice(0,10))-Date.parse(dates.at(-1))>90*86400000 ? 'Over 90 days' : '';
  }
  function problem(photos) {
    for(const p of photos){
      if(p.spotlight && !/^[1-9]\d{0,3}$/.test(p.spotlight))return 'Use a portfolio position from 1 to 9999, or leave it blank.';
      if(p.kind==='flash'){
        if(p.status && !states.includes(p.status)) return 'Choose a flash status.';
        if(p.price && (!/^\d{1,6}(\.\d{1,2})?$/.test(p.price)||Number(p.price)<=0))return 'Enter a positive flash price without a dollar sign, or leave it blank.';
      }
      if(p.kind==='healed' && p.freshSrc && !photos.some(o=>isWork(o)&&o.src===p.freshSrc))return 'Choose an existing current work photo for the healed comparison or clear the pairing.';
    }
    const pairs = photos.filter(p=>p.kind==='healed'&&p.freshSrc).map(p=>p.freshSrc);
    if(new Set(pairs).size!==pairs.length)return 'Pair only one healed image with each fresh photo.';
    return '';
  }
  return {tags, states, catalog, visible, availability, now, today, opening, recent, problem, isWork, ref};
})();
