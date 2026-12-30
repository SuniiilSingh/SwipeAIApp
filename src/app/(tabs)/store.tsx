import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useFocusEffect } from 'expo-router';
import { FEATURE_FLAGS } from '@/config/features';
import { api } from '@/services/api';
import { ActivePlanResponse, SkuCatalogItem, TransactionHistoryItem } from '@/types';
import {
  confirmDirectUpiOrder,
  executePurchase,
  getActivePaymentRail,
  getAvailablePaymentRails,
  initiateDirectUpiOrder,
  resolveDisplayPrice,
  resolveFormattedDisplayPrice,
  resolvePlatformProductId,
  type PaymentRail,
  type PendingUpiOrder,
} from '@/services/payments';
import { googlePlayIap, type StoreProductInfo } from '@/services/iap';
import { hapticFeedback } from '@/utils/haptics';
import { useThemedStyles } from '@/context/theme-context';

export interface BenefitBreakdown {
  messages: string;       // e.g. "10 Direct DMs (Pre-Match)"
  chatAfterMatch: string; // e.g. "Unlimited Always (Free)"
  likes: string;          // e.g. "Unlimited (30 Days)"
  superLikes: string;     // e.g. "15 Super Sparks"
  boosts?: string;        // e.g. "4 Friday Peak Boosts"
  validity: string;       // e.g. "30 Days Full Access"
  extra?: string;         // e.g. "DigiLocker Trust Badge"
}

export function getBenefitBreakdown(sku?: string): BenefitBreakdown {
  if (!sku) {
    return {
      messages: 'Standard Matching',
      chatAfterMatch: 'Unlimited Always (100% Free)',
      likes: 'Standard Swipes',
      superLikes: 'None',
      validity: 'Active Immediately',
    };
  }
  switch (sku) {
    case 'MONTHLY_PASS_349':
      return {
        likes: 'Unlimited Swipes (30 Days)',
        messages: '10 Direct DMs (Pre-Match)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: '15 Super Sparks',
        boosts: '4 Friday Night Boosts',
        validity: '30 Days Full Access',
        extra: 'DigiLocker Trust Badge',
      };
    case 'WEEKEND_PASS_79':
    case 'WEEKEND_PASS_99':
      return {
        likes: 'Unlimited Swipes (3 Days)',
        messages: 'Matching Required (0 Pre-Match DMs)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: '3 Super Sparks Included',
        boosts: 'Priority Pool Visibility',
        validity: '3 Days (Fri 6 PM - Mon 6 AM)',
        extra: 'See Who Liked You',
      };
    case 'WINGMAN_BUNDLE_199':
      return {
        likes: 'Unlimited Swipes (7 Days)',
        messages: '2 Direct DMs (Pre-Match)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: '5 Super Sparks',
        boosts: '1 Friday Night Boost',
        validity: '7 Days VIP Access',
        extra: 'All-In-One Weekend Kit',
      };
    case 'WEEKLY_PASS_149':
      return {
        likes: 'Unlimited Swipes (7 Days)',
        messages: '3 Direct DMs (Pre-Match)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: '5 Super Sparks',
        boosts: '1 Profile Boost',
        validity: '7 Days Full Access',
      };
    case 'FORTNIGHT_PASS_199':
      return {
        likes: 'Unlimited Swipes (14 Days)',
        messages: '5 Direct DMs (Pre-Match)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: '6 Super Sparks',
        boosts: '2 Profile Boosts',
        validity: '14 Days Full Access',
      };
    case 'SELECT_QUARTERLY_899':
    case 'SELECT_QUARTERLY_999':
      return {
        likes: 'Unlimited Swipes (90 Days)',
        messages: '25 Direct DMs (Pre-Match)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: '25 Super Sparks',
        boosts: 'Concierge Curation',
        validity: '90 Days Full Access',
        extra: 'Exclusive Offline Mixers',
      };
    case 'DIRECT_DMS_3X_89':
    case 'DIRECT_DMS_3X_49':
      return {
        messages: '3 Direct DMs (Pre-Match)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: 'Standard Daily Swipes',
        superLikes: 'None',
        validity: 'No Expiry (Valid until used)',
        extra: 'Skip swiping and message direct',
      };
    case 'SPARKS_PACK_5_79':
      return {
        superLikes: '5 Super Sparks',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: 'Standard Daily Swipes',
        messages: 'Standard Matching',
        validity: 'No Expiry (Valid until used)',
        extra: 'Top of feed visibility (5x)',
      };
    case 'SUPER_SPARK_1':
      return {
        superLikes: '1 Super Spark (Super Like)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: 'Standard Daily Swipes',
        messages: 'Standard Matching',
        validity: 'No Expiry (Valid until used)',
        extra: 'Pin profile to top of feed • 3x match rate',
      };
    case 'SUPER_SPARK_19':
      return {
        superLikes: '1 Super Spark',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: 'Standard Daily Swipes',
        messages: 'Standard Matching',
        validity: 'No Expiry (Valid until used)',
        extra: '3x higher reply rate',
      };
    case 'BOOST_1X_FRIDAY_39':
    case 'BOOST_1X_FRIDAY_29':
      return {
        boosts: '1 Friday Peak Boost',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: 'Standard Daily Swipes',
        messages: 'Standard Matching',
        superLikes: 'None',
        validity: '90 Days to Activate',
        extra: '10x profile views (1 hr)',
      };
    case 'SPOTLIGHT_BOOST_79':
      return {
        boosts: '1 Spotlight Boost (30m)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: 'Top-Ranked Discovery',
        messages: 'Standard Matching',
        superLikes: 'None',
        validity: '30 Mins Active Spotlight',
        extra: 'Pins your card to the top of local feed',
      };
    case 'REWIND_PACK_29':
      return {
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: '3 Swipe Rewinds',
        messages: 'Undo Accidental Passes',
        superLikes: 'None',
        validity: 'Valid Until Used',
        extra: 'Restore missed profiles instantly',
      };
    case 'LIKE_PEEK_49':
      return {
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: '1 Admirer Unblur Peek',
        messages: 'Unlock Blurred Admirer',
        superLikes: 'None',
        validity: 'Valid Until Used',
        extra: 'Reveal 1 admirer without upgrading',
      };
    case 'CALL_AUDIO_PACK_39':
      return {
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: '5 Masked Audio Calls',
        messages: 'Virtual Chai Audio Pass',
        superLikes: 'None',
        validity: 'Never Expires',
        extra: 'Caller pays only if partner accepts',
      };
    case 'CALL_VIDEO_PACK_79':
      return {
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: '3 HD Video + Audio Calls',
        messages: 'Virtual Chai Video Pass',
        superLikes: 'None',
        validity: 'Never Expires',
        extra: 'Encrypted WebRTC SFU • Billed only on accept',
      };
    case 'CUTTING_CHAI_21':
    case 'SUPER_SPARK_1':
      return {
        superLikes: '1 Super Spark (Super Like)',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        likes: 'Standard Daily Swipes',
        messages: 'Standard Matching',
        validity: 'No Expiry (Valid until used)',
        extra: 'Pin profile to top of feed • 3x match rate',
      };
    case 'SUPER_SPARK_19':
      return {
        messages: '1 Super Spark Highlight',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: '1 Super Spark (⚡)',
        likes: 'Standard Daily Swipes',
        validity: 'Valid Until Used',
        extra: '3x Higher Match Rate',
      };
    case 'REVIVE_MATCH_19':
      return {
        messages: 'Restores Chat for 48h',
        chatAfterMatch: 'Unlimited in 48h window',
        likes: 'Standard Daily Swipes',
        superLikes: 'None',
        validity: '48 Hours Active Window',
        extra: 'Unfreezes 1 expired match',
      };
    default:
      return {
        likes: 'Standard Daily Swipes',
        messages: 'Standard Matching',
        chatAfterMatch: 'Unlimited Always (100% Free)',
        superLikes: 'Included with perk',
        validity: 'Active Immediately',
      };
  }
}

export default function StoreScreen() {
  const styles = useThemedStyles(baseStyles);
  if (!FEATURE_FLAGS.ENABLE_STORE) {
    return <Redirect href="/(tabs)" />;
  }

  const [catalog, setCatalog] = useState<SkuCatalogItem[]>([]);
  const [storeProducts, setStoreProducts] = useState<Record<string, StoreProductInfo>>({});
  const [activePlan, setActivePlan] = useState<ActivePlanResponse | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkoutItem, setCheckoutItem] = useState<SkuCatalogItem | null>(null);
  const [pendingUpiOrder, setPendingUpiOrder] = useState<PendingUpiOrder | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [returnedFromUpiApp, setReturnedFromUpiApp] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');
  const availableRails = getAvailablePaymentRails();
  const [selectedRail, setSelectedRail] = useState<PaymentRail>(availableRails[0]?.rail || 'SBI_DIRECT_UPI');

  useEffect(() => {
    if (!pendingUpiOrder) return;
    let prevState = AppState.currentState;
    const sub = AppState.addEventListener('change', (nextState) => {
      if ((prevState === 'background' || prevState === 'inactive') && nextState === 'active') {
        setReturnedFromUpiApp(true);
      }
      prevState = nextState;
    });
    return () => sub.remove();
  }, [pendingUpiOrder]);

  const activeRail = getActivePaymentRail(selectedRail);

  const getStoreDisplayPrice = (item: SkuCatalogItem, rail?: PaymentRail) => {
    const chosen = rail ?? availableRails[0]?.rail;
    if (chosen === 'GOOGLE_PLAY' || chosen === 'APPLE_STOREKIT' || !chosen) {
      const pid = resolvePlatformProductId(item);
      if (pid && storeProducts[pid]?.displayPrice) {
        return storeProducts[pid].displayPrice;
      }
    }
    return resolveFormattedDisplayPrice(item, chosen);
  };

  const loadCatalog = async () => {
    try {
      const [items, plan] = await Promise.all([
        api.getCatalog().catch(() => []),
        api.getActivePlan().catch(() => null),
      ]);
      if (items && items.length > 0) {
        setCatalog(items);
        // Preload Google Play / Apple StoreKit localized prices in background
        googlePlayIap
          .preloadCatalogProducts(items)
          .then((prods) => {
            if (prods && Object.keys(prods).length > 0) {
              setStoreProducts(prods);
            }
          })
          .catch(() => {});
      }
      if (plan) {
        setActivePlan(plan);
      }

      // Silently recover any unfinished Google Play purchases and refresh balances
      googlePlayIap
        .recoverAndRestorePurchases()
        .then(async ({ restoredCount }) => {
          if (restoredCount > 0) {
            const updatedPlan = await api.getActivePlan().catch(() => null);
            if (updatedPlan) setActivePlan(updatedPlan);
          }
        })
        .catch(() => {});
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadCatalog();
    }, [])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    hapticFeedback.light();
    loadCatalog();
  };

  const [restoring, setRestoring] = useState(false);

  const handleRestorePurchases = async () => {
    setRestoring(true);
    hapticFeedback.light();
    try {
      const { restoredCount } = await googlePlayIap.recoverAndRestorePurchases().catch(() => ({
        restoredCount: 0,
        messages: [],
      }));
      const profile = await api.getMyProfile();
      await loadCatalog();
      setRestoring(false);
      if (restoredCount > 0 || (profile && profile.hasActivePass)) {
        hapticFeedback.success();
        Alert.alert(
          'Purchases Restored',
          restoredCount > 0
            ? `Restored ${restoredCount} Google Play purchase(s). All entitlements and benefits are now active!`
            : 'Your active VIP membership was verified. All entitlements and benefits have been restored!',
          [{ text: 'OK' }]
        );
      } else {
        hapticFeedback.medium();
        Alert.alert(
          'Restore Complete',
          'No active subscriptions or past purchases were found for this account. If you were recently charged, please ensure you are signed in with the same Apple ID or Google Play account used during purchase.',
          [{ text: 'OK' }]
        );
      }
    } catch (e) {
      setRestoring(false);
      Alert.alert('Restore Error', 'Could not connect to server to restore purchases. Please check your internet connection.');
    }
  };

  const handleOpenCheckout = (item: SkuCatalogItem) => {
    hapticFeedback.light();
    setPendingUpiOrder(null);
    setUtrInput('');
    setReturnedFromUpiApp(false);
    setSelectedRail(availableRails[0]?.rail || 'SBI_DIRECT_UPI');
    setCheckoutItem(item);
  };

  const handleConfirmPurchase = async () => {
    if (!checkoutItem) return;

    setProcessingPayment(true);
    hapticFeedback.medium();

    try {
      if (selectedRail === 'SBI_DIRECT_UPI') {
        if (!pendingUpiOrder) {
          const pending = await initiateDirectUpiOrder(checkoutItem, (status) => {
            setProcessingStatus(status);
          });
          setPendingUpiOrder(pending);
          setReturnedFromUpiApp(false);
          setProcessingPayment(false);
          setProcessingStatus('');
          return;
        }

        const result = await confirmDirectUpiOrder(pendingUpiOrder, utrInput, (status) => {
          setProcessingStatus(status);
        });
        await loadCatalog();
        setProcessingPayment(false);
        setPendingUpiOrder(null);
        setUtrInput('');
        setCheckoutItem(null);

        Alert.alert(
          '🎉 Payment Successful',
          result.message || `Your ${checkoutItem.title} is now active!`
        );
        return;
      }

      const result = await executePurchase(checkoutItem, selectedRail, (status) => {
        setProcessingStatus(status);
      });

      await loadCatalog();
      setProcessingPayment(false);
      setCheckoutItem(null);

      Alert.alert(
        '🎉 Payment Successful',
        result.message || `Your ${checkoutItem.title} is now active!`
      );
    } catch (err: any) {
      setProcessingPayment(false);
      Alert.alert('Payment Incomplete', err.message || 'Transaction could not be verified.');
    }
  };

  // Categorize catalog items into distinct visual tiers
  const weekendPass = catalog.find((c) => c.sku === 'WEEKEND_PASS_79' || c.sku === 'WEEKEND_PASS_99');

  const vipPasses = catalog.filter((c) =>
    ['MONTHLY_PASS_349', 'WINGMAN_BUNDLE_199', 'WEEKLY_PASS_149', 'FORTNIGHT_PASS_199', 'SELECT_QUARTERLY_899', 'SELECT_QUARTERLY_999'].includes(c.sku)
  );

  const sachetItems = catalog.filter(
    (c) =>
      c.sku !== 'WEEKEND_PASS_79' &&
      c.sku !== 'WEEKEND_PASS_99' &&
      !['MONTHLY_PASS_349', 'WINGMAN_BUNDLE_199', 'WEEKLY_PASS_149', 'FORTNIGHT_PASS_199', 'SELECT_QUARTERLY_899', 'SELECT_QUARTERLY_999'].includes(c.sku)
  );

  const checkoutBenefits = getBenefitBreakdown(checkoutItem?.sku);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#E94057"
            colors={['#E94057']}
          />
        }>
        {/* Dynamic Platform-Aware Store Header */}
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.title}>VibeStore & Passes</Text>
              <Text style={styles.subtitle}>Unlock direct messages, unlimited likes, and profile sparks</Text>
            </View>
            <TouchableOpacity
              style={styles.restoreHeaderBtn}
              onPress={handleRestorePurchases}
              disabled={restoring}
              activeOpacity={0.75}>
              {restoring ? (
                <ActivityIndicator size="small" color="#10B981" />
              ) : (
                <Text style={styles.restoreHeaderBtnText}>🔄 Restore</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color="#E94057" style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* MY ACTIVE PLAN & BALANCES CARD */}
            <View style={styles.activePlanCard}>
              <View style={styles.activePlanHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.activePlanTagText}>MY ACTIVE PLAN & BALANCES</Text>
                  <Text style={styles.activePlanTitle}>
                    {activePlan?.activePlanName || 'Free Plan'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.activePlanStatusBadge,
                    activePlan?.hasActivePass
                      ? styles.activeStatusBadgeActive
                      : styles.activeStatusBadgeFree,
                  ]}>
                  <Text style={styles.activeStatusBadgeText}>
                    {activePlan?.hasActivePass ? '● ACTIVE' : 'FREE'}
                  </Text>
                </View>
              </View>

              <View style={styles.activeBalancesGrid}>
                <View style={styles.balanceItem}>
                  <Text style={styles.balanceIcon}>☕</Text>
                  <Text style={styles.balanceCount}>{activePlan?.sparksBalance ?? 0}</Text>
                  <Text style={styles.balanceLabel}>Sparks</Text>
                </View>
                <View style={styles.balanceDivider} />
                <View style={styles.balanceItem}>
                  <Text style={styles.balanceIcon}>🚀</Text>
                  <Text style={styles.balanceCount}>{activePlan?.boostsBalance ?? 0}</Text>
                  <Text style={styles.balanceLabel}>Boosts</Text>
                </View>
                <View style={styles.balanceDivider} />
                <View style={styles.balanceItem}>
                  <Text style={styles.balanceIcon}>💬</Text>
                  <Text style={styles.balanceCount}>{activePlan?.directDmsBalance ?? 0}</Text>
                  <Text style={styles.balanceLabel}>Direct DMs</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <View style={styles.statPill}>
                  <Text style={styles.statPillText}>↩️ {activePlan?.rewindsBalance ?? 0} Rewinds</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={styles.statPillText}>👀 {activePlan?.likePeeksBalance ?? 0} Like Peeks</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={styles.statPillText}>📞 {activePlan?.audioCallCredits ?? 0} Audio Calls</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={styles.statPillText}>📹 {activePlan?.videoCallCredits ?? 0} Video Calls</Text>
                </View>
                {activePlan?.boostActive && (
                  <View style={[styles.statPill, { borderColor: '#F59E0B', backgroundColor: 'rgba(245, 158, 11, 0.18)' }]}>
                    <Text style={[styles.statPillText, { color: '#FCD34D' }]}>⚡ Spotlight Active</Text>
                  </View>
                )}
              </View>

              <View style={styles.activePlanFooterRow}>
                <Text style={styles.activePlanExpiryText}>
                  ⏳ {activePlan?.passExpiryDate || 'No Active Pass'}
                </Text>
                <TouchableOpacity
                  style={styles.historyBtn}
                  onPress={() => {
                    hapticFeedback.light();
                    setShowHistoryModal(true);
                  }}
                  activeOpacity={0.8}>
                  <Text style={styles.historyBtnText}>📜 History →</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 1. HERO CARD: Weekend Dating Pass */}
            {weekendPass && (
              <View style={styles.heroPassCard}>
                <View style={styles.heroTopTag}>
                  <Text style={styles.heroTagText}>🔥 MOST POPULAR FOR WEEKENDS</Text>
                </View>

                <View style={styles.heroPriceRow}>
                  <Text style={styles.heroPrice}>{getStoreDisplayPrice(weekendPass)}</Text>
                  <Text style={styles.heroDuration}>/ 3-day access (Fri - Sun)</Text>
                </View>

                <Text style={styles.heroTitle}>{weekendPass.title}</Text>
                <Text style={styles.heroSubtitle}>{weekendPass.subtitle}</Text>

                {/* EXACT DELIVERABLE STAT PILLS */}
                <View style={styles.statsPillRow}>
                  <View style={[styles.statPill, styles.statPillHighlight]}>
                    <Text style={styles.statPillText}>❤️ Unlimited Likes (3d)</Text>
                  </View>
                  <View style={[styles.statPill, styles.statPillSparks]}>
                    <Text style={[styles.statPillText, styles.statPillTextSparks]}>⭐ 3 Super Sparks</Text>
                  </View>
                  <View style={[styles.statPill, styles.statPillChat]}>
                    <Text style={[styles.statPillText, styles.statPillTextChat]}>💌 Unlimited Chat</Text>
                  </View>
                  <View style={[styles.statPill, styles.statPillValidity]}>
                    <Text style={[styles.statPillText, styles.statPillTextValidity]}>⏳ 3-Day Validity</Text>
                  </View>
                  <View style={styles.statPill}>
                    <Text style={styles.statPillText}>👁️ See Who Liked You</Text>
                  </View>
                  <View style={styles.statPill}>
                    <Text style={styles.statPillText}>🚀 Priority Pool</Text>
                  </View>
                </View>

                {/* CHECKLIST */}
                <View style={styles.heroPerksList}>
                  {weekendPass.perks?.map((p, idx) => (
                    <View key={idx} style={styles.heroPerkRow}>
                      <Text style={styles.heroPerkCheck}>✓</Text>
                      <Text style={styles.heroPerkItem}>{p}</Text>
                    </View>
                  ))}
                </View>

                <TouchableOpacity
                  style={styles.heroBuyBtn}
                  activeOpacity={0.85}
                  onPress={() => handleOpenCheckout(weekendPass)}>
                  <Text style={styles.heroBuyBtnText}>
                    Get Weekend Pass • {getStoreDisplayPrice(weekendPass)} →
                  </Text>
                  <Text style={styles.heroBuySubText}>
                    Instant 1-tap activation • Restores automatically
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 2. VIP PASSES & PACKS SECTION (Full Width Cards with Clear Counts) */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeading}>👑 VIP Subscriptions & Bundles</Text>
              <Text style={styles.sectionSubHeading}>
                Full unlimited access with direct messages, sparks, and peak boosts
              </Text>
            </View>

            <View style={styles.vipPassList}>
              {vipPasses.map((item) => {
                const benefits = getBenefitBreakdown(item.sku);
                const isMonthly = item.sku === 'MONTHLY_PASS_349';
                const isWingman = item.sku === 'WINGMAN_BUNDLE_199';

                return (
                  <TouchableOpacity
                    key={item.sku}
                    style={[
                      styles.vipPassCard,
                      isMonthly && styles.vipPassCardMonthly,
                      isWingman && styles.vipPassCardWingman,
                    ]}
                    activeOpacity={0.85}
                    onPress={() => handleOpenCheckout(item)}>
                    
                    {/* Header Row: Title + Tag */}
                    <View style={styles.vipPassHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.vipPassTitle}>{item.title}</Text>
                        <Text style={styles.vipPassSubtitle}>{item.subtitle}</Text>
                      </View>
                      <View style={styles.vipPriceCol}>
                        <Text style={styles.vipPriceText}>{getStoreDisplayPrice(item)}</Text>
                        {item.tag && (
                          <View style={[styles.vipPassTag, isMonthly && styles.vipPassTagGold]}>
                            <Text style={[styles.vipPassTagText, isMonthly && styles.vipPassTagTextGold]}>
                              {item.tag}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* KEY DELIVERABLES BADGES (Messages, Likes, Sparks, Boosts, Chat, Validity) */}
                    <View style={styles.statsPillRow}>
                      <View style={[styles.statPill, styles.statPillHighlight]}>
                        <Text style={styles.statPillText}>❤️ {benefits.likes}</Text>
                      </View>
                      <View style={[styles.statPill, styles.statPillMessages]}>
                        <Text style={[styles.statPillText, styles.statPillTextMessages]}>
                          💬 {benefits.messages}
                        </Text>
                      </View>
                      <View style={[styles.statPill, styles.statPillSparks]}>
                        <Text style={[styles.statPillText, styles.statPillTextSparks]}>
                          ⭐ {benefits.superLikes}
                        </Text>
                      </View>
                      <View style={[styles.statPill, styles.statPillChat]}>
                        <Text style={[styles.statPillText, styles.statPillTextChat]}>
                          💌 Unlimited Chat
                        </Text>
                      </View>
                      <View style={[styles.statPill, styles.statPillValidity]}>
                        <Text style={[styles.statPillText, styles.statPillTextValidity]}>
                          ⏳ {benefits.validity}
                        </Text>
                      </View>
                      {benefits.boosts && (
                        <View style={styles.statPill}>
                          <Text style={styles.statPillText}>🚀 {benefits.boosts}</Text>
                        </View>
                      )}
                    </View>

                    {/* PERKS CHECKLIST */}
                    <View style={styles.vipPerksList}>
                      {item.perks?.map((perk, idx) => (
                        <View key={idx} style={styles.vipPerkRow}>
                          <Text style={styles.vipPerkCheck}>✓</Text>
                          <Text style={styles.vipPerkItem}>{perk}</Text>
                        </View>
                      ))}
                    </View>

                    {/* ACTION BUTTON */}
                    <View style={[styles.vipBuyBtn, isMonthly && styles.vipBuyBtnMonthly]}>
                      <Text style={styles.vipBuyBtnText}>
                        Unlock {item.title} • {getStoreDisplayPrice(item)} →
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* 3. MICRO-SACHETS & TOP-UPS SECTION (2-Column Grid) */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeading}>⚡ Micro-Sachets & Top-Ups</Text>
              <Text style={styles.sectionSubHeading}>
                Instant single-use direct message packs, sparks, and visibility boosts
              </Text>
            </View>

            <View style={styles.sachetGrid}>
              {sachetItems.map((item) => {
                const benefits = getBenefitBreakdown(item.sku);
                const isDms = item.sku.includes('DMS');
                const isSparks = item.sku.includes('SPARK');

                return (
                  <TouchableOpacity
                    key={item.sku}
                    style={styles.sachetCard}
                    activeOpacity={0.8}
                    onPress={() => handleOpenCheckout(item)}>
                    <View style={styles.sachetCardTop}>
                      {/* Top Deliverable Badge */}
                      <View style={styles.sachetTagRow}>
                        {isDms ? (
                          <View style={[styles.sachetTag, styles.sachetTagDms]}>
                            <Text style={styles.sachetTagTextDms}>💬 {benefits.messages}</Text>
                          </View>
                        ) : isSparks ? (
                          <View style={[styles.sachetTag, styles.sachetTagSparks]}>
                            <Text style={styles.sachetTagTextSparks}>⭐ {benefits.superLikes}</Text>
                          </View>
                        ) : item.tag ? (
                          <View style={styles.sachetTag}>
                            <Text style={styles.sachetTagText}>{item.tag}</Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={styles.sachetPrice}>{getStoreDisplayPrice(item)}</Text>
                      <Text style={styles.sachetTitle} numberOfLines={2}>
                        {item.title}
                      </Text>
                      
                      {/* Clear Deliverables Callout */}
                      <View style={styles.sachetDeliverableBox}>
                        {isDms ? (
                          <Text style={styles.sachetDeliverableHighlight}>
                            💬 3 Direct DMs (Pre-Match) • 💌 Unlimited Chat Post-Match • ⏳ {benefits.validity}
                          </Text>
                        ) : isSparks ? (
                          <Text style={styles.sachetDeliverableHighlight}>
                            ⭐ Highlights profile at top of feed • ⏳ {benefits.validity}
                          </Text>
                        ) : (
                          <Text style={styles.sachetDeliverableHighlight}>
                            {item.subtitle} • ⏳ {benefits.validity}
                          </Text>
                        )}
                      </View>
                    </View>

                    <View style={styles.buySachetBtn}>
                      <Text style={styles.buySachetBtnText}>
                        Unlock • {getStoreDisplayPrice(item)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Apple & Google Play Required Restore Purchases & EULA Terms */}
            <TouchableOpacity
              style={styles.mainRestoreBtn}
              onPress={handleRestorePurchases}
              disabled={restoring}
              activeOpacity={0.8}>
              {restoring ? (
                <ActivityIndicator size="small" color="#10B981" />
              ) : (
                <Text style={styles.mainRestoreBtnText}>🔄 Restore Previous Purchases</Text>
              )}
            </TouchableOpacity>

            <View style={styles.legalDisclosureBox}>
              <Text style={styles.legalDisclosureHead}>Subscription Information & Terms</Text>
              <Text style={styles.legalDisclosureBody}>
                Payment will be charged to your Apple ID or Google Play account at confirmation of purchase. Subscriptions automatically renew unless cancelled at least 24 hours prior to the end of the current billing period. You may manage or cancel subscriptions anytime in your Account Settings.
              </Text>
              <View style={styles.legalLinksRow}>
                <TouchableOpacity onPress={() => Linking.openURL('https://api.blunderr.in/terms').catch(() => Linking.openURL('https://blunderr.in/terms').catch(() => {}))}>
                  <Text style={styles.legalLinkText}>Terms of Use (EULA)</Text>
                </TouchableOpacity>
                <Text style={styles.legalLinkSeparator}>•</Text>
                <TouchableOpacity onPress={() => Linking.openURL('https://api.blunderr.in/privacy').catch(() => Linking.openURL('https://blunderr.in/privacy').catch(() => {}))}>
                  <Text style={styles.legalLinkText}>Privacy Policy</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}

        {/* FULL-SCREEN IMMERSIVE CHECKOUT & DETAIL SCREEN */}
        <Modal
          visible={!!checkoutItem}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => {
            if (!processingPayment) {
              setPendingUpiOrder(null);
              setUtrInput('');
              setCheckoutItem(null);
            }
          }}>
          <SafeAreaView style={styles.fullScreenContainer}>
            {/* Top Navigation Bar */}
            <View style={styles.fullScreenHeader}>
              <TouchableOpacity
                style={styles.fullScreenBackBtn}
                activeOpacity={0.8}
                onPress={() => {
                  setPendingUpiOrder(null);
                  setUtrInput('');
                  setCheckoutItem(null);
                }}
                disabled={processingPayment}>
                <Text style={styles.fullScreenBackText}>✕ Close</Text>
              </TouchableOpacity>
              <Text style={styles.fullScreenHeaderTitle}>
                {pendingUpiOrder ? 'Complete SBI UPI Payment' : 'Plan Details & Deliverables'}
              </Text>
              <View style={{ width: 60 }} />
            </View>

            <ScrollView
              contentContainerStyle={styles.fullScreenScrollContent}
              showsVerticalScrollIndicator={false}>
              {checkoutItem && pendingUpiOrder ? (
                <>
                  <View style={styles.upiPendingCard}>
                    <View style={styles.upiPendingStatusPill}>
                      <Text style={styles.upiPendingStatusText}>
                        {returnedFromUpiApp
                          ? '✓ Welcome back • Enter UTR & verify below'
                          : '📱 Pay via UPI ID or Scan QR (No Risk Alert)'}
                      </Text>
                    </View>

                    <Text style={styles.upiPendingAmount}>{pendingUpiOrder.formattedAmount}</Text>
                    <Text style={styles.upiPendingPlan}>{pendingUpiOrder.title}</Text>
                    <Text style={styles.upiPendingOrderId}>Order #{pendingUpiOrder.orderId}</Text>

                    <View style={styles.upiQrWrap}>
                      <ExpoImage
                        source={{ uri: pendingUpiOrder.qrCodeUrl }}
                        style={styles.upiQrImage}
                        contentFit="contain"
                      />
                    </View>
                    <Text style={styles.upiQrHint}>
                      Scan QR (or take screenshot → Scan from Gallery in Paytm / GPay / PhonePe)
                    </Text>

                    <View style={styles.upiMerchantBox}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.upiMerchantLabel}>PAY TO UPI ID (COPY & PAY IN APP)</Text>
                        <Text style={styles.upiMerchantName}>{pendingUpiOrder.merchantName}</Text>
                        <Text style={styles.upiMerchantVpa}>{pendingUpiOrder.merchantVpa}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.upiCopyBtn}
                        activeOpacity={0.8}
                        onPress={async () => {
                          await Clipboard.setStringAsync(pendingUpiOrder.merchantVpa);
                          hapticFeedback.light();
                          Alert.alert(
                            'UPI ID Copied',
                            `Copied ${pendingUpiOrder.merchantVpa}.\n\nOpen Paytm, Google Pay, or PhonePe → Tap "Pay to UPI ID" → Paste & pay ${pendingUpiOrder.formattedAmount}.`
                          );
                        }}>
                        <Text style={styles.upiCopyBtnText}>Copy UPI ID</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.upiUtrSection}>
                      <Text style={styles.upiUtrLabel}>How to complete in 15 seconds:</Text>
                      <Text style={styles.upiUtrHint}>
                        1. Copy UPI ID above (or scan QR) and pay {pendingUpiOrder.formattedAmount} in Paytm / GPay / PhonePe.{'\n'}
                        2. Enter the 12-digit UPI Ref / UTR below and tap Verify & Activate.
                      </Text>
                    </View>

                    <View style={styles.upiUtrSection}>
                      <Text style={styles.upiUtrLabel}>12-Digit UPI Ref / UTR Number (Recommended)</Text>
                      <TextInput
                        style={styles.upiUtrInput}
                        value={utrInput}
                        onChangeText={(txt) => setUtrInput(txt.replace(/[^0-9]/g, '').slice(0, 12))}
                        placeholder="e.g. 432819204512"
                        placeholderTextColor="#5D6679"
                        keyboardType="number-pad"
                        maxLength={12}
                        returnKeyType="done"
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.upiChangeRailBtn}
                      onPress={() => {
                        setPendingUpiOrder(null);
                        setUtrInput('');
                        setReturnedFromUpiApp(false);
                      }}>
                      <Text style={styles.upiChangeRailText}>← Change payment method</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ height: 110 }} />
                </>
              ) : checkoutItem && (
                <>
                  {/* Hero Presentation */}
                  <View style={styles.fullScreenHeroCard}>
                    <View style={styles.heroTopRow}>
                      {checkoutItem.tag ? (
                        <View style={styles.fullScreenTag}>
                          <Text style={styles.fullScreenTagText}>{checkoutItem.tag}</Text>
                        </View>
                      ) : <View />}
                      <View style={styles.heroValidityBadge}>
                        <Text style={styles.heroValidityBadgeText}>⏳ {checkoutBenefits.validity}</Text>
                      </View>
                    </View>

                    <Text style={styles.fullScreenTitle}>{checkoutItem.title}</Text>
                    <Text style={styles.fullScreenSubtitle}>{checkoutItem.subtitle}</Text>

                    {/* Unlimited Chat Highlight Box */}
                    <View style={styles.heroHighlightBanner}>
                      <Text style={styles.heroHighlightText}>
                        💌 <Text style={styles.heroHighlightBold}>Unlimited Chat Messages</Text> after matching with any profile is 100% free & included!
                      </Text>
                    </View>

                    <View style={styles.fullScreenPriceRow}>
                      <Text style={styles.fullScreenPrice}>
                        {getStoreDisplayPrice(checkoutItem, selectedRail)}
                      </Text>
                      <Text style={styles.fullScreenPriceSub}>
                        {selectedRail === 'SBI_DIRECT_UPI' || selectedRail === 'CARDS_NETBANKING' || selectedRail === 'CASHFREE_WEB'
                          ? '• Direct UPI / Card Price'
                          : Platform.OS === 'ios'
                          ? '• App Store Price'
                          : '• Google Play Price'}
                      </Text>
                    </View>
                  </View>

                  {/* 6 Metric Counter Cards (Messages, Chat After Match, Likes, Super Sparks, Boosts, Validity) */}
                  <View style={styles.fullScreenSectionHeader}>
                    <Text style={styles.fullScreenSectionTitle}>📦 What You Get in This Pack</Text>
                    <Text style={styles.fullScreenSectionSubtitle}>
                      Exact allowances, messaging rules, and package validity
                    </Text>
                  </View>

                  <View style={styles.metricGrid}>
                    {/* 1. Direct Messages Before Matching */}
                    <View style={[styles.metricCard, styles.metricCardMessages]}>
                      <Text style={styles.metricIcon}>💬</Text>
                      <Text style={styles.metricLabel}>Direct DMs (Pre-Match)</Text>
                      <Text style={styles.metricValue}>{checkoutBenefits.messages}</Text>
                      <Text style={styles.metricHint}>Skip swiping & reach inbox directly</Text>
                    </View>

                    {/* 2. Messages After Match (UNLIMITED!) */}
                    <View style={[styles.metricCard, styles.metricCardChat]}>
                      <Text style={styles.metricIcon}>💌</Text>
                      <Text style={styles.metricLabel}>Chat After Match</Text>
                      <Text style={[styles.metricValue, styles.metricValueChat]}>
                        {checkoutBenefits.chatAfterMatch}
                      </Text>
                      <Text style={styles.metricHint}>100% free unlimited messages once matched</Text>
                    </View>

                    {/* 3. Likes & Swipes */}
                    <View style={[styles.metricCard, styles.metricCardLikes]}>
                      <Text style={styles.metricIcon}>❤️</Text>
                      <Text style={styles.metricLabel}>Likes & Swipes</Text>
                      <Text style={styles.metricValue}>{checkoutBenefits.likes}</Text>
                      <Text style={styles.metricHint}>Swipe candidates without daily timeouts</Text>
                    </View>

                    {/* 4. Super Likes / Sparks */}
                    <View style={[styles.metricCard, styles.metricCardSparks]}>
                      <Text style={styles.metricIcon}>⭐</Text>
                      <Text style={styles.metricLabel}>Super Likes / Sparks</Text>
                      <Text style={styles.metricValue}>{checkoutBenefits.superLikes}</Text>
                      <Text style={styles.metricHint}>Pins profile to top of candidate feed</Text>
                    </View>

                    {/* 5. Visibility Boosts */}
                    <View style={[styles.metricCard, styles.metricCardBoosts]}>
                      <Text style={styles.metricIcon}>🚀</Text>
                      <Text style={styles.metricLabel}>Visibility Boosts</Text>
                      <Text style={styles.metricValue}>
                        {checkoutBenefits.boosts || 'Standard pool'}
                      </Text>
                      <Text style={styles.metricHint}>10x profile views during 9 PM - 1 AM peak</Text>
                    </View>

                    {/* 6. Plan Validity */}
                    <View style={[styles.metricCard, styles.metricCardValidity]}>
                      <Text style={styles.metricIcon}>⏳</Text>
                      <Text style={styles.metricLabel}>Plan Validity</Text>
                      <Text style={[styles.metricValue, styles.metricValueValidity]}>
                        {checkoutBenefits.validity}
                      </Text>
                      <Text style={styles.metricHint}>Active duration for all pack privileges</Text>
                    </View>
                  </View>

                  {/* Full Included Perks Checklist */}
                  <View style={styles.fullPerksCard}>
                    <Text style={styles.fullPerksTitle}>✨ All Included Features & Privileges</Text>

                    {/* 1. Explicit Unlimited Messages After Match */}
                    <View style={styles.fullPerkItemRow}>
                      <View style={styles.checkCircleHighlight}>
                        <Text style={styles.checkMarkTextHighlight}>✓</Text>
                      </View>
                      <Text style={styles.fullPerkItemHighlight}>
                        Unlimited Messages & Chat once matched (Always 100% Free)
                      </Text>
                    </View>

                    {/* 2. Explicit Validity */}
                    <View style={styles.fullPerkItemRow}>
                      <View style={styles.checkCircleHighlight}>
                        <Text style={styles.checkMarkTextHighlight}>✓</Text>
                      </View>
                      <Text style={styles.fullPerkItemHighlight}>
                        Package Validity: {checkoutBenefits.validity}
                      </Text>
                    </View>

                    {checkoutItem.perks?.map((perk, idx) => (
                      <View key={idx} style={styles.fullPerkItemRow}>
                        <View style={styles.checkCircle}>
                          <Text style={styles.checkMarkText}>✓</Text>
                        </View>
                        <Text style={styles.fullPerkItemText}>{perk}</Text>
                      </View>
                    ))}
                    {checkoutBenefits.extra && (
                      <View style={styles.fullPerkItemRow}>
                        <View style={styles.checkCircle}>
                          <Text style={styles.checkMarkText}>✓</Text>
                        </View>
                        <Text style={styles.fullPerkItemText}>{checkoutBenefits.extra}</Text>
                      </View>
                    )}
                  </View>

                  {/* Trust & Guarantee Badges */}
                  <View style={styles.trustBadgesRow}>
                    <View style={styles.trustBadge}>
                      <Text style={styles.trustBadgeIcon}>🛡️</Text>
                      <Text style={styles.trustBadgeTitle}>Safe & Verified</Text>
                      <Text style={styles.trustBadgeDesc}>DigiLocker Profiles</Text>
                    </View>
                    <View style={styles.trustBadge}>
                      <Text style={styles.trustBadgeIcon}>⚡</Text>
                      <Text style={styles.trustBadgeTitle}>Instant Credit</Text>
                      <Text style={styles.trustBadgeDesc}>Active right after pay</Text>
                    </View>
                    <View style={styles.trustBadge}>
                      <Text style={styles.trustBadgeIcon}>🔒</Text>
                      <Text style={styles.trustBadgeTitle}>Bank Grade</Text>
                      <Text style={styles.trustBadgeDesc}>AES-256 Encrypted</Text>
                    </View>
                  </View>

                  {/* Payment Method Selector */}
                  {availableRails.length > 1 && (
                    <View style={styles.methodSelectSection}>
                      <Text style={styles.fullScreenSectionTitle}>💳 Select Billing Option</Text>
                      <View style={styles.methodChoiceList}>
                        {availableRails.map((railInfo) => {
                          const isSelected = selectedRail === railInfo.rail;
                          const price = resolveDisplayPrice(checkoutItem, railInfo.rail);
                          const isGoogle = railInfo.rail === 'GOOGLE_PLAY';
                          const isApple = railInfo.rail === 'APPLE_STOREKIT';
                          const isDirectUpi = railInfo.rail === 'SBI_DIRECT_UPI';
                          const isCards = railInfo.rail === 'CARDS_NETBANKING';
                          const icon = isApple ? '🍎' : isGoogle ? '🛡️' : isDirectUpi ? '⚡' : '💳';
                          const shortTitle = isApple ? 'Apple Pay' : isGoogle ? 'Google Play' : isDirectUpi ? 'SBI Direct UPI' : isCards ? 'Cards / Net' : 'Direct UPI';
                          const subNote = isApple ? '1-Tap StoreKit' : isGoogle ? '1-Tap Protected' : isDirectUpi ? '0% Fee (GPay/PhonePe)' : 'Credit/Debit Card';
                          const badgeTag = isGoogle ? 'Official' : isApple ? 'Official' : isDirectUpi ? '⚡ 0% Fee' : 'Cards';

                          return (
                            <TouchableOpacity
                              key={railInfo.rail}
                              style={[
                                styles.fullMethodCard,
                                isSelected && styles.fullMethodCardActive,
                              ]}
                              activeOpacity={0.85}
                              onPress={() => {
                                hapticFeedback.selection();
                                setSelectedRail(railInfo.rail);
                              }}>
                              <View style={styles.squareCardTop}>
                                <View style={[styles.squareIconBox, isSelected && styles.squareIconBoxActive]}>
                                  <Text style={styles.squareIcon}>{icon}</Text>
                                </View>
                                <View style={[styles.squareRadio, isSelected && styles.squareRadioActive]}>
                                  {isSelected && <Text style={styles.squareRadioCheck}>✓</Text>}
                                </View>
                              </View>

                              <View style={styles.squareCardMiddle}>
                                <Text style={styles.squareCardTitle} numberOfLines={1}>
                                  {shortTitle}
                                </Text>
                                <Text style={styles.squareCardSub} numberOfLines={2}>
                                  {subNote}
                                </Text>
                              </View>

                              <View style={styles.squareCardBottom}>
                                <Text style={styles.squareCardPrice}>
                                  {getStoreDisplayPrice(checkoutItem, railInfo.rail)}
                                </Text>
                                <View style={[styles.squareBadge, isSelected && styles.squareBadgeActive]}>
                                  <Text style={[styles.squareBadgeText, isSelected && styles.squareBadgeTextActive]}>
                                    {badgeTag}
                                  </Text>
                                </View>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}

                    <Text style={styles.ucbNoticeText}>
                      {Platform.OS === 'ios'
                        ? 'Apple App Store terms and buyer protections apply to purchases completed through Apple Pay.'
                        : 'Google Play terms and buyer protections apply to purchases completed through Google Play.'}
                    </Text>

                  <View style={styles.checkoutLegalRow}>
                    <TouchableOpacity onPress={() => Linking.openURL('https://api.blunderr.in/terms').catch(() => Linking.openURL('https://blunderr.in/terms').catch(() => {}))}>
                      <Text style={styles.checkoutLegalLink}>Terms of Use (EULA)</Text>
                    </TouchableOpacity>
                    <Text style={styles.checkoutLegalSep}>•</Text>
                    <TouchableOpacity onPress={() => Linking.openURL('https://api.blunderr.in/privacy').catch(() => Linking.openURL('https://blunderr.in/privacy').catch(() => {}))}>
                      <Text style={styles.checkoutLegalLink}>Privacy Policy</Text>
                    </TouchableOpacity>
                    <Text style={styles.checkoutLegalSep}>•</Text>
                    <TouchableOpacity onPress={handleRestorePurchases}>
                      <Text style={styles.checkoutLegalLink}>Restore</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={{ height: 110 }} />
                </>
              )}
            </ScrollView>

            {/* Fixed Bottom Action Bar */}
            {checkoutItem && (
              <View style={styles.fixedBottomBar}>
                {processingPayment ? (
                  <View style={styles.processingBarBox}>
                    <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 8 }} />
                    <Text style={styles.processingBarText}>
                      {processingStatus || 'Verifying transaction with gateway...'}
                    </Text>
                  </View>
                ) : (
                  <>
                    <TouchableOpacity
                      style={styles.fixedPayBtn}
                      activeOpacity={0.85}
                      onPress={handleConfirmPurchase}>
                      <Text style={styles.fixedPayBtnText}>
                        {pendingUpiOrder
                          ? `✓ I Have Paid ${pendingUpiOrder.formattedAmount} • Verify & Activate →`
                          : selectedRail === 'SBI_DIRECT_UPI'
                          ? `Pay ${getStoreDisplayPrice(checkoutItem, 'SBI_DIRECT_UPI')} via SBI 1-Tap UPI →`
                          : selectedRail === 'CARDS_NETBANKING'
                          ? `Pay ${getStoreDisplayPrice(checkoutItem, 'CARDS_NETBANKING')} via Card / NetBanking →`
                          : selectedRail === 'CASHFREE_WEB'
                          ? `Pay ${getStoreDisplayPrice(checkoutItem, 'CASHFREE_WEB')} via Direct UPI →`
                          : Platform.OS === 'ios'
                          ? `Pay ${getStoreDisplayPrice(checkoutItem, 'APPLE_STOREKIT')} with Apple →`
                          : `Pay ${getStoreDisplayPrice(checkoutItem, 'GOOGLE_PLAY')} with Google Play →`}
                      </Text>
                    </TouchableOpacity>
                    <Text style={styles.fixedSecurityNotice}>
                      🔒 256-bit bank encrypted • Benefits restore automatically
                    </Text>
                  </>
                )}
              </View>
            )}
          </SafeAreaView>
        </Modal>

        {/* TRANSACTION HISTORY MODAL */}
        <Modal
          visible={showHistoryModal}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setShowHistoryModal(false)}>
          <SafeAreaView style={styles.fullScreenContainer}>
            <View style={styles.fullScreenHeader}>
              <TouchableOpacity
                style={styles.fullScreenBackBtn}
                activeOpacity={0.8}
                onPress={() => setShowHistoryModal(false)}>
                <Text style={styles.fullScreenBackText}>✕ Close</Text>
              </TouchableOpacity>
              <Text style={styles.fullScreenHeaderTitle}>Order & Purchase History</Text>
              <View style={{ width: 60 }} />
            </View>

            <ScrollView contentContainerStyle={{ padding: 16 }}>
              {(!activePlan?.recentTransactions || activePlan.recentTransactions.length === 0) ? (
                <View style={styles.emptyHistoryBox}>
                  <Text style={{ fontSize: 36, marginBottom: 8, textAlign: 'center' }}>📜</Text>
                  <Text style={styles.emptyHistoryTitle}>No Recent Transactions</Text>
                  <Text style={styles.emptyHistorySubtitle}>
                    Purchased passes, sachet top-ups, and Sparks balance additions will be listed here automatically.
                  </Text>
                </View>
              ) : (
                activePlan.recentTransactions.map((trx, idx) => (
                  <View key={trx.orderId || idx} style={styles.historyItemCard}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.historyItemTitle}>{trx.title}</Text>
                      <Text style={styles.historyItemSub}>Order #{trx.orderId} • {trx.date}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.historyItemAmount}>
                        {trx.amountFormatted && trx.amountFormatted !== '₹0' ? trx.amountFormatted : '₹79'}
                      </Text>
                      <View style={styles.historyStatusBadge}>
                        <Text style={styles.historyStatusText}>{trx.status || 'COMPLETED'}</Text>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          </SafeAreaView>
        </Modal>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0E0F13',
  },
  scrollContent: {
    padding: 16,
  },
  header: {
    marginVertical: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 2,
  },
  subtitle: {
    color: '#8A8D98',
    fontSize: 13,
    marginTop: 4,
  },

  // HERO PASS CARD
  heroPassCard: {
    backgroundColor: '#1E1724',
    borderWidth: 2,
    borderColor: '#E94057',
    borderRadius: 22,
    padding: 18,
    marginVertical: 12,
  },
  heroTopTag: {
    backgroundColor: 'rgba(233, 64, 87, 0.2)',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    marginBottom: 8,
  },
  heroTagText: {
    color: '#E94057',
    fontSize: 10,
    fontWeight: '800',
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
  },
  heroPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginVertical: 4,
  },
  heroPrice: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '900',
  },
  heroDuration: {
    color: '#A0A4B4',
    fontSize: 13,
    marginLeft: 6,
  },
  heroSubtitle: {
    color: '#CACDD8',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },

  // STATS PILL BADGES
  statsPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 10,
  },
  statPill: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  statPillHighlight: {
    backgroundColor: 'rgba(233, 64, 87, 0.15)',
    borderColor: 'rgba(233, 64, 87, 0.4)',
  },
  statPillMessages: {
    backgroundColor: 'rgba(0, 180, 216, 0.15)',
    borderColor: 'rgba(0, 180, 216, 0.4)',
  },
  statPillSparks: {
    backgroundColor: 'rgba(255, 183, 3, 0.15)',
    borderColor: 'rgba(255, 183, 3, 0.4)',
  },
  statPillChat: {
    backgroundColor: 'rgba(0, 230, 118, 0.12)',
    borderColor: 'rgba(0, 230, 118, 0.35)',
  },
  statPillValidity: {
    backgroundColor: 'rgba(255, 183, 3, 0.12)',
    borderColor: 'rgba(255, 183, 3, 0.35)',
  },
  statPillText: {
    color: '#E0E3EE',
    fontSize: 11,
    fontWeight: '700',
  },
  statPillTextMessages: {
    color: '#00B4D8',
  },
  statPillTextSparks: {
    color: '#FFB703',
  },
  statPillTextChat: {
    color: '#00E676',
  },
  statPillTextValidity: {
    color: '#FFB703',
  },

  heroPerksList: {
    gap: 6,
    marginVertical: 10,
  },
  heroPerkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroPerkCheck: {
    color: '#E94057',
    fontSize: 13,
    fontWeight: '900',
  },
  heroPerkItem: {
    color: '#D8DBE5',
    fontSize: 12,
    flex: 1,
  },
  heroBuyBtn: {
    backgroundColor: '#E94057',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  heroBuyBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  heroBuySubText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
    marginTop: 4,
    textAlign: 'center',
  },

  // SECTION HEADERS
  sectionHeader: {
    marginTop: 22,
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
  },
  sectionSubHeading: {
    fontSize: 12,
    color: '#8E94A5',
    marginTop: 3,
  },

  // VIP PASS LIST (Full-Width Cards)
  vipPassList: {
    gap: 14,
  },
  vipPassCard: {
    backgroundColor: '#181922',
    borderWidth: 1.5,
    borderColor: '#262934',
    borderRadius: 20,
    padding: 16,
  },
  vipPassCardMonthly: {
    borderColor: '#FFB703',
    backgroundColor: '#1C191E',
  },
  vipPassCardWingman: {
    borderColor: '#E94057',
    backgroundColor: '#1E1720',
  },
  vipPassHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  vipPassTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800',
  },
  vipPassSubtitle: {
    color: '#8E94A5',
    fontSize: 12,
    marginTop: 3,
  },
  vipPriceCol: {
    alignItems: 'flex-end',
    marginLeft: 12,
  },
  vipPriceText: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '900',
  },
  vipPassTag: {
    backgroundColor: 'rgba(233, 64, 87, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
  },
  vipPassTagGold: {
    backgroundColor: 'rgba(255, 183, 3, 0.2)',
  },
  vipPassTagText: {
    color: '#E94057',
    fontSize: 9,
    fontWeight: '800',
  },
  vipPassTagTextGold: {
    color: '#FFB703',
  },
  vipPerksList: {
    gap: 6,
    marginVertical: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  vipPerkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vipPerkCheck: {
    color: '#4CAF50',
    fontSize: 13,
    fontWeight: '900',
  },
  vipPerkItem: {
    color: '#CACDD8',
    fontSize: 12,
    flex: 1,
  },
  vipBuyBtn: {
    backgroundColor: '#242734',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  vipBuyBtnMonthly: {
    backgroundColor: '#E94057',
  },
  vipBuyBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },

  // SACHET 2-COLUMN GRID
  sachetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  sachetCard: {
    width: '48.5%',
    backgroundColor: '#181920',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#262934',
    justifyContent: 'space-between',
  },
  sachetCardTop: {
    flex: 1,
  },
  sachetTagRow: {
    minHeight: 22,
    marginBottom: 6,
    justifyContent: 'center',
  },
  sachetTag: {
    backgroundColor: 'rgba(242, 113, 33, 0.15)',
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  sachetTagDms: {
    backgroundColor: 'rgba(0, 180, 216, 0.2)',
  },
  sachetTagSparks: {
    backgroundColor: 'rgba(255, 183, 3, 0.2)',
  },
  sachetTagText: {
    color: '#F27121',
    fontSize: 9,
    fontWeight: '800',
  },
  sachetTagTextDms: {
    color: '#00B4D8',
    fontSize: 9,
    fontWeight: '800',
  },
  sachetTagTextSparks: {
    color: '#FFB703',
    fontSize: 9,
    fontWeight: '800',
  },
  sachetPrice: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
  },
  sachetTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
    minHeight: 34,
  },
  sachetDeliverableBox: {
    marginTop: 6,
    minHeight: 38,
  },
  sachetDeliverableHighlight: {
    color: '#9EABC0',
    fontSize: 11,
    lineHeight: 15,
  },
  buySachetBtn: {
    backgroundColor: '#242734',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    marginTop: 10,
  },
  buySachetBtnText: {
    color: '#E94057',
    fontSize: 11,
    fontWeight: '800',
  },

  // FULL-SCREEN MODAL STYLES
  fullScreenContainer: {
    flex: 1,
    backgroundColor: '#0E0F13',
  },
  fullScreenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  fullScreenBackBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  fullScreenBackText: {
    color: '#CACDD8',
    fontSize: 13,
    fontWeight: '700',
  },
  fullScreenHeaderTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  fullScreenScrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  fullScreenHeroCard: {
    backgroundColor: '#181A24',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1.5,
    borderColor: '#2B2F40',
    marginBottom: 20,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  heroValidityBadge: {
    backgroundColor: 'rgba(255, 183, 3, 0.15)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 183, 3, 0.35)',
  },
  heroValidityBadgeText: {
    color: '#FFB703',
    fontSize: 11,
    fontWeight: '800',
  },
  heroHighlightBanner: {
    backgroundColor: 'rgba(0, 230, 118, 0.08)',
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 118, 0.25)',
  },
  heroHighlightText: {
    color: '#D8DBE5',
    fontSize: 12,
    lineHeight: 16,
  },
  heroHighlightBold: {
    color: '#00E676',
    fontWeight: '800',
  },
  fullScreenTag: {
    backgroundColor: 'rgba(233, 64, 87, 0.18)',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 2,
  },
  fullScreenTagText: {
    color: '#E94057',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  fullScreenTitle: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  fullScreenSubtitle: {
    color: '#9EABC0',
    fontSize: 14,
    marginTop: 4,
    lineHeight: 20,
  },
  fullScreenPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 12,
  },
  fullScreenPrice: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '900',
  },
  fullScreenPriceSub: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },

  // 6 METRIC COUNTERS
  fullScreenSectionHeader: {
    marginBottom: 12,
  },
  fullScreenSectionTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800',
  },
  fullScreenSectionSubtitle: {
    color: '#8E94A5',
    fontSize: 12,
    marginTop: 2,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 20,
  },
  metricCard: {
    width: '48.5%',
    backgroundColor: '#161822',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#262A38',
  },
  metricCardMessages: {
    borderColor: 'rgba(0, 180, 216, 0.35)',
    backgroundColor: '#121C26',
  },
  metricCardChat: {
    borderColor: 'rgba(0, 230, 118, 0.4)',
    backgroundColor: '#0F2018',
  },
  metricValueChat: {
    color: '#00E676',
  },
  metricCardLikes: {
    borderColor: 'rgba(233, 64, 87, 0.35)',
    backgroundColor: '#20151C',
  },
  metricCardSparks: {
    borderColor: 'rgba(255, 183, 3, 0.35)',
    backgroundColor: '#221D13',
  },
  metricCardBoosts: {
    borderColor: 'rgba(157, 78, 221, 0.35)',
    backgroundColor: '#1B1424',
  },
  metricCardValidity: {
    borderColor: 'rgba(255, 183, 3, 0.4)',
    backgroundColor: '#201A12',
  },
  metricValueValidity: {
    color: '#FFB703',
  },
  metricIcon: {
    fontSize: 22,
    marginBottom: 6,
  },
  metricLabel: {
    color: '#8E94A5',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metricValue: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 4,
    minHeight: 38,
  },
  metricHint: {
    color: '#656A7B',
    fontSize: 10,
    marginTop: 4,
    lineHeight: 14,
  },

  // PERKS LIST
  fullPerksCard: {
    backgroundColor: '#161822',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#262A38',
    marginBottom: 16,
  },
  fullPerksTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
  },
  fullPerkItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.04)',
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleHighlight: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 230, 118, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMarkText: {
    color: '#4CAF50',
    fontSize: 12,
    fontWeight: '900',
  },
  checkMarkTextHighlight: {
    color: '#00E676',
    fontSize: 12,
    fontWeight: '900',
  },
  fullPerkItemText: {
    color: '#E0E3EE',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  fullPerkItemHighlight: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },

  // TRUST BADGES
  trustBadgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 20,
  },
  trustBadge: {
    flex: 1,
    backgroundColor: '#161822',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  trustBadgeIcon: {
    fontSize: 18,
    marginBottom: 4,
  },
  trustBadgeTitle: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  trustBadgeDesc: {
    color: '#8E94A5',
    fontSize: 9,
    textAlign: 'center',
    marginTop: 2,
  },

  // PAYMENT METHODS (PARALLEL SQUARE CARDS)
  methodSelectSection: {
    marginTop: 4,
    marginBottom: 12,
  },
  methodChoiceList: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  fullMethodCard: {
    flex: 1,
    minHeight: 155,
    backgroundColor: '#161822',
    borderWidth: 1.5,
    borderColor: '#262A38',
    borderRadius: 20,
    padding: 14,
    justifyContent: 'space-between',
    ...Platform.select({
      web: {
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
      },
      default: {
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 6,
      },
    }),
  },
  fullMethodCardActive: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    ...Platform.select({
      web: {
        boxShadow: '0 4px 16px rgba(16, 185, 129, 0.22)',
      },
      default: {
        elevation: 6,
        shadowColor: '#10B981',
        shadowOpacity: 0.35,
        shadowOffset: { width: 0, height: 3 },
        shadowRadius: 8,
      },
    }),
  },
  squareCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  squareIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareIconBoxActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  squareIcon: {
    fontSize: 20,
  },
  squareRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#4A5068',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  squareRadioActive: {
    borderColor: '#10B981',
    backgroundColor: '#10B981',
  },
  squareRadioCheck: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  squareCardMiddle: {
    marginTop: 8,
    marginBottom: 4,
  },
  squareCardTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  squareCardSub: {
    color: '#8E94A5',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 3,
    lineHeight: 15,
  },
  squareCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  squareCardPrice: {
    color: '#10B981',
    fontSize: 18,
    fontWeight: '900',
  },
  squareBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  squareBadgeActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  squareBadgeText: {
    color: '#A0A6B8',
    fontSize: 9,
    fontWeight: '700',
  },
  squareBadgeTextActive: {
    color: '#34D399',
  },
  ucbNoticeText: {
    color: '#8E94A5',
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    marginBottom: 10,
    paddingHorizontal: 8,
  },

  // STICKY BOTTOM BAR
  fixedBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#14161F',
    borderTopWidth: 1,
    borderTopColor: '#262A38',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
  },
  fixedPayBtn: {
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 5,
  },
  fixedPayBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  fixedSecurityNotice: {
    color: '#656A7B',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 6,
  },
  processingBarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#242734',
    borderRadius: 14,
    paddingVertical: 14,
  },
  processingBarText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },

  // RESTORE & LEGAL STYLES
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  restoreHeaderBtn: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    alignItems: 'center',
  },
  restoreHeaderBtnText: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '700',
  },
  mainRestoreBtn: {
    backgroundColor: '#161822',
    borderWidth: 1,
    borderColor: '#262A38',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 12,
  },
  mainRestoreBtnText: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  legalDisclosureBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    padding: 14,
    marginTop: 8,
    marginBottom: 24,
  },
  legalDisclosureHead: {
    color: '#A0A6B8',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  legalDisclosureBody: {
    color: '#6B7280',
    fontSize: 10,
    lineHeight: 14,
    marginBottom: 10,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  legalLinkText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  legalLinkSeparator: {
    color: '#4B5563',
    fontSize: 11,
  },
  checkoutLegalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    gap: 8,
  },
  checkoutLegalLink: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  checkoutLegalSep: {
    color: '#4B5563',
    fontSize: 11,
  },

  // ACTIVE PLAN CARD STYLES
  activePlanCard: {
    backgroundColor: '#161922',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#2D3244',
    marginBottom: 16,
  },
  activePlanHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  activePlanTagText: {
    color: '#8E94A5',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  activePlanTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  activePlanStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  activeStatusBadgeActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
    borderWidth: 1,
  },
  activeStatusBadgeFree: {
    backgroundColor: 'rgba(142, 148, 165, 0.15)',
    borderColor: 'rgba(142, 148, 165, 0.3)',
    borderWidth: 1,
  },
  activeStatusBadgeText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '800',
  },
  activeBalancesGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#1E2230',
    borderRadius: 14,
    paddingVertical: 12,
    marginVertical: 4,
  },
  balanceItem: {
    alignItems: 'center',
    flex: 1,
  },
  balanceIcon: {
    fontSize: 18,
    marginBottom: 2,
  },
  balanceCount: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
  },
  balanceLabel: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  balanceDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  activePlanFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  activePlanExpiryText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '600',
  },
  historyBtn: {
    backgroundColor: '#262B3C',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  historyBtnText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '700',
  },

  // TRANSACTION HISTORY STYLES
  emptyHistoryBox: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyHistoryTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  emptyHistorySubtitle: {
    color: '#8E94A5',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  historyItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#181B26',
    borderWidth: 1,
    borderColor: '#282D3F',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  historyItemTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  historyItemSub: {
    color: '#8E94A5',
    fontSize: 11,
    marginTop: 3,
  },
  historyItemAmount: {
    color: '#10B981',
    fontSize: 15,
    fontWeight: '800',
  },
  historyStatusBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  historyStatusText: {
    color: '#10B981',
    fontSize: 9,
    fontWeight: '800',
  },
  upiPendingCard: {
    backgroundColor: '#131622',
    borderWidth: 1,
    borderColor: '#2A3045',
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
  },
  upiPendingStatusPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 12,
  },
  upiPendingStatusText: {
    color: '#34D399',
    fontSize: 12,
    fontWeight: '700',
  },
  upiPendingAmount: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '900',
  },
  upiPendingPlan: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  upiPendingOrderId: {
    color: '#8E94A5',
    fontSize: 11,
    marginTop: 4,
    marginBottom: 14,
  },
  upiQrWrap: {
    backgroundColor: '#ffffff',
    padding: 10,
    borderRadius: 16,
    marginBottom: 8,
  },
  upiQrImage: {
    width: 170,
    height: 170,
  },
  upiQrHint: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 14,
  },
  upiMerchantBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1E2E',
    borderWidth: 1,
    borderColor: '#2E354B',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  upiMerchantLabel: {
    color: '#8E94A5',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  upiMerchantName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  upiMerchantVpa: {
    color: '#34D399',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  upiCopyBtn: {
    backgroundColor: 'rgba(255, 56, 92, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 56, 92, 0.45)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  upiCopyBtnText: {
    color: '#FF5A79',
    fontSize: 12,
    fontWeight: '700',
  },
  upiReopenBtn: {
    width: '100%',
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.45)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 14,
  },
  upiReopenBtnText: {
    color: '#34D399',
    fontSize: 14,
    fontWeight: '800',
  },
  upiUtrSection: {
    width: '100%',
    marginBottom: 12,
  },
  upiUtrLabel: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  upiUtrInput: {
    width: '100%',
    backgroundColor: '#0E111A',
    borderWidth: 1,
    borderColor: '#2E354B',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  upiUtrHint: {
    color: '#8E94A5',
    fontSize: 11,
    marginTop: 5,
  },
  upiChangeRailBtn: {
    paddingVertical: 6,
  },
  upiChangeRailText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '600',
  },
});
