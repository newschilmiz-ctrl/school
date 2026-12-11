/* =========================================================================
   YOU NEX — UNIVERSAL ANIMATED LOGO & LOADING PROGRESS SYSTEM
   1. Full-screen initialization splash with animated You Nex SVG logo + 0–100% bar
   2. In-app task / upload / login / OMR / form progress overlay (startTask / updateTask / endTask / failTask / wrap)
   3. Smooth same-origin portal navigation transition (with bfcache pageshow cleanup)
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
      /* ===== 1. FULL-SCREEN INITIALIZATION LOADER ===== */
      #ynScreenLoader, #ynTaskLoader {
        --ynl-bg: radial-gradient(ellipse 75% 65% at 50% 42%, #182032 0%, #0b0d12 72%);
        --ynl-card-bg: rgba(15, 23, 42, 0.94);
        --ynl-card-border: rgba(148, 163, 184, 0.22);
        --ynl-ink: #ffffff;
        --ynl-sub: rgba(226, 232, 240, 0.78);
        --ynl-med: #ffffff;
        --ynl-mono: #0b0d12;
        --ynl-acc: #3b82f6;
        --ynl-track: rgba(255, 255, 255, 0.14);
        --ynl-grid: rgba(255, 255, 255, 0.038);
        -webkit-font-smoothing: antialiased;
      }
      #ynScreenLoader[data-theme="light"], #ynTaskLoader[data-theme="light"] {
        --ynl-bg: radial-gradient(ellipse 80% 65% at 50% 40%, #ffffff 0%, #eceff4 100%);
        --ynl-card-bg: rgba(255, 255, 255, 0.96);
        --ynl-card-border: rgba(15, 23, 42, 0.12);
        --ynl-ink: #0b0d12;
        --ynl-sub: #475569;
        --ynl-med: #0b0d12;
        --ynl-mono: #ffffff;
        --ynl-acc: #1d4ed8;
        --ynl-track: rgba(15, 23, 42, 0.12);
        --ynl-grid: rgba(15, 23, 42, 0.04);
      }
      #ynScreenLoader[data-theme="cobalt"], #ynTaskLoader[data-theme="cobalt"] {
        --ynl-bg: radial-gradient(ellipse 80% 70% at 50% 38%, #1e40af 0%, #0f172a 78%);
        --ynl-card-bg: rgba(15, 23, 42, 0.94);
        --ynl-card-border: rgba(147, 197, 253, 0.26);
        --ynl-ink: #ffffff;
        --ynl-sub: rgba(219, 234, 254, 0.85);
        --ynl-med: #ffffff;
        --ynl-mono: #1e3a8a;
        --ynl-acc: #93c5fd;
        --ynl-track: rgba(255, 255, 255, 0.18);
        --ynl-grid: rgba(255, 255, 255, 0.05);
      }
      #ynScreenLoader[data-theme="monogram"], #ynTaskLoader[data-theme="monogram"] {
        --ynl-bg: radial-gradient(circle at 50% 45%, #161b26 0%, #07090e 75%);
        --ynl-card-bg: rgba(11, 13, 18, 0.95);
        --ynl-card-border: rgba(148, 163, 184, 0.2);
        --ynl-ink: #f8fafc;
        --ynl-sub: rgba(148, 163, 184, 0.9);
        --ynl-med: #ffffff;
        --ynl-mono: #0b0d12;
        --ynl-acc: #60a5fa;
        --ynl-track: rgba(255, 255, 255, 0.14);
        --ynl-grid: rgba(255, 255, 255, 0.03);
      }

      #ynScreenLoader {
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
        width: 48px;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.78), transparent);
        animation: ynlBarShimmer 1.05s linear infinite;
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

      /* ===== 2. IN-APP TASK / UPLOAD / SYNC PROGRESS OVERLAY ===== */
      #ynTaskLoader {
        position: fixed;
        inset: 0;
        z-index: 99995;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(7, 10, 18, 0.56);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        opacity: 0;
        transition: opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #ynTaskLoader.ynt-open { opacity: 1; }
      #ynTaskLoader.ynt-closing { opacity: 0; pointer-events: none; }

      .ynt-card {
        position: relative;
        width: min(92vw, 356px);
        padding: 24px 24px 22px;
        border-radius: 18px;
        background: var(--ynl-card-bg);
        border: 1px solid var(--ynl-card-border);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.36);
        color: var(--ynl-ink);
        display: flex;
        flex-direction: column;
        align-items: center;
        overflow: hidden;
        transform: translateY(10px) scale(0.97);
        transition: transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #ynTaskLoader.ynt-open .ynt-card { transform: translateY(0) scale(1); }
      #ynTaskLoader.ynt-closing .ynt-card { transform: translateY(4px) scale(0.98); }

      .ynt-card-glow {
        position: absolute;
        top: -48px;
        left: 50%;
        width: 240px;
        height: 140px;
        transform: translateX(-50%);
        border-radius: 50%;
        background: radial-gradient(circle, rgba(59, 130, 246, 0.22) 0%, transparent 72%);
        pointer-events: none;
      }
      .ynt-svg {
        position: relative;
        z-index: 1;
        width: 224px;
        height: auto;
        overflow: visible;
        display: block;
      }
      .ynt-ring-orbit {
        transform-origin: 48px 48px;
        animation: yntOrbit 2.4s linear infinite;
      }
      .ynt-ring-top, .ynt-ring-bot {
        stroke: var(--ynl-acc);
        fill: none;
        stroke-width: 4.2;
        stroke-linecap: round;
      }
      .ynt-med {
        fill: var(--ynl-med);
        transform-origin: 48px 48px;
        animation: yntPulse 1.8s ease-in-out infinite;
      }
      .ynt-y, .ynt-n {
        fill: var(--ynl-mono);
        font-family: Georgia, 'Times New Roman', serif;
        font-weight: 700;
      }
      .ynt-swoosh { fill: var(--ynl-mono); }
      .ynt-word {
        fill: var(--ynl-ink);
        font-family: 'Plus Jakarta Sans', 'DM Sans', 'Segoe UI', system-ui, sans-serif;
        font-weight: 800;
        font-size: 50px;
        letter-spacing: -0.5px;
      }
      .ynt-crescent {
        fill: var(--ynl-acc);
        animation: yntCrescentPulse 1.8s ease-in-out infinite;
      }
      .ynt-tag {
        fill: var(--ynl-sub);
        font-family: 'Plus Jakarta Sans', 'DM Sans', 'Segoe UI', system-ui, sans-serif;
        font-weight: 700;
        font-size: 10.4px;
        letter-spacing: 2.1px;
      }
      .ynt-progress-wrap {
        position: relative;
        z-index: 1;
        width: 100%;
        margin-top: 18px;
      }
      .ynt-progress-track {
        width: 100%;
        height: 5px;
        border-radius: 999px;
        background: var(--ynl-track);
        overflow: hidden;
      }
      .ynt-progress-fill {
        position: relative;
        height: 100%;
        width: 6%;
        border-radius: 999px;
        background: linear-gradient(90deg, #2563eb 0%, #60a5fa 100%);
        transition: width 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .ynt-progress-fill::after {
        content: "";
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        width: 48px;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.8), transparent);
        animation: ynlBarShimmer 0.95s linear infinite;
      }

      /* Top slim bar for quick navigation feedback */
      #ynTopBar {
        position: fixed;
        top: 0;
        left: 0;
        height: 3px;
        width: 0%;
        z-index: 100000;
        background: linear-gradient(90deg, #1d4ed8, #60a5fa);
        box-shadow: 0 0 10px rgba(59, 130, 246, 0.65);
        pointer-events: none;
        transition: width 0.25s ease, opacity 0.25s ease;
        opacity: 0;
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
        0% { transform: translateX(-48px); }
        100% { transform: translateX(68px); }
      }
      @keyframes ynlMonoSlide {
        0% { transform: translateX(130px) scale(1.32); }
        55% { transform: translateX(130px) scale(1.32); }
        100% { transform: translateX(0px) scale(1); }
      }
      @keyframes yntOrbit {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes yntPulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(0.955); }
      }
      @keyframes yntCrescentPulse {
        0%, 100% { opacity: 0.82; }
        50% { opacity: 1; }
      }

      /* Universal Material Icons Font Lock & Anti-FOUT Containment */
      .material-icons-round, .material-icons {
        font-family: 'Material Icons Round' !important;
        font-weight: normal !important;
        font-style: normal !important;
        line-height: 1;
        letter-spacing: normal;
        text-transform: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        white-space: nowrap;
        word-wrap: normal;
        direction: ltr;
        -webkit-font-feature-settings: 'liga';
        font-feature-settings: 'liga';
        -webkit-font-smoothing: antialiased;
        flex-shrink: 0;
        user-select: none;
      }
      html.yn-icons-loading .material-icons-round,
      html.yn-icons-loading .material-icons {
        width: 1em;
        height: 1em;
        overflow: hidden;
        color: transparent !important;
      }

      @media (prefers-reduced-motion: reduce) {
        #ynScreenLoader *, #ynScreenLoader *::before, #ynScreenLoader *::after,
        #ynTaskLoader *, #ynTaskLoader *::before, #ynTaskLoader *::after {
          animation-duration: 0.01ms !important;
          animation-delay: 0ms !important;
          transition-duration: 0.12s !important;
        }
      }
    `;
    (doc.head || doc.documentElement).appendChild(style);
  }

  /* =========================================================================
     A. FULL-SCREEN INITIALIZATION LOADER
     ========================================================================= */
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
      }, 280);
    }, 80);
  }

  function done() {
    setTopBar(100);
    if (!loaderEl || isDismissing) return;
    dismissNow();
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

    setProgress(12, opts.label || DEFAULT_LABEL);

    progressTimer = setInterval(() => {
      if (!loaderEl || isDismissing) return;
      if (currentPct < 45) {
        setProgress(currentPct + 9);
      } else if (currentPct < 78) {
        setProgress(currentPct + 6);
      } else if (currentPct < 92) {
        setProgress(currentPct + 2);
      }
    }, 100);

    const maxWait = Number(opts.maxWaitMs) || 3200;
    failsafeTimer = setTimeout(() => {
      dismissNow();
    }, maxWait);

    if (opts.autoFinishMs) {
      setTimeout(() => {
        dismissNow();
      }, Number(opts.autoFinishMs));
    }
  }

  /* =========================================================================
     B. IN-APP TASK / UPLOAD / LOGIN / SCAN PROGRESS LOADER
     ========================================================================= */
  let taskEl = null;
  let taskTimer = null;
  let taskFailsafe = null;
  let taskCloseTimer = null;
  let taskPct = 0;
  let taskManualMode = false;

  function clearTaskTimers() {
    if (taskTimer) { clearInterval(taskTimer); taskTimer = null; }
    if (taskFailsafe) { clearTimeout(taskFailsafe); taskFailsafe = null; }
    if (taskCloseTimer) { clearTimeout(taskCloseTimer); taskCloseTimer = null; }
  }

  function setTopBar(pct) {
    injectStyles();
    let bar = doc.getElementById("ynTopBar");
    if (!bar) {
      bar = doc.createElement("div");
      bar.id = "ynTopBar";
      (doc.body || doc.documentElement).appendChild(bar);
    }
    if (pct <= 0) {
      bar.style.opacity = "0";
      bar.style.width = "0%";
      return;
    }
    bar.style.opacity = "1";
    bar.style.width = Math.min(100, Math.max(4, pct)) + "%";
    if (pct >= 100) {
      setTimeout(() => {
        if (bar) {
          bar.style.opacity = "0";
          setTimeout(() => { if (bar) bar.style.width = "0%"; }, 200);
        }
      }, 160);
    }
  }

  function startTask(label = "Loading...", opts = {}) {
    injectStyles();
    clearTaskTimers();
    taskPct = Math.max(4, Number(opts.initialPct || 8));
    taskManualMode = Boolean(opts.determinate);

    const saved = readSavedPreset();
    const theme = opts.theme || saved.theme || "dark";
    const tagline = (opts.tagline || saved.tagline || "LEARN • PRACTICE • GROW").trim();

    if (!taskEl || !taskEl.parentNode) {
      const existing = doc.getElementById("ynTaskLoader");
      if (existing) existing.remove();

      const wrap = doc.createElement("div");
      wrap.id = "ynTaskLoader";
      wrap.setAttribute("data-theme", theme);
      wrap.setAttribute("role", "progressbar");
      wrap.setAttribute("aria-valuemin", "0");
      wrap.setAttribute("aria-valuemax", "100");
      wrap.setAttribute("aria-valuenow", String(taskPct));

      wrap.innerHTML = `
        <div class="ynt-card">
          <div class="ynt-card-glow"></div>
          <svg class="ynt-svg" viewBox="0 0 360 98" aria-hidden="true">
            <g>
              <g class="ynt-ring-orbit">
                <path class="ynt-ring-top" d="M 5.3 37.4 A 44 44 0 0 1 90.7 37.4" />
                <path class="ynt-ring-bot" d="M 90.7 58.6 A 44 44 0 0 1 5.3 58.6" />
              </g>
              <circle class="ynt-med" cx="48" cy="48" r="37.2" />
              <text class="ynt-y" x="20.5" y="50.5" font-size="38">Y</text>
              <text class="ynt-n" x="44.5" y="75.5" font-size="37">N</text>
              <path class="ynt-swoosh" d="M 16.5 69.5 C 31.5 51, 55 34.5, 80.5 31.5 C 58 38.5, 36.5 56, 20.5 72.5 Z" />
            </g>
            <path class="ynt-crescent" d="M 248 27.5 C 276 6, 322 1, 351 16.5 C 321 6.5, 278 13, 250 29 Z" />
            <text class="ynt-word" x="106" y="61">You Nex</text>
            <text class="ynt-tag" id="yntTagline" x="224" y="81.8" text-anchor="middle"></text>
          </svg>
          <div class="ynt-progress-wrap">
            <div class="ynt-progress-track">
              <div class="ynt-progress-fill" id="yntProgressFill"></div>
            </div>
            <div class="ynl-progress-meta">
              <span class="ynl-label" id="yntStatusLabel"></span>
              <span class="ynl-pct" id="yntPercent">0%</span>
            </div>
          </div>
        </div>
      `;

      wrap.querySelector("#yntTagline").textContent = tagline;
      (doc.body || doc.documentElement).appendChild(wrap);
      taskEl = wrap;
      requestAnimationFrame(() => {
        if (taskEl) taskEl.classList.add("ynt-open");
      });
    } else {
      taskEl.setAttribute("data-theme", theme);
      taskEl.classList.remove("ynt-closing");
      taskEl.classList.add("ynt-open");
    }

    applyTaskProgress(taskPct, label);
    setTopBar(taskPct);

    if (!taskManualMode) {
      taskTimer = setInterval(() => {
        if (!taskEl || taskManualMode) return;
        if (taskPct < 45) applyTaskProgress(taskPct + 6);
        else if (taskPct < 78) applyTaskProgress(taskPct + 3);
        else if (taskPct < 92) applyTaskProgress(taskPct + 1);
      }, 150);
    }

    const timeoutMs = Number(opts.timeoutMs) || 25000;
    taskFailsafe = setTimeout(() => {
      failTask();
    }, timeoutMs);
  }

  function applyTaskProgress(pct, label) {
    if (!taskEl) return;
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    taskPct = clamped;
    const fill = taskEl.querySelector("#yntProgressFill");
    const pctEl = taskEl.querySelector("#yntPercent");
    const lblEl = taskEl.querySelector("#yntStatusLabel");
    if (fill) fill.style.width = clamped + "%";
    if (pctEl) pctEl.textContent = clamped + "%";
    if (label && lblEl) lblEl.textContent = label;
    taskEl.setAttribute("aria-valuenow", String(clamped));
    setTopBar(clamped);
  }

  function updateTask(pct, label) {
    if (!taskEl) {
      startTask(label || "Processing...", { determinate: true, initialPct: pct });
      return;
    }
    taskManualMode = true;
    if (taskTimer) { clearInterval(taskTimer); taskTimer = null; }
    applyTaskProgress(Math.max(taskPct, pct), label);
  }

  function removeTaskNode(delayMs) {
    if (!taskEl) return;
    const node = taskEl;
    taskCloseTimer = setTimeout(() => {
      node.classList.remove("ynt-open");
      node.classList.add("ynt-closing");
      setTimeout(() => {
        if (node && node.parentNode) node.remove();
        if (taskEl === node) taskEl = null;
      }, 200);
    }, delayMs);
  }

  function endTask(doneLabel) {
    clearTaskTimers();
    if (!taskEl) {
      setTopBar(100);
      return;
    }
    applyTaskProgress(100, doneLabel || "Done");
    removeTaskNode(140);
  }

  function failTask() {
    clearTaskTimers();
    setTopBar(0);
    if (!taskEl) return;
    removeTaskNode(0);
  }

  async function wrap(label, asyncFn, doneLabel) {
    startTask(label);
    try {
      const res = await asyncFn((pct, stepLabel) => updateTask(pct, stepLabel));
      endTask(doneLabel || "Done");
      return res;
    } catch (err) {
      failTask();
      throw err;
    }
  }

  /* =========================================================================
     C. SAME-ORIGIN PORTAL NAVIGATION PROGRESS (SLIM TOP BAR — NON-BLOCKING)
     ========================================================================= */
  function attachNavHooks() {
    doc.addEventListener("click", (ev) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!a) return;
      if (a.hasAttribute("download") || a.getAttribute("target") === "_blank") return;
      const rawHref = a.getAttribute("href") || "";
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) return;

      let url;
      try {
        url = new URL(a.href, global.location.href);
      } catch (_) {
        return;
      }
      if (url.origin !== global.location.origin) return;
      if (url.pathname === global.location.pathname && url.search === global.location.search && url.hash) return;

      // Instant non-blocking slim top bar instead of hijacking viewport with a full-screen modal
      setTopBar(38);
      setTimeout(() => setTopBar(76), 240);
    }, true);

    global.addEventListener("pageshow", (ev) => {
      if (ev.persisted) {
        failTask();
        setTopBar(0);
        if (loaderEl) dismissNow();
      }
    });
  }

  /* =========================================================================
     D. MATERIAL ICONS ANTI-FOUT PROTECTION (NEVER SHOW RAW LIGATURE TEXT)
     ========================================================================= */
  function protectMaterialIcons() {
    if (!doc.fonts || typeof doc.fonts.load !== "function") return;
    if (doc.querySelector('link[href*="Material+Icons"]')) {
      doc.documentElement.classList.add("yn-icons-loading");
      const reveal = () => doc.documentElement.classList.remove("yn-icons-loading");
      Promise.race([
        doc.fonts.load('24px "Material Icons Round"'),
        new Promise((r) => setTimeout(r, 1400))
      ]).then(reveal, reveal);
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
    startTask,
    updateTask,
    endTask,
    failTask,
    wrap,
    setTopBar,
    saveThemePreset
  };

  attachNavHooks();
  protectMaterialIcons();

  if (!SKIP_AUTO) {
    // Non-blocking top progress bar on page init (0ms forced wait)
    setTopBar(32);
    if (doc.readyState === "complete") {
      setTopBar(100);
    } else {
      doc.addEventListener("DOMContentLoaded", () => setTopBar(74), { once: true });
      global.addEventListener("load", () => setTopBar(100), { once: true });
    }
  }
})(window, document);
