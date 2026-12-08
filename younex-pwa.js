/* =========================================================================
   YOU NEX PWA ENGINE (younex-pwa.js)
   - Service Worker registration
   - In-App Install Button (beforeinstallprompt + iOS Safari guide)
   - Automatic standalone suppression
   - Offline connectivity indicator banner
   ========================================================================= */
(function (global) {
  "use strict";

  let deferredPrompt = null;
  let isInstalled = false;
  let isIOS = false;

  function detectEnvironment() {
    isInstalled =
      (global.matchMedia && global.matchMedia("(display-mode: standalone)").matches) ||
      global.navigator.standalone === true;
    isIOS = /iphone|ipad|ipod/i.test(global.navigator.userAgent || "");
  }

  function injectStyles() {
    if (document.getElementById("ynPwaStyles")) return;
    const st = document.createElement("style");
    st.id = "ynPwaStyles";
    st.textContent = `
      .yn-pwa-btn {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 6px 12px; border-radius: 8px; border: 1px solid #1d4ed8;
        background: #1d4ed8; color: #ffffff; font-size: 12px; font-weight: 700;
        cursor: pointer; white-space: nowrap; flex-shrink: 0;
        transition: background-color 0.16s ease, transform 0.16s ease;
      }
      .yn-pwa-btn:hover { background: #1e40af; }
      .yn-pwa-btn.outline { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
      .yn-pwa-btn.outline:hover { background: #dbeafe; }
      .yn-pwa-offline {
        position: fixed; bottom: 14px; left: 14px; z-index: 950;
        display: none; align-items: center; gap: 8px;
        background: #b45309; color: #ffffff; padding: 8px 13px; border-radius: 9px;
        font-size: 12px; font-weight: 600; box-shadow: 0 10px 24px rgba(15,23,42,0.22);
      }
      .yn-pwa-offline.show { display: inline-flex; }
      .yn-ios-modal-bg {
        position: fixed; inset: 0; z-index: 980; background: rgba(15,23,42,0.62);
        display: flex; align-items: center; justify-content: center; padding: 16px;
      }
      .yn-ios-modal {
        background: #ffffff; color: #0f172a; border-radius: 14px; padding: 22px;
        width: 100%; max-width: 360px; box-shadow: 0 24px 50px rgba(0,0,0,0.28);
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      }
    `;
    document.head.appendChild(st);
  }

  function showIOSGuide() {
    const existing = document.getElementById("ynIosGuideModal");
    if (existing) existing.remove();
    const bg = document.createElement("div");
    bg.id = "ynIosGuideModal";
    bg.className = "yn-ios-modal-bg";
    bg.innerHTML = `
      <div class="yn-ios-modal">
        <div style="font-size:16px;font-weight:800;margin-bottom:8px;">Install App on iPhone / iPad</div>
        <p style="font-size:13px;line-height:1.65;color:#475569;margin-bottom:14px;">
          1. Safari toolbar me niche <b>Share</b> icon par tap karein.<br/>
          2. Scroll karke <b>Add to Home Screen</b> chunein.<br/>
          3. Top-right par <b>Add</b> tap karein — app home screen par install ho jayega.
        </p>
        <button type="button" id="ynIosGuideClose" style="width:100%;padding:9px 14px;border-radius:8px;border:none;background:#0f172a;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">Got it</button>
      </div>
    `;
    bg.addEventListener("click", (e) => {
      if (e.target === bg || e.target.id === "ynIosGuideClose") bg.remove();
    });
    document.body.appendChild(bg);
  }

  async function triggerInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try {
        const res = await deferredPrompt.userChoice;
        if (res && res.outcome === "accepted") {
          isInstalled = true;
          deferredPrompt = null;
          renderInstallButtons();
        }
      } catch (_) {}
      return;
    }
    if (isIOS) {
      showIOSGuide();
    }
  }

  function renderInstallButtons() {
    const slots = document.querySelectorAll("[data-pwa-install-slot]");
    slots.forEach((slot) => {
      if (isInstalled || (!deferredPrompt && !isIOS)) {
        slot.innerHTML = "";
        slot.style.display = "none";
        return;
      }
      slot.style.display = "inline-flex";
      const label = isIOS ? "Install on iOS" : "Install App";
      const variant = slot.getAttribute("data-pwa-variant") === "outline" ? "outline" : "";
      slot.innerHTML = `
        <button type="button" class="yn-pwa-btn ${variant}" aria-label="${label}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          <span>${label}</span>
        </button>
      `;
      const btn = slot.querySelector("button");
      if (btn) btn.addEventListener("click", triggerInstall);
    });
  }

  function mountOfflineBanner() {
    if (document.getElementById("ynPwaOfflineBanner")) return;
    const div = document.createElement("div");
    div.id = "ynPwaOfflineBanner";
    div.className = "yn-pwa-offline";
    div.textContent = "Offline Mode — Cached view active. Reconnecting automatically.";
    document.body.appendChild(div);

    const sync = () => {
      div.classList.toggle("show", global.navigator.onLine === false);
    };
    global.addEventListener("online", sync);
    global.addEventListener("offline", sync);
    sync();
  }

  function registerSW() {
    if ("serviceWorker" in global.navigator) {
      global.navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }

  function boot() {
    detectEnvironment();
    injectStyles();
    mountOfflineBanner();
    registerSW();
    renderInstallButtons();
  }

  global.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    renderInstallButtons();
  });

  global.addEventListener("appinstalled", () => {
    isInstalled = true;
    deferredPrompt = null;
    renderInstallButtons();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  global.YouNexPWA = {
    install: triggerInstall,
    refreshUI: renderInstallButtons,
    isInstalled: () => isInstalled,
    isInstallable: () => Boolean(deferredPrompt || isIOS)
  };
})(window);
