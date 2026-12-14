/* Optional GA4. Only the public production host can request the tag.
   The editor shows a working consent preview with no third-party requests. */
(() => {
  'use strict';
  const preview = !!window.ILYTPreview;
  if (!preview && (window.self !== window.top || location.protocol !== 'https:' ||
    !['iloveyou.tattoo','www.iloveyou.tattoo'].includes(location.hostname) ||
    location.pathname.startsWith('/admin') || new URLSearchParams(location.search).has('studio-preview'))) return;

  window.studioSite.then(site => {
    const id = site.analytics?.measurementId;
    if (site.analytics?.enabled !== true || !StudioLinks.measurement(id)) return;
    const key = 'ily-analytics-choice-' + id;
    let loaded = false;
    const block = 'ga-disable-' + id;
    function getChoice() {
      if (preview) return null;
      try { return localStorage.getItem(key); } catch { return null; }
    }
    function apply(allowed) {
      if (preview) return;
      window[block] = !allowed;
      if (!allowed || loaded) return;
      loaded = true;
      const queue = window.dataLayer = window.dataLayer || [];
      function gtag() { queue.push(arguments); }
      gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',
        ad_user_data:'denied',ad_personalization:'denied'});
      gtag('js',new Date());
      gtag('config',id,{
        allow_google_signals:false, allow_ad_personalization_signals:false,
        page_location:location.origin+location.pathname, page_referrer:''
      });
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = 'https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);
      document.head.append(script);
    }
    const box = document.createElement('aside');
    box.className = 'analytics-choice';
    box.setAttribute('aria-label','Optional analytics');
    const copy = document.createElement('p');
    copy.textContent = (preview ? 'Preview only · ' : '') +
      'May we use Google Analytics cookies to see which pages people visit? You can change your choice in the footer.';
    function button(text,fn) {
      const b = document.createElement('button');
      b.type='button';
      b.textContent=text;
      b.onclick=fn;
      return b;
    }
    const open = button('Analytics choices',()=>{
      box.hidden=false;
      decline.focus();
    });
    open.className = 'analytics-settings';
    function decide(value) {
      if (!preview) {
        try { localStorage.setItem(key,value); } catch { /* Current page only. */ }
      }
      box.hidden=true;
      apply(value==='allow');
      if (open.getBoundingClientRect().top < innerHeight) open.focus({preventScroll:true});
    }
    const decline=button('No thanks',()=>decide('deny'));
    box.append(copy,decline,button('Allow analytics',()=>decide('allow')));
    const choice = getChoice();
    box.hidden = choice==='allow' || choice==='deny';
    (document.querySelector('footer') || document.body).append(open);
    document.body.append(box);
    if (!preview) {
      apply(choice==='allow');
      window.addEventListener('storage',event=>{
        if (event.key !== key && event.key !== null) return;
        const saved=getChoice();
        apply(saved==='allow');
        box.hidden=saved==='allow' || saved==='deny';
      });
    }
  });
})();
