// Wrapped and guarded: besides the home banner this file is also included by
// other video sections (for window.TBKVideoSound), so a page can carry the
// <script> more than once; only the first copy runs.
(() => {
if (window.TBKVideoSound) return;

// --- Playback ---------------------------------------------------------------
// The section renders both breakpoints' videos with preload="none" and no
// autoplay attribute (see custom-banner.liquid), so this is the only thing
// that ever starts one. Driving it from here rather than the attribute is
// what makes iOS reliable: Safari only autoplays when the muted *property*
// is true at play() time, and in Low Power Mode it rejects autoplay outright
// -- the play() promise rejection is the only signal, so the next touch
// retries it instead of leaving the poster up for good. It also means only
// the variant CSS is showing ever downloads, and playback stops while the
// banner is off-screen or the tab is hidden.
const BANNER_MOBILE_QUERY = window.matchMedia('(max-width: 749px)');

const initBannerPlayback = (root) => {
  const desktopVideo = root.querySelector('.custom-banner_desktop-video');
  const mobileVideo = root.querySelector('.custom-banner_mobile-video');
  const videos = [desktopVideo, mobileVideo].filter(Boolean);
  if (!videos.length) return;

  videos.forEach((video) => {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    // Reveals it over the section's solid background (see custom-banner.css).
    // The section's inline starter usually got it playing before this ran, so
    // catch the already-playing case too rather than wait for an event that
    // has been and gone.
    if (video.readyState >= 2) video.classList.add('is-ready');
    else {
      video.addEventListener('loadeddata', () => video.classList.add('is-ready'), { once: true });
      video.addEventListener('playing', () => video.classList.add('is-ready'), { once: true });
    }
  });

  // Data Saver users get the poster until they touch the page.
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  let autoplayAllowed = !saveData;
  let inView = true;
  let gestureArmed = false;

  // Null when the visible breakpoint shows an image instead of a video.
  const activeVideo = () => (BANNER_MOBILE_QUERY.matches ? mobileVideo : desktopVideo);

  const armGestureRetry = () => {
    if (gestureArmed) return;
    gestureArmed = true;
    const retry = () => {
      gestureArmed = false;
      autoplayAllowed = true;
      ['touchstart', 'pointerdown', 'keydown'].forEach((type) => document.removeEventListener(type, retry));
      sync();
    };
    ['touchstart', 'pointerdown', 'keydown'].forEach((type) =>
      document.addEventListener(type, retry, { passive: true })
    );
  };

  const sync = () => {
    const active = activeVideo();
    const shouldPlay = active && inView && !document.hidden;

    videos.forEach((video) => {
      if (video !== active || !shouldPlay) video.pause();
    });

    if (!shouldPlay || !active.paused) return;
    if (!autoplayAllowed) {
      armGestureRetry();
      return;
    }

    active.preload = 'auto';
    const attempt = active.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        // Resuming with sound (after scrolling back, or returning to the tab)
        // isn't a user gesture, so iOS refuses it and the film sat paused.
        // Drop back to muted -- always allowed -- and let the button know.
        if (!active.muted) {
          videos.forEach((video) => {
            video.muted = true;
          });
          root.dispatchEvent(new CustomEvent('custom-banner:force-muted'));
          const retry = active.play();
          if (retry && typeof retry.catch === 'function') retry.catch(armGestureRetry);
          return;
        }
        armGestureRetry();
      });
    }
  };

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      (entries) => {
        inView = entries[entries.length - 1].isIntersecting;
        sync();
      },
      { rootMargin: '200px 0px' }
    ).observe(root);
  }

  BANNER_MOBILE_QUERY.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
};

// --- Sound toggle -------------------------------------------------------------
// The mute button + cursor-following "Unmute Video" tag. Shared: the home brand
// film wires it up below, and other video sections (About hero, PDP craft
// video) call window.TBKVideoSound.attach() with their own elements so they
// behave identically. `root` is what the scroll-out auto-mute watches,
// `container` is the hover/click area for the cursor tag.
//
// Shared live mouse position -- same convention as custom-audio-player.js's
// cursor tag: only used to POSITION the tag. Whether it counts as hovering
// the video is decided separately via the browser's own :hover state (see
// tick() below), not from these coordinates.
let mouseX = -Infinity;
let mouseY = -Infinity;
let hasMouse = false;
let mouseTracked = false;
const trackMouse = () => {
  if (mouseTracked) return;
  mouseTracked = true;
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    mouseX = event.clientX;
    mouseY = event.clientY;
    hasMouse = true;
  });
};

// A 25ms silent WAV. Playing it unmuted is how we ask the browser whether this
// page may start sound on its own yet: the autoplay policy is per document, so
// the answer holds for the film too. navigator.getAutoplayPolicy (Firefox)
// answers directly where it exists.
const SILENT_WAV =
  'data:audio/wav;base64,UklGRuwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YcgAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

const canPlayWithSound = () => {
  if (navigator.userActivation && navigator.userActivation.hasBeenActive) return Promise.resolve(true);
  if (typeof navigator.getAutoplayPolicy === 'function') {
    try {
      return Promise.resolve(navigator.getAutoplayPolicy('mediaelement') === 'allowed');
    } catch (error) {
      // Fall through to the probe.
    }
  }
  try {
    const probe = new Audio(SILENT_WAV);
    const attempt = probe.play();
    if (!attempt || typeof attempt.then !== 'function') return Promise.resolve(!probe.paused);
    return attempt.then(
      () => {
        probe.pause();
        return true;
      },
      () => false
    );
  } catch (error) {
    return Promise.resolve(false);
  }
};

const attachVideoSound = ({ root, container, muteButton, videos, startUnmuted = false }) => {
  if (!root || !container || !muteButton || !videos || !videos.length) return;
  trackMouse();

  const muteIconMuted = muteButton.querySelector('.custom-banner-mute-icon-muted');
  const muteIconUnmuted = muteButton.querySelector('.custom-banner-mute-icon-unmuted');
  const cursorTag = container.querySelector('.custom-banner-cursor-tag');
  const cursorTagFlip = container.querySelector('.custom-banner-cursor-tag-flip');
  const cursorTagText = container.querySelector('.custom-banner-cursor-tag-text');

  const hasGsap = typeof window.gsap !== 'undefined';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fx = hasGsap && !reduceMotion;

  // Videos render muted (autoplay policies require it); this is the
  // in-memory mirror of that state.
  let isMuted = true;

  // Same masked-rise motion as custom-audio-player.js's cursor tag label
  // swap (see .ha-mask/.ha-unit in site-animations.js for the shared
  // signature): the mask clips while the label rises into place.
  const updateCursorTagLabel = (text) => {
    if (!cursorTagText || cursorTagText.textContent === text) return;
    if (!fx) {
      cursorTagText.textContent = text;
      return;
    }
    gsap
      .timeline()
      .to(cursorTagText, { yPercent: -120, duration: 0.3, ease: 'power3.in' })
      .call(() => {
        cursorTagText.textContent = text;
      })
      .set(cursorTagText, { yPercent: 120 })
      .to(cursorTagText, { yPercent: 0, duration: 0.5, ease: 'power4.out' });
  };

  const morphMuteIcon = (muted) => {
    if (!fx || !muteIconMuted || !muteIconUnmuted) return;
    const showing = muted ? muteIconMuted : muteIconUnmuted;
    const hiding = muted ? muteIconUnmuted : muteIconMuted;
    gsap.killTweensOf([showing, hiding]);
    gsap.set(hiding, { display: 'none' });
    gsap.fromTo(
      showing,
      { display: 'flex', opacity: 0, scale: 0.5, rotate: muted ? -35 : 35 },
      { opacity: 1, scale: 1, rotate: 0, duration: 0.35, ease: 'back.out(2.4)' }
    );
  };

  const bumpMuteButton = () => {
    if (!fx) return;
    gsap.killTweensOf(muteButton);
    gsap.fromTo(muteButton, { scale: 0.86 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.55)' });
  };

  // Muting fades the volume down and only actually cuts audio (muted=true)
  // once it's silent, in the tween's onComplete -- setting muted=true up
  // front would make the fade inaudible since it starts from already-silent.
  // Unmuting flips muted=false immediately (autoplay policy allows this
  // because every caller here is a direct click handler, a trusted user
  // gesture) and fades volume up from 0.
  const setMuted = (muted) => {
    if (muted === isMuted) return;
    isMuted = muted;

    muteButton.classList.toggle('is-unmuted', !muted);
    muteButton.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteButton.setAttribute('aria-label', muted ? 'Unmute video' : 'Mute video');
    morphMuteIcon(muted);
    updateCursorTagLabel(muted ? 'Unmute Video' : 'Mute Video');

    videos.forEach((video) => {
      if (!fx) {
        video.muted = muted;
        video.volume = muted ? 0 : 1;
        return;
      }
      gsap.killTweensOf(video);
      if (muted) {
        gsap.to(video, {
          volume: 0,
          duration: 0.5,
          ease: 'power2.out',
          onComplete: () => {
            video.muted = true;
          },
        });
      } else {
        video.muted = false;
        gsap.fromTo(video, { volume: 0 }, { volume: 1, duration: 0.5, ease: 'power2.out' });
      }
    });
  };

  // Unmuting also has to (re)start playback -- a video paused by Low Power
  // Mode or off-screen would otherwise just sit there "unmuted". Called
  // straight from the click, which is the user gesture iOS requires for
  // playing with sound.
  const playVisible = () => {
    videos.forEach((video) => {
      if (!video.paused || !video.getClientRects().length) return;
      video.preload = 'auto';
      const attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    });
  };

  // Set by startWithSound() below while it waits for a gesture to turn the
  // sound on; any deliberate toggle by the visitor cancels that.
  let soundGestureArmed = false;
  let rootInView = true;

  muteButton.addEventListener('click', () => {
    soundGestureArmed = false;
    bumpMuteButton();
    setMuted(!isMuted);
    if (!isMuted) playVisible();
  });

  // The playback controller had to fall back to muted on its own.
  root.addEventListener('custom-banner:force-muted', () => {
    if (isMuted) return;
    isMuted = true;
    if (hasGsap) videos.forEach((video) => gsap.killTweensOf(video));
    muteButton.classList.remove('is-unmuted');
    muteButton.setAttribute('aria-pressed', 'true');
    muteButton.setAttribute('aria-label', 'Unmute video');
    morphMuteIcon(true);
    updateCursorTagLabel('Unmute Video');
  });

  // --- Cursor-attached "mute/unmute" tag -----------------------------------
  // Only enabled with GSAP + motion allowed + a fine hover-capable pointer,
  // matching custom-audio-player.js's cursor tag exactly -- the physical
  // button above always works regardless, so the section never depends on
  // this for its core function.
  const supportsFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const CURSOR_EXCLUDED_SELECTOR = '.custom-banner-mute-toggle';
  const CURSOR_EXCLUDED_HOVER_SELECTOR = `${CURSOR_EXCLUDED_SELECTOR}:hover`;

  const CURSOR_TAG_OFFSET_X = 22;
  const CURSOR_TILT_MAX = 28;
  const CURSOR_TILT_FACTOR = 0.85;
  const CURSOR_TILT_VERTICAL_BOOST = 1.6;
  // Eased rather than the raw per-frame delta: a short, slow movement's real
  // signal is only a pixel or two, so on its own it is mostly the noise of
  // pointer coalescing landing unevenly across frames -- some frames get no
  // delta and the next one gets it all. Chasing that raw value tilts in
  // jerks; easing it lets a real stop decay out instead of snapping flat.
  const CURSOR_TILT_SMOOTHING = 0.35;
  // The pointer clips outside `:hover` for a frame or two on nearly every
  // pass -- crossing a gap, or content shifting under a stationary cursor.
  // Closing on the spot reads as the tag breaking; holding it open for a
  // beat and only closing if the pointer really has left lets it keep
  // gliding with the cursor through that instead.
  const CURSOR_CLOSE_DELAY = 180;

  const cursorTagEnabled = !!(cursorTag && cursorTagFlip && fx && supportsFinePointer);

  if (cursorTagEnabled) {
    // Moved to a direct child of <body> rather than left in place (unlike
    // custom-audio-player-cursor-tag, which stays put): site-animations.js
    // runs a "cinematic open" intro on .custom-banner-container itself
    // (gsap.fromTo(ctx.frame, {scale:1.06}, {scale:1, ...})) and, like GSAP
    // tweens generally, leaves the inline transform on it afterwards even
    // though the end value is scale(1). ANY transform on an ancestor --
    // even a visually-identity one -- makes that ancestor the containing
    // block for position:fixed descendants instead of the viewport, so the
    // tag was positioning itself relative to the (transformed) video
    // container rather than the cursor once that intro finished, landing
    // far from the pointer. Re-parenting to <body>, which nothing here
    // ever transforms, guarantees position:fixed resolves against the
    // viewport regardless of what any other script does to this section.
    document.body.appendChild(cursorTag);
    cursorTag.classList.add('is-enabled');

    gsap.set(cursorTag, { xPercent: 0, yPercent: -50 });
    gsap.set(cursorTagFlip, {
      transformOrigin: 'center center',
      transformPerspective: 200,
      rotationX: -100,
      opacity: 0,
    });

    const moveX = gsap.quickTo(cursorTag, 'x', { duration: 0.55, ease: 'power3' });
    const moveY = gsap.quickTo(cursorTag, 'y', { duration: 0.55, ease: 'power3' });
    const setTilt = gsap.quickTo(cursorTagFlip, 'rotation', { duration: 0.3, ease: 'power2' });

    let suppressed = false;
    let isOpen = false;
    let isFlipping = false;
    let isOverContainer = false;
    let prevRawX = 0;
    let prevRawY = 0;
    // Smoothed pointer delta the tilt actually reads from.
    let tiltDeltaX = 0;
    let tiltDeltaY = 0;
    let closeTimer = null;

    const openTag = () => {
      if (isOpen) return;
      isOpen = true;
      isFlipping = true;
      gsap.killTweensOf(cursorTagFlip, 'rotationX,opacity');
      gsap.set(cursorTagFlip, { rotation: 0 });
      gsap.to(cursorTagFlip, {
        rotationX: 0,
        opacity: 1,
        duration: 0.6,
        ease: 'back.out(1.15)',
        onComplete: () => {
          isFlipping = false;
        },
      });
    };

    const closeTag = () => {
      if (!isOpen) return;
      isOpen = false;
      isFlipping = true;
      gsap.killTweensOf(cursorTagFlip, 'rotationX,opacity');
      gsap.set(cursorTagFlip, { rotation: 0 });
      gsap.to(cursorTagFlip, {
        rotationX: -100,
        opacity: 0,
        duration: 0.4,
        ease: 'power2.inOut',
        onComplete: () => {
          isFlipping = false;
        },
      });
    };

    const tick = () => {
      if (!hasMouse) return;

      const nowOver = container.matches(':hover');

      if (nowOver) {
        // Back over the section before the grace period ran out: the tag
        // was never really left, so there is nothing to cancel back out of.
        if (closeTimer) {
          clearTimeout(closeTimer);
          closeTimer = null;
        }

        if (!isOverContainer) {
          isOverContainer = true;
          prevRawX = mouseX;
          prevRawY = mouseY;
          tiltDeltaX = 0;
          tiltDeltaY = 0;
          gsap.set(cursorTag, { x: mouseX + CURSOR_TAG_OFFSET_X, y: mouseY });
        }
      } else if (isOverContainer && !closeTimer) {
        closeTimer = setTimeout(() => {
          closeTimer = null;
          isOverContainer = false;
          closeTag();
        }, CURSOR_CLOSE_DELAY);
      }

      // Still true through the grace window, so the tag keeps gliding with
      // the pointer instead of freezing where :hover happened to drop.
      if (!isOverContainer) return;

      moveX(mouseX + CURSOR_TAG_OFFSET_X);
      moveY(mouseY);

      // Only while the pointer is genuinely inside. Nothing is hovered
      // during the grace window, so re-running this there would read as
      // "just left the excluded control" and flip the tag open on the way
      // out, a beat before the close lands.
      if (nowOver) {
        const overExcluded = !!container.querySelector(CURSOR_EXCLUDED_HOVER_SELECTOR);
        if (overExcluded !== suppressed) {
          suppressed = overExcluded;
          if (suppressed) closeTag();
          else openTag();
        } else if (!suppressed && !isOpen) {
          openTag();
        }
      }

      if (!isFlipping) {
        const deltaX = mouseX - prevRawX;
        const deltaY = mouseY - prevRawY;
        tiltDeltaX += (deltaX - tiltDeltaX) * CURSOR_TILT_SMOOTHING;
        tiltDeltaY += (deltaY - tiltDeltaY) * CURSOR_TILT_SMOOTHING;
        const raw = -tiltDeltaX + tiltDeltaY * CURSOR_TILT_VERTICAL_BOOST;
        setTilt(gsap.utils.clamp(-CURSOR_TILT_MAX, CURSOR_TILT_MAX, raw * CURSOR_TILT_FACTOR));
      }
      prevRawX = mouseX;
      prevRawY = mouseY;
    };

    gsap.ticker.add(tick);

    container.addEventListener('click', (event) => {
      if (event.target.closest(CURSOR_EXCLUDED_SELECTOR)) return;
      soundGestureArmed = false;
      bumpMuteButton();
      setMuted(!isMuted);
      if (!isMuted) playVisible();
    });
  }

  // --- Fade out + mute once the section has fully scrolled out of view ---
  // threshold:0 fires exactly when the pin space crosses from any overlap
  // with the viewport to none -- "completely scrolled out", either above or
  // below. Scrolling back in does NOT auto-resume sound: browsers only
  // allow unmuted playback to start from a trusted user gesture, and a
  // scroll callback isn't one, so setMuted(true) here is the only direction
  // that would reliably work anyway.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          rootInView = entry.isIntersecting;
          if (entry.isIntersecting) return;
          setMuted(true);
        });
      },
      { threshold: 0 }
    );
    observer.observe(root);
  }

  // --- Start with sound (opt-in per section) --------------------------------
  // Browsers only let a page start sound on its own once the visitor has
  // interacted with the site (Chrome also allows it on sites people visit a
  // lot; iOS never does). So: turn the sound on straight away where that is
  // allowed, otherwise keep the film playing muted and turn the sound on at
  // the visitor's first tap, click or key press while the film is on screen.
  if (!startUnmuted) return;

  const visibleVideo = () => videos.find((video) => video.getClientRects().length);

  const unmuteNow = () => {
    setMuted(false);
    playVisible();
    // Belt and braces: if the browser still refused (it pauses the video
    // rather than throwing), go back to muted playback and wait for a gesture.
    setTimeout(() => {
      const active = visibleVideo();
      if (isMuted || !active || !active.paused || !rootInView || document.hidden) return;
      videos.forEach((video) => {
        video.muted = true;
      });
      root.dispatchEvent(new CustomEvent('custom-banner:force-muted'));
      const retry = active.play();
      if (retry && typeof retry.catch === 'function') retry.catch(() => {});
      armSoundGesture();
    }, 400);
  };

  // pointerdown counts as a gesture only for a mouse; a touch is confirmed on
  // pointerup/touchend, and a scroll swipe never is -- userActivation.isActive
  // tells them apart where it exists.
  const GESTURE_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'];

  const onSoundGesture = (event) => {
    if (!soundGestureArmed) return disarmSoundGesture();
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    if (!rootInView || document.hidden) return;
    disarmSoundGesture();
    // The mute button, and the film itself where the cursor tag runs, already
    // toggle the sound on their own click.
    const target = event.target instanceof Element ? event.target : null;
    if (target && (target.closest('.custom-banner-mute-toggle') || (cursorTagEnabled && container.contains(target)))) return;
    if (isMuted) unmuteNow();
  };

  const disarmSoundGesture = () => {
    soundGestureArmed = false;
    GESTURE_EVENTS.forEach((type) => document.removeEventListener(type, onSoundGesture, true));
  };

  const armSoundGesture = () => {
    if (soundGestureArmed) return;
    soundGestureArmed = true;
    GESTURE_EVENTS.forEach((type) => document.addEventListener(type, onSoundGesture, true));
  };

  canPlayWithSound().then((allowed) => {
    if (!isMuted) return;
    if (allowed && rootInView && !document.hidden) unmuteNow();
    else armSoundGesture();
  });
};

window.TBKVideoSound = { attach: attachVideoSound };

document.addEventListener('DOMContentLoaded', () => {
  const banners = document.querySelectorAll('[data-custom-banner-pin]');
  if (!banners.length) return;

  banners.forEach((pinSpace) => {
    initBannerPlayback(pinSpace);
    attachVideoSound({
      root: pinSpace,
      container: pinSpace.querySelector('.custom-banner-container'),
      muteButton: pinSpace.querySelector('.custom-banner-mute-toggle'),
      videos: Array.from(pinSpace.querySelectorAll('.custom-banner_desktop-video, .custom-banner_mobile-video')),
      startUnmuted: pinSpace.hasAttribute('data-start-unmuted'),
    });
  });
});
})();
