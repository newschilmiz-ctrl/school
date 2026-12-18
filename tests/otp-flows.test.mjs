import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const otp = require('../younex-otp.js');

const VALID_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbx1234567890_TestScript/exec';

test('normalizeConfig sanitizes senderName email and defaults flow toggles accurately', () => {
  const cfg = otp.normalizeConfig({
    enabled: true,
    scriptUrl: VALID_SCRIPT_URL,
    senderName: 'admin@gmail.com',
    flows: {
      instituteSignup: true,
      onlineAdmission: false,
      forgotPassword: false,
      adminLogin: true,
      teacherLogin: true,
      studentLogin: false
    }
  });
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.senderName, 'You Nex');
  assert.deepEqual(cfg.flows, {
    instituteSignup: true,
    adminLogin: true,
    teacherLogin: true,
    studentLogin: false,
    forgotPassword: false,
    onlineAdmission: false
  });
});

test('all 6 OTP flows report active only when global enabled, valid scriptUrl, and flow checkbox are true', () => {
  const base = {
    enabled: true,
    scriptUrl: VALID_SCRIPT_URL,
    flows: {
      instituteSignup: true,
      onlineAdmission: false,
      forgotPassword: true,
      adminLogin: true,
      teacherLogin: true,
      studentLogin: false
    }
  };

  assert.equal(otp.isFlowActive(base, 'instituteSignup'), true);
  assert.equal(otp.isFlowActive(base, 'onlineAdmission'), false);
  assert.equal(otp.isFlowActive(base, 'forgotPassword'), true);
  assert.equal(otp.isFlowActive(base, 'adminLogin'), true);
  assert.equal(otp.isFlowActive(base, 'teacherLogin'), true);
  assert.equal(otp.isFlowActive(base, 'studentLogin'), false);

  assert.equal(otp.evaluateFlowStatus(base, 'onlineAdmission').reason, 'flow_disabled');
  assert.equal(otp.evaluateFlowStatus({ ...base, enabled: false }, 'instituteSignup').reason, 'globally_disabled');
  assert.equal(otp.evaluateFlowStatus({ ...base, scriptUrl: '' }, 'instituteSignup').reason, 'not_configured');
});

test('turning OFF onlineAdmission disables OTP verification on both admission.html and institute.html (admission + correction)', () => {
  const admOffCfg = {
    enabled: true,
    scriptUrl: VALID_SCRIPT_URL,
    flows: {
      instituteSignup: true,
      onlineAdmission: false,
      forgotPassword: true,
      adminLogin: true,
      teacherLogin: true,
      studentLogin: false
    }
  };

  const offState = otp.getAdmissionVerificationState(admOffCfg);
  assert.equal(offState.onlineAdmissionOtp, false);
  assert.equal(offState.admissionFormOtp, false);
  assert.equal(offState.instituteAdmissionOtp, false);
  assert.equal(offState.instituteCorrectionOtp, false);
  assert.equal(offState.reason, 'flow_disabled');

  const admOnCfg = {
    ...admOffCfg,
    flows: { ...admOffCfg.flows, onlineAdmission: true }
  };
  const onState = otp.getAdmissionVerificationState(admOnCfg);
  assert.equal(onState.onlineAdmissionOtp, true);
  assert.equal(onState.admissionFormOtp, true);
  assert.equal(onState.instituteAdmissionOtp, true);
  assert.equal(onState.instituteCorrectionOtp, true);
  assert.equal(onState.reason, 'ok');
});

test('getConfig fetches fresh config with no-store when forceRefresh is true and setCachedConfig updates state', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    otp.invalidateConfigCache();
    globalThis.fetch = async () => {
      calls++;
      return {
        ok: true,
        json: async () => ({
          enabled: true,
          scriptUrl: VALID_SCRIPT_URL,
          flows: {
            instituteSignup: false,
            onlineAdmission: false,
            forgotPassword: false,
            adminLogin: true,
            teacherLogin: false,
            studentLogin: true
          }
        })
      };
    };

    assert.equal(await otp.isFlowEnabled('onlineAdmission'), false);
    assert.equal(await otp.isFlowEnabled('adminLogin'), true);
    assert.equal(await otp.isFlowEnabled('forgotPassword'), false);
    assert.equal(await otp.isFlowEnabled('studentLogin'), true);
    assert.equal(calls, 4);

    otp.setCachedConfig({
      enabled: true,
      scriptUrl: VALID_SCRIPT_URL,
      flows: { onlineAdmission: true }
    });
    assert.equal(await otp.isFlowEnabled('onlineAdmission', false), true);
  } finally {
    globalThis.fetch = originalFetch;
    otp.invalidateConfigCache();
  }
});

test('cleanPurpose strips header injection chars and limits length', () => {
  assert.equal(otp.cleanPurpose('  Admin\r\nLogin <script>  '), 'Admin Login script');
  assert.equal(otp.cleanPurpose(''), 'Verification');
  assert.equal(otp.cleanPurpose('A'.repeat(80)).length, 48);
});

test('isCooldownError and parseCooldownRemainingSec detect structured COOLDOWN responses and fallback text', () => {
  const errObj = new Error('Kripya 27 seconds pratiksha karein.');
  errObj.serverPayload = { ok: false, code: 'COOLDOWN', cooldownRemainingSec: 27 };
  assert.equal(otp.isCooldownError(errObj), true);
  assert.equal(otp.parseCooldownRemainingSec(errObj), 27);

  assert.equal(otp.isCooldownError({ message: 'Please wait 19 sec before retry' }), true);
  assert.equal(otp.parseCooldownRemainingSec({ message: 'Please wait 19 seconds' }), 19);
  assert.equal(otp.isCooldownError({ message: 'Invalid OTP' }), false);
});

test('saveActiveChallenge, loadActiveChallenge, and clearActiveChallenge persist and evict expired entries', () => {
  const store = new Map();
  const mockStorage = {
    setItem: (k, v) => store.set(k, v),
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    removeItem: (k) => store.delete(k)
  };

  const now = 1_700_000_000_000;
  const ok = otp.saveActiveChallenge('User@Example.com', 'Admission\nVerification', {
    challengeId: 'ch_abc123',
    scriptUrlUsed: VALID_SCRIPT_URL,
    expiresAt: now + 300_000,
    cooldownUntil: now + 30_000
  }, mockStorage);
  assert.equal(ok, true);

  const loaded = otp.loadActiveChallenge('user@example.com', 'Admission Verification', mockStorage, now + 5_000);
  assert.ok(loaded);
  assert.equal(loaded.challengeId, 'ch_abc123');
  assert.equal(loaded.scriptUrlUsed, VALID_SCRIPT_URL);

  // Expired challenge is evicted automatically
  const expired = otp.loadActiveChallenge('user@example.com', 'Admission Verification', mockStorage, now + 301_000);
  assert.equal(expired, null);
  assert.equal(store.size, 0);

  // Explicit clear works
  otp.saveActiveChallenge('user@example.com', 'Admission Verification', {
    challengeId: 'ch_xyz',
    expiresAt: now + 300_000
  }, mockStorage);
  otp.clearActiveChallenge('user@example.com', 'Admission Verification', mockStorage);
  assert.equal(store.size, 0);
});

test('sendOtp never auto-retries transient network failure and reports AbortError timeouts cleanly', async () => {
  const originalFetch = globalThis.fetch;
  try {
    otp.setCachedConfig({
      enabled: true,
      scriptUrl: VALID_SCRIPT_URL,
      senderName: 'You Nex',
      flows: { adminLogin: true }
    });

    // 1) Network failure should NOT trigger a second send call (prevents 30s cooldown lockouts)
    let sendCalls = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('settings/emailOtp.json')) {
        return {
          ok: true,
          json: async () => ({ enabled: true, scriptUrl: VALID_SCRIPT_URL, flows: { adminLogin: true } })
        };
      }
      sendCalls++;
      throw new Error('ECONNRESET');
    };
    await assert.rejects(
      () => otp.sendOtp('test@example.com', 'Admin Login'),
      /Network\/CORS error/
    );
    assert.equal(sendCalls, 1);

    // 2) AbortError should surface timeout message cleanly and also only send once
    let abortCalls = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('settings/emailOtp.json')) {
        return {
          ok: true,
          json: async () => ({ enabled: true, scriptUrl: VALID_SCRIPT_URL, flows: { adminLogin: true } })
        };
      }
      abortCalls++;
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    };
    await assert.rejects(
      () => otp.sendOtp('test@example.com', 'Admin Login'),
      /Timeout/i
    );
    assert.equal(abortCalls, 1);

    // 3) Successful send returns scriptUrlUsed and normalized purpose
    globalThis.fetch = async (url) => {
      if (String(url).includes('settings/emailOtp.json')) {
        return {
          ok: true,
          json: async () => ({ enabled: true, scriptUrl: VALID_SCRIPT_URL, flows: { adminLogin: true } })
        };
      }
      return {
        ok: true,
        text: async () => JSON.stringify({ ok: true, challengeId: 'ch_999', maskedEmail: 'te***t@example.com', expiresInSec: 300, cooldownSec: 30 })
      };
    };
    const res = await otp.sendOtp('test@example.com', 'Admin\nLogin');
    assert.equal(res.ok, true);
    assert.equal(res.challengeId, 'ch_999');
    assert.equal(res.scriptUrlUsed, VALID_SCRIPT_URL);
    assert.equal(res.purpose, 'Admin Login');
  } finally {
    globalThis.fetch = originalFetch;
    otp.invalidateConfigCache();
  }
});

test('embedded getAppsScriptSource exposes v5.5 persistent OTP storage and structured cooldown payloads', () => {
  const src = otp.getAppsScriptSource();
  assert.match(src, /var APP_VERSION = "5\.5";/);
  assert.match(src, /PropertiesService\.getScriptProperties/);
  assert.match(src, /code:\s*"COOLDOWN"/);
  assert.match(src, /cooldownRemainingSec/);
});

