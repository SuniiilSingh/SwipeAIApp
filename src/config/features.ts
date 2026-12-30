/**
 * BlunderR Application Feature Flags
 * Controls feature rollouts across production and development builds.
 */
export const FEATURE_FLAGS = {
  /**
   * DigiLocker Government ID verification.
   * Disabled for current deployment build.
   */
  ENABLE_DIGILOCKER: false,

  /**
   * WhatsApp Authentication & OTP Verification.
   * Disabled for current release build; will be pushed in next release.
   */
  ENABLE_WHATSAPP_AUTH: false,

  /**
   * 3D Biometric Liveness Verification (Active with Camera Movement Recording).
   */
  ENABLE_LIVENESS: true,

  /**
   * Async 3D Liveness Multi-Touch Recovery Loop.
   * Locks messaging and match interactions until user completes 3D liveness check.
   */
  ENABLE_ASYNC_LIVENESS_RECOVERY: true,

  /**
   * Shadow Shield Relative & Boss Privacy Hashing.
   */
  ENABLE_SHADOW_SHIELD: true,

  /**
   * Direct SBI UPI Payment Rail in Native Mobile App.
   * Enabled for direct 0%-fee UPI Intent & QR checkout.
   */
  ENABLE_UPI_PAYMENTS: true,

  /**
   * Cards & NetBanking Payment Rail (Cashfree / Razorpay).
   * Disabled for now via feature flag until live card gateway keys are configured.
   */
  ENABLE_CARD_PAYMENTS: false,

  /**
   * VibeStore Tab & Payment Paywalls.
   * Enabled for live payment release.
   */
  ENABLE_STORE: true,

  /**
   * Virtual Chai Audio/Video Masked Calling.
   * Set to false for V1.0 launch; will be enabled in V1.1 feature update.
   */
  ENABLE_CALLING: true,

  /**
   * Light Mode Theme Support.
   * Disabled as of now; app is locked to Obsidian Dark mode.
   * Toggle to true to re-enable Warm Ivory Light mode.
   */
  ENABLE_LIGHT_MODE: false,

  /**
   * Test Mode / Mock OTP:
   * When true, accepts OTP 123456 and auto-populates it for instant onboarding advancement.
   * Locked to FALSE for production real SMS OTP delivery via Google Firebase Phone Auth.
   */
  USE_MOCK_OTP: false,
} as const;
