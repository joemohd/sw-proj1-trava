(() => {
  'use strict';

  const toastEl = document.getElementById('ds-toast');
  const viewportWidthEl = document.getElementById('viewport-width');
  const viewportTierEl = document.getElementById('viewport-tier');

  // --------------------------------------------------------------------------
  // 1. LIVE FLUID TOKEN & VIEWPORT PROBE
  // --------------------------------------------------------------------------
  const spaceProbe = document.createElement('div');
  spaceProbe.setAttribute('aria-hidden', 'true');
  spaceProbe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;inset:0;width:0;height:0;';
  document.body.appendChild(spaceProbe);

  function getViewportTier(width) {
    if (width < 480) return 'Mobile';
    if (width < 768) return 'Large Mobile';
    if (width < 1024) return 'Tablet';
    if (width < 1440) return 'Desktop';
    return 'Wide Desktop';
  }

  function formatPx(value) {
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}px` : `${rounded.toFixed(1)}px`;
  }

  function measureFluidTokens() {
    const width = window.innerWidth;
    if (viewportWidthEl) viewportWidthEl.textContent = `${width}px`;
    if (viewportTierEl) viewportTierEl.textContent = getViewportTier(width);

    document.querySelectorAll('[data-measure-id]').forEach((sampleEl) => {
      const id = sampleEl.getAttribute('data-measure-id');
      const targetEl = document.querySelector(`[data-measure-target="${id}"]`);
      if (!targetEl) return;
      const computedSize = parseFloat(getComputedStyle(sampleEl).fontSize);
      if (!Number.isNaN(computedSize)) {
        targetEl.textContent = formatPx(computedSize);
      }
    });

    document.querySelectorAll('[data-space-token]').forEach((targetEl) => {
      const tokenName = targetEl.getAttribute('data-space-token');
      if (!tokenName) return;
      spaceProbe.style.width = `var(${tokenName})`;
      const computedPx = parseFloat(getComputedStyle(spaceProbe).width);
      if (!Number.isNaN(computedPx)) {
        targetEl.textContent = formatPx(computedPx);
      }
    });
  }

  let resizeRaf = 0;
  window.addEventListener(
    'resize',
    () => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        measureFluidTokens();
      });
    },
    { passive: true }
  );
  measureFluidTokens();

  // --------------------------------------------------------------------------
  // 2. TOAST & TIMED UNDO ENGINE
  // --------------------------------------------------------------------------
  let toastTimer = 0;
  function showToast(message, options = {}) {
    if (!toastEl) return;
    const { duration = 2000, undoLabel = 'Undo', onUndo = null } = options;
    toastEl.replaceChildren();

    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    toastEl.appendChild(textSpan);

    if (typeof onUndo === 'function') {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'toast-undo-btn';
      undoBtn.textContent = undoLabel;
      undoBtn.addEventListener('click', () => {
        window.clearTimeout(toastTimer);
        toastEl.removeAttribute('data-visible');
        onUndo();
      });
      toastEl.appendChild(undoBtn);
    }

    toastEl.setAttribute('data-visible', 'true');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.removeAttribute('data-visible');
    }, duration);
  }

  // Click-to-copy tokens
  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const value = btn.getAttribute('data-copy');
      if (!value) return;
      try {
        await copyText(value);
        btn.setAttribute('data-copied', 'true');
        showToast(`Copied ${value}`);
        window.setTimeout(() => btn.removeAttribute('data-copied'), 1200);
      } catch {
        showToast(`Could not copy ${value}`);
      }
    });
  });

  // Active masthead section tracking
  const navLinks = new Map();
  document.querySelectorAll('.ds-nav a[href^="#"]').forEach((link) => {
    navLinks.set(link.getAttribute('href').slice(1), link);
  });

  if ('IntersectionObserver' in window && navLinks.size > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const activeId = entry.target.id;
          navLinks.forEach((link, id) => {
            if (id === activeId) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
          });
        });
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
    );
    navLinks.forEach((_, id) => {
      const sec = document.getElementById(id);
      if (sec) observer.observe(sec);
    });
  }

  // --------------------------------------------------------------------------
  // 3. BUTTON LIFECYCLE (DOHERTY 400ms THRESHOLD, GRID-LOCKED, TIMED UNDO)
  // --------------------------------------------------------------------------
  const createCheckSvg = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'btn-check');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M3.25 8.5 6.5 11.75 13 4.75');
    svg.appendChild(path);
    return svg;
  };

  document.querySelectorAll('[data-btn-demo]').forEach((btn) => {
    const mode = btn.getAttribute('data-btn-demo');
    const idleLabel = btn.textContent.trim();
    const pendingLabel = btn.getAttribute('data-pending-label') || 'Working…';
    const doneLabel = btn.getAttribute('data-done-label') || 'Done';
    const undoToastMsg = btn.getAttribute('data-undo-toast') || 'Action completed.';
    let resetTimer = 0;

    btn.classList.add('btn-stateful');
    btn.setAttribute('data-state', 'idle');
    btn.replaceChildren();

    const idleLayer = document.createElement('span');
    idleLayer.className = 'btn-layer is-idle';
    idleLayer.textContent = idleLabel;
    btn.appendChild(idleLayer);

    if (mode === 'slow') {
      const pendingLayer = document.createElement('span');
      pendingLayer.className = 'btn-layer is-pending';
      pendingLayer.setAttribute('aria-hidden', 'true');
      const spinner = document.createElement('span');
      spinner.className = 'btn-spinner';
      spinner.setAttribute('aria-hidden', 'true');
      pendingLayer.append(spinner, document.createTextNode(pendingLabel));
      btn.appendChild(pendingLayer);
    }

    const doneLayer = document.createElement('span');
    doneLayer.className = 'btn-layer is-done';
    doneLayer.setAttribute('aria-hidden', 'true');
    if (mode !== 'undo') doneLayer.appendChild(createCheckSvg());
    doneLayer.appendChild(document.createTextNode(doneLabel));
    btn.appendChild(doneLayer);

    const setState = (state) => {
      btn.setAttribute('data-state', state);
      btn.querySelectorAll('.btn-layer').forEach((layer) => {
        layer.setAttribute('aria-hidden', String(!layer.classList.contains(`is-${state}`)));
      });
    };

    const resetToIdle = () => {
      window.clearTimeout(resetTimer);
      setState('idle');
      btn.removeAttribute('aria-busy');
      btn.removeAttribute('aria-disabled');
    };

    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      btn.setAttribute('aria-disabled', 'true');

      if (mode === 'fast') {
        window.setTimeout(() => {
          setState('done');
          resetTimer = window.setTimeout(resetToIdle, 1600);
        }, 140);
      } else if (mode === 'slow') {
        btn.setAttribute('aria-busy', 'true');
        const dohertyTimer = window.setTimeout(() => setState('pending'), 400);
        window.setTimeout(() => {
          window.clearTimeout(dohertyTimer);
          btn.removeAttribute('aria-busy');
          setState('done');
          resetTimer = window.setTimeout(resetToIdle, 1800);
        }, 1350);
      } else if (mode === 'undo') {
        setState('done');
        showToast(undoToastMsg, {
          duration: 5000,
          undoLabel: 'Undo',
          onUndo: () => {
            resetToIdle();
            showToast('Cancellation undone.');
          },
        });
        resetTimer = window.setTimeout(resetToIdle, 5000);
      }
    });
  });

  document.querySelectorAll('[data-btn-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(next));
      showToast(next ? 'Saved to bookmarks.' : 'Removed from bookmarks.');
    });
  });

  // --------------------------------------------------------------------------
  // 4. FORM VALIDATION (BLUR-ONLY), POSTEL NORMALIZATION & SWITCHES
  // --------------------------------------------------------------------------
  const demoForm = document.querySelector('[data-demo-form]');
  if (demoForm) {
    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
    const syncField = (el, forceCheck = false) => {
      if (!el.matches?.('input[data-error], select[data-error], textarea[data-error]')) return;
      const invalid = forceCheck
        ? !el.validity.valid
        : supportsUserInvalid
          ? el.matches(':user-invalid')
          : !el.validity.valid;
      el.classList.toggle('is-invalid', forceCheck && invalid);
      if (!supportsUserInvalid) el.classList.toggle('user-invalid-fallback', invalid);
      el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    };

    demoForm.addEventListener('blur', (e) => syncField(e.target), true);
    demoForm.addEventListener('input', (e) => {
      if (e.target.getAttribute('aria-invalid') === 'true') syncField(e.target, true);
    });

    const phoneInput = demoForm.querySelector('[data-normalize="phone"]');
    const phoneStatus = document.getElementById('ds-phone-status');
    if (phoneInput) {
      phoneInput.addEventListener('blur', () => {
        const raw = phoneInput.value.trim();
        if (!raw) {
          if (phoneStatus) phoneStatus.textContent = '';
          return;
        }
        const hasPlus = raw.startsWith('+');
        const digits = raw.replace(/\D/g, '');
        if (digits.length >= 7) {
          const grouped = digits.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
          const normalized = hasPlus ? `+${grouped}` : grouped;
          if (normalized !== raw) {
            phoneInput.value = normalized;
            if (phoneStatus) phoneStatus.textContent = 'Normalized';
          }
        }
      });
    }

    demoForm.querySelectorAll('[data-char-counter]').forEach((ta) => {
      const counterEl = document.getElementById(ta.getAttribute('data-char-counter'));
      const max = Number(ta.getAttribute('maxlength')) || 240;
      if (!counterEl) return;
      const update = () => {
        const len = ta.value.length;
        counterEl.textContent = `${len} / ${max}`;
        counterEl.classList.toggle('is-near-limit', len >= max * 0.85);
      };
      ta.addEventListener('input', update);
      update();
    });

    demoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const fields = Array.from(demoForm.querySelectorAll('[data-error]'));
      let firstInvalid = null;
      fields.forEach((f) => {
        syncField(f, true);
        if (!f.validity.valid && !firstInvalid) firstInvalid = f;
      });
      if (firstInvalid) {
        firstInvalid.focus();
        showToast('Check the highlighted field.');
        return;
      }
      showToast('Traveller details validated.');
    });
  }

  document.querySelectorAll('[data-instant-switch]').forEach((sw) => {
    sw.addEventListener('change', () => {
      showToast(`${sw.getAttribute('data-instant-switch')}: ${sw.checked ? 'On' : 'Off'}`);
    });
  });

  // --------------------------------------------------------------------------
  // 5. NAVIGATION DEMOS (GUEST/AUTH, SUBNAV, PAGINATION)
  // --------------------------------------------------------------------------
  const demoNavbar = document.getElementById('ds-app-navbar');
  document.querySelectorAll('[data-nav-state]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!demoNavbar) return;
      demoNavbar.setAttribute('data-state', btn.getAttribute('data-nav-state'));
      document.querySelectorAll('[data-nav-state]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
    });
  });

  document.querySelectorAll('[data-demo-subnav]').forEach((nav) => {
    const links = Array.from(nav.querySelectorAll('.subnav-link'));
    links.forEach((link) => {
      link.addEventListener('click', () => {
        links.forEach((l) => {
          if (l === link) l.setAttribute('aria-current', 'true');
          else l.removeAttribute('aria-current');
        });
      });
    });
  });

  // --------------------------------------------------------------------------
  // 6. OVERLAYS (DIALOGS, POPOVER MENU, 350ms TOOLTIP, SKELETON, TOAST)
  // --------------------------------------------------------------------------
  document.querySelectorAll('[data-open-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dialog = document.getElementById(btn.getAttribute('data-open-dialog'));
      if (dialog?.showModal) dialog.showModal();
    });
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let downOutside = false;
      dialog.addEventListener('pointerdown', (e) => (downOutside = isOutside(e, dialog)));
      dialog.addEventListener('pointerup', (e) => {
        if (downOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }

  document.querySelectorAll('[data-popover-trigger]').forEach((trigger) => {
    const menu = document.getElementById(trigger.getAttribute('data-popover-trigger'));
    if (!menu) return;
    const getItems = () => Array.from(menu.querySelectorAll('[role="menuitem"]'));

    const openMenu = (focusFirst = false) => {
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      window.requestAnimationFrame(() => menu.setAttribute('data-open', 'true'));
      if (focusFirst) getItems()[0]?.focus();
    };

    const closeMenu = (restoreFocus = false) => {
      if (menu.hidden) return;
      menu.removeAttribute('data-open');
      trigger.setAttribute('aria-expanded', 'false');
      window.setTimeout(() => {
        if (menu.getAttribute('data-open') !== 'true') menu.hidden = true;
      }, 140);
      if (restoreFocus) trigger.focus();
    };

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      menu.hidden ? openMenu(false) : closeMenu(false);
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        openMenu(true);
      } else if (e.key === 'Escape') closeMenu(true);
    });

    menu.addEventListener('keydown', (e) => {
      const items = getItems();
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      }
    });

    menu.querySelectorAll('[data-menu-action]').forEach((item) => {
      item.addEventListener('click', () => {
        const msg = item.getAttribute('data-menu-action');
        closeMenu(true);
        if (item.getAttribute('data-menu-undo') === 'true') {
          showToast(msg, { duration: 5000, undoLabel: 'Undo', onUndo: () => showToast('Undone.') });
        } else {
          showToast(msg);
        }
      });
    });

    document.addEventListener('click', (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !trigger.contains(e.target)) closeMenu(false);
    });
  });

  // 350ms hover tooltip (WCAG 1.4.13)
  document.querySelectorAll('[data-tooltip-host]').forEach((host) => {
    const trigger = host.querySelector('button, a, [tabindex]');
    const tooltip = host.querySelector('[role="tooltip"]');
    if (!trigger || !tooltip) return;
    let showTimer = 0;
    let hideTimer = 0;

    const showTip = (delay) => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(showTimer);
      if (delay === 0) tooltip.setAttribute('data-visible', 'true');
      else showTimer = window.setTimeout(() => tooltip.setAttribute('data-visible', 'true'), delay);
    };

    const hideTip = (delay = 60) => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
      if (delay === 0) tooltip.removeAttribute('data-visible');
      else hideTimer = window.setTimeout(() => tooltip.removeAttribute('data-visible'), delay);
    };

    trigger.addEventListener('pointerenter', () => showTip(350));
    trigger.addEventListener('pointerleave', () => hideTip(60));
    tooltip.addEventListener('pointerenter', () => window.clearTimeout(hideTimer));
    tooltip.addEventListener('pointerleave', () => hideTip(60));
    trigger.addEventListener('focus', () => showTip(0));
    trigger.addEventListener('blur', () => hideTip(0));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && tooltip.getAttribute('data-visible') === 'true') hideTip(0);
    });
  });

  document.querySelectorAll('[data-trigger-toast]').forEach((btn) => {
    btn.addEventListener('click', () => showToast(btn.getAttribute('data-trigger-toast')));
  });

  document.querySelectorAll('[data-trigger-undo-toast]').forEach((btn) => {
    btn.addEventListener('click', () => {
      showToast(btn.getAttribute('data-trigger-undo-toast'), {
        duration: 5000,
        undoLabel: 'Undo',
        onUndo: () => showToast('Action undone.'),
      });
    });
  });

  // Zero-CLS Skeleton Toggle
  const skelWrap = document.getElementById('ds-skeleton-wrap');
  const skelToggle = document.getElementById('ds-skeleton-toggle');
  if (skelWrap && skelToggle) {
    skelToggle.addEventListener('click', () => {
      const next = skelWrap.getAttribute('data-loaded') !== 'true';
      skelWrap.setAttribute('data-loaded', String(next));
      skelToggle.setAttribute('aria-pressed', String(next));
      skelToggle.textContent = next ? 'Preview skeleton' : 'Preview loaded';
    });
  }

  // --------------------------------------------------------------------------
  // 7. COMPOSITION DEMOS (HOLD BANNER STATES & DRAWER INSPECTION)
  // --------------------------------------------------------------------------
  const holdBanner = document.getElementById('comp-hold-banner');
  const holdBadge = document.getElementById('comp-hold-badge');
  const holdTimerEl = document.getElementById('comp-hold-timer');
  const holdPayBtn = document.getElementById('comp-pay-btn');

  document.querySelectorAll('[data-hold-demo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!holdBanner || !holdBadge || !holdTimerEl) return;
      const state = btn.getAttribute('data-hold-demo');
      holdBanner.setAttribute('data-hold-state', state);
      if (state === 'normal') {
        holdBadge.className = 'badge badge-accent';
        holdBadge.innerHTML = '<span class="badge-dot" aria-hidden="true"></span>10m Hold Active';
        holdTimerEl.textContent = '09:42';
        if (holdPayBtn) holdPayBtn.disabled = false;
      } else if (state === 'warning') {
        holdBadge.className = 'badge badge-warning';
        holdBadge.innerHTML = '<span class="badge-dot" aria-hidden="true"></span>Expiring Soon';
        holdTimerEl.textContent = '01:48';
        if (holdPayBtn) holdPayBtn.disabled = false;
      } else if (state === 'expired') {
        holdBadge.className = 'badge badge-error';
        holdBadge.innerHTML = '<span class="badge-dot" aria-hidden="true"></span>Hold Expired';
        holdTimerEl.textContent = '00:00';
        if (holdPayBtn) holdPayBtn.disabled = true;
      }
    });
  });

  // Composition C: Row Inspect Drawer
  const inspectDrawer = document.getElementById('ds-drawer');
  document.querySelectorAll('[data-inspect-row]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = btn.closest('tr');
      if (!row || !inspectDrawer) return;
      const set = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val || '—';
      };
      set('ds-drawer-title', `${row.dataset.ref} · Booking Ledger`);
      set('drawer-traveller', row.dataset.traveller);
      set('drawer-route', row.dataset.route);
      set('drawer-date', row.dataset.date);
      set('drawer-total', row.dataset.total);
      set('drawer-status', row.dataset.status);
      inspectDrawer.showModal();
    });
  });
})();
