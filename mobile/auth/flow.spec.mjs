import test from 'node:test'
import assert from 'node:assert/strict'
import { emailCode, validEmail } from '../ui/email.ts'
import { attempt } from './flow.ts'

// The fake records method names only. It never creates a Clerk session or user.
function fixture () {
  const calls = []
  const ok = { error: null }
  const signIn = {
    status: 'needs_first_factor',
    createdSessionId: null,
    emailCode: {
      sendCode: async options => {
        calls.push(options ? 'send' : 'resend')
        if (options) assert.deepEqual(options, { emailAddress: 'person@example.invalid' })
        return ok
      },
      verifyCode: async () => {
        calls.push('verify')
        signIn.status = 'complete'
        signIn.createdSessionId = 'local-test'
        return ok
      },
    },
    passkey: async options => {
      calls.push('passkey')
      assert.equal(options.flow, 'discoverable')
      signIn.status = 'complete'
      signIn.createdSessionId = 'local-test'
      return ok
    },
    reset: async () => { calls.push('reset'); return ok },
    finalize: async () => { calls.push('finalize'); return ok },
  }
  return { calls, signIn }
}

test('email sign-in sends once per request and finalizes only after verification', async () => {
  const { calls, signIn } = fixture()
  assert.equal(await attempt(signIn, { type: 'send', email: ' person@example.invalid ' }, false), 'sent')
  assert.equal(await attempt(signIn, { type: 'resend' }, false), 'sent')
  assert.deepEqual(calls, ['send', 'resend'])
  assert.equal(await attempt(signIn, { type: 'verify', code: '000000' }, false), 'complete')
  assert.deepEqual(calls, ['send', 'resend', 'verify', 'finalize'])
})

test('incomplete credentials and disabled passkeys never reach Clerk', async () => {
  const { calls, signIn } = fixture()
  for (const request of [{ type: 'send', email: '' }, { type: 'verify', code: '123' }, { type: 'passkey' }]) {
    assert.equal(await attempt(signIn, request, false), 'failed')
  }
  assert.deepEqual(calls, [])
})

test('passkey opens a discoverable credential prompt, cancellation cannot switch to email', async () => {
  const { calls, signIn } = fixture()
  assert.equal(await attempt(signIn, { type: 'passkey' }, true), 'complete')
  assert.deepEqual(calls, ['passkey', 'finalize'])
  signIn.passkey = async () => { throw new Error('cancelled') }
  assert.equal(await attempt(signIn, { type: 'passkey' }, true), 'failed')
  assert.equal(await attempt(signIn, { type: 'restart' }, true), 'restart')
  assert.deepEqual(calls, ['passkey', 'finalize', 'reset'])
})

test('extra factors, missing sessions and provider failures cannot signal success', async () => {
  const { calls, signIn } = fixture()
  signIn.emailCode.verifyCode = async () => ({ error: null })
  for (const status of ['needs_second_factor', 'needs_client_trust', 'needs_protect_check', 'complete']) {
    signIn.status = status
    assert.equal(await attempt(signIn, { type: 'verify', code: '000000' }, true), 'extra')
  }
  assert.deepEqual(calls, [])
  signIn.finalize = async () => ({ error: new Error('offline') })
  assert.equal(await attempt(signIn, { type: 'passkey' }, true), 'failed')
})

test('email field and six-digit paste handle spaces without accepting unrelated digits', () => {
  assert.ok(validEmail(' person@example.invalid '))
  assert.ok(!validEmail('person@'))
  assert.equal(emailCode('012 345'), '012345')
  assert.equal(emailCode('012-345'), '012345')
  assert.equal(emailCode('1234567'), undefined)
  assert.equal(emailCode('code 123456'), undefined)
})
