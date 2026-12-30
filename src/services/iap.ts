import { Platform } from 'react-native';
import {
  initConnection,
  endConnection,
  fetchProducts,
  requestPurchase,
  finishTransaction,
  getAvailablePurchases,
  purchaseUpdatedListener,
  purchaseErrorListener,
  ErrorCode,
  type Product,
  type ProductSubscription,
  type Purchase,
  type ExpoPurchaseError,
} from 'expo-iap';
import { api } from '@/services/api';
import { SkuCatalogItem } from '@/types';

function resolveStoreProductId(item?: SkuCatalogItem | null): string {
  if (!item) return '';
  if (Platform.OS === 'ios') {
    return item.appleProductId || `com.blunderr.${item.sku ? item.sku.toLowerCase().replace(/_/g, '.') : ''}`;
  }
  if (Platform.OS === 'android') {
    return item.googleProductId || `blunderr_${item.sku ? item.sku.toLowerCase() : ''}`;
  }
  return item.sku || '';
}

export type StoreProductInfo = Product | ProductSubscription;

const SUBSCRIPTION_SKUS = new Set([
  'WEEKLY_PASS_149',
  'FORTNIGHT_PASS_199',
  'MONTHLY_PASS_349',
  'SELECT_QUARTERLY_899',
  'SELECT_QUARTERLY_999',
]);

export function isSubscriptionSku(sku?: string): boolean {
  return Boolean(sku && SUBSCRIPTION_SKUS.has(sku));
}

export function isConsumableSku(sku?: string, storeType?: 'in-app' | 'subs'): boolean {
  if (storeType === 'subs') return false;
  // All one-time in-app products (sparks, boosts, DMs, weekend/VIP passes when sold as 1-time OTPs)
  // must be consumed so users can purchase top-ups or renew passes multiple times.
  return true;
}

class GooglePlayIapManager {
  private connectionPromise: Promise<boolean> | null = null;
  private isConnected = false;
  private productCache = new Map<string, StoreProductInfo>();

  private updateSub: { remove: () => void } | null = null;
  private errorSub: { remove: () => void } | null = null;

  private pendingPurchaseResolver: {
    productId: string;
    resolve: (purchase: Purchase) => void;
    reject: (err: Error) => void;
    timeoutId: ReturnType<typeof setTimeout>;
  } | null = null;

  async ensureConnected(): Promise<boolean> {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      throw new Error('Google Play / App Store billing is only available on mobile devices.');
    }

    if (this.isConnected) {
      return true;
    }

    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    this.connectionPromise = (async () => {
      try {
        this.attachGlobalListeners();
        const connected = await initConnection();
        this.isConnected = Boolean(connected);
        if (!this.isConnected) {
          throw new Error('Unable to connect to Google Play Billing service.');
        }
        return true;
      } catch (err: any) {
        this.isConnected = false;
        this.connectionPromise = null;
        throw new Error(
          err?.message || 'Google Play Billing is unavailable on this device. Ensure Play Store is signed in.'
        );
      }
    })();

    return this.connectionPromise;
  }

  private attachGlobalListeners() {
    if (!this.updateSub) {
      this.updateSub = purchaseUpdatedListener(async (purchase) => {
        const active = this.pendingPurchaseResolver;
        if (active && (purchase.productId === active.productId || purchase.ids?.includes(active.productId))) {
          clearTimeout(active.timeoutId);
          this.pendingPurchaseResolver = null;
          active.resolve(purchase);
          return;
        }

        // Background / delayed transaction settlement (e.g., pending UPI on Play Store completing later)
        if (purchase.purchaseState === 'purchased' && purchase.purchaseToken) {
          try {
            const verifyRes = await api.verifyIapPurchaseStrict({
              platform: Platform.OS === 'ios' ? 'ios' : 'android',
              productId: purchase.productId,
              purchaseToken: purchase.purchaseToken,
              orderId: purchase.transactionId || purchase.id,
              isSubscription: purchase.isAutoRenewing,
            });
            if (verifyRes?.success) {
              await finishTransaction({
                purchase,
                isConsumable: !purchase.isAutoRenewing,
              });
            }
          } catch (e) {
            console.warn('[IAP] Background purchase reconciliation deferred:', e);
          }
        }
      });
    }

    if (!this.errorSub) {
      this.errorSub = purchaseErrorListener((error: ExpoPurchaseError) => {
        const active = this.pendingPurchaseResolver;
        if (!active) return;

        clearTimeout(active.timeoutId);
        this.pendingPurchaseResolver = null;

        if (error.code === ErrorCode.UserCancelled) {
          active.reject(new Error('Purchase cancelled. You were not charged.'));
        } else if (error.code === ErrorCode.AlreadyOwned) {
          active.reject(
            new Error('You already own this item on Google Play. Tap "Restore" to sync your benefits.')
          );
        } else if (error.code === ErrorCode.BillingUnavailable || error.code === ErrorCode.IapNotAvailable) {
          active.reject(
            new Error('Google Play Billing is unavailable. Please check your Play Store account and connection.')
          );
        } else {
          active.reject(new Error(error.message || 'Google Play payment failed. Please try again.'));
        }
      });
    }
  }

  async preloadCatalogProducts(items: SkuCatalogItem[]): Promise<Record<string, StoreProductInfo>> {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      return {};
    }

    try {
      await this.ensureConnected();
    } catch {
      return {};
    }

    const skus = Array.from(
      new Set(
        items
          .map((item) => resolveStoreProductId(item))
          .filter((id) => Boolean(id && id.trim()))
      )
    );

    if (skus.length === 0) return {};

    // Query both one-time products ('in-app') and subscriptions ('subs') so any
    // Play Console configuration (OTP vs recurring subscription) resolves cleanly.
    const [inAppRes, subsRes] = await Promise.allSettled([
      fetchProducts({ skus, type: 'in-app' }),
      fetchProducts({ skus, type: 'subs' }),
    ]);

    const resultMap: Record<string, StoreProductInfo> = {};

    if (inAppRes.status === 'fulfilled' && Array.isArray(inAppRes.value)) {
      for (const prod of inAppRes.value) {
        if (prod?.id) {
          this.productCache.set(prod.id, prod);
          resultMap[prod.id] = prod;
        }
      }
    }

    if (subsRes.status === 'fulfilled' && Array.isArray(subsRes.value)) {
      for (const sub of subsRes.value) {
        if (sub?.id) {
          this.productCache.set(sub.id, sub);
          resultMap[sub.id] = sub;
        }
      }
    }

    return resultMap;
  }

  getCachedProduct(productId: string): StoreProductInfo | undefined {
    return this.productCache.get(productId);
  }

  async resolveProductForPurchase(item: SkuCatalogItem): Promise<StoreProductInfo> {
    const productId = resolveStoreProductId(item);
    const cached = this.productCache.get(productId);
    if (cached) return cached;

    await this.preloadCatalogProducts([item]);
    const refreshed = this.productCache.get(productId);
    if (refreshed) return refreshed;

    throw new Error(
      `Product "${productId}" is not active on Google Play yet. Please install via Google Play Internal/Closed Testing and activate "${productId}" in Play Console.`
    );
  }

  async purchaseItem(
    item: SkuCatalogItem,
    onProgress?: (status: string) => void
  ): Promise<{
    orderId: string;
    productId: string;
    purchaseToken: string;
    message: string;
  }> {
    onProgress?.('Connecting to Google Play Billing...');
    await this.ensureConnected();

    const productId = resolveStoreProductId(item);
    onProgress?.('Loading Google Play product details...');
    const storeProduct = await this.resolveProductForPurchase(item);

    const isSub = storeProduct.type === 'subs';
    const userId = api.getCurrentUserId() || undefined;

    onProgress?.('Opening Google Play checkout...');

    const purchasePromise = new Promise<Purchase>((resolve, reject) => {
      if (this.pendingPurchaseResolver) {
        clearTimeout(this.pendingPurchaseResolver.timeoutId);
        this.pendingPurchaseResolver.reject(new Error('Another purchase was started.'));
      }

      const timeoutId = setTimeout(() => {
        if (this.pendingPurchaseResolver?.productId === productId) {
          this.pendingPurchaseResolver = null;
          reject(new Error('Google Play checkout timed out. If you were charged, tap Restore Purchases.'));
        }
      }, 180000);

      this.pendingPurchaseResolver = {
        productId,
        resolve,
        reject,
        timeoutId,
      };
    });

    try {
      if (isSub && Platform.OS === 'android') {
        const subOffers = (storeProduct as ProductSubscription).subscriptionOffers || [];
        const firstOfferToken = subOffers.find((o) => o.offerTokenAndroid)?.offerTokenAndroid || undefined;

        await requestPurchase({
          type: 'subs',
          request: {
            google: {
              skus: [productId],
              obfuscatedAccountId: userId,
              subscriptionOffers: firstOfferToken
                ? [{ sku: productId, offerToken: firstOfferToken }]
                : [],
            },
            apple: { sku: productId },
          },
        });
      } else {
        await requestPurchase({
          type: 'in-app',
          request: {
            google: {
              skus: [productId],
              obfuscatedAccountId: userId,
            },
            apple: { sku: productId },
          },
        });
      }
    } catch (reqErr: any) {
      if (this.pendingPurchaseResolver?.productId === productId) {
        clearTimeout(this.pendingPurchaseResolver.timeoutId);
        this.pendingPurchaseResolver = null;
      }
      if (reqErr?.code === ErrorCode.UserCancelled) {
        throw new Error('Purchase cancelled. You were not charged.');
      }
      throw new Error(reqErr?.message || 'Could not launch Google Play checkout.');
    }

    const purchase = await purchasePromise;

    if (purchase.purchaseState === 'pending') {
      throw new Error(
        'Your Google Play payment is pending approval (for example, awaiting UPI/carrier confirmation). Benefits will unlock automatically once Google Play settles the payment.'
      );
    }

    const purchaseToken = purchase.purchaseToken;
    if (!purchaseToken) {
      throw new Error('Google Play did not return a valid purchase token.');
    }

    const orderId = purchase.transactionId || purchase.id || `gp_${Date.now()}`;

    onProgress?.('Verifying Google Play receipt with BlunderR servers...');
    const verifyRes = await api.verifyIapPurchaseStrict({
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      productId,
      purchaseToken,
      orderId,
      sku: item.sku,
      isSubscription: isSub,
    });

    if (!verifyRes?.success) {
      throw new Error(verifyRes?.message || 'Google Play receipt verification failed.');
    }

    onProgress?.('Finalizing Google Play transaction...');
    const consumable = isConsumableSku(item.sku, isSub ? 'subs' : 'in-app');
    await finishTransaction({
      purchase,
      isConsumable: consumable,
    });

    return {
      orderId: verifyRes.orderId || orderId,
      productId,
      purchaseToken,
      message: verifyRes.message || `Your ${item.title} is now active via Google Play!`,
    };
  }

  async recoverAndRestorePurchases(): Promise<{
    restoredCount: number;
    messages: string[];
  }> {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      return { restoredCount: 0, messages: [] };
    }

    await this.ensureConnected();
    const purchases = await getAvailablePurchases({
      includeSuspendedAndroid: false,
      onlyIncludeActiveItemsIOS: true,
    });

    if (!purchases || purchases.length === 0) {
      return { restoredCount: 0, messages: [] };
    }

    let restoredCount = 0;
    const messages: string[] = [];

    for (const purchase of purchases) {
      if (purchase.purchaseState !== 'purchased' || !purchase.purchaseToken) {
        continue;
      }

      try {
        const orderId = purchase.transactionId || purchase.id || `gp_restore_${Date.now()}`;
        const verifyRes = await api.verifyIapPurchaseStrict({
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          productId: purchase.productId,
          purchaseToken: purchase.purchaseToken,
          orderId,
          isSubscription: purchase.isAutoRenewing,
        });

        if (verifyRes?.success) {
          const isConsumable = !purchase.isAutoRenewing && !SUBSCRIPTION_SKUS.has(verifyRes.sku || '');
          const isAcknowledged = 'isAcknowledgedAndroid' in purchase ? Boolean(purchase.isAcknowledgedAndroid) : false;
          // Only acknowledge/consume unacknowledged items or consumables not yet finished
          if (Platform.OS === 'ios' || !isAcknowledged || isConsumable) {
            await finishTransaction({
              purchase,
              isConsumable,
            }).catch(() => {});
          }
          restoredCount += 1;
          if (verifyRes.message) {
            messages.push(verifyRes.message);
          }
        }
      } catch (e) {
        console.warn('[IAP] Failed restoring purchase:', purchase.productId, e);
      }
    }

    return { restoredCount, messages };
  }

  async disconnect() {
    this.updateSub?.remove();
    this.errorSub?.remove();
    this.updateSub = null;
    this.errorSub = null;
    this.connectionPromise = null;
    this.isConnected = false;
    await endConnection().catch(() => {});
  }
}

export const googlePlayIap = new GooglePlayIapManager();
