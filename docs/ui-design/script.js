(() => {
  'use strict';

  const viewportWidthEl = document.getElementById('viewport-width');
  const viewportTierEl = document.getElementById('viewport-tier');
  const toastEl = document.getElementById('copy-toast');
  const spreadEl = document.getElementById('editorial-spread');

  // Create a single offscreen probe element to resolve fluid CSS custom properties to px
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

    // Measure live computed font sizes for every typography scale specimen
    document.querySelectorAll('[data-measure-id]').forEach((sampleEl) => {
      const id = sampleEl.getAttribute('data-measure-id');
      const targetEl = document.querySelector(`[data-measure-target="${id}"]`);
      if (!targetEl) return;
      const computedSize = parseFloat(getComputedStyle(sampleEl).fontSize);
      if (!Number.isNaN(computedSize)) {
        targetEl.textContent = formatPx(computedSize);
      }
    });

    // Measure live computed values for fluid spacing tokens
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

  // Throttle resize measurements with requestAnimationFrame
  let resizeRaf = 0;
  function scheduleMeasure() {
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      measureFluidTokens();
    });
  }

  window.addEventListener('resize', scheduleMeasure, { passive: true });
  measureFluidTokens();

  // Click-to-copy & action toasts (with optional timed Undo action)
  let toastTimer = 0;
  function showToast(message, options = {}) {
    if (!toastEl) return;
    const { duration = 1800, undoLabel = 'Undo', onUndo = null } = options;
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

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
  }

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const value = button.getAttribute('data-copy');
      if (!value) return;
      try {
        await copyText(value);
        button.setAttribute('data-copied', 'true');
        showToast(`Copied ${value}`);
        window.setTimeout(() => {
          button.removeAttribute('data-copied');
        }, 1200);
      } catch {
        showToast(`Could not copy ${value}`);
      }
    });
  });

  // Surface toggle for the in-context editorial spread
  const surfaceButtons = document.querySelectorAll('[data-surface-toggle]');
  surfaceButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const surface = button.getAttribute('data-surface-toggle');
      if (!spreadEl || !surface) return;
      spreadEl.setAttribute('data-surface', surface);
      surfaceButtons.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn === button));
      });
    });
  });

  // Active navigation tracking for the three pillars
  const navLinks = new Map();
  document.querySelectorAll('.masthead-nav a[href^="#"]').forEach((link) => {
    const id = link.getAttribute('href').slice(1);
    navLinks.set(id, link);
  });

  if ('IntersectionObserver' in window && navLinks.size > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const activeId = entry.target.id;
          navLinks.forEach((link, id) => {
            if (id === activeId) {
              link.setAttribute('aria-current', 'true');
            } else {
              link.removeAttribute('aria-current');
            }
          });
        });
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: 0 }
    );

    navLinks.forEach((_, id) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
  }

  // ========================================================================
  // COMPONENT LIBRARY INTERACTIONS (04–08)
  // ========================================================================

  // 0. Button interaction lifecycle (grid-locked size, Doherty threshold, smooth cross-fade & Undo)
  const createCheckSvg = () => {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'btn-check');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'square');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'path');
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

    // Build grid-stacked layers once on init so intrinsic button size never changes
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
    if (mode !== 'undo') {
      doneLayer.appendChild(createCheckSvg());
    }
    doneLayer.appendChild(document.createTextNode(doneLabel));
    btn.appendChild(doneLayer);

    const setState = (state) => {
      btn.setAttribute('data-state', state);
      btn.querySelectorAll('.btn-layer').forEach((layer) => {
        const isActive = layer.classList.contains(`is-${state}`);
        layer.setAttribute('aria-hidden', String(!isActive));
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
        // <400ms Doherty Window: no spinner flash, calm cross-fade straight to closure
        window.setTimeout(() => {
          setState('done');
          resetTimer = window.setTimeout(resetToIdle, 1600);
        }, 140);
        return;
      }

      if (mode === 'slow') {
        // >400ms operation: wait 400ms before cross-fading to pending layer
        btn.setAttribute('aria-busy', 'true');
        const dohertyTimer = window.setTimeout(() => {
          setState('pending');
        }, 400);

        window.setTimeout(() => {
          window.clearTimeout(dohertyTimer);
          btn.removeAttribute('aria-busy');
          setState('done');
          resetTimer = window.setTimeout(resetToIdle, 1800);
        }, 1350);
        return;
      }

      if (mode === 'undo') {
        // Immediate execution + lightweight timed Undo (no blocking modal)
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
      showToast(next ? 'Itinerary bookmarked.' : 'Bookmark removed.');
    });
  });

  // 1. Native modal & drawer dialogs (smooth top-layer exit fallback + closedby="any" fallback)
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
  }

  async function closeDialogSmoothly(dialog, returnValue = '') {
    if (!dialog.open || dialog.hasAttribute('data-closing')) return;
    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: false });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => window.setTimeout(r, 400)),
        ]);
      }
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
    }
    dialog.close(returnValue);
  }

  document.querySelectorAll('[data-open-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-open-dialog');
      const dialog = targetId ? document.getElementById(targetId) : null;
      if (dialog && typeof dialog.showModal === 'function') {
        dialog.removeAttribute('data-closing');
        dialog.showModal();
      }
    });
  });

  const dialogs = document.querySelectorAll('dialog.ui-dialog');
  dialogs.forEach((dialog) => {
    dialog.addEventListener('cancel', (event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        closeDialogSmoothly(dialog);
      }
    });

    dialog.querySelectorAll('form[method="dialog"]').forEach((form) => {
      form.addEventListener('submit', (event) => {
        if (!supportsTopLayerExit()) {
          event.preventDefault();
          const submitterVal = event.submitter?.value || '';
          closeDialogSmoothly(dialog, submitterVal);
        }
      });
    });

    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'confirm') {
        showToast('Reservation cancellation confirmed.');
      }
      dialog.returnValue = '';
    });
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutsideDialog = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutsideDialog(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutsideDialog(e, dialog)) {
          closeDialogSmoothly(dialog);
        }
      });
    });
  }

  // 2. Anchored Popover Menu (Gestalt Proximity + Jakob's Law keyboard nav)
  document.querySelectorAll('[data-popover-trigger]').forEach((trigger) => {
    const menuId = trigger.getAttribute('data-popover-trigger');
    const menu = menuId ? document.getElementById(menuId) : null;
    if (!menu) return;

    const getItems = () => Array.from(menu.querySelectorAll('[role="menuitem"]'));

    const openMenu = (focusFirst = false) => {
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      window.requestAnimationFrame(() => {
        menu.setAttribute('data-open', 'true');
      });
      if (focusFirst) {
        const first = getItems()[0];
        if (first) first.focus();
      }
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
      if (menu.hidden) openMenu(false);
      else closeMenu(false);
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        openMenu(true);
      } else if (e.key === 'Escape') {
        closeMenu(true);
      }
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
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      } else if (e.key === 'Tab') {
        closeMenu(false);
      }
    });

    menu.querySelectorAll('[data-menu-action]').forEach((item) => {
      item.addEventListener('click', () => {
        const msg = item.getAttribute('data-menu-action');
        const hasUndo = item.getAttribute('data-menu-undo') === 'true';
        closeMenu(true);
        if (msg) {
          if (hasUndo) {
            showToast(msg, {
              duration: 5000,
              undoLabel: 'Undo',
              onUndo: () => showToast('Archive undone.'),
            });
          } else {
            showToast(msg);
          }
        }
      });
    });

    document.addEventListener('click', (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !trigger.contains(e.target)) {
        closeMenu(false);
      }
    });
  });

  // 2b. Micro-Context Tooltips (350ms hover delay, <100ms dismiss, WCAG 1.4.13 hoverable + Esc)
  document.querySelectorAll('[data-tooltip-host]').forEach((host) => {
    const trigger = host.querySelector('button, a, [tabindex]');
    const tooltip = host.querySelector('[role="tooltip"]');
    if (!trigger || !tooltip) return;

    let showTimer = 0;
    let hideTimer = 0;

    const showTip = (delay) => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(showTimer);
      if (delay === 0) {
        tooltip.setAttribute('data-visible', 'true');
      } else {
        showTimer = window.setTimeout(() => {
          tooltip.setAttribute('data-visible', 'true');
        }, delay);
      }
    };

    const hideTip = (delay = 60) => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
      if (delay === 0) {
        tooltip.removeAttribute('data-visible');
      } else {
        hideTimer = window.setTimeout(() => {
          tooltip.removeAttribute('data-visible');
        }, delay);
      }
    };

    trigger.addEventListener('pointerenter', () => showTip(350));
    trigger.addEventListener('pointerleave', () => hideTip(60));
    tooltip.addEventListener('pointerenter', () => window.clearTimeout(hideTimer));
    tooltip.addEventListener('pointerleave', () => hideTip(60));
    trigger.addEventListener('focus', () => showTip(0));
    trigger.addEventListener('blur', () => hideTip(0));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && tooltip.getAttribute('data-visible') === 'true') {
        hideTip(0);
      }
    });
  });

  // 2c. Passive & Undo Toast triggers
  document.querySelectorAll('[data-trigger-toast]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = btn.getAttribute('data-trigger-toast');
      if (msg) showToast(msg);
    });
  });

  document.querySelectorAll('[data-trigger-undo-toast]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = btn.getAttribute('data-trigger-undo-toast');
      if (msg) {
        showToast(msg, {
          duration: 5000,
          undoLabel: 'Undo',
          onUndo: () => showToast('Action undone.'),
        });
      }
    });
  });

  // 3. Accessible blur/submit validation, Postel normalization, character counter & instant switches
  const demoForm = document.querySelector('[data-demo-form]');
  if (demoForm) {
    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const syncField = (el, forceCheck = false) => {
      if (!el.matches?.('input[data-error], select[data-error], textarea[data-error]')) return;
      const invalid = forceCheck
        ? !el.validity.valid
        : supportsUserInvalid
          ? el.matches(':user-invalid')
          : !el.validity.valid;
      el.classList.toggle('is-invalid', forceCheck && invalid);
      if (!supportsUserInvalid) {
        el.classList.toggle('user-invalid-fallback', invalid);
      }
      el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      linkError(el, invalid);
    };

    demoForm.querySelectorAll('[data-error]').forEach((el) => {
      el.setAttribute('aria-invalid', 'false');
    });

    // Validate on blur (never on keystroke); clear smoothly once corrected
    demoForm.addEventListener('blur', (e) => syncField(e.target), true);
    demoForm.addEventListener('input', (e) => {
      if (e.target.getAttribute('aria-invalid') === 'true') {
        syncField(e.target, true);
      }
    });

    // Postel's Law: liberally accept phone formats and normalize on blur
    const phoneInput = demoForm.querySelector('[data-normalize="phone"]');
    const phoneStatus = document.getElementById('demo-phone-status');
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

    // Honest dynamic character counter for textareas with hard maxlength
    demoForm.querySelectorAll('[data-char-counter]').forEach((textarea) => {
      const counterId = textarea.getAttribute('data-char-counter');
      const counterEl = counterId ? document.getElementById(counterId) : null;
      const max = Number(textarea.getAttribute('maxlength')) || 240;
      if (!counterEl) return;
      const updateCount = () => {
        const len = textarea.value.length;
        counterEl.textContent = `${len} / ${max}`;
        counterEl.classList.toggle('is-near-limit', len >= max * 0.85);
      };
      textarea.addEventListener('input', updateCount);
      updateCount();
    });

    // Submit: focus first invalid field (Nielsen #5 & #9), or confirm cleanly
    demoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const fields = Array.from(demoForm.querySelectorAll('[data-error]'));
      let firstInvalid = null;
      fields.forEach((field) => {
        syncField(field, true);
        if (!field.validity.valid && !firstInvalid) firstInvalid = field;
      });
      if (firstInvalid) {
        firstInvalid.focus();
        showToast('Please check the highlighted field.');
        return;
      }
      showToast('Traveller profile saved.');
    });
  }

  // Instant-effect toggle switches (outside submit forms)
  document.querySelectorAll('[data-instant-switch]').forEach((toggle) => {
    toggle.addEventListener('change', () => {
      const label = toggle.getAttribute('data-instant-switch');
      showToast(`${label}: ${toggle.checked ? 'On' : 'Off'}`);
    });
  });

  // Smart-Hide Global Masthead (scroll down hides, scroll up reveals cleanly)
  const mastheadEl = document.querySelector('.masthead');
  if (mastheadEl) {
    let lastScrollY = window.scrollY;
    let headerRaf = 0;
    window.addEventListener(
      'scroll',
      () => {
        if (headerRaf) return;
        headerRaf = window.requestAnimationFrame(() => {
          headerRaf = 0;
          const currentY = window.scrollY;
          const delta = currentY - lastScrollY;
          if (currentY > 120 && delta > 6) {
            mastheadEl.classList.add('is-hidden');
          } else if (delta < -6 || currentY <= 80) {
            mastheadEl.classList.remove('is-hidden');
          }
          lastScrollY = currentY;
        });
      },
      { passive: true }
    );
  }

  // 4. Public navbar Guest / Registered User state toggle, Sub-nav & Command Palette (Cmd+K)
  const demoNavbar = document.getElementById('demo-app-navbar');
  const navStateBtns = document.querySelectorAll('[data-nav-state]');
  navStateBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const state = btn.getAttribute('data-nav-state');
      if (!demoNavbar || !state) return;
      demoNavbar.setAttribute('data-state', state);
      navStateBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    });
  });

  // Sectional Sub-Navigation active state toggle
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

  // Command Palette Modal (Cmd+K)
  const cmdDialog = document.getElementById('demo-command-palette');
  const cmdInput = document.getElementById('cmd-palette-input');
  const cmdList = document.getElementById('cmd-palette-list');
  if (cmdDialog && cmdInput && cmdList) {
    const cmdItems = Array.from(cmdList.querySelectorAll('.cmd-item'));
    let cmdIndex = 0;

    const getVisibleItems = () => cmdItems.filter((item) => !item.parentElement.hidden);

    const highlightCmd = (idx) => {
      const visible = getVisibleItems();
      cmdItems.forEach((i) => i.setAttribute('aria-selected', 'false'));
      if (visible.length === 0) return;
      cmdIndex = (idx + visible.length) % visible.length;
      visible[cmdIndex].setAttribute('aria-selected', 'true');
    };

    const runCmdItem = (item) => {
      const href = item.getAttribute('data-cmd-href');
      closeDialogSmoothly(cmdDialog);
      if (href) {
        const target = document.querySelector(href);
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      }
    };

    cmdInput.addEventListener('input', () => {
      const q = cmdInput.value.trim().toLowerCase();
      cmdItems.forEach((item) => {
        const match = !q || item.textContent.toLowerCase().includes(q);
        item.parentElement.hidden = !match;
      });
      highlightCmd(0);
    });

    cmdInput.addEventListener('keydown', (e) => {
      const visible = getVisibleItems();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlightCmd(cmdIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlightCmd(cmdIndex - 1);
      } else if (e.key === 'Enter' && visible[cmdIndex]) {
        e.preventDefault();
        runCmdItem(visible[cmdIndex]);
      }
    });

    cmdItems.forEach((item) => {
      item.addEventListener('click', () => runCmdItem(item));
    });

    cmdDialog.addEventListener('close', () => {
      cmdInput.value = '';
      cmdItems.forEach((item) => {
        item.parentElement.hidden = false;
      });
      highlightCmd(0);
    });

    highlightCmd(0);
  }

  // Mobile overflow nav drawer links close drawer on click
  const mobileNavDialog = document.getElementById('demo-mobile-nav');
  if (mobileNavDialog) {
    mobileNavDialog.querySelectorAll('[data-close-mobile-nav]').forEach((link) => {
      link.addEventListener('click', () => closeDialogSmoothly(mobileNavDialog));
    });
  }

  // 5. Interactive pagination demo (10 items/page + boundary constraints) & Zero-CLS Skeleton Toggle
  const skeletonWrap = document.getElementById('demo-skeleton-wrap');
  const skeletonToggle = document.getElementById('demo-skeleton-toggle');
  if (skeletonWrap && skeletonToggle) {
    skeletonToggle.addEventListener('click', () => {
      const loaded = skeletonWrap.getAttribute('data-loaded') === 'true';
      const next = !loaded;
      skeletonWrap.setAttribute('data-loaded', String(next));
      skeletonToggle.setAttribute('aria-pressed', String(next));
      skeletonToggle.textContent = next ? 'Preview skeleton' : 'Preview loaded';
    });
  }

  const paginationNav = document.querySelector('[data-demo-pagination]');
  if (paginationNav) {
    let currentPage = 2;
    const totalItems = 84;
    const pageSize = 10;
    const maxPage = Math.ceil(totalItems / pageSize);
    const summaryEl = paginationNav.querySelector('.pagination-summary');
    const pageButtons = paginationNav.querySelectorAll('[data-page]');

    const renderPagination = () => {
      const start = (currentPage - 1) * pageSize + 1;
      const end = Math.min(currentPage * pageSize, totalItems);
      if (summaryEl) {
        summaryEl.innerHTML = `Showing <strong>${start}–${end}</strong> of <strong>${totalItems}</strong> results`;
      }
      pageButtons.forEach((btn) => {
        const val = btn.getAttribute('data-page');
        if (val === 'prev') {
          btn.disabled = currentPage <= 1;
          return;
        }
        if (val === 'next') {
          btn.disabled = currentPage >= maxPage;
          return;
        }
        const isCurrent = Number(val) === currentPage;
        btn.classList.toggle('is-current', isCurrent);
        if (isCurrent) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      });
    };

    pageButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const val = btn.getAttribute('data-page');
        if (val === 'prev') currentPage = Math.max(1, currentPage - 1);
        else if (val === 'next') currentPage = Math.min(maxPage, currentPage + 1);
        else currentPage = Number(val) || 1;
        renderPagination();
      });
    });

    renderPagination();
  }

  // Route Swap & Structured Occupancy Popover Stepper (booking.md Part 1)
  const swapBtn = document.getElementById('demo-route-swap');
  const originField = document.getElementById('search-origin');
  const destField = document.getElementById('search-dest');
  if (swapBtn && originField && destField) {
    swapBtn.addEventListener('click', () => {
      const tmp = originField.value;
      originField.value = destField.value;
      destField.value = tmp;
      swapBtn.classList.toggle('is-swapped');
    });
  }

  const occTrigger = document.getElementById('demo-occupancy-trigger');
  const occPopover = document.getElementById('demo-occupancy-popover');
  const occSummary = document.getElementById('demo-occupancy-summary');
  const stepperCount = document.getElementById('stepper-count');
  const stepperDec = document.getElementById('stepper-dec');
  const stepperInc = document.getElementById('stepper-inc');
  const occCabinBtns = document.querySelectorAll('[data-occ-cabin]');

  if (occTrigger && occPopover && occSummary && stepperCount) {
    let guestCount = 2;
    let selectedCabin = 'Business';

    const syncOccupancy = () => {
      stepperCount.textContent = String(guestCount);
      if (stepperDec) stepperDec.disabled = guestCount <= 1;
      if (stepperInc) stepperInc.disabled = guestCount >= 9;
      const unit = guestCount === 1 ? 'Adult' : 'Adults';
      occSummary.textContent = `${guestCount} ${unit} · ${selectedCabin}`;
    };

    occTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = occPopover.hidden;
      occPopover.hidden = !willOpen;
      occTrigger.setAttribute('aria-expanded', String(willOpen));
    });

    if (stepperDec) {
      stepperDec.addEventListener('click', () => {
        if (guestCount > 1) {
          guestCount -= 1;
          syncOccupancy();
        }
      });
    }
    if (stepperInc) {
      stepperInc.addEventListener('click', () => {
        if (guestCount < 9) {
          guestCount += 1;
          syncOccupancy();
        }
      });
    }
    occCabinBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCabin = btn.getAttribute('data-occ-cabin') || 'Business';
        occCabinBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        syncOccupancy();
      });
    });

    document.addEventListener('click', (e) => {
      if (!occPopover.hidden && !occPopover.contains(e.target) && !occTrigger.contains(e.target)) {
        occPopover.hidden = true;
        occTrigger.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !occPopover.hidden) {
        occPopover.hidden = true;
        occTrigger.setAttribute('aria-expanded', 'false');
        occTrigger.focus();
      }
    });
    syncOccupancy();
  }

  // 6. Search Query Interface (Cmd+K, 200ms debounce, Postel tolerance, bold match) & Live Facets
  const searchShell = document.getElementById('demo-search-bar');
  const searchTabs = document.querySelectorAll('[data-search-mode]');
  const destLabel = document.getElementById('search-dest-label');
  const destInput = document.getElementById('search-dest');
  const guestsLabel = document.getElementById('search-guests-label');
  const guestsInput = document.getElementById('search-guests');

  searchTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const mode = tab.getAttribute('data-search-mode');
      if (!searchShell || !mode) return;
      searchShell.setAttribute('data-mode', mode);
      searchTabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      if (mode === 'hotels') {
        if (destLabel) destLabel.textContent = 'Destination';
        if (destInput) destInput.value = 'Kyoto, Japan';
        if (guestsLabel) guestsLabel.textContent = 'Guests · Rooms';
        if (guestsInput) guestsInput.value = '2 Guests · 1 Suite';
      } else {
        if (destLabel) destLabel.textContent = 'To';
        if (destInput) destInput.value = 'Osaka Kansai (KIX)';
        if (guestsLabel) guestsLabel.textContent = 'Passengers · Cabin';
        if (guestsInput) guestsInput.value = '2 Adults · Business';
      }
    });
  });

  // Discovery Search + Live Faceted Filter Engine
  const discoveryInput = document.getElementById('discovery-search-input');
  const discoveryClear = document.getElementById('discovery-clear-btn');
  const suggestionsPanel = document.getElementById('discovery-suggestions');
  const resultsList = document.getElementById('demo-results-list');
  const resultsCountLabel = document.getElementById('results-count-label');
  const activeChipsBar = document.getElementById('active-chips-bar');
  const activeChipsList = document.getElementById('active-chips-list');
  const clearAllBtn = document.getElementById('clear-all-filters');
  const zeroStateEl = document.getElementById('search-zero-state');
  const zeroStateTitle = document.getElementById('zero-state-title');
  const sortSelect = document.getElementById('filter-sort');
  const priceSlider = document.getElementById('filter-price');
  const priceVal = document.getElementById('filter-price-val');

  if (discoveryInput && resultsList) {
    const resultCards = Array.from(resultsList.querySelectorAll('[data-result-item]'));
    const facetCheckboxes = Array.from(document.querySelectorAll('[data-facet-group]'));
    const quickPills = Array.from(document.querySelectorAll('[data-quick-facet]'));

    const searchState = {
      query: '',
      maxPrice: 2000,
      sort: 'recommended',
      typeOnly: '',
      facets: { stops: new Set(), amenity: new Set(), provider: new Set() },
    };

    // Postel's Law: normalize punctuation, spaces, hyphens, and common synonyms/typos
    const synonymMap = {
      'non-stop': 'direct',
      nonstop: 'direct',
      kioto: 'kyoto',
      kyotto: 'kyoto',
      osaka: 'kix',
      copenagen: 'copenhagen',
      refundable: 'free-cancel',
      'free cancel': 'free-cancel',
    };

    const normalizeQuery = (raw) => {
      let q = raw.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
      Object.entries(synonymMap).forEach(([k, v]) => {
        if (q === k || q.includes(k)) q = q.replace(k, v);
      });
      return q;
    };

    const suggestionCatalog = [
      { label: 'Kyoto', meta: 'Destination · 2 matches', group: 'Curated' },
      { label: 'Nordic Air', meta: 'Carrier · Direct CPH → KIX', group: 'Curated' },
      { label: 'Direct flights', meta: 'Filter · Non-stop routes', group: 'Curated', query: 'direct' },
      { label: 'Kamo River Ryokan', meta: 'Hotel · Kyoto', group: 'Curated' },
      { label: 'Palazzo Brera', meta: 'Hotel · Milan', group: 'Curated' },
      { label: 'Free cancellation', meta: 'Policy · 3 matches', group: 'Curated', query: 'free-cancel' },
    ];
    const recentSearches = ['Kyoto', 'Nordic Air'];

    const buildBoldMatch = (text, query) => {
      const frag = document.createDocumentFragment();
      if (!query) {
        frag.appendChild(document.createTextNode(text));
        return frag;
      }
      const idx = text.toLowerCase().indexOf(query.toLowerCase());
      if (idx === -1) {
        frag.appendChild(document.createTextNode(text));
        return frag;
      }
      if (idx > 0) frag.appendChild(document.createTextNode(text.slice(0, idx)));
      const strong = document.createElement('strong');
      strong.textContent = text.slice(idx, idx + query.length);
      frag.appendChild(strong);
      if (idx + query.length < text.length) {
        frag.appendChild(document.createTextNode(text.slice(idx + query.length)));
      }
      return frag;
    };

    let activeSuggestionIdx = -1;

    const closeSuggestions = () => {
      if (!suggestionsPanel) return;
      suggestionsPanel.hidden = true;
      discoveryInput.setAttribute('aria-expanded', 'false');
      activeSuggestionIdx = -1;
    };

    const renderSuggestions = (rawQuery) => {
      if (!suggestionsPanel) return;
      const trimmed = rawQuery.trim();
      suggestionsPanel.replaceChildren();
      activeSuggestionIdx = -1;

      const addGroup = (title, items) => {
        if (!items.length) return;
        const lbl = document.createElement('div');
        lbl.className = 'suggestion-group-label';
        lbl.textContent = title;
        suggestionsPanel.appendChild(lbl);

        items.forEach((item) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'suggestion-item';
          btn.setAttribute('role', 'option');
          btn.setAttribute('aria-selected', 'false');
          const textWrap = document.createElement('span');
          textWrap.appendChild(buildBoldMatch(item.label, trimmed));
          const metaSpan = document.createElement('span');
          metaSpan.className = 'suggestion-meta';
          metaSpan.textContent = item.meta;
          btn.append(textWrap, metaSpan);
          btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            discoveryInput.value = item.label;
            searchState.query = item.query || item.label;
            if (discoveryClear) discoveryClear.hidden = false;
            closeSuggestions();
            applyFilters();
          });
          suggestionsPanel.appendChild(btn);
        });
      };

      if (!trimmed) {
        addGroup(
          'Recent searches',
          recentSearches.map((r) => ({ label: r, meta: 'Recent' }))
        );
        addGroup('Curated discovery', suggestionCatalog.slice(0, 4));
      } else {
        const norm = normalizeQuery(trimmed);
        const matches = suggestionCatalog.filter(
          (item) =>
            item.label.toLowerCase().includes(trimmed.toLowerCase()) ||
            (item.query && item.query.includes(norm))
        );
        if (matches.length) {
          addGroup('Suggestions', matches);
        } else {
          addGroup('Search for', [{ label: trimmed, meta: 'Press Enter to search' }]);
        }
      }

      suggestionsPanel.hidden = false;
      discoveryInput.setAttribute('aria-expanded', 'true');
    };

    const matchesCard = (card, ignoreGroup = null) => {
      const price = Number(card.getAttribute('data-price')) || 0;
      if (price > searchState.maxPrice) return false;

      if (searchState.typeOnly && card.getAttribute('data-type') !== searchState.typeOnly) {
        return false;
      }

      if (searchState.query) {
        const norm = normalizeQuery(searchState.query);
        const keywords = (card.getAttribute('data-keywords') || '').toLowerCase();
        const amenities = (card.getAttribute('data-amenities') || '').toLowerCase();
        const hay = `${keywords} ${amenities}`;
        const terms = norm.split(' ').filter(Boolean);
        if (!terms.every((t) => hay.includes(t))) return false;
      }

      if (ignoreGroup !== 'stops' && searchState.facets.stops.size > 0) {
        const cardStops = card.getAttribute('data-stops') || '';
        if (!searchState.facets.stops.has(cardStops)) return false;
      }

      if (ignoreGroup !== 'amenity' && searchState.facets.amenity.size > 0) {
        const cardAmenities = (card.getAttribute('data-amenities') || '').split(/\s+/);
        for (const a of searchState.facets.amenity) {
          if (!cardAmenities.includes(a)) return false;
        }
      }

      if (ignoreGroup !== 'provider' && searchState.facets.provider.size > 0) {
        const cardProvider = card.getAttribute('data-provider') || '';
        if (!searchState.facets.provider.has(cardProvider)) return false;
      }

      return true;
    };

    const facetLabels = {
      'stops:direct': 'Direct only',
      'stops:1-stop': '1 stop',
      'stops:2-stops': '2+ stops',
      'amenity:free-cancel': 'Free cancellation',
      'amenity:breakfast': 'Breakfast included',
      'amenity:baggage': 'Checked baggage',
      'provider:nordic-air': 'Nordic Air',
      'provider:kamo-ryokan': 'Kamo River Ryokan',
      'provider:alpine-air': 'Alpine Express',
      'provider:palazzo-brera': 'Palazzo Brera',
    };

    const renderActiveChips = () => {
      if (!activeChipsBar || !activeChipsList) return;
      activeChipsList.replaceChildren();

      const addChip = (label, onRemove) => {
        const chip = document.createElement('span');
        chip.className = 'filter-chip';
        chip.textContent = label;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'filter-chip-remove';
        rm.setAttribute('aria-label', `Remove ${label}`);
        rm.textContent = '×';
        rm.addEventListener('click', onRemove);
        chip.appendChild(rm);
        activeChipsList.appendChild(chip);
      };

      if (searchState.query) {
        addChip(`“${discoveryInput.value.trim() || searchState.query}”`, () => {
          discoveryInput.value = '';
          searchState.query = '';
          if (discoveryClear) discoveryClear.hidden = true;
          applyFilters();
        });
      }

      if (searchState.maxPrice < 2000) {
        addChip(`Up to $${searchState.maxPrice.toLocaleString('en-US')}`, () => {
          searchState.maxPrice = 2000;
          if (priceSlider) priceSlider.value = '2000';
          if (priceVal) priceVal.textContent = '$2,000';
          applyFilters();
        });
      }

      if (searchState.typeOnly) {
        addChip('Hotels only', () => {
          searchState.typeOnly = '';
          applyFilters();
        });
      }

      Object.entries(searchState.facets).forEach(([group, set]) => {
        set.forEach((val) => {
          const key = `${group}:${val}`;
          addChip(facetLabels[key] || val, () => {
            set.delete(val);
            applyFilters();
          });
        });
      });

      activeChipsBar.hidden = activeChipsList.children.length === 0;
    };

    const updateFacetCountsAndSync = () => {
      facetCheckboxes.forEach((cb) => {
        const group = cb.getAttribute('data-facet-group');
        const val = cb.value;
        cb.checked = searchState.facets[group]?.has(val) || false;

        // Calculate dynamic count for this facet option
        let count = 0;
        resultCards.forEach((card) => {
          if (!matchesCard(card, group)) return;
          if (group === 'stops' && card.getAttribute('data-stops') === val) count += 1;
          else if (group === 'provider' && card.getAttribute('data-provider') === val) count += 1;
          else if (
            group === 'amenity' &&
            (card.getAttribute('data-amenities') || '').split(/\s+/).includes(val)
          ) {
            count += 1;
          }
        });

        const countEl = document.querySelector(`[data-count-for="${group}:${val}"]`);
        if (countEl) countEl.textContent = String(count);

        const optionLabel = cb.closest('.facet-option');
        const isZero = count === 0 && !cb.checked;
        cb.disabled = isZero;
        if (optionLabel) optionLabel.classList.toggle('is-zero', isZero);
      });

      quickPills.forEach((pill) => {
        const [group, val] = (pill.getAttribute('data-quick-facet') || '').split(':');
        const pressed =
          group === 'type'
            ? searchState.typeOnly === val
            : Boolean(searchState.facets[group]?.has(val));
        pill.setAttribute('aria-pressed', String(pressed));
      });
    };

    const applyFilters = () => {
      const visibleCards = [];
      resultCards.forEach((card) => {
        const visible = matchesCard(card);
        card.hidden = !visible;
        if (visible) visibleCards.push(card);
      });

      // Sort visible cards cleanly in DOM
      if (searchState.sort === 'price-asc' || searchState.sort === 'price-desc') {
        visibleCards.sort((a, b) => {
          const pa = Number(a.getAttribute('data-price')) || 0;
          const pb = Number(b.getAttribute('data-price')) || 0;
          return searchState.sort === 'price-asc' ? pa - pb : pb - pa;
        });
        visibleCards.forEach((c) => resultsList.insertBefore(c, zeroStateEl));
      }

      if (resultsCountLabel) {
        resultsCountLabel.textContent = `Showing ${visibleCards.length} of ${resultCards.length} results`;
      }

      if (zeroStateEl) {
        zeroStateEl.hidden = visibleCards.length > 0;
        if (visibleCards.length === 0 && zeroStateTitle) {
          const qText = discoveryInput.value.trim();
          zeroStateTitle.textContent = qText
            ? `No results matching “${qText}”`
            : 'No results match your active filters';
        }
      }

      updateFacetCountsAndSync();
      renderActiveChips();
    };

    const resetAllFilters = () => {
      discoveryInput.value = '';
      searchState.query = '';
      searchState.maxPrice = 2000;
      searchState.typeOnly = '';
      searchState.sort = 'recommended';
      searchState.facets.stops.clear();
      searchState.facets.amenity.clear();
      searchState.facets.provider.clear();
      if (discoveryClear) discoveryClear.hidden = true;
      if (priceSlider) priceSlider.value = '2000';
      if (priceVal) priceVal.textContent = '$2,000';
      if (sortSelect) sortSelect.value = 'recommended';
      applyFilters();
    };

    // 200ms debounced typeahead (Doherty Threshold)
    let debounceTimer = 0;
    discoveryInput.addEventListener('focus', () => renderSuggestions(discoveryInput.value));
    discoveryInput.addEventListener('input', () => {
      if (discoveryClear) discoveryClear.hidden = discoveryInput.value.length === 0;
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        searchState.query = discoveryInput.value.trim();
        renderSuggestions(discoveryInput.value);
        applyFilters();
      }, 200);
    });

    discoveryInput.addEventListener('keydown', (e) => {
      const options = suggestionsPanel
        ? Array.from(suggestionsPanel.querySelectorAll('[role="option"]'))
        : [];
      if (e.key === 'ArrowDown' && options.length) {
        e.preventDefault();
        activeSuggestionIdx = (activeSuggestionIdx + 1) % options.length;
        options.forEach((o, i) => o.setAttribute('aria-selected', String(i === activeSuggestionIdx)));
      } else if (e.key === 'ArrowUp' && options.length) {
        e.preventDefault();
        activeSuggestionIdx = (activeSuggestionIdx - 1 + options.length) % options.length;
        options.forEach((o, i) => o.setAttribute('aria-selected', String(i === activeSuggestionIdx)));
      } else if (e.key === 'Enter') {
        if (activeSuggestionIdx >= 0 && options[activeSuggestionIdx]) {
          e.preventDefault();
          options[activeSuggestionIdx].dispatchEvent(new MouseEvent('mousedown'));
        } else {
          closeSuggestions();
        }
      } else if (e.key === 'Escape') {
        closeSuggestions();
      }
    });

    discoveryInput.addEventListener('blur', () => {
      window.setTimeout(closeSuggestions, 120);
    });

    if (discoveryClear) {
      discoveryClear.addEventListener('click', () => {
        discoveryInput.value = '';
        searchState.query = '';
        discoveryClear.hidden = true;
        discoveryInput.focus();
        applyFilters();
      });
    }

    // Global Cmd+K / Ctrl+K opens Command Palette; '/' focuses inline discovery search
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (cmdDialog && typeof cmdDialog.showModal === 'function') {
          if (!cmdDialog.open) {
            cmdDialog.removeAttribute('data-closing');
            cmdDialog.showModal();
          }
          cmdInput?.focus();
        } else {
          discoveryInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          discoveryInput.focus();
          discoveryInput.select();
        }
      } else if (e.key === '/' && !inField) {
        e.preventDefault();
        discoveryInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        discoveryInput.focus();
      }
    });

    // Facet checkboxes, quick pills, price slider, sort, recovery & Miller's Law expansion
    facetCheckboxes.forEach((cb) => {
      cb.addEventListener('change', () => {
        const group = cb.getAttribute('data-facet-group');
        if (!searchState.facets[group]) return;
        if (cb.checked) searchState.facets[group].add(cb.value);
        else searchState.facets[group].delete(cb.value);
        applyFilters();
      });
    });

    quickPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        const [group, val] = (pill.getAttribute('data-quick-facet') || '').split(':');
        if (group === 'type') {
          searchState.typeOnly = searchState.typeOnly === val ? '' : val;
        } else if (searchState.facets[group]) {
          if (searchState.facets[group].has(val)) searchState.facets[group].delete(val);
          else searchState.facets[group].add(val);
        }
        applyFilters();
      });
    });

    if (priceSlider && priceVal) {
      priceSlider.addEventListener('input', () => {
        searchState.maxPrice = Number(priceSlider.value);
        priceVal.textContent = `$${searchState.maxPrice.toLocaleString('en-US')}`;
        applyFilters();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        searchState.sort = sortSelect.value;
        applyFilters();
      });
    }

    document.querySelectorAll('[data-reset-filters]').forEach((btn) => {
      btn.addEventListener('click', resetAllFilters);
    });
    if (clearAllBtn) clearAllBtn.addEventListener('click', resetAllFilters);

    document.querySelectorAll('[data-recovery-query]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.getAttribute('data-recovery-query') || '';
        resetAllFilters();
        discoveryInput.value = q;
        searchState.query = q;
        if (discoveryClear) discoveryClear.hidden = false;
        applyFilters();
      });
    });

    // Miller's Law: expand/collapse truncated facet list
    document.querySelectorAll('[data-expand-facets]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const list = btn.closest('[data-truncate-list]');
        if (!list) return;
        const expanded = btn.getAttribute('aria-expanded') === 'true';
        list.querySelectorAll('.is-truncated').forEach((el) => {
          el.hidden = expanded;
        });
        btn.setAttribute('aria-expanded', String(!expanded));
        btn.textContent = expanded ? 'View all (3 more) ↓' : 'Show fewer ↑';
      });
    });

    applyFilters();
  }

  // 7. 3-Stage 10-minute Inventory Hold Countdown (Normal → <2m Amber → Expired Recovery)
  const holdBanner = document.getElementById('demo-hold-banner');
  const holdBadge = document.getElementById('demo-hold-badge');
  const holdText = document.getElementById('demo-hold-text');
  const holdTimerEl = document.getElementById('demo-hold-timer');
  const holdResetBtn = document.getElementById('demo-hold-reset');
  const holdWarnBtn = document.getElementById('demo-hold-warn');
  const holdExpireBtn = document.getElementById('demo-hold-expire');
  const payBtn = document.getElementById('demo-pay-btn');

  if (holdTimerEl && holdBanner) {
    let holdSeconds = 9 * 60 + 42;
    const formatHold = (sec) => {
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return `${m}:${s}`;
    };

    const renderHoldState = () => {
      holdTimerEl.textContent = formatHold(holdSeconds);
      if (holdSeconds <= 0) {
        holdBanner.setAttribute('data-hold-state', 'expired');
        if (holdBadge) {
          holdBadge.className = 'badge badge-error';
          holdBadge.innerHTML = '<span class="badge-dot" aria-hidden="true"></span>Hold expired';
        }
        if (holdText) {
          holdText.innerHTML = 'Your temporary hold on Seat <strong>4A</strong> has expired. Re-check availability to continue without losing your form.';
        }
        if (holdResetBtn) holdResetBtn.textContent = 'Re-check availability';
        if (payBtn) payBtn.disabled = true;
      } else if (holdSeconds <= 120) {
        holdBanner.setAttribute('data-hold-state', 'warning');
        if (holdBadge) {
          holdBadge.className = 'badge badge-warning';
          holdBadge.innerHTML = '<span class="badge-dot" aria-hidden="true"></span>Hold expiring soon';
        }
        if (holdText) {
          holdText.innerHTML = 'Less than 2 minutes remaining to hold Seat <strong>4A (Business)</strong> at this fare.';
        }
        if (holdResetBtn) holdResetBtn.textContent = 'Reset';
        if (payBtn) payBtn.disabled = false;
      } else {
        holdBanner.setAttribute('data-hold-state', 'normal');
        if (holdBadge) {
          holdBadge.className = 'badge badge-accent';
          holdBadge.innerHTML = '<span class="badge-dot" aria-hidden="true"></span>Inventory hold';
        }
        if (holdText) {
          holdText.innerHTML = 'Seat <strong>4A (Business)</strong> and fare price are reserved while you complete payment.';
        }
        if (holdResetBtn) holdResetBtn.textContent = 'Reset';
        if (payBtn) payBtn.disabled = false;
      }
    };

    window.setInterval(() => {
      if (holdSeconds > 0) {
        holdSeconds -= 1;
        renderHoldState();
      }
    }, 1000);

    if (holdWarnBtn) {
      holdWarnBtn.addEventListener('click', () => {
        holdSeconds = 95;
        renderHoldState();
      });
    }
    if (holdExpireBtn) {
      holdExpireBtn.addEventListener('click', () => {
        holdSeconds = 0;
        renderHoldState();
      });
    }
    if (holdResetBtn) {
      holdResetBtn.addEventListener('click', () => {
        const wasExpired = holdSeconds <= 0;
        holdSeconds = 10 * 60;
        renderHoldState();
        if (wasExpired) showToast('Seat 4A is still available — 10-minute hold renewed.');
      });
    }
    renderHoldState();
  }

  // 8. Financial Documents: Print receipt, FX Currency Converter & Postel Budget Cap Validator
  document.querySelectorAll('[data-print-receipt]').forEach((btn) => {
    btn.addEventListener('click', () => window.print());
  });

  const currencySelect = document.getElementById('demo-currency-select');
  const fxNote = document.getElementById('demo-fx-note');
  const budgetCapInput = document.getElementById('demo-budget-cap-input');
  const budgetProgress = document.getElementById('demo-budget-progress');
  const budgetFill = document.getElementById('demo-budget-fill');
  const budgetPct = document.getElementById('demo-budget-pct');
  const budgetDiagnostic = document.getElementById('demo-budget-diagnostic');
  const budgetSaveBtn = document.getElementById('demo-budget-save');

  const SPENT_USD = 3180;
  let budgetCapUsd = 4500;

  const updateBudgetHealth = () => {
    if (!budgetProgress || !budgetFill || !budgetPct) return;
    const pct = budgetCapUsd > 0 ? Math.round((SPENT_USD / budgetCapUsd) * 100) : 999;
    const isOver = SPENT_USD > budgetCapUsd;
    budgetProgress.setAttribute('aria-valuenow', String(Math.min(100, pct)));
    budgetFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    budgetFill.classList.toggle('is-over', isOver);
    budgetPct.textContent = `${pct}% allocated`;

    if (budgetDiagnostic) {
      if (isOver) {
        const overBy = SPENT_USD - budgetCapUsd;
        budgetDiagnostic.textContent = `Over budget by $${overBy.toLocaleString('en-US')} — raise cap or trim allocations before saving.`;
        budgetDiagnostic.hidden = false;
      } else {
        budgetDiagnostic.hidden = true;
      }
    }
    if (budgetSaveBtn) budgetSaveBtn.disabled = isOver;
  };

  if (budgetCapInput) {
    // Postel's Law: accept "$3,000", "3000", "3000.00", etc., and auto-format on blur
    budgetCapInput.addEventListener('input', () => {
      const cleaned = budgetCapInput.value.replace(/[^0-9.]/g, '');
      const parsed = parseFloat(cleaned);
      if (!Number.isNaN(parsed) && parsed > 0) {
        budgetCapUsd = Math.round(parsed);
        updateBudgetHealth();
      }
    });

    budgetCapInput.addEventListener('blur', () => {
      const cleaned = budgetCapInput.value.replace(/[^0-9.]/g, '');
      const parsed = parseFloat(cleaned);
      if (!Number.isNaN(parsed) && parsed > 0) {
        budgetCapUsd = Math.round(parsed);
      }
      budgetCapInput.value = `$${budgetCapUsd.toLocaleString('en-US')}`;
      updateBudgetHealth();
    });
    updateBudgetHealth();
  }

  if (currencySelect) {
    const fxRates = {
      USD: { rate: 1, symbol: '$' },
      EUR: { rate: 0.92, symbol: '€' },
      JPY: { rate: 152.4, symbol: '¥' },
      GBP: { rate: 0.79, symbol: '£' },
    };
    currencySelect.addEventListener('change', () => {
      const code = currencySelect.value;
      const cfg = fxRates[code] || fxRates.USD;
      document.querySelectorAll('[data-fx-usd]').forEach((el) => {
        const usd = Number(el.getAttribute('data-fx-usd')) || 0;
        const converted = Math.round(usd * cfg.rate);
        el.textContent = `${cfg.symbol}${converted.toLocaleString('en-US')}`;
      });
      if (fxNote) {
        fxNote.textContent = `1 USD = ${cfg.rate.toFixed(2)} ${code}`;
      }
    });
  }

  // 8b. Itinerary Schedule Spine: Dynamic Transit Vectors, Conflict Detection & Drag-and-Drop Undo
  const scheduleSpine = document.getElementById('demo-schedule-spine');
  if (scheduleSpine) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const makeTransitIcon = (mode) => {
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'sched-icon');
      svg.setAttribute('width', '16');
      svg.setAttribute('height', '16');
      svg.setAttribute('viewBox', '0 0 20 20');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.5');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(svgNS, 'path');
      if (mode === 'train') {
        path.setAttribute('d', 'M5 4h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 7h10M7 15l-2 2m8-2 2 2');
      } else if (mode === 'walk') {
        path.setAttribute('d', 'M10 4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm-2 13 1.5-5 2.5 2v3m-4-8 2-2 2.5 2 1.5 1');
      } else {
        path.setAttribute('d', 'M10 4v12m-4-4 4 4 4-4');
      }
      svg.appendChild(path);
      return svg;
    };

    const renderConnectors = () => {
      scheduleSpine.querySelectorAll('.transit-vector').forEach((el) => el.remove());
      const slots = Array.from(scheduleSpine.querySelectorAll('[data-schedule-slot]'));

      for (let i = 0; i < slots.length - 1; i += 1) {
        const currNode = slots[i].querySelector('.schedule-node');
        const nextNode = slots[i + 1].querySelector('.schedule-node');
        if (!currNode || !nextNode) continue;

        const currEnd = Number(currNode.getAttribute('data-end-min')) || 0;
        const nextStart = Number(nextNode.getAttribute('data-start-min')) || 0;
        const transitTo = currNode.getAttribute('data-transit-to');
        const nextId = nextNode.getAttribute('data-node-id');
        const samePair = transitTo === nextId;
        const mode = samePair ? currNode.getAttribute('data-transit-mode') : 'none';
        const label = samePair ? currNode.getAttribute('data-transit-label') : '';
        const transitMins = samePair ? Number(currNode.getAttribute('data-transit-mins')) || 0 : 0;

        const vector = document.createElement('div');
        vector.className = 'transit-vector';

        if (currEnd + transitMins > nextStart) {
          // Automatic Overlap / Insufficient Transit Window detection (Nielsen #5)
          vector.classList.add('is-conflict');
          vector.setAttribute('role', 'status');
          const warn = document.createElement('span');
          warn.textContent = `Overlap: Insufficient transit window (${currNode.getAttribute('data-city')} → ${nextNode.getAttribute('data-city')})`;
          vector.appendChild(warn);
        } else if (mode && mode !== 'none' && label) {
          vector.appendChild(makeTransitIcon(mode));
          const text = document.createElement('span');
          text.textContent = label;
          const dur = document.createElement('span');
          dur.className = 'transit-duration';
          dur.textContent = `· ${transitMins} min`;
          vector.append(text, dur);
        } else {
          // Unobtrusive implicit gap when transit is unspecified (Nielsen #1)
          vector.classList.add('is-gap');
          const gapText = document.createElement('span');
          gapText.textContent = `Transit not specified (${currNode.getAttribute('data-city')} → ${nextNode.getAttribute('data-city')})`;
          vector.appendChild(gapText);
        }

        slots[i].after(vector);
      }
    };

    let draggedSlot = null;

    scheduleSpine.querySelectorAll('.schedule-node').forEach((node) => {
      node.addEventListener('dragstart', (e) => {
        draggedSlot = node.closest('[data-schedule-slot]');
        node.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', node.getAttribute('data-node-id') || '');
        }
      });

      node.addEventListener('dragend', () => {
        node.classList.remove('is-dragging');
        scheduleSpine.querySelectorAll('.is-drop-target').forEach((el) => {
          el.classList.remove('is-drop-target');
        });
        draggedSlot = null;
      });
    });

    scheduleSpine.querySelectorAll('[data-schedule-slot]').forEach((slot) => {
      slot.addEventListener('dragover', (e) => {
        if (!draggedSlot || draggedSlot === slot) return;
        e.preventDefault();
        slot.classList.add('is-drop-target');
      });

      slot.addEventListener('dragleave', () => {
        slot.classList.remove('is-drop-target');
      });

      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        slot.classList.remove('is-drop-target');
        if (!draggedSlot || draggedSlot === slot) return;

        // Snapshot previous order for 5s non-blocking Undo (Shneiderman #6)
        const prevOrder = Array.from(scheduleSpine.querySelectorAll('[data-schedule-slot]'));
        scheduleSpine.insertBefore(draggedSlot, slot);
        renderConnectors();

        showToast('Schedule rearranged.', {
          duration: 5000,
          undoLabel: 'Undo',
          onUndo: () => {
            prevOrder.forEach((s) => scheduleSpine.appendChild(s));
            renderConnectors();
            showToast('Schedule restored.');
          },
        });
      });
    });

    renderConnectors();
  }

  // 9. Blog Like toggle + Editorial Article Reader (Progress bar, Optimistic Likes, Share, Drafts & Threads)
  document.querySelectorAll('[data-like-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pressed = btn.getAttribute('aria-pressed') === 'true';
      const countEl = btn.querySelector('span');
      const count = countEl ? Number(countEl.textContent) : 0;
      btn.setAttribute('aria-pressed', String(!pressed));
      if (countEl) countEl.textContent = String(pressed ? count - 1 : count + 1);
    });
  });

  // Quiet 2px reading progress bar tied to article scroll depth
  const articleEl = document.getElementById('demo-article');
  const progressBarEl = document.getElementById('demo-reading-progress');
  if (articleEl && progressBarEl) {
    let progressRaf = 0;
    const updateProgress = () => {
      progressRaf = 0;
      const rect = articleEl.getBoundingClientRect();
      const scrollable = Math.max(1, rect.height - window.innerHeight * 0.65);
      const passed = Math.min(scrollable, Math.max(0, -rect.top + window.innerHeight * 0.2));
      const ratio = passed / scrollable;
      progressBarEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!progressRaf) progressRaf = window.requestAnimationFrame(updateProgress);
      },
      { passive: true }
    );
    updateProgress();
  }

  // Optimistic synced Like & Bookmark toggles (rail + post-article dock)
  let articleLiked = false;
  let articleLikes = 42;
  const articleLikeBtns = document.querySelectorAll('[data-article-like]');
  const articleLikeCounts = document.querySelectorAll('[data-like-count]');
  articleLikeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      articleLiked = !articleLiked;
      articleLikes += articleLiked ? 1 : -1;
      articleLikeBtns.forEach((b) => b.setAttribute('aria-pressed', String(articleLiked)));
      articleLikeCounts.forEach((c) => {
        c.textContent = String(articleLikes);
      });
    });
  });

  let articleSaved = false;
  const articleBookmarkBtns = document.querySelectorAll('[data-article-bookmark]');
  const bookmarkLabels = document.querySelectorAll('[data-bookmark-label]');
  articleBookmarkBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      articleSaved = !articleSaved;
      articleBookmarkBtns.forEach((b) => b.setAttribute('aria-pressed', String(articleSaved)));
      bookmarkLabels.forEach((l) => {
        l.textContent = articleSaved ? 'Bookmarked' : 'Bookmark';
      });
      showToast(articleSaved ? 'Saved to your reading list.' : 'Removed from reading list.');
    });
  });

  // Curated Share & Copy Link (Web Share API + Clipboard Closure)
  document.querySelectorAll('[data-article-copy-link]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await copyText(window.location.href);
        showToast('Link copied to clipboard.');
      } catch {
        showToast('Could not copy link.');
      }
    });
  });

  document.querySelectorAll('[data-article-share]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'Quiet bookshops and cedar baths in northern Kyoto — Trava',
            url: window.location.href,
          });
          return;
        } catch {
          // User cancelled native share sheet
          return;
        }
      }
      try {
        await copyText(window.location.href);
        showToast('Link copied to clipboard.');
      } catch {
        showToast('Could not copy link.');
      }
    });
  });

  // Discussion Thread: Progressive disclosure, LocalStorage drafts & pending moderation card
  document.querySelectorAll('[data-toggle-replies]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-replies');
      const list = targetId ? document.getElementById(targetId) : null;
      if (!list) return;
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      list.hidden = expanded;
      btn.setAttribute('aria-expanded', String(!expanded));
      btn.textContent = expanded ? 'Show 2 replies ↓' : 'Hide replies ↑';
    });
  });

  const showMoreCommentsBtn = document.getElementById('demo-show-more-comments');
  if (showMoreCommentsBtn) {
    showMoreCommentsBtn.addEventListener('click', () => {
      const expanded = showMoreCommentsBtn.getAttribute('aria-expanded') === 'true';
      document.querySelectorAll('.is-more-comment').forEach((node) => {
        node.hidden = expanded;
      });
      showMoreCommentsBtn.setAttribute('aria-expanded', String(!expanded));
      showMoreCommentsBtn.textContent = expanded ? 'Show 2 more comments' : 'Show fewer comments';
    });
  }

  const commentForm = document.getElementById('demo-comment-form');
  const commentInput = document.getElementById('demo-comment-input');
  const commentSubmit = document.getElementById('demo-comment-submit');
  const commentList = document.getElementById('demo-comment-list');
  const draftStatus = document.getElementById('draft-status');
  const discussionCount = document.getElementById('discussion-count');
  const DRAFT_KEY = 'trava-demo-comment-draft';

  if (commentForm && commentInput && commentSubmit && commentList) {
    let totalComments = 6;

    const autoSize = () => {
      if (!CSS.supports('field-sizing', 'content')) {
        commentInput.style.height = 'auto';
        commentInput.style.height = `${Math.min(256, commentInput.scrollHeight)}px`;
      }
    };

    const syncComposer = () => {
      const hasText = commentInput.value.trim().length > 0;
      commentSubmit.disabled = !hasText;
      autoSize();
    };

    // Restore persisted draft on load (Postel's Law / Nielsen #5)
    try {
      const savedDraft = window.localStorage.getItem(DRAFT_KEY);
      if (savedDraft) {
        commentInput.value = savedDraft;
        if (draftStatus) draftStatus.textContent = 'Draft restored';
      }
    } catch {
      // Ignore storage restrictions
    }
    syncComposer();

    commentInput.addEventListener('input', () => {
      syncComposer();
      try {
        if (commentInput.value.trim()) {
          window.localStorage.setItem(DRAFT_KEY, commentInput.value);
          if (draftStatus) draftStatus.textContent = 'Draft saved';
        } else {
          window.localStorage.removeItem(DRAFT_KEY);
          if (draftStatus) draftStatus.textContent = '';
        }
      } catch {
        // Ignore storage restrictions
      }
    });

    commentForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = commentInput.value.trim();
      if (!text) return;

      // Render immediate ghosted pending-moderation state (Nielsen #1)
      const li = document.createElement('li');
      li.className = 'comment-node';
      const card = document.createElement('div');
      card.className = 'comment-card is-pending-mod';

      const meta = document.createElement('div');
      meta.className = 'comment-meta';
      const author = document.createElement('strong');
      author.textContent = 'You';
      const badge = document.createElement('span');
      badge.className = 'badge badge-warning';
      badge.textContent = 'Awaiting moderation';
      const time = document.createElement('span');
      time.className = 'meta-text';
      time.textContent = '· Just now';
      meta.append(author, badge, time);

      const body = document.createElement('p');
      body.className = 'comment-body';
      body.textContent = text;

      card.append(meta, body);
      li.appendChild(card);
      commentList.prepend(li);

      totalComments += 1;
      if (discussionCount) discussionCount.textContent = `(${totalComments})`;

      commentInput.value = '';
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Ignore
      }
      if (draftStatus) draftStatus.textContent = '';
      syncComposer();
      showToast('Comment submitted for moderation.');
    });
  }

  // 10. Dashboard Scope Switcher, Synchronized Cross-Chart Scrubbing & Data Table
  const kpiDeck = document.getElementById('demo-kpi-deck');
  const chartsStack = document.getElementById('demo-charts-stack');
  const syncStatusEl = document.getElementById('dashboard-sync-status');
  const periodBtns = document.querySelectorAll('[data-dash-period]');
  const customToggle = document.getElementById('dash-custom-toggle');
  const customPanel = document.getElementById('dash-custom-range');
  const customApply = document.getElementById('dash-custom-apply');

  if (kpiDeck && chartsStack) {
    const dashDatasets = {
      '7d': {
        comparator: 'vs. prior 7 days',
        kpis: {
          volume: { val: '$22,180', delta: '+6.2% ↑', positive: true },
          bookings: { val: '38', delta: '+9.4% ↑', positive: true },
          load: { val: '86.1%', delta: '+1.8 pts ↑', positive: true },
          cancel: { val: '1.9%', delta: '-0.4 pts ↓', positive: true },
        },
        labels: ['08 Nov', '09 Nov', '10 Nov', '11 Nov', '12 Nov', '13 Nov', '14 Nov'],
        volume: [2480, 2910, 3140, 2790, 3420, 3690, 3750],
        volumeDeltas: ['+4.1%', '+5.8%', '+7.2%', '+3.0%', '+8.9%', '+10.2%', '+6.2%'],
        bookings: [4, 5, 6, 4, 6, 7, 6],
        bookingDeltas: ['+2.0%', '+6.5%', '+11.0%', '-1.5%', '+9.0%', '+14.2%', '+9.4%'],
      },
      '30d': {
        comparator: 'vs. prior 30 days',
        kpis: {
          volume: { val: '$86,420', delta: '+8.4% ↑', positive: true },
          bookings: { val: '142', delta: '+12.1% ↑', positive: true },
          load: { val: '84.6%', delta: '+3.2 pts ↑', positive: true },
          cancel: { val: '2.4%', delta: '+0.6 pts ↑', positive: false },
        },
        labels: ['16 Oct', '20 Oct', '24 Oct', '28 Oct', '01 Nov', '05 Nov', '09 Nov', '14 Nov'],
        volume: [8400, 9650, 9120, 10840, 11400, 10980, 12640, 13390],
        volumeDeltas: ['+3.2%', '+6.1%', '+4.0%', '+9.2%', '+10.5%', '+7.4%', '+11.8%', '+8.4%'],
        bookings: [14, 16, 15, 18, 19, 17, 21, 22],
        bookingDeltas: ['+5.0%', '+8.2%', '+6.1%', '+11.4%', '+14.0%', '+9.8%', '+15.2%', '+12.1%'],
      },
      qtd: {
        comparator: 'vs. prior quarter',
        kpis: {
          volume: { val: '$248,900', delta: '+14.6% ↑', positive: true },
          bookings: { val: '418', delta: '+16.8% ↑', positive: true },
          load: { val: '82.9%', delta: '+4.1 pts ↑', positive: true },
          cancel: { val: '2.1%', delta: '-0.3 pts ↓', positive: true },
        },
        labels: ['W1 Oct', 'W2 Oct', 'W3 Oct', 'W4 Oct', 'W1 Nov', 'W2 Nov', 'W3 Nov'],
        volume: [29400, 32100, 34800, 33200, 38100, 39600, 41700],
        volumeDeltas: ['+9.1%', '+11.4%', '+13.2%', '+10.8%', '+15.9%', '+17.2%', '+14.6%'],
        bookings: [48, 54, 59, 55, 64, 67, 71],
        bookingDeltas: ['+10.2%', '+13.5%', '+15.8%', '+12.1%', '+18.4%', '+19.0%', '+16.8%'],
      },
      ytd: {
        comparator: 'vs. prior year',
        kpis: {
          volume: { val: '$912,450', delta: '+21.3% ↑', positive: true },
          bookings: { val: '1,584', delta: '+19.5% ↑', positive: true },
          load: { val: '81.4%', delta: '+2.7 pts ↑', positive: true },
          cancel: { val: '2.6%', delta: '-0.9 pts ↓', positive: true },
        },
        labels: ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov'],
        volume: [112000, 134000, 158000, 179000, 162000, 167450],
        volumeDeltas: ['+14.0%', '+17.5%', '+22.1%', '+26.4%', '+19.8%', '+21.3%'],
        bookings: [196, 232, 274, 312, 281, 289],
        bookingDeltas: ['+12.8%', '+16.1%', '+20.4%', '+24.0%', '+18.2%', '+19.5%'],
      },
    };

    let activePeriod = '30d';
    const chartStages = Array.from(chartsStack.querySelectorAll('[data-chart-stage]'));
    const chartMeta = new Map();

    const buildChart = (stageEl, values, labels, isAccent, height) => {
      const svg = stageEl.querySelector('.chart-svg');
      const axisEl = stageEl.parentElement.querySelector('[data-chart-axis]');
      if (!svg) return;

      const svgNS = 'http://www.w3.org/2000/svg';
      const width = 720;
      const padTop = 14;
      const padBottom = 10;
      const minVal = Math.min(...values) * 0.88;
      const maxVal = Math.max(...values) * 1.08;
      const span = Math.max(1, maxVal - minVal);

      svg.replaceChildren();

      // 3 muted horizontal hairline gridlines
      [0.15, 0.5, 0.85].forEach((ratio) => {
        const y = padTop + (height - padTop - padBottom) * ratio;
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('class', 'chart-grid-line');
        line.setAttribute('x1', '0');
        line.setAttribute('x2', String(width));
        line.setAttribute('y1', y.toFixed(1));
        line.setAttribute('y2', y.toFixed(1));
        svg.appendChild(line);
      });

      const points = values.map((v, i) => {
        const x = (i / Math.max(1, values.length - 1)) * width;
        const y = height - padBottom - ((v - minVal) / span) * (height - padTop - padBottom);
        return { x, y, pctX: (x / width) * 100, pctY: (y / height) * 100 };
      });

      // Subtle 3–4% area wash under line
      const areaD =
        `M 0 ${height} ` +
        points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
        ` L ${width} ${height} Z`;
      const areaPath = document.createElementNS(svgNS, 'path');
      areaPath.setAttribute('class', `chart-series-area ${isAccent ? 'is-accent' : 'is-ink'}`);
      areaPath.setAttribute('d', areaD);
      svg.appendChild(areaPath);

      // Monochromatic 1.75px trend stroke
      const lineD = points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ');
      const linePath = document.createElementNS(svgNS, 'path');
      linePath.setAttribute('class', `chart-series-line ${isAccent ? 'is-accent' : 'is-ink'}`);
      linePath.setAttribute('d', lineD);
      svg.appendChild(linePath);

      if (axisEl) {
        axisEl.replaceChildren();
        labels.forEach((lbl) => {
          const spanEl = document.createElement('span');
          spanEl.textContent = lbl;
          axisEl.appendChild(spanEl);
        });
      }

      chartMeta.set(stageEl, points);
    };

    const renderDashboard = (periodKey) => {
      const ds = dashDatasets[periodKey] || dashDatasets['30d'];
      activePeriod = periodKey;

      Object.entries(ds.kpis).forEach(([key, info]) => {
        const valEl = kpiDeck.querySelector(`[data-kpi="${key}"]`);
        const deltaEl = kpiDeck.querySelector(`[data-kpi-delta="${key}"]`);
        if (valEl) valEl.textContent = info.val;
        if (deltaEl) {
          deltaEl.textContent = info.delta;
          deltaEl.classList.toggle('is-positive', info.positive);
          deltaEl.classList.toggle('is-negative', !info.positive);
        }
      });

      kpiDeck.querySelectorAll('[data-kpi-comp]').forEach((el) => {
        el.textContent = ds.comparator;
      });

      const volStage = chartsStack.querySelector('[data-chart-stage="volume"]');
      const bkgStage = chartsStack.querySelector('[data-chart-stage="bookings"]');
      if (volStage) buildChart(volStage, ds.volume, ds.labels, true, 170);
      if (bkgStage) buildChart(bkgStage, ds.bookings, ds.labels, false, 150);
    };

    // Coordinated cross-chart scrubbing across both stacked timelines (Gestalt Common Fate)
    const syncScrub = (index) => {
      const ds = dashDatasets[activePeriod];
      if (!ds) return;
      chartStages.forEach((stage) => {
        const key = stage.getAttribute('data-chart-stage');
        const pts = chartMeta.get(stage);
        const line = stage.querySelector('.chart-scrub-line');
        const dot = stage.querySelector('.chart-scrub-dot');
        const tip = stage.querySelector('.chart-tooltip');
        if (!pts || !pts[index]) return;

        const pt = pts[index];
        if (line) {
          line.hidden = false;
          line.style.insetInlineStart = `${pt.pctX}%`;
        }
        if (dot) {
          dot.hidden = false;
          dot.style.insetInlineStart = `${pt.pctX}%`;
          dot.style.insetBlockStart = `${pt.pctY}%`;
        }
        if (tip) {
          const val =
            key === 'volume'
              ? `$${ds.volume[index].toLocaleString('en-US')}`
              : `${ds.bookings[index]} orders`;
          const delta = key === 'volume' ? ds.volumeDeltas[index] : ds.bookingDeltas[index];
          const isDown = delta.startsWith('-');
          tip.innerHTML = `<span class="chart-tooltip-date">${ds.labels[index]}</span><span class="chart-tooltip-val">${val}</span><span class="chart-tooltip-delta${isDown ? ' is-down' : ''}">${delta}</span>`;
          tip.hidden = false;
          const flipLeft = pt.pctX > 72;
          tip.style.insetInlineStart = flipLeft ? 'auto' : `calc(${pt.pctX}% + 10px)`;
          tip.style.insetInlineEnd = flipLeft ? `calc(${100 - pt.pctX}% + 10px)` : 'auto';
        }
      });
    };

    const clearScrub = () => {
      chartStages.forEach((stage) => {
        stage.querySelector('.chart-scrub-line')?.setAttribute('hidden', '');
        stage.querySelector('.chart-scrub-dot')?.setAttribute('hidden', '');
        stage.querySelector('.chart-tooltip')?.setAttribute('hidden', '');
      });
    };

    chartStages.forEach((stage) => {
      stage.addEventListener('pointermove', (e) => {
        const ds = dashDatasets[activePeriod];
        if (!ds) return;
        const rect = stage.getBoundingClientRect();
        const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const idx = Math.round(relX * (ds.labels.length - 1));
        syncScrub(idx);
      });
      stage.addEventListener('pointerleave', clearScrub);
    });

    periodBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const period = btn.getAttribute('data-dash-period');
        if (!period || period === activePeriod) return;
        periodBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        kpiDeck.classList.add('is-loading');
        chartsStack.classList.add('is-loading');
        if (syncStatusEl) {
          syncStatusEl.textContent = 'Updating…';
          syncStatusEl.classList.add('is-updating');
        }
        window.setTimeout(() => {
          renderDashboard(period);
          kpiDeck.classList.remove('is-loading');
          chartsStack.classList.remove('is-loading');
          if (syncStatusEl) {
            syncStatusEl.textContent = 'Synced';
            syncStatusEl.classList.remove('is-updating');
          }
        }, 180);
      });
    });

    if (customToggle && customPanel) {
      customToggle.addEventListener('click', () => {
        const expanded = customToggle.getAttribute('aria-expanded') === 'true';
        customPanel.hidden = expanded;
        customToggle.setAttribute('aria-expanded', String(!expanded));
      });
    }

    if (customApply && customPanel && customToggle) {
      customApply.addEventListener('click', () => {
        customPanel.hidden = true;
        customToggle.setAttribute('aria-expanded', 'false');
        showToast('Custom date scope applied.');
      });
    }

    renderDashboard('30d');
  }

  // Hotel Review: Optimistic Helpful toggle & Reversible Report (reviews.md)
  document.querySelectorAll('[data-helpful-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pressed = btn.getAttribute('aria-pressed') === 'true';
      const countEl = btn.querySelector('span');
      const count = countEl ? Number(countEl.textContent) : 0;
      btn.setAttribute('aria-pressed', String(!pressed));
      if (countEl) countEl.textContent = String(pressed ? count - 1 : count + 1);
    });
  });

  document.querySelectorAll('[data-report-review]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prevText = btn.textContent;
      btn.textContent = 'Reported for review';
      btn.disabled = true;
      showToast('Review flagged for moderation.', {
        duration: 5000,
        undoLabel: 'Undo',
        onUndo: () => {
          btn.textContent = prevText;
          btn.disabled = false;
          showToast('Report withdrawn.');
        },
      });
    });
  });

  // Data Table filtering, aria-sort direction & Master-Detail Drawer Inspection (tables.md)
  const dataTable = document.getElementById('demo-data-table');
  if (dataTable) {
    const tbody = dataTable.querySelector('tbody');
    const filterBtns = document.querySelectorAll('[data-table-filter]');
    const drawerDialog = document.getElementById('demo-drawer');

    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const status = btn.getAttribute('data-table-filter');
        filterBtns.forEach((b) => b.classList.toggle('is-active-filter', b === btn));
        tbody.querySelectorAll('tr').forEach((row) => {
          const match = status === 'all' || row.getAttribute('data-status') === status;
          row.hidden = !match;
        });
      });
    });

    const sortState = { col: null, asc: true };
    const sortHeaders = Array.from(dataTable.querySelectorAll('thead th[aria-sort]'));
    dataTable.querySelectorAll('[data-sort-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const colIdx = Number(btn.getAttribute('data-sort-col'));
        if (sortState.col === colIdx) sortState.asc = !sortState.asc;
        else {
          sortState.col = colIdx;
          sortState.asc = true;
        }

        // Update aria-sort and directional arrow signifiers (tables.md Part 1.2)
        sortHeaders.forEach((th) => {
          th.setAttribute('aria-sort', 'none');
          const ind = th.querySelector('.sort-indicator');
          if (ind) ind.textContent = '↕';
        });
        const activeTh = btn.closest('th');
        if (activeTh) {
          activeTh.setAttribute('aria-sort', sortState.asc ? 'ascending' : 'descending');
          const ind = activeTh.querySelector('.sort-indicator');
          if (ind) ind.textContent = sortState.asc ? '↑' : '↓';
        }

        const rows = Array.from(tbody.querySelectorAll('tr'));
        rows.sort((a, b) => {
          const cellA = a.children[colIdx];
          const cellB = b.children[colIdx];
          const valA = cellA.getAttribute('data-sort-val') || cellA.textContent.trim();
          const valB = cellB.getAttribute('data-sort-val') || cellB.textContent.trim();
          const numA = Number(valA);
          const numB = Number(valB);
          const cmp =
            !Number.isNaN(numA) && !Number.isNaN(numB)
              ? numA - numB
              : valA.localeCompare(valB);
          return sortState.asc ? cmp : -cmp;
        });
        rows.forEach((row) => tbody.appendChild(row));
      });
    });

    // Row Inspect opens contextual slide-over drawer with that row's record
    dataTable.querySelectorAll('[data-inspect-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('tr');
        if (!row || !drawerDialog) return;
        const titleEl = document.getElementById('demo-drawer-title');
        const setField = (id, attr) => {
          const el = document.getElementById(id);
          if (el) el.textContent = row.getAttribute(attr) || '—';
        };
        if (titleEl) titleEl.textContent = `${row.getAttribute('data-ref')} · Booking Ledger`;
        setField('drawer-traveller', 'data-traveller');
        setField('drawer-route', 'data-route');
        setField('drawer-date', 'data-date');
        setField('drawer-total', 'data-total');
        setField('drawer-status', 'data-status');
        drawerDialog.removeAttribute('data-closing');
        drawerDialog.showModal();
      });
    });
  }
})();
