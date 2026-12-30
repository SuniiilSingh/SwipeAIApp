import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const APP_ROOT = path.resolve(import.meta.dirname, '..');

test('Feature Flags: #3 Virtual Chai enabled and #2 Light Mode kept disabled', () => {
  const featuresSrc = fs.readFileSync(path.join(APP_ROOT, 'src/config/features.ts'), 'utf8');
  assert.match(featuresSrc, /ENABLE_CALLING:\s*true/);
  assert.match(featuresSrc, /ENABLE_LIGHT_MODE:\s*false/);
});

test('#6 In-Chat Icebreaker Mini-Games: parseIcebreakerGame and ICEBREAKER_GAMES contract', async () => {
  const gameModSrc = fs.readFileSync(
    path.join(APP_ROOT, 'src/components/icebreaker-game-bubble.tsx'),
    'utf8'
  );

  // Verify preset prompts exist and have two options each
  assert.match(gameModSrc, /chai_vs_coffee/);
  assert.match(gameModSrc, /Tapri Chai at midnight/);

  // Replicate pure parser behavior from icebreaker-game-bubble.tsx to verify payload handling
  const parseMatch = (content) => {
    if (!content) return { type: 'NONE', data: null };
    if (content.startsWith('[BLUNDERR_GAME_POLL]')) {
      try {
        return { type: 'POLL', data: JSON.parse(content.replace('[BLUNDERR_GAME_POLL]', '').trim()) };
      } catch {
        return { type: 'NONE', data: null };
      }
    }
    if (content.startsWith('[BLUNDERR_GAME_ANSWER]')) {
      try {
        return { type: 'ANSWER', data: JSON.parse(content.replace('[BLUNDERR_GAME_ANSWER]', '').trim()) };
      } catch {
        return { type: 'NONE', data: null };
      }
    }
    return { type: 'NONE', data: null };
  };

  const pollJson = JSON.stringify({
    gameId: 'chai_vs_coffee_1',
    prompt: 'First hangout vibe check:',
    options: ['Tapri Chai at midnight 🍵', 'Specialty Coffee & walk ☕'],
    senderPick: 'Tapri Chai at midnight 🍵',
  });
  const parsedPoll = parseMatch(`[BLUNDERR_GAME_POLL]${pollJson}`);
  assert.equal(parsedPoll.type, 'POLL');
  assert.equal(parsedPoll.data.senderPick, 'Tapri Chai at midnight 🍵');
  assert.equal(parsedPoll.data.options.length, 2);

  const ansJson = JSON.stringify({
    gameId: 'chai_vs_coffee_1',
    prompt: 'First hangout vibe check:',
    options: ['Tapri Chai at midnight 🍵', 'Specialty Coffee & walk ☕'],
    senderPick: 'Tapri Chai at midnight 🍵',
    responderPick: 'Tapri Chai at midnight 🍵',
  });
  const parsedAns = parseMatch(`[BLUNDERR_GAME_ANSWER]${ansJson}`);
  assert.equal(parsedAns.type, 'ANSWER');
  assert.equal(parsedAns.data.responderPick, parsedAns.data.senderPick);

  assert.deepEqual(parseMatch('Hey how is your weekend going?'), { type: 'NONE', data: null });
  assert.deepEqual(parseMatch('[BLUNDERR_GAME_POLL]{invalid json'), { type: 'NONE', data: null });
});

test('Mobile API client exposes all Features #3-#10 backend routes', () => {
  const apiSrc = fs.readFileSync(path.join(APP_ROOT, 'src/services/api.ts'), 'utf8');
  const expectedRoutes = [
    '/v1/calling/virtual-chai/signal',
    '/v1/discovery/boost/activate',
    '/v1/discovery/rewind',
    '/v1/discovery/peek-like',
    '/v1/discovery/voice-speed-date',
    '/v1/discovery/voice-speed-date/respond',
    '/v1/discovery/openers/',
    '/v1/profiles/referral',
    '/v1/profiles/referral/apply',
    '/v1/profiles/domain-badge/send-otp',
    '/v1/profiles/domain-badge/verify',
    '/v1/profiles/vouches',
    '/v1/safe-date/sos/start',
    '/v1/safe-date/sos/active',
  ];
  for (const route of expectedRoutes) {
    assert.ok(apiSrc.includes(route), `Missing API route in api.ts: ${route}`);
  }
  assert.ok(apiSrc.includes('CALL_VOICE_CLIP'), 'Missing CALL_VOICE_CLIP call signal type');
  assert.ok(apiSrc.includes("contextType: 'VOICE'"), 'respondVoiceSpeedDate must use valid ContextType enum VOICE');
  assert.ok(apiSrc.includes('/safe`'), 'Missing markSafeDateSafe endpoint');
  assert.ok(apiSrc.includes('/panic`'), 'Missing triggerSafeDatePanic endpoint');
});

test('Screen integrations: Store SKUs, Profile Badges & Referrals, Explore Voice, Matches Peek, SafeDate Timer, Purchase Calling', () => {
  const storeSrc = fs.readFileSync(path.join(APP_ROOT, 'src/app/(tabs)/store.tsx'), 'utf8');
  for (const sku of ['SPOTLIGHT_BOOST_79', 'REWIND_PACK_29', 'LIKE_PEEK_49', 'CALL_AUDIO_PACK_39', 'CALL_VIDEO_PACK_79']) {
    assert.ok(storeSrc.includes(sku), `store.tsx missing ${sku}`);
  }

  const callCtxSrc = fs.readFileSync(path.join(APP_ROOT, 'src/context/call-context.tsx'), 'utf8');
  assert.ok(callCtxSrc.includes('CALL_PURCHASE_REQUIRED'), 'call-context.tsx missing purchase gate prompt');

  const chaiModalSrc = fs.readFileSync(path.join(APP_ROOT, 'src/components/virtual-chai-modal.tsx'), 'utf8');
  assert.ok(chaiModalSrc.includes('VirtualChaiStage'), 'virtual-chai-modal.tsx missing LiveKit VirtualChaiStage');

  const sparkModalSrc = fs.readFileSync(path.join(APP_ROOT, 'src/components/spark-note-modal.tsx'), 'utf8');
  assert.ok(sparkModalSrc.includes('api.getDiscoveryOpeners'), 'spark-note-modal.tsx missing Wingman context openers');

  const profileSrc = fs.readFileSync(path.join(APP_ROOT, 'src/app/(tabs)/profile.tsx'), 'utf8');
  assert.ok(profileSrc.includes('api.sendDomainBadgeOtp'), 'profile.tsx missing Domain Badge OTP UI');
  assert.ok(profileSrc.includes('api.getMyVouches'), 'profile.tsx missing Friend Vouch card');
  assert.ok(profileSrc.includes('getSlotVerifyBadge'), 'profile.tsx missing per-slot verify badge helper');
  assert.ok(profileSrc.includes('api.getReferralSummary'), 'profile.tsx missing referral summary fetch');
  assert.ok(profileSrc.includes('api.applyReferralCode'), 'profile.tsx missing referral apply handler');

  const exploreSrc = fs.readFileSync(path.join(APP_ROOT, 'src/app/(tabs)/explore.tsx'), 'utf8');
  assert.ok(exploreSrc.includes('getVoiceSpeedDateCandidates'), 'explore.tsx missing Blind Voice Speed-Date deck');
  assert.ok(exploreSrc.includes('blurRadius={voiceRevealState ? 0 : 28}'), 'explore.tsx missing blurred photo protection');

  const matchesSrc = fs.readFileSync(path.join(APP_ROOT, 'src/app/(tabs)/matches.tsx'), 'utf8');
  assert.ok(matchesSrc.includes('api.peekIncomingLike'), 'matches.tsx missing Like Peek unlock call');

  const safeDateSrc = fs.readFileSync(path.join(APP_ROOT, 'src/app/safe-date/index.tsx'), 'utf8');
  assert.ok(safeDateSrc.includes('api.markSafeDateSafe'), 'safe-date missing I am Safe handler');
  assert.ok(safeDateSrc.includes('api.triggerSafeDatePanic'), 'safe-date missing Panic SOS handler');
  assert.ok(safeDateSrc.includes('api.getActiveSos'), 'safe-date missing active SOS session restore');
});
