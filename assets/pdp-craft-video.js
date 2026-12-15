// PDP craft video: desktop plays the full-resolution original, phones the
// 1080p rendition (see pdp-craft-video.liquid). Falls back to the rendition
// if the original fails, and only starts loading once the section is near.
(() => {
  const desktop = window.matchMedia('(min-width: 750px)');

  const start = (video) => {
    if (video.dataset.started) return;
    video.dataset.started = '1';
    const fallback = video.dataset.srcMobile;
    const src = desktop.matches ? video.dataset.srcDesktop || fallback : fallback;
    if (!src) return;
    video.addEventListener(
      'error',
      () => {
        if (fallback && video.src !== fallback) {
          video.src = fallback;
          video.play().catch(() => {});
        }
      },
      { once: true }
    );
    video.muted = true;
    video.src = src;
    video.play().catch(() => {});
  };

  const init = () => {
    const videos = document.querySelectorAll('.pdp-craft__video');
    if (!videos.length) return;
    if (!('IntersectionObserver' in window)) {
      videos.forEach(start);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          io.unobserve(entry.target);
          start(entry.target);
        });
      },
      { rootMargin: '400px 0px' }
    );
    videos.forEach((v) => io.observe(v));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
