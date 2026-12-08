/* =========================================================================
   YOU NEX — SCREEN INITIALIZATION & ANIMATED LOGO PROGRESS LOADER
   Centralized zero-dependency splash & progress bar for all You Nex portals.
   ========================================================================= */
(function (global, doc) {
  "use strict";

  const PRESET_KEY = "younex_logo_anim_preset_v1";
  const currentScript = doc.currentScript;
  const DEFAULT_LABEL = (currentScript && currentScript.getAttribute("data-label")) || "Initializing You Nex...";
  const SKIP_AUTO = currentScript && currentScript.getAttribute("data-auto") === "false";

  function readSavedPreset() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(PRESET_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    return {};
  }

  function injectStyles() {
    if (doc.getElementById("ynLoaderStyles")) return;
    const style = doc.createElement("style");
    style.id = "ynLoaderStyles";
    style.textContent = `
      #ynScreenLoader {
        --ynl-bg: radial-gradient(ellipse 75% 65% at 50% 42%, #182032 0%, #0b0d12 72%);
        --ynl-ink: #ffffff;
        --ynl-sub: rgba(226, 232, 240, 0.78);
        --ynl-med: #ffffff;
        --ynl-mono: #0b0d12;
        --ynl-acc: #3b82f6;
        --ynl-track: rgba(255, 255, 255, 0.14);
        --ynl-grid: rgba(255, 255, 255, 0.038);
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: var(--ynl-bg);
        color: var(--ynl-ink);
        overflow: hidden;
        opacity: 1;
        transform: scale(1);
        transition: opacity 0.48s cubic-bezier(0.16, 1, 0.3, 1), transform 0.54s cubic-bezier(0.16, 1, 0.3, 1);
        -webkit-font-smoothing: antialiased;
      }
      #ynScreenLoader[data-theme="light"] {
        --ynl-bg: radial-gradient(ellipse 80% 65% at 50% 40%, #ffffff 0%, #eceff4 100%);
        --ynl-ink: #0b0d12;
        --ynl-sub: #475569;
        --ynl-med: #0b0d12;
        --ynl-mono: #ffffff;
        --ynl-acc: #1d4ed8;
        --ynl-track: rgba(15, 23, 42, 0.12);
        --ynl-grid: rgba(15, 23, 42, 0.04);
      }
      #ynScreenLoader[data-theme="cobalt"] {
        --ynl-bg: radial-gradient(ellipse 80% 70% at 50% 38%, #1e40af 0%, #0f172a 78%);
        --ynl-ink: #ffffff;
        --ynl-sub: rgba(219, 234, 254, 0.85);
        --ynl-med: #ffffff;
        --ynl-mono: #1e3a8a;
        --ynl-acc: #93c5fd;
        --ynl-track: rgba(255, 255, 255, 0.18);
        --ynl-grid: rgba(255, 255, 255, 0.05);
      }
      #ynScreenLoader[data-theme="monogram"] {
        --ynl-bg: radial-gradient(circle at 50% 45%, #161b26 0%, #07090e 75%);
        --ynl-ink: #f8fafc;
        --ynl-sub: rgba(148, 163, 184, 0.9);
        --ynl-med: #ffffff;
        --ynl-mono: #0b0d12;
        --ynl-acc: #60a5fa;
        --ynl-track: rgba(255, 255, 255, 0.14);
        --ynl-grid: rgba(255, 255, 255, 0.03);
      }
      #ynScreenLoader.ynl-done {
        opacity: 0;
        transform: scale(1.03);
        pointer-events: none;
      }

      .ynl-grid {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-image:
          linear-gradient(to right, var(--ynl-grid) 1px, transparent 1px),
          linear-gradient(to bottom, var(--ynl-grid) 1px, transparent 1px);
        background-size: 40px 40px;
        mask-image: radial-gradient(circle at 50% 50%, black 22%, transparent 74%);
        -webkit-mask-image: radial-gradient(circle at 50% 50%, black 22%, transparent 74%);
      }
      .ynl-halo {
        position: absolute;
        width: min(76vw, 440px);
        aspect-ratio: 1 / 1;
        border-radius: 50%;
        background: radial-gradient(circle, rgba(59, 130, 246, 0.22) 0%, rgba(29, 78, 216, 0.05) 48%, transparent 72%);
        opacity: 0;
        transform: scale(0.55);
        pointer-events: none;
        animation: ynlGlow 1.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      #ynScreenLoader[data-theme="light"] .ynl-halo {
        background: radial-gradient(circle, rgba(29, 78, 216, 0.13) 0%, rgba(148, 163, 184, 0.04) 48%, transparent 72%);
      }
      .ynl-beam {
        position: absolute;
        inset: -30% -60%;
        pointer-events: none;
        background: linear-gradient(108deg, transparent 43%, rgba(255, 255, 255, 0.13) 50%, transparent 57%);
        transform: translateX(-65%);
        opacity: 0;
        animation: ynlBeam 1.15s cubic-bezier(0.16, 1, 0.3, 1) 0.9s forwards;
      }
      #ynScreenLoader[data-theme="light"] .ynl-beam {
        background: linear-gradient(108deg, transparent 43%, rgba(29, 78, 216, 0.09) 50%, transparent 57%);
      }

      .ynl-card {
        position: relative;
        z-index: 2;
        width: min(90vw, 420px);
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .ynl-svg {
        width: min(84vw, 350px);
        height: auto;
        overflow: visible;
        display: block;
      }

      .ynl-ring-top, .ynl-ring-bot {
        stroke: var(--ynl-ink);
        fill: none;
        stroke-width: 3.8;
        stroke-linecap: round;
        stroke-dasharray: 145;
        stroke-dashoffset: 145;
        opacity: 0;
        transform-origin: 48px 48px;
      }
      .ynl-ring-top { animation: ynlDrawArc 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.04s forwards; }
      .ynl-ring-bot { animation: ynlDrawArc 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.14s forwards; }

      .ynl-emblem { transform-origin: 48px 48px; }
      #ynScreenLoader[data-theme="monogram"] .ynl-emblem {
        animation: ynlMonoSlide 1.05s cubic-bezier(0.16, 1, 0.3, 1) 0.02s both;
      }

      .ynl-med {
        fill: var(--ynl-med);
        transform-origin: 48px 48px;
        opacity: 0;
        transform: scale(0.35);
        animation: ynlPop 0.52s cubic-bezier(0.16, 1, 0.3, 1) 0.22s forwards;
      }
      .ynl-y, .ynl-n {
        fill: var(--ynl-mono);
        opacity: 0;
        font-family: Georgia, 'Times New Roman', serif;
        font-weight: 700;
      }
      .ynl-y { animation: ynlSlideY 0.42s cubic-bezier(0.16, 1, 0.3, 1) 0.4s forwards; }
      .ynl-n { animation: ynlSlideN 0.42s cubic-bezier(0.16, 1, 0.3, 1) 0.48s forwards; }

      .ynl-swoosh {
        fill: var(--ynl-mono);
        opacity: 0;
        transform-origin: 48px 50px;
        animation: ynlSwoosh 0.46s cubic-bezier(0.16, 1, 0.3, 1) 0.62s forwards;
      }
      .ynl-char {
        fill: var(--ynl-ink);
        opacity: 0;
        font-family: 'Plus Jakarta Sans', 'DM Sans', 'Segoe UI', system-ui, sans-serif;
        font-weight: 800;
        font-size: 52px;
        transform-box: fill-box;
        transform-origin: center bottom;
        animation: ynlRise 0.48s cubic-bezier(0.16, 1, 0.3, 1) calc(0.68s + var(--ci, 0) * 0.048s) forwards;
      }
      .ynl-crescent {
        fill: var(--ynl-acc);
        opacity: 0;
        transform-origin: 298px 18px;
        animation: ynlCrescent 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.98s forwards;
      }
      .ynl-tline {
        stroke: var(--ynl-acc);
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-dasharray: 28;
        stroke-dashoffset: 28;
        opacity: 0;
        animation: ynlDrawLine 0.42s cubic-bezier(0.16, 1, 0.3, 1) 1.12s forwards;
      }
      .ynl-tag {
        fill: var(--ynl-sub);
        opacity: 0;
        font-family: 'Plus Jakarta Sans', 'DM Sans', 'Segoe UI', system-ui, sans-serif;
        font-weight: 700;
        font-size: 10.6px;
        letter-spacing: 2.2px;
        animation: ynlFadeUp 0.48s cubic-bezier(0.16, 1, 0.3, 1) 1.16s forwards;
      }

      /* Loading Progress Bar */
      .ynl-progress-wrap {
        width: min(82vw, 310px);
        margin-top: 28px;
        opacity: 0;
        transform: translateY(8px);
        animation: ynlFadeUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) 0.25s forwards;
      }
      .ynl-progress-track {
        position: relative;
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: var(--ynl-track);
        overflow: hidden;
      }
      .ynl-progress-fill {
        position: relative;
        height: 100%;
        width: 4%;
        border-radius: 999px;
        background: linear-gradient(90deg, #2563eb 0%, #60a5fa 100%);
        transition: width 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .ynl-progress-fill::after {
        content: "";
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        width: 44px;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.72), transparent);
        animation: ynlBarShimmer 1.1s linear infinite;
      }
      .ynl-progress-meta {
        margin-top: 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-family: 'DM Sans', 'Segoe UI', system-ui, sans-serif;
        font-size: 12px;
        font-weight: 500;
        color: var(--ynl-sub);
      }
      .ynl-label {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ynl-pct {
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-size: 11.5px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--ynl-ink);
        flex-shrink: 0;
      }

      @keyframes ynlDrawArc {
        0% { stroke-dashoffset: 145; opacity: 0; transform: rotate(-40deg) scale(0.86); }
        35% { opacity: 1; }
        100% { stroke-dashoffset: 0; opacity: 1; transform: rotate(0deg) scale(1); }
      }
      @keyframes ynlPop {
        0% { opacity: 0; transform: scale(0.35); }
        72% { opacity: 1; transform: scale(1.04); }
        100% { opacity: 1; transform: scale(1); }
      }
      @keyframes ynlSlideY {
        0% { opacity: 0; transform: translate(-9px, -9px); }
        100% { opacity: 1; transform: translate(0, 0); }
      }
      @keyframes ynlSlideN {
        0% { opacity: 0; transform: translate(9px, 9px); }
        100% { opacity: 1; transform: translate(0, 0); }
      }
      @keyframes ynlSwoosh {
        0% { opacity: 0; transform: translate(-18px, 14px) scale(0.45); }
        100% { opacity: 1; transform: translate(0, 0) scale(1); }
      }
      @keyframes ynlRise {
        0% { opacity: 0; transform: translateY(18px) scale(0.92); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes ynlCrescent {
        0% { opacity: 0; transform: translate(-22px, 6px) scaleX(0.25); }
        100% { opacity: 1; transform: translate(0, 0) scaleX(1); }
      }
      @keyframes ynlDrawLine {
        0% { stroke-dashoffset: 28; opacity: 0; }
        100% { stroke-dashoffset: 0; opacity: 1; }
      }
      @keyframes ynlFadeUp {
        0% { opacity: 0; transform: translateY(8px); }
        100% { opacity: 1; transform: translateY(0); }
      }
      @keyframes ynlGlow {
        0% { opacity: 0; transform: scale(0.5); }
        100% { opacity: 0.92; transform: scale(1); }
      }
      @keyframes ynlBeam {
        0% { transform: translateX(-65%); opacity: 0; }
        25% { opacity: 1; }
        100% { transform: translateX(75%); opacity: 0; }
      }
      @keyframes ynlBarShimmer {
        0% { transform: translateX(-44px); }
        100% { transform: translateX(64px); }
      }
      @keyframes ynlMonoSlide {
        0% { transform: translateX(130px) scale(1.32); }
        55% { transform: translateX(130px) scale(1.32); }
        100% { transform: translateX(0px) scale(1); }
      }

      @media (prefers-reduced-motion: reduce) {
        #ynScreenLoader *, #ynScreenLoader *::before, #ynScreenLoader *::after {
          animation-duration: 0.01ms !important;
          animation-delay: 0ms !important;
          transition-duration: 0.12s !important;
        }
      }
    `;
    (doc.head || doc.documentElement).appendChild(style);
  }

  let loaderEl = null;
  let progressTimer = null;
  let failsafeTimer = null;
  let currentPct = 0;
  let shownAt = 0;
  let isDismissing = false;

  function buildLoaderNode(opts) {
    const saved = readSavedPreset();
    const theme = (opts && opts.theme) || saved.theme || "dark";
    const tagline = ((opts && opts.tagline) || saved.tagline || "LEARN • PRACTICE • GROW").trim();
    const label = (opts && opts.label) || DEFAULT_LABEL;

    const existing = doc.getElementById("ynScreenLoader");
    if (existing) existing.remove();

    const wrap = doc.createElement("div");
    wrap.id = "ynScreenLoader";
    wrap.setAttribute("data-theme", theme);
    wrap.setAttribute("role", "progressbar");
    wrap.setAttribute("aria-label", label);
    wrap.setAttribute("aria-valuemin", "0");
    wrap.setAttribute("aria-valuemax", "100");
    wrap.setAttribute("aria-valuenow", "0");

    wrap.innerHTML = `
      <div class="ynl-grid"></div>
      <div class="ynl-halo"></div>
      <div class="ynl-beam"></div>
      <div class="ynl-card">
        <svg class="ynl-svg" viewBox="0 0 360 98" aria-hidden="true">
          <g class="ynl-emblem">
            <path class="ynl-ring-top" d="M 5.3 37.4 A 44 44 0 0 1 90.7 37.4" />
            <path class="ynl-ring-bot" d="M 90.7 58.6 A 44 44 0 0 1 5.3 58.6" />
            <circle class="ynl-med" cx="48" cy="48" r="37.2" />
            <text class="ynl-y" x="20.5" y="50.5" font-size="38">Y</text>
            <text class="ynl-n" x="44.5" y="75.5" font-size="37">N</text>
            <path class="ynl-swoosh" d="M 16.5 69.5 C 31.5 51, 55 34.5, 80.5 31.5 C 58 38.5, 36.5 56, 20.5 72.5 Z" />
          </g>
          <path class="ynl-crescent" d="M 248 27.5 C 276 6, 322 1, 351 16.5 C 321 6.5, 278 13, 250 29 Z" />
          <g>
            <text class="ynl-char" style="--ci:0" x="106" y="61">Y</text>
            <text class="ynl-char" style="--ci:1" x="139" y="61">o</text>
            <text class="ynl-char" style="--ci:2" x="171" y="61">u</text>
            <text class="ynl-char" style="--ci:3" x="215" y="61">N</text>
            <text class="ynl-char" style="--ci:4" x="256" y="61">e</text>
            <text class="ynl-char" style="--ci:5" x="287" y="61">x</text>
          </g>
          <line class="ynl-tline" x1="108" y1="78" x2="128" y2="78" />
          <text class="ynl-tag" id="ynlTagline" x="224" y="81.8" text-anchor="middle"></text>
          <line class="ynl-tline" x1="320" y1="78" x2="340" y2="78" />
        </svg>

        <div class="ynl-progress-wrap">
          <div class="ynl-progress-track">
            <div class="ynl-progress-fill" id="ynlProgressFill"></div>
          </div>
          <div class="ynl-progress-meta">
            <span class="ynl-label" id="ynlStatusLabel"></span>
            <span class="ynl-pct" id="ynlPercent">0%</span>
          </div>
        </div>
      </div>
    `;

    wrap.querySelector("#ynlTagline").textContent = tagline;
    wrap.querySelector("#ynlStatusLabel").textContent = label;
    return wrap;
  }

  function clearTimers() {
    if (progressTimer) { clearInterval(progressTimer); progressTimer = null; }
    if (failsafeTimer) { clearTimeout(failsafeTimer); failsafeTimer = null; }
  }

  function setProgress(pct, label) {
    if (!loaderEl) return;
    const clamped = Math.max(currentPct, Math.min(100, Math.round(pct)));
    currentPct = clamped;
    const fill = loaderEl.querySelector("#ynlProgressFill");
    const pctEl = loaderEl.querySelector("#ynlPercent");
    const lblEl = loaderEl.querySelector("#ynlStatusLabel");
    if (fill) fill.style.width = clamped + "%";
    if (pctEl) pctEl.textContent = clamped + "%";
    if (label && lblEl) lblEl.textContent = label;
    loaderEl.setAttribute("aria-valuenow", String(clamped));
  }

  function dismissNow() {
    if (!loaderEl || isDismissing) return;
    isDismissing = true;
    clearTimers();
    setProgress(100, "Ready");
    const node = loaderEl;
    setTimeout(() => {
      node.classList.add("ynl-done");
      setTimeout(() => {
        if (node && node.parentNode) node.remove();
        if (loaderEl === node) loaderEl = null;
        isDismissing = false;
      }, 500);
    }, 180);
  }

  function done() {
    if (!loaderEl || isDismissing) return;
    const reduced = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minDuration = reduced ? 320 : 1550;
    const elapsed = Date.now() - shownAt;
    const wait = Math.max(0, minDuration - elapsed);
    if (wait > 0) {
      setProgress(Math.max(currentPct, 92));
      setTimeout(dismissNow, wait);
    } else {
      dismissNow();
    }
  }

  function show(opts = {}) {
    injectStyles();
    clearTimers();
    isDismissing = false;
    currentPct = 0;
    shownAt = Date.now();

    loaderEl = buildLoaderNode(opts);
    const mountTarget = doc.body || doc.documentElement;
    mountTarget.insertBefore(loaderEl, mountTarget.firstChild);

    setProgress(8, opts.label || DEFAULT_LABEL);

    // Smooth staged initialization progress curve
    progressTimer = setInterval(() => {
      if (!loaderEl || isDismissing) return;
      if (currentPct < 42) {
        setProgress(currentPct + 7);
      } else if (currentPct < 74) {
        setProgress(currentPct + 5);
      } else if (currentPct < 91) {
        setProgress(currentPct + 2);
      }
    }, 120);

    const maxWait = Number(opts.maxWaitMs) || 3800;
    failsafeTimer = setTimeout(() => {
      dismissNow();
    }, maxWait);

    if (opts.autoFinishMs) {
      setTimeout(() => {
        dismissNow();
      }, Number(opts.autoFinishMs));
    }
  }

  function saveThemePreset(preset) {
    try {
      if (global.localStorage && preset && typeof preset === "object") {
        global.localStorage.setItem(PRESET_KEY, JSON.stringify({
          theme: preset.theme || "dark",
          tagline: preset.tagline || "LEARN • PRACTICE • GROW"
        }));
      }
    } catch (_) {}
  }

  global.YouNexLoader = {
    show,
    setProgress,
    done,
    saveThemePreset
  };

  if (!SKIP_AUTO) {
    show({ label: DEFAULT_LABEL });

    if (doc.readyState === "complete") {
      setProgress(90);
      done();
    } else {
      doc.addEventListener("DOMContentLoaded", () => {
        setProgress(Math.max(currentPct, 66));
      }, { once: true });
      global.addEventListener("load", () => {
        setProgress(Math.max(currentPct, 92));
        done();
      }, { once: true });
    }
  }
})(window, document);
