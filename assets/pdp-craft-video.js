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

  // Same sound control as the home brand film (custom-banner-audio.js).
  const attachSound = () => {
    if (!window.TBKVideoSound) return;
    document.querySelectorAll('.pdp-craft').forEach((section) => {
      const media = section.querySelector('.pdp-craft__media');
      if (!media) return;
      window.TBKVideoSound.attach({
        root: section,
        container: media,
        muteButton: media.querySelector('.custom-banner-mute-toggle'),
        videos: Array.from(media.querySelectorAll('.pdp-craft__video')),
      });
    });
  };

  const ready = () => {
    init();
    attachSound();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ready);
  } else {
    ready();
  }
})();
