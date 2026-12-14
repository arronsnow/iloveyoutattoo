(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const grid = get('piercing-grid');
  const status = get('g-status');
  const tabs = get('g-tabs');
  const {el, link, viewWork, availability, instagram} = StudioTiles;
  const short = {ears:'Ears', face:'Face', jewelry:'Jewelry'};
  const count = n => n + (n === 1 ? ' photo' : ' photos');

  function piercingDetails(info, artist) {
    info.append(el('div','acc-role overline','Resident piercer'),
      el('h2','profile-name',artist.name),
      el('div','acc-style','Placement & jewelry'));
    availability(info,artist);
    const intro = el('div','acc-bio');
    intro.append(el('p','',artist.piercingIntro || 'Talk with us about placement, jewelry and the look you have in mind.'));
    const actions = el('div','acc-actions');
    actions.append(link('Piercing consult →','/piercingbooking/','btn-gold'), viewWork('View piercings ↓'));
    if (Studio.instagram(artist.ig)) actions.append(instagram(artist.ig));
    if (artist.hasProfile) actions.append(link('Tattoo profile →','/team/#zoie'));
    info.append(intro,actions);
  }

  function profile(info, entry) {
    if (entry.service) return piercingDetails(info,entry);
    info.append(el('div','acc-role overline','Portfolio · ' + count(entry.photos.length)),
      el('h2','profile-name',entry.name));
    const samples = el('div','collection-samples');
    entry.photos.slice(0,3).forEach((_,i) => {
      samples.append(window.studioThumbnail(entry.photos,i,entry.name,'piercing-photo'));
    });
    const actions = el('div','acc-actions');
    actions.append(link('Piercing consult →','/piercingbooking/','btn-gold'), viewWork('View gallery ↓'));
    info.append(samples,actions);
  }

  async function start() {
    const [roster,photos] = await Promise.all([
      window.studioArtists.catch(() => []), Studio.gallery('zoie-piercing').catch(() => null)
    ]);
    const artist = Studio.piercer(roster);
    artist.photos = photos || [];
    const entries = [artist,...Studio.piercingCollections(artist.photos)];
    for (const entry of entries) {
      if (entry.collection) entry.shortLabel = short[entry.slug];
      const b = el('button','btn-outline',entry.service ? 'All work' : entry.name);
      b.onclick = () => select(entry,true);
      tabs.append(b);
    }
    tabs.hidden = entries.length === 1;
    const tiles = StudioTiles.create(entries,profile,entry => select(entry,true));
    function select(entry, updateHash) {
      const hash = entry.slug;
      if (updateHash) history.replaceState(null, '', '#' + hash);
      tiles.activate(entry);
      entries.forEach((item,i) => tabs.children[i].setAttribute('aria-pressed',String(item === entry)));
      const title = entry.service ? (artist.hasProfile ? artist.name + '’s piercing work' : 'Piercing work') : entry.name;
      get('g-title').textContent = title;
      get('g-count').textContent = photos ? count(entry.photos.length) : '';
      grid.replaceChildren(...entry.photos.map((_,i) =>
        window.studioThumbnail(entry.photos,i,title,'piercing-photo')));
      status.hidden = !!entry.photos.length;
      status.textContent = photos ? 'More work coming soon.' : 'Photos unavailable. Please try again later.';
    }
    function followHash() {
      const hash = location.hash.slice(1);
      select(entries.find(item => item.slug === hash) || artist,false);
    }
    followHash();
    window.addEventListener('hashchange',() => {
      if (location.hash !== '#aftercare') followHash();
    });
    if (location.hash === '#aftercare') get('aftercare').scrollIntoView({block:'start',behavior:'instant'});
  }
  start().catch(() => { status.textContent = 'Could not load piercing work. Please try again later.'; });
})();
