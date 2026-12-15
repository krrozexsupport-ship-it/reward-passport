import test from 'node:test';
import assert from 'node:assert/strict';
import { PassportVault, VaultError } from './vault';

test('admin passcode first-run claim locks permanently and honors env override', () => {
  const vault = new PassportVault({ filePath: null, encryptionKey: 'test-key-admin' });

  assert.equal(vault.getAdminAuthStatus().configured, false);
  assert.equal(vault.getAdminAuthStatus().mode, 'unclaimed');

  // Short passcode rejected
  assert.throws(() => vault.claimAdminPasscode('short', null), VaultError);

  // First-run claim succeeds
  vault.claimAdminPasscode('RoseX-Master-2027!', 'owner@rosex.app');
  assert.equal(vault.getAdminAuthStatus().configured, true);
  assert.equal(vault.getAdminAuthStatus().mode, 'claimed');
  assert.equal(vault.verifyAdminPasscode('RoseX-Master-2027!'), true);
  assert.equal(vault.verifyAdminPasscode('WrongPasscode!'), false);

  // Second claim attempt permanently blocked
  assert.throws(() => vault.claimAdminPasscode('Another-Pass-2027!', null), VaultError);

  // Environment variable override supersedes claimed passcode
  assert.equal(vault.getAdminAuthStatus('EnvMasterPass!99').mode, 'env');
  assert.equal(vault.verifyAdminPasscode('EnvMasterPass!99', 'EnvMasterPass!99'), true);
  assert.equal(vault.verifyAdminPasscode('RoseX-Master-2027!', 'EnvMasterPass!99'), false);
});

test('full passport holder PIN lockout, admin unlock, gift card assignment, duplicate block, and owner reveal journey', () => {
  const vault = new PassportVault({ filePath: null, encryptionKey: 'test-key-journey' });
  const now = 1_750_000_000_000;

  // 1. Holder registers & sets 6-digit PIN
  vault.setupUserPin({
    uid: 'uid-holder-1',
    email: 'Holder@RoseX.Test',
    displayName: 'Maya Lin',
    pin: '246810',
  });

  // Duplicate setup rejected
  assert.throws(
    () =>
      vault.setupUserPin({
        uid: 'uid-holder-1',
        email: 'holder@rosex.test',
        pin: '111111',
      }),
    VaultError
  );

  // 2. Five wrong attempts trigger lockout
  for (let i = 1; i <= 4; i++) {
    const res = vault.verifyUserPin({ uid: 'uid-holder-1', pin: '000000', now });
    assert.equal(res.ok, false);
    assert.equal(res.status.isLocked, false);
    assert.equal(res.status.remainingAttempts, 5 - i);
  }
  const fifth = vault.verifyUserPin({ uid: 'uid-holder-1', pin: '000000', now });
  assert.equal(fifth.ok, false);
  assert.equal(fifth.status.isLocked, true);
  assert.equal(fifth.status.remainingAttempts, 0);

  // Even the right PIN is blocked while locked
  assert.throws(
    () => vault.verifyUserPin({ uid: 'uid-holder-1', pin: '246810', now: now + 5000 }),
    VaultError
  );

  // 3. Admin unlocks PIN attempts -> right PIN succeeds
  const unlocked = vault.unlockUserPin('uid-holder-1');
  assert.equal(unlocked.isLocked, false);
  const okVerify = vault.verifyUserPin({ uid: 'uid-holder-1', pin: '246810', now: now + 6000 });
  assert.equal(okVerify.ok, true);

  // 4. Admin assigns real encrypted gift card
  const assigned = vault.assignGiftCard({
    recipientEmail: 'HOLDER@ROSEX.TEST',
    brand: 'Amazon',
    amount: 75,
    currency: 'usd',
    note: 'Top contributor award',
    secretCode: 'AMZN-RX27-ABCD-9988',
    assignedBy: 'admin@rosex.app',
  });
  assert.equal(assigned.recipientEmail, 'holder@rosex.test');
  assert.equal(assigned.status, 'ASSIGNED');
  assert.equal(assigned.codeHint, '••••-9988');
  assert.equal('encryptedCode' in assigned, false);

  // Duplicate redeem code rejected (even with different formatting)
  assert.throws(
    () =>
      vault.assignGiftCard({
        recipientEmail: 'someoneelse@rosex.test',
        brand: 'Amazon',
        amount: 25,
        currency: 'USD',
        secretCode: 'amzn rx27 abcd 9988',
        assignedBy: 'admin@rosex.app',
      }),
    VaultError
  );

  // Admin list never contains plaintext code
  const adminList = vault.listAllCardsForAdmin();
  assert.equal(adminList.length, 1);
  assert.equal(JSON.stringify(adminList).includes('AMZN-RX27-ABCD-9988'), false);

  // 5. Other user cannot see or reveal Maya's gift card
  assert.equal(vault.listCardsForUser('other@rosex.test').length, 0);
  assert.throws(
    () =>
      vault.revealCardForUser({
        cardId: assigned.id,
        uid: 'uid-other',
        email: 'other@rosex.test',
      }),
    VaultError
  );

  // 6. Owning user reveals decrypted code -> status updates to REDEEMED
  const revealed = vault.revealCardForUser({
    cardId: assigned.id,
    uid: 'uid-holder-1',
    email: 'holder@rosex.test',
  });
  assert.equal(revealed.redeemCode, 'AMZN-RX27-ABCD-9988');
  assert.equal(revealed.card.status, 'REDEEMED');
  assert.ok(revealed.card.redeemedAt);

  // Redeemed card cannot be revoked
  assert.throws(() => vault.revokeCard(assigned.id), VaultError);

  // Unassigned card can be revoked cleanly
  const secondCard = vault.assignGiftCard({
    recipientEmail: 'holder@rosex.test',
    brand: 'Apple',
    amount: 50,
    currency: 'USD',
    secretCode: 'APPL-2027-5544-1122',
    assignedBy: 'admin@rosex.app',
  });
  const revoked = vault.revokeCard(secondCard.id);
  assert.equal(revoked.id, secondCard.id);
  assert.equal(vault.listAllCardsForAdmin().length, 1);

  // Admin reset PIN clears hash so user can set a new PIN
  const reset = vault.resetUserPin('uid-holder-1');
  assert.equal(reset.hasPin, false);
});
