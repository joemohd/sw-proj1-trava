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

  // Click-to-copy for colour hex values and CSS custom properties
  let toastTimer = 0;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.setAttribute('data-visible', 'true');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.removeAttribute('data-visible');
    }, 1800);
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
})();
