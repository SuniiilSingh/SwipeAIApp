import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { FIREBASE_CONFIG } from '@/config/firebase';

const RNCWebView = WebView as any;

export interface FirebaseRecaptchaModalRef {
  sendCode: (phoneE164: string) => Promise<string>;
  verifyCode: (code: string) => Promise<string>;
  reset: () => void;
}

export interface FirebaseRecaptchaModalProps {
  onCodeSent?: (verificationId: string) => void;
  onError?: (err: Error) => void;
}

export const FirebaseRecaptchaModal = forwardRef<
  FirebaseRecaptchaModalRef,
  FirebaseRecaptchaModalProps
>((props, ref) => {
  const [isReady, setIsReady] = useState(false);
  const [challengeVisible, setChallengeVisible] = useState(false);
  const isReadyRef = useRef(false);
  const pendingPhoneRef = useRef<string | null>(null);
  const webViewRef = useRef<any>(null);
  const iframeRef = useRef<any>(null);

  const pendingSendResolver = useRef<{
    resolve: (id: string) => void;
    reject: (err: Error) => void;
  } | null>(null);

  const pendingVerifyResolver = useRef<{
    resolve: (token: string) => void;
    reject: (err: Error) => void;
  } | null>(null);

  const dispatchSend = (phoneE164: string) => {
    if (Platform.OS === 'web') {
      if (iframeRef.current && iframeRef.current.contentWindow) {
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({ type: 'SEND_CODE', phone: phoneE164 }),
          '*'
        );
      }
    } else {
      const js = `if (window.sendCode) { window.sendCode("${phoneE164}"); } true;`;
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(js);
      }
    }
  };

  const handleDataMessage = (data: any) => {
    if (!data || !data.type) return;

    if (data.type === 'READY') {
      setIsReady(true);
      isReadyRef.current = true;
      if (pendingPhoneRef.current) {
        const p = pendingPhoneRef.current;
        pendingPhoneRef.current = null;
        dispatchSend(p);
      }
      return;
    }

    if (data.type === 'SHOW_CHALLENGE') {
      setChallengeVisible(true);
      return;
    }

    if (data.type === 'HIDE_CHALLENGE') {
      setChallengeVisible(false);
      return;
    }

    if (data.type === 'CODE_SENT') {
      setChallengeVisible(false);
      if (pendingSendResolver.current) {
        pendingSendResolver.current.resolve(data.verificationId || 'SESSION_OK');
        pendingSendResolver.current = null;
      }
      props.onCodeSent?.(data.verificationId);
    } else if (data.type === 'VERIFIED') {
      setChallengeVisible(false);
      if (pendingVerifyResolver.current) {
        pendingVerifyResolver.current.resolve(data.idToken);
        pendingVerifyResolver.current = null;
      }
    } else if (data.type === 'ERROR') {
      setChallengeVisible(false);
      const err = new Error(data.message || 'Verification failed');
      if (pendingSendResolver.current) {
        pendingSendResolver.current.reject(err);
        pendingSendResolver.current = null;
      }
      if (pendingVerifyResolver.current) {
        pendingVerifyResolver.current.reject(err);
        pendingVerifyResolver.current = null;
      }
      props.onError?.(err);
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onWebMessage = (event: MessageEvent) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        handleDataMessage(data);
      } catch (e) {}
    };

    window.addEventListener('message', onWebMessage);
    return () => window.removeEventListener('message', onWebMessage);
  }, []);

  useImperativeHandle(ref, () => ({
    sendCode: (phoneE164: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        if (pendingSendResolver.current) {
          try {
            pendingSendResolver.current.reject(new Error('Cancelled by new request'));
          } catch (e) {}
          pendingSendResolver.current = null;
        }

        // 25 second safety timeout to allow user to solve Google challenge if shown
        const timeoutId = setTimeout(() => {
          if (pendingSendResolver.current) {
            console.warn('[RecaptchaModal] sendCode timed out after 25s');
            pendingSendResolver.current.reject(new Error('SMS dispatch timed out. Please try again.'));
            pendingSendResolver.current = null;
            setChallengeVisible(false);
          }
        }, 25000);

        pendingSendResolver.current = {
          resolve: (id: string) => {
            clearTimeout(timeoutId);
            setChallengeVisible(false);
            resolve(id);
          },
          reject: (err: Error) => {
            clearTimeout(timeoutId);
            setChallengeVisible(false);
            reject(err);
          },
        };

        if (isReadyRef.current) {
          dispatchSend(phoneE164);
        } else {
          pendingPhoneRef.current = phoneE164;
          setTimeout(() => {
            if (pendingPhoneRef.current) {
              const p = pendingPhoneRef.current;
              pendingPhoneRef.current = null;
              dispatchSend(p);
            }
          }, 800);
        }
      });
    },

    verifyCode: (code: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        pendingVerifyResolver.current = { resolve, reject };

        if (Platform.OS === 'web') {
          if (iframeRef.current && iframeRef.current.contentWindow) {
            iframeRef.current.contentWindow.postMessage(
              JSON.stringify({ type: 'VERIFY_CODE', code }),
              '*'
            );
          } else {
            reject(new Error('Web verification bridge not mounted'));
          }
        } else {
          const js = `if (window.verifyCode) { window.verifyCode("${code}"); } true;`;
          if (webViewRef.current) {
            webViewRef.current.injectJavaScript(js);
          } else {
            reject(new Error('Mobile verification bridge not mounted'));
          }
        }
      });
    },

    reset: () => {
      setChallengeVisible(false);
      if (pendingSendResolver.current) {
        try {
          pendingSendResolver.current.reject(new Error('Verification reset'));
        } catch (e) {}
        pendingSendResolver.current = null;
      }
      if (pendingVerifyResolver.current) {
        try {
          pendingVerifyResolver.current.reject(new Error('Verification reset'));
        } catch (e) {}
        pendingVerifyResolver.current = null;
      }
      if (Platform.OS === 'web') {
        if (iframeRef.current && iframeRef.current.contentWindow) {
          iframeRef.current.contentWindow.postMessage(JSON.stringify({ type: 'RESET' }), '*');
        }
      } else {
        if (webViewRef.current) {
          webViewRef.current.injectJavaScript(`if (window.resetVerifier) { window.resetVerifier(); } true;`);
        }
      }
    },
  }));

  const handleMessage = (event: any) => {
    try {
      const data =
        typeof event.nativeEvent.data === 'string'
          ? JSON.parse(event.nativeEvent.data)
          : event.nativeEvent.data;
      handleDataMessage(data);
    } catch (e: any) {
      console.warn('[RecaptchaModal] Parse message error:', e);
    }
  };

  const bridgeUrl = `https://blunderr.in/webview/recaptcha.html?apiKey=${encodeURIComponent(
    FIREBASE_CONFIG.apiKey
  )}&authDomain=${encodeURIComponent(FIREBASE_CONFIG.authDomain)}&projectId=${encodeURIComponent(
    FIREBASE_CONFIG.projectId
  )}`;

  return (
    <View
      style={[
        styles.baseContainer,
        challengeVisible ? styles.challengeActive : styles.challengeHidden,
      ]}
      pointerEvents={challengeVisible ? 'auto' : 'none'}>
      {challengeVisible && (
        <View style={styles.topBar}>
          <Text style={styles.topBarTitle}>Security Verification</Text>
          <TouchableOpacity
            onPress={() => {
              setChallengeVisible(false);
              if (pendingSendResolver.current) {
                pendingSendResolver.current.reject(new Error('Security check cancelled'));
                pendingSendResolver.current = null;
              }
            }}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.closeBtn}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}
      {Platform.OS === 'web' ? (
        // @ts-ignore
        <iframe
          ref={iframeRef}
          src={bridgeUrl}
          style={{ width: '100%', height: '100%', border: 'none', background: 'transparent' }}
        />
      ) : (
        <RNCWebView
          ref={webViewRef}
          source={{ uri: bridgeUrl }}
          onMessage={handleMessage}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          originWhitelist={['*']}
          mixedContentMode="always"
          style={styles.webView}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  baseContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  challengeHidden: {
    opacity: 0,
    zIndex: -1,
  },
  challengeActive: {
    opacity: 1,
    zIndex: 999999,
    backgroundColor: 'rgba(10, 12, 20, 0.92)',
  },
  topBar: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    zIndex: 1000000,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#161926',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2A3048',
  },
  topBarTitle: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  closeText: {
    color: '#94A3B8',
    fontSize: 16,
    fontWeight: '700',
  },
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
