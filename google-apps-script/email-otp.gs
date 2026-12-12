/**
 * =========================================================================
 * YOU NEX — BRANDED AUTO-EMAIL, OTP & OFFICIAL PDF MAILER (APPS SCRIPT v5.3)
 * =========================================================================
 * Features:
 *  - Spam-Proof High-Deliverability OTP Email (Zero external links/images so
 *    even free @gmail.com delivers reliably to ANY new Gmail/Yahoo/Outlook inbox)
 *  - Clean Edge-to-Edge Full-Fit Brand Email Templates + White A4 Official PDF
 *  - Server-Side Batch Delivery (batch_notify) with Per-Recipient Isolation
 *
 * Setup / Upgrade Steps (2 Minutes, 100% Free):
 * 1. Go to https://script.google.com and open your You Nex project.
 * 2. Replace ALL code with this entire file and press Ctrl+S (Save).
 * 3. Click "Deploy" -> "Manage deployments" -> Edit (pencil) ->
 *    Version: "New version" -> Click "Deploy" (approve permissions if asked).
 * =========================================================================
 */

var OTP_TTL_SECONDS = 300;        // 5 minutes expiry
var RESEND_COOLDOWN_SEC = 30;     // 30 seconds between OTP resends
var MAX_SENDS_WINDOW_SEC = 900;   // 15 minutes rate-limit window
var MAX_SENDS_PER_WINDOW = 10;    // Max 10 OTPs per email per 15 min
var MAX_NOTIFY_PER_WINDOW = 60;   // Max 60 auto-notification emails per recipient per 15 min (sibling-friendly)
var MAX_BATCH_PER_CALL = 25;      // Max recipients per server-side batch_notify call
var MAX_VERIFY_ATTEMPTS = 5;      // Lock out OTP challenge after 5 wrong guesses

function doGet() {
  return jsonResponse({
    ok: true,
    service: "You Nex Branded Auto-Email, OTP & Official PDF Mailer",
    version: "5.3",
    features: ["spam_proof_otp", "clean_sender_guard", "full_fit_brand_html", "white_a4_pdf_letterhead", "institute_logo", "server_batch_notify", "quota_guard", "otp", "attendance", "corrections", "fees", "results", "notices", "teacher_alerts", "test_email"],
    status: "ready"
  });
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var data = JSON.parse(raw);
    var action = String(data.action || "").trim().toLowerCase();

    if (action === "ping") {
      var effEmail = "";
      try { effEmail = normalizeEmail(Session.getEffectiveUser().getEmail() || ""); } catch (e2) {}
      return jsonResponse({
        ok: true,
        status: "ready",
        version: "5.3",
        senderEmail: effEmail ? maskEmail(effEmail) : "",
        quotaRemaining: safeGetQuota()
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
    return jsonResponse({ ok: false, error: "Unsupported action." });
  } catch (err) {
    return jsonResponse({ ok: false, error: "Request failed: " + String(err && err.message ? err.message : err) });
  }
}

function sendEmailClean(mailOptions) {
  // Omit mismatched replyTo on free Gmail so Gmail doesn't flag emails to new/unknown recipients
  var cleanOpts = {
    to: mailOptions.to,
    subject: mailOptions.subject,
    body: mailOptions.body,
    htmlBody: mailOptions.htmlBody,
    name: sanitizeSenderName(mailOptions.name || "You Nex")
  };
  if (mailOptions.attachments && mailOptions.attachments.length) {
    cleanOpts.attachments = mailOptions.attachments;
  }
  MailApp.sendEmail(cleanOpts);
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
  // Never put an email address inside RFC 5322 From Display Name (triggers Gmail anti-phishing filter)
  if (!raw || raw.indexOf("@") !== -1) return "You Nex";
  var cleaned = raw
    .replace(/[\r\n<>",;\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 72);
  return cleaned || "You Nex";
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
    var cached = cache.get(cKey);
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
    if (!bytes || bytes.length === 0 || bytes.length > 900000) return "";
    var dataUri = "data:" + (ct === "image/jpg" ? "image/jpeg" : ct) + ";base64," + Utilities.base64Encode(bytes);
    if (dataUri.length < 90000) {
      cache.put(cKey, dataUri, 1800);
    }
    return dataUri;
  } catch (e) {
    return "";
  }
}

/**
 * Clean, Full-Fit, Edge-to-Edge Brand Transactional Email Layout (v5.0)
 * Zero double-boxing on mobile Gmail; clean white letterhead; right-aligned tabular rows.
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
  var studentPhotoUrl = sanitizeSafeUrl(cfg.studentPhotoUrl || "");
  var rows = cfg.rows || [];
  var ctaLabel = cfg.ctaLabel || "";
  var ctaUrl = sanitizeSafeUrl(cfg.ctaUrl || "");
  var attachmentName = cfg.attachmentName || "";
  var footerNote = cfg.footerNote || "";

  var brandLogoHtml = inst.logoUrl
    ? '<td style="width:44px;vertical-align:middle;padding-right:12px;">' +
        '<img src="' + escapeHtml(inst.logoUrl) + '" width="38" height="38" alt="' + escapeHtml(inst.name) + '" style="display:block;width:38px;height:38px;object-fit:contain;border-radius:8px;border:1px solid #e5e7eb;background:#ffffff;" />' +
      '</td>'
    : '<td style="width:40px;vertical-align:middle;padding-right:10px;">' +
        '<div style="width:34px;height:34px;background:#111827;border-radius:8px;text-align:center;line-height:34px;font-size:13px;font-weight:700;color:#ffffff;letter-spacing:0.5px;">' +
          escapeHtml(inst.initials) +
        '</div>' +
      '</td>';

  var headerSub = [inst.city, inst.mobile].filter(Boolean).join(" · ");

  // Clean Stripe/Razorpay style right-aligned receipt rows (no outer box, no awkward gap)
  var rowsHtml = rows.map(function (r) {
    return '<tr>' +
      '<td style="padding:11px 10px 11px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;font-size:13px;font-weight:500;text-align:left;white-space:nowrap;vertical-align:top;">' +
        escapeHtml(r[0]) +
      '</td>' +
      '<td style="padding:11px 0 11px 10px;border-bottom:1px solid #f3f4f6;color:#111827;font-size:13.5px;font-weight:600;text-align:right;vertical-align:top;word-break:break-word;">' +
        escapeHtml(r[1]) +
      '</td>' +
    '</tr>';
  }).join("");

  var heroSectionHtml = "";
  if (heroValue) {
    if (heroIsCode) {
      // Clean OTP block — subtle solid frame, zero dashed border
      heroSectionHtml =
        '<div style="margin:18px 0 20px;padding:18px 16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;text-align:center;">' +
          '<div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;font-variant-numeric:tabular-nums;line-height:1.2;">' +
            escapeHtml(heroValue) +
          '</div>' +
          (heroSub ? '<div style="font-size:12px;color:#6b7280;margin-top:8px;">' + escapeHtml(heroSub) + '</div>' : '') +
        '</div>';
    } else {
      heroSectionHtml =
        '<table role="presentation" style="width:100%;border-collapse:collapse;margin:14px 0 18px;">' +
          '<tr>' +
            '<td style="vertical-align:middle;">' +
              '<div style="font-size:28px;font-weight:700;color:' + heroColor + ';letter-spacing:-0.02em;line-height:1.2;font-variant-numeric:tabular-nums;">' +
                escapeHtml(heroValue) +
              '</div>' +
              (heroSub ? '<div style="font-size:13px;color:#6b7280;margin-top:5px;line-height:1.45;">' + escapeHtml(heroSub) + '</div>' : '') +
            '</td>' +
            (studentPhotoUrl ? (
              '<td style="width:64px;padding-left:12px;vertical-align:middle;text-align:right;">' +
                '<img src="' + escapeHtml(studentPhotoUrl) + '" width="52" height="58" alt="Student" style="display:inline-block;width:52px;height:58px;object-fit:cover;border-radius:8px;border:1px solid #e5e7eb;" />' +
              '</td>'
            ) : '') +
          '</tr>' +
        '</table>';
    }
  }

  var attachmentHtml = attachmentName
    ? '<div style="margin-top:18px;padding:11px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;font-size:12.5px;color:#374151;line-height:1.5;">' +
        '<strong style="color:#111827;">PDF Attached:</strong> ' + escapeHtml(attachmentName) +
      '</div>'
    : '';

  var ctaHtml = ctaUrl
    ? '<div style="margin-top:22px;">' +
        '<a href="' + escapeHtml(ctaUrl) + '" style="display:inline-block;background:' + accentColor + ';color:#ffffff;text-decoration:none;font-weight:600;font-size:13.5px;padding:11px 22px;border-radius:8px;">' +
          escapeHtml(ctaLabel || "Open Portal") + ' &rarr;' +
        '</a>' +
      '</div>'
    : '';

  var footerLine1 = [inst.owner ? ("Director: " + inst.owner) : "", inst.city].filter(Boolean).join(" · ");
  var footerLine2 = [
    inst.mobile ? ("Helpline: " + inst.mobile) : "",
    inst.email ? inst.email : "",
    inst.tenantId ? ("Code: " + inst.tenantId) : ""
  ].filter(Boolean).join(" · ");

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8" />' +
    '<meta name="viewport" content="width=device-width,initial-scale=1.0" />' +
    '<style>' +
      '@media only screen and (min-width:620px){' +
        '.yn-outer{background-color:#f4f5f7 !important;padding:28px 12px !important;}' +
        '.yn-card{border:1px solid #e5e7eb !important;border-radius:12px !important;overflow:hidden !important;}' +
        '.yn-pad{padding-left:28px !important;padding-right:28px !important;}' +
      '}' +
    '</style></head>' +
    '<body style="margin:0;padding:0;background-color:#ffffff;color:#111827;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica Neue,Arial,sans-serif;-webkit-text-size-adjust:100%;">' +
      '<table role="presentation" class="yn-outer" style="width:100%;border-collapse:collapse;background-color:#ffffff;">' +
        '<tr><td align="center" style="padding:0;">' +
          '<table role="presentation" class="yn-card" style="width:100%;max-width:600px;border-collapse:collapse;background-color:#ffffff;">' +
            // Thin subtle top brand rule
            '<tr><td style="height:3px;background:' + statusColor + ';font-size:0;line-height:0;">&nbsp;</td></tr>' +
            // Clean White Branded Institute Header
            '<tr><td class="yn-pad" style="padding:18px 16px 14px;border-bottom:1px solid #e5e7eb;">' +
              '<table role="presentation" style="width:100%;border-collapse:collapse;"><tr>' +
                brandLogoHtml +
                '<td style="vertical-align:middle;">' +
                  '<div style="font-size:15.5px;font-weight:700;color:#111827;line-height:1.25;letter-spacing:-0.01em;">' + escapeHtml(inst.name) + '</div>' +
                  (headerSub ? '<div style="font-size:11.5px;color:#6b7280;margin-top:2px;line-height:1.35;">' + escapeHtml(headerSub) + '</div>' : '') +
                '</td>' +
                '<td style="vertical-align:middle;text-align:right;white-space:nowrap;padding-left:8px;">' +
                  '<div style="font-size:11.5px;color:#6b7280;font-weight:500;">' + escapeHtml(rightStamp) + '</div>' +
                '</td>' +
              '</tr></table>' +
            '</td></tr>' +
            // Main Content Area (Edge-to-Edge clean padding on mobile)
            '<tr><td class="yn-pad" style="padding:22px 16px 24px;">' +
              (statusLabel ? (
                '<div style="font-size:11px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:' + statusColor + ';margin-bottom:6px;">' +
                  '&#9679;&nbsp;' + escapeHtml(statusLabel) +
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
            // Registered Institute Clean Footer
            '<tr><td class="yn-pad" style="padding:18px 16px 22px;background-color:#fafafa;border-top:1px solid #e5e7eb;">' +
              '<div style="font-size:13px;font-weight:700;color:#111827;">' + escapeHtml(inst.name) + '</div>' +
              (footerLine1 ? '<div style="font-size:12px;color:#6b7280;margin-top:4px;line-height:1.5;">' + escapeHtml(footerLine1) + '</div>' : '') +
              (footerLine2 ? '<div style="font-size:11.5px;color:#6b7280;margin-top:2px;line-height:1.5;">' + escapeHtml(footerLine2) + '</div>' : '') +
              (inst.websiteUrl ? '<div style="margin-top:8px;font-size:12px;"><a href="' + escapeHtml(inst.websiteUrl) + '" style="color:#1d4ed8;font-weight:600;text-decoration:none;">' + escapeHtml(inst.websiteUrl.replace(/^https?:\/\//i, "")) + '</a></div>' : '') +
              '<div style="margin-top:12px;font-size:11px;color:#9ca3af;line-height:1.45;">' +
                'Automated notification sent by ' + escapeHtml(inst.name) + '. Please do not reply directly if no support inbox is listed.' +
              '</div>' +
            '</td></tr>' +
          '</table>' +
        '</td></tr>' +
      '</table>' +
    '</body></html>'
  );
}

function buildCleanOtpHtml(inst, otp, purpose) {
  var subLine = [inst.city, inst.mobile ? ("Helpline: " + inst.mobile) : ""].filter(Boolean).join(" · ");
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
          escapeHtml(inst.name) + (inst.owner ? (" · " + escapeHtml(inst.owner)) : "") +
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
  if (quota === 0) {
    return jsonResponse({
      ok: false,
      quotaRemaining: 0,
      error: "Gmail daily email limit (100/day) poori ho gayi hai. 24 ghante me quota reset hoga."
    });
  }

  var purpose = sanitizeShort(data.purpose || "Verification", 48);
  var inst = extractInstituteBranding(data);

  var cache = CacheService.getScriptCache();
  var emailHash = sha256Hex(email);
  var cooldownKey = "otp_cd_" + emailHash;
  if (cache.get(cooldownKey)) {
    return jsonResponse({ ok: false, error: "Kripya naya OTP bhejne se pehle " + RESEND_COOLDOWN_SEC + " seconds pratiksha karein." });
  }

  var rateKey = "otp_rl_" + emailHash;
  var sentCount = Number(cache.get(rateKey) || 0);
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

  var subject = inst.name + " OTP: " + otp;
  var plainBody =
    "Namaste,\n\n" +
    purpose + " ke liye aapka 6-digit OTP hai: " + otp + "\n\n" +
    "Ye OTP 5 minute tak valid hai. Kripya ise kisi ke saath share na karein.\n\n" +
    inst.name + (inst.city ? ("\n" + inst.city) : "") + (inst.mobile ? ("\nHelpline: " + inst.mobile) : "");

  // Zero external links/images in OTP email so personal Gmail doesn't trigger anti-phishing filter for new recipients
  var htmlBody = buildCleanOtpHtml(inst, otp, purpose);

  sendEmailClean({
    to: email,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: sanitizeSenderName(inst.name)
  });

  cache.put("otp_ch_" + challengeId, JSON.stringify(record), OTP_TTL_SECONDS);
  cache.put(cooldownKey, "1", RESEND_COOLDOWN_SEC);
  cache.put(rateKey, String(sentCount + 1), MAX_SENDS_WINDOW_SEC);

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
  var raw = cache.get(key);
  if (!raw) {
    return jsonResponse({ ok: false, error: "OTP expire ho chuka hai ya invalid hai. Naya OTP bhejein." });
  }

  var record = JSON.parse(raw);
  if (Date.now() > Number(record.expiresAt || 0)) {
    cache.remove(key);
    return jsonResponse({ ok: false, error: "OTP expire ho chuka hai. Kripya Resend karein." });
  }

  if (record.email !== email || record.purpose !== purpose) {
    return jsonResponse({ ok: false, error: "OTP session mismatch. Dobara OTP request karein." });
  }

  if (Number(record.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
    cache.remove(key);
    return jsonResponse({ ok: false, error: "Bahut zyada galat attempts. Naya OTP bhejein." });
  }

  var expectedHash = sha256Hex(otp + "|" + email + "|" + purpose + "|" + record.salt);
  if (!constantTimeEqual(expectedHash, record.otpHash)) {
    record.attempts = Number(record.attempts || 0) + 1;
    var remainingSec = Math.max(15, Math.ceil((record.expiresAt - Date.now()) / 1000));
    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      cache.remove(key);
      return jsonResponse({ ok: false, error: "5 galat attempts ke baad OTP cancel ho gaya. Naya OTP bhejein." });
    }
    cache.put(key, JSON.stringify(record), remainingSec);
    return jsonResponse({
      ok: false,
      error: "Galat OTP. " + (MAX_VERIFY_ATTEMPTS - record.attempts) + " attempts bache hain."
    });
  }

  cache.remove(key);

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
 * Authentic Print-Ready White A4 Official Institute Letterhead PDF (v5.0)
 * Embeds real registered Institute Logo & Student Passport Photo via Base64.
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
      // Clean Print-Friendly Accent Top Bar
      '<div style="height:4px;background:' + accentColor + ';"></div>' +
      '<div style="padding:20px 24px 22px;">' +
        // Authentic White Institute Letterhead
        '<table style="width:100%;border-collapse:collapse;margin-bottom:12px;"><tr>' +
          logoCellHtml +
          '<td style="vertical-align:middle;">' +
            '<div style="font-size:21px;font-weight:800;color:#111827;text-transform:uppercase;letter-spacing:0.4px;line-height:1.2;">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +
            instLines.map(function (ln, i) {
              return '<div style="font-size:' + (i === 0 ? "11.5px" : "10px") + ';color:' + (i === 0 ? "#374151" : "#6b7280") + ';margin-top:3px;">' + escapeHtml(pdfSafeText(ln)) + '</div>';
            }).join("") +
          '</td>' +
        '</tr></table>' +
        // Classic Institutional Double Rule
        '<div style="height:2px;background:#111827;margin-bottom:2px;"></div>' +
        '<div style="height:1px;background:#9ca3af;margin-bottom:16px;"></div>' +

        // Document Title & Official Verification Badge
        '<table style="width:100%;border-collapse:collapse;margin-bottom:14px;">' +
          '<tr>' +
            '<td style="vertical-align:middle;">' +
              '<div style="font-size:15.5px;font-weight:800;color:#111827;letter-spacing:0.3px;">' + escapeHtml(pdfSafeText(docTitle)) + '</div>' +
              '<div style="font-size:10.5px;color:#6b7280;margin-top:2px;">' + escapeHtml(pdfSafeText(docSub)) + ' · Issued: ' + escapeHtml(issuedOn) + '</div>' +
            '</td>' +
            '<td style="text-align:right;vertical-align:middle;">' +
              '<div style="display:inline-block;padding:5px 12px;border:1.5px solid ' + accentColor + ';color:' + accentColor + ';font-size:10px;font-weight:800;letter-spacing:0.8px;border-radius:4px;">' + escapeHtml(pdfSafeText(badgeText)) + '</div>' +
            '</td>' +
          '</tr>' +
        '</table>' +

        // Summary Highlight Strip + Optional Student Passport Photo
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

        // Clean Bordered Official Data Table
        '<table style="width:100%;border-collapse:collapse;border:1px solid #d1d5db;margin-top:4px;">' + trHtml + '</table>' +

        // Official Note Box
        (note ? (
          '<div style="margin-top:16px;padding:10px 12px;background:#f9fafb;border:1px solid #e5e7eb;font-size:11px;color:#374151;line-height:1.55;">' +
            '<strong>Note:</strong> ' + escapeHtml(pdfSafeText(note)) +
          '</div>'
        ) : '') +

        // Footer: Registered Verification & Director Signatory
        '<table style="width:100%;border-collapse:collapse;margin-top:38px;">' +
          '<tr>' +
            '<td style="font-size:10px;color:#6b7280;vertical-align:bottom;line-height:1.55;width:58%;">' +
              '<div style="font-weight:700;color:#111827;font-size:11px;">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +
              (inst.city ? '<div>' + escapeHtml(pdfSafeText(inst.city)) + '</div>' : '') +
              (inst.mobile || inst.email ? '<div>' + escapeHtml(pdfSafeText([inst.mobile ? ("Helpline: " + inst.mobile) : "", inst.email ? ("Email: " + inst.email) : ""].filter(Boolean).join(" | "))) + '</div>' : '') +
              '<div style="margin-top:4px;color:#9ca3af;">Computer-generated official document · Valid without physical stamp</div>' +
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
  var limit = Math.min(rawItems.length, MAX_BATCH_PER_CALL);
  var sentCount = 0;
  var failedCount = 0;
  var failedList = [];
  var quotaExhausted = false;

  for (var i = 0; i < limit; i++) {
    var item = rawItems[i] || {};
    var merged = {
      email: item.email,
      template: item.template || data.template || "general_notice",
      brand: item.brand || data.brand || "You Nex",
      instituteName: item.instituteName || data.instituteName || "",
      institute: item.institute || data.institute || {},
      data: item.data || {}
    };
    try {
      var res = deliverSingleNotification(merged);
      if (res && res.ok) {
        sentCount++;
      } else {
        failedCount++;
        if (res && res.quotaExhausted) {
          quotaExhausted = true;
          failedList.push({ email: maskEmail(normalizeEmail(item.email || "")), error: res.error || "Daily quota exhausted" });
          // Remaining items cannot be sent today
          failedCount += (limit - 1 - i);
          break;
        }
        if (failedList.length < 10) {
          failedList.push({ email: maskEmail(normalizeEmail(item.email || "")), error: (res && res.error) || "Delivery failed" });
        }
      }
    } catch (itemErr) {
      failedCount++;
      if (failedList.length < 10) {
        failedList.push({ email: maskEmail(normalizeEmail(item.email || "")), error: String(itemErr && itemErr.message ? itemErr.message : itemErr) });
      }
    }
  }

  return jsonResponse({
    ok: true,
    sentCount: sentCount,
    failedCount: failedCount,
    failedList: failedList,
    quotaExhausted: quotaExhausted,
    quotaRemaining: safeGetQuota()
  });
}

function deliverSingleNotification(data) {
  var email = normalizeEmail(data.email);
  if (!isValidEmail(email)) {
    return { ok: false, error: "Valid recipient email required." };
  }

  var quota = safeGetQuota();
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
  var nCount = Number(cache.get(nRateKey) || 0);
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
    mailSubject = "Application Received (" + refNo + ") — " + inst.name;
    statusLabel = "APPLICATION RECEIVED";
    statusColor = "#b45309";
    accentColor = "#111827";
    heroValue = refNo;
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
    mailSubject = "Admission Confirmed — Roll No. " + rollNo + " | " + inst.name;
    statusLabel = "ADMISSION CONFIRMED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = "Roll No. " + rollNo;
    heroSub = [course, batch].filter(Boolean).join(" · ");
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
    if (gender || dob) pdfRows.push(["Gender / DOB", [gender, dob].filter(Boolean).join(" · ")]);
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
      heroValue: "Roll No. " + (rollNo || refNo),
      heroSub: [course, batch].filter(Boolean).join(" · "),
      studentPhotoUrl: studentPhotoUrl,
      rows: pdfRows,
      note: "Log in to the Student App with your registered email (" + email + ") to access daily attendance, fee receipts, notices, and exam results.",
      fileName: "Admission_Confirmation_" + (rollNo || refNo || stuName)
    };

  } else if (template === "admission_rejected") {
    mailSubject = "Admission Update (" + refNo + ") — " + inst.name;
    statusLabel = "APPLICATION UPDATE";
    statusColor = "#b91c1c";
    accentColor = "#111827";
    heroValue = refNo;
    heroSub = "Action needed from institute office";
    intro = "There is an update from " + inst.name + " regarding your admission application.";
    if (course) rows.push(["Course", course]);
    if (remark) rows.push(["Admin Remark", remark]);
    ctaLabel = "Check Status";
    ctaUrl = trackerUrl || inst.websiteUrl;

  } else if (template === "correction_submitted") {
    mailSubject = "Correction Request Logged (" + corId + ") — " + inst.name;
    statusLabel = "CORRECTION UNDER REVIEW";
    statusColor = "#1d4ed8";
    accentColor = "#111827";
    heroValue = corId;
    heroSub = "Submitted for admin verification";
    intro = "We have received your form correction request. Track live approval status anytime using your Correction ID.";
    if (refNo) rows.push(["Ref / Roll No", refNo]);
    if (changesText) rows.push(["Requested Fields", changesText]);
    if (remark) rows.push(["Reason", remark]);
    ctaLabel = "Track Correction Status";
    ctaUrl = trackerUrl || inst.websiteUrl;

  } else if (template === "correction_approved") {
    mailSubject = "Correction Approved (" + corId + ") — " + inst.name;
    statusLabel = "RECORD UPDATED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = corId;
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
      heroValue: corId,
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
      fileName: "Correction_Approved_" + corId
    };

  } else if (template === "correction_rejected") {
    mailSubject = "Correction Update (" + corId + ") — " + inst.name;
    statusLabel = "CORRECTION DECLINED";
    statusColor = "#b91c1c";
    accentColor = "#111827";
    heroValue = corId;
    heroSub = "Review remark attached below";
    intro = "Your correction request could not be approved. Please check the admin remark below or contact the institute office.";
    if (refNo) rows.push(["Ref / Roll No", refNo]);
    if (changesText) rows.push(["Requested Fields", changesText]);
    if (remark) rows.push(["Admin Remark", remark]);
    ctaLabel = "View Status";
    ctaUrl = trackerUrl || inst.websiteUrl;

  } else if (template === "attendance_marked") {
    var stUp = String(statusStr || "Present").toUpperCase();
    var isAbs = stUp === "ABSENT";
    var isLate = stUp === "LATE";
    var isLeave = stUp === "LEAVE";
    statusColor = isAbs ? "#dc2626" : (isLate ? "#b45309" : (isLeave ? "#1d4ed8" : "#15803d"));
    heroColor = statusColor;
    statusLabel = "DAILY ATTENDANCE";
    mailSubject = "Attendance: " + statusStr + " — " + stuName + " (" + (dateStr || "Today") + ") | " + inst.name;
    heroValue = statusStr || "Present";
    heroSub = [dateStr || "Today", batch, attPct ? ("Overall " + attPct) : ""].filter(Boolean).join(" · ");
    intro = isAbs
      ? ("Attendance alert: " + stuName + " was marked Absent for class on " + (dateStr || "today") + ".")
      : ("Attendance for " + stuName + " has been recorded as " + statusStr + " for " + (dateStr || "today") + ".");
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
    mailSubject = "Payment Receipt ₹" + amountPaid + " (" + receiptId + ") — " + inst.name;
    statusLabel = "PAYMENT CONFIRMED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = "₹" + amountPaid;
    heroSub = "Receipt #" + receiptId + (paymentMode ? (" · Paid via " + paymentMode) : "");
    intro = "Thank you for your fee payment to " + inst.name + ". Here is your payment summary, with the official PDF receipt attached.";
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Batch", batch]);
    rows.push(["Amount Paid", "₹" + amountPaid]);
    if (paymentMode) rows.push(["Payment Mode", paymentMode]);
    if (discountText) rows.push(["Discount", discountText]);
    if (remainingDue !== "") rows.push(["Balance Due", "₹" + remainingDue]);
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
      heroValue: "Rs. " + amountPaid,
      heroSub: "Receipt #" + receiptId + " · Mode: " + (paymentMode || "Cash") + " · Date: " + (dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")),
      rows: [
        ["Receipt Number", receiptId],
        ["Student Full Name", stuName],
        ["Official Roll Number", rollNo || "-"],
        ["Course", course || "-"],
        ["Batch", batch || "-"],
        ["Payment Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")],
        ["Payment Mode", paymentMode || "Cash"],
        ["Amount Received", "Rs. " + amountPaid],
        ["Discount / Concession", discountText || "None"],
        ["Remaining Balance Due", "Rs. " + (remainingDue || "0")],
        ["Remarks", remark || "Tuition Fee Installment"]
      ],
      note: "Thank you for your payment. Keep this official receipt for future account verification.",
      fileName: "Fee_Receipt_" + receiptId
    };

  } else if (template === "fee_due_reminder") {
    mailSubject = "Fee Reminder: ₹" + remainingDue + " Due — " + inst.name;
    statusLabel = "FEE REMINDER";
    statusColor = "#b45309";
    accentColor = "#111827";
    heroValue = "₹" + remainingDue;
    heroSub = dateStr ? ("Pending balance · Due " + dateStr) : "Pending tuition fee balance";
    intro = "This is a gentle reminder regarding your pending course fee installment at " + inst.name + ".";
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Batch", batch]);
    if (dateStr) rows.push(["Due Date", dateStr]);
    ctaLabel = "Check Fee Status";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

  } else if (template === "exam_result_published") {
    mailSubject = "Result Declared: " + examName + " — " + inst.name;
    statusLabel = "EXAM RESULT LIVE";
    statusColor = "#1d4ed8";
    accentColor = "#111827";
    heroValue = scoreText || examName;
    heroSub = [rankText ? ("Rank " + rankText) : "", examName].filter(Boolean).join(" · ");
    intro = "Your result for " + examName + " has been published by " + inst.name + ".";
    if (rollNo) rows.push(["Roll No", rollNo]);
    if (examName) rows.push(["Exam", examName]);
    if (subject) rows.push(["Subject", subject]);
    if (batch) rows.push(["Batch", batch]);
    if (rankText) rows.push(["Rank", rankText]);
    ctaLabel = "View Full Scorecard";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

  } else if (template === "student_updated") {
    mailSubject = "Student Profile Updated — " + inst.name;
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
    mailSubject = (noticeTitle || "Institute Notice") + " — " + inst.name;
    statusLabel = "OFFICIAL NOTICE";
    statusColor = "#111827";
    accentColor = "#111827";
    heroValue = noticeTitle || "Official Notice";
    heroSub = [batch, dateStr].filter(Boolean).join(" · ");
    intro = noticeBody || ("A new official notice has been published by " + inst.name + ".");
    if (batch) rows.push(["Batch", batch]);
    if (dateStr) rows.push(["Date", dateStr]);
    if (markedBy) rows.push(["Issued By", markedBy]);
    ctaLabel = "Open Student Portal";
    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;

  } else if (template === "teacher_welcome") {
    mailSubject = "Faculty Account Activated — " + inst.name;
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
    var tStUp = String(statusStr || "Present").toUpperCase();
    statusColor = tStUp === "ABSENT" ? "#dc2626" : (tStUp === "LEAVE" ? "#b45309" : "#15803d");
    heroColor = statusColor;
    statusLabel = "FACULTY ATTENDANCE";
    mailSubject = "Teacher Attendance: " + statusStr + " (" + (dateStr || "Today") + ") — " + inst.name;
    heroValue = statusStr || "Present";
    heroSub = [dateStr || "Today", timeStr ? ("Check-in " + timeStr) : ""].filter(Boolean).join(" · ");
    intro = "Your faculty attendance at " + inst.name + " has been recorded as " + (statusStr || "Present") + ".";
    if (dateStr) rows.push(["Date", dateStr]);
    if (timeStr) rows.push(["Time", timeStr]);
    if (markedBy) rows.push(["Marked By", markedBy]);
    ctaLabel = "Open Teacher App";
    ctaUrl = loginUrl || inst.websiteUrl;

  } else if (template === "teacher_leave_decision") {
    var decUp = String(statusStr || "Approved").toUpperCase();
    statusColor = decUp === "REJECTED" ? "#b91c1c" : "#15803d";
    heroColor = statusColor;
    statusLabel = "LEAVE " + decUp;
    mailSubject = "Leave Request " + (statusStr || "Updated") + " — " + inst.name;
    heroValue = statusStr || "Approved";
    heroSub = dateStr || "Leave application update";
    intro = "Your leave application at " + inst.name + " has been " + String(statusStr || "updated").toLowerCase() + " by Coaching Admin.";
    if (dateStr) rows.push(["Leave Dates", dateStr]);
    if (subject) rows.push(["Leave Type", subject]);
    if (remark) rows.push(["Reason / Note", remark]);
    if (markedBy) rows.push(["Decided By", markedBy]);
    ctaLabel = "Open Teacher App";
    ctaUrl = loginUrl || inst.websiteUrl;

  } else if (template === "test_email") {
    mailSubject = "Live Email Delivery Test — " + inst.name;
    statusLabel = "DELIVERY TEST PASSED";
    statusColor = "#15803d";
    accentColor = "#111827";
    heroValue = "Email Connected";
    heroSub = "Apps Script v5.1 · Live Delivery Verified";
    intro = "This is a live test email confirming that " + inst.name + "'s automated email & PDF system is delivering properly to external inboxes.";
    rows.push(["Recipient Email", email]);
    rows.push(["Remaining Daily Quota", String(safeGetQuota()) + " emails"]);
    ctaLabel = "Open Institute Portal";
    ctaUrl = loginUrl || inst.websiteUrl;

  } else {
    return { ok: false, error: "Unknown notification template: " + template };
  }

  var pdfAttached = false;
  var attachmentBlob = null;
  var attachmentFileName = "";
  if (pdfCfg) {
    try {
      attachmentBlob = buildOfficialPdfBlob(pdfCfg);
      if (attachmentBlob) {
        pdfAttached = true;
        attachmentFileName = attachmentBlob.getName();
      }
    } catch (pdfErr) {
      attachmentBlob = null;
      pdfAttached = false;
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
    studentPhotoUrl: studentPhotoUrl,
    rows: rows,
    ctaLabel: ctaLabel,
    ctaUrl: ctaUrl,
    attachmentName: attachmentFileName,
    footerNote: footerNote
  });

  var plainBody =
    inst.name + (inst.city ? (" — " + inst.city) : "") + "\n" +
    statusLabel + (heroValue ? (": " + heroValue) : "") + "\n\n" +
    greeting + "\n" + intro + "\n\n" +
    rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
    (ctaUrl ? ("\n\nOpen Portal: " + ctaUrl) : "") +
    (footerNote ? ("\n\n" + footerNote) : "") +
    "\n\n---\n" + inst.name +
    (inst.owner ? ("\nDirector: " + inst.owner) : "") +
    (inst.mobile ? ("\nHelpline: " + inst.mobile) : "") +
    (inst.websiteUrl ? ("\nWebsite: " + inst.websiteUrl) : "");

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

  sendEmailClean(mailOptions);
  cache.put(nRateKey, String(nCount + 1), MAX_SENDS_WINDOW_SEC);

  return {
    ok: true,
    sent: true,
    pdfAttached: pdfAttached,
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
  return String(e || "").trim().toLowerCase();
}

function isValidEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160;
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
  var parts = email.split("@");
  if (parts.length !== 2) return email;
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
