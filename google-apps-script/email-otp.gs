/**
 * =========================================================================
 * YOU NEX — 100% FREE AUTO-EMAIL, OTP & OFFICIAL PDF MAILER (APPS SCRIPT v3.0)
 * =========================================================================
 * Setup Steps (2 Minutes, Zero Cost, Zero Server Required):
 * 1. Go to https://script.google.com and open your You Nex project (or New Project).
 * 2. Replace ALL code with this entire file and press Ctrl+S (Save).
 * 3. Click "Deploy" -> "Manage deployments" -> Edit (pencil) -> Version: "New version"
 *    (or "New deployment" -> Type: "Web app").
 *    - Execute as: "Me (your Gmail)"
 *    - Who has access: "Anyone"
 * 4. Click "Deploy", authorize Gmail permission, and keep the Web App URL in
 *    Super Admin -> Settings -> Free Email OTP (Google Apps Script).
 * =========================================================================
 */

var OTP_TTL_SECONDS = 300;        // 5 minutes expiry
var RESEND_COOLDOWN_SEC = 45;     // 45 seconds between OTP resends
var MAX_SENDS_WINDOW_SEC = 900;   // 15 minutes rate-limit window
var MAX_SENDS_PER_WINDOW = 5;     // Max 5 OTPs per email per 15 min
var MAX_NOTIFY_PER_WINDOW = 25;   // Max 25 auto-notification emails per recipient per 15 min
var MAX_VERIFY_ATTEMPTS = 5;      // Lock out OTP challenge after 5 wrong guesses

function doGet() {
  return jsonResponse({
    ok: true,
    service: "You Nex Free Auto-Email, OTP & PDF Mailer",
    version: "3.0",
    features: ["otp", "pdf_attachments", "attendance", "corrections", "fees", "results", "notices"],
    status: "ready"
  });
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var data = JSON.parse(raw);
    var action = String(data.action || "").trim().toLowerCase();

    if (action === "ping") {
      return jsonResponse({
        ok: true,
        status: "ready",
        version: "3.0",
        quotaRemaining: MailApp.getRemainingDailyQuota()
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

function buildOfficialPdfBlob(cfg) {
  var docTitle = sanitizeShort(cfg.docTitle || "OFFICIAL CONFIRMATION", 80);
  var inst = sanitizeShort(cfg.inst || "Coaching Institute", 90);
  var instMeta = sanitizeShort(cfg.instMeta || "", 140);
  var badgeText = sanitizeShort(cfg.badgeText || "VERIFIED", 40);
  var accentColor = cfg.accentColor || "#1d4ed8";
  var heroLabel = sanitizeShort(cfg.heroLabel || "", 50);
  var heroValue = sanitizeShort(cfg.heroValue || "", 40);
  var rows = cfg.rows || [];
  var note = sanitizeShort(cfg.note || "", 320);
  var fileName = String(cfg.fileName || "Document").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60) || "Document";

  var trHtml = rows.map(function (r, idx) {
    var bg = (idx % 2 === 1) ? "#f8fafc" : "#ffffff";
    return '<tr style="background:' + bg + ';">' +
      '<td style="padding:9px 12px;border:1px solid #cbd5e1;color:#475569;font-size:12px;font-weight:700;width:36%;">' + escapeHtml(r[0]) + '</td>' +
      '<td style="padding:9px 12px;border:1px solid #cbd5e1;color:#0f172a;font-size:12.5px;font-weight:700;">' + escapeHtml(r[1]) + '</td>' +
    '</tr>';
  }).join("");

  var pdfHtml =
    '<!DOCTYPE html><html><head><meta charset="UTF-8" />' +
    '<style>' +
      '@page { size: A4 portrait; margin: 14mm; }' +
      'body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 0; }' +
    '</style></head><body>' +
    '<div style="border:2px solid #0f172a;padding:18px 22px;">' +
      '<div style="height:4px;background:#0f172a;margin-bottom:2px;"></div>' +
      '<div style="height:2px;background:' + accentColor + ';margin-bottom:14px;"></div>' +
      '<table style="width:100%;border-collapse:collapse;margin-bottom:14px;border-bottom:1.5px solid #cbd5e1;padding-bottom:10px;">' +
        '<tr>' +
          '<td style="vertical-align:top;padding-bottom:10px;">' +
            '<div style="font-size:20px;font-weight:800;color:#0f172a;text-transform:uppercase;">' + escapeHtml(inst) + '</div>' +
            (instMeta ? '<div style="font-size:11px;color:#475569;margin-top:3px;">' + escapeHtml(instMeta) + '</div>' : '') +
          '</td>' +
          '<td style="vertical-align:top;text-align:right;padding-bottom:10px;">' +
            '<div style="display:inline-block;padding:4px 10px;border:1.5px solid ' + accentColor + ';color:' + accentColor + ';font-size:10px;font-weight:800;letter-spacing:0.8px;">' + escapeHtml(badgeText) + '</div>' +
            '<div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:5px;">' + escapeHtml(docTitle) + '</div>' +
          '</td>' +
        '</tr>' +
      '</table>' +
      (heroValue ? (
        '<div style="background:#f1f5f9;border:1.5px solid ' + accentColor + ';padding:12px 16px;text-align:center;margin:12px 0 16px;">' +
          '<div style="font-size:10px;font-weight:700;color:#475569;letter-spacing:1px;">' + escapeHtml(heroLabel) + '</div>' +
          '<div style="font-size:26px;font-weight:800;color:#0f172a;letter-spacing:2px;margin-top:3px;font-family:Courier New,monospace;">' + escapeHtml(heroValue) + '</div>' +
        '</div>'
      ) : '') +
      '<table style="width:100%;border-collapse:collapse;margin-top:8px;">' + trHtml + '</table>' +
      (note ? '<div style="margin-top:14px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:11px;color:#334155;line-height:1.55;"><strong>Note:</strong> ' + escapeHtml(note) + '</div>' : '') +
      '<table style="width:100%;border-collapse:collapse;margin-top:34px;">' +
        '<tr>' +
          '<td style="font-size:10.5px;color:#64748b;vertical-align:bottom;">Computer-generated official document · Valid without physical stamp</td>' +
          '<td style="text-align:right;vertical-align:bottom;">' +
            '<div style="display:inline-block;border-top:1.2px solid #0f172a;padding-top:4px;min-width:160px;text-align:center;font-size:11px;font-weight:700;color:#0f172a;">Authorized Signatory<br/><span style="font-weight:400;color:#64748b;">' + escapeHtml(inst) + '</span></div>' +
          '</td>' +
        '</tr>' +
      '</table>' +
    '</div>' +
    '</body></html>';

  return Utilities.newBlob(pdfHtml, "text/html", fileName + ".html")
    .getAs("application/pdf")
    .setName(fileName + ".pdf");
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
  var father = sanitizeShort(d.father || "", 80);
  var mother = sanitizeShort(d.mother || "", 80);
  var mobile = sanitizeShort(d.mobile || "", 30);
  var dob = sanitizeShort(d.dob || "", 25);
  var gender = sanitizeShort(d.gender || "", 20);
  var address = sanitizeShort(d.address || "", 160);
  var instCity = sanitizeShort(d.city || "", 80);
  var helpline = sanitizeShort(d.helpline || "", 30);
  var instMeta = [instCity, helpline ? ("Helpline: " + helpline) : ""].filter(Boolean).join(" · ");

  var refNo = sanitizeShort(d.refNo || "", 40);
  var rollNo = sanitizeShort(d.rollNo || "", 30);
  var course = sanitizeShort(d.course || "", 80);
  var batch = sanitizeShort(d.batch || "", 80);
  var tenantId = sanitizeShort(d.tenantId || "", 30);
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
  var footerNote = "Please keep this email for your official institute records.";
  var pdfCfg = null;

  if (template === "admission_submitted") {
    mailSubject = "Admission Application Received — Ref: " + refNo + " | " + inst;
    heading = "Online Admission Application Received";
    badgeText = "PENDING INSTITUTE APPROVAL";
    badgeBg = "#fffbeb";
    badgeColor = "#b45309";
    intro = "Namaste " + stuName + ", aapka online admission form " + inst + " me successfully receive ho gaya hai. Neeche diya gaya Reference Number sambhal kar rakhein — isse aap apna status track aur correction kar sakte hain.";
    highlightLabel = "ADMISSION REFERENCE NUMBER";
    highlightValue = refNo;
    if (father) rows.push(["Father's Name", father]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Preferred Batch", batch]);
    if (feeSummary) rows.push(["Fee Summary", feeSummary]);
    rows.push(["Current Status", "Pending Final Approval by Coaching Admin"]);
    ctaLabel = "Track Admission Status";
    ctaUrl = trackerUrl;
    footerNote = "Coaching Admin ke final approval ke baad aapke isi email par Admission Confirmation Letter (PDF) aur Official Roll Number auto-send ho jayega.";

  } else if (template === "admission_approved") {
    mailSubject = "Admission Confirmed! Official Roll No: " + rollNo + " (PDF Attached) — " + inst;
    heading = "Congratulations! Admission Confirmed";
    badgeText = "ADMISSION APPROVED";
    badgeBg = "#ecfdf5";
    badgeColor = "#047857";
    intro = "Namaste " + stuName + ", badhai ho! " + inst + " ne aapka admission officially confirm kar diya hai. Aapka Official Admission Confirmation Letter PDF is email ke saath attach hai.";
    highlightLabel = "OFFICIAL ROLL NUMBER";
    highlightValue = rollNo;
    if (refNo) rows.push(["Reference Number", refNo]);
    if (father) rows.push(["Father's Name", father]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Assigned Batch", batch]);
    if (feeSummary) rows.push(["Fee Structure", feeSummary]);
    if (tenantId) rows.push(["Institute Code", tenantId]);
    rows.push(["Student App Login", "Student App me seedha apne isi Email ID se OTP ya Password dwara login karein"]);
    ctaLabel = "Open Student Portal";
    ctaUrl = loginUrl || trackerUrl;
    footerNote = "Attached PDF (Admission Confirmation Slip) ko download karke sambhal kar rakhein.";

    var pdfRows = [
      ["Student Full Name", stuName],
      ["Official Roll Number", rollNo || "Issued"]
    ];
    if (refNo) pdfRows.push(["Admission Reference No", refNo]);
    if (father) pdfRows.push(["Father / Guardian Name", father]);
    if (mother) pdfRows.push(["Mother's Name", mother]);
    if (gender || dob) pdfRows.push(["Gender / DOB", [gender, dob].filter(Boolean).join(" · ")]);
    if (mobile) pdfRows.push(["Registered Mobile", mobile]);
    pdfRows.push(["Registered Email", email]);
    if (course) pdfRows.push(["Course Enrolled", course]);
    if (batch) pdfRows.push(["Assigned Batch", batch]);
    if (feeSummary) pdfRows.push(["Fee Details", feeSummary]);
    if (address) pdfRows.push(["Address", address]);
    pdfRows.push(["Admission Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")]);
    if (tenantId) pdfRows.push(["Institute Tenant Code", tenantId]);

    pdfCfg = {
      docTitle: "ADMISSION CONFIRMATION LETTER",
      inst: inst,
      instMeta: instMeta,
      badgeText: "ADMISSION CONFIRMED",
      accentColor: "#15803d",
      heroLabel: "OFFICIAL ALLOTTED ROLL NUMBER",
      heroValue: rollNo || refNo,
      rows: pdfRows,
      note: "Student App me login karne ke liye apna registered Email ID (" + email + ") use karein. Class timing, attendance, fee receipts aur exam results wahin milenge.",
      fileName: "Admission_Confirmation_" + (rollNo || refNo || stuName)
    };

  } else if (template === "admission_rejected") {
    mailSubject = "Admission Application Update — Ref: " + refNo + " | " + inst;
    heading = "Admission Application Update";
    badgeText = "ACTION NEEDED";
    badgeBg = "#fef2f2";
    badgeColor = "#b91c1c";
    intro = "Namaste " + stuName + ", aapke online admission application (" + refNo + ") par " + inst + " office ka update aaya hai.";
    highlightLabel = "REFERENCE NUMBER";
    highlightValue = refNo;
    if (course) rows.push(["Course", course]);
    if (remark) rows.push(["Institute Remark", remark]);
    ctaLabel = "Check Status / Request Correction";
    ctaUrl = trackerUrl;

  } else if (template === "correction_submitted") {
    mailSubject = "Form Correction Request Received — " + corId + " | " + inst;
    heading = "Correction Request Submitted";
    badgeText = "UNDER REVIEW";
    intro = "Namaste " + stuName + ", aapka form correction request " + inst + " office ko mil gaya hai. Aap Correction ID se live status track kar sakte hain.";
    highlightLabel = "CORRECTION ID";
    highlightValue = corId;
    if (refNo) rows.push(["Application / Roll No", refNo]);
    if (changesText) rows.push(["Requested Changes", changesText]);
    if (remark) rows.push(["Reason", remark]);
    ctaLabel = "Track Correction Status";
    ctaUrl = trackerUrl;

  } else if (template === "correction_approved") {
    mailSubject = "Form Correction Approved & Updated — " + corId + " (PDF Attached) | " + inst;
    heading = "Form Correction Approved";
    badgeText = "UPDATED SUCCESSFULLY";
    badgeBg = "#ecfdf5";
    badgeColor = "#047857";
    intro = "Namaste " + stuName + ", aapki correction request (" + corId + ") approve karke aapke official student record me update kar di gayi hai. Updated record PDF attach hai.";
    highlightLabel = "CORRECTION ID";
    highlightValue = corId;
    if (refNo) rows.push(["Application / Roll No", refNo]);
    if (changesText) rows.push(["Updated Fields", changesText]);
    if (remark) rows.push(["Admin Note", remark]);
    ctaLabel = "View Updated Status";
    ctaUrl = trackerUrl;

    pdfCfg = {
      docTitle: "CORRECTION CONFIRMATION SLIP",
      inst: inst,
      instMeta: instMeta,
      badgeText: "RECORD UPDATED",
      accentColor: "#15803d",
      heroLabel: "CORRECTION REQUEST ID",
      heroValue: corId,
      rows: [
        ["Student Name", stuName],
        ["Application / Roll No", refNo || rollNo || "-"],
        ["Registered Email", email],
        ["Updated Fields", changesText || "Student Profile Updated"],
        ["Status", "Approved & Synced in Official Record"],
        ["Updated Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")]
      ],
      note: "Aapke naye details official database, ID card aur Student App me update ho chuke hain.",
      fileName: "Correction_Approved_" + corId
    };

  } else if (template === "correction_rejected") {
    mailSubject = "Form Correction Update — " + corId + " | " + inst;
    heading = "Correction Request Not Approved";
    badgeText = "CORRECTION REJECTED";
    badgeBg = "#fef2f2";
    badgeColor = "#b91c1c";
    intro = "Namaste " + stuName + ", aapki correction request (" + corId + ") par " + inst + " admin ne remark diya hai.";
    highlightLabel = "CORRECTION ID";
    highlightValue = corId;
    if (refNo) rows.push(["Application / Roll No", refNo]);
    if (changesText) rows.push(["Requested Fields", changesText]);
    if (remark) rows.push(["Admin Reason / Remark", remark]);
    ctaLabel = "Track / Submit New Correction";
    ctaUrl = trackerUrl;

  } else if (template === "attendance_marked") {
    var stUp = String(statusStr || "Present").toUpperCase();
    var isAbs = stUp === "ABSENT";
    var isLate = stUp === "LATE";
    var isLeave = stUp === "LEAVE";
    badgeBg = isAbs ? "#fef2f2" : (isLate ? "#fffbeb" : (isLeave ? "#eff6ff" : "#ecfdf5"));
    badgeColor = isAbs ? "#b91c1c" : (isLate ? "#b45309" : (isLeave ? "#1d4ed8" : "#047857"));
    badgeText = "ATTENDANCE: " + stUp;
    mailSubject = "Attendance Alert (" + statusStr + ") — " + stuName + " | " + (dateStr || "Today") + " | " + inst;
    heading = isAbs ? "Student Absent Alert" : ("Attendance Marked: " + statusStr);
    intro = isAbs
      ? ("Namaste, " + inst + " se suchna hai ki " + stuName + " (Roll No: " + (rollNo || "-") + ") aaj (" + (dateStr || "Today") + ") class me ABSENT raha/rahi.")
      : ("Namaste, " + inst + " me " + stuName + " (Roll No: " + (rollNo || "-") + ") ki aaj ki attendance (" + statusStr + ") safely mark ho gayi hai.");
    highlightLabel = "ATTENDANCE STATUS (" + (dateStr || "TODAY") + ")";
    highlightValue = stUp;
    if (rollNo) rows.push(["Official Roll No", rollNo]);
    if (batch) rows.push(["Batch", batch]);
    if (course) rows.push(["Course", course]);
    if (subject) rows.push(["Subject", subject]);
    if (timeStr) rows.push(["Marked Time", timeStr]);
    if (attPct) rows.push(["Overall Attendance", attPct]);
    if (markedBy) rows.push(["Marked By", markedBy]);
    ctaLabel = "View Attendance Register";
    ctaUrl = loginUrl || trackerUrl;
    footerNote = isAbs ? "Kripya anupasthiti ka karan office ya Student App me update karein." : "Regular class attendance ke liye dhanyavaad.";

  } else if (template === "fee_receipt") {
    mailSubject = "Fee Receipt " + receiptId + " (₹" + amountPaid + ") — PDF Attached | " + inst;
    heading = "Fee Payment Received";
    badgeText = "PAYMENT CONFIRMED";
    badgeBg = "#ecfdf5";
    badgeColor = "#047857";
    intro = "Namaste " + stuName + ", " + inst + " me aapki ₹" + amountPaid + " fee successfully jama ho gayi hai. Official Fee Receipt PDF is email ke saath attach hai.";
    highlightLabel = "OFFICIAL RECEIPT NUMBER";
    highlightValue = receiptId;
    if (rollNo) rows.push(["Roll Number", rollNo]);
    if (course || batch) rows.push(["Course / Batch", [course, batch].filter(Boolean).join(" · ")]);
    rows.push(["Amount Paid", "₹" + amountPaid]);
    if (paymentMode) rows.push(["Payment Mode", paymentMode]);
    if (discountText) rows.push(["Discount / Coupon", discountText]);
    if (remainingDue) rows.push(["Remaining Balance Due", "₹" + remainingDue]);
    if (dateStr) rows.push(["Payment Date", dateStr]);
    ctaLabel = "View Fee Ledger in Student App";
    ctaUrl = loginUrl || trackerUrl;

    pdfCfg = {
      docTitle: "OFFICIAL FEE RECEIPT",
      inst: inst,
      instMeta: instMeta,
      badgeText: "PAID",
      accentColor: "#1d4ed8",
      heroLabel: "RECEIPT NUMBER",
      heroValue: receiptId,
      rows: [
        ["Student Name", stuName],
        ["Roll Number", rollNo || "-"],
        ["Course & Batch", [course, batch].filter(Boolean).join(" · ") || "-"],
        ["Payment Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")],
        ["Payment Mode", paymentMode || "Cash"],
        ["Amount Received", "Rs. " + amountPaid],
        ["Discount / Concession", discountText || "None"],
        ["Remaining Balance Due", "Rs. " + (remainingDue || "0")],
        ["Remarks", remark || "Tuition Fee Installment"]
      ],
      note: "Thank you for your payment! Keep this official PDF receipt for future verification.",
      fileName: "Fee_Receipt_" + receiptId
    };

  } else if (template === "fee_due_reminder") {
    mailSubject = "Fee Due Reminder (₹" + remainingDue + ") — " + stuName + " | " + inst;
    heading = "Fee Installment Reminder";
    badgeText = "FEE REMINDER";
    badgeBg = "#fffbeb";
    badgeColor = "#b45309";
    intro = "Namaste " + stuName + ", " + inst + " me aapki pending course fee jama karne ka friendly reminder hai.";
    highlightLabel = "PENDING FEE BALANCE";
    highlightValue = "₹" + remainingDue;
    if (rollNo) rows.push(["Roll Number", rollNo]);
    if (course || batch) rows.push(["Course / Batch", [course, batch].filter(Boolean).join(" · ")]);
    if (feeSummary) rows.push(["Fee Summary", feeSummary]);
    if (dateStr) rows.push(["Due Date", dateStr]);
    ctaLabel = "Check Fee Status";
    ctaUrl = loginUrl || trackerUrl;

  } else if (template === "exam_result_published") {
    mailSubject = "Exam Result Published: " + examName + " | " + inst;
    heading = "Exam Result Declared";
    badgeText = "RESULT LIVE";
    badgeBg = "#eff6ff";
    badgeColor = "#1d4ed8";
    intro = "Namaste " + stuName + ", " + inst + " dwara " + examName + " ka result publish kar diya gaya hai.";
    highlightLabel = scoreText ? "YOUR SCORE" : "EXAM RESULT LIVE";
    highlightValue = scoreText || examName;
    if (rollNo) rows.push(["Roll Number", rollNo]);
    if (examName) rows.push(["Exam / Test", examName]);
    if (subject) rows.push(["Subject", subject]);
    if (batch) rows.push(["Batch", batch]);
    if (rankText) rows.push(["Rank / Percentage", rankText]);
    ctaLabel = "View Full Result & Rank";
    ctaUrl = loginUrl || trackerUrl;

  } else if (template === "student_updated") {
    mailSubject = "Student Record Updated — " + stuName + " | " + inst;
    heading = "Your Student Record Was Updated";
    badgeText = "PROFILE UPDATED";
    intro = "Namaste " + stuName + ", " + inst + " admin ne aapke student record me update kiya hai.";
    if (rollNo) rows.push(["Roll Number", rollNo]);
    if (course) rows.push(["Course", course]);
    if (batch) rows.push(["Batch", batch]);
    if (changesText) rows.push(["Update Details", changesText]);
    ctaLabel = "Open Student App";
    ctaUrl = loginUrl || trackerUrl;

  } else if (template === "general_notice") {
    mailSubject = (noticeTitle || "Important Notice") + " | " + inst;
    heading = noticeTitle || "Official Institute Notice";
    badgeText = "INSTITUTE NOTICE";
    intro = noticeBody || ("Namaste " + stuName + ", " + inst + " se naya official notice jari hua hai.");
    if (batch) rows.push(["Target Batch", batch]);
    if (dateStr) rows.push(["Notice Date", dateStr]);
    if (markedBy) rows.push(["Issued By", markedBy]);
    ctaLabel = "Open Student Portal";
    ctaUrl = loginUrl || trackerUrl;

  } else {
    return jsonResponse({ ok: false, error: "Unknown notification template: " + template });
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
            '<div style="font-size:24px;font-weight:800;letter-spacing:1.5px;color:#0f172a;font-family:monospace;margin-top:4px;">' + escapeHtml(highlightValue) + '</div>' +
          '</div>'
        ) : '') +
        (rowsHtml ? '<table style="width:100%;border-collapse:collapse;margin-top:8px;">' + rowsHtml + '</table>' : '') +
        ctaHtml +
        '<p style="margin:18px 0 0;font-size:12.5px;color:#64748b;line-height:1.5;">' + escapeHtml(footerNote) + '</p>' +
      '</div>' +
      '<div style="text-align:center;font-size:11px;color:#94a3b8;margin-top:12px;">' + escapeHtml(inst) + ' · Automated Institute Notification</div>' +
    '</div>';

  var plainBody =
    inst + "\n" + heading + "\n\n" + intro + "\n\n" +
    (highlightValue ? (highlightLabel + ": " + highlightValue + "\n") : "") +
    rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
    (ctaUrl ? ("\n\nLink: " + ctaUrl) : "") +
    "\n\n" + footerNote;

  var mailOptions = {
    to: email,
    subject: mailSubject,
    body: plainBody,
    htmlBody: htmlBody,
    name: inst
  };

  var pdfAttached = false;
  if (pdfCfg) {
    try {
      var blob = buildOfficialPdfBlob(pdfCfg);
      if (blob) {
        mailOptions.attachments = [blob];
        pdfAttached = true;
      }
    } catch (pdfErr) {
      // Deliver email gracefully even if PDF generation fails transiently
    }
  }

  MailApp.sendEmail(mailOptions);

  return jsonResponse({
    ok: true,
    sent: true,
    pdfAttached: pdfAttached,
    template: template,
    maskedEmail: maskEmail(email)
  });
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
