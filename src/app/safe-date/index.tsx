import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts/legacy';
import { api } from '@/services/api';
import { SafeDateSpot } from '@/types';
import { useThemedStyles } from '@/context/theme-context';
import { hapticFeedback } from '@/utils/haptics';

export default function SafeDateScreen() {
  const router = useRouter();
  const styles = useThemedStyles(baseStyles);
  const [spots, setSpots] = useState<SafeDateSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSpot, setSelectedSpot] = useState<SafeDateSpot | null>(null);
  const [emergencyContact, setEmergencyContact] = useState<string>('');
  const [guardianName, setGuardianName] = useState<string>('');
  const [isPickingContact, setIsPickingContact] = useState(false);
  const [activeSosUrl, setActiveSosUrl] = useState<string | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSosStatus, setActiveSosStatus] = useState<string>('ACTIVE');
  const [activeExpiresAt, setActiveExpiresAt] = useState<string | null>(null);
  const [activeCafeName, setActiveCafeName] = useState<string | null>(null);
  const [activeCoupon, setActiveCoupon] = useState<string | null>(null);
  const [durationMinutes, setDurationMinutes] = useState<30 | 60 | 90>(60);
  const [remainingSecs, setRemainingSecs] = useState<number>(0);
  const [sosActionLoading, setSosActionLoading] = useState(false);

  const [userCity, setUserCity] = useState<string>('');

  useEffect(() => {
    loadSpots();
    loadSavedEmergencyContact();
    loadActiveSession();
  }, []);

  useEffect(() => {
    if (!activeExpiresAt || activeSosStatus === 'SAFE') {
      setRemainingSecs(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(activeExpiresAt).getTime() - Date.now()) / 1000));
      setRemainingSecs(diff);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeExpiresAt, activeSosStatus]);

  const formatCountdown = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const loadActiveSession = async () => {
    const active = await api.getActiveSos();
    if (active && active.trackingUrl) {
      setActiveSessionId(active.trackingSessionId);
      setActiveSosUrl(active.trackingUrl);
      setActiveSosStatus(active.status || 'ACTIVE');
      setActiveExpiresAt(active.expiresAt || null);
      setActiveCafeName(active.cafeName || null);
      setActiveCoupon(active.discountCoupon || null);
    }
  };

  const loadSavedEmergencyContact = async () => {
    try {
      let savedPhone = await AsyncStorage.getItem('SAFE_DATE_EMERGENCY_CONTACT');
      let savedName = await AsyncStorage.getItem('SAFE_DATE_GUARDIAN_NAME');
      if (!savedPhone) {
        const rawJson = await AsyncStorage.getItem('@blunderr_emergency_contact');
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          if (parsed?.phone) savedPhone = parsed.phone;
          if (parsed?.name) savedName = parsed.name;
        }
      }
      if (savedPhone) {
        setEmergencyContact(savedPhone);
      }
      if (savedName) {
        setGuardianName(savedName);
      }
    } catch (e) {}
  };

  const handlePickContact = async () => {
    try {
      setIsPickingContact(true);

      if (Platform.OS === 'web') {
        Alert.alert(
          'Contact Permission (Web)',
          'Direct device address book picker is available on the Android and iOS apps. On web, you can enter your emergency guardian phone number directly in the box below.'
        );
        setIsPickingContact(false);
        return;
      }

      // Check / Request Contact Permission with explicit user prompt
      let { status } = await Contacts.getPermissionsAsync();
      if (status !== 'granted') {
        const req = await Contacts.requestPermissionsAsync();
        status = req.status;
      }

      if (status !== 'granted') {
        Alert.alert(
          'Contacts Permission Required 👥',
          'BlunderR needs permission to access your contacts to let you pick a trusted emergency guardian. You can enable contact access in Settings, or type the phone number manually.'
        );
        setIsPickingContact(false);
        return;
      }

      // Launch Native Contact Picker
      const contact = await Contacts.presentContactPickerAsync();
      if (contact) {
        const name = contact.name || [contact.firstName, contact.lastName].filter(Boolean).join(' ') || 'Guardian';
        const rawPhone = contact.phoneNumbers?.[0]?.number || '';
        const cleanPhone = rawPhone.replace(/[^0-9+]/g, '');

        if (cleanPhone) {
          setEmergencyContact(cleanPhone);
          setGuardianName(name);
          await AsyncStorage.setItem('SAFE_DATE_EMERGENCY_CONTACT', cleanPhone);
          await AsyncStorage.setItem('SAFE_DATE_GUARDIAN_NAME', name);
          await AsyncStorage.setItem(
            '@blunderr_emergency_contact',
            JSON.stringify({ name, phone: cleanPhone })
          );
          hapticFeedback.success();
          Alert.alert('Guardian Selected 🛡️', `Emergency tracking will be sent to ${name} (${cleanPhone}).`);
        } else {
          Alert.alert('No Phone Number', `${name} does not have a phone number saved in your contacts.`);
        }
      }
    } catch (e: any) {
      console.warn('Contact picker error:', e);
      Alert.alert('Contact Picker', 'Could not open contact picker. You can enter the number manually.');
    } finally {
      setIsPickingContact(false);
    }
  };

  const loadSpots = async () => {
    setLoading(true);
    const profile = await api.getMyProfile().catch(() => null);
    const city = profile?.city || profile?.location || '';
    if (city) setUserCity(city);
    const list = await api.getSafeDateSpots(city || 'Bengaluru');
    setSpots(list);
    if (list.length > 0) setSelectedSpot(list[0]);
    setLoading(false);
  };

  const handleStartSos = async () => {
    if (!selectedSpot) return;
    if (!emergencyContact || emergencyContact.trim().length === 0) {
      Alert.alert(
        'Emergency Contact Required 👥',
        'Please select a contact from your phonebook or enter an emergency phone number before activating Safe Date SOS.'
      );
      return;
    }

    const res = await api.startSos(
      selectedSpot.id,
      undefined,
      [emergencyContact],
      durationMinutes,
      guardianName || undefined
    );
    setActiveSessionId(res.trackingSessionId);
    setActiveSosUrl(res.trackingUrl);
    setActiveSosStatus(res.status || 'ACTIVE');
    setActiveExpiresAt(res.expiresAt || new Date(Date.now() + durationMinutes * 60000).toISOString());
    setActiveCafeName(res.cafeName || selectedSpot.name);
    setActiveCoupon(res.discountCoupon || selectedSpot.couponCode);
    hapticFeedback.success();
    Alert.alert(
      '🛡️ Safe Date Check-In Active',
      `Live ${durationMinutes}-min safety timer started at ${selectedSpot.name}.\n\nGuardian link: ${res.trackingUrl}\nShared with: ${guardianName ? `${guardianName} (${emergencyContact})` : emergencyContact}\nDiscount coupon: ${res.discountCoupon || selectedSpot.couponCode}`
    );
  };

  const handleMarkSafe = async () => {
    setSosActionLoading(true);
    try {
      if (activeSessionId) {
        await api.markSafeDateSafe(activeSessionId);
      }
      setActiveSosUrl(null);
      setActiveSessionId(null);
      setActiveExpiresAt(null);
      setActiveSosStatus('SAFE');
      hapticFeedback.success();
      Alert.alert('✅ Glad You Are Safe!', 'Your SafeDate check-in session has been marked SAFE.');
    } finally {
      setSosActionLoading(false);
    }
  };

  const handleTriggerPanic = () => {
    Alert.alert(
      '🚨 Trigger Emergency SOS Alert?',
      'This will immediately mark your Guardian Tracker Page as SOS TRIGGERED and notify your trusted contacts.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: '🚨 TRIGGER SOS',
          style: 'destructive',
          onPress: async () => {
            setSosActionLoading(true);
            try {
              if (activeSessionId) {
                const updated = await api.triggerSafeDatePanic(activeSessionId);
                if (updated?.status) setActiveSosStatus(updated.status);
                else setActiveSosStatus('SOS_TRIGGERED');
              } else {
                setActiveSosStatus('SOS_TRIGGERED');
              }
              hapticFeedback.warning();
              if (activeSosUrl) {
                Share.share({
                  message: `🚨 SOS ALERT from Blunderr SafeDate! Track my live check-in status & venue (${activeCafeName || 'Safe Spot'}): ${activeSosUrl}`,
                }).catch(() => {});
              }
            } finally {
              setSosActionLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.backLink}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerBadge}>🛡️ O2O WOMEN-FIRST SAFETY</Text>
          <Text style={styles.title}>Safe Date Spots & Live SOS</Text>
          <Text style={styles.subtitle}>
            Partnered, well-lit verified cafes with 15% discount & one-tap emergency contact tracking.
          </Text>
        </View>

        {/* ACTIVE SOS STATUS BANNER */}
        {activeSosUrl && (
          <View style={[styles.sosLiveCard, activeSosStatus === 'SOS_TRIGGERED' && styles.sosPanicCard]}>
            <View style={styles.sosBannerTopRow}>
              <Text style={[styles.sosLiveTitle, activeSosStatus === 'SOS_TRIGGERED' && { color: '#FCA5A5' }]}>
                {activeSosStatus === 'SOS_TRIGGERED' ? '🚨 EMERGENCY SOS TRIGGERED' : '🟢 SafeDate Timer Active'}
              </Text>
              <View style={styles.sosCountdownBadge}>
                <Text style={styles.sosCountdownText}>
                  {activeSosStatus === 'SOS_TRIGGERED' ? 'SOS ACTIVE' : `⏳ ${formatCountdown(remainingSecs)}`}
                </Text>
              </View>
            </View>
            <Text style={styles.sosLiveDesc}>
              {activeCafeName ? `📍 ${activeCafeName}` : 'SafeDate Check-in'}
              {activeCoupon ? ` • 🎟️ Code: ${activeCoupon}` : ''}
            </Text>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={async () => {
                await Clipboard.setStringAsync(activeSosUrl);
                hapticFeedback.light();
                Alert.alert('Link Copied', 'Live guardian tracking link copied to clipboard.');
              }}>
              <Text style={styles.sosLiveLink}>{activeSosUrl} (Tap to copy)</Text>
            </TouchableOpacity>
            <View style={styles.sosBtnGrid}>
              <TouchableOpacity
                style={styles.sosShareBtn}
                onPress={() =>
                  Share.share({
                    message: `🛡️ Track my live SafeDate check-in on Blunderr (${activeCafeName || 'Safe Cafe'}): ${activeSosUrl}`,
                  }).catch(() => {})
                }>
                <Text style={styles.endSosBtnText}>📤 Share Link</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.endSosBtn} onPress={handleMarkSafe} disabled={sosActionLoading}>
                <Text style={styles.endSosBtnText}>✅ I&apos;m Safe</Text>
              </TouchableOpacity>
              {activeSosStatus !== 'SOS_TRIGGERED' && (
                <TouchableOpacity style={styles.panicSosBtn} onPress={handleTriggerPanic} disabled={sosActionLoading}>
                  <Text style={styles.endSosBtnText}>🚨 SOS</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* EMERGENCY CONTACT SETUP */}
        <View style={styles.sectionCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.sectionHeading}>👥 Emergency Contact Sharing</Text>
            <TouchableOpacity
              style={styles.selectContactBtn}
              onPress={handlePickContact}
              disabled={isPickingContact}>
              {isPickingContact ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.selectContactBtnText}>👤 Select Contact</Text>
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.sectionSub}>
            We will auto-send a discrete WhatsApp/SMS tracking link when you check in.
          </Text>

          {guardianName ? (
            <View style={styles.selectedGuardianBadge}>
              <Text style={styles.selectedGuardianText}>✓ Selected Guardian: {guardianName}</Text>
            </View>
          ) : null}

          <TextInput
            style={styles.contactInput}
            value={emergencyContact}
            onChangeText={(text) => {
              setEmergencyContact(text);
              if (guardianName) setGuardianName('');
            }}
            placeholder="Tap 'Select Contact' above or enter mobile number (e.g. +91 98765 43210)"
            placeholderTextColor="#64748B"
            keyboardType="phone-pad"
          />
        </View>

        {/* VERIFIED CAFE SPOTS */}
        <Text style={styles.sectionHeading}>
          ☕ Verified Partner Cafes {userCity ? `in ${userCity}` : ''} (15% Off)
        </Text>

        {loading ? (
          <ActivityIndicator color="#E94057" style={{ marginTop: 20 }} />
        ) : (
          <View style={styles.spotsList}>
            {spots.map((spot) => {
              const isSelected = selectedSpot?.id === spot.id;
              return (
                <TouchableOpacity
                  key={spot.id}
                  style={[styles.spotCard, isSelected && styles.spotCardActive]}
                  onPress={() => setSelectedSpot(spot)}>
                  {spot.photoUrl && (
                    <ExpoImage
                      source={{ uri: spot.photoUrl }}
                      style={styles.spotPhoto}
                      contentFit="cover"
                      transition={200}
                    />
                  )}
                  <View style={styles.spotInfo}>
                    <View style={styles.spotBadgeRow}>
                      <View style={styles.discountBadge}>
                        <Text style={styles.discountBadgeText}>{spot.discountPercent}% OFF • {spot.couponCode}</Text>
                      </View>
                      <Text style={styles.sosBadgeText}>🛡️ SOS Enabled</Text>
                    </View>

                    <Text style={styles.spotName}>{spot.name}</Text>
                    <Text style={styles.spotAddress}>{spot.address}</Text>

                    <TouchableOpacity
                      style={[styles.selectBtn, isSelected && styles.selectBtnActive]}
                      onPress={() => setSelectedSpot(spot)}>
                      <Text style={[styles.selectBtnText, isSelected && styles.selectBtnTextActive]}>
                        {isSelected ? 'Selected for Date ✓' : 'Select Safe Spot'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* START CHECK-IN BUTTON + DURATION PICKER */}
        {selectedSpot && !activeSosUrl && (
          <View style={{ marginTop: 14 }}>
            <Text style={styles.sectionHeading}>⏱️ Check-In Auto-SOS Timer</Text>
            <View style={styles.durationRow}>
              {([30, 60, 90] as const).map((mins) => (
                <TouchableOpacity
                  key={mins}
                  style={[styles.durationChip, durationMinutes === mins && styles.durationChipActive]}
                  onPress={() => {
                    hapticFeedback.light();
                    setDurationMinutes(mins);
                  }}>
                  <Text style={[styles.durationChipText, durationMinutes === mins && styles.durationChipTextActive]}>
                    {mins} mins
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.activateBtn} onPress={handleStartSos}>
              <Text style={styles.activateBtnText}>
                Start {durationMinutes}m Check-in at {selectedSpot.brand} 🛡️
              </Text>
              <Text style={styles.activateBtnSub}>
                Live guardian tracker + {selectedSpot.discountPercent}% cafe code ({selectedSpot.couponCode})
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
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
    marginVertical: 10,
  },
  backLink: {
    color: '#E94057',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  headerBadge: {
    color: '#4CAF50',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  title: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  subtitle: {
    color: '#8A8D98',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  sosLiveCard: {
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    borderWidth: 1,
    borderColor: '#4CAF50',
    borderRadius: 16,
    padding: 14,
    marginVertical: 10,
  },
  sosLiveTitle: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '800',
  },
  sosLiveDesc: {
    color: '#D2F0D4',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  sosLiveLink: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    marginVertical: 6,
    textDecorationLine: 'underline',
  },
  endSosBtn: {
    flex: 1,
    backgroundColor: '#2E7D32',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  endSosBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: '#181920',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#262934',
    marginVertical: 8,
  },
  sectionHeading: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 8,
  },
  sectionSub: {
    color: '#7F8496',
    fontSize: 11,
    marginTop: 2,
    marginBottom: 8,
  },
  selectContactBtn: {
    backgroundColor: '#2E7D32',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectContactBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  selectedGuardianBadge: {
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    borderWidth: 1,
    borderColor: '#4CAF50',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  selectedGuardianText: {
    color: '#4CAF50',
    fontSize: 11,
    fontWeight: '700',
  },
  contactInput: {
    backgroundColor: '#242734',
    borderRadius: 12,
    padding: 12,
    color: '#ffffff',
    fontSize: 13,
  },
  spotsList: {
    gap: 12,
    marginTop: 6,
  },
  spotCard: {
    backgroundColor: '#181920',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#262934',
  },
  spotCardActive: {
    borderColor: '#4CAF50',
    backgroundColor: '#16221A',
  },
  spotPhoto: {
    width: '100%',
    height: 130,
  },
  spotInfo: {
    padding: 14,
  },
  spotBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  discountBadge: {
    backgroundColor: 'rgba(242, 113, 33, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#F27121',
  },
  discountBadgeText: {
    color: '#F27121',
    fontSize: 10,
    fontWeight: '800',
  },
  sosBadgeText: {
    color: '#4CAF50',
    fontSize: 10,
    fontWeight: '700',
  },
  spotName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  spotAddress: {
    color: '#8E94A5',
    fontSize: 12,
    marginTop: 2,
    marginBottom: 10,
  },
  selectBtn: {
    backgroundColor: '#242734',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  selectBtnActive: {
    backgroundColor: '#4CAF50',
  },
  selectBtnText: {
    color: '#CACDD8',
    fontSize: 12,
    fontWeight: '700',
  },
  selectBtnTextActive: {
    color: '#ffffff',
  },
  activateBtn: {
    backgroundColor: '#4CAF50',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 18,
  },
  activateBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  activateBtnSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    marginTop: 2,
  },
  sosPanicCard: {
    backgroundColor: 'rgba(220, 38, 38, 0.2)',
    borderColor: '#EF4444',
  },
  sosBannerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sosCountdownBadge: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  sosCountdownText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  sosBtnGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  sosShareBtn: {
    flex: 1,
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  panicSosBtn: {
    flex: 0.8,
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  durationRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  durationChip: {
    flex: 1,
    backgroundColor: '#181920',
    borderWidth: 1,
    borderColor: '#262934',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  durationChipActive: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
    borderColor: '#4CAF50',
  },
  durationChipText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '700',
  },
  durationChipTextActive: {
    color: '#4CAF50',
  },
});
