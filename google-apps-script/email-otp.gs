/**
 * =========================================================================
 * YOU NEX — BRANDED AUTO-EMAIL, OTP & OFFICIAL PDF MAILER (APPS SCRIPT v5.5)
 * =========================================================================
 * Features:
 *  - Universal Deliverability Engine (Zero external image hotlinks in HTML,
 *    ASCII-clean RFC 5322 headers/subjects, automatic burst-limit retry,
 *    and automatic PDF-free fallback so emails deliver to ALL Gmail, Yahoo,
 *    Outlook, Rediff & custom-domain inboxes)
 *  - Persistent OTP Challenge Storage (CacheService + PropertiesService backup
 *    so valid OTPs never vanish early) + Exact Cooldown Sync
 *  - Spam-Proof OTP Email + Edge-to-Edge Branded Transactional Templates
 *  - White A4 Official Institute Letterhead PDF with Logo & Student Photo
 *  - Paced Server-Side Batch Delivery (batch_notify) with 22s Time-Budget
 *    Guard, Per-Recipient Isolation & Accurate Daily Quota Detection
 *
 * Setup / Upgrade Steps (2 Minutes, 100% Free):
 * 1. Go to https://script.google.com and open your You Nex project.
 * 2. Replace ALL code with this entire file and press Ctrl+S (Save).
 * 3. Click "Deploy" -> "Manage deployments" -> Edit (pencil) ->
 *    Execute as: "Me" · Who has access: "Anyone" ->
 *    Version: "New version" -> Click "Deploy" (approve permissions if asked).
 * =========================================================================
 */

var APP_VERSION = "5.5";
var OTP_TTL_SECONDS = 300;        // 5 minutes expiry
var RESEND_COOLDOWN_SEC = 30;     // 30 seconds between OTP resends
var MAX_SENDS_WINDOW_SEC = 900;   // 15 minutes rate-limit window
var MAX_SENDS_PER_WINDOW = 10;    // Max 10 OTPs per email per 15 min
var MAX_NOTIFY_PER_WINDOW = 60;   // Max 60 auto-notification emails per recipient per 15 min
var MAX_BATCH_PER_CALL = 15;      // Safe recipients per server-side batch_notify call
var BATCH_PACING_MS = 350;        // Delay between batch emails to avoid Gmail burst throttle
var BATCH_TIME_BUDGET_MS = 22000; // Stop gracefully before Web App gateway timeout
var MAX_VERIFY_ATTEMPTS = 5;      // Lock out OTP challenge after 5 wrong guesses

function doGet() {
  var quota = safeGetQuota();
  var effEmail = safeGetEffectiveEmail();
  return jsonResponse({
    ok: true,
    service: "You Nex Branded Auto-Email, OTP & Official PDF Mailer",
    version: APP_VERSION,
    mailAuthorized: quota >= 0,
    senderEmail: effEmail ? maskEmail(effEmail) : "",
    quotaRemaining: quota,
    features: [
      "universal_deliverability",
      "persistent_otp_fallback",
      "cooldown_sync",
      "burst_retry_pacing",
      "pdf_fallback_guard",
      "spam_proof_otp",
      "clean_sender_guard",
      "full_fit_brand_html",
      "white_a4_pdf_letterhead",
      "server_batch_notify",
      "quota_guard",
      "otp",
      "attendance",
      "corrections",
      "fees",
      "results",
      "notices",
      "teacher_alerts",
      "test_email",
      "cloudinary_delete"
    ],
    status: quota >= 0 ? "ready" : "authorization_required"
  });
}

function doPost(e) {
  try {
    var raw = "";
    if (e && e.postData && e.postData.contents) {
      raw = e.postData.contents;
    } else if (e && e.parameter && e.parameter.payload) {
      raw = e.parameter.payload;
    } else {
      raw = "{}";
    }
    var data = JSON.parse(raw);
    var action = String(data.action || "").trim().toLowerCase();

    if (action === "ping" || action === "diagnose") {
      var effEmail = safeGetEffectiveEmail();
      var quota = safeGetQuota();
      var cacheOk = testCacheHealth();
      return jsonResponse({
        ok: true,
        status: quota >= 0 ? "ready" : "authorization_required",
        version: APP_VERSION,
        mailAuthorized: quota >= 0,
        cacheAvailable: cacheOk,
        senderEmail: effEmail ? maskEmail(effEmail) : "",
        quotaRemaining: quota,
        warning: quota < 0
          ? "MailApp permission authorize nahi hai ya 'Execute as: Me' select nahi hai. Deploy -> Manage deployments -> Edit -> Execute as: Me -> New version deploy karein."
          : (quota === 0 ? "Gmail daily sending limit (100/day) poori ho gayi hai. 24 ghante me reset hoga." : "")
      });
    }
    if (action === "send") {
      return handleSendOtp(data);
    }
    if (action === "verify") {
      return handleVerifyOtp(data);
    }
    if (action === "notify") {
      return handleNotifyEmail(data);
    }
    if (action === "batch_notify") {
      return handleBatchNotify(data);
    }
    if (action === "delete_cloudinary_asset") {
      return handleDeleteCloudinaryAsset(data);
    }
    return jsonResponse({ ok: false, error: "Unsupported action." });
  } catch (err) {
    return jsonResponse({ ok: false, error: "Request failed: " + String(err && err.message ? err.message : err) });
  }
}

function safeGetEffectiveEmail() {
  try {
    return normalizeEmail(Session.getEffectiveUser().getEmail() || "");
  } catch (e) {
    return "";
  }
}

function testCacheHealth() {
  try {
    var c = CacheService.getScriptCache();
    if (!c) return false;
    c.put("_yn_ping", "1", 10);
    return true;
  } catch (e) {
    return false;
  }
}

function safeCacheGet(cache, key) {
  try {
    return cache ? cache.get(key) : null;
  } catch (e) {
    return null;
  }
}

function safeCachePut(cache, key, val, ttlSec) {
  try {
    if (cache) {
      cache.put(key, String(val), ttlSec);
      return true;
    }
  } catch (e) {
    // Fallback handled by caller
  }
  return false;
}

function safeCacheRemove(cache, key) {
  try {
    if (cache) cache.remove(key);
  } catch (e) {}
}

function cleanupExpiredOtpProps(props) {
  try {
    var all = props.getProperties();
    var now = Date.now();
    var keys = Object.keys(all);
    var cleaned = 0;
    for (var i = 0; i < keys.length && cleaned < 20; i++) {
      var k = keys[i];
      if (k.indexOf("otp_ch_") !== 0) continue;
      try {
        var rec = JSON.parse(all[k] || "{}");
        if (!rec.expiresAt || now > Number(rec.expiresAt) + 60000) {
          props.deleteProperty(k);
          cleaned++;
        }
      } catch (eParse) {
        props.deleteProperty(k);
        cleaned++;
      }
    }
  } catch (e) {}
}

function saveOtpChallenge(cache, key, recordJson, ttlSec) {
  var savedCache = safeCachePut(cache, key, recordJson, ttlSec);
  var savedProps = false;
  try {
    var props = PropertiesService.getScriptProperties();
    if (props) {
      props.setProperty(key, recordJson);
      savedProps = true;
      if (Math.random() < 0.25) cleanupExpiredOtpProps(props);
    }
  } catch (e) {}
  return savedCache || savedProps;
}

function loadOtpChallenge(cache, key) {
  var raw = safeCacheGet(cache, key);
  if (raw) return raw;
  try {
    var props = PropertiesService.getScriptProperties();
    return props ? props.getProperty(key) : null;
  } catch (e) {
    return null;
  }
}

function removeOtpChallenge(cache, key) {
  safeCacheRemove(cache, key);
  try {
    var props = PropertiesService.getScriptProperties();
    if (props) props.deleteProperty(key);
  } catch (e) {}
}

function classifyMailError(errMsg) {
  var m = String(errMsg || "");
  var lower = m.toLowerCase();
  if (/attachment|body size|too large|size limit|email total attachments/i.test(lower)) {
    return {
      quotaExhausted: false,
      transient: false,
      attachmentError: true,
      message: m
    };
  }
  if (/for one day|daily.*limit|quota|exceeded.*maximum.*emails|limit exceeded.*mail.*day/i.test(lower)) {
    return {
      quotaExhausted: true,
      transient: false,
      message: "Gmail daily email sending limit poori ho gayi hai (Free Gmail: ~100/day, naye account par aur kam). 24 ghante baad quota reset hoga."
    };
  }
  if (/too many times in a short time|service invoked too many|try utilities\.sleep|temporar|timed out|backend error/i.test(lower)) {
    return {
      quotaExhausted: false,
      transient: true,
      message: "Gmail temporary burst limit aaya. Kuch second baad dobara koshish karein."
    };
  }
  if (/invalid email|invalid.*address|bad.*recipient|recipient.*invalid/i.test(lower)) {
    return {
      quotaExhausted: false,
      transient: false,
      invalidEmail: true,
      message: "Recipient email address valid nahi hai: " + m
    };
  }
  if (/permission|authorization|not authorized|script\.send_mail|access denied/i.test(lower)) {
    return {
      quotaExhausted: false,
      transient: false,
      authError: true,
      message: "Apps Script ko Gmail send permission nahi mili hai. script.google.com me ek baar 'testMailPermission' run karke Allow karein aur 'Execute as: Me' ke saath New Version deploy karein."
    };
  }
  return {
    quotaExhausted: false,
    transient: false,
    message: m || "Email delivery failed"
  };
}

/**
 * Helper you can optionally run ONCE inside script.google.com editor
 * to force Google's OAuth permission prompt if MailApp was not authorized.
 */
function testMailPermission() {
  var q = safeGetQuota();
  var em = safeGetEffectiveEmail();
  Logger.log("You Nex Mailer v" + APP_VERSION + " | Sender: " + em + " | Remaining Daily Quota: " + q);
  return { ok: q >= 0, sender: em, quotaRemaining: q };
}

/**
 * High-deliverability sender with:
 *  - Clean RFC 5322 From name & ASCII-safe Subject
 *  - Automatic retry on Gmail burst-rate errors
 *  - Automatic PDF-free fallback if attachment causes send failure
 */
function sendEmailClean(mailOptions) {
  var cleanTo = normalizeEmail(mailOptions.to);
  if (!isValidEmail(cleanTo)) {
    return { ok: false, invalidEmail: true, error: "Valid recipient email address nahi hai." };
  }

  var cleanOpts = {
    to: cleanTo,
    subject: sanitizeHeaderSubject(mailOptions.subject || "Notification"),
    body: String(mailOptions.body || ""),
    htmlBody: String(mailOptions.htmlBody || ""),
    name: sanitizeSenderName(mailOptions.name || "You Nex")
  };
  var hasAttachment = Boolean(mailOptions.attachments && mailOptions.attachments.length);
  if (hasAttachment) {
    cleanOpts.attachments = mailOptions.attachments;
  }

  var maxAttempts = 3;
  var lastErr = null;
  var pdfFallback = false;

  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      MailApp.sendEmail(cleanOpts);
      return {
        ok: true,
        attempts: attempt,
        pdfAttached: Boolean(cleanOpts.attachments && cleanOpts.attachments.length),
        pdfFallback: pdfFallback
      };
    } catch (err) {
      var errMsg = String(err && err.message ? err.message : err);
      var info = classifyMailError(errMsg);
      lastErr = info;

      if (info.quotaExhausted || info.invalidEmail || info.authError) {
        return {
          ok: false,
          quotaExhausted: Boolean(info.quotaExhausted),
          invalidEmail: Boolean(info.invalidEmail),
          authError: Boolean(info.authError),
          error: info.message
        };
      }

      // If PDF attachment caused failure, drop attachment and retry immediately
      if (cleanOpts.attachments && (info.attachmentError || attempt === 2)) {
        delete cleanOpts.attachments;
        pdfFallback = true;
        try { Utilities.sleep(450); } catch (eS1) {}
        continue;
      }

      if (info.transient && attempt < maxAttempts) {
        try { Utilities.sleep(1000 * attempt); } catch (eS2) {}
        continue;
      }

      // Final fallback attempt without HTML if malformed HTML/size was rejected
      if (attempt < maxAttempts) {
        if (cleanOpts.attachments) {
          delete cleanOpts.attachments;
          pdfFallback = true;
        }
        try { Utilities.sleep(800); } catch (eS3) {}
        continue;
      }
    }
  }

  return {
    ok: false,
    quotaExhausted: Boolean(lastErr && lastErr.quotaExhausted),
    error: (lastErr && lastErr.message) || "Email send nahi ho saka."
  };
}

function safeGetQuota() {
  try {
    return Number(MailApp.getRemainingDailyQuota());
  } catch (e) {
    return -1;
  }
}

function sanitizeSenderName(name) {
  var raw = String(name || "You Nex").trim();
  // Never put an email address inside RFC 5322 From Display Name (triggers anti-phishing filters)
  if (!raw || raw.indexOf("@") !== -1) return "You Nex";
  var cleaned = raw
    .replace(/[\r\n<>",;\\()[\]:|]/g, " ")
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64);
  return cleaned || "You Nex";
}

function sanitizeHeaderSubject(subj) {
  return String(subj || "Notification")
    .replace(/[\r\n]+/g, " ")
    .replace(/\u20B9/g, "Rs. ")
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140) || "Notification";
}

function extractInstituteBranding(data) {
  var src = (data && data.institute && typeof data.institute === "object") ? data.institute : {};
  var d = (data && data.data && typeof data.data === "object") ? data.data : {};
  var rawBrand = sanitizeShort(data && data.brand ? data.brand : "You Nex", 60);
  var brandFallback = (rawBrand && rawBrand.indexOf("@") === -1) ? rawBrand : "You Nex";
  var rawName = sanitizeShort(src.name || (data && data.instituteName) || "", 90);
  if (rawName && rawName.indexOf("@") !== -1) rawName = "";
  if (!rawName || rawName.toLowerCase() === "coaching institute") {
    rawName = sanitizeShort(src.name || "", 90) || rawName || brandFallback;
  }
  var instName = (rawName && rawName.indexOf("@") === -1) ? rawName : brandFallback;
  var logoUrl = sanitizeSafeUrl(src.logoUrl || d.logoUrl || "");
  var city = sanitizeShort(src.city || src.address || d.city || "", 120);
  var mobile = sanitizeShort(src.mobile || src.helpline || d.helpline || "", 32);
  var instEmail = normalizeEmail(src.email || d.instituteEmail || "");
  if (!isValidEmail(instEmail)) instEmail = "";
  var owner = sanitizeShort(src.owner || src.director || d.director || "", 80);
  var tenantId = sanitizeShort(src.tenantId || src.id || d.tenantId || "", 36);
  var websiteUrl = sanitizeSafeUrl(src.websiteUrl || d.websiteUrl || "");

  var words = instName.replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
  var initials = words.length >= 2
    ? (words[0].charAt(0) + words[1].charAt(0)).toUpperCase()
    : instName.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
  if (!initials) initials = "IN";

  return {
    name: instName,
    brand: brandFallback,
    logoUrl: logoUrl,
    city: city,
    mobile: mobile,
    email: instEmail,
    owner: owner,
    tenantId: tenantId,
    websiteUrl: websiteUrl,
    initials: initials
  };
}

function fetchImageAsDataUri(url) {
  var safeUrl = sanitizeSafeUrl(url);
  if (!safeUrl || safeUrl.indexOf("https://") !== 0) return "";
  if (/^https:\/\/(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i.test(safeUrl)) {
    return "";
  }
  try {
    var cache = CacheService.getScriptCache();
    var cKey = "img_b64_" + sha256Hex(safeUrl).slice(0, 32);
    var cached = safeCacheGet(cache, cKey);
    if (cached) return cached;

    var resp = UrlFetchApp.fetch(safeUrl, {
      muteHttpExceptions: true,
      followRedirects: true
    });
    if (!resp || resp.getResponseCode() !== 200) return "";
    var blob = resp.getBlob();
    var ct = String(blob.getContentType() || "").toLowerCase().split(";")[0].trim();
    if (ct !== "image/png" && ct !== "image/jpeg" && ct !== "image/jpg" && ct !== "image/webp" && ct !== "image/gif") {
      return "";
    }
    var bytes = blob.getBytes();
    // Cap at 350KB so inline Base64 PDF stays compact & fast to convert
    if (!bytes || bytes.length === 0 || bytes.length > 350000) return "";
    var dataUri = "data:" + (ct === "image/jpg" ? "image/jpeg" : ct) + ";base64," + Utilities.base64Encode(bytes);
    if (dataUri.length < 90000) {
      safeCachePut(cache, cKey, dataUri, 1800);
    }
    return dataUri;
  } catch (e) {
    return "";
  }
}

/**
 * Clean, Full-Fit, High-Deliverability Brand Transactional Email Layout (v5.4)
 * Uses crisp CSS monogram header (zero external <img> hotlinks in email body
 * so free @gmail.com delivers reliably to ANY external Gmail/Yahoo/Outlook inbox).
 * Real institute logo & student passport photo remain embedded inside the A4 PDF.
 */
function buildBrandedEmailHtml(cfg) {
  var inst = cfg.inst;
  var accentColor = cfg.accentColor || "#111827";
  var statusColor = cfg.statusColor || accentColor;
  var statusLabel = cfg.statusLabel || "";
  var rightStamp = cfg.rightStamp || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd MMM yyyy");
  var heroValue = cfg.heroValue || "";
  var heroSub = cfg.heroSub || "";
  var heroIsCode = Boolean(cfg.heroIsCode);
  var heroColor = cfg.heroColor || "#111827";
  var greeting = cfg.greeting || "";
  var intro = cfg.intro || "";
  var rows = cfg.rows || [];
  var ctaLabel = cfg.ctaLabel || "";
  var ctaUrl = sanitizeSafeUrl(cfg.ctaUrl || "");
  var attachmentName = cfg.attachmentName || "";
  var footerNote = cfg.footerNote || "";

  // Zero external image hotlinks in HTML body for maximum cross-provider inbox delivery
  var brandLogoHtml =
    '<td style="width:42px;vertical-align:middle;padding-right:10px;">' +
      '<div style="width:36px;height:36px;background:#111827;border-radius:8px;text-align:center;line-height:36px;font-size:13px;font-weight:700;color:#ffffff;letter-spacing:0.5px;">' +
        escapeHtml(inst.initials) +
      '</div>' +
    '</td>';

  var headerSub = [inst.city, inst.mobile].filter(Boolean).join(" | ");

  var rowsHtml = rows.map(function (r) {
    return '<tr>' +
      '<td style="padding:10px 10px 10px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;font-size:13px;font-weight:500;text-align:left;white-space:nowrap;vertical-align:top;">' +
        escapeHtml(r[0]) +
      '</td>' +
      '<td style="padding:10px 0 10px 10px;border-bottom:1px solid #f3f4f6;color:#111827;font-size:13.5px;font-weight:600;text-align:right;vertical-align:top;word-break:break-word;">' +
        escapeHtml(r[1]) +
      '</td>' +
    '</tr>';
  }).join("");

  var heroSectionHtml = "";
  if (heroValue) {
    if (heroIsCode) {
      heroSectionHtml =
        '<div style="margin:18px 0 20px;padding:18px 16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;text-align:center;">' +
          '<div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;font-variant-numeric:tabular-nums;line-height:1.2;">' +
            escapeHtml(heroValue) +
          '</div>' +
          (heroSub ? '<div style="font-size:12px;color:#6b7280;margin-top:8px;">' + escapeHtml(heroSub) + '</div>' : '') +
        '</div>';
    } else {
      heroSectionHtml =
        '<div style="margin:12px 0 18px;">' +
          '<div style="font-size:26px;font-weight:700;color:' + heroColor + ';letter-spacing:-0.02em;line-height:1.2;font-variant-numeric:tabular-nums;">' +
            escapeHtml(heroValue) +
          '</div>' +
          (heroSub ? '<div style="font-size:13px;color:#6b7280;margin-top:5px;line-height:1.45;">' + escapeHtml(heroSub) + '</div>' : '') +
        '</div>';
    }
  }

  var attachmentHtml = attachmentName
    ? '<div style="margin-top:18px;padding:11px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;font-size:12.5px;color:#374151;line-height:1.5;">' +
        '<strong style="color:#111827;">PDF Attached:</strong> ' + escapeHtml(attachmentName) +
      '</div>'
    : '';

  var ctaHtml = ctaUrl
    ? '<div style="margin-top:20px;">' +
        '<a href="' + escapeHtml(ctaUrl) + '" style="display:inline-block;background:' + accentColor + ';color:#ffffff;text-decoration:none;font-weight:600;font-size:13.5px;padding:10px 20px;border-radius:8px;">' +
          escapeHtml(ctaLabel || "Open Portal") +
        '</a>' +
      '</div>'
    : '';

  var footerLine1 = [inst.owner ? ("Director: " + inst.owner) : "", inst.city].filter(Boolean).join(" | ");
  var footerLine2 = [
    inst.mobile ? ("Helpline: " + inst.mobile) : "",
    inst.email ? inst.email : "",
    inst.tenantId ? ("Code: " + inst.tenantId) : ""
  ].filter(Boolean).join(" | ");

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8" />' +
    '<meta name="viewport" content="width=device-width,initial-scale=1.0" />' +
    '<style>' +
      '@media only screen and (min-width:620px){' +
        '.yn-outer{background-color:#f4f5f7 !important;padding:24px 12px !important;}' +
        '.yn-card{border:1px solid #e5e7eb !important;border-radius:12px !important;overflow:hidden !important;}' +
        '.yn-pad{padding-left:26px !important;padding-right:26px !important;}' +
      '}' +
    '</style></head>' +
    '<body style="margin:0;padding:0;background-color:#ffffff;color:#111827;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica Neue,Arial,sans-serif;-webkit-text-size-adjust:100%;">' +
      '<table role="presentation" class="yn-outer" style="width:100%;border-collapse:collapse;background-color:#ffffff;">' +
        '<tr><td align="center" style="padding:0;">' +
          '<table role="presentation" class="yn-card" style="width:100%;max-width:600px;border-collapse:collapse;background-color:#ffffff;">' +
            '<tr><td style="height:3px;background:' + statusColor + ';font-size:0;line-height:0;">&nbsp;</td></tr>' +
            '<tr><td class="yn-pad" style="padding:18px 16px 14px;border-bottom:1px solid #e5e7eb;">' +
              '<table role="presentation" style="width:100%;border-collapse:collapse;"><tr>' +
                brandLogoHtml +
                '<td style="vertical-align:middle;">' +
                  '<div style="font-size:15.5px;font-weight:700;color:#111827;line-height:1.25;">' + escapeHtml(inst.name) + '</div>' +
                  (headerSub ? '<div style="font-size:11.5px;color:#6b7280;margin-top:2px;line-height:1.35;">' + escapeHtml(headerSub) + '</div>' : '') +
                '</td>' +
                '<td style="vertical-align:middle;text-align:right;white-space:nowrap;padding-left:8px;">' +
                  '<div style="font-size:11.5px;color:#6b7280;font-weight:500;">' + escapeHtml(rightStamp) + '</div>' +
                '</td>' +
              '</tr></table>' +
            '</td></tr>' +
            '<tr><td class="yn-pad" style="padding:22px 16px 24px;">' +
              (statusLabel ? (
                '<div style="font-size:11px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:' + statusColor + ';margin-bottom:6px;">' +
                  escapeHtml(statusLabel) +
                '</div>'
              ) : '') +
              heroSectionHtml +
              (greeting ? '<div style="font-size:14.5px;font-weight:600;color:#111827;margin:0 0 6px;">' + escapeHtml(greeting) + '</div>' : '') +
              (intro ? '<p style="margin:0 0 18px;font-size:14px;color:#4b5563;line-height:1.6;">' + escapeHtml(intro) + '</p>' : '') +
              (rowsHtml ? (
                '<table role="presentation" style="width:100%;border-collapse:collapse;border-top:1px solid #e5e7eb;margin-top:4px;">' +
                  rowsHtml +
                '</table>'
              ) : '') +
              attachmentHtml +
              ctaHtml +
              (footerNote ? '<p style="margin:18px 0 0;font-size:12.5px;color:#6b7280;line-height:1.55;">' + escapeHtml(footerNote) + '</p>' : '') +
            '</td></tr>' +
            '<tr><td class="yn-pad" style="padding:16px 16px 20px;background-color:#fafafa;border-top:1px solid #e5e7eb;">' +
              '<div style="font-size:13px;font-weight:700;color:#111827;">' + escapeHtml(inst.name) + '</div>' +
              (footerLine1 ? '<div style="font-size:12px;color:#6b7280;margin-top:4px;line-height:1.5;">' + escapeHtml(footerLine1) + '</div>' : '') +
              (footerLine2 ? '<div style="font-size:11.5px;color:#6b7280;margin-top:2px;line-height:1.5;">' + escapeHtml(footerLine2) + '</div>' : '') +
              '<div style="margin-top:10px;font-size:11px;color:#9ca3af;line-height:1.45;">' +
                'Official communication from ' + escapeHtml(inst.name) + '.' +
              '</div>' +
            '</td></tr>' +
          '</table>' +
        '</td></tr>' +
      '</table>' +
    '</body></html>'
  );
}

function buildCleanOtpHtml(inst, otp, purpose) {
  var subLine = [inst.city, inst.mobile ? ("Helpline: " + inst.mobile) : ""].filter(Boolean).join(" | ");
  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>' +
    '<body style="margin:0;padding:0;background:#ffffff;color:#111827;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;">' +
      '<table role="presentation" style="width:100%;max-width:560px;margin:0 auto;border-collapse:collapse;background:#ffffff;">' +
        '<tr><td style="padding:20px 16px 14px;border-bottom:1px solid #e5e7eb;">' +
          '<div style="font-size:16px;font-weight:700;color:#111827;">' + escapeHtml(inst.name) + '</div>' +
          (subLine ? '<div style="font-size:12px;color:#6b7280;margin-top:2px;">' + escapeHtml(subLine) + '</div>' : '') +
        '</td></tr>' +
        '<tr><td style="padding:22px 16px;">' +
          '<p style="margin:0 0 14px;font-size:14.5px;color:#374151;line-height:1.55;">Namaste,<br/>' + escapeHtml(purpose) + ' ke liye aapka 6-digit OTP neeche diya gaya hai:</p>' +
          '<div style="margin:16px 0 18px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;text-align:center;">' +
            '<div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;font-variant-numeric:tabular-nums;">' + escapeHtml(otp) + '</div>' +
            '<div style="font-size:12px;color:#6b7280;margin-top:6px;">Valid for 5 minutes</div>' +
          '</div>' +
          '<p style="margin:0;font-size:13px;color:#6b7280;line-height:1.5;">Agar aapne ye request nahi ki thi to is message ko ignore karein. Ye code kisi ke saath share na karein.</p>' +
        '</td></tr>' +
        '<tr><td style="padding:14px 16px;border-top:1px solid #f3f4f6;font-size:12px;color:#9ca3af;">' +
          escapeHtml(inst.name) + (inst.owner ? (" | " + escapeHtml(inst.owner)) : "") +
        '</td></tr>' +
      '</table>' +
    '</body></html>'
  );
}

function handleSendOtp(data) {
  var email = normalizeEmail(data.email);
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, error: "Valid email address enter karein." });
  }

  var quota = safeGetQuota();
  if (quota < 0) {
    return jsonResponse({
      ok: false,
      authError: true,
      quotaRemaining: -1,
      error: "Apps Script ko Gmail send permission nahi mili hai. script.google.com me 'Execute as: Me' ke saath New Version deploy karein."
    });
  }
  if (quota === 0) {
    return jsonResponse({
      ok: false,
      quotaExhausted: true,
      quotaRemaining: 0,
      error: "Gmail daily email limit (100/day) poori ho gayi hai. 24 ghante me quota reset hoga."
    });
  }

  var purpose = sanitizeShort(data.purpose || "Verification", 48);
  var inst = extractInstituteBranding(data);

  var cache = CacheService.getScriptCache();
  var emailHash = sha256Hex(email);
  var cooldownKey = "otp_cd_" + emailHash;
  var cooldownRaw = safeCacheGet(cache, cooldownKey);
  if (cooldownRaw) {
    var cdUntil = Number(cooldownRaw);
    var cdLeft = (cdUntil > Date.now())
      ? Math.max(1, Math.min(RESEND_COOLDOWN_SEC, Math.ceil((cdUntil - Date.now()) / 1000)))
      : RESEND_COOLDOWN_SEC;
    return jsonResponse({
      ok: false,
      code: "COOLDOWN",
      cooldownRemainingSec: cdLeft,
      error: "Kripya naya OTP bhejne se pehle " + cdLeft + " seconds pratiksha karein."
    });
  }

  var rateKey = "otp_rl_" + emailHash;
  var sentCount = Number(safeCacheGet(cache, rateKey) || 0);
  if (sentCount >= MAX_SENDS_PER_WINDOW) {
    return jsonResponse({ ok: false, error: "Bahut zyada OTP requests ho gayi hain. 15 minute baad koshish karein." });
  }

  var otp = generateSixDigitOtp();
  var challengeId = Utilities.getUuid().replace(/-/g, "");
  var salt = Utilities.getUuid().replace(/-/g, "");
  var otpHash = sha256Hex(otp + "|" + email + "|" + purpose + "|" + salt);

  var record = {
    email: email,
    purpose: purpose,
    salt: salt,
    otpHash: otpHash,
    attempts: 0,
    expiresAt: Date.now() + (OTP_TTL_SECONDS * 1000)
  };

  var chKey = "otp_ch_" + challengeId;
  var stored = saveOtpChallenge(cache, chKey, JSON.stringify(record), OTP_TTL_SECONDS);
  if (!stored) {
    return jsonResponse({ ok: false, error: "OTP session store nahi ho saki. Dobara try karein." });
  }

  var subject = inst.name + " OTP: " + otp;
  var plainBody =
    "Namaste,\n\n" +
    purpose + " ke liye aapka 6-digit OTP hai: " + otp + "\n\n" +
    "Ye OTP 5 minute tak valid hai. Kripya ise kisi ke saath share na karein.\n\n" +
    inst.name + (inst.city ? ("\n" + inst.city) : "") + (inst.mobile ? ("\nHelpline: " + inst.mobile) : "");

  var htmlBody = buildCleanOtpHtml(inst, otp, purpose);

  var sendRes = sendEmailClean({
    to: email,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: sanitizeSenderName(inst.name)
  });

  if (!sendRes.ok) {
    removeOtpChallenge(cache, chKey);
    return jsonResponse({
      ok: false,
      quotaExhausted: Boolean(sendRes.quotaExhausted),
      authError: Boolean(sendRes.authError),
      quotaRemaining: safeGetQuota(),
      error: sendRes.error || "OTP email send nahi ho saka."
    });
  }

  var nextCdUntil = Date.now() + (RESEND_COOLDOWN_SEC * 1000);
  safeCachePut(cache, cooldownKey, String(nextCdUntil), RESEND_COOLDOWN_SEC);
  safeCachePut(cache, rateKey, String(sentCount + 1), MAX_SENDS_WINDOW_SEC);

  return jsonResponse({
    ok: true,
    challengeId: challengeId,
    maskedEmail: maskEmail(email),
    expiresInSec: OTP_TTL_SECONDS,
    cooldownSec: RESEND_COOLDOWN_SEC,
    quotaRemaining: safeGetQuota()
  });
}

function handleVerifyOtp(data) {
  var email = normalizeEmail(data.email);
  var purpose = sanitizeShort(data.purpose || "Verification", 48);
  var challengeId = String(data.challengeId || "").replace(/[^a-zA-Z0-9]/g, "");
  var otp = String(data.otp || "").replace(/\D/g, "");

  if (!challengeId || otp.length !== 6) {
    return jsonResponse({ ok: false, error: "6-digit valid OTP enter karein." });
  }

  var cache = CacheService.getScriptCache();
  var key = "otp_ch_" + challengeId;
  var raw = loadOtpChallenge(cache, key);
  if (!raw) {
    return jsonResponse({ ok: false, error: "OTP expire ho chuka hai ya invalid hai. Naya OTP bhejein." });
  }

  var record = JSON.parse(raw);
  if (Date.now() > Number(record.expiresAt || 0)) {
    removeOtpChallenge(cache, key);
    return jsonResponse({ ok: false, error: "OTP expire ho chuka hai. Kripya Resend karein." });
  }

  if (record.email !== email || record.purpose !== purpose) {
    return jsonResponse({ ok: false, error: "OTP session mismatch. Dobara OTP request karein." });
  }

  if (Number(record.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
    removeOtpChallenge(cache, key);
    return jsonResponse({ ok: false, error: "Bahut zyada galat attempts. Naya OTP bhejein." });
  }

  var expectedHash = sha256Hex(otp + "|" + email + "|" + purpose + "|" + record.salt);
  if (!constantTimeEqual(expectedHash, record.otpHash)) {
    record.attempts = Number(record.attempts || 0) + 1;
    var remainingSec = Math.max(15, Math.ceil((record.expiresAt - Date.now()) / 1000));
    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      removeOtpChallenge(cache, key);
      return jsonResponse({ ok: false, error: "5 galat attempts ke baad OTP cancel ho gaya. Naya OTP bhejein." });
    }
    saveOtpChallenge(cache, key, JSON.stringify(record), remainingSec);
    return jsonResponse({
      ok: false,
      error: "Galat OTP. " + (MAX_VERIFY_ATTEMPTS - record.attempts) + " attempts bache hain."
    });
  }

  removeOtpChallenge(cache, key);

  var token = sha256Hex(challengeId + "|" + email + "|" + Date.now() + "|" + Utilities.getUuid()).slice(0, 32);
  return jsonResponse({
    ok: true,
    verified: true,
    email: email,
    purpose: purpose,
    verificationToken: token,
    verifiedAt: Date.now()
  });
}

function pdfSafeText(str) {
  return String(str || "").replace(/\u20B9/g, "Rs. ");
}

/**
 * Authentic Print-Ready White A4 Official Institute Letterhead PDF (v5.4)
 * Embeds registered Institute Logo & Student Passport Photo via Base64 (<=350KB each).
 */
function buildOfficialPdfBlob(cfg) {
  var inst = cfg.inst;
  var docTitle = sanitizeShort(cfg.docTitle || "OFFICIAL CONFIRMATION", 80);
  var docSub = sanitizeShort(cfg.docSub || "Official Registered Institute Record", 110);
  var badgeText = sanitizeShort(cfg.badgeText || "VERIFIED", 40);
  var accentColor = cfg.accentColor || "#111827";
  var heroLabel = sanitizeShort(cfg.heroLabel || "", 50);
  var heroValue = sanitizeShort(cfg.heroValue || "", 50);
  var heroSub = sanitizeShort(cfg.heroSub || "", 90);
  var rows = cfg.rows || [];
  var note = sanitizeShort(cfg.note || "", 360);
  var fileName = String(cfg.fileName || "Document").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) || "Document";
  var issuedOn = Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy, hh:mm a");

  var logoDataUri = inst.logoUrl ? fetchImageAsDataUri(inst.logoUrl) : "";
  var photoDataUri = cfg.studentPhotoUrl ? fetchImageAsDataUri(cfg.studentPhotoUrl) : "";

  var logoCellHtml = logoDataUri
    ? '<td style="width:72px;vertical-align:middle;padding-right:14px;">' +
        '<img src="' + logoDataUri + '" style="width:62px;height:62px;object-fit:contain;display:block;border:1px solid #e5e7eb;border-radius:6px;padding:3px;background:#ffffff;" />' +
      '</td>'
    : '<td style="width:62px;vertical-align:middle;padding-right:12px;">' +
        '<div style="width:52px;height:52px;background:#111827;border-radius:8px;text-align:center;line-height:52px;font-size:19px;font-weight:800;color:#ffffff;letter-spacing:1px;">' +
          escapeHtml(inst.initials) +
        '</div>' +
      '</td>';

  var instLines = [];
  if (inst.city) instLines.push(inst.city);
  var contactRow = [];
  if (inst.mobile) contactRow.push("Helpline: " + inst.mobile);
  if (inst.email) contactRow.push("Email: " + inst.email);
  if (inst.tenantId) contactRow.push("Reg. Code: " + inst.tenantId);
  if (contactRow.length) instLines.push(contactRow.join("  |  "));
  if (inst.websiteUrl) instLines.push("Website: " + inst.websiteUrl.replace(/^https?:\/\//i, ""));

  var trHtml = rows.map(function (r, idx) {
    var bg = (idx % 2 === 1) ? "#fafafa" : "#ffffff";
    return '<tr style="background:' + bg + ';">' +
      '<td style="padding:9px 12px;border-bottom:1px solid #e5e7eb;border-right:1px solid #e5e7eb;color:#4b5563;font-size:11.5px;font-weight:700;width:36%;">' + escapeHtml(pdfSafeText(r[0])) + '</td>' +
      '<td style="padding:9px 12px;border-bottom:1px solid #e5e7eb;color:#111827;font-size:12px;font-weight:700;">' + escapeHtml(pdfSafeText(r[1])) + '</td>' +
    '</tr>';
  }).join("");

  var pdfHtml =
    '<!DOCTYPE html><html><head><meta charset="UTF-8" />' +
    '<style>' +
      '@page { size: A4 portrait; margin: 12mm; }' +
      'body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 0; background: #ffffff; }' +
    '</style></head><body>' +
    '<div style="border:1.5px solid #111827;background:#ffffff;">' +
      '<div style="height:4px;background:' + accentColor + ';"></div>' +
      '<div style="padding:20px 24px 22px;">' +
        '<table style="width:100%;border-collapse:collapse;margin-bottom:12px;"><tr>' +
          logoCellHtml +
          '<td style="vertical-align:middle;">' +
            '<div style="font-size:21px;font-weight:800;color:#111827;text-transform:uppercase;letter-spacing:0.4px;line-height:1.2;">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +
            instLines.map(function (ln, i) {
              return '<div style="font-size:' + (i === 0 ? "11.5px" : "10px") + ';color:' + (i === 0 ? "#374151" : "#6b7280") + ';margin-top:3px;">' + escapeHtml(pdfSafeText(ln)) + '</div>';
            }).join("") +
          '</td>' +
        '</tr></table>' +
        '<div style="height:2px;background:#111827;margin-bottom:2px;"></div>' +
        '<div style="height:1px;background:#9ca3af;margin-bottom:16px;"></div>' +
        '<table style="width:100%;border-collapse:collapse;margin-bottom:14px;">' +
          '<tr>' +
            '<td style="vertical-align:middle;">' +
              '<div style="font-size:15.5px;font-weight:800;color:#111827;letter-spacing:0.3px;">' + escapeHtml(pdfSafeText(docTitle)) + '</div>' +
              '<div style="font-size:10.5px;color:#6b7280;margin-top:2px;">' + escapeHtml(pdfSafeText(docSub)) + ' | Issued: ' + escapeHtml(issuedOn) + '</div>' +
            '</td>' +
            '<td style="text-align:right;vertical-align:middle;">' +
              '<div style="display:inline-block;padding:5px 12px;border:1.5px solid ' + accentColor + ';color:' + accentColor + ';font-size:10px;font-weight:800;letter-spacing:0.8px;border-radius:4px;">' + escapeHtml(pdfSafeText(badgeText)) + '</div>' +
            '</td>' +
          '</tr>' +
        '</table>' +
        (heroValue ? (
          '<table style="width:100%;border-collapse:collapse;margin:10px 0 18px;">' +
            '<tr>' +
              '<td style="background:#f9fafb;border:1px solid #d1d5db;border-left:4px solid ' + accentColor + ';padding:13px 16px;vertical-align:middle;">' +
                '<div style="font-size:9.5px;font-weight:700;color:#6b7280;letter-spacing:0.9px;text-transform:uppercase;">' + escapeHtml(pdfSafeText(heroLabel)) + '</div>' +
                '<div style="font-size:24px;font-weight:800;color:#111827;margin-top:3px;line-height:1.2;">' + escapeHtml(pdfSafeText(heroValue)) + '</div>' +
                (heroSub ? '<div style="font-size:11px;color:#4b5563;margin-top:4px;">' + escapeHtml(pdfSafeText(heroSub)) + '</div>' : '') +
              '</td>' +
              (photoDataUri ? (
                '<td style="width:92px;padding-left:14px;vertical-align:middle;text-align:right;">' +
                  '<div style="display:inline-block;border:1px solid #9ca3af;padding:3px;background:#ffffff;">' +
                    '<img src="' + photoDataUri + '" style="width:74px;height:86px;object-fit:cover;display:block;" />' +
                  '</div>' +
                '</td>'
              ) : '') +
            '</tr>' +
          '</table>'
        ) : '') +
        '<table style="width:100%;border-collapse:collapse;border:1px solid #d1d5db;margin-top:4px;">' + trHtml + '</table>' +
        (note ? (
          '<div style="margin-top:16px;padding:10px 12px;background:#f9fafb;border:1px solid #e5e7eb;font-size:11px;color:#374151;line-height:1.55;">' +
            '<strong>Note:</strong> ' + escapeHtml(pdfSafeText(note)) +
          '</div>'
        ) : '') +
        '<table style="width:100%;border-collapse:collapse;margin-top:38px;">' +
          '<tr>' +
            '<td style="font-size:10px;color:#6b7280;vertical-align:bottom;line-height:1.55;width:58%;">' +
              '<div style="font-weight:700;color:#111827;font-size:11px;">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +
              (inst.city ? '<div>' + escapeHtml(pdfSafeText(inst.city)) + '</div>' : '') +
              (inst.mobile || inst.email ? '<div>' + escapeHtml(pdfSafeText([inst.mobile ? ("Helpline: " + inst.mobile) : "", inst.email ? ("Email: " + inst.email) : ""].filter(Boolean).join(" | "))) + '</div>' : '') +
              '<div style="margin-top:4px;color:#9ca3af;">Computer-generated official document | Valid without physical stamp</div>' +
            '</td>' +
            '<td style="text-align:right;vertical-align:bottom;width:42%;">' +
              '<div style="display:inline-block;border-top:1.2px solid #111827;padding-top:6px;min-width:175px;text-align:center;">' +
                '<div style="font-size:11.5px;font-weight:800;color:#111827;">' + escapeHtml(pdfSafeText(inst.owner || "Authorized Signatory")) + '</div>' +
                '<div style="font-size:10px;color:#4b5563;margin-top:2px;">Director / Authorized Signatory</div>' +
                '<div style="font-size:10px;color:#6b7280;margin-top:1px;">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +
              '</div>' +
            '</td>' +
          '</tr>' +
        '</table>' +
      '</div>' +
    '</div>' +
    '</body></html>';

  return Utilities.newBlob(pdfHtml, "text/html", fileName + ".html")
    .getAs("application/pdf")
    .setName(fileName + ".pdf");
}

function handleNotifyEmail(data) {
  var result = deliverSingleNotification(data);
  if (!result.ok) {
    return jsonResponse(result);
  }
  return jsonResponse({
    ok: true,
    sent: true,
    pdfAttached: Boolean(result.pdfAttached),
    pdfFallback: Boolean(result.pdfFallback),
    template: result.template,
    maskedEmail: result.maskedEmail,
    quotaRemaining: safeGetQuota()
  });
}

function handleBatchNotify(data) {
  var rawItems = Array.isArray(data && data.items) ? data.items : [];
  if (!rawItems.length) {
    return jsonResponse({ ok: true, sentCount: 0, failedCount: 0, failedList: [], quotaRemaining: safeGetQuota() });
  }
  var initialQuota = safeGetQuota();
  if (initialQuota < 0) {
    return jsonResponse({
      ok: false,
      authError: true,
      quotaRemaining: -1,
      error: "Apps Script ko Gmail send permission nahi mili hai. script.google.com me 'Execute as: Me' ke saath New Version deploy karein."
    });
  }
  if (initialQuota === 0) {
    return jsonResponse({
      ok: true,
      sentCount: 0,
      failedCount: rawItems.length,
      failedList: [{ email: "all", error: "Gmail daily email limit (100/day) poori ho gayi hai." }],
      quotaExhausted: true,
      quotaRemaining: 0
    });
  }

  var limit = Math.min(rawItems.length, MAX_BATCH_PER_CALL);
  var sentCount = 0;
  var failedCount = 0;
  var failedList = [];
  var quotaExhausted = false;
  var timedOut = false;
  var processedCount = 0;
  var startedAt = Date.now();

  for (var i = 0; i < limit; i++) {
    // Graceful time-budget check so Apps Script never hits HTTP gateway timeout
    if (i > 0 && (Date.now() - startedAt) >= BATCH_TIME_BUDGET_MS) {
      timedOut = true;
      break;
    }

    var item = rawItems[i] || {};
    var merged = {
      email: item.email,
      template: item.template || data.template || "general_notice",
      brand: item.brand || data.brand || "You Nex",
      instituteName: item.instituteName || data.instituteName || "",
      institute: item.institute || data.institute || {},
      data: item.data || {}
    };

    processedCount = i + 1;

    try {
      var res = deliverSingleNotification(merged);
      if (res && res.ok) {
        sentCount++;
      } else {
        failedCount++;
        if (res && res.quotaExhausted) {
          quotaExhausted = true;
          failedList.push({ email: maskEmail(normalizeEmail(item.email || "")), error: res.error || "Daily quota exhausted" });
          failedCount += (limit - 1 - i);
          processedCount = limit;
          break;
        }
        if (failedList.length < 25) {
          failedList.push({ email: maskEmail(normalizeEmail(item.email || "")), error: (res && res.error) || "Delivery failed" });
        }
      }
    } catch (itemErr) {
      var errInfo = classifyMailError(itemErr && itemErr.message ? itemErr.message : itemErr);
      failedCount++;
      if (errInfo.quotaExhausted) {
        quotaExhausted = true;
        failedList.push({ email: maskEmail(normalizeEmail(item.email || "")), error: errInfo.message });
        failedCount += (limit - 1 - i);
        processedCount = limit;
        break;
      }
      if (failedList.length < 25) {
        failedList.push({ email: maskEmail(normalizeEmail(item.email || "")), error: errInfo.message });
      }
    }

    // Pace sends to prevent Gmail's per-second burst throttle
    if (i + 1 < limit) {
      try { Utilities.sleep(BATCH_PACING_MS); } catch (eSleep) {}
    }
  }

  return jsonResponse({
    ok: true,
    sentCount: sentCount,
    failedCount: failedCount,
    processedCount: processedCount,
    remainingStartIndex: timedOut ? processedCount : -1,
    timedOut: timedOut,
    failedList: failedList,
    quotaExhausted: quotaExhausted,
    quotaRemaining: safeGetQuota()
  });
}

function deliverSingleNotification(data) {
  var email = normalizeEmail(data.email);
  if (!isValidEmail(email)) {
    return { ok: false, invalidEmail: true, error: "Valid recipient email required." };
  }

  var quota = safeGetQuota();
  if (quota < 0) {
    return {
      ok: false,
      authError: true,
      quotaRemaining: -1,
      error: "Apps Script ko Gmail send permission nahi mili hai. script.google.com me 'Execute as: Me' ke saath New Version deploy karein."
    };
  }
  if (quota === 0) {
    return {
      ok: false,
      quotaExhausted: true,
      quotaRemaining: 0,
      error: "Gmail daily email limit (100/day) poori ho gayi hai. 24 ghante me quota reset hoga."
    };
  }

  var cache = CacheService.getScriptCache();
  var nRateKey = "ntf_rl_" + sha256Hex(email);
  var nCount = Number(safeCacheGet(cache, nRateKey) || 0);
  if (nCount >= MAX_NOTIFY_PER_WINDOW) {
    return { ok: false, error: "Is email par 15 minute me maximum notifications (" + MAX_NOTIFY_PER_WINDOW + ") bheji ja chuki hain. Thodi der baad try karein." };
  }

  var template = sanitizeShort(data.template || "admission_submitted", 40).toLowerCase();
  var inst = extractInstituteBranding(data);
  var d = (data.data && typeof data.data === "object") ? data.data : {};

  var stuName = sanitizeShort(d.studentName || "Student", 80);
  var father = sanitizeShort(d.father || "", 80);
  var mother = sanitizeShort(d.mother || "", 80);
  var mobile = sanitizeShort(d.mobile || "", 30);
  var dob = sanitizeShort(d.dob || "", 25);
  var gender = sanitizeShort(d.gender || "", 20);
  var address = sanitizeShort(d.address || "", 160);
  var studentPhotoUrl = sanitizeSafeUrl(d.studentPhotoUrl || d.photoUrl || "");

  var refNo = sanitizeShort(d.refNo || "", 40);
  var rollNo = sanitizeShort(d.rollNo || "", 30);
  var course = sanitizeShort(d.course || "", 80);
  var batch = sanitizeShort(d.batch || "", 80);
  var tenantId = sanitizeShort(d.tenantId || inst.tenantId || "", 36);
  var corId = sanitizeShort(d.corId || "", 40);
  var remark = sanitizeShort(d.remark || d.note || "", 260);
  var changesText = sanitizeShort(d.changesSummary || "", 450);
  var trackerUrl = sanitizeSafeUrl(d.trackerUrl || "");
  var loginUrl = sanitizeSafeUrl(d.loginUrl || "");
  var feeSummary = sanitizeShort(d.feeSummary || "", 140);
  var dateStr = sanitizeShort(d.date || d.dueDate || "", 30);
  var timeStr = sanitizeShort(d.time || "", 30);
  var statusStr = sanitizeShort(d.status || "", 40);
  var receiptId = sanitizeShort(d.receiptId || "", 40);
  var rawPaid = d.amountPaid !== undefined && d.amountPaid !== "" ? d.amountPaid : (d.amount !== undefined ? d.amount : "");
  var amountPaid = sanitizeShort(rawPaid, 40);
  var paymentMode = sanitizeShort(d.paymentMode || d.mode || "", 30);
  var rawDue = d.remainingDue !== undefined && d.remainingDue !== "" ? d.remainingDue : (d.dueAmount !== undefined ? d.dueAmount : "");
  var remainingDue = sanitizeShort(rawDue, 40);
  var autoDisc = Number(d.discount || 0) > 0 ? ("Rs. " + d.discount + (d.couponCode ? " (" + d.couponCode + ")" : "")) : "";
  var discountText = sanitizeShort(d.discountText || autoDisc, 80);
  var examName = sanitizeShort(d.examName || "", 90);
  var subject = sanitizeShort(d.subject || "", 80);
  var scoreText = sanitizeShort(d.scoreText || d.score || "", 60);
  var rankText = sanitizeShort(d.rankText || d.rank || "", 40);
  var rawPct = d.attPct || (d.overallPct !== undefined && d.overallPct !== "" ? (String(d.overallPct).indexOf("%") >= 0 ? d.overallPct : (d.overallPct + "%")) : "");
  var attPct = sanitizeShort(rawPct, 30);
  var markedBy = sanitizeShort(d.markedBy || d.signatory || "", 50);
  var noticeTitle = sanitizeShort(d.noticeTitle || d.title || "", 100);
  var noticeBody = sanitizeShort(d.noticeBody || d.message || "", 600);

  var mailSubject = "";
  var statusLabel = "";
  var statusColor = "#1d4ed8";
  var accentColor = "#111827";
  var heroValue = "";
  var heroSub = "";
  var heroColor = "#111827";
  var greeting = "Hi " + stuName + ",";
  var intro = "";
  var rows = [];
  var ctaLabel = "";
  var ctaUrl = "";
  var footerNote = "";
  var pdfCfg = null;

  if (template === "admission_submitted") {
    mailSubject = "Application Received" + (refNo ? (" (" + refNo + ")") : "") + " - " + inst.name;
    statusLabel = "APPLICATION RECEIVED";
    statusColor = "#b45309";
    accentColor = "#111827";
    heroValue = refNo || "Submitted";
    heroSub = "Pending review by " + inst.name;
    intro = "Your online admission application has been submitted. Save this reference number to track live approval status or request corrections.";
    if (father) rows.push(["Father's Name", father]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Preferred Batch", batch]);
    if (feeSummary) rows.push(["Fee Summary", feeSummary]);
    rows.push(["Status", "Pending Admin Approval"]);
    ctaLabel = "Track Application Status";
    ctaUrl = trackerUrl || inst.websiteUrl;
    footerNote = "Once approved, your Official Roll Number and Admission Confirmation PDF will be emailed automatically.";

  } else if (template === "admission_approved") {
    mailSubject = "Admission Confirmed" + (rollNo ? (" - Roll No. " + rollNo) : "") + " | " + inst.name;
    statusLabel = "ADMISSION CONFIRMED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = rollNo ? ("Roll No. " + rollNo) : "Confirmed";
    heroSub = [course, batch].filter(Boolean).join(" | ");
    intro = "Congratulations! Your admission to " + inst.name + " is confirmed. Your Admission Confirmation Letter PDF is attached below.";
    if (refNo) rows.push(["Reference No", refNo]);
    if (father) rows.push(["Father's Name", father]);
    if (mother) rows.push(["Mother's Name", mother]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Batch", batch]);
    if (feeSummary) rows.push(["Fee Details", feeSummary]);
    if (dateStr) rows.push(["Admission Date", dateStr]);
    if (tenantId) rows.push(["Institute Code", tenantId]);
    ctaLabel = "Open Student Portal";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;
    footerNote = "Sign in to the Student App using this email (" + email + ") via OTP or password to view attendance, fees, and results.";

    var pdfRows = [
      ["Student Full Name", stuName],
      ["Official Roll Number", rollNo || "Issued"]
    ];
    if (refNo) pdfRows.push(["Admission Reference No", refNo]);
    if (father) pdfRows.push(["Father / Guardian Name", father]);
    if (mother) pdfRows.push(["Mother's Name", mother]);
    if (gender || dob) pdfRows.push(["Gender / DOB", [gender, dob].filter(Boolean).join(" | ")]);
    if (mobile) pdfRows.push(["Mobile Number", mobile]);
    pdfRows.push(["Registered Email", email]);
    if (course) pdfRows.push(["Course Enrolled", course]);
    if (batch) pdfRows.push(["Assigned Batch", batch]);
    if (feeSummary) pdfRows.push(["Fee Summary", feeSummary]);
    if (address) pdfRows.push(["Address", address]);
    pdfRows.push(["Admission Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")]);
    if (tenantId) pdfRows.push(["Institute Code", tenantId]);

    pdfCfg = {
      inst: inst,
      docTitle: "ADMISSION CONFIRMATION LETTER",
      docSub: "Official Student Enrollment & Roll Number Allotment",
      badgeText: "CONFIRMED",
      accentColor: "#15803d",
      heroLabel: "OFFICIAL ROLL NUMBER",
      heroValue: "Roll No. " + (rollNo || refNo || "Issued"),
      heroSub: [course, batch].filter(Boolean).join(" | "),
      studentPhotoUrl: studentPhotoUrl,
      rows: pdfRows,
      note: "Log in to the Student App with your registered email (" + email + ") to access daily attendance, fee receipts, notices, and exam results.",
      fileName: "Admission_Confirmation_" + (rollNo || refNo || stuName)
    };

  } else if (template === "admission_rejected") {
    mailSubject = "Admission Update" + (refNo ? (" (" + refNo + ")") : "") + " - " + inst.name;
    statusLabel = "APPLICATION UPDATE";
    statusColor = "#b91c1c";
    accentColor = "#111827";
    heroValue = refNo || "Update";
    heroSub = "Action needed from institute office";
    intro = "There is an update from " + inst.name + " regarding your admission application.";
    if (course) rows.push(["Course", course]);
    if (remark) rows.push(["Admin Remark", remark]);
    ctaLabel = "Check Status";
    ctaUrl = trackerUrl || inst.websiteUrl;

  } else if (template === "correction_submitted") {
    mailSubject = "Correction Request Logged" + (corId ? (" (" + corId + ")") : "") + " - " + inst.name;
    statusLabel = "CORRECTION UNDER REVIEW";
    statusColor = "#1d4ed8";
    accentColor = "#111827";
    heroValue = corId || "Logged";
    heroSub = "Submitted for admin verification";
    intro = "We have received your form correction request. Track live approval status anytime using your Correction ID.";
    if (refNo) rows.push(["Ref / Roll No", refNo]);
    if (changesText) rows.push(["Requested Fields", changesText]);
    if (remark) rows.push(["Reason", remark]);
    ctaLabel = "Track Correction Status";
    ctaUrl = trackerUrl || inst.websiteUrl;

  } else if (template === "correction_approved") {
    mailSubject = "Correction Approved" + (corId ? (" (" + corId + ")") : "") + " - " + inst.name;
    statusLabel = "RECORD UPDATED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = corId || "Approved";
    heroSub = "Approved & applied to student record";
    intro = "Your requested profile changes have been verified and updated in " + inst.name + "'s official records.";
    if (refNo) rows.push(["Ref / Roll No", refNo]);
    if (changesText) rows.push(["Updated Fields", changesText]);
    if (remark) rows.push(["Admin Note", remark]);
    ctaLabel = "View Updated Record";
    ctaUrl = trackerUrl || inst.websiteUrl;

    pdfCfg = {
      inst: inst,
      docTitle: "CORRECTION CONFIRMATION SLIP",
      docSub: "Official Student Record Update Confirmation",
      badgeText: "UPDATED",
      accentColor: "#15803d",
      heroLabel: "CORRECTION ID",
      heroValue: corId || "Approved",
      heroSub: "Applied on " + (dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")),
      studentPhotoUrl: studentPhotoUrl,
      rows: [
        ["Student Name", stuName],
        ["Ref / Roll No", refNo || rollNo || "-"],
        ["Registered Email", email],
        ["Updated Fields", changesText || "Student Profile Updated"],
        ["Status", "Approved & Synced"],
        ["Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")]
      ],
      note: "Updated details are now synced across institute records, ID card, and the Student App.",
      fileName: "Correction_Approved_" + (corId || stuName)
    };

  } else if (template === "correction_rejected") {
    mailSubject = "Correction Update" + (corId ? (" (" + corId + ")") : "") + " - " + inst.name;
    statusLabel = "CORRECTION DECLINED";
    statusColor = "#b91c1c";
    accentColor = "#111827";
    heroValue = corId || "Update";
    heroSub = "Review remark attached below";
    intro = "Your correction request could not be approved. Please check the admin remark below or contact the institute office.";
    if (refNo) rows.push(["Ref / Roll No", refNo]);
    if (changesText) rows.push(["Requested Fields", changesText]);
    if (remark) rows.push(["Admin Remark", remark]);
    ctaLabel = "View Status";
    ctaUrl = trackerUrl || inst.websiteUrl;

  } else if (template === "attendance_marked") {
    var attStatus = statusStr || "Present";
    var stUp = String(attStatus).toUpperCase();
    var isAbs = stUp === "ABSENT";
    var isLate = stUp === "LATE";
    var isLeave = stUp === "LEAVE";
    statusColor = isAbs ? "#dc2626" : (isLate ? "#b45309" : (isLeave ? "#1d4ed8" : "#15803d"));
    heroColor = statusColor;
    statusLabel = "DAILY ATTENDANCE";
    mailSubject = "Attendance: " + attStatus + " - " + stuName + " (" + (dateStr || "Today") + ") | " + inst.name;
    heroValue = attStatus;
    heroSub = [dateStr || "Today", batch, attPct ? ("Overall " + attPct) : ""].filter(Boolean).join(" | ");
    intro = isAbs
      ? ("Attendance alert: " + stuName + " was marked Absent for class on " + (dateStr || "today") + ".")
      : ("Attendance for " + stuName + " has been recorded as " + attStatus + " for " + (dateStr || "today") + ".");
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (batch) rows.push(["Batch", batch]);
    if (course) rows.push(["Course", course]);
    if (subject) rows.push(["Subject", subject]);
    if (timeStr) rows.push(["Time", timeStr]);
    if (attPct) rows.push(["Overall Attendance", attPct]);
    if (markedBy) rows.push(["Marked By", markedBy]);
    ctaLabel = "View Attendance";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;
    footerNote = isAbs ? "Please inform the institute office if this absence was planned." : "";

  } else if (template === "fee_receipt") {
    var paidLabel = amountPaid || "0";
    mailSubject = "Fee Receipt Rs. " + paidLabel + (receiptId ? (" (#" + receiptId + ")") : "") + " - " + inst.name;
    statusLabel = "PAYMENT CONFIRMED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = "Rs. " + paidLabel;
    heroSub = (receiptId ? ("Receipt #" + receiptId) : "Fee Payment") + (paymentMode ? (" | Paid via " + paymentMode) : "");
    intro = "Thank you for your fee payment to " + inst.name + ". Here is your payment summary, with the official PDF receipt attached.";
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Batch", batch]);
    rows.push(["Amount Paid", "Rs. " + paidLabel]);
    if (paymentMode) rows.push(["Payment Mode", paymentMode]);
    if (discountText) rows.push(["Discount", discountText]);
    if (remainingDue !== "") rows.push(["Balance Due", "Rs. " + remainingDue]);
    if (dateStr) rows.push(["Payment Date", dateStr]);
    ctaLabel = "View Fee Ledger";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

    pdfCfg = {
      inst: inst,
      docTitle: "FEE PAYMENT RECEIPT",
      docSub: "Official Tuition Fee Payment Acknowledgement",
      badgeText: "PAID",
      accentColor: "#15803d",
      heroLabel: "AMOUNT RECEIVED",
      heroValue: "Rs. " + paidLabel,
      heroSub: (receiptId ? ("Receipt #" + receiptId + " | ") : "") + "Mode: " + (paymentMode || "Cash") + " | Date: " + (dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")),
      rows: [
        ["Receipt Number", receiptId || "-"],
        ["Student Full Name", stuName],
        ["Official Roll Number", rollNo || "-"],
        ["Course", course || "-"],
        ["Batch", batch || "-"],
        ["Payment Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")],
        ["Payment Mode", paymentMode || "Cash"],
        ["Amount Received", "Rs. " + paidLabel],
        ["Discount / Concession", discountText || "None"],
        ["Remaining Balance Due", "Rs. " + (remainingDue || "0")],
        ["Remarks", remark || "Tuition Fee Installment"]
      ],
      note: "Thank you for your payment. Keep this official receipt for future account verification.",
      fileName: "Fee_Receipt_" + (receiptId || stuName)
    };

  } else if (template === "fee_due_reminder") {
    var dueLabel = remainingDue || "0";
    mailSubject = "Fee Reminder: Rs. " + dueLabel + " Pending - " + inst.name;
    statusLabel = "FEE REMINDER";
    statusColor = "#b45309";
    accentColor = "#111827";
    heroValue = "Rs. " + dueLabel;
    heroSub = dateStr ? ("Pending balance | Due " + dateStr) : "Pending tuition fee balance";
    intro = "This is a gentle reminder regarding your pending course fee installment at " + inst.name + ".";
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Batch", batch]);
    if (dateStr) rows.push(["Due Date", dateStr]);
    ctaLabel = "Check Fee Status";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

  } else if (template === "exam_result_published") {
    mailSubject = "Result Declared: " + (examName || "Exam") + " - " + inst.name;
    statusLabel = "EXAM RESULT LIVE";
    statusColor = "#1d4ed8";
    accentColor = "#111827";
    heroValue = scoreText || examName || "Published";
    heroSub = [rankText ? ("Rank " + rankText) : "", examName].filter(Boolean).join(" | ");
    intro = "Your result for " + (examName || "your exam") + " has been published by " + inst.name + ".";
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (examName) rows.push(["Exam", examName]);
    if (subject) rows.push(["Subject", subject]);
    if (batch) rows.push(["Batch", batch]);
    if (rankText) rows.push(["Rank", rankText]);
    ctaLabel = "View Full Scorecard";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

  } else if (template === "student_updated") {
    mailSubject = "Student Profile Updated - " + inst.name;
    statusLabel = "PROFILE UPDATED";
    statusColor = "#1d4ed8";
    accentColor = "#111827";
    heroValue = batch || "Record Updated";
    heroSub = course || "Student details synced";
    intro = "Your student profile at " + inst.name + " has been updated by Coaching Admin.";
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Batch", batch]);
    if (changesText) rows.push(["Update Summary", changesText]);
    if (dateStr) rows.push(["Date", dateStr]);
    ctaLabel = "Open Student Portal";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

  } else if (template === "general_notice") {
    mailSubject = (noticeTitle || "Institute Notice") + " - " + inst.name;
    statusLabel = "OFFICIAL NOTICE";
    statusColor = "#111827";
    accentColor = "#111827";
    heroValue = noticeTitle || "Official Notice";
    heroSub = [batch, dateStr].filter(Boolean).join(" | ");
    intro = noticeBody || ("A new official notice has been published by " + inst.name + ".");
    if (batch) rows.push(["Batch", batch]);
    if (dateStr) rows.push(["Date", dateStr]);
    if (markedBy) rows.push(["Issued By", markedBy]);
    ctaLabel = "Open Student Portal";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

  } else if (template === "teacher_welcome") {
    mailSubject = "Faculty Account Activated - " + inst.name;
    statusLabel = "TEACHER ACCOUNT READY";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = stuName;
    heroSub = subject || "Faculty Portal Activated";
    intro = "Welcome to " + inst.name + "! Your Teacher App account is now active. Sign in using this registered email via OTP or password.";
    if (subject) rows.push(["Subjects", subject]);
    if (batch) rows.push(["Assigned Batches", batch]);
    if (mobile) rows.push(["Mobile", mobile]);
    if (tenantId) rows.push(["Institute Code", tenantId]);
    ctaLabel = "Open Teacher App";
    ctaUrl = loginUrl || inst.websiteUrl;

  } else if (template === "teacher_attendance") {
    var tStatus = statusStr || "Present";
    var tStUp = String(tStatus).toUpperCase();
    statusColor = tStUp === "ABSENT" ? "#dc2626" : (tStUp === "LEAVE" ? "#b45309" : "#15803d");
    heroColor = statusColor;
    statusLabel = "FACULTY ATTENDANCE";
    mailSubject = "Teacher Attendance: " + tStatus + " (" + (dateStr || "Today") + ") - " + inst.name;
    heroValue = tStatus;
    heroSub = [dateStr || "Today", timeStr ? ("Check-in " + timeStr) : ""].filter(Boolean).join(" | ");
    intro = "Your faculty attendance at " + inst.name + " has been recorded as " + tStatus + ".";
    if (dateStr) rows.push(["Date", dateStr]);
    if (timeStr) rows.push(["Time", timeStr]);
    if (markedBy) rows.push(["Marked By", markedBy]);
    ctaLabel = "Open Teacher App";
    ctaUrl = loginUrl || inst.websiteUrl;

  } else if (template === "teacher_leave_decision") {
    var decStatus = statusStr || "Approved";
    var decUp = String(decStatus).toUpperCase();
    statusColor = decUp === "REJECTED" ? "#b91c1c" : "#15803d";
    heroColor = statusColor;
    statusLabel = "LEAVE " + decUp;
    mailSubject = "Leave Request " + decStatus + " - " + inst.name;
    heroValue = decStatus;
    heroSub = dateStr || "Leave application update";
    intro = "Your leave application at " + inst.name + " has been " + String(decStatus).toLowerCase() + " by Coaching Admin.";
    if (dateStr) rows.push(["Leave Dates", dateStr]);
    if (subject) rows.push(["Leave Type", subject]);
    if (remark) rows.push(["Reason / Note", remark]);
    if (markedBy) rows.push(["Decided By", markedBy]);
    ctaLabel = "Open Teacher App";
    ctaUrl = loginUrl || inst.websiteUrl;

  } else if (template === "test_email") {
    mailSubject = "Live Email Delivery Test - " + inst.name;
    statusLabel = "DELIVERY TEST PASSED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = "Email Connected";
    heroSub = "Apps Script v" + APP_VERSION + " | Live Delivery Verified";
    intro = "This is a live test email confirming that " + inst.name + "'s automated email & PDF system is delivering properly to external inboxes.";
    rows.push(["Recipient Email", email]);
    rows.push(["Remaining Daily Quota", String(safeGetQuota()) + " emails"]);
    // Keep test_email link-free so even brand-new Gmail accounts deliver cleanly to any external inbox
    ctaLabel = "";
    ctaUrl = "";

  } else {
    return { ok: false, error: "Unknown notification template: " + template };
  }

  var attachmentBlob = null;
  var attachmentFileName = "";
  if (pdfCfg) {
    try {
      attachmentBlob = buildOfficialPdfBlob(pdfCfg);
      if (attachmentBlob) {
        attachmentFileName = attachmentBlob.getName();
      }
    } catch (pdfErr) {
      attachmentBlob = null;
      attachmentFileName = "";
    }
  }

  var htmlBody = buildBrandedEmailHtml({
    inst: inst,
    accentColor: accentColor,
    statusColor: statusColor,
    statusLabel: statusLabel,
    rightStamp: dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd MMM yyyy"),
    heroValue: heroValue,
    heroSub: heroSub,
    heroColor: heroColor,
    greeting: greeting,
    intro: intro,
    rows: rows,
    ctaLabel: ctaLabel,
    ctaUrl: ctaUrl,
    attachmentName: attachmentFileName,
    footerNote: footerNote
  });

  var plainBody =
    inst.name + (inst.city ? (" - " + inst.city) : "") + "\n" +
    statusLabel + (heroValue ? (": " + heroValue) : "") + "\n\n" +
    greeting + "\n" + intro + "\n\n" +
    rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
    (ctaUrl ? ("\n\nOpen Portal: " + ctaUrl) : "") +
    (footerNote ? ("\n\n" + footerNote) : "") +
    "\n\n---\n" + inst.name +
    (inst.owner ? ("\nDirector: " + inst.owner) : "") +
    (inst.mobile ? ("\nHelpline: " + inst.mobile) : "");

  var mailOptions = {
    to: email,
    subject: mailSubject,
    body: plainBody,
    htmlBody: htmlBody,
    name: sanitizeSenderName(inst.name)
  };
  if (attachmentBlob) {
    mailOptions.attachments = [attachmentBlob];
  }

  var sendRes = sendEmailClean(mailOptions);
  if (!sendRes.ok) {
    return {
      ok: false,
      quotaExhausted: Boolean(sendRes.quotaExhausted),
      invalidEmail: Boolean(sendRes.invalidEmail),
      authError: Boolean(sendRes.authError),
      error: sendRes.error || "Delivery failed"
    };
  }

  safeCachePut(cache, nRateKey, String(nCount + 1), MAX_SENDS_WINDOW_SEC);

  return {
    ok: true,
    sent: true,
    pdfAttached: Boolean(sendRes.pdfAttached),
    pdfFallback: Boolean(sendRes.pdfFallback),
    template: template,
    maskedEmail: maskEmail(email)
  };
}

function generateSixDigitOtp() {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + "|" + Date.now() + "|" + Math.random());
  var num = ((bytes[0] & 0x7f) << 24) | ((bytes[1] & 0xff) << 16) | ((bytes[2] & 0xff) << 8) | (bytes[3] & 0xff);
  var code = (Math.abs(num) % 900000) + 100000;
  return String(code);
}

function sha256Hex(str) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(str), Utilities.Charset.UTF_8);
  var hex = "";
  for (var i = 0; i < digest.length; i++) {
    var b = (digest[i] + 256) % 256;
    hex += (b < 16 ? "0" : "") + b.toString(16);
  }
  return hex;
}

function constantTimeEqual(a, b) {
  var s1 = String(a || "");
  var s2 = String(b || "");
  if (s1.length !== s2.length) return false;
  var diff = 0;
  for (var i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function normalizeEmail(e) {
  var s = String(e || "");
  // Extract address inside angle brackets like "Rahul <rahul@gmail.com>"
  var bracketMatch = s.match(/<([^<>@\s]+@[^<>@\s]+)>/);
  if (bracketMatch && bracketMatch[1]) {
    s = bracketMatch[1];
  }
  // If multiple emails separated by comma/semicolon were passed to a single-recipient API, take first valid
  if (s.indexOf(",") !== -1 || s.indexOf(";") !== -1) {
    var parts = s.split(/[,;]+/);
    for (var i = 0; i < parts.length; i++) {
      var candidate = parts[i].replace(/[\u200B-\u200D\uFEFF\u00A0\s"'<>]+/g, "").replace(/^mailto:/i, "").replace(/\.+$/, "").toLowerCase();
      if (isValidEmail(candidate)) return candidate;
    }
  }
  return s
    .replace(/[\u200B-\u200D\uFEFF\u00A0\s"'<>]+/g, "")
    .replace(/^mailto:/i, "")
    .replace(/\.+$/, "")
    .toLowerCase();
}

function isValidEmail(e) {
  if (!e || e.length > 160) return false;
  if (e.indexOf("..") !== -1) return false;
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/i.test(e);
}

function sanitizeShort(val, maxLen) {
  return String(val || "").replace(/[\r\n<>]/g, " ").trim().slice(0, maxLen);
}

function sanitizeSafeUrl(url) {
  var u = String(url || "").trim();
  if (!/^https?:\/\/[^\s<>"]+$/i.test(u)) return "";
  // Skip temporary preview / local host URLs in outbound Gmail emails to avoid phishing filters
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1|[^/]+\.run\.app)(?:[:/]|$)/i.test(u)) return "";
  return u.slice(0, 500);
}

function maskEmail(email) {
  var parts = String(email || "").split("@");
  if (parts.length !== 2) return String(email || "");
  var u = parts[0];
  var shown = u.length <= 2 ? u.charAt(0) + "*" : u.slice(0, 2) + "***" + u.slice(-1);
  return shown + "@" + parts[1];
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Securely deletes a replaced image from Cloudinary using signed destroy API.
 * Required Apps Script -> Project Settings -> Script Properties:
 *   - CLOUDINARY_CLOUD_NAME  (e.g. dckmi2k1j)
 *   - CLOUDINARY_API_KEY
 *   - CLOUDINARY_API_SECRET
 */
function handleDeleteCloudinaryAsset(data) {
  try {
    var publicId = String(data && data.publicId ? data.publicId : "").trim();
    if (!publicId || publicId.length > 180 || publicId.indexOf("..") !== -1 || !/^[A-Za-z0-9_./-]+$/.test(publicId)) {
      return jsonResponse({ ok: false, deleted: false, error: "Invalid public_id." });
    }

    var props = PropertiesService.getScriptProperties();
    var cloudName = String(props.getProperty("CLOUDINARY_CLOUD_NAME") || "").trim();
    var apiKey = String(props.getProperty("CLOUDINARY_API_KEY") || "").trim();
    var apiSecret = String(props.getProperty("CLOUDINARY_API_SECRET") || "").trim();

    if (!cloudName || !/^[A-Za-z0-9_-]{2,64}$/.test(cloudName) || !apiKey || !apiSecret) {
      return jsonResponse({
        ok: false,
        deleted: false,
        reason: "cloudinary_credentials_not_configured",
        error: "Add valid CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in Apps Script Project Settings -> Script Properties."
      });
    }

    var timestamp = String(Math.floor(Date.now() / 1000));
    var signBase = "invalidate=true&public_id=" + publicId + "&timestamp=" + timestamp + apiSecret;
    var rawDigest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, signBase, Utilities.Charset.UTF_8);
    var signature = rawDigest.map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? "0" + v : v;
    }).join("");

    var destroyUrl = "https://api.cloudinary.com/v1_1/" + encodeURIComponent(cloudName) + "/image/destroy";
    var res = UrlFetchApp.fetch(destroyUrl, {
      method: "post",
      muteHttpExceptions: true,
      payload: {
        public_id: publicId,
        invalidate: "true",
        api_key: apiKey,
        timestamp: timestamp,
        signature: signature
      }
    });

    var code = res.getResponseCode();
    var parsed = {};
    try { parsed = JSON.parse(res.getContentText() || "{}"); } catch (e) {}
    var result = String(parsed.result || "");
    var deleted = code >= 200 && code < 300 && (result === "ok" || result === "not found");

    return jsonResponse({
      ok: deleted,
      deleted: result === "ok",
      result: result || ("http_" + code),
      error: deleted ? "" : String((parsed.error && parsed.error.message) || ("HTTP " + code))
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      deleted: false,
      error: String(err && err.message ? err.message : err)
    });
  }
}
