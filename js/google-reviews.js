// One Places UI Kit request per visit to Client Love. Google renders and attributes the reviews.
window.StudioReviews = function (fallback) {
  'use strict';
  const panel = document.getElementById('google-reviews');
  const section = panel?.closest('#reviews');
  if (!section || window !== window.top || window.ILYTPreview || window.ILYDraftView ||
      location.origin !== 'https://iloveyou.tattoo' ||
      new URLSearchParams(location.search).has('studio-preview')) {
    fallback();
    return;
  }

  const layout = panel.closest('.review-layout');
  const status = panel.querySelector('[role=status]');
  const request = new AbortController();
  let finished = false;
  let deadline;
  let widget;
  function finish(success) {
    if (finished) return;
    finished = true;
    clearTimeout(deadline);
    request.abort();
    if (window.gm_authFailure === failed) delete window.gm_authFailure;
    panel.removeAttribute('aria-busy');
    status.hidden = true;
    if (!success) {
      widget?.remove();
      panel.hidden = true;
      layout.classList.remove('with-google');
      fallback();
    }
  }
  const failed = () => finish(false);

  async function load() {
    if (!section.isConnected || section.hidden) return;
    layout.classList.add('with-google');
    panel.hidden = false;
    panel.setAttribute('aria-busy', 'true');
    deadline = setTimeout(failed, 16000);
    try {
      const response = await fetch('https://ilytattoo-staging.web.app/client-love.txt', {
        credentials:'omit', signal:request.signal
      });
      if (!response.ok) return failed();
      const key = (await response.text()).trim();
      if (!/^AIza[\w-]{35}$/.test(key) || finished) return failed();

      const script = document.createElement('script');
      const params = new URLSearchParams({key, v:'weekly', loading:'async',
        libraries:'places', callback:'studioReviewsReady'});
      script.src = 'https://maps.googleapis.com/maps/api/js?' + params;
      script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.onerror = failed;
      window.gm_authFailure = failed;
      window.studioReviewsReady = async () => {
        delete window.studioReviewsReady;
        if (finished) return;
        try {
          await window.google.maps.importLibrary('places');
          if (finished || !section.isConnected) return;
          widget = panel.querySelector('template').content.firstElementChild.cloneNode(true);
          widget.addEventListener('gmp-load', () => finish(true), {once:true});
          widget.addEventListener('gmp-error', failed, {once:true});
          panel.insertBefore(widget, panel.querySelector('.review-terms'));
        } catch { failed(); }
      };
      document.head.append(script);
    } catch { failed(); }
  }

  if (!('IntersectionObserver' in window)) return load();
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      load();
    }
  }, {rootMargin:'480px 0px'});
  observer.observe(section);
};
