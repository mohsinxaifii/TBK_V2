/*
 * Add-on detail popup (snippets/addon-popup.liquid).
 *
 * Opens dialog#AddonPopup-<handle> from:
 * - any element marked data-addon-popup="<handle>" when clicked, unless the click
 *   lands on a control of its own (its + Add button, a link, a form control);
 * - any element marked data-addon-popup-choose="<handle>" (a button that means
 *   "choose options first", e.g. Jhola's + Add on the rails and the homepage
 *   Jhola / Gathri sections). data-addon-popup-qty-input="<input id>" carries a
 *   quantity across from a stepper next to it.
 * Delegated from document because the cart drawer re-renders its rail on every
 * cart change.
 *
 * Inside: a swipeable photo gallery with dots, colour swatches (Jhola) that swap
 * the gallery and set the add button's line item property, a quantity stepper
 * and Read More for a clamped description.
 */
(() => {
  if (window.__addonPopupReady) return;
  window.__addonPopupReady = true;

  const OWN_CONTROLS = 'add-to-cart, a, button, input, select, textarea, label, [role="button"]';
  const MAX_QTY = 99;

  const dialogFor = (handle) => document.getElementById(`AddonPopup-${handle}`);

  const setQty = (dialog, qty) => {
    const value = Math.min(MAX_QTY, Math.max(1, qty || 1));
    const out = dialog.querySelector('[data-addon-popup-qty]');
    const add = dialog.querySelector('add-to-cart');
    if (out) out.textContent = value;
    if (add) add.dataset.quantity = value;
  };

  // Show "Read More" only when the description is actually clamped.
  const syncReadMore = (dialog) => {
    const desc = dialog.querySelector('.addon-popup__desc');
    const text = dialog.querySelector('.addon-popup__desc-text');
    const more = dialog.querySelector('[data-addon-popup-more]');
    if (!desc || !text || !more) return;
    desc.classList.remove('is-expanded');
    more.setAttribute('aria-expanded', 'false');
    more.textContent = 'Read More';
    more.hidden = text.scrollHeight <= text.clientHeight + 1;
  };

  /* ---- Gallery ------------------------------------------------------------- */

  const slideIndex = (track) => {
    const width = track.clientWidth || 1;
    return Math.round(track.scrollLeft / width);
  };

  const syncDots = (gallery) => {
    const track = gallery.querySelector('[data-addon-popup-track]');
    if (!track) return;
    const current = slideIndex(track);
    gallery.querySelectorAll('[data-addon-popup-dot]').forEach((dot) => {
      const active = parseInt(dot.dataset.addonPopupDot, 10) === current;
      dot.classList.toggle('is-active', active);
      if (active) {
        dot.setAttribute('aria-current', 'true');
      } else {
        dot.removeAttribute('aria-current');
      }
    });
  };

  const goTo = (gallery, index, smooth = true) => {
    const track = gallery.querySelector('[data-addon-popup-track]');
    if (!track) return;
    const count = track.children.length;
    const target = Math.min(count - 1, Math.max(0, index));
    track.scrollTo({ left: target * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
    if (!smooth) syncDots(gallery);
  };

  const resetGalleries = (dialog) => {
    dialog.querySelectorAll('[data-addon-popup-gallery]').forEach((gallery) => {
      if (!gallery.hidden) goTo(gallery, 0, false);
    });
  };

  /* ---- Colour -------------------------------------------------------------- */

  const setColour = (dialog, name) => {
    const swatches = dialog.querySelectorAll('[data-addon-popup-colour]');
    if (!swatches.length || !name) return;
    let found = false;
    swatches.forEach((swatch) => {
      const on = swatch.dataset.addonPopupColour === name;
      if (on) found = true;
      swatch.setAttribute('aria-checked', String(on));
      swatch.tabIndex = on ? 0 : -1;
    });
    if (!found) return;
    const label = dialog.querySelector('[data-addon-popup-colour-name]');
    if (label) label.textContent = name;
    dialog.querySelectorAll('[data-addon-popup-gallery]').forEach((gallery) => {
      gallery.hidden = gallery.dataset.colour !== name;
    });
    resetGalleries(dialog);
    const add = dialog.querySelector('add-to-cart');
    if (add) add.dataset.properties = JSON.stringify({ Colour: name });
  };

  /* ---- Open / close -------------------------------------------------------- */

  const open = (handle, options = {}) => {
    const dialog = dialogFor(handle);
    if (!dialog || dialog.open) return;
    setQty(dialog, options.qty || 1);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.documentElement.classList.add('addon-popup-open');
    // Galleries are measured once visible: back to the first photo of the
    // selected colour.
    resetGalleries(dialog);
    syncReadMore(dialog);
  };

  const close = (dialog) => {
    if (!dialog) return;
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  };

  const qtyFrom = (opener) => {
    const id = opener.dataset.addonPopupQtyInput;
    if (!id) return 1;
    const input = document.getElementById(id);
    return input ? parseInt(input.value, 10) || 1 : 1;
  };

  /* A chooser standing in for an add-to-cart button (the homepage Jhola CTA,
     data-addon-guard-check) asks the add-on guard first: with no bhujia in the
     cart the shopper gets the guard's message and is taken to the bhujia,
     rather than choosing a colour for an add that would be refused. */
  const choose = (chooser) => {
    const handle = chooser.dataset.addonPopupChoose;
    const qty = qtyFrom(chooser);
    const guard = window.TBKAddonGuard;
    if (!chooser.hasAttribute('data-addon-guard-check') || !guard) {
      open(handle, { qty });
      return;
    }
    if (chooser.dataset.addonChecking) return;
    chooser.dataset.addonChecking = 'true';
    guard
      .allows(handle)
      .then((allowed) => {
        if (allowed) open(handle, { qty });
      })
      .finally(() => {
        delete chooser.dataset.addonChecking;
      });
  };

  document.addEventListener('click', (event) => {
    // The rails swallow the click that ends a drag-scroll; don't open on it.
    if (event.defaultPrevented) return;

    const chooser = event.target.closest('[data-addon-popup-choose]');
    if (chooser) {
      event.preventDefault();
      choose(chooser);
      return;
    }

    const trigger = event.target.closest('[data-addon-popup]');
    if (!trigger) return;
    const control = event.target.closest(OWN_CONTROLS);
    if (control && trigger.contains(control) && !control.matches('[data-addon-popup-open]')) return;
    event.preventDefault();
    open(trigger.dataset.addonPopup);
  });

  // Keyboard: the card's media/title are focusable stand-ins for the card.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    // A non-button chooser (the homepage section's photo, role="button").
    const chooser = event.target.closest('[data-addon-popup-choose]');
    if (chooser && chooser === event.target && chooser.tagName !== 'BUTTON') {
      event.preventDefault();
      choose(chooser);
      return;
    }
    const opener = event.target.closest('[data-addon-popup-open]');
    if (!opener) return;
    const trigger = opener.closest('[data-addon-popup]');
    if (!trigger) return;
    event.preventDefault();
    open(trigger.dataset.addonPopup);
  });

  document.querySelectorAll('[data-addon-popup-dialog]').forEach((dialog) => {
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('addon-popup-open');
    });

    dialog.addEventListener('click', (event) => {
      // A click on the ::backdrop lands on the dialog element itself.
      if (event.target === dialog) {
        close(dialog);
        return;
      }
      if (event.target.closest('[data-addon-popup-close]')) {
        close(dialog);
        return;
      }
      const step = event.target.closest('[data-addon-popup-step]');
      if (step) {
        const current = parseInt(dialog.querySelector('[data-addon-popup-qty]').textContent, 10) || 1;
        setQty(dialog, current + parseInt(step.dataset.addonPopupStep, 10));
        return;
      }
      const swatch = event.target.closest('[data-addon-popup-colour]');
      if (swatch) {
        setColour(dialog, swatch.dataset.addonPopupColour);
        return;
      }
      const dot = event.target.closest('[data-addon-popup-dot]');
      if (dot) {
        goTo(dot.closest('[data-addon-popup-gallery]'), parseInt(dot.dataset.addonPopupDot, 10));
        return;
      }
      const more = event.target.closest('[data-addon-popup-more]');
      if (more) {
        const desc = dialog.querySelector('.addon-popup__desc');
        const expanded = desc.classList.toggle('is-expanded');
        more.setAttribute('aria-expanded', String(expanded));
        more.textContent = expanded ? 'Read Less' : 'Read More';
      }
    });

    dialog.addEventListener('keydown', (event) => {
      // Swatches are a radio group: arrows move the choice.
      const swatch = event.target.closest('[data-addon-popup-colour]');
      if (swatch && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        const all = Array.from(dialog.querySelectorAll('[data-addon-popup-colour]'));
        const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
        const next = all[(all.indexOf(swatch) + step + all.length) % all.length];
        event.preventDefault();
        setColour(dialog, next.dataset.addonPopupColour);
        next.focus();
        return;
      }
      // The photo track: arrows page through the photos.
      const track = event.target.closest('[data-addon-popup-track]');
      if (track && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        goTo(track.closest('[data-addon-popup-gallery]'), slideIndex(track) + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });

    dialog.querySelectorAll('[data-addon-popup-gallery]').forEach((gallery) => {
      const track = gallery.querySelector('[data-addon-popup-track]');
      if (!track) return;
      let frame;
      track.addEventListener(
        'scroll',
        () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => syncDots(gallery));
        },
        { passive: true }
      );
    });

    // Roving tabindex for the swatches: only the chosen one is a tab stop.
    const checked = dialog.querySelector('[data-addon-popup-colour][aria-checked="true"]');
    dialog.querySelectorAll('[data-addon-popup-colour]').forEach((swatch) => {
      swatch.tabIndex = swatch === checked ? 0 : -1;
    });

    const add = dialog.querySelector('add-to-cart');
    if (add) {
      add.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          add.click();
        }
      });
    }
  });

  // The drawer opens on a successful add; get the popup out of its way.
  document.addEventListener('ajaxProduct:added', () => {
    document.querySelectorAll('[data-addon-popup-dialog]').forEach((dialog) => {
      if (dialog.open) close(dialog);
    });
  });
})();
