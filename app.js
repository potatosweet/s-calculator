(() => {
  'use strict';

  const STORAGE_KEY = 'sofwave_calc_state_v1';

  const ZONES = {
    right_forehead:   { label: 'Right Forehead',   side: 'R', opposite: 'left_forehead' },
    left_forehead:    { label: 'Left Forehead',    side: 'L', opposite: 'right_forehead' },
    right_cheek:      { label: 'Right Cheek',      side: 'R', opposite: 'left_cheek' },
    left_cheek:       { label: 'Left Cheek',       side: 'L', opposite: 'right_cheek' },
    right_lower_face: { label: 'Right Lower face', side: 'R', opposite: 'left_lower_face' },
    left_lower_face:  { label: 'Left Lower face',  side: 'L', opposite: 'right_lower_face' },
    right_chin:       { label: 'Right Underchin',  side: 'R', opposite: 'left_chin' },
    left_chin:        { label: 'Left Underchin',   side: 'L', opposite: 'right_chin' },
    right_neck:       { label: 'Right Neck',       side: 'R', opposite: 'left_neck' },
    left_neck:        { label: 'Left Neck',        side: 'L', opposite: 'right_neck' }
  };

  function createEmptyZones() {
    const data = {};
    Object.keys(ZONES).forEach((id) => {
      data[id] = 0;
    });
    return data;
  }

  let state = loadState();
  let activeZoneId = null;
  let toastTimer = null;

  // DOM Elements
  const targetInput = document.getElementById('target-pulses-input');
  const usedTotalEl = document.getElementById('used-total');
  const targetDisplayEl = document.getElementById('target-total-display');
  const totalCompareBox = document.getElementById('total-compare-box');
  const summaryStatusText = document.getElementById('summary-status-text');
  const progressBarEl = document.getElementById('total-progress-bar');

  const zoneElements = document.querySelectorAll('.face-zone');
  const resetAllBtn = document.getElementById('reset-all-btn');
  const resetModal = document.getElementById('reset-modal');
  const resetCancelBtn = document.getElementById('reset-cancel-btn');
  const resetConfirmBtn = document.getElementById('reset-confirm-btn');

  // Bottom Sheet Elements
  const sheetBackdrop = document.getElementById('sheet-backdrop');
  const zoneSheet = document.getElementById('zone-sheet');
  const sheetSideBadge = document.getElementById('sheet-side-badge');
  const sheetZoneTitle = document.getElementById('sheet-zone-title');
  const sheetZoneSubtotal = document.getElementById('sheet-zone-subtotal');
  const sheetCloseBtn = document.getElementById('sheet-close-btn');
  const sheetDoneBtn = document.getElementById('sheet-done-btn');
  const mirrorZoneBtn = document.getElementById('mirror-zone-btn');
  const mirrorBtnLabel = document.getElementById('mirror-btn-label');
  const clearZoneBtn = document.getElementById('clear-zone-btn');
  const pulseInput = document.getElementById('pulse-input');
  const toastEl = document.getElementById('toast');

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { target: null, zones: createEmptyZones() };
      const parsed = JSON.parse(raw);
      const zones = createEmptyZones();
      if (parsed && parsed.zones) {
        Object.keys(ZONES).forEach((id) => {
          zones[id] = sanitizeNumber(parsed.zones[id]);
        });
      }
      return {
        target: parsed && typeof parsed.target === 'number' ? sanitizeNumber(parsed.target) : null,
        zones
      };
    } catch {
      return { target: null, zones: createEmptyZones() };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function sanitizeNumber(value) {
    const cleaned = String(value ?? '').replace(/[^0-9]/g, '');
    if (!cleaned) return 0;
    return Math.min(9999, Math.max(0, parseInt(cleaned, 10) || 0));
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2000);
  }

  function renderAll() {
    let usedTotal = 0;

    // Update each SVG zone
    Object.keys(ZONES).forEach((id) => {
      const pulses = state.zones[id];
      usedTotal += pulses;

      const groupEl = document.querySelector(`.face-zone[data-zone="${id}"]`);
      const textEl = document.querySelector(`[data-value-for="${id}"]`);

      if (textEl) {
        textEl.textContent = String(pulses);
      }
      if (groupEl) {
        groupEl.classList.toggle('has-pulses', pulses > 0);
        groupEl.classList.toggle('is-selected', id === activeZoneId);
      }
    });

    const target = state.target;

    // Update summary bar
    usedTotalEl.textContent = String(usedTotal);
    targetDisplayEl.textContent = target === null ? '-' : String(target);

    // Highlight status: Green if equal to target, Red if exceeding target
    totalCompareBox.classList.remove('status-exact', 'status-over');
    if (target === null || target === 0) {
      summaryStatusText.textContent = 'Set target pulses';
    } else if (usedTotal > target) {
      totalCompareBox.classList.add('status-over');
      summaryStatusText.textContent = `${usedTotal - target} pulses over target`;
    } else if (usedTotal === target) {
      totalCompareBox.classList.add('status-exact');
      summaryStatusText.textContent = 'Target reached';
    } else {
      summaryStatusText.textContent = `${target - usedTotal} pulses remaining`;
    }

    // Update progress bar
    const pct = target !== null && target > 0 ? Math.min(100, Math.round((usedTotal / target) * 100)) : 0;
    progressBarEl.style.width = `${pct}%`;
    progressBarEl.style.opacity = pct === 0 ? '0' : '1';

    // Update sheet subtotal if open
    if (activeZoneId) {
      const currentVal = state.zones[activeZoneId];
      sheetZoneSubtotal.textContent = `Current: ${currentVal} ${currentVal === 1 ? 'Pulse' : 'Pulses'}`;
    }

    saveState();
  }

  function syncSheetInput() {
    if (!activeZoneId) return;
    pulseInput.value = String(state.zones[activeZoneId]);
  }

  function openSheet(zoneId) {
    if (!ZONES[zoneId]) return;
    activeZoneId = zoneId;
    const meta = ZONES[zoneId];
    const oppMeta = ZONES[meta.opposite];

    sheetSideBadge.textContent = meta.side;
    sheetZoneTitle.textContent = meta.label;
    mirrorBtnLabel.textContent = `Copy to Opposite Side (${oppMeta.label})`;

    syncSheetInput();
    renderAll();

    sheetBackdrop.hidden = false;
    requestAnimationFrame(() => {
      sheetBackdrop.classList.add('visible');
      zoneSheet.classList.add('open');
      zoneSheet.setAttribute('aria-hidden', 'false');
    });
  }

  function closeSheet() {
    if (!activeZoneId) return;
    activeZoneId = null;
    sheetBackdrop.classList.remove('visible');
    zoneSheet.classList.remove('open');
    zoneSheet.setAttribute('aria-hidden', 'true');
    renderAll();

    setTimeout(() => {
      if (!activeZoneId) {
        sheetBackdrop.hidden = true;
      }
    }, 240);
  }

  // Event Listeners: Target Total Pulses Input
  targetInput.value = state.target === null ? '' : String(state.target);

  targetInput.addEventListener('input', (e) => {
    const cleaned = e.target.value.replace(/[^0-9]/g, '');
    e.target.value = cleaned;
    state.target = cleaned === '' ? null : sanitizeNumber(cleaned);
    renderAll();
  });

  targetInput.addEventListener('focus', () => {
    targetInput.select();
  });

  targetInput.addEventListener('blur', () => {
    if (targetInput.value === '') {
      state.target = null;
      renderAll();
    }
  });

  // Event Listeners: 10 SVG Zones
  zoneElements.forEach((zoneEl) => {
    const zoneId = zoneEl.dataset.zone;
    zoneEl.addEventListener('click', () => openSheet(zoneId));
    zoneEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openSheet(zoneId);
      }
    });
  });

  // Event Listeners: Zone Pulse Numeric Input
  pulseInput.addEventListener('input', (e) => {
    const cleaned = e.target.value.replace(/[^0-9]/g, '');
    e.target.value = cleaned;
    if (!activeZoneId) return;
    state.zones[activeZoneId] = sanitizeNumber(cleaned);
    renderAll();
  });

  pulseInput.addEventListener('focus', () => {
    pulseInput.select();
  });

  pulseInput.addEventListener('blur', () => {
    if (pulseInput.value === '') {
      pulseInput.value = '0';
      if (activeZoneId) {
        state.zones[activeZoneId] = 0;
        renderAll();
      }
    }
  });

  // Copy to Opposite Side
  mirrorZoneBtn.addEventListener('click', () => {
    if (!activeZoneId) return;
    const meta = ZONES[activeZoneId];
    const oppId = meta.opposite;
    const oppMeta = ZONES[oppId];
    const value = state.zones[activeZoneId];

    state.zones[oppId] = value;
    renderAll();
    showToast(`Copied ${value} pulses to ${oppMeta.label}`);
  });

  // Clear Current Zone
  clearZoneBtn.addEventListener('click', () => {
    if (!activeZoneId) return;
    state.zones[activeZoneId] = 0;
    syncSheetInput();
    renderAll();
    showToast(`Cleared ${ZONES[activeZoneId].label}`);
  });

  // Close Bottom Sheet
  sheetCloseBtn.addEventListener('click', closeSheet);
  sheetDoneBtn.addEventListener('click', closeSheet);
  sheetBackdrop.addEventListener('click', closeSheet);

  // Reset All Modal
  resetAllBtn.addEventListener('click', () => {
    resetModal.hidden = false;
  });

  resetCancelBtn.addEventListener('click', () => {
    resetModal.hidden = true;
  });

  resetModal.addEventListener('click', (e) => {
    if (e.target === resetModal) {
      resetModal.hidden = true;
    }
  });

  resetConfirmBtn.addEventListener('click', () => {
    state.zones = createEmptyZones();
    resetModal.hidden = true;
    if (activeZoneId) {
      syncSheetInput();
    }
    renderAll();
    showToast('All treatment zones reset to 0');
  });

  // Escape key support
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!resetModal.hidden) {
        resetModal.hidden = true;
      } else if (activeZoneId) {
        closeSheet();
      }
    }
  });

  // Register Service Worker for PWA & auto-refresh when updated
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js?v=2').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }

  // Initial Render
  renderAll();
})();
