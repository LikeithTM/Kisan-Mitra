/* KisanMitra — Vanilla Offline JS Frontend (Zero External Dependencies) */

(function () {
  "use strict";

  const state = {
    bootstrap: null,
    health: null,
    activePresetId: null,
    lastPrediction: null,
    lastWhatIf: null,
    batchLoaded: false,
    batchData: null,
    whatifLoaded: false,
    simInputs: null,
    sim3d: null,
    simActivePopover: null,
    simLastPrediction: null,
    isAdvisoryAnimating: false,
  };

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function tr(key, params) {
    return window.KisanI18n ? window.KisanI18n.t(key, params) : key;
  }

  function getLang() {
    return window.KisanI18n ? window.KisanI18n.getLang() : "en";
  }

  function getDisclaimerText(boot) {
    const b = boot || state.bootstrap || {};
    return getLang() === "kn" ? (b.disclaimer_kn || b.disclaimer || "") : (b.disclaimer || "");
  }

  // ---------------- Language Controller (English / Kannada) ----------------
  function applyLanguage() {
    if (window.KisanI18n) window.KisanI18n.applyDom(document);

    // Update health pill text
    if (state.health) {
      const ht = document.getElementById("health-text");
      if (ht) ht.textContent = tr("health.ready", { active: state.health.active_models, total: state.health.total_models });
    }

    // Update theme dropdown option labels
    const themeSel = document.getElementById("theme-select");
    if (themeSel) {
      Array.from(themeSel.options).forEach((opt) => {
        if (opt.value === "light") opt.textContent = tr("theme.light");
        if (opt.value === "dark") opt.textContent = tr("theme.dark");
      });
    }

    // Update fullscreen button & audio button text
    syncFullscreenButton();
    const audioBtn = document.getElementById("btn-sim-audio");
    if (audioBtn) {
      const isOn = audioBtn.getAttribute("aria-pressed") === "true";
      audioBtn.textContent = isOn ? tr("sim.audio.on") : tr("sim.audio.off");
    }

    // Update presets, transparency, disclaimers, simulation summary
    if (state.bootstrap) {
      renderPresets(state.bootstrap.presets || []);
      renderTransparency(state.bootstrap);
      const disc = getDisclaimerText(state.bootstrap);
      ["advisory-disclaimer", "ethics-disclaimer", "sim-disclaimer"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = disc;
      });
    }
    if (state.simInputs) updateSimSummaryAnd3D();
    if (state.lastWhatIf) {
      document.getElementById("whatif-chart-title").textContent = tr("wi.chart_title_feat", { label: state.lastWhatIf.label });
      document.getElementById("whatif-bounds-pill").textContent = tr("wi.bounds", { lo: state.lastWhatIf.sweep_bounds[0], hi: state.lastWhatIf.sweep_bounds[1], unit: state.lastWhatIf.unit });
      renderWhatIfChart(state.lastWhatIf);
      updateWhatIfContext();
    }
    if (state.batchData) {
      filterBatchTable();
    }

    // Recalculate sliding tab indicator since Kannada tab widths differ from English
    requestAnimationFrame(() => {
      const cur = document.querySelector(".tab-btn.active");
      if (cur) moveTabIndicator(cur);
    });
  }

  function initLanguage() {
    const langSel = document.getElementById("lang-select");
    const initial = getLang();
    if (langSel) {
      langSel.value = initial;
      langSel.addEventListener("change", async () => {
        const next = langSel.value === "kn" ? "kn" : "en";
        if (window.KisanI18n) window.KisanI18n.setLang(next);
        applyLanguage();

        // Re-fetch active predictions in place so synthesized guidance switches language seamlessly
        if (state.bootstrap) {
          if (state.lastPrediction) {
            await runPrediction();
          }
          if (state.simLastPrediction) {
            await runSimulationPredict({ keepOverlayState: true });
          }
        }
      });
    }
    applyLanguage();
  }

  // ---------------- Simulation Fullscreen Controller ----------------
  function isSimFullscreen() {
    const stageCard = document.getElementById("sim-stage-card");
    if (!stageCard) return false;
    return (
      document.fullscreenElement === stageCard ||
      document.webkitFullscreenElement === stageCard ||
      stageCard.classList.contains("is-pseudo-fullscreen")
    );
  }

  function syncFullscreenButton() {
    const btn = document.getElementById("sim-fullscreen-btn");
    const lbl = document.getElementById("sim-fs-label");
    const active = isSimFullscreen();
    if (btn) btn.setAttribute("aria-pressed", String(active));
    if (lbl) lbl.textContent = active ? tr("sim.exit_fullscreen") : tr("sim.fullscreen");
  }

  async function enterSimFullscreen() {
    const stageCard = document.getElementById("sim-stage-card");
    if (!stageCard) return;
    ensureSim3DInitialized();
    const req = stageCard.requestFullscreen || stageCard.webkitRequestFullscreen;
    if (typeof req === "function") {
      try {
        await req.call(stageCard);
        syncFullscreenButton();
        requestAnimationFrame(() => state.sim3d && state.sim3d.resize && state.sim3d.resize());
        return;
      } catch (_err) {
        // Fallback to CSS fixed-viewport fullscreen
      }
    }
    stageCard.classList.add("is-pseudo-fullscreen");
    syncFullscreenButton();
    requestAnimationFrame(() => state.sim3d && state.sim3d.resize && state.sim3d.resize());
  }

  async function exitSimFullscreen() {
    const stageCard = document.getElementById("sim-stage-card");
    if (stageCard && stageCard.classList.contains("is-pseudo-fullscreen")) {
      stageCard.classList.remove("is-pseudo-fullscreen");
    }
    const ex = document.exitFullscreen || document.webkitExitFullscreen;
    if ((document.fullscreenElement || document.webkitFullscreenElement) && typeof ex === "function") {
      try {
        await ex.call(document);
      } catch (_err) { /* ignore */ }
    }
    const fsDrawer = document.getElementById("sim-fs-results");
    if (fsDrawer) fsDrawer.hidden = true;
    syncFullscreenButton();
    requestAnimationFrame(() => state.sim3d && state.sim3d.resize && state.sim3d.resize());
  }

  function initSimFullscreen() {
    const btn = document.getElementById("sim-fullscreen-btn");
    if (btn) {
      btn.addEventListener("click", () => {
        if (isSimFullscreen()) exitSimFullscreen();
        else enterSimFullscreen();
      });
    }
    const onFsChange = () => {
      syncFullscreenButton();
      if (!isSimFullscreen()) {
        const fsDrawer = document.getElementById("sim-fs-results");
        if (fsDrawer) fsDrawer.hidden = true;
      }
      requestAnimationFrame(() => state.sim3d && state.sim3d.resize && state.sim3d.resize());
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    const stageCardEl = document.getElementById("sim-stage-card");
    if (stageCardEl) {
      stageCardEl.addEventListener("fullscreenchange", onFsChange);
      stageCardEl.addEventListener("webkitfullscreenchange", onFsChange);
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !state.simActivePopover && isSimFullscreen()) {
        exitSimFullscreen();
      }
    });

    const closeBtn = document.getElementById("btn-sim-fs-close");
    const dismissBtn = document.getElementById("btn-sim-fs-dismiss");
    const fullBtn = document.getElementById("btn-sim-fs-full");
    const hideFsDrawer = () => {
      const d = document.getElementById("sim-fs-results");
      if (d) d.hidden = true;
    };
    if (closeBtn) closeBtn.addEventListener("click", hideFsDrawer);
    if (dismissBtn) dismissBtn.addEventListener("click", hideFsDrawer);
    if (fullBtn) {
      fullBtn.addEventListener("click", async () => {
        hideFsDrawer();
        await exitSimFullscreen();
        const panel = document.getElementById("sim-results");
        if (panel) {
          panel.hidden = false;
          setTimeout(() => panel.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" }), 120);
        }
      });
    }
  }

  const tooltip = document.getElementById("svg-tooltip");
  const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const activeCountFrames = new WeakMap();

  // ---------------- Light / Dark Theme Controller ----------------
  function initTheme() {
    const select = document.getElementById("theme-select");
    const rootEl = document.documentElement;
    let current = rootEl.getAttribute("data-theme") === "dark" ? "dark" : "light";
    try {
      const saved = localStorage.getItem("kisanmitra-theme");
      if (saved === "light" || saved === "dark") current = saved;
    } catch (_e) { /* ignore storage restrictions */ }

    rootEl.setAttribute("data-theme", current);
    if (select) {
      select.value = current;
      select.addEventListener("change", () => {
        const next = select.value === "dark" ? "dark" : "light";
        rootEl.classList.add("theme-transition");
        rootEl.setAttribute("data-theme", next);
        try {
          localStorage.setItem("kisanmitra-theme", next);
        } catch (_e) { /* ignore */ }
        if (state.sim3d) state.sim3d.setTheme(next);
        setTimeout(() => rootEl.classList.remove("theme-transition"), 240);
      });
    }
  }

  // ---------------- 60fps Cursor-Reactive Gemini Background ----------------
  function initGeminiBackground() {
    const orb1 = document.getElementById("orb-1"); // Blue (#4285F4) — primary follower
    const orb2 = document.getElementById("orb-2"); // Violet (#8B5CF6) — trailing follower
    const orb3 = document.getElementById("orb-3"); // Pink (#EC4899) — counter-parallax
    const orb4 = document.getElementById("orb-4"); // Cyan (#06B6D4) — ambient drift + offset
    if (!orb1 || !orb2 || !orb3 || !orb4) return;

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    const placeOrb = (el, x, y, size) => {
      el.style.transform = `translate3d(${(x - size * 0.5).toFixed(1)}px, ${(y - size * 0.5).toFixed(1)}px, 0)`;
    };

    // Respect reduced motion with crisp static quadrant positions
    if (prefersReducedMotion) {
      placeOrb(orb1, vw * 0.22, vh * 0.24, 540);
      placeOrb(orb2, vw * 0.78, vh * 0.26, 520);
      placeOrb(orb3, vw * 0.76, vh * 0.78, 480);
      placeOrb(orb4, vw * 0.26, vh * 0.78, 460);
      window.addEventListener("resize", () => {
        vw = window.innerWidth;
        vh = window.innerHeight;
        placeOrb(orb1, vw * 0.22, vh * 0.24, 540);
        placeOrb(orb2, vw * 0.78, vh * 0.26, 520);
        placeOrb(orb3, vw * 0.76, vh * 0.78, 480);
        placeOrb(orb4, vw * 0.26, vh * 0.78, 460);
      }, { passive: true });
      return;
    }

    let hasPointer = false;
    let targetX = vw * 0.5;
    let targetY = vh * 0.42;

    const p1 = { x: vw * 0.30, y: vh * 0.30 };
    const p2 = { x: vw * 0.65, y: vh * 0.34 };
    const p3 = { x: vw * 0.72, y: vh * 0.70 };
    const p4 = { x: vw * 0.28, y: vh * 0.72 };

    window.addEventListener("pointermove", (e) => {
      hasPointer = true;
      targetX = e.clientX;
      targetY = e.clientY;
    }, { passive: true });

    window.addEventListener("resize", () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
    }, { passive: true });

    const lerp = (a, b, f) => a + (b - a) * f;
    const t0 = performance.now();

    function frame(now) {
      const t = (now - t0) * 0.001;
      const cx = vw * 0.5;
      const cy = vh * 0.5;

      // Gentle idle figure-8 motion before first mouse movement
      const aimX = hasPointer ? targetX : cx + Math.sin(t * 0.5) * vw * 0.20;
      const aimY = hasPointer ? targetY : cy + Math.sin(t * 1.0) * vh * 0.16;

      // Primary & secondary followers
      p1.x = lerp(p1.x, aimX, 0.09);
      p1.y = lerp(p1.y, aimY, 0.09);

      p2.x = lerp(p2.x, aimX + 68, 0.045);
      p2.y = lerp(p2.y, aimY + 42, 0.045);

      // Counter-parallax pink orb
      const oppX = vw - aimX;
      const oppY = vh - aimY;
      p3.x = lerp(p3.x, oppX, 0.052);
      p3.y = lerp(p3.y, oppY, 0.052);

      // Ambient drift cyan orb with subtle cursor offset
      const driftX = cx + Math.cos(t * 0.36) * vw * 0.28 + (aimX - cx) * 0.18;
      const driftY = cy + Math.sin(t * 0.44) * vh * 0.24 + (aimY - cy) * 0.18;
      p4.x = lerp(p4.x, driftX, 0.036);
      p4.y = lerp(p4.y, driftY, 0.036);

      placeOrb(orb1, p1.x, p1.y, 540);
      placeOrb(orb2, p2.x, p2.y, 520);
      placeOrb(orb3, p3.x, p3.y, 480);
      placeOrb(orb4, p4.x, p4.y, 460);

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ---------------- Farmers Day Intro Splash (Plays Every Load/Reload) ----------------
  function initFarmersDaySplash() {
    const splash = document.getElementById("farmers-day-splash");
    if (!splash) return;

    let dismissed = false;
    let holdTimer = null;

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      if (holdTimer) clearTimeout(holdTimer);
      splash.classList.add("is-leaving");
      document.removeEventListener("keydown", onEsc);
      const removeDelay = prefersReducedMotion ? 260 : 620;
      setTimeout(() => {
        if (splash.parentNode) splash.remove();
      }, removeDelay);
    }

    function onEsc(e) {
      if (e.key === "Escape") dismiss();
    }

    splash.addEventListener("click", dismiss);
    document.addEventListener("keydown", onEsc);

    const holdMs = prefersReducedMotion ? 600 : 2100;
    holdTimer = setTimeout(dismiss, holdMs);
  }

  // ---------------- Rolling Number Count-Up ----------------
  function animateNumber(el, target, durationMs, formatter) {
    if (!el || target === null || target === undefined || Number.isNaN(Number(target))) return;
    const prevRaf = activeCountFrames.get(el);
    if (prevRaf) cancelAnimationFrame(prevRaf);

    const to = Number(target);
    if (prefersReducedMotion || durationMs <= 0) {
      el.textContent = formatter(to);
      return;
    }

    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = formatter(to * eased);
      if (t < 1) {
        activeCountFrames.set(el, requestAnimationFrame(tick));
      } else {
        el.textContent = formatter(to);
        activeCountFrames.delete(el);
      }
    }
    activeCountFrames.set(el, requestAnimationFrame(tick));
  }

  // ---------------- Sliding Tab Indicator ----------------
  function moveTabIndicator(activeBtn) {
    const nav = document.querySelector(".tab-nav");
    const indicator = nav ? nav.querySelector(".tab-indicator") : null;
    if (!nav || !indicator || !activeBtn) return;
    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  }

  // ---------------- Utility Helpers ----------------
  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNum(val, decimals = 2) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
    return Number(val).toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function titleCase(s) {
    return String(s || "").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function pillClass(sev) {
    if (sev === "HIGH_OOD") return "pill-ood";
    if (sev === "CAUTION") return "pill-caution";
    return "pill-normal";
  }

  function showTooltip(evt, htmlContent) {
    tooltip.innerHTML = htmlContent;
    tooltip.hidden = false;
    const pad = 12;
    const rect = tooltip.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    if (x + rect.width > window.innerWidth - 10) x = evt.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = evt.clientY - rect.height - pad;
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  function hideTooltip() {
    tooltip.hidden = true;
  }

  async function apiGet(url) {
    const res = await fetch(url);
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`HTTP ${res.status}: ${txt}`);
    }
    return res.json();
  }

  async function apiPostJson(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`HTTP ${res.status}: ${txt}`);
    }
    return res.json();
  }

  // ---------------- Tab Navigation ----------------
  function initTabs() {
    const buttons = document.querySelectorAll(".tab-btn");
    const initialActive = document.querySelector(".tab-btn.active");
    if (initialActive) {
      requestAnimationFrame(() => moveTabIndicator(initialActive));
    }
    window.addEventListener("resize", () => {
      const cur = document.querySelector(".tab-btn.active");
      if (cur) moveTabIndicator(cur);
    });

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        buttons.forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-selected", String(isAct));
        });
        moveTabIndicator(btn);
        document.querySelectorAll(".tab-panel").forEach((p) => {
          p.classList.toggle("active", p.id === `tab-${target}`);
        });

        if (target === "simulation") {
          ensureSim3DInitialized();
        }
        if (target === "whatif") {
          updateWhatIfContext();
          if (!state.whatifLoaded) runWhatIfSweep();
        }
        if (target === "batch" && !state.batchLoaded) {
          runDefaultBatch();
        }
      });
    });
  }

  // ---------------- Form Management ----------------
  function populateSelect(el, options, selected) {
    el.innerHTML = options.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
    if (selected && options.includes(selected)) {
      el.value = selected;
    }
  }

  function ensureOption(el, val) {
    const exists = Array.from(el.options).some((o) => o.value === val);
    if (!exists && val) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = `${val} (unseen)`;
      opt.dataset.temp = "true";
      el.appendChild(opt);
    }
    el.value = val;
  }

  function clearTempOptions(el) {
    Array.from(el.options).forEach((o) => {
      if (o.dataset.temp === "true") o.remove();
    });
  }

  function setFormValues(inputs) {
    const catKeys = ["State", "Crop", "Season"];
    catKeys.forEach((k) => {
      const el = document.getElementById(`inp-${k}`);
      clearTempOptions(el);
      ensureOption(el, inputs[k]);
    });

    const numKeys = [
      "Crop_Year", "Area", "Annual_Rainfall", "Fertilizer_per_ha", "Pesticide_per_ha",
      "N", "P", "K", "ph", "temperature", "humidity", "rainfall",
    ];
    numKeys.forEach((k) => {
      const el = document.getElementById(`inp-${k}`);
      if (el && inputs[k] !== undefined && inputs[k] !== null) {
        el.value = inputs[k];
      }
    });
  }

  function collectFormInputs() {
    const num = (id) => {
      const v = parseFloat(document.getElementById(id).value);
      return Number.isFinite(v) ? v : null;
    };
    return {
      Farm_ID: state.activePresetId ? state.activePresetId.toUpperCase() : "INTERACTIVE_FARM",
      State: document.getElementById("inp-State").value,
      Crop: document.getElementById("inp-Crop").value,
      Season: document.getElementById("inp-Season").value,
      Crop_Year: num("inp-Crop_Year") ?? 2016,
      Area: num("inp-Area") ?? 1200,
      Annual_Rainfall: num("inp-Annual_Rainfall") ?? 1260,
      Fertilizer_per_ha: num("inp-Fertilizer_per_ha") ?? 153.25,
      Pesticide_per_ha: num("inp-Pesticide_per_ha") ?? 0.35,
      N: num("inp-N") ?? 86,
      P: num("inp-P") ?? 46,
      K: num("inp-K") ?? 41,
      ph: num("inp-ph") ?? 6.4,
      temperature: num("inp-temperature") ?? 23.8,
      humidity: num("inp-humidity") ?? 82,
      rainfall: num("inp-rainfall") ?? 198,
      lang: getLang(),
    };
  }

  function renderPresets(presets) {
    const wrap = document.getElementById("preset-buttons");
    const hints = {
      karnataka_rice: tr("adv.preset_hint.normal"),
      coconut_unit_check: tr("adv.preset_hint.nuts"),
      extreme_ood: tr("adv.preset_hint.ood"),
    };
    wrap.innerHTML = presets
      .map(
        (p) => `
        <button type="button" class="preset-btn${state.activePresetId === p.id ? " active" : ""}" data-preset="${esc(p.id)}" title="${esc(p.description)}">
          <span>${esc(tr(`adv.preset.${p.id}`) || p.label)}</span>
          <span class="preset-hint">${esc(hints[p.id] || "")}</span>
        </button>`
      )
      .join("");

    wrap.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.preset;
        const found = presets.find((p) => p.id === pid);
        if (!found) return;
        state.activePresetId = pid;
        setActivePresetButton(pid);
        btn.classList.remove("preset-pop");
        void btn.offsetWidth;
        btn.classList.add("preset-pop");
        setFormValues(found.inputs);
        runPrediction({ animateLeaf: true, sourceEl: btn });
      });
    });
  }

  function setActivePresetButton(pid) {
    document.querySelectorAll(".preset-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === pid);
    });
  }

  // ---------------- Inline SVG Charts (Reusable for Advisory & Simulation) ----------------
  function renderTop3ChartInto(container, m2) {
    if (!container) return;
    if (!m2 || !m2.ok || !m2.top_3 || !m2.top_3.length) {
      container.innerHTML = `<div class="muted-sm">Member 2 probabilities unavailable.</div>`;
      return;
    }

    const items = m2.top_3;
    const W = 460;
    const H = 205;
    const padL = 112;
    const padR = 62;
    const padT = 18;
    const barH = 34;
    const gap = 22;
    const maxW = W - padL - padR;

    const bars = items
      .map((item, idx) => {
        const pct = item.prob * 100;
        const y = padT + idx * (barH + gap);
        const bw = Math.max(2, (Math.min(100, pct) / 100) * maxW);
        const fill = idx === 0 ? "var(--chart-bar-primary)" : idx === 1 ? "var(--chart-bar-mid)" : "var(--chart-bar-low)";
        const tip = `<strong>${esc(titleCase(item.crop))}</strong><br/>Probability: ${pct.toFixed(2)}%`;
        return `
          <g class="svg-hover" data-tip="${esc(tip)}">
            <text x="${padL - 10}" y="${y + barH / 2 + 4}" text-anchor="end" font-size="12.5" font-weight="${idx === 0 ? 700 : 500}" fill="var(--text-primary)">${esc(titleCase(item.crop))}</text>
            <rect x="${padL}" y="${y}" width="${maxW}" height="${barH}" rx="6" fill="var(--chart-track)" />
            <rect class="bar-anim" x="${padL}" y="${y}" width="${bw.toFixed(1)}" height="${barH}" rx="6" fill="${fill}" style="animation-delay:${idx * 65}ms" />
            <text x="${padL + bw + 8}" y="${y + barH / 2 + 4}" font-size="12" font-weight="700" fill="${idx === 0 ? "var(--chart-label-strong)" : "var(--text-secondary)"}" style="font-variant-numeric:tabular-nums">${pct.toFixed(1)}%</text>
          </g>`;
      })
      .join("");

    // X-axis ticks
    const ticks = [0, 25, 50, 75, 100]
      .map((t) => {
        const x = padL + (t / 100) * maxW;
        return `
          <line x1="${x}" y1="${padT - 4}" x2="${x}" y2="${H - 28}" stroke="var(--chart-grid)" stroke-width="1" stroke-dasharray="${t === 0 ? "" : "3,3"}" />
          <text x="${x}" y="${H - 12}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${t}%</text>`;
      })
      .join("");

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Top 3 crop probabilities">${ticks}${bars}</svg>`;
    bindSvgTooltips(container);
  }

  function renderTop3Chart(m2) {
    renderTop3ChartInto(document.getElementById("chart-top3"), m2);
  }

  function renderPeerChartInto(container, peerComp) {
    if (!container) return;
    if (!peerComp || !peerComp.length) {
      container.innerHTML = `<div class="muted-sm">Cluster peer profile unavailable.</div>`;
      return;
    }

    const W = 490;
    const rowH = 26;
    const gap = 6;
    const padT = 14;
    const padB = 28;
    const padL = 104;
    const padR = 54;
    const H = padT + padB + peerComp.length * (rowH + gap);
    const maxPct = 200; // cap bar visual at 200%
    const plotW = W - padL - padR;
    const baselineX = padL + (100 / maxPct) * plotW;

    const grid = [0, 50, 100, 150, 200]
      .map((t) => {
        const x = padL + (t / maxPct) * plotW;
        const isBase = t === 100;
        return `
          <line x1="${x}" y1="${padT - 2}" x2="${x}" y2="${H - padB}" stroke="${isBase ? "var(--chart-baseline)" : "var(--chart-grid)"}" stroke-width="${isBase ? 1.6 : 1}" stroke-dasharray="${isBase ? "4,3" : "2,3"}" />
          <text x="${x}" y="${H - 10}" text-anchor="middle" font-size="10.2" font-weight="${isBase ? 700 : 400}" fill="${isBase ? "var(--chart-label-strong)" : "var(--text-muted)"}">${t}%</text>`;
      })
      .join("");

    const rows = peerComp
      .map((d, idx) => {
        const y = padT + idx * (rowH + gap);
        const clamped = Math.max(0, Math.min(maxPct, d.pct_of_peer));
        const bw = Math.max(2, (clamped / maxPct) * plotW);
        const fill = d.is_major_deviation ? "var(--chart-peer-dev)" : "var(--chart-peer-ok)";
        const tip = `<strong>${esc(d.label)}</strong><br/>Farm: ${esc(d.farm_value)} ${esc(d.unit)}<br/>Cluster Mean: ${esc(d.peer_mean)} ${esc(d.unit)}<br/>Ratio: ${d.pct_of_peer.toFixed(1)}%`;
        const shortName = d.label.replace(" (N)", "").replace(" (P)", "").replace(" (K)", "").replace("Seasonal ", "");
        return `
          <g class="svg-hover" data-tip="${esc(tip)}">
            <text x="${padL - 8}" y="${y + rowH / 2 + 4}" text-anchor="end" font-size="11.2" fill="var(--text-secondary)">${esc(shortName)}</text>
            <rect x="${padL}" y="${y + 4}" width="${plotW}" height="${rowH - 8}" rx="4" fill="var(--chart-track)" />
            <rect class="bar-anim" x="${padL}" y="${y + 4}" width="${bw.toFixed(1)}" height="${rowH - 8}" rx="4" fill="${fill}" fill-opacity="0.92" style="animation-delay:${idx * 45}ms" />
            <text x="${padL + plotW + 8}" y="${y + rowH / 2 + 4}" font-size="10.8" font-weight="600" fill="${d.is_major_deviation ? "var(--chart-peer-dev-text)" : "var(--text-secondary)"}" style="font-variant-numeric:tabular-nums">${d.pct_of_peer.toFixed(0)}%</text>
          </g>`;
      })
      .join("");

    const baseLineTop = `<line x1="${baselineX}" y1="${padT - 2}" x2="${baselineX}" y2="${H - padB}" stroke="var(--chart-baseline)" stroke-width="1.5" stroke-dasharray="4,3" pointer-events="none" />`;
    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Farm vs cluster peer average">${grid}${rows}${baseLineTop}</svg>`;
    bindSvgTooltips(container);
  }

  function renderPeerChart(peerComp) {
    renderPeerChartInto(document.getElementById("chart-peer"), peerComp);
  }

  function renderWhatIfChart(data) {
    const container = document.getElementById("chart-whatif");
    const pts = (data.points || []).filter((p) => p.predicted_yield !== null);
    if (!pts.length) {
      container.innerHTML = `<div class="muted-sm">No valid yield points returned.</div>`;
      return;
    }

    const W = 920;
    const H = 310;
    const padL = 68;
    const padR = 26;
    const padT = 22;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xs = pts.map((p) => p.value);
    const ys = pts.map((p) => p.predicted_yield);
    const xMin = Math.min(...xs);
    const xMax = Math.max(...xs);
    const yMinRaw = Math.min(...ys);
    const yMaxRaw = Math.max(...ys);
    const ySpan = Math.max(yMaxRaw - yMinRaw, yMaxRaw * 0.15, 0.2);
    const yLo = Math.max(0, yMinRaw - ySpan * 0.18);
    const yHi = yMaxRaw + ySpan * 0.18;

    const sx = (v) => padL + ((v - xMin) / Math.max(xMax - xMin, 1e-6)) * plotW;
    const sy = (v) => padT + plotH - ((v - yLo) / Math.max(yHi - yLo, 1e-6)) * plotH;

    // Horizontal gridlines
    const yTicks = 5;
    let gridSvg = "";
    for (let i = 0; i <= yTicks; i++) {
      const val = yLo + ((yHi - yLo) * i) / yTicks;
      const y = sy(val);
      gridSvg += `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--chart-grid)" stroke-width="1" stroke-dasharray="${i === 0 ? "" : "3,3"}" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${fmtNum(val, val >= 100 ? 0 : 2)}</text>`;
    }

    // X ticks
    let xTicksSvg = "";
    const nXTicks = 6;
    for (let i = 0; i <= nXTicks; i++) {
      const val = xMin + ((xMax - xMin) * i) / nXTicks;
      const x = sx(val);
      xTicksSvg += `<text x="${x}" y="${H - 18}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${fmtNum(val, val >= 100 ? 0 : 1)}</text>`;
    }

    const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.value).toFixed(1)},${sy(p.predicted_yield).toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${sx(pts[pts.length - 1].value).toFixed(1)},${(padT + plotH).toFixed(1)} L${sx(pts[0].value).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    // Current value vertical marker
    let curLine = "";
    if (data.current_value !== null && data.current_value >= xMin && data.current_value <= xMax) {
      const cx = sx(data.current_value);
      curLine = `
        <line x1="${cx}" y1="${padT}" x2="${cx}" y2="${padT + plotH}" stroke="var(--chart-cur-line)" stroke-width="1.5" stroke-dasharray="4,3" />
        <text x="${cx + 5}" y="${padT + 12}" font-size="10.5" font-weight="700" fill="var(--chart-cur-text)">${esc(tr("wi.current", { val: data.current_value }))}</text>`;
    }

    const dots = pts
      .map((p, idx) => {
        const cx = sx(p.value);
        const cy = sy(p.predicted_yield);
        const tip = `<strong>${esc(data.label)}: ${esc(p.value)} ${esc(data.unit)}</strong><br/>Yield: ${fmtNum(p.predicted_yield, 2)} ${esc(p.yield_unit)}<br/>Crop: ${esc(titleCase(p.recommended_crop))} (${p.confidence ? (p.confidence * 100).toFixed(1) + "%" : "—"})<br/>Cluster: C${esc(p.cluster_id)} · ${esc(p.ood_severity)}`;
        return `<circle class="svg-hover whatif-dot-anim" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" fill="var(--chart-dot-fill)" stroke="var(--chart-dot-stroke)" stroke-width="1.8" data-tip="${esc(tip)}" style="cursor:pointer;animation-delay:${120 + idx * 24}ms" />`;
      })
      .join("");

    const xAxisLabel = `<text x="${padL + plotW / 2}" y="${H - 2}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-secondary)">${esc(data.label)} (${esc(data.unit)})</text>`;
    const yAxisLabel = `<text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-secondary)" transform="rotate(-90 16 ${padT + plotH / 2})">Yield (${esc(data.yield_unit)})</text>`;

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sensitivity sweep line chart">
        ${gridSvg}
        ${xTicksSvg}
        <path d="${areaPath}" fill="var(--chart-area-fill)" />
        <path id="whatif-line-path" d="${linePath}" fill="none" stroke="var(--chart-line-stroke)" stroke-width="2.4" stroke-linejoin="round" />
        ${curLine}
        ${dots}
        ${xAxisLabel}
        ${yAxisLabel}
      </svg>`;

    const lineEl = container.querySelector("#whatif-line-path");
    if (lineEl && !prefersReducedMotion && typeof lineEl.getTotalLength === "function") {
      const len = lineEl.getTotalLength();
      lineEl.style.strokeDasharray = `${len}`;
      lineEl.style.strokeDashoffset = `${len}`;
      lineEl.getBoundingClientRect();
      lineEl.style.transition = "stroke-dashoffset 660ms cubic-bezier(0.22, 1, 0.36, 1)";
      lineEl.style.strokeDashoffset = "0";
    }
    bindSvgTooltips(container);
  }

  function bindSvgTooltips(rootEl) {
    rootEl.querySelectorAll(".svg-hover").forEach((el) => {
      el.addEventListener("mousemove", (evt) => showTooltip(evt, el.getAttribute("data-tip") || ""));
      el.addEventListener("mouseleave", hideTooltip);
    });
  }

  // ---------------- Tab 1 Prediction Rendering (+ 3-Stage Sprouting Leaf Choreography) ----------------
  function setAdvisoryControlsDisabled(disabled) {
    const btn = document.getElementById("btn-run-predict");
    if (btn) btn.disabled = disabled;
    document.querySelectorAll(".preset-btn").forEach((b) => {
      b.disabled = disabled;
    });
  }

  function triggerLeafBurst(cx, cy) {
    const ring = document.getElementById("leaf-burst-ring");
    if (!ring) return;
    ring.style.left = `${cx}px`;
    ring.style.top = `${cy}px`;
    ring.hidden = false;
    ring.classList.remove("is-bursting");
    void ring.offsetWidth;
    ring.classList.add("is-bursting");
    setTimeout(() => {
      ring.classList.remove("is-bursting");
      ring.hidden = true;
    }, 360);
  }

  function placeLeafAt(loader, cx, cy, scaleX, scaleY, rotDeg, opacity, transition) {
    const hw = 103; // half of 206px leaf width
    const hh = 61;  // half of 122px leaf height
    loader.style.transition = transition || "none";
    loader.style.opacity = String(opacity);
    loader.style.transform = `translate3d(${(cx - hw).toFixed(1)}px, ${(cy - hh).toFixed(1)}px, 0) scale(${scaleX}, ${scaleY}) rotate(${rotDeg}deg)`;
  }

  async function runPrediction(opts) {
    const animateLeaf = Boolean(opts && opts.animateLeaf) && !prefersReducedMotion;
    const sourceEl = (opts && opts.sourceEl) || document.getElementById("btn-run-predict");
    const btn = document.getElementById("btn-run-predict");

    if (animateLeaf && state.isAdvisoryAnimating) return;

    // Fast silent path for initial bootstrap, language toggle, and reduced motion
    if (!animateLeaf) {
      btn.disabled = true;
      btn.textContent = tr("btn.running");
      try {
        const payload = collectFormInputs();
        const data = await apiPostJson("/api/predict", payload);
        state.lastPrediction = data;
        renderPrediction(data);
      } catch (err) {
        document.getElementById("ood-summary").textContent = `Prediction error: ${err.message}`;
      } finally {
        btn.disabled = false;
        btn.textContent = tr("btn.run_predict");
      }
      return;
    }

    // Animated 3-Stage Sprouting Leaf Choreography
    const loader = document.getElementById("advisory-leaf-loader");
    const shell = loader ? loader.querySelector(".leaf-motion-shell") : null;
    const statusText = document.getElementById("leaf-status-text");
    const resultsCanvas = document.getElementById("advisory-results-canvas");
    const resultsVeil = document.getElementById("advisory-results-veil");

    if (!loader || !shell || !statusText || !resultsCanvas) {
      return runPrediction({ animateLeaf: false });
    }

    state.isAdvisoryAnimating = true;
    setAdvisoryControlsDisabled(true);
    btn.textContent = tr("btn.running");

    const srcRect = sourceEl.getBoundingClientRect();
    const startX = Math.max(115, Math.min(window.innerWidth - 115, srcRect.left + srcRect.width * 0.5));
    const startY = Math.max(96, srcRect.top + 8);
    const floatY = Math.max(82, startY - 78);

    // Prepare payload and kick off API fetch immediately in parallel
    const payload = collectFormInputs();
    const fetchPromise = apiPostJson("/api/predict", payload);
    const t0 = performance.now();

    try {
      // Stage 1 — Sprout Out of the Button (~280ms)
      statusText.textContent = tr("leaf.analyzing");
      shell.classList.remove("is-swaying");
      triggerLeafBurst(startX, startY);
      loader.hidden = false;
      placeLeafAt(loader, startX, startY, 0.15, 0.15, -22, 0, "none");
      void loader.offsetWidth;
      placeLeafAt(loader, startX, floatY, 1.06, 1.06, -4, 1, "transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 220ms ease-out");
      await sleep(280);

      // Stage 2 — Live Loading Status on the Leaf (~650ms minimum dwell)
      shell.classList.add("is-swaying");
      const data = await fetchPromise;
      state.lastPrediction = data;
      statusText.textContent = tr("leaf.pillars");
      const elapsed = performance.now() - t0;
      const remain = Math.max(190, 650 - elapsed);
      await sleep(remain);

      // Stage 3a — Pull Back Recoil (~160ms)
      shell.classList.remove("is-swaying");
      placeLeafAt(loader, startX, floatY + 30, 0.84, 0.84, 6, 1, "transform 160ms cubic-bezier(0.4, 0, 0.2, 1)");
      await sleep(160);

      // On narrow viewports where results sit below the form, bring results into view first
      let resRect = resultsCanvas.getBoundingClientRect();
      if (resRect.top > window.innerHeight * 0.72) {
        resultsCanvas.scrollIntoView({ behavior: "smooth", block: "start" });
        await sleep(240);
        resRect = resultsCanvas.getBoundingClientRect();
      }

      // Stage 3b — Glide & Expand into the Results Workspace (~280ms)
      const targetX = resRect.left + resRect.width * 0.5;
      const targetY = Math.max(120, Math.min(window.innerHeight - 120, resRect.top + Math.min(resRect.height * 0.42, 260)));

      renderPrediction(data);
      resultsCanvas.classList.remove("is-leaf-revealing");
      void resultsCanvas.offsetWidth;
      resultsCanvas.classList.add("is-leaf-revealing");
      if (resultsVeil) {
        resultsVeil.classList.remove("is-flashing");
        void resultsVeil.offsetWidth;
        resultsVeil.classList.add("is-flashing");
      }
      placeLeafAt(loader, targetX, targetY, 2.6, 2.2, 0, 0, "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out");
      await sleep(300);

      // Clear animation classes so no permanent stacking context wraps tooltips
      resultsCanvas.classList.remove("is-leaf-revealing");
      if (resultsVeil) resultsVeil.classList.remove("is-flashing");
    } catch (err) {
      // Graceful retraction on error
      shell.classList.remove("is-swaying");
      placeLeafAt(loader, startX, startY, 0.15, 0.15, -18, 0, "transform 200ms ease-in, opacity 180ms ease-in");
      await sleep(210);
      document.getElementById("ood-summary").textContent = `Prediction error: ${err.message}`;
    } finally {
      shell.classList.remove("is-swaying");
      loader.style.transition = "none";
      loader.style.transform = "";
      loader.style.opacity = "";
      loader.hidden = true;
      setAdvisoryControlsDisabled(false);
      btn.textContent = tr("btn.run_predict");
      state.isAdvisoryAnimating = false;
    }
  }

  function renderPrediction(data) {
    const sev = data.ood_severity || "NORMAL";
    const strip = document.getElementById("ood-strip");
    strip.className = `card ood-strip ${sev.toLowerCase()}`;
    if (sev === "HIGH_OOD") {
      void strip.offsetWidth;
      strip.classList.add("ood-shake");
    }

    // Staggered spring entrance on the 3 KPI cards
    document.querySelectorAll("#tab-advisory .kpi-card").forEach((card) => {
      card.classList.remove("is-entering");
      void card.offsetWidth;
      card.classList.add("is-entering");
    });

    const badge = document.getElementById("ood-badge");
    badge.textContent = sev;
    badge.className = `pill ${pillClass(sev)}`;

    const flagCount = (data.ood_flags || []).length;
    const warnCount = (data.warnings || []).length;
    let summaryText = tr("ood.normal_summary");
    if (sev === "HIGH_OOD") {
      summaryText = tr("ood.high_summary", { n: flagCount });
    } else if (sev === "CAUTION") {
      summaryText = tr("ood.caution_summary", { n: warnCount });
    }
    document.getElementById("ood-summary").textContent = summaryText;
    document.getElementById("latency-badge").textContent = `${data.latency_ms} ms`;

    const allItems = [...(data.ood_flags || []), ...(data.warnings || [])];
    const toggleBtn = document.getElementById("btn-toggle-flags");
    const drawer = document.getElementById("ood-drawer");
    const listEl = document.getElementById("ood-flag-list");
    if (allItems.length) {
      toggleBtn.hidden = false;
      listEl.innerHTML = allItems.map((x) => `<li>${esc(x)}</li>`).join("");
      drawer.hidden = sev !== "HIGH_OOD";
      toggleBtn.textContent = drawer.hidden ? tr("btn.view_details_n", { n: allItems.length }) : tr("btn.hide_details");
    } else {
      toggleBtn.hidden = true;
      drawer.hidden = true;
    }

    // M1 KPI (with rolling number count-up)
    const m1 = data.m1 || {};
    const yieldEl = document.getElementById("kpi-yield");
    if (m1.ok) {
      const dec = m1.predicted_yield >= 100 ? 0 : 2;
      animateNumber(yieldEl, m1.predicted_yield, 460, (v) => fmtNum(v, dec));
    } else {
      yieldEl.textContent = "N/A";
    }
    document.getElementById("kpi-yield-unit").textContent = m1.ok ? m1.unit : "";
    document.getElementById("kpi-yield-range").textContent = m1.ok && m1.expected_range
      ? tr("kpi.range_short", {
          lo: fmtNum(m1.expected_range[0], m1.predicted_yield >= 100 ? 0 : 2),
          hi: fmtNum(m1.expected_range[1], m1.predicted_yield >= 100 ? 0 : 2),
          unit: m1.unit,
        })
      : (m1.error || "Unavailable");
    document.getElementById("kpi-yield-model").textContent = m1.ok
      ? `${m1.model_name}${m1.crop_peer_median != null ? ` · ${tr("kpi.median", { val: fmtNum(m1.crop_peer_median, 2) })}` : ""}`
      : "";

    // M2 KPI (with rolling confidence count-up)
    const m2 = data.m2 || {};
    document.getElementById("kpi-crop").textContent = m2.ok ? titleCase(m2.recommended_crop) : "N/A";
    const confEl = document.getElementById("kpi-crop-conf");
    if (m2.ok) {
      animateNumber(confEl, m2.confidence * 100, 440, (v) => tr("kpi.top_conf", { val: v.toFixed(1) }));
    } else {
      confEl.textContent = m2.error || "";
    }
    const runner = m2.ok && m2.top_3 && m2.top_3[1] ? `${titleCase(m2.top_3[1].crop)} (${(m2.top_3[1].prob * 100).toFixed(1)}%)` : "—";
    document.getElementById("kpi-crop-runner").textContent = tr("kpi.runner_up", { val: runner });

    const matchPill = document.getElementById("match-pill");
    if (m2.ok) {
      if (m2.planned_crop_match) {
        matchPill.textContent = tr("match.yes");
        matchPill.className = "pill pill-normal";
      } else {
        matchPill.textContent = tr("match.no");
        matchPill.className = "pill pill-caution";
      }
    }

    // M3 KPI
    const m3 = data.m3 || {};
    document.getElementById("kpi-cluster-name").textContent = m3.ok ? m3.cluster_name : "N/A";
    document.getElementById("kpi-cluster-share").textContent = m3.ok && m3.share_pct != null
      ? tr("kpi.share", { pct: m3.share_pct.toFixed(1), size: m3.size })
      : "";
    document.getElementById("kpi-cluster-peer").textContent = m3.ok && m3.peer_avg_yield_tonnes_ha != null
      ? tr("kpi.peer_avg", { val: fmtNum(m3.peer_avg_yield_tonnes_ha, 2) })
      : tr("kpi.peer_unmapped");

    // SVG Charts
    renderTop3Chart(m2);
    renderPeerChart(data.peer_comparison || []);

    // Synthesized Guidance
    const adv = data.advisory || {};
    document.getElementById("guidance-summary").textContent = adv.summary || "";
    const riskBadge = document.getElementById("risk-badge");
    riskBadge.textContent = adv.risk_badge || "LOW RISK";
    const riskCls = adv.risk_key === "HIGH" || adv.risk_key === "OOD_CAUTION"
      ? "pill-ood"
      : adv.risk_key === "MODERATE"
      ? "pill-caution"
      : "pill-normal";
    riskBadge.className = `pill ${riskCls}`;
    riskBadge.style.background = "";
    riskBadge.style.color = "";
    riskBadge.style.borderColor = "";

    document.getElementById("guidance-list").innerHTML = (adv.actions || [])
      .map((a) => `<li>${esc(a)}</li>`)
      .join("");
  }

  async function downloadHtmlReport() {
    const btn = document.getElementById("btn-download-html");
    btn.disabled = true;
    btn.textContent = tr("btn.generating");
    try {
      const payload = collectFormInputs();
      const res = await fetch("/api/report/html", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "kisanmitra_advisory_report.html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`Report download failed: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = tr("btn.download_html");
    }
  }

  // ---------------- Tab 2 What-If Explorer ----------------
  function updateWhatIfContext() {
    const inp = collectFormInputs();
    document.getElementById("whatif-active-farm").innerHTML = `
      <strong>${esc(tr("wi.active_farm"))}</strong> ${esc(inp.State)} · ${esc(inp.Crop)} (${esc(inp.Season)}, ${esc(inp.Crop_Year)}) ·
      ${esc(tr("field.area"))} ${fmtNum(inp.Area, 0)} · NPK ${esc(inp.N)}/${esc(inp.P)}/${esc(inp.K)} · pH ${esc(inp.ph)} ·
      ${esc(tr("sim.chip.temp"))} ${esc(inp.temperature)} C · ${esc(tr("field.humidity"))} ${esc(inp.humidity)}% · ${esc(tr("field.rainfall"))} ${esc(inp.rainfall)}`;
  }

  async function runWhatIfSweep() {
    updateWhatIfContext();
    const btn = document.getElementById("btn-run-whatif");
    const feat = document.getElementById("whatif-feature").value;
    const nPts = parseInt(document.getElementById("whatif-points").value, 10) || 15;
    btn.disabled = true;
    btn.textContent = tr("wi.running");

    try {
      const data = await apiPostJson("/api/what-if", {
        inputs: collectFormInputs(),
        feature: feat,
        n_points: nPts,
      });
      state.whatifLoaded = true;
      state.lastWhatIf = data;
      document.getElementById("whatif-chart-title").textContent = tr("wi.chart_title_feat", { label: data.label });
      document.getElementById("whatif-bounds-pill").textContent = tr("wi.bounds", { lo: data.sweep_bounds[0], hi: data.sweep_bounds[1], unit: data.unit });
      document.getElementById("wi-col-feat").textContent = `${data.label} (${data.unit})`;

      const s = data.stats || {};
      const dec = s.max_yield >= 100 ? 0 : 2;
      document.getElementById("wi-minmax").textContent = s.min_yield != null ? `${fmtNum(s.min_yield, dec)} / ${fmtNum(s.max_yield, dec)} ${data.yield_unit}` : "—";
      document.getElementById("wi-spread").textContent = `${fmtNum(s.yield_spread, dec)} ${data.yield_unit}`;
      document.getElementById("wi-crop-shifts").textContent = String(s.crop_transitions ?? 0);
      document.getElementById("wi-cluster-shifts").textContent = String(s.cluster_transitions ?? 0);

      renderWhatIfChart(data);

      document.getElementById("whatif-tbody").innerHTML = (data.points || [])
        .map(
          (p, i) => `
          <tr>
            <td class="tabular">${i + 1}</td>
            <td class="tabular"><strong>${esc(p.value)}</strong> ${esc(data.unit)}</td>
            <td class="tabular">${fmtNum(p.predicted_yield, p.predicted_yield >= 100 ? 0 : 2)} ${esc(p.yield_unit)}</td>
            <td>${esc(titleCase(p.recommended_crop))}</td>
            <td class="tabular">${p.confidence != null ? (p.confidence * 100).toFixed(1) + "%" : "—"}</td>
            <td>C${esc(p.cluster_id)} · ${esc(p.cluster_name)}</td>
            <td><span class="pill ${pillClass(p.ood_severity)}">${esc(p.ood_severity)}</span></td>
          </tr>`
        )
        .join("");
    } catch (err) {
      document.getElementById("chart-whatif").innerHTML = `<div class="muted-sm">Sweep failed: ${esc(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Sensitivity Sweep";
    }
  }

  // ---------------- Tab 3 Unseen Batch Evaluation ----------------
  async function runDefaultBatch() {
    const btn = document.getElementById("btn-run-default-batch");
    btn.disabled = true;
    btn.textContent = "Evaluating…";
    try {
      const data = await apiGet("/api/batch/default");
      state.batchLoaded = true;
      state.batchData = data;
      renderBatch(data);
    } catch (err) {
      document.getElementById("batch-source-label").textContent = `Error: ${err.message}`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Held-Out 26-Farm Test Set";
    }
  }

  async function uploadBatchCsv(file) {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    document.getElementById("batch-source-label").textContent = `Evaluating ${file.name}…`;
    try {
      const res = await fetch("/api/batch/upload", { method: "POST", body: fd });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt}`);
      }
      const data = await res.json();
      state.batchLoaded = true;
      state.batchData = data;
      renderBatch(data);
    } catch (err) {
      alert(`CSV upload failed: ${err.message}`);
    }
  }

  function renderBatch(data) {
    const s = data.summary || {};
    document.getElementById("batch-total").textContent = String(s.total ?? 0);
    document.getElementById("batch-normal").textContent = String(s.normal ?? 0);
    document.getElementById("batch-caution").textContent = String(s.caution ?? 0);
    document.getElementById("batch-ood").textContent = String(s.high_ood ?? 0);
    document.getElementById("batch-source-label").textContent = data.source || "";
    document.getElementById("btn-download-batch-csv").disabled = !data.csv_text;

    const total = Math.max(s.total || 1, 1);
    document.getElementById("batch-ood-bars").innerHTML = (data.distributions?.ood || [])
      .map((d) => {
        const pct = (d.count / total) * 100;
        const cls = d.label.toLowerCase();
        return `
          <div class="dist-row">
            <strong>${esc(d.label)}</strong>
            <div class="dist-track"><div class="dist-fill ${cls}" style="width:${pct.toFixed(1)}%"></div></div>
            <span class="tabular" style="text-align:right">${d.count} (${pct.toFixed(0)}%)</span>
          </div>`;
      })
      .join("");

    const clList = data.distributions?.clusters || [];
    const maxCl = Math.max(...clList.map((c) => c.count), 1);
    document.getElementById("batch-cluster-bars").innerHTML = clList
      .map((c) => {
        const pct = (c.count / maxCl) * 100;
        return `
          <div class="dist-row">
            <strong>${esc(c.cluster)}</strong>
            <div class="dist-track"><div class="dist-fill" style="width:${pct.toFixed(1)}%"></div></div>
            <span class="tabular" style="text-align:right">${c.count}</span>
          </div>`;
      })
      .join("");

    filterBatchTable();
  }

  function filterBatchTable() {
    if (!state.batchData) return;
    const q = (document.getElementById("batch-search").value || "").trim().toLowerCase();
    const sev = document.getElementById("batch-severity-filter").value;

    const filtered = (state.batchData.rows || []).filter((r) => {
      if (sev !== "ALL" && r.OOD_Severity !== sev) return false;
      if (!q) return true;
      return `${r.Farm_ID} ${r.State} ${r.Planned_Crop} ${r.M2_Recommended_Crop} ${r.M3_Cluster_Name}`
        .toLowerCase()
        .includes(q);
    });

    document.getElementById("batch-tbody").innerHTML = filtered.length
      ? filtered
          .map(
            (r) => `
          <tr>
            <td class="tabular"><strong>${esc(r.Farm_ID)}</strong></td>
            <td>${esc(r.State)}</td>
            <td>${esc(r.Planned_Crop)}</td>
            <td class="tabular">${esc(r.Crop_Year)}</td>
            <td class="tabular">${r.M1_Predicted_Yield != null ? `${fmtNum(r.M1_Predicted_Yield, r.M1_Predicted_Yield >= 100 ? 0 : 2)} ${esc(r.M1_Unit)}` : "—"}</td>
            <td>${esc(titleCase(r.M2_Recommended_Crop))}</td>
            <td class="tabular">${r.M2_Confidence != null ? (r.M2_Confidence * 100).toFixed(1) + "%" : "—"}</td>
            <td>C${esc(r.M3_Cluster_ID)}</td>
            <td><span class="pill ${pillClass(r.OOD_Severity)}">${esc(r.OOD_Severity)}</span></td>
            <td class="muted-xs" style="max-width:260px">${esc(r.OOD_Summary)}</td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="10" style="text-align:center;color:var(--text-muted);padding:18px">${esc(tr("batch.empty"))}</td></tr>`;
  }

  function downloadBatchCsv() {
    if (!state.batchData || !state.batchData.csv_text) return;
    const blob = new Blob([state.batchData.csv_text], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kisanmitra_batch_predictions.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------------- Tab 4 Transparency & Ethics ----------------
  function renderTransparency(boot) {
    const m1 = boot.m1_metrics || {};
    const m1t = m1.test_metrics || {};
    const m2 = boot.m2_metrics || {};
    const m2t = m2.test_metrics || {};
    const m3 = boot.m3_metrics || {};
    const m3s = m3.selected_metrics || {};
    const m3e = m3.post_hoc_external_validation || {};

    document.getElementById("model-cards-grid").innerHTML = `
      <article class="card">
        <div class="kpi-eyebrow">${esc(tr("eth.m1_tag"))}</div>
        <h3>${esc(m1.selected_model || "Regression")}</h3>
        <dl class="metric-kv-list">
          <dt>Test R2 (log1p)</dt><dd>${fmtNum(m1t.r2_log1p, 4)}</dd>
          <dt>Test RMSLE</dt><dd>${fmtNum(m1t.rmsle, 4)}</dd>
          <dt>Non-Coconut MAE</dt><dd>${fmtNum(m1t.mae_non_coconut_tonnes, 3)} t/ha</dd>
          <dt>Raw R2 (all crops)</dt><dd>${fmtNum(m1t.r2_raw_all, 4)}</dd>
          <dt>Train / Test Rows</dt><dd>${esc(m1.n_train_rows)} / ${esc(m1.n_test_rows)}</dd>
        </dl>
        <div class="note-box"><strong>${esc(tr("eth.safeguards"))}</strong> ${esc(m1.split_strategy)}. Dropped leaky <code>Production</code> column. ${esc(m1.unit_note)}</div>
      </article>

      <article class="card">
        <div class="kpi-eyebrow">${esc(tr("eth.m2_tag"))}</div>
        <h3>${esc(m2.selected_model || "Classifier")}</h3>
        <dl class="metric-kv-list">
          <dt>Test Macro-F1</dt><dd>${fmtNum(m2t.macro_f1, 4)}</dd>
          <dt>Test Accuracy</dt><dd>${fmtNum(m2t.accuracy, 4)}</dd>
          <dt>Test Log-Loss</dt><dd>${fmtNum(m2t.log_loss, 4)}</dd>
          <dt>Crop Classes</dt><dd>${esc(m2.n_classes)}</dd>
          <dt>Train / Test Rows</dt><dd>${esc(m2.n_train_rows)} / ${esc(m2.n_test_rows)}</dd>
        </dl>
        <div class="note-box"><strong>${esc(tr("eth.caveat"))}</strong> ${esc(m2.dataset_cleanliness_note)}</div>
      </article>

      <article class="card">
        <div class="kpi-eyebrow">${esc(tr("eth.m3_tag"))}</div>
        <h3>${esc(m3.selected_model || "KMeans")} (K=${esc(m3.selected_k)})</h3>
        <dl class="metric-kv-list">
          <dt>Silhouette Score</dt><dd>${fmtNum(m3s.silhouette, 4)}</dd>
          <dt>Davies-Bouldin</dt><dd>${fmtNum(m3s.davies_bouldin, 4)}</dd>
          <dt>Calinski-Harabasz</dt><dd>${fmtNum(m3s.calinski_harabasz, 2)}</dd>
          <dt>Post-hoc NMI</dt><dd>${fmtNum(m3e.normalized_mutual_info, 4)}</dd>
          <dt>Label Used in Fit</dt><dd>${esc(tr("eth.label_excluded"))}</dd>
        </dl>
        <div class="note-box"><strong>${esc(tr("eth.why_km"))}</strong> ${esc(m3.dbscan_comparison?.deployment_note)}</div>
      </article>
    `;

    const profiles = Object.values(boot.cluster_profiles || {}).sort((a, b) => a.cluster_id - b.cluster_id);
    document.getElementById("clusters-tbody").innerHTML = profiles
      .map((c) => {
        const ct = c.centroid || {};
        const crops = (c.dominant_crops || []).slice(0, 3).map((d) => `${d.crop} (${d.share_pct}%)`).join(", ");
        return `
          <tr>
            <td class="tabular"><strong>C${esc(c.cluster_id)}</strong></td>
            <td><strong>${esc(c.name)}</strong></td>
            <td class="tabular">${esc(c.size)} (${esc(c.share_pct)}%)</td>
            <td class="tabular">${fmtNum(ct.N, 0)} / ${fmtNum(ct.P, 0)} / ${fmtNum(ct.K, 0)}</td>
            <td class="tabular">${fmtNum(ct.temperature, 1)} C · ${fmtNum(ct.humidity, 0)}% · pH ${fmtNum(ct.ph, 1)} · ${fmtNum(ct.rainfall, 0)} mm</td>
            <td>${esc(crops)}</td>
            <td class="tabular">${c.peer_avg_yield_tonnes_ha != null ? fmtNum(c.peer_avg_yield_tonnes_ha, 2) : "—"}</td>
          </tr>`;
      })
      .join("");

    document.getElementById("audit-tbody").innerHTML = (boot.dataset_audit_summary || [])
      .map((row) => {
        const cls = row.status.startsWith("Selected") ? "pill-normal" : row.status.startsWith("Rejected") ? "pill-ood" : "pill-caution";
        return `
          <tr>
            <td><code>${esc(row.file)}</code></td>
            <td class="tabular">${esc(row.shape)}</td>
            <td><span class="pill ${cls}">${esc(row.status)}</span></td>
            <td>${esc(row.reason)}</td>
          </tr>`;
      })
      .join("");

    document.getElementById("advisory-disclaimer").textContent = getDisclaimerText(boot);
    document.getElementById("ethics-disclaimer").textContent = getDisclaimerText(boot);
  }

  // ---------------- 3D Simulation Mode Controller ----------------
  function getActiveTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function openSimPopover(type) {
    const allIds = ["plant", "soil", "sun", "clouds"];
    state.simActivePopover = type || null;
    allIds.forEach((k) => {
      const pop = document.getElementById(`sim-popover-${k}`);
      if (pop) pop.hidden = k !== type;
    });
    document.querySelectorAll(".sim-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.simOpen === type);
    });
    if (type && state.sim3d) {
      state.sim3d.focusPart(type);
    }
  }

  function updateSimSummaryAnd3D() {
    const s = state.simInputs;
    if (!s) return;

    const temp = Number(s.temperature ?? 24);
    const bandEl = document.getElementById("sim-temp-band");
    if (bandEl) {
      if (temp < 20) {
        bandEl.textContent = tr("sim.pop.sun.cool", { val: temp.toFixed(1) });
        bandEl.className = "pill pill-neutral";
      } else if (temp <= 32) {
        bandEl.textContent = tr("sim.pop.sun.opt", { val: temp.toFixed(1) });
        bandEl.className = "pill pill-normal";
      } else {
        bandEl.textContent = tr("sim.pop.sun.heat", { val: temp.toFixed(1) });
        bandEl.className = "pill pill-ood";
      }
    }

    const rainNote = document.getElementById("sim-rain-note");
    if (rainNote) {
      rainNote.textContent = tr("sim.pop.clouds.note", { val: Math.round(Number(s.rainfall ?? 198)) });
    }

    const silLabel = window.KisanMitraCropModels3D
      ? window.KisanMitraCropModels3D.getCropSpec(s.Crop).silhouetteLabel
      : (window.KisanMitraSim3D && window.KisanMitraSim3D.getSilhouetteLabel
        ? window.KisanMitraSim3D.getSilhouetteLabel(s.Crop)
        : s.Crop);
    const archEl = document.getElementById("sim-archetype-label");
    if (archEl) archEl.textContent = silLabel;

    // Live weather status badge
    const weatherEl = document.getElementById("sim-weather-badge");
    if (weatherEl) {
      const r = Number(s.Annual_Rainfall ?? 1200);
      if (r >= 1800) {
        weatherEl.textContent = tr("sim.weather.storm");
        weatherEl.className = "pill sim-weather-badge storm";
      } else if (r >= 1200) {
        weatherEl.textContent = tr("sim.weather.heavy");
        weatherEl.className = "pill pill-caution sim-weather-badge";
      } else if (r >= 300) {
        weatherEl.textContent = tr("sim.weather.light");
        weatherEl.className = "pill pill-neutral sim-weather-badge";
      } else {
        weatherEl.textContent = Number(s.temperature ?? 24) > 32 ? tr("sim.weather.hot_sunny") : tr("sim.weather.sunny");
        weatherEl.className = "pill pill-normal sim-weather-badge";
      }
    }

    const strip = document.getElementById("sim-summary-strip");
    if (strip) {
      strip.innerHTML = `
        <span class="sim-chip">${esc(tr("sim.chip.crop"))}: <strong>${esc(s.Crop)}</strong></span>
        <span class="sim-chip">${esc(tr("sim.chip.state"))}: <strong>${esc(s.State)}</strong></span>
        <span class="sim-chip">${esc(tr("sim.chip.temp"))}: <strong>${fmtNum(s.temperature, 1)} C</strong></span>
        <span class="sim-chip">${esc(tr("sim.chip.rain"))}: <strong>${fmtNum(s.Annual_Rainfall, 0)} mm</strong></span>
        <span class="sim-chip">${esc(tr("sim.chip.season"))}: <strong>${esc(s.Season)}</strong></span>
      `;
    }

    if (state.sim3d) {
      state.sim3d.updateParams({
        crop: s.Crop,
        temperature: s.temperature,
        rainfall: s.Annual_Rainfall,
        theme: getActiveTheme(),
      });
    }
  }

  function syncSimFormFromState() {
    const s = state.simInputs;
    if (!s) return;
    document.getElementById("sim-plant-crop").value = s.Crop;
    document.getElementById("sim-soil-Crop").value = s.Crop;
    document.getElementById("sim-soil-State").value = s.State;
    document.getElementById("sim-soil-Crop_Year").value = s.Crop_Year;
    document.getElementById("sim-soil-Area").value = s.Area;
    document.getElementById("sim-soil-Fertilizer_per_ha").value = s.Fertilizer_per_ha;
    document.getElementById("sim-soil-Pesticide_per_ha").value = s.Pesticide_per_ha;
    document.getElementById("sim-soil-N").value = s.N;
    document.getElementById("sim-soil-P").value = s.P;
    document.getElementById("sim-soil-K").value = s.K;
    document.getElementById("sim-soil-ph").value = s.ph;

    document.getElementById("sim-sun-temp-range").value = Math.max(8, Math.min(46, s.temperature));
    document.getElementById("sim-sun-temperature").value = s.temperature;
    document.getElementById("sim-clouds-rain-range").value = Math.max(0, Math.min(3500, s.Annual_Rainfall));
    document.getElementById("sim-clouds-rainfall").value = s.Annual_Rainfall;
    document.getElementById("sim-clouds-Season").value = s.Season;
    document.getElementById("sim-clouds-hum-range").value = Math.max(10, Math.min(100, s.humidity));
    document.getElementById("sim-clouds-humidity").value = s.humidity;
    updateSimSummaryAnd3D();
  }

  function initSimulationControls(boot) {
    state.simInputs = Object.assign({}, boot.defaults, { Farm_ID: "SIM_3D_FARM" });

    populateSelect(document.getElementById("sim-plant-crop"), boot.dropdowns.Crop, state.simInputs.Crop);
    populateSelect(document.getElementById("sim-soil-Crop"), boot.dropdowns.Crop, state.simInputs.Crop);
    populateSelect(document.getElementById("sim-soil-State"), boot.dropdowns.State, state.simInputs.State);
    populateSelect(document.getElementById("sim-clouds-Season"), boot.dropdowns.Season, state.simInputs.Season);

    syncSimFormFromState();

    // Quick-select pills
    document.querySelectorAll(".sim-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const key = pill.dataset.simOpen;
        openSimPopover(state.simActivePopover === key ? null : key);
      });
    });

    // Close buttons & Escape key
    document.querySelectorAll("[data-sim-close]").forEach((b) => {
      b.addEventListener("click", () => openSimPopover(null));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.simActivePopover) openSimPopover(null);
    });

    document.getElementById("btn-sim-reset-cam").addEventListener("click", () => {
      if (state.sim3d) state.sim3d.resetCamera();
    });

    const audioBtn = document.getElementById("btn-sim-audio");
    if (audioBtn) {
      audioBtn.addEventListener("click", () => {
        const nextOn = audioBtn.getAttribute("aria-pressed") !== "true";
        audioBtn.setAttribute("aria-pressed", String(nextOn));
        audioBtn.classList.toggle("audio-on", nextOn);
        audioBtn.textContent = nextOn ? tr("sim.audio.on") : tr("sim.audio.off");
        if (state.sim3d && typeof state.sim3d.setAudioEnabled === "function") {
          state.sim3d.setAudioEnabled(nextOn);
        }
      });
    }

    // Two-way sync Planned Crop (Plant <-> Soil)
    const onCropChange = (val) => {
      state.simInputs.Crop = val;
      document.getElementById("sim-plant-crop").value = val;
      document.getElementById("sim-soil-Crop").value = val;
      updateSimSummaryAnd3D();
    };
    document.getElementById("sim-plant-crop").addEventListener("change", (e) => onCropChange(e.target.value));
    document.getElementById("sim-soil-Crop").addEventListener("change", (e) => onCropChange(e.target.value));

    // Soil fields
    document.getElementById("sim-soil-State").addEventListener("change", (e) => {
      state.simInputs.State = e.target.value;
      updateSimSummaryAnd3D();
    });
    ["Crop_Year", "Area", "Fertilizer_per_ha", "Pesticide_per_ha", "N", "P", "K", "ph"].forEach((k) => {
      document.getElementById(`sim-soil-${k}`).addEventListener("input", (e) => {
        const v = parseFloat(e.target.value);
        if (Number.isFinite(v)) {
          state.simInputs[k] = v;
          updateSimSummaryAnd3D();
        }
      });
    });

    // Sun temperature slider + numeric sync
    const syncTemp = (val) => {
      const v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      state.simInputs.temperature = v;
      document.getElementById("sim-sun-temp-range").value = Math.max(8, Math.min(46, v));
      document.getElementById("sim-sun-temperature").value = v;
      updateSimSummaryAnd3D();
    };
    document.getElementById("sim-sun-temp-range").addEventListener("input", (e) => syncTemp(e.target.value));
    document.getElementById("sim-sun-temperature").addEventListener("input", (e) => syncTemp(e.target.value));

    // Clouds rainfall slider + numeric sync (maps Annual_Rainfall -> seasonal soil rainfall smoothly)
    const syncRain = (val) => {
      const v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      state.simInputs.Annual_Rainfall = Math.max(0, v);
      // Map annual state rainfall (0..3500 mm) to seasonal soil rainfall (20..275 mm)
      const mapped = Math.max(20, Math.min(275, Math.round(v * 0.145)));
      state.simInputs.rainfall = mapped;
      document.getElementById("sim-clouds-rain-range").value = Math.max(0, Math.min(3500, v));
      document.getElementById("sim-clouds-rainfall").value = Math.max(0, v);
      updateSimSummaryAnd3D();
    };
    document.getElementById("sim-clouds-rain-range").addEventListener("input", (e) => syncRain(e.target.value));
    document.getElementById("sim-clouds-rainfall").addEventListener("input", (e) => syncRain(e.target.value));

    document.getElementById("sim-clouds-Season").addEventListener("change", (e) => {
      state.simInputs.Season = e.target.value;
      updateSimSummaryAnd3D();
    });

    const syncHum = (val) => {
      const v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      state.simInputs.humidity = v;
      document.getElementById("sim-clouds-hum-range").value = Math.max(10, Math.min(100, v));
      document.getElementById("sim-clouds-humidity").value = v;
      updateSimSummaryAnd3D();
    };
    document.getElementById("sim-clouds-hum-range").addEventListener("input", (e) => syncHum(e.target.value));
    document.getElementById("sim-clouds-humidity").addEventListener("input", (e) => syncHum(e.target.value));

    // OOD drawer toggle
    document.getElementById("btn-sim-toggle-flags").addEventListener("click", () => {
      const drawer = document.getElementById("sim-ood-drawer");
      const btn = document.getElementById("btn-sim-toggle-flags");
      drawer.hidden = !drawer.hidden;
      const n = document.querySelectorAll("#sim-ood-flag-list li").length;
      btn.textContent = drawer.hidden ? tr("btn.view_details_n", { n }) : tr("btn.hide_details");
    });

    // Calculate Now & Download HTML Report
    document.getElementById("btn-sim-calculate").addEventListener("click", () => runSimulationPredict());
    document.getElementById("btn-sim-download-html").addEventListener("click", async () => {
      const btn = document.getElementById("btn-sim-download-html");
      btn.disabled = true;
      btn.textContent = tr("btn.generating");
      try {
        const res = await fetch("/api/report/html", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.assign({}, state.simInputs, { lang: getLang() })),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "kisanmitra_simulation_report.html";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        alert(`Report download failed: ${err.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = tr("btn.download_html_full");
      }
    });

    document.getElementById("sim-disclaimer").textContent = getDisclaimerText(boot);
    initSimFullscreen();
  }

  function ensureSim3DInitialized() {
    if (state.sim3d || !window.KisanMitraSim3D) return;
    const wrap = document.getElementById("sim-canvas-wrap");
    const tip = document.getElementById("sim-hover-tip");
    if (!wrap || !state.simInputs) return;
    state.sim3d = window.KisanMitraSim3D.create({
      container: wrap,
      tooltipEl: tip,
      initialParams: {
        crop: state.simInputs.Crop,
        temperature: state.simInputs.temperature,
        rainfall: state.simInputs.Annual_Rainfall,
        theme: getActiveTheme(),
      },
      onSelect: (type) => openSimPopover(type),
    });
  }

  async function runSimulationPredict(opts) {
    const keepOverlayState = Boolean(opts && opts.keepOverlayState);
    const btn = document.getElementById("btn-sim-calculate");
    btn.disabled = true;
    btn.textContent = tr("sim.btn.calculating");
    try {
      const payload = Object.assign({}, state.simInputs, { lang: getLang() });
      const data = await apiPostJson("/api/predict", payload);
      state.simLastPrediction = data;
      if (!keepOverlayState && state.sim3d) state.sim3d.triggerGrowthPulse();
      renderSimulationResults(data, { skipScroll: keepOverlayState });
    } catch (err) {
      alert(`Simulation prediction failed: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = tr("sim.btn.calc");
    }
  }

  function renderSimulationResults(data, opts) {
    const skipScroll = Boolean(opts && opts.skipScroll);
    const panel = document.getElementById("sim-results");
    panel.hidden = false;

    const sev = data.ood_severity || "NORMAL";
    const strip = document.getElementById("sim-ood-strip");
    strip.className = `card ood-strip ${sev.toLowerCase()}`;
    if (sev === "HIGH_OOD") {
      void strip.offsetWidth;
      strip.classList.add("ood-shake");
    }

    const badge = document.getElementById("sim-ood-badge");
    badge.textContent = sev;
    badge.className = `pill ${pillClass(sev)}`;

    const flagCount = (data.ood_flags || []).length;
    const warnCount = (data.warnings || []).length;
    let summaryText = tr("ood.normal_summary");
    if (sev === "HIGH_OOD") {
      summaryText = tr("ood.high_summary", { n: flagCount });
    } else if (sev === "CAUTION") {
      summaryText = tr("ood.caution_summary", { n: warnCount });
    }
    document.getElementById("sim-ood-summary").textContent = summaryText;
    document.getElementById("sim-latency-badge").textContent = `${data.latency_ms} ms`;

    const allItems = [...(data.ood_flags || []), ...(data.warnings || [])];
    const toggleBtn = document.getElementById("btn-sim-toggle-flags");
    const drawer = document.getElementById("sim-ood-drawer");
    const listEl = document.getElementById("sim-ood-flag-list");
    if (allItems.length) {
      toggleBtn.hidden = false;
      listEl.innerHTML = allItems.map((x) => `<li>${esc(x)}</li>`).join("");
      drawer.hidden = sev !== "HIGH_OOD";
      toggleBtn.textContent = drawer.hidden ? tr("btn.view_details_n", { n: allItems.length }) : tr("btn.hide_details");
    } else {
      toggleBtn.hidden = true;
      drawer.hidden = true;
    }

    // Hero Recommended Crop Card + Local SVG Illustration
    const m2 = data.m2 || {};
    const recCrop = m2.ok ? String(m2.recommended_crop).toLowerCase() : "default";
    const imgSrc = `/static/assets/crops/${encodeURIComponent(recCrop)}.svg`;
    const imgEl = document.getElementById("sim-crop-img");
    imgEl.onerror = () => {
      imgEl.onerror = null;
      imgEl.src = "/static/assets/crops/default.svg";
    };
    imgEl.src = imgSrc;
    imgEl.alt = m2.ok ? `${titleCase(m2.recommended_crop)} botanical illustration` : "Crop illustration";

    document.getElementById("sim-rec-crop").textContent = m2.ok ? titleCase(m2.recommended_crop) : "Unavailable";
    const confEl = document.getElementById("sim-rec-conf");
    if (m2.ok) {
      animateNumber(confEl, m2.confidence * 100, 460, (v) => tr("kpi.sim_conf", { val: v.toFixed(1) }));
    } else {
      confEl.textContent = m2.error || "Unavailable";
    }

    const matchPill = document.getElementById("sim-match-pill");
    if (m2.ok) {
      matchPill.textContent = m2.planned_crop_match ? tr("match.yes") : tr("match.no_sim");
      matchPill.className = `pill ${m2.planned_crop_match ? "pill-normal" : "pill-caution"}`;
    }
    const runner = m2.ok && m2.top_3 && m2.top_3[1] ? `${titleCase(m2.top_3[1].crop)} (${(m2.top_3[1].prob * 100).toFixed(1)}%)` : "—";
    document.getElementById("sim-runner-pill").textContent = tr("kpi.runner_up", { val: runner });

    // M1 Predicted Yield KPI
    const m1 = data.m1 || {};
    const yieldEl = document.getElementById("sim-kpi-yield");
    if (m1.ok) {
      const dec = m1.predicted_yield >= 100 ? 0 : 2;
      animateNumber(yieldEl, m1.predicted_yield, 480, (v) => fmtNum(v, dec));
    } else {
      yieldEl.textContent = "N/A";
    }
    document.getElementById("sim-kpi-yield-unit").textContent = m1.ok ? m1.unit : "";
    document.getElementById("sim-kpi-yield-range").textContent = m1.ok && m1.expected_range
      ? tr("kpi.range_short", {
          lo: fmtNum(m1.expected_range[0], m1.predicted_yield >= 100 ? 0 : 2),
          hi: fmtNum(m1.expected_range[1], m1.predicted_yield >= 100 ? 0 : 2),
          unit: m1.unit,
        })
      : (m1.error || "");
    document.getElementById("sim-kpi-yield-model").textContent = m1.ok
      ? `${m1.model_name}${m1.crop_peer_median != null ? ` · ${tr("kpi.median", { val: fmtNum(m1.crop_peer_median, 2) })}` : ""}`
      : "";

    // M3 Cluster KPI
    const m3 = data.m3 || {};
    document.getElementById("sim-kpi-cluster-name").textContent = m3.ok ? m3.cluster_name : "N/A";
    document.getElementById("sim-kpi-cluster-share").textContent = m3.ok && m3.share_pct != null
      ? tr("kpi.share", { pct: m3.share_pct.toFixed(1), size: m3.size })
      : "";
    document.getElementById("sim-kpi-cluster-peer").textContent = m3.ok && m3.peer_avg_yield_tonnes_ha != null
      ? tr("kpi.peer_avg", { val: fmtNum(m3.peer_avg_yield_tonnes_ha, 2) })
      : tr("kpi.peer_unmapped");

    // Reused SVG Charts
    renderTop3ChartInto(document.getElementById("sim-chart-top3"), m2);
    renderPeerChartInto(document.getElementById("sim-chart-peer"), data.peer_comparison || []);

    // Synthesized Guidance
    const adv = data.advisory || {};
    document.getElementById("sim-guidance-summary").textContent = adv.summary || "";
    const riskCls = adv.risk_key === "HIGH" || adv.risk_key === "OOD_CAUTION" ? "pill-ood" : adv.risk_key === "MODERATE" ? "pill-caution" : "pill-normal";
    const rb = document.getElementById("sim-risk-badge");
    rb.textContent = adv.risk_badge || tr("risk.low");
    rb.className = `pill ${riskCls}`;
    document.getElementById("sim-guidance-list").innerHTML = (adv.actions || []).map((a) => `<li>${esc(a)}</li>`).join("");

    // Also populate In-Fullscreen Results Overlay Drawer
    const fsDrawer = document.getElementById("sim-fs-results");
    if (fsDrawer) {
      const fsBadge = document.getElementById("sim-fs-ood-badge");
      fsBadge.textContent = sev;
      fsBadge.className = `pill ${pillClass(sev)}`;
      const fsImg = document.getElementById("sim-fs-crop-img");
      fsImg.onerror = () => { fsImg.onerror = null; fsImg.src = "/static/assets/crops/default.svg"; };
      fsImg.src = imgSrc;
      document.getElementById("sim-fs-rec-crop").textContent = m2.ok ? titleCase(m2.recommended_crop) : "Unavailable";
      document.getElementById("sim-fs-rec-conf").textContent = m2.ok ? tr("kpi.sim_conf", { val: (m2.confidence * 100).toFixed(1) }) : "";
      const fsMatch = document.getElementById("sim-fs-match-pill");
      if (m2.ok) {
        fsMatch.textContent = m2.planned_crop_match ? tr("match.yes") : tr("match.no_sim");
        fsMatch.className = `pill ${m2.planned_crop_match ? "pill-normal" : "pill-caution"}`;
      }
      document.getElementById("sim-fs-yield").textContent = m1.ok ? fmtNum(m1.predicted_yield, m1.predicted_yield >= 100 ? 0 : 2) : "N/A";
      document.getElementById("sim-fs-yield-unit").textContent = m1.ok ? m1.unit : "";
      document.getElementById("sim-fs-cluster").textContent = m3.ok ? m3.cluster_name : "N/A";
      const fsRisk = document.getElementById("sim-fs-risk-badge");
      fsRisk.textContent = adv.risk_badge || tr("risk.low");
      fsRisk.className = `pill ${riskCls}`;
      document.getElementById("sim-fs-guidance-summary").textContent = adv.summary || "";
      document.getElementById("sim-fs-guidance-list").innerHTML = (adv.actions || []).slice(0, 5).map((a) => `<li>${esc(a)}</li>`).join("");
    }

    // Staggered spring entrance on simulation cards
    panel.querySelectorAll(".sim-hero-card, .kpi-card").forEach((c) => {
      c.classList.remove("is-entering");
      void c.offsetWidth;
      c.classList.add("is-entering");
    });

    if (isSimFullscreen()) {
      if (fsDrawer && !skipScroll) fsDrawer.hidden = false;
    } else if (!skipScroll) {
      panel.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
    }
  }

  // ---------------- App Initialization ----------------
  async function init() {
    initTheme();
    initLanguage();
    initGeminiBackground();
    initFarmersDaySplash();
    initTabs();

    // Wire OOD details toggle
    document.getElementById("btn-toggle-flags").addEventListener("click", () => {
      const drawer = document.getElementById("ood-drawer");
      const btn = document.getElementById("btn-toggle-flags");
      drawer.hidden = !drawer.hidden;
      const n = document.querySelectorAll("#ood-flag-list li").length;
      btn.textContent = drawer.hidden ? `View details (${n})` : "Hide details";
    });

    // Wire form submit & reset
    document.getElementById("farm-form").addEventListener("submit", (e) => {
      e.preventDefault();
      state.activePresetId = null;
      setActivePresetButton(null);
      runPrediction({ animateLeaf: true, sourceEl: document.getElementById("btn-run-predict") });
    });

    document.getElementById("btn-reset").addEventListener("click", () => {
      if (!state.bootstrap) return;
      state.activePresetId = "karnataka_rice";
      setActivePresetButton("karnataka_rice");
      setFormValues(state.bootstrap.defaults);
      runPrediction({ animateLeaf: true, sourceEl: document.getElementById("btn-reset") });
    });

    document.getElementById("btn-download-html").addEventListener("click", downloadHtmlReport);

    // Wire What-If controls
    document.getElementById("btn-run-whatif").addEventListener("click", runWhatIfSweep);
    document.getElementById("whatif-feature").addEventListener("change", runWhatIfSweep);

    // Wire Batch controls & drag-drop
    document.getElementById("btn-run-default-batch").addEventListener("click", runDefaultBatch);
    document.getElementById("btn-download-batch-csv").addEventListener("click", downloadBatchCsv);
    document.getElementById("batch-search").addEventListener("input", filterBatchTable);
    document.getElementById("batch-severity-filter").addEventListener("change", filterBatchTable);

    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("batch-file-input");
    dropZone.addEventListener("click", () => fileInput.click());
    dropZone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") fileInput.click();
    });
    fileInput.addEventListener("change", (e) => uploadBatchCsv(e.target.files[0]));
    ["dragenter", "dragover"].forEach((ev) => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.classList.remove("dragover");
      });
    });
    dropZone.addEventListener("drop", (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) uploadBatchCsv(f);
    });

    // Load Health & Bootstrap
    try {
      const [health, boot] = await Promise.all([apiGet("/api/health"), apiGet("/api/bootstrap")]);
      state.health = health;
      state.bootstrap = boot;

      const hp = document.getElementById("health-pill");
      const ht = document.getElementById("health-text");
      ht.textContent = tr("health.ready", { active: health.active_models, total: health.total_models });
      hp.classList.toggle("degraded", health.active_models < health.total_models);

      populateSelect(document.getElementById("inp-State"), boot.dropdowns.State, boot.defaults.State);
      populateSelect(document.getElementById("inp-Crop"), boot.dropdowns.Crop, boot.defaults.Crop);
      populateSelect(document.getElementById("inp-Season"), boot.dropdowns.Season, boot.defaults.Season);

      // What-If feature dropdown
      const wfSel = document.getElementById("whatif-feature");
      wfSel.innerHTML = (boot.what_if_features || [])
        .map((f) => `<option value="${esc(f.key)}">${esc(f.label)} (${esc(f.unit)})</option>`)
        .join("");

      renderPresets(boot.presets || []);
      renderTransparency(boot);
      initSimulationControls(boot);

      // Populate initial preset and execute live prediction
      state.activePresetId = "karnataka_rice";
      setActivePresetButton("karnataka_rice");
      setFormValues(boot.defaults);
      await runPrediction();
    } catch (err) {
      document.getElementById("health-text").textContent = "API Error";
      document.getElementById("health-pill").classList.add("degraded");
      document.getElementById("ood-summary").textContent = `Bootstrap failed: ${err.message}`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
