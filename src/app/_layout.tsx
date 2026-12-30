import React, { useEffect } from 'react';
import {
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import * as ScreenCapture from 'expo-screen-capture';
import { usePreventScreenCapture } from 'expo-screen-capture';
import {
  ensureNotificationChannelsCreatedAsync,
  registerForPushNotificationsAsync,
  setupNotificationObserver,
} from '@/services/notifications';
import { CallProvider } from '@/context/call-context';
import { ThemeProvider, useAppTheme } from '@/context/theme-context';
import { FlexibleUpdateBanner } from '@/components/flexible-update-banner';
import { ensureLiveKitGlobals } from '@/utils/livekit-globals';

if (Platform.OS !== 'web') {
  ensureLiveKitGlobals();
}

function NativeScreenGuard() {
  usePreventScreenCapture();

  useEffect(() => {
    ScreenCapture.preventScreenCaptureAsync().catch(() => {});

    let captureSubscription: any = null;
    try {
      captureSubscription = ScreenCapture.addScreenshotListener(() => {
        Alert.alert(
          'Privacy Protection Active 🛡️',
          'Screenshots and screen recordings are strictly disabled across BlunderR to eliminate catfishing, protect verified profiles, and guarantee message privacy.'
        );
      });
    } catch (e) {}

    return () => {
      captureSubscription?.remove?.();
    };
  }, []);

  return null;
}

export const handleIosSoon = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert('BlunderR is launching soon on the Apple App Store! Stay tuned.');
  } else {
    Alert.alert('Launching Soon ', 'BlunderR is launching soon on the Apple App Store! Stay tuned.');
  }
};

export const handleDirectDownload = (url: string) => {
  Linking.openURL(url).catch(() => {});
};

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RootLayoutInner />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootLayoutInner() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { isDark, colors } = useAppTheme();
  const isDesktop = Platform.OS === 'web' && width > 960;

  useEffect(() => {
    // Hide native splash screen on Android/iOS once layout mounts
    if (Platform.OS !== 'web') {
      SplashScreen.hideAsync().catch(() => {});
      ensureNotificationChannelsCreatedAsync().catch(() => {});
      registerForPushNotificationsAsync().catch(() => {});
    }

    // Disable right-click inspect and DevTools shortcuts on Web
    let removeWebInspectBlock: (() => void) | null = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleContextMenu = (e: MouseEvent) => {
        e.preventDefault();
        return false;
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'F12') {
          e.preventDefault();
          return false;
        }
        if (e.ctrlKey && e.shiftKey && ['I', 'i', 'J', 'j', 'C', 'c', 'K', 'k'].includes(e.key)) {
          e.preventDefault();
          return false;
        }
        if (e.metaKey && e.altKey && ['I', 'i', 'J', 'j', 'C', 'c', 'U', 'u'].includes(e.key)) {
          e.preventDefault();
          return false;
        }
        if ((e.ctrlKey || e.metaKey) && (e.key === 'U' || e.key === 'u' || e.key === 'S' || e.key === 's')) {
          e.preventDefault();
          return false;
        }
      };

      window.addEventListener('contextmenu', handleContextMenu);
      window.addEventListener('keydown', handleKeyDown);

      const styleTag = document.createElement('style');
      styleTag.id = 'blunderr-web-fixes';
      styleTag.innerHTML = `
        input, textarea, [contenteditable="true"], [tabindex] {
          outline: none !important;
          outline-style: none !important;
          -webkit-tap-highlight-color: transparent !important;
        }
        input:focus, input:focus-visible, textarea:focus, textarea:focus-visible {
          outline: none !important;
          outline-style: none !important;
          box-shadow: none !important;
        }
      `;
      document.head.appendChild(styleTag);

      removeWebInspectBlock = () => {
        window.removeEventListener('contextmenu', handleContextMenu);
        window.removeEventListener('keydown', handleKeyDown);
        styleTag.remove();
      };
    }

    const cleanupNotifications = setupNotificationObserver(router);

    return () => {
      cleanupNotifications?.();
      removeWebInspectBlock?.();
    };
  }, [router]);

  return (
    <>
      <Head>
        <title>BlunderR – High-Intent Dating Web App | 100% 3D Verified &amp; Vedic Synastry</title>
        <meta name="description" content="Experience high-intent dating on BlunderR Instant Web App. 100% 3D Biometric Liveness Verification, Zero Catfishing, Vedic Kundali synastry match scores, and 72-hour real date commitments." />
        <meta name="keywords" content="BlunderR, dating web app, high intent dating India, 3D verified dating, Vedic Kundali dating, Bangalore dating, Delhi dating, Mumbai dating, verified singles" />
        <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
        <link rel="canonical" href="https://blunderr.in/webview/" />
        <meta property="og:locale" content="en_IN" />
        <meta property="og:type" content="website" />
        <meta property="og:title" content="BlunderR – High-Intent Dating Web App" />
        <meta property="og:description" content="Zero Bots. Zero Catfishing. 100% 3D Biometric Verified singles with Vedic Kundali synastry &amp; 72-Hour Real Date commitments." />
        <meta property="og:url" content="https://blunderr.in/webview/" />
        <meta property="og:site_name" content="BlunderR" />
        <meta property="og:image" content="https://blunderr.in/images/hero-profile.jpg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="BlunderR – High-Intent Dating Web App" />
        <meta name="twitter:description" content="Zero Bots. Zero Catfishing. 100% 3D Biometric Verified profiles with 72-Hour Real Date rule." />
        <meta name="twitter:image" content="https://blunderr.in/images/hero-profile.jpg" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebApplication',
              name: 'BlunderR Web App',
              url: 'https://blunderr.in/webview/',
              applicationCategory: 'LifestyleApplication',
              operatingSystem: 'All Web Browsers, iOS, Android',
              description:
                "BlunderR is India's premier high-intent dating web app featuring 100% 3D biometric liveness verification, zero catfishing, Vedic Kundali synastry match scores, and 72-hour real date commitments.",
              offers: {
                '@type': 'Offer',
                price: '0',
                priceCurrency: 'INR',
              },
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: '4.9',
                ratingCount: '1284',
              },
            }),
          }}
        />
      </Head>
      {Platform.OS !== 'web' && <NativeScreenGuard />}
      <CallProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        
        {isDesktop ? (
          /* ========================================================
             DESKTOP WORLD-CLASS WEB EXPERIENCE
             ======================================================== */
          <View style={webStyles.desktopWrapper}>
            {/* Ambient Background Glows */}
            <View style={webStyles.glowOrb1} />
            <View style={webStyles.glowOrb2} />

            {/* Left Column: Brand & Marketing Overview */}
            <View style={webStyles.desktopLeftPane}>
              <TouchableOpacity
                onPress={() => Linking.openURL('https://blunderr.in')}
                activeOpacity={0.8}
                style={{ alignSelf: 'flex-start', marginBottom: 20 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={webStyles.desktopBrandText}>BLUNDER</Text>
                  <Text style={webStyles.desktopAccentR}>R</Text>
                </View>
              </TouchableOpacity>

              <View style={webStyles.livePill}>
                <View style={webStyles.liveDot} />
                <Text style={webStyles.livePillText}>WEB VIEW LIVE • ZERO CATFISH</Text>
              </View>

              <Text style={webStyles.desktopHeading}>
                Meet On Your{'\n'}True Wavelength.
              </Text>

              <Text style={webStyles.desktopSub}>
                India’s premier connection network with 3D Biometric Liveness Verification, Micro-Community Circles, and Vedic Cosmic Kundali.
              </Text>

              <View style={webStyles.featureCardStack}>
                <View style={webStyles.featureMiniCard}>
                  <Text style={webStyles.featureIcon}>🛡️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={webStyles.featureTitle}>3D Biometric Liveness</Text>
                    <Text style={webStyles.featureDesc}>Zero bots, zero deepfakes, 100% genuine verified humans.</Text>
                  </View>
                </View>

                <View style={webStyles.featureMiniCard}>
                  <Text style={webStyles.featureIcon}>🏙️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={webStyles.featureTitle}>Neighborhood Circles</Text>
                    <Text style={webStyles.featureDesc}>Match inside tech hubs, creatives & coffee tribes.</Text>
                  </View>
                </View>

                <View style={webStyles.featureMiniCard}>
                  <Text style={webStyles.featureIcon}>☕</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={webStyles.featureTitle}>15s Virtual Chai Calls</Text>
                    <Text style={webStyles.featureDesc}>Encrypted voice dates before sharing personal phone numbers.</Text>
                  </View>
                </View>
              </View>

              {/* Download Buttons Group */}
              <Text style={webStyles.downloadLabel}>Get the Official Mobile App:</Text>
              <View style={webStyles.desktopBtnRow}>
                <TouchableOpacity
                  onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=com.blunderr.dating')}
                  style={webStyles.desktopApkBtn}
                  activeOpacity={0.85}>
                  <Text style={webStyles.desktopApkBtnText}>⚡ Google Play</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleIosSoon}
                  style={webStyles.desktopIosBtn}
                  activeOpacity={0.85}>
                  <Text style={webStyles.desktopIosBtnText}> iOS (Soon)</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => Linking.openURL('https://blunderr.in')}
                style={{ marginTop: 20 }}>
                <Text style={webStyles.backLinkText}>← Back to Official Website</Text>
              </TouchableOpacity>

              {/* Discreet Bottom Footer Legal Row */}
              <View style={webStyles.desktopFooterLinks}>
                <TouchableOpacity onPress={() => Linking.openURL('https://blunderr.in/safety')}>
                  <Text style={webStyles.desktopFooterLinkText}>Safety</Text>
                </TouchableOpacity>
                <Text style={webStyles.desktopFooterDot}>•</Text>
                <TouchableOpacity onPress={() => Linking.openURL('https://blunderr.in/privacy')}>
                  <Text style={webStyles.desktopFooterLinkText}>Privacy</Text>
                </TouchableOpacity>
                <Text style={webStyles.desktopFooterDot}>•</Text>
                <TouchableOpacity onPress={() => Linking.openURL('mailto:support@blunderr.in')}>
                  <Text style={webStyles.desktopFooterLinkText}>Contact</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Right Column: Sleek Phone Mockup Device */}
            <View style={webStyles.desktopRightPane}>
              <View style={webStyles.phoneShell}>
                <View style={[webStyles.phoneScreen, { backgroundColor: colors.background }]}>
                  <Stack
                    initialRouteName="index"
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: colors.background },
                      animation: 'slide_from_right',
                    }}>
                    <Stack.Screen name="index" options={{ headerShown: false }} />
                    <Stack.Screen name="auth/index" options={{ headerShown: false }} />
                    <Stack.Screen name="auth/onboarding-decks" options={{ headerShown: false }} />
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                    <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
                    <Stack.Screen name="matches/icebreaker" options={{ headerShown: false }} />
                    <Stack.Screen name="safe-date/index" options={{ headerShown: false }} />
                    <Stack.Screen name="notifications/index" options={{ headerShown: false }} />
                  </Stack>
                </View>
              </View>
            </View>
          </View>
        ) : (
          /* ========================================================
             MOBILE NATIVE / MOBILE WEB RESPONSIVE EXPERIENCE
             ======================================================== */
          <View style={[webStyles.mobileWrapper, { backgroundColor: colors.background }]}>
            {Platform.OS === 'web' && (
              <View style={webStyles.mobileWebHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={webStyles.mobileWebTitle}>⚡ BLUNDER</Text>
                  <Text style={[webStyles.mobileWebTitle, webStyles.flippedR]}>R</Text>
                  <Text style={webStyles.mobileWebTitle}> Web View</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=com.blunderr.dating')}
                    style={webStyles.miniHeaderBtnApk}
                    activeOpacity={0.8}>
                    <Text style={webStyles.miniHeaderBtnText}>⚡ Google Play</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleIosSoon}
                    style={webStyles.miniHeaderBtnIos}
                    activeOpacity={0.8}>
                    <Text style={webStyles.miniHeaderBtnText}> iOS (Soon)</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            <View style={[webStyles.mobileAppContainer, { backgroundColor: colors.background }]}>
              <Stack
                initialRouteName="index"
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.background },
                  animation: 'slide_from_right',
                }}>
                <Stack.Screen name="index" options={{ headerShown: false }} />
                <Stack.Screen name="auth/index" options={{ headerShown: false }} />
                <Stack.Screen name="auth/onboarding-decks" options={{ headerShown: false }} />
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
                <Stack.Screen name="matches/icebreaker" options={{ headerShown: false }} />
                <Stack.Screen name="safe-date/index" options={{ headerShown: false }} />
                <Stack.Screen name="notifications/index" options={{ headerShown: false }} />
              </Stack>
            </View>
          </View>
        )}
        <FlexibleUpdateBanner />
      </CallProvider>
    </>
  );
}

const webStyles: Record<string, any> = StyleSheet.create({
  // Desktop Studio Layout
  desktopWrapper: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#06070B',
    height: '100%',
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  glowOrb1: {
    position: 'absolute',
    top: -120,
    left: '10%',
    width: 500,
    height: 500,
    borderRadius: 250,
    backgroundColor: 'rgba(255, 56, 92, 0.12)',
    // @ts-ignore
    filter: 'blur(100px)',
  },
  glowOrb2: {
    position: 'absolute',
    bottom: -150,
    right: '25%',
    width: 600,
    height: 600,
    borderRadius: 300,
    backgroundColor: 'rgba(139, 92, 246, 0.09)',
    // @ts-ignore
    filter: 'blur(120px)',
  },
  desktopLeftPane: {
    width: 480,
    paddingHorizontal: 40,
    paddingVertical: 30,
    justifyContent: 'center',
    zIndex: 10,
  },
  desktopBrandText: {
    fontSize: 32,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#FF385C',
    letterSpacing: -0.5,
  },
  desktopAccentR: {
    color: '#FF385C',
    fontSize: 34,
    fontWeight: '900',
    transform: [{ scaleX: -1 }],
    // @ts-ignore
    display: Platform.OS === 'web' ? 'inline-block' : undefined,
    marginLeft: 2,
  },
  flippedR: {
    color: '#FF385C',
    transform: [{ scaleX: -1 }],
    // @ts-ignore
    display: Platform.OS === 'web' ? 'inline-block' : undefined,
    marginLeft: 1,
    fontWeight: '900',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    alignSelf: 'flex-start',
    marginBottom: 16,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  livePillText: {
    color: '#6EE7B7',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  desktopHeading: {
    fontSize: 40,
    fontWeight: '900',
    color: '#FFF',
    lineHeight: 46,
    letterSpacing: -0.8,
    marginBottom: 14,
  },
  desktopSub: {
    fontSize: 15,
    color: '#94A3B8',
    lineHeight: 23,
    marginBottom: 24,
  },
  featureCardStack: {
    gap: 12,
    marginBottom: 28,
  },
  featureMiniCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(20, 23, 36, 0.75)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    padding: 12,
    borderRadius: 16,
  },
  featureIcon: {
    fontSize: 22,
  },
  featureTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 2,
  },
  featureDesc: {
    fontSize: 11,
    color: '#8E94A5',
    lineHeight: 15,
  },
  downloadLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#CBD5E1',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  desktopBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  desktopApkBtn: {
    flex: 1,
    backgroundColor: '#FF385C',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopApkBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
  },
  desktopIosBtn: {
    flex: 1,
    backgroundColor: '#181C2C',
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopIosBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
  },
  backLinkText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  desktopFooterLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  desktopFooterLinkText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  desktopFooterDot: {
    color: '#334155',
    fontSize: 11,
  },

  // Desktop Phone Shell
  desktopRightPane: {
    paddingVertical: 20,
    paddingHorizontal: 30,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  phoneShell: {
    width: 420,
    height: 840,
    maxHeight: '94vh' as any,
    backgroundColor: '#000',
    borderRadius: 50,
    borderWidth: 4,
    borderColor: '#26293B',
    padding: 3,
    // @ts-ignore
    boxShadow: '0 30px 80px rgba(0, 0, 0, 0.85), 0 0 40px rgba(255, 56, 92, 0.25)',
    overflow: 'hidden',
  },
  phoneScreen: {
    flex: 1,
    borderRadius: 44,
    overflow: 'hidden',
    backgroundColor: '#0E0F13',
  },

  // Mobile Web Experience (< 960px)
  mobileWrapper: {
    flex: 1,
    backgroundColor: '#08080E',
    width: '100%',
    height: '100%',
  },
  mobileWebHeader: {
    backgroundColor: '#12141F',
    borderBottomWidth: 1,
    borderBottomColor: '#1E212E',
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 999,
  },
  mobileWebTitle: {
    color: '#F1F5F9',
    fontWeight: '800',
    fontSize: 12,
  },
  miniHeaderBtnApk: {
    backgroundColor: '#FF385C',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  miniHeaderBtnIos: {
    backgroundColor: '#181C2C',
    borderColor: 'rgba(255,255,255,0.3)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  miniHeaderBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 11,
  },
  mobileAppContainer: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#0E0F13',
  },
});
