import { Linking, Platform } from 'react-native';
import { api } from '@/services/api';
import { googlePlayIap } from '@/services/iap';
import { SkuCatalogItem } from '@/types';
import { hapticFeedback } from '@/utils/haptics';
import { FEATURE_FLAGS } from '@/config/features';

export type PaymentRail = 'APPLE_STOREKIT' | 'GOOGLE_PLAY' | 'SBI_DIRECT_UPI' | 'CARDS_NETBANKING' | 'CASHFREE_WEB';

export interface PaymentRailInfo {
  rail: PaymentRail;
  name: string;
  badge: string;
  description: string;
  securityNotice: string;
  isStoreKitOrPlay: boolean;
}

export interface PendingUpiOrder {
  orderId: string;
  sku: string;
  title: string;
  amountInr: number;
  formattedAmount: string;
  upiIntentUrl: string;
  qrCodeUrl: string;
  merchantVpa: string;
  merchantName: string;
  appLaunched: boolean;
}

/**
 * Returns all available payment rails for the current runtime.
 * Card / NetBanking options are controlled by FEATURE_FLAGS.ENABLE_CARD_PAYMENTS.
 */
export function getAvailablePaymentRails(): PaymentRailInfo[] {
  if (!FEATURE_FLAGS.ENABLE_STORE && !FEATURE_FLAGS.ENABLE_UPI_PAYMENTS && !FEATURE_FLAGS.ENABLE_CARD_PAYMENTS) {
    return [];
  }

  if (Platform.OS === 'ios') {
    const iosRails: PaymentRailInfo[] = [
      {
        rail: 'APPLE_STOREKIT',
        name: 'Apple In-App Purchase',
        badge: '🍎 Apple StoreKit',
        description: 'Official Apple in-app billing with 1-tap checkout.',
        securityNotice: 'Protected by Apple App Store Terms & Billing.',
        isStoreKitOrPlay: true,
      },
    ];
    if (FEATURE_FLAGS.ENABLE_UPI_PAYMENTS) {
      iosRails.push({
        rail: 'SBI_DIRECT_UPI',
        name: 'Direct SBI UPI (0% Fee)',
        badge: '⚡ Direct UPI',
        description: 'Pay via Google Pay, PhonePe, Paytm, or BHIM directly.',
        securityNotice: 'Direct transfer to Bharat Generic Enterprises Account (Bharatgenericenterprises@ybl).',
        isStoreKitOrPlay: false,
      });
    }
    if (FEATURE_FLAGS.ENABLE_CARD_PAYMENTS) {
      iosRails.push({
        rail: 'CARDS_NETBANKING',
        name: 'Credit / Debit Cards & NetBanking',
        badge: '💳 Cards & NetBanking',
        description: 'Visa, Mastercard, RuPay, and NetBanking.',
        securityNotice: 'Processed securely via 256-bit encrypted gateway.',
        isStoreKitOrPlay: false,
      });
    }
    return iosRails;
  }

  const androidRails: PaymentRailInfo[] = [];

  if (FEATURE_FLAGS.ENABLE_UPI_PAYMENTS) {
    androidRails.push({
      rail: 'SBI_DIRECT_UPI',
      name: 'Direct SBI UPI (0% Fee)',
      badge: '⚡ Direct UPI',
      description: 'Pay via Google Pay, PhonePe, Paytm, or BHIM directly.',
      securityNotice: 'Direct transfer to Bharat Generic Enterprises Account (Bharatgenericenterprises@ybl).',
      isStoreKitOrPlay: false,
    });
  }

  androidRails.push({
    rail: 'GOOGLE_PLAY',
    name: 'Google Play Billing',
    badge: '🛡️ Google Play',
    description: 'Official Google Play 1-tap billing with UPI, Wallets & Play Balance.',
    securityNotice: 'Protected by Google Play Store Buyer Protection.',
    isStoreKitOrPlay: true,
  });

  if (FEATURE_FLAGS.ENABLE_CARD_PAYMENTS) {
    androidRails.push({
      rail: 'CARDS_NETBANKING',
      name: 'Credit / Debit Cards & NetBanking',
      badge: '💳 Cards & NetBanking',
      description: 'Visa, Mastercard, RuPay, and 50+ Indian banks.',
      securityNotice: 'Processed securely via 256-bit encrypted gateway.',
      isStoreKitOrPlay: false,
    });
  }

  return androidRails;
}

/**
 * Returns default payment rail.
 */
export function getActivePaymentRail(preferred?: PaymentRail): PaymentRailInfo {
  const rails = getAvailablePaymentRails();
  if (rails.length === 0) {
    return {
      rail: 'GOOGLE_PLAY',
      name: 'Payments Disabled',
      badge: '🔒 Disabled',
      description: 'Payments are currently disabled for this build.',
      securityNotice: 'Payment options are disabled in this release.',
      isStoreKitOrPlay: false,
    };
  }
  if (preferred) {
    const found = rails.find((r) => r.rail === preferred);
    if (found) return found;
  }
  return rails[0];
}

/**
 * Resolves the appropriate product ID for the active runtime platform.
 */
export function resolvePlatformProductId(item?: SkuCatalogItem | null): string {
  if (!item) return '';
  if (Platform.OS === 'ios') {
    return item.appleProductId || `com.blunderr.${item.sku ? item.sku.toLowerCase().replace(/_/g, '.') : ''}`;
  }
  if (Platform.OS === 'android') {
    return item.googleProductId || `blunderr_${item.sku ? item.sku.toLowerCase() : ''}`;
  }
  return item.sku || '';
}

/**
 * Resolves the numeric INR price based on the selected payment rail.
 */
export function resolveDisplayPrice(item?: SkuCatalogItem | null, rail?: PaymentRail): number {
  if (!item) return 0;
  if (rail === 'SBI_DIRECT_UPI' || rail === 'CARDS_NETBANKING' || rail === 'CASHFREE_WEB') {
    return item.directPriceInr || item.priceInr || 0;
  }
  if (rail === 'GOOGLE_PLAY' || rail === 'APPLE_STOREKIT') {
    return item.storePriceInr || item.priceInr || 0;
  }
  return item.directPriceInr || item.priceInr || 0;
}

/**
 * Resolves the localized formatted price string (uses live Google Play / Apple StoreKit
 * currency price when Store billing is active, or ₹INR for Direct UPI).
 */
export function resolveFormattedDisplayPrice(item?: SkuCatalogItem | null, rail?: PaymentRail): string {
  if (!item) return '₹0';
  if (rail === 'GOOGLE_PLAY' || rail === 'APPLE_STOREKIT') {
    const productId = resolvePlatformProductId(item);
    const storeProduct = productId ? googlePlayIap.getCachedProduct(productId) : undefined;
    if (storeProduct?.displayPrice) {
      return storeProduct.displayPrice;
    }
  }
  return `₹${resolveDisplayPrice(item, rail)}`;
}

export interface PurchaseResult {
  success: boolean;
  orderId: string;
  sku: string;
  title: string;
  message: string;
  rail: PaymentRail;
}

/**
 * Attempts to launch a UPI app via upi:// deep link.
 * Returns true if the OS opened a UPI app/chooser, false if unavailable (e.g., emulator or desktop).
 */
export async function openUpiIntentUrl(upiIntentUrl?: string | null): Promise<boolean> {
  if (!upiIntentUrl) return false;
  try {
    if (Platform.OS === 'android') {
      // On Android, calling openURL directly launches the system UPI chooser reliably
      // across OEM ROMs as long as <queries> includes scheme="upi".
      await Linking.openURL(upiIntentUrl);
      return true;
    }
    const supported = await Linking.canOpenURL(upiIntentUrl).catch(() => false);
    if (supported) {
      await Linking.openURL(upiIntentUrl);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Step 1 of Direct SBI UPI:
 * Creates a pending UPI order on the backend and returns QR Code + VPA details.
 * Note: We intentionally avoid auto-firing unsigned `upi://pay` Android intents because
 * NPCI / Paytm Protect / GPay flag unsigned external intents with "Payment may fail" alerts.
 * Users pay reliably via Scan & Pay QR or Copy UPI ID inside Paytm / GPay / PhonePe.
 */
export async function initiateDirectUpiOrder(
  item: SkuCatalogItem,
  onProgress?: (status: string) => void
): Promise<PendingUpiOrder> {
  if (!FEATURE_FLAGS.ENABLE_UPI_PAYMENTS) {
    throw new Error('Direct UPI payments are currently disabled.');
  }

  onProgress?.('Preparing SBI Direct UPI QR & Order...');
  const order = await api.createUpiOrderStrict(item.sku);

  const amountInr = order.amountPaise ? Math.round(order.amountPaise / 100) : resolveDisplayPrice(item, 'SBI_DIRECT_UPI');
  const merchantVpa = order.merchantVpa || 'Bharatgenericenterprises@ybl';
  const merchantName = order.merchantName || 'Bharat Generic Enterprises';
  const upiIntentUrl =
    `upi://pay?pa=${merchantVpa}&pn=${encodeURIComponent(merchantName)}&am=${amountInr}&cu=INR&tn=${encodeURIComponent(`BlunderR ${item.sku}`)}`;
  const qrCodeUrl =
    `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(upiIntentUrl)}`;

  return {
    orderId: order.orderId,
    sku: item.sku,
    title: item.title,
    amountInr,
    formattedAmount: order.formattedAmount || `₹${amountInr}`,
    upiIntentUrl,
    qrCodeUrl,
    merchantVpa,
    merchantName,
    appLaunched: false,
  };
}

/**
 * Step 2 of Direct SBI UPI:
 * Validates optional 12-digit UTR format and confirms payment on the backend to unlock perks.
 */
export async function confirmDirectUpiOrder(
  pendingOrder: PendingUpiOrder,
  utr?: string,
  onProgress?: (status: string) => void
): Promise<PurchaseResult> {
  const sanitizedUtr = utr ? utr.trim() : '';
  if (sanitizedUtr && !/^[0-9]{12}$/.test(sanitizedUtr)) {
    throw new Error('Please enter a valid 12-digit UPI Reference / UTR number (numbers only).');
  }

  onProgress?.('Verifying SBI Direct UPI payment with server...');
  const res = await api.confirmDirectUpiPaymentStrict(
    pendingOrder.orderId,
    sanitizedUtr || undefined
  );

  hapticFeedback.success();

  return {
    success: true,
    orderId: pendingOrder.orderId,
    sku: pendingOrder.sku,
    title: pendingOrder.title,
    message:
      res?.message ||
      `Payment confirmed! Your ${pendingOrder.title} is now active. Routed directly to ${pendingOrder.merchantName} (${pendingOrder.merchantVpa}).`,
    rail: 'SBI_DIRECT_UPI',
  };
}

/**
 * Orchestrates immediate store purchases (Google Play Billing / Apple StoreKit).
 * For SBI_DIRECT_UPI, prefer initiateDirectUpiOrder + confirmDirectUpiOrder 2-step flow.
 */
export async function executePurchase(
  item: SkuCatalogItem,
  chosenRail?: PaymentRail,
  onProgress?: (status: string) => void
): Promise<PurchaseResult> {
  if (!FEATURE_FLAGS.ENABLE_STORE && !FEATURE_FLAGS.ENABLE_UPI_PAYMENTS && !FEATURE_FLAGS.ENABLE_CARD_PAYMENTS) {
    hapticFeedback.warning();
    throw new Error('Payments and in-app purchases are disabled for this build.');
  }

  const active = getActivePaymentRail(chosenRail);
  const effectiveRail = active.rail;
  const isStore = effectiveRail === 'GOOGLE_PLAY' || effectiveRail === 'APPLE_STOREKIT';
  const railName = active.name;

  onProgress?.(`Connecting to ${railName}...`);

  try {
    if (isStore) {
      const iapRes = await googlePlayIap.purchaseItem(item, onProgress);
      hapticFeedback.success();

      return {
        success: true,
        orderId: iapRes.orderId,
        sku: item.sku,
        title: item.title,
        message: iapRes.message || `Your ${item.title} is now active! All benefits have been credited.`,
        rail: effectiveRail,
      };
    } else if (effectiveRail === 'SBI_DIRECT_UPI') {
      const pending = await initiateDirectUpiOrder(item, onProgress);
      return await confirmDirectUpiOrder(pending, undefined, onProgress);
    } else {
      throw new Error('Card & NetBanking payments are currently disabled. Please select SBI Direct UPI or Google Play.');
    }
  } catch (err: any) {
    hapticFeedback.warning();
    throw new Error(err?.message || 'Payment was not completed. Please try again.');
  }
}
