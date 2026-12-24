/*
 * Add-on detail popup (snippets/addon-popup.liquid).
 *
 * Any element marked data-addon-popup="<handle>" opens dialog#AddonPopup-<handle>
 * when clicked, unless the click lands on a control of its own (its + Add
 * button, a link, a form control). Delegated from document because the cart
 * drawer re-renders its rail on every cart change.
 */
(() => {
  if (window.__addonPopupReady) return;
  window.__addonPopupReady = true;

  const OWN_CONTROLS = 'add-to-cart, a, button, input, select, textarea, label, [role="button"]';
  const MAX_QTY = 99;

  const dialogFor = (handle) => document.getElementById(`AddonPopup-${handle}`);

  const setQty = (dialog, qty) => {
    const value = Math.min(MAX_QTY, Math.max(1, qty));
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

  const open = (handle) => {
    const dialog = dialogFor(handle);
    if (!dialog || dialog.open) return;
    setQty(dialog, 1);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.documentElement.classList.add('addon-popup-open');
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

  document.addEventListener('click', (event) => {
    // The rails swallow the click that ends a drag-scroll; don't open on it.
    if (event.defaultPrevented) return;
    const trigger = event.target.closest('[data-addon-popup]');
    if (!trigger) return;
    const control = event.target.closest(OWN_CONTROLS);
    if (control && trigger.contains(control)) return;
    event.preventDefault();
    open(trigger.dataset.addonPopup);
  });

  // Keyboard: the card's media/title are focusable stand-ins for the card.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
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
      const more = event.target.closest('[data-addon-popup-more]');
      if (more) {
        const desc = dialog.querySelector('.addon-popup__desc');
        const expanded = desc.classList.toggle('is-expanded');
        more.setAttribute('aria-expanded', String(expanded));
        more.textContent = expanded ? 'Read Less' : 'Read More';
      }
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
