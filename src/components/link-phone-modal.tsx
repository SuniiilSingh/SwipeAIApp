import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';

interface LinkPhoneModalProps {
  visible: boolean;
  onSavePhone: (phoneE164: string) => Promise<void>;
  onSkip: () => void;
  userEmail?: string;
}

export const LinkPhoneModal: React.FC<LinkPhoneModalProps> = ({
  visible,
  onSavePhone,
  onSkip,
  userEmail,
}) => {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-sanitize Indian numbers (+91, 0 prefixes, dashes)
  const sanitizeDigits = (text: string): string => {
    let clean = text.replace(/[^0-9]/g, '');
    if (clean.startsWith('91') && clean.length > 10) {
      clean = clean.substring(2);
    }
    if (clean.startsWith('0') && clean.length > 10) {
      clean = clean.substring(1);
    }
    return clean.slice(0, 10);
  };

  const validationError = useMemo((): string | null => {
    if (!phone) return null;
    if (!/^[6-9]/.test(phone)) {
      return 'Indian mobile numbers must start with 6, 7, 8, or 9';
    }
    if (phone.length < 10) {
      return `Enter ${10 - phone.length} more digit${10 - phone.length > 1 ? 's' : ''}`;
    }
    if (/^(\d)\1{9}$/.test(phone)) {
      return 'Please enter a real 10-digit mobile number';
    }
    return null;
  }, [phone]);

  const isValid = phone.length === 10 && validationError === null;

  const handleSave = async () => {
    if (!isValid) return;
    setLoading(true);
    setError(null);
    try {
      await onSavePhone('+91' + phone);
    } catch (e: any) {
      setError(e.message || 'Failed to link mobile number. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onSkip}>
      <TouchableWithoutFeedback onPress={() => {}}>
        <View style={styles.backdrop}>
          <View style={styles.cardContainer}>
            {/* Top Badge */}
            <View style={styles.topIconBadge}>
              <Text style={styles.topIconText}>📱</Text>
            </View>

            {/* Header Text */}
            <Text style={styles.title}>What's your mobile number?</Text>
            <Text style={styles.subtitle}>
              Connect your WhatsApp or Mobile number for instant match notifications and account recovery.
            </Text>

            {userEmail ? (
              <View style={styles.accountBadge}>
                <Text style={styles.accountBadgeText}>
                  Logged in as <Text style={styles.accountBadgeEmail}>{userEmail}</Text>
                </Text>
              </View>
            ) : null}

            {/* Phone Input Row */}
            <View style={[styles.inputRow, isValid && styles.inputRowValid]}>
              <View style={styles.countryCodeBadge}>
                <Text style={styles.countryFlag}>🇮🇳</Text>
                <Text style={styles.countryCode}>+91</Text>
              </View>
              <TextInput
                style={styles.textInput}
                placeholder="Mobile number"
                placeholderTextColor="#64748B"
                value={phone}
                onChangeText={(t) => {
                  setPhone(sanitizeDigits(t));
                  setError(null);
                }}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                maxLength={10}
                autoFocus={true}
                returnKeyType="done"
                onSubmitEditing={handleSave}
              />
              {phone.length > 0 && (
                <TouchableOpacity
                  style={styles.clearBtn}
                  onPress={() => setPhone('')}>
                  <Text style={styles.clearBtnText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Validation / Error Message */}
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>⚠️ {error}</Text>
              </View>
            ) : validationError ? (
              <View style={styles.warningBox}>
                <Text style={styles.warningText}>⚠️ {validationError}</Text>
              </View>
            ) : isValid ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>✓ Valid Indian mobile number</Text>
              </View>
            ) : null}

            {/* Privacy notice */}
            <Text style={styles.privacyNote}>
              🛡️ Your number is kept private and never shown on your dating profile.
            </Text>

            {/* Action Buttons */}
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.saveBtn, !isValid && styles.saveBtnDisabled]}
                disabled={!isValid || loading}
                activeOpacity={0.85}
                onPress={handleSave}>
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Save & Continue →</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.skipBtn}
                disabled={loading}
                activeOpacity={0.7}
                onPress={onSkip}>
                <Text style={styles.skipBtnText}>Skip for now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    ...Platform.select({
      web: {
        backdropFilter: 'blur(10px)',
      },
    }),
  },
  cardContainer: {
    backgroundColor: '#121522',
    borderRadius: 28,
    padding: 24,
    maxWidth: 420,
    width: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 20,
  },
  topIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  topIconText: {
    fontSize: 22,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    paddingHorizontal: 8,
  },
  accountBadge: {
    marginTop: 12,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  accountBadgeText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  accountBadgeEmail: {
    color: '#F43F5E',
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A0C14',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    marginTop: 20,
    paddingHorizontal: 12,
    height: 52,
  },
  inputRowValid: {
    borderColor: '#10B981',
  },
  countryCodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.15)',
  },
  countryFlag: {
    fontSize: 16,
    marginRight: 6,
  },
  countryCode: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  textInput: {
    flex: 1,
    height: 50,
    paddingLeft: 12,
    fontSize: 15,
    color: '#FFFFFF',
    fontWeight: '600',
    letterSpacing: 1.2,
  },
  clearBtn: {
    padding: 6,
  },
  clearBtnText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '700',
  },
  warningBox: {
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
  },
  warningText: {
    color: '#FBBF24',
    fontSize: 12,
    fontWeight: '500',
  },
  errorBox: {
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  errorText: {
    color: '#F87171',
    fontSize: 12,
    fontWeight: '600',
  },
  successBox: {
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  successText: {
    color: '#34D399',
    fontSize: 12,
    fontWeight: '600',
  },
  privacyNote: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 14,
  },
  btnRow: {
    marginTop: 18,
    gap: 10,
  },
  saveBtn: {
    backgroundColor: '#F43F5E',
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#F43F5E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  saveBtnDisabled: {
    backgroundColor: '#334155',
    shadowOpacity: 0,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  skipBtn: {
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
});
