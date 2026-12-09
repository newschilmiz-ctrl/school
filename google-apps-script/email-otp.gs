/**
 * =========================================================================
 * YOU NEX — 100% FREE EMAIL OTP & ADMISSION EMAIL SERVER (GOOGLE APPS SCRIPT)
 * =========================================================================
 * Setup Steps (2 Minutes, Zero Cost, Zero Server Required):
 * 1. Go to https://script.google.com and click "New Project".
 * 2. Delete the default code and paste this entire file.
 * 3. Click "Deploy" -> "New deployment" (or Manage deployments -> Edit -> New version).
 * 4. Select Type: "Web app".
 *    - Description: You Nex Email OTP & Admission Mailer
 *    - Execute as: "Me (your Gmail)"
 *    - Who has access: "Anyone"
 * 5. Click "Deploy", authorize Gmail permission, and copy the Web App URL
 *    (starts with https://script.google.com/macros/s/.../exec).
 * 6. Paste that URL in Super Admin -> Settings -> Free Email OTP (Google Apps Script).
 * =========================================================================
 */

var OTP_TTL_SECONDS = 300;        // 5 minutes expiry
var RESEND_COOLDOWN_SEC = 45;     // 45 seconds between resends
var MAX_SENDS_WINDOW_SEC = 900;   // 15 minutes rate-limit window
var MAX_SENDS_PER_WINDOW = 5;     // Max 5 OTPs per email per 15 min
var MAX_NOTIFY_PER_WINDOW = 8;    // Max 8 notification emails per email per 15 min
var MAX_VERIFY_ATTEMPTS = 5;      // Lock out challenge after 5 wrong guesses

function doGet() {
  return jsonResponse({
    ok: true,
    service: "You Nex Free Email OTP & Admission Mailer",
    version: "2.0",
    status: "ready"
  });
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var data = JSON.parse(raw);
    var action = String(data.action || "").trim().toLowerCase();

    if (action === "ping") {
      return jsonResponse({ ok: true, status: "ready", version: "2.0", quotaRemaining: MailApp.getRemainingDailyQuota() });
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
    return jsonResponse({ ok: false, error: "Unsupported action." });
  } catch (err) {
    return jsonResponse({ ok: false, error: "Request failed: " + String(err && err.message ? err.message : err) });
  }
}

function handleSendOtp(data) {
  var email = normalizeEmail(data.email);
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, error: "Valid email address enter karein." });
  }

  var purpose = sanitizeShort(data.purpose || "Verification", 48);
  var brand = sanitizeShort(data.brand || "You Nex", 60);
  var instituteName = sanitizeShort(data.instituteName || "", 80);

  var cache = CacheService.getScriptCache();
  var emailHash = sha256Hex(email);
  var cooldownKey = "otp_cd_" + emailHash;
  if (cache.get(cooldownKey)) {
    return jsonResponse({ ok: false, error: "Kripya naya OTP bhejne se pehle 45 seconds pratiksha karein." });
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

  cache.put("otp_ch_" + challengeId, JSON.stringify(record), OTP_TTL_SECONDS);
  cache.put(cooldownKey, "1", RESEND_COOLDOWN_SEC);
  cache.put(rateKey, String(sentCount + 1), MAX_SENDS_WINDOW_SEC);

  var titleBrand = instituteName ? (instituteName + " (" + brand + ")") : brand;
  var subject = otp + " is your " + titleBrand + " Verification Code (" + purpose + ")";
  var plainBody =
    "Namaste,\n\n" +
    "Your 6-digit verification OTP for " + purpose + " on " + titleBrand + " is:\n\n" +
    otp + "\n\n" +
    "This OTP is valid for 5 minutes. Do not share this code with anyone.\n\n" +
    "Regards,\n" + titleBrand;

  var htmlBody =
    '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;">' +
      '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px 24px;">' +
        '<div style="font-size:12px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:1px;">' + escapeHtml(titleBrand) + '</div>' +
        '<h2 style="margin:8px 0 6px;font-size:20px;color:#0f172a;">Email Verification OTP</h2>' +
        '<p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;">' +
          'Purpose: <strong>' + escapeHtml(purpose) + '</strong>. Neeche diya gaya 6-digit code enter karke verification complete karein:' +
        '</p>' +
        '<div style="background:#eff6ff;border:2px dashed #93c5fd;border-radius:10px;padding:16px;text-align:center;margin:16px 0;">' +
          '<div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#1e3a8a;font-family:monospace;">' + escapeHtml(otp) + '</div>' +
        '</div>' +
        '<p style="margin:14px 0 0;font-size:12.5px;color:#64748b;line-height:1.5;">' +
          '• Yeh OTP sirf <strong>5 minutes</strong> ke liye valid hai.<br/>' +
          '• Security ke liye yeh code kisi ke saath share na karein.' +
        '</p>' +
      '</div>' +
      '<div style="text-align:center;font-size:11px;color:#94a3b8;margin-top:12px;">' +
        'Automated security email · ' + escapeHtml(brand) +
      '</div>' +
    '</div>';

  MailApp.sendEmail({
    to: email,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: titleBrand
  });

  return jsonResponse({
    ok: true,
    challengeId: challengeId,
    maskedEmail: maskEmail(email),
    expiresInSec: OTP_TTL_SECONDS,
    cooldownSec: RESEND_COOLDOWN_SEC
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

function handleNotifyEmail(data) {
  var email = normalizeEmail(data.email);
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, error: "Valid recipient email required." });
  }

  var cache = CacheService.getScriptCache();
  var nRateKey = "ntf_rl_" + sha256Hex(email);
  var nCount = Number(cache.get(nRateKey) || 0);
  if (nCount >= MAX_NOTIFY_PER_WINDOW) {
    return jsonResponse({ ok: false, error: "Notification rate limit reached for this email." });
  }
  cache.put(nRateKey, String(nCount + 1), MAX_SENDS_WINDOW_SEC);

  var template = sanitizeShort(data.template || "admission_submitted", 40).toLowerCase();
  var brand = sanitizeShort(data.brand || "You Nex", 60);
  var inst = sanitizeShort(data.instituteName || brand, 90);
  var d = (data.data && typeof data.data === "object") ? data.data : {};

  var stuName = sanitizeShort(d.studentName || "Student", 80);
  var refNo = sanitizeShort(d.refNo || "", 40);
  var rollNo = sanitizeShort(d.rollNo || "", 30);
  var course = sanitizeShort(d.course || "", 80);
  var batch = sanitizeShort(d.batch || "", 80);
  var tenantId = sanitizeShort(d.tenantId || "", 30);
  var corId = sanitizeShort(d.corId || "", 40);
  var remark = sanitizeShort(d.remark || "", 240);
  var changesText = sanitizeShort(d.changesSummary || "", 400);
  var trackerUrl = sanitizeSafeUrl(d.trackerUrl || "");
  var loginUrl = sanitizeSafeUrl(d.loginUrl || "");
  var feeSummary = sanitizeShort(d.feeSummary || "", 120);

  var subject = "";
  var heading = "";
  var badgeText = "";
  var badgeBg = "#eff6ff";
  var badgeColor = "#1d4ed8";
  var intro = "";
  var highlightLabel = "";
  var highlightValue = "";
  var rows = [];
  var ctaLabel = "";
  var ctaUrl = "";
  var footerNote = "Please keep this email for your institute records.";

  if (template === "admission_submitted") {
    subject = "Admission Application Received — Ref: " + refNo + " | " + inst;
    heading = "Online Admission Application Received";
    badgeText = "PENDING INSTITUTE APPROVAL";
    badgeBg = "#fffbeb";
    badgeColor = "#b45309";
    intro = "Namaste " + stuName + ", aapka online admission form " + inst + " me successfully receive ho gaya hai. Neeche diya gaya Reference Number sambhal kar rakhein — isse aap apna admission status track aur correction kar sakte hain.";
    highlightLabel = "ADMISSION REFERENCE NUMBER";
    highlightValue = refNo;
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Preferred Batch", batch]);
    if (feeSummary) rows.push(["Fee Summary", feeSummary]);
    rows.push(["Current Status", "Pending Final Approval by Coaching Admin"]);
    ctaLabel = "Track Admission Status";
    ctaUrl = trackerUrl;
    footerNote = "Coaching Admin ke final approval ke baad aapke isi email par Admission Confirmation aur Official Roll Number auto-send ho jayega.";
  } else if (template === "admission_approved") {
    subject = "Admission Confirmed! Official Roll No: " + rollNo + " — " + inst;
    heading = "Congratulations! Admission Confirmed";
    badgeText = "ADMISSION APPROVED";
    badgeBg = "#ecfdf5";
    badgeColor = "#047857";
    intro = "Namaste " + stuName + ", badhai ho! " + inst + " ne aapka admission officially approve aur confirm kar diya hai. Aapka Official Roll Number neeche diya gaya hai:";
    highlightLabel = "OFFICIAL ROLL NUMBER";
    highlightValue = rollNo;
    if (refNo) rows.push(["Reference Number", refNo]);
    if (tenantId) rows.push(["Institute Tenant ID", tenantId]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Assigned Batch", batch]);
    if (feeSummary) rows.push(["Fee Structure", feeSummary]);
    rows.push(["Student App Default PIN", "Registered mobile ke last 4 digits (ya Email OTP login)"]);
    ctaLabel = "Open Student Portal";
    ctaUrl = loginUrl || trackerUrl;
    footerNote = "Student App me login karne ke liye Institute Tenant ID aur apna Roll No / Email use karein.";
  } else if (template === "admission_rejected") {
    subject = "Admission Application Update — Ref: " + refNo + " | " + inst;
    heading = "Admission Application Update";
    badgeText = "ACTION NEEDED / NOT APPROVED";
    badgeBg = "#fef2f2";
    badgeColor = "#b91c1c";
    intro = "Namaste " + stuName + ", aapke online admission application (" + refNo + ") par " + inst + " office ki taraf se update aaya hai.";
    highlightLabel = "REFERENCE NUMBER";
    highlightValue = refNo;
    if (course) rows.push(["Course", course]);
    if (remark) rows.push(["Institute Remark", remark]);
    ctaLabel = "Check Status / Request Correction";
    ctaUrl = trackerUrl;
  } else if (template === "correction_submitted") {
    subject = "Form Correction Request Received — " + corId + " | " + inst;
    heading = "Correction Request Submitted";
    badgeText = "UNDER REVIEW";
    badgeBg = "#eff6ff";
    badgeColor = "#1d4ed8";
    intro = "Namaste " + stuName + ", aapka form correction request " + inst + " office ko mil gaya hai. Admin verification ke baad details update kar di jayengi.";
    highlightLabel = "CORRECTION ID";
    highlightValue = corId;
    if (refNo) rows.push(["Application / Roll No", refNo]);
    if (changesText) rows.push(["Requested Changes", changesText]);
    if (remark) rows.push(["Reason", remark]);
    ctaLabel = "Track Status";
    ctaUrl = trackerUrl;
  } else if (template === "correction_approved") {
    subject = "Form Correction Approved & Updated — " + corId + " | " + inst;
    heading = "Form Correction Approved";
    badgeText = "UPDATED SUCCESSFULLY";
    badgeBg = "#ecfdf5";
    badgeColor = "#047857";
    intro = "Namaste " + stuName + ", aapki correction request (" + corId + ") " + inst + " dwara approve karke aapke official record me update kar di gayi hai.";
    highlightLabel = "CORRECTION ID";
    highlightValue = corId;
    if (refNo) rows.push(["Application / Roll No", refNo]);
    if (changesText) rows.push(["Updated Fields", changesText]);
    ctaLabel = "View Updated Status";
    ctaUrl = trackerUrl;
  } else {
    return jsonResponse({ ok: false, error: "Unknown notification template." });
  }

  var rowsHtml = rows.map(function (r) {
    return '<tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:42%;">' + escapeHtml(r[0]) + '</td>' +
           '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:700;">' + escapeHtml(r[1]) + '</td></tr>';
  }).join("");

  var ctaHtml = ctaUrl
    ? '<div style="margin-top:20px;text-align:center;"><a href="' + escapeHtml(ctaUrl) + '" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:11px 22px;border-radius:8px;">' + escapeHtml(ctaLabel || "Open Portal") + '</a></div>'
    : "";

  var htmlBody =
    '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:22px;background:#f8fafc;border-radius:12px;">' +
      '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:26px 24px;">' +
        '<div style="display:inline-block;background:' + badgeBg + ';color:' + badgeColor + ';font-size:11px;font-weight:800;letter-spacing:0.8px;padding:4px 10px;border-radius:6px;margin-bottom:10px;">' + escapeHtml(badgeText) + '</div>' +
        '<div style="font-size:13px;font-weight:700;color:#1d4ed8;">' + escapeHtml(inst) + '</div>' +
        '<h2 style="margin:6px 0 10px;font-size:21px;color:#0f172a;">' + escapeHtml(heading) + '</h2>' +
        '<p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.55;">' + escapeHtml(intro) + '</p>' +
        (highlightValue ? (
          '<div style="background:#f1f5f9;border:2px dashed #94a3b8;border-radius:10px;padding:14px;text-align:center;margin:14px 0 18px;">' +
            '<div style="font-size:11px;font-weight:700;color:#475569;letter-spacing:1px;">' + escapeHtml(highlightLabel) + '</div>' +
            '<div style="font-size:26px;font-weight:800;letter-spacing:2px;color:#0f172a;font-family:monospace;margin-top:4px;">' + escapeHtml(highlightValue) + '</div>' +
          '</div>'
        ) : '') +
        (rowsHtml ? '<table style="width:100%;border-collapse:collapse;margin-top:8px;">' + rowsHtml + '</table>' : '') +
        ctaHtml +
        '<p style="margin:18px 0 0;font-size:12.5px;color:#64748b;line-height:1.5;">' + escapeHtml(footerNote) + '</p>' +
      '</div>' +
      '<div style="text-align:center;font-size:11px;color:#94a3b8;margin-top:12px;">' + escapeHtml(inst) + ' · Automated Admission Notification</div>' +
    '</div>';

  var plainBody =
    inst + "\n" + heading + "\n\n" + intro + "\n\n" +
    (highlightValue ? (highlightLabel + ": " + highlightValue + "\n") : "") +
    rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
    (ctaUrl ? ("\n\nLink: " + ctaUrl) : "") +
    "\n\n" + footerNote;

  MailApp.sendEmail({
    to: email,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: inst
  });

  return jsonResponse({ ok: true, sent: true, template: template, maskedEmail: maskEmail(email) });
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
  if (/^https?:\/\/[^\s<>"]+$/i.test(u)) return u.slice(0, 400);
  return "";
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
