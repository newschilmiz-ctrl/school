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
