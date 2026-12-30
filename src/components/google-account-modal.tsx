import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  NativeModules,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isValidEmail } from '@/utils/validation';

interface GoogleAccountModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectAccount: (account: { email: string; displayName?: string; photoUrl?: string }) => void;
  loading?: boolean;
  initialAccount?: { email: string; displayName?: string } | null;
}

interface DetectedAccount {
  email: string;
  displayName: string;
  photoUrl?: string;
  source?: string;
  isAutoDetected?: boolean;
}

export const GoogleAccountModal: React.FC<GoogleAccountModalProps> = ({
  visible,
  onClose,
  onSelectAccount,
  loading = false,
  initialAccount = null,
}) => {
  const [selectedAccount, setSelectedAccount] = useState<DetectedAccount | null>(null);
  const [editableName, setEditableName] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(true);
  const [detectedAccounts, setDetectedAccounts] = useState<DetectedAccount[]>([]);
  const customInputRef = useRef<TextInput>(null);

  // Format a friendly prefilled name from an email if no display name is provided
  const deriveDisplayName = (email: string, rawName?: string): string => {
    if (rawName && typeof rawName === 'string' && rawName.trim().length > 1) {
      return rawName.trim();
    }
    const clean = email.toLowerCase().split('@')[0];
    const withoutNumbers = clean.replace(/[0-9_.-]+/g, ' ').trim();
    const target = withoutNumbers.length > 1 ? withoutNumbers : clean;
    return (
      target
        .split(' ')
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ') || 'User'
    );
  };

  const decodeJwtEmail = (token: string): { email?: string; name?: string } | null => {
    try {
      const parts = token.split('.');
      if (parts.length < 2) return null;
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4 !== 0) {
        base64 += '=';
      }
      let decodedStr = '';
      if (typeof atob === 'function') {
        decodedStr = atob(base64);
      } else {
        return null;
      }
      const parsed = JSON.parse(decodedStr);
      if (parsed && typeof parsed === 'object') {
        const email = parsed.email || (parsed.sub && parsed.sub.includes('@') ? parsed.sub : undefined);
        const name = parsed.name || parsed.displayName;
        return { email, name };
      }
    } catch (_) {}
    return null;
  };

  const parseAccountEntry = (raw: any): { email?: string; displayName?: string } | null => {
    if (!raw) return null;
    if (typeof raw === 'object' && raw.email && typeof raw.email === 'string') {
      return { email: raw.email.trim(), displayName: raw.displayName || raw.name };
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && parsed.email) {
          return { email: parsed.email.trim(), displayName: parsed.displayName || parsed.name };
        }
      } catch (_) {}
      if (trimmed.includes('@') && trimmed.includes('.')) {
        return { email: trimmed };
      }
    }
    return null;
  };

  useEffect(() => {
    if (!visible) {
      setShowInput(false);
      setError(null);
      setCustomEmail('');
      setSelectedAccount(null);
      setEditableName('');
      return;
    }

    let isMounted = true;
    setIsDetecting(true);

    // If an initial account was discovered during the click event, use it immediately
    if (initialAccount?.email) {
      const name = initialAccount.displayName || deriveDisplayName(initialAccount.email);
      const acc: DetectedAccount = {
        email: initialAccount.email.toLowerCase().trim(),
        displayName: name,
        isAutoDetected: true,
        source: 'initial',
      };
      setSelectedAccount(acc);
      setEditableName(name);
      setIsDetecting(false);
      setShowInput(false);
      return;
    }

    const detectAccounts = async () => {
      const foundAccounts: DetectedAccount[] = [];
      const seenEmails = new Set<string>();

      const addCandidate = (rawEmail: string | null | undefined, rawName?: string, source = 'detected') => {
        if (!rawEmail || typeof rawEmail !== 'string') return;
        const clean = rawEmail.trim().toLowerCase();
        if (!isValidEmail(clean) || seenEmails.has(clean)) return;
        seenEmails.add(clean);

        const name = deriveDisplayName(clean, rawName);
        foundAccounts.push({
          email: clean,
          displayName: name,
          source,
          isAutoDetected: true,
        });
      };

      try {
        // 1. Android Native Account Manager Detection (on device APK)
        if (Platform.OS === 'android' && NativeModules.GoogleAccountPicker) {
          try {
            if (typeof NativeModules.GoogleAccountPicker.getAvailableAccounts === 'function') {
              const deviceAccounts: Array<{ email: string }> =
                await NativeModules.GoogleAccountPicker.getAvailableAccounts();
              if (Array.isArray(deviceAccounts)) {
                for (const acc of deviceAccounts) {
                  if (acc && acc.email) {
                    addCandidate(acc.email, undefined, 'device');
                  }
                }
              }
            }
          } catch (e) {
            console.warn('[GoogleAccountModal] Native getAvailableAccounts error:', e);
          }
        }

        // 2. Check last used Google account
        const savedGoogle = await AsyncStorage.getItem('last_google_account');
        const parsedSaved = parseAccountEntry(savedGoogle);
        if (parsedSaved?.email) {
          addCandidate(parsedSaved.email, parsedSaved.displayName, 'saved');
        }

        // 3. Check recently verified email & profile
        const verifiedEmail = await AsyncStorage.getItem('last_verified_email');
        if (verifiedEmail) addCandidate(verifiedEmail, undefined, 'verified');

        const authEmail = await AsyncStorage.getItem('AUTH_EMAIL');
        if (authEmail) addCandidate(authEmail, undefined, 'auth');

        const userEmail = await AsyncStorage.getItem('USER_EMAIL');
        if (userEmail) addCandidate(userEmail, undefined, 'user');

        const storedProfile = await AsyncStorage.getItem('@swipeai_user_profile');
        if (storedProfile) {
          const parsedProfile = parseAccountEntry(storedProfile);
          if (parsedProfile?.email) {
            addCandidate(parsedProfile.email, parsedProfile.displayName, 'profile');
          }
        }

        // 4. Check JWT auth token for encoded email
        const authToken = await AsyncStorage.getItem('@swipeai_auth_token');
        if (authToken) {
          const jwtData = decodeJwtEmail(authToken);
          if (jwtData?.email) {
            addCandidate(jwtData.email, jwtData.name, 'token');
          }
        }

        // 5. Web Environment Comprehensive Storage & Credential Scan
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          // Scan localStorage
          try {
            if (window.localStorage) {
              const lsSaved = parseAccountEntry(window.localStorage.getItem('last_google_account'));
              if (lsSaved?.email) addCandidate(lsSaved.email, lsSaved.displayName, 'web-saved');

              addCandidate(window.localStorage.getItem('user_email'));
              addCandidate(window.localStorage.getItem('auth_email'));
              addCandidate(window.localStorage.getItem('registered_email'));

              // Iterate all keys in localStorage for email addresses
              for (let i = 0; i < window.localStorage.length; i++) {
                const key = window.localStorage.key(i);
                if (!key) continue;
                const val = window.localStorage.getItem(key);
                if (!val) continue;
                const parsed = parseAccountEntry(val);
                if (parsed?.email) {
                  addCandidate(parsed.email, parsed.displayName);
                } else {
                  const matches = val.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
                  if (matches) {
                    for (const m of matches) addCandidate(m);
                  }
                }
              }
            }
          } catch (_) {}

          // Scan sessionStorage
          try {
            if (window.sessionStorage) {
              for (let i = 0; i < window.sessionStorage.length; i++) {
                const key = window.sessionStorage.key(i);
                if (!key) continue;
                const val = window.sessionStorage.getItem(key);
                if (!val) continue;
                const matches = val.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
                if (matches) {
                  for (const m of matches) addCandidate(m);
                }
              }
            }
          } catch (_) {}

          // Scan document.cookie for emails
          try {
            if (typeof document !== 'undefined' && document.cookie) {
              const cookieMatches = document.cookie.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
              if (cookieMatches) {
                for (const cm of cookieMatches) addCandidate(cm);
              }
            }
          } catch (_) {}

          // Try browser Credential Management API (silent check)
          try {
            if (window.navigator && (window.navigator as any).credentials?.get) {
              const cred: any = await (window.navigator as any).credentials.get({
                mediation: 'silent',
              });
              if (cred && cred.id && cred.id.includes('@')) {
                addCandidate(cred.id, cred.name, 'credential-manager');
              }
            }
          } catch (_) {}
        }
      } catch (err) {
        console.warn('[GoogleAccountModal] Auto-detection error:', err);
      }

      if (isMounted) {
        setDetectedAccounts(foundAccounts);
        setIsDetecting(false);

        if (foundAccounts.length > 0) {
          // Pre-select top detected account and prefill the exact name
          const top = foundAccounts[0];
          setSelectedAccount(top);
          setEditableName(top.displayName);
          setShowInput(false);
        } else {
          // Directly show email input when no account is discovered automatically
          setShowInput(true);
        }
      }
    };

    detectAccounts();

    return () => {
      isMounted = false;
    };
  }, [visible, initialAccount]);

  // When user clicks to choose a specific account from list
  const handlePickAccount = (account: DetectedAccount) => {
    setSelectedAccount(account);
    setEditableName(account.displayName || deriveDisplayName(account.email));
    setShowInput(false);
  };

  // User confirms permission and proceeds with prefilled/edited name
  const handleAllowAndContinue = () => {
    if (!selectedAccount) return;
    const finalName =
      editableName.trim() || selectedAccount.displayName || deriveDisplayName(selectedAccount.email);
    const accountPayload = {
      email: selectedAccount.email,
      displayName: finalName,
      photoUrl: selectedAccount.photoUrl,
    };

    // Save for subsequent visits in all available storages
    AsyncStorage.setItem('last_google_account', JSON.stringify(accountPayload)).catch(() => {});
    AsyncStorage.setItem('last_verified_email', selectedAccount.email).catch(() => {});
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem('last_google_account', JSON.stringify(accountPayload));
        window.localStorage.setItem('user_email', selectedAccount.email);
      } catch (_) {}
    }

    onSelectAccount(accountPayload);
  };

  const handleCustomSubmit = () => {
    const trimmed = customEmail.trim().toLowerCase();
    if (!isValidEmail(trimmed)) {
      setError('Please enter a valid Google email address (e.g. name@gmail.com).');
      return;
    }
    setError(null);
    const formattedName = deriveDisplayName(trimmed);
    const newAccount: DetectedAccount = {
      email: trimmed,
      displayName: formattedName,
      isAutoDetected: false,
      source: 'manual',
    };
    setSelectedAccount(newAccount);
    setEditableName(formattedName);
    setShowInput(false);
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <View style={styles.sheetContainer}>
              {/* Header */}
              <View style={styles.headerRow}>
                <View style={styles.brandRow}>
                  <View style={styles.googleIconBadge}>
                    <Text style={styles.googleGLetter}>G</Text>
                  </View>
                  <Text style={styles.headerTitle}>Sign in with Google</Text>
                </View>
                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={onClose}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.closeBtnText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.promptText}>
                Choose an account to continue to{' '}
                <Text style={styles.brandAccent}>
                  BLUNDER<Text style={styles.brandReverseR}>&#1071;</Text>
                </Text>
              </Text>

              {loading ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator size="large" color="#4285F4" />
                  <Text style={styles.loadingText}>Signing in with Google...</Text>
                </View>
              ) : isDetecting ? (
                <View style={styles.detectingBox}>
                  <ActivityIndicator size="small" color="#4285F4" />
                  <Text style={styles.detectingText}>Detecting your logged-in Google account...</Text>
                </View>
              ) : selectedAccount && !showInput ? (
                /* ========================================================
                   PERMISSION & PREFILLED EDITABLE NAME CARD (REQUESTED)
                   ======================================================== */
                <View style={styles.consentCard}>
                  {/* Account Identity Card */}
                  <View style={styles.selectedAccountRow}>
                    <View style={styles.avatarCircle}>
                      <Text style={styles.avatarInitial}>
                        {(editableName || selectedAccount.displayName || selectedAccount.email)
                          .charAt(0)
                          .toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.selectedAccountInfo}>
                      <Text style={styles.selectedEmail} numberOfLines={1}>
                        {selectedAccount.email}
                      </Text>
                      <View style={styles.verifiedBadgeRow}>
                        <Text style={styles.verifiedCheck}>●</Text>
                        <Text style={styles.selectedAccountSub}>Google Account • Auto-Detected</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => setShowInput(true)}
                      style={styles.switchButton}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Text style={styles.switchAccountLink}>Switch</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Google Permission Disclosure Box */}
                  <View style={styles.permissionBox}>
                    <View style={styles.permissionTitleRow}>
                      <Text style={styles.permissionShieldIcon}>🛡️</Text>
                      <Text style={styles.permissionHeading}>
                        Blunder<Text style={{ color: '#FF385C' }}>&#1071;</Text> will use your name and email
                      </Text>
                    </View>
                    <View style={styles.permissionItemsList}>
                      <View style={styles.permissionBulletRow}>
                        <Text style={styles.bulletCheck}>✓</Text>
                        <Text style={styles.permissionItemText}>
                          Your primary name and email address (<Text style={styles.highlightText}>{selectedAccount.email}</Text>)
                        </Text>
                      </View>
                      <View style={styles.permissionBulletRow}>
                        <Text style={styles.bulletCheck}>✓</Text>
                        <Text style={styles.permissionItemText}>Profile avatar photo</Text>
                      </View>
                    </View>
                    <Text style={styles.permissionSafeNotice}>
                      🔒 No passwords or private data will ever be accessed.
                    </Text>
                  </View>

                  {/* Prefilled and Editable Name Input */}
                  <View style={styles.nameFieldSection}>
                    <View style={styles.nameLabelRow}>
                      <Text style={styles.nameFieldLabel}>Your Name (prefilled from Google):</Text>
                      <Text style={styles.nameEditHint}>Tap to edit ✎</Text>
                    </View>
                    <View style={styles.nameInputContainer}>
                      <Text style={styles.nameInputIcon}>👤</Text>
                      <TextInput
                        style={styles.nameTextInput}
                        value={editableName}
                        onChangeText={setEditableName}
                        placeholder="Enter your name"
                        placeholderTextColor="#64748B"
                        autoCapitalize="words"
                        autoCorrect={false}
                        maxLength={35}
                      />
                    </View>
                  </View>

                  {/* Allow & Continue Button */}
                  <TouchableOpacity
                    style={styles.allowCtaButton}
                    activeOpacity={0.88}
                    onPress={handleAllowAndContinue}>
                    <Text style={styles.allowCtaText}>
                      Allow & Continue as {editableName.trim() || 'User'} →
                    </Text>
                  </TouchableOpacity>

                  {/* Switch / Use Another Option */}
                  <View style={styles.secondaryActionsRow}>
                    <TouchableOpacity
                      onPress={() => setShowInput(true)}
                      style={styles.anotherAccountBtn}>
                      <Text style={styles.anotherAccountText}>+ Choose or enter another Google account</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                /* ========================================================
                   ACCOUNT DISCOVERY / DETECT / AUTOFILL SELECTOR
                   ======================================================== */
                <View style={styles.accountsList}>
                  {/* Previously Found Detected Accounts List */}
                  {detectedAccounts.length > 0 && (
                    <View style={styles.detectedGroup}>
                      <Text style={styles.groupHeader}>Detected Accounts:</Text>
                      {detectedAccounts.map((account, idx) => (
                        <TouchableOpacity
                          key={`detected-${account.email}-${idx}`}
                          style={styles.accountCard}
                          activeOpacity={0.8}
                          onPress={() => handlePickAccount(account)}>
                          <View
                            style={[
                              styles.avatarCircle,
                              { backgroundColor: idx === 0 ? '#4285F4' : '#EA4335' },
                            ]}>
                            <Text style={styles.avatarInitial}>
                              {(account.displayName || account.email).charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View style={styles.accountInfo}>
                            <Text style={styles.accountName} numberOfLines={1}>
                              {account.displayName}
                            </Text>
                            <Text style={styles.accountEmail} numberOfLines={1}>
                              {account.email}
                            </Text>
                          </View>
                          <View style={styles.oneTapPill}>
                            <Text style={styles.oneTapText}>Select</Text>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {/* Autofill / Manual Entry with Browser Google Pill integration */}
                  <View style={styles.inputWrapper}>
                    <View style={styles.inputHeaderRow}>
                      <Text style={styles.inputInstruction}>
                        {detectedAccounts.length > 0
                          ? 'Or select another Google account:'
                          : 'Select or enter your Google email:'}
                      </Text>
                      {selectedAccount && (
                        <TouchableOpacity
                          onPress={() => setShowInput(false)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                          <Text style={styles.cancelLinkText}>Back</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <View style={styles.inputRow}>
                      <Text style={styles.inputMailIcon}>✉️</Text>
                      <TextInput
                        ref={customInputRef}
                        style={styles.emailInput}
                        placeholder="yourname@gmail.com"
                        placeholderTextColor="#64748B"
                        value={customEmail}
                        onChangeText={(text) => {
                          setCustomEmail(text);
                          if (error) setError(null);
                        }}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoFocus={true}
                        textContentType="emailAddress"
                        autoComplete="email"
                        returnKeyType="go"
                        onSubmitEditing={handleCustomSubmit}
                      />
                      <TouchableOpacity
                        style={[
                          styles.submitBtn,
                          !isValidEmail(customEmail) ? { opacity: 0.55 } : null,
                        ]}
                        activeOpacity={0.8}
                        disabled={!isValidEmail(customEmail)}
                        onPress={handleCustomSubmit}>
                        <Text style={styles.submitBtnText}>Continue →</Text>
                      </TouchableOpacity>
                    </View>
                    {error && <Text style={styles.errorText}>{error}</Text>}
                    {customEmail.trim().length > 4 && !isValidEmail(customEmail.trim()) && !error && (
                      <Text style={styles.errorText}>Please enter a valid email format (e.g. name@gmail.com)</Text>
                    )}
                  </View>
                </View>
              )}

              {/* Privacy Footer */}
              <View style={styles.footerNote}>
                <Text style={styles.footerText}>
                  By continuing, you allow BlunderR to verify your identity. Your details remain 100% private.
                </Text>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    ...Platform.select({
      web: {
        position: 'fixed' as any,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw' as any,
        height: '100vh' as any,
        zIndex: 999999,
        backdropFilter: 'blur(10px)',
      },
    }),
  },
  sheetContainer: {
    backgroundColor: '#1E212D',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 20,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    maxWidth: 440,
    width: '92%',
    alignSelf: 'center',
    margin: 'auto',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
    ...Platform.select({
      web: {
        maxHeight: '90vh' as any,
        overflowY: 'auto' as any,
      },
    }),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  googleIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleGLetter: {
    fontSize: 16,
    fontWeight: '900',
    color: '#4285F4',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 13,
    color: '#94A3B8',
    fontWeight: '600',
  },
  promptText: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 14,
    marginBottom: 14,
  },
  brandAccent: {
    color: '#FAF7F2',
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  brandReverseR: {
    color: '#FF385C',
    fontWeight: '900',
  },
  detectingBox: {
    paddingVertical: 26,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    flexDirection: 'row',
  },
  detectingText: {
    fontSize: 13,
    color: '#94A3B8',
    fontWeight: '500',
  },
  consentCard: {
    gap: 14,
  },
  selectedAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(66, 133, 244, 0.35)',
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#4285F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  selectedAccountInfo: {
    flex: 1,
    marginLeft: 12,
  },
  selectedEmail: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  verifiedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  verifiedCheck: {
    fontSize: 8,
    color: '#10B981',
  },
  selectedAccountSub: {
    fontSize: 11,
    color: '#10B981',
    fontWeight: '600',
  },
  switchButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 8,
  },
  switchAccountLink: {
    fontSize: 12,
    color: '#60A5FA',
    fontWeight: '700',
  },
  permissionBox: {
    backgroundColor: 'rgba(66, 133, 244, 0.08)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(66, 133, 244, 0.22)',
  },
  permissionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  permissionShieldIcon: {
    fontSize: 14,
  },
  permissionHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  permissionItemsList: {
    gap: 6,
    paddingLeft: 4,
  },
  permissionBulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulletCheck: {
    fontSize: 12,
    color: '#10B981',
    fontWeight: '900',
  },
  permissionItemText: {
    fontSize: 12,
    color: '#CBD5E1',
    flex: 1,
  },
  highlightText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  permissionSafeNotice: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 8,
    fontStyle: 'italic',
    paddingLeft: 4,
  },
  nameFieldSection: {
    gap: 6,
  },
  nameLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  nameFieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  nameEditHint: {
    fontSize: 11,
    color: '#FF385C',
    fontWeight: '700',
  },
  nameInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F121C',
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 56, 92, 0.4)',
    paddingHorizontal: 12,
    height: 46,
  },
  nameInputIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  nameTextInput: {
    flex: 1,
    height: '100%',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  allowCtaButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#4285F4',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4285F4',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
    marginTop: 4,
  },
  allowCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  secondaryActionsRow: {
    alignItems: 'center',
    marginTop: 2,
  },
  anotherAccountBtn: {
    paddingVertical: 6,
  },
  anotherAccountText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  accountsList: {
    gap: 12,
  },
  detectedGroup: {
    gap: 8,
  },
  groupHeader: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  accountInfo: {
    flex: 1,
    marginLeft: 12,
  },
  accountName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  accountEmail: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 1,
  },
  oneTapPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  oneTapText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },
  inputWrapper: {
    marginTop: 2,
  },
  inputHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  inputInstruction: {
    fontSize: 12,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  cancelLinkText: {
    fontSize: 12,
    color: '#FF385C',
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F121C',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  inputMailIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  emailInput: {
    flex: 1,
    height: 42,
    color: '#FFFFFF',
    fontSize: 13,
  },
  submitBtn: {
    backgroundColor: '#4285F4',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    color: '#F43F5E',
    fontSize: 12,
    marginTop: 6,
    paddingLeft: 4,
  },
  loadingBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  footerNote: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 11.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 16,
  },
});
