document.addEventListener('DOMContentLoaded', () => {
  // Desktop/mobile video pair: neither autoplays from markup, so play only
  // the one matching the viewport and pause the other when it flips.
  const mobileQuery = window.matchMedia('(max-width: 768px)');
  const pairs = Array.from(document.querySelectorAll('.custom-inset-image-wrap')).filter((wrap) =>
    wrap.querySelector('.custom-inset-image-video--mobile')
  );
  const syncVideos = () => {
    pairs.forEach((wrap) => {
      const desktop = wrap.querySelector('.custom-inset-image-video--desktop');
      const mobile = wrap.querySelector('.custom-inset-image-video--mobile');
      const [active, idle] = mobileQuery.matches ? [mobile, desktop] : [desktop, mobile];
      if (idle) idle.pause();
      if (active) {
        const playing = active.play();
        if (playing && playing.catch) playing.catch(() => {});
      }
    });
  };
  if (pairs.length) {
    syncVideos();
    mobileQuery.addEventListener('change', syncVideos);
  }

  // Same sound control as the home brand film (custom-banner-audio.js), on
  // instances with the "Mute/unmute button" setting on.
  if (window.TBKVideoSound) {
    document.querySelectorAll('.custom-inset-image-wrap[data-video-sound]').forEach((wrap) => {
      window.TBKVideoSound.attach({
        root: wrap.closest('.custom-inset-image-section') || wrap,
        container: wrap,
        muteButton: wrap.querySelector('.custom-banner-mute-toggle'),
        videos: Array.from(wrap.querySelectorAll('.custom-inset-image-video')),
      });
    });
  }

  document.querySelectorAll('.custom-inset-image-section').forEach((section) => {
    // site-animations.js claims this section and runs the richer
    // signature reveal instead.
    if (section.dataset.haClaimed) return;
    const image = section.querySelector('.custom-inset-image-img, .placeholder-svg');
    if (!image || !window.initScrollReveal) return;

    window.initScrollReveal(image, [image], {
      from: { opacity: 0, y: -56, scale: 1.04 },
      to: { scale: 1, duration: 1.1 },
      threshold: 0.2,
    });
  });
});
