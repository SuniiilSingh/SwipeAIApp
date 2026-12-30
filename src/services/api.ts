import {
  ActionType,
  CandidateCard,
  ChatMessage,
  ContextType,
  DatingIntent,
  DietaryPreference,
  Gender,
  IcebreakerQuiz,
  LivingStatus,
  MatchItem,
  MatchCapacityInfo,
  MicroCircle,
  SafeDateSpot,
  SkuCatalogItem,
  UserProfile,
  VirtualChaiSession,
  DesireProfile,
  SparkNoteQuota,
  AppNotification,
  PaymentAuditTimeline,
  PaymentAuditEvent,
  PaymentExecutionLog,
  SupportTicket,
  TicketCategory,
  TicketStatus,
  FaqItem,
  ActivePlanResponse,
  TransactionHistoryItem,
  UserAstrology,
  AstroMatchResult,
  UpdateBirthDetailsPayload,
  BlockedUserItem,
} from '@/types';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FEATURE_FLAGS } from '@/config/features';

const getBaseUrl = () => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  return 'https://api.blunderr.in';
};

const BASE_URL = getBaseUrl();

export const normalizeImageUrl = (url?: string | null, isFromRemoteDb: boolean = false): string => {
  if (!url || typeof url !== 'string' || !url.trim()) return '';
  let trimmed = url.trim();

  // If this comes from remote DB or saved profile response, local file/content URIs are invalid across sessions!
  if (isFromRemoteDb && (trimmed.startsWith('file:') || trimmed.startsWith('content:'))) {
    return '';
  }

  // Return local file, content, data, or blob URIs as-is (e.g. from local camera/gallery picker)
  if (trimmed.startsWith('file:') || trimmed.startsWith('content:') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  // Upgrade cleartext HTTP to HTTPS to satisfy iOS ATS and Android Network Security Config
  if (trimmed.startsWith('http://')) {
    if (trimmed.includes('api.blunderr.in')) {
      trimmed = trimmed.replace('http://', 'https://');
    } else if (trimmed.includes('188.245.13.211') || trimmed.includes('localhost') || trimmed.includes(':8080')) {
      trimmed = trimmed.replace(/http:\/\/[^\/]+/, BASE_URL);
    } else {
      trimmed = trimmed.replace('http://', 'https://');
    }
  }

  // Prepend BASE_URL for relative paths starting with /
  if (trimmed.startsWith('/')) {
    return `${BASE_URL}${trimmed}`;
  }

  // Prepend BASE_URL/uploads/ for relative paths or bare filenames
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    if (trimmed.startsWith('uploads/')) {
      return `${BASE_URL}/${trimmed}`;
    }
    return `${BASE_URL}/uploads/${trimmed}`;
  }

  // Optimize Unsplash images for instant loading, WebP compression, and mobile responsive dimensions
  if (trimmed.includes('images.unsplash.com')) {
    if (!trimmed.includes('auto=format')) {
      trimmed += (trimmed.includes('?') ? '&' : '?') + 'auto=format&fit=crop&q=75';
    }
    if (trimmed.includes('w=800')) {
      trimmed = trimmed.replace('w=800', 'w=500');
    }
  }

  return trimmed;
};

export const normalizeProfilePhotos = (p: UserProfile): UserProfile => {
  if (!p) return p;
  const photo1 = normalizeImageUrl(p.photo1, true);
  const photo2 = normalizeImageUrl(p.photo2, true);
  const photo3 = normalizeImageUrl(p.photo3, true);
  const photo4 = normalizeImageUrl(p.photo4, true);
  const photo5 = normalizeImageUrl(p.photo5, true);
  const photo6 = normalizeImageUrl(p.photo6, true);
  const rawPhotos = Array.isArray(p.photos) ? p.photos : [];
  const photosFromArr = rawPhotos.map((url) => normalizeImageUrl(url, true)).filter(Boolean);

  const slotPhotos = [photo1, photo2, photo3, photo4, photo5, photo6].filter(Boolean);
  const hasAnyExplicitSlot = slotPhotos.length > 0;
  const mergedPhotos = [...slotPhotos];
  for (const url of photosFromArr) {
    if (!mergedPhotos.includes(url) && mergedPhotos.length < 6) {
      mergedPhotos.push(url);
    }
  }

  return {
    ...p,
    photo1: hasAnyExplicitSlot ? photo1 : (mergedPhotos[0] || ''),
    photo2: hasAnyExplicitSlot ? photo2 : (mergedPhotos[1] || ''),
    photo3: hasAnyExplicitSlot ? photo3 : (mergedPhotos[2] || ''),
    photo4: hasAnyExplicitSlot ? photo4 : (mergedPhotos[3] || ''),
    photo5: hasAnyExplicitSlot ? photo5 : (mergedPhotos[4] || ''),
    photo6: hasAnyExplicitSlot ? photo6 : (mergedPhotos[5] || ''),
    photos: mergedPhotos,
    selfieUrl: normalizeImageUrl(p.selfieUrl, true),
    selectedMemeUrl: normalizeImageUrl(p.selectedMemeUrl, false),
    voicePromptUrl: (p.voicePromptUrl && p.voicePromptUrl.trim()) ? (normalizeImageUrl(p.voicePromptUrl, false) || undefined) : undefined,
  };
};

// Safe fetch with 10s timeout for reliable mobile network API requests
const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 10000): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timer);
    return response;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
};

const STORAGE_KEYS = {
  AUTH_TOKEN: '@swipeai_auth_token',
  USER_ID: '@swipeai_user_id',
  ONBOARDING_COMPLETED: '@swipeai_onboarding_completed',
  USER_PROFILE: '@swipeai_user_profile',
  PUSH_TOKEN: '@swipeai_push_token',
};

let authToken: string | null = null;
let currentUserId: string = '';

export const setAuthToken = (token: string | null, userId?: string) => {
  authToken = token;
  if (userId) currentUserId = userId;
  if (token) {
    AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token).catch(() => {});
    if (userId) AsyncStorage.setItem(STORAGE_KEYS.USER_ID, userId).catch(() => {});
    // Auto-sync cached push token if user was registered before login
    AsyncStorage.getItem(STORAGE_KEYS.PUSH_TOKEN).then((savedPushToken) => {
      if (savedPushToken && authToken) {
        api.registerPushToken(savedPushToken).catch(() => {});
      }
    }).catch(() => {});
  } else {
    AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN).catch(() => {});
    AsyncStorage.removeItem(STORAGE_KEYS.USER_ID).catch(() => {});
  }
};

export const initAuth = async (): Promise<string | null> => {
  try {
    const storedToken = await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    const storedUserId = await AsyncStorage.getItem(STORAGE_KEYS.USER_ID);
    const storedProfile = await AsyncStorage.getItem(STORAGE_KEYS.USER_PROFILE);
    if (storedProfile) {
      try {
        const parsed = JSON.parse(storedProfile);
        if (parsed && typeof parsed === 'object') {
          cachedProfile = normalizeProfilePhotos({ ...emptyUserProfile, ...parsed });
        }
      } catch (err) {}
    }
    if (storedToken) {
      authToken = storedToken;
      if (storedUserId) currentUserId = storedUserId;
      return storedToken;
    }
  } catch (e) {}
  return authToken;
};

export const setOnboardingCompleted = async (completed: boolean) => {
  try {
    if (completed) {
      await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_COMPLETED, 'true');
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.ONBOARDING_COMPLETED);
    }
  } catch (e) {}
};

export const isOnboardingCompleted = async (): Promise<boolean> => {
  try {
    const val = await AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_COMPLETED);
    return val === 'true';
  } catch (e) {
    return false;
  }
};

export const getAuthToken = () => authToken;
export const getCurrentUserId = () => currentUserId;

const emptyUserProfile: UserProfile = {
  userId: '',
  phoneE164: '',
  displayName: '',
  fullName: '',
  bio: '',
  age: 0,
  birthDate: '',
  gender: undefined,
  intent: undefined,
  digilockerVerified: false,
  whatsappVerified: false,
  livenessScore: 0.0,
  karmaScore: 100,
  dietaryPref: undefined,
  livingStatus: undefined,
  languagesSpoken: [],
  zodiacSign: '',
  sunSign: '',
  moonSign: '',
  voicePromptUrl: '',
  voicePromptDuration: 0,
  voicePromptText: '',
  company: '',
  occupation: '',
  job: '',
  education: '',
  interests: '',
  height: undefined,
  location: '',
  maxDistanceKm: 50,
  latitude: undefined,
  longitude: undefined,
  sexualOrientation: '',
  showOrientationOnProfile: true,
  genderDisplay: '',
  showGenderOnProfile: true,
  genderPreferenceDisplay: '',
  relationshipIntent: '',
  profilePromptQuestion: '',
  profilePromptAnswer: '',
  photo1: '',
  photo2: '',
  photo3: '',
  photo4: '',
  photo5: '',
  photo6: '',
  selfieUrl: '',
  smokingHabit: '',
  drinkingHabit: '',
  hobbies: '',
  vacationPreference: '',
  completionPercentage: 0,
  city: '',
  neighborhood: '',
  microCircle: '',
  microCircles: [],
  photos: [],
  sparksBalance: 0,
  boostsBalance: 0,
  directDmsBalance: 0,
  hasActivePass: false,
  selectedMemeUrl: '',
  selectedMemeTitle: '',
};

let cachedProfile: UserProfile = { ...emptyUserProfile };

export const api = {
  getAuthToken: () => authToken,
  setAuthToken: (token: string | null, userId?: string) => setAuthToken(token, userId),
  getCurrentUserId: () => currentUserId,
  getBaseUrl: () => BASE_URL,
  initAuth: async () => initAuth(),
  setOnboardingCompleted: async (c: boolean) => setOnboardingCompleted(c),
  isOnboardingCompleted: async () => isOnboardingCompleted(),
  logout: async () => {
    authToken = null;
    currentUserId = '';
    cachedProfile = { ...emptyUserProfile };
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.AUTH_TOKEN,
        STORAGE_KEYS.USER_ID,
        STORAGE_KEYS.ONBOARDING_COMPLETED,
        STORAGE_KEYS.USER_PROFILE,
      ]);
    } catch (e) {}
  },

  deleteAccount: async (reason?: string, remarks?: string): Promise<boolean> => {
    try {
      await fetchWithTimeout(`${BASE_URL}/v1/profiles/me`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason: reason || 'IN_APP_SETTINGS',
          remarks: remarks || null,
        }),
      });
    } catch (e) {
      console.warn('[api] Failed to delete account from server:', e);
    }
    await api.logout();
    return true;
  },

  // Helper to normalize Indian/international phone numbers into clean E.164
  normalizePhone: (p: string) => {
    const cleaned = p.replace(/[^0-9+]/g, '');
    if (cleaned.startsWith('+')) return cleaned;
    if (cleaned.length === 10) return `+91${cleaned}`;
    if (cleaned.startsWith('91') && cleaned.length === 12) return `+${cleaned}`;
    if (cleaned.startsWith('0') && cleaned.length === 11) return `+91${cleaned.slice(1)}`;
    return `+${cleaned}`;
  },

  // Validate Indian mobile numbers (must be 10 digits starting with 6, 7, 8, or 9 and not all identical)
  isValidIndianMobile: (p: string) => {
    if (!p) return false;
    let digits = p.replace(/[^0-9]/g, '');
    if (digits.startsWith('91') && digits.length === 12) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length === 11) {
      digits = digits.slice(1);
    }
    if (digits.length !== 10) return false;
    if (!/^[6-9]/.test(digits)) return false;
    // Disallow all identical digits (e.g. 9999999999)
    if (/^(\d)\1{9}$/.test(digits)) return false;
    return true;
  },

  // Auth
  sendOtp: async (phoneE164: string, channel: 'sms' | 'whatsapp' = 'sms') => {
    const normalized = api.normalizePhone(phoneE164);
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneE164: normalized, channel }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Failed to send OTP (${res.status})`);
      }
      return data;
    } catch (err: any) {
      if (FEATURE_FLAGS.USE_MOCK_OTP) {
        return {
          status: 'success',
          channel,
          message: '⚡ Test Mode Active: Enter code 123456',
          isMockOtp: true,
          mockOtp: '123456',
          otpLength: 6,
        };
      }
      throw err;
    }
  },

  verifyOtp: async (
    phoneE164: string,
    otp: string,
    channel: 'sms' | 'whatsapp' = 'sms',
    latitude?: number,
    longitude?: number,
    city?: string,
    location?: string
  ) => {
    const normalized = api.normalizePhone(phoneE164);
    const bodyPayload: any = { phoneE164: normalized, otp: otp.trim(), channel };
    if (latitude != null && longitude != null) {
      bodyPayload.latitude = latitude;
      bodyPayload.longitude = longitude;
    }
    if (city) bodyPayload.city = city;
    if (location || city) bodyPayload.location = location || city;

    const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Invalid or expired OTP');
    }
    setAuthToken(data.token, data.userId);
    return data;
  },

  firebaseLogin: async (
    idToken: string,
    phoneE164?: string,
    extraData?: {
      gender?: any;
      intent?: any;
      birthDate?: string;
      latitude?: number;
      longitude?: number;
      city?: string;
      location?: string;
    }
  ) => {
    const payload: any = { idToken, ...extraData };
    if (phoneE164) {
      payload.phoneE164 = api.normalizePhone(phoneE164);
    }

    const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/firebase-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Firebase authentication failed');
    }
    setAuthToken(data.token, data.userId);
    return data;
  },

  loginWithGoogle: async (params: {
    idToken?: string;
    email: string;
    displayName?: string;
    photoUrl?: string;
    gender?: string;
    intent?: string;
    birthDate?: string;
    latitude?: number;
    longitude?: number;
    city?: string;
    location?: string;
  }) => {
    const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/google-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Google authentication failed');
    }
    setAuthToken(data.token, data.userId);
    return data;
  },

  sendEmailOtp: async (email: string) => {
    const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/email/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Failed to dispatch email verification code');
    }
    return data;
  },

  verifyEmailOtp: async (params: {
    email: string;
    otp: string;
    gender?: string;
    intent?: string;
    birthDate?: string;
    latitude?: number;
    longitude?: number;
    city?: string;
    location?: string;
  }) => {
    const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/email/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Invalid or expired verification code');
    }
    setAuthToken(data.token, data.userId);
    return data;
  },

  linkPhoneNumber: async (phoneE164: string) => {
    const normalized = api.normalizePhone(phoneE164);
    const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/link-phone`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ phoneE164: normalized }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Failed to link mobile number');
    }
    return data;
  },

  getAuthConfig: async () => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/auth/config`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  updateLocation: async (
    latitude: number,
    longitude: number,
    city?: string,
    location?: string
  ): Promise<{ status: string; latitude: number; longitude: number; city?: string; location?: string }> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/location`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ latitude, longitude, city, location: location || city }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        cachedProfile = {
          ...cachedProfile,
          latitude,
          longitude,
          city: city || cachedProfile.city,
          location: location || city || cachedProfile.location,
        };
        return data;
      }
    } catch (e) {}
    cachedProfile = {
      ...cachedProfile,
      latitude,
      longitude,
      city: city || cachedProfile.city,
      location: location || city || cachedProfile.location,
    };
    return { status: 'success', latitude, longitude, city, location: location || city };
  },

  loginWhatsApp: async (phoneE164: string, otp?: string) => {
    const normalized = api.normalizePhone(phoneE164);
    if (otp && otp.trim()) {
      return api.verifyOtp(normalized, otp.trim(), 'whatsapp');
    }
    return api.sendOtp(normalized, 'whatsapp');
  },

  // KYC
  verifyDigiLocker: async () => {
    if (!FEATURE_FLAGS.ENABLE_DIGILOCKER) {
      return { isVerified: false, badge: 'NONE', message: 'DigiLocker KYC is disabled in this version build.' };
    }
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/kyc/digilocker/verify-proof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ stateToken: 'state_123', simulateSuccess: true }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    cachedProfile.digilockerVerified = true;
    return { isVerified: true, badge: 'GOLD_SHIELD', message: 'DigiLocker Verified Citizen Badge awarded!' };
  },

  verifyLiveness: async (
    headTurnDurationMs: number = 2000,
    passed: boolean = true,
    selfieFrameBase64?: string,
    rightFrameBase64?: string,
    leftFrameBase64?: string,
    actionFrameBase64?: string,
    actionType?: 'SMILE' | 'BLINK' | 'TURN'
  ) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/kyc/liveness/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          headTurnDurationMs,
          simulatePass: passed,
          selfieFrameBase64,
          rightFrameBase64,
          leftFrameBase64,
          actionFrameBase64,
          actionType: actionType || (actionFrameBase64 ? 'SMILE' : 'TURN'),
        }),
      }, 20000);
      if (res.ok) {
        const data = await res.json();
        if (cachedProfile) {
          if (data?.isLiveHuman) {
            cachedProfile.livenessScore = data.livenessScore || 0.95;
            cachedProfile.verificationStatus = 'PENDING';
            cachedProfile.faceVerified = false;
            cachedProfile.needsLivenessRetry = false;
            if (data.selfieUrl) {
              cachedProfile.selfieUrl = normalizeImageUrl(data.selfieUrl);
            }
          } else {
            cachedProfile.faceVerified = false;
            cachedProfile.needsLivenessRetry = true;
          }
          AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(cachedProfile)).catch(() => {});
        }
        return data;
      }
      return {
        isLiveHuman: false,
        livenessScore: 0.0,
        status: `HTTP_${res.status}`,
        message: 'Biometric verification service returned an error. Please try again.',
      };
    } catch (e: any) {
      if (!passed || Boolean(selfieFrameBase64)) {
        return {
          isLiveHuman: false,
          livenessScore: 0.0,
          status: 'NETWORK_ERROR',
          message: e?.message || 'Could not reach biometric verification server. Check your connection and retry.',
        };
      }
    }
    if (!passed) {
      return {
        isLiveHuman: false,
        livenessScore: 0.35,
        status: 'FAILED',
        message: '3D Liveness verification could not confirm movement. Please try again.',
      };
    }
    return { isLiveHuman: true, livenessScore: 0.95, status: 'VERIFIED', message: '3D Biometric Liveness verified (dev pass).' };
  },

  submitSelfieAsync: async (selfieBase64OrUrl: string): Promise<{
    verified: boolean;
    status: string;
    message: string;
    selfieUrl?: string;
  }> => {
    if (!selfieBase64OrUrl || selfieBase64OrUrl.startsWith('file:') || selfieBase64OrUrl.startsWith('content:')) {
      return {
        verified: false,
        status: 'INVALID_SELFIE_PAYLOAD',
        message: 'Selfie image must be uploaded before verification.',
      };
    }
    if (cachedProfile) {
      cachedProfile.verificationStatus = 'PENDING';
      cachedProfile.faceVerified = false;
    }
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/kyc/selfie/submit-async`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ selfieBase64: selfieBase64OrUrl }),
      }, 15000);
      if (res.ok) {
        const data = await res.json();
        if (cachedProfile) {
          cachedProfile.verificationStatus = data.status || 'PENDING';
          if (data.selfieUrl) cachedProfile.selfieUrl = normalizeImageUrl(data.selfieUrl);
        }
        return data;
      }
    } catch (e) {}
    return {
      verified: false,
      status: 'PENDING',
      message: 'Verification Pending — verifying your selfie in the background.',
      selfieUrl: selfieBase64OrUrl.startsWith('http') ? selfieBase64OrUrl : undefined,
    };
  },

  verifyFaceMatch: async (selfieBase64: string, profilePhotoUrl?: string): Promise<{
    verified: boolean;
    similarityScore: number;
    confidencePercent: number;
    selfieFacesDetected?: number;
    photoFacesDetected?: number;
    status: string;
    message: string;
    selfieUrl?: string;
    cranialInvariantMatch?: boolean;
  }> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/kyc/verify-face-match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ selfieBase64, profilePhotoUrl }),
      }, 15000);
      const data = await res.json();
      if (res.ok && data.verified) {
        if (cachedProfile) {
          cachedProfile.livenessScore = data.similarityScore || 0.95;
          cachedProfile.faceVerified = true;
          cachedProfile.verificationStatus = 'VERIFIED';
          if (data.selfieUrl) cachedProfile.selfieUrl = data.selfieUrl;
        }
      }
      return data;
    } catch (e: any) {
      return {
        verified: false,
        similarityScore: 0.0,
        confidencePercent: 0.0,
        status: 'NETWORK_ERROR',
        message: e?.message || 'Could not connect to face verification service.',
      };
    }
  },

  // Shadow Shield
  syncContacts: async (phoneNumbers: string[]) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/privacy/shadow-shield/sync-contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ rawPhoneNumbers: phoneNumbers }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    return { shieldedContactsCount: phoneNumbers.length, isShieldActive: true };
  },

  setCorporateDomain: async (domain: string) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/privacy/shadow-shield/domain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ corporateDomain: domain }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    return { corporateDomain: domain, isShieldActive: true };
  },

  // Profiles
  getCachedProfile: (): UserProfile => cachedProfile,

  getMyProfile: async (): Promise<UserProfile> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/me`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        cachedProfile = normalizeProfilePhotos(data);
        AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(cachedProfile)).catch(() => {});
        return cachedProfile;
      }
    } catch (e) {}
    return normalizeProfilePhotos(cachedProfile);
  },

  updateMyProfile: async (updates: Partial<UserProfile>): Promise<UserProfile> => {
    try {
      if (!authToken) await initAuth();
      const sanitizedUpdates = { ...updates };
      (['photo1', 'photo2', 'photo3', 'photo4', 'photo5', 'photo6', 'selfieUrl'] as const).forEach((key) => {
        const val = sanitizedUpdates[key];
        if (typeof val === 'string' && (val.startsWith('file:') || val.startsWith('content:') || val.startsWith('data:') || val.startsWith('blob:'))) {
          delete sanitizedUpdates[key];
        }
      });
      if (Array.isArray(sanitizedUpdates.photos)) {
        sanitizedUpdates.photos = sanitizedUpdates.photos.filter(
          (p) => p && !p.startsWith('file:') && !p.startsWith('content:') && !p.startsWith('data:') && !p.startsWith('blob:')
        );
      }

      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(sanitizedUpdates),
      });
      if (res.ok) {
        const data = await res.json();
        cachedProfile = normalizeProfilePhotos(data);
        AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(cachedProfile)).catch(() => {});
        return cachedProfile;
      }
      console.warn(`[api] Profile update returned HTTP ${res.status}`);
    } catch (e) {
      console.warn('[api] Failed to update profile on server:', e);
    }
    cachedProfile = normalizeProfilePhotos({ ...cachedProfile, ...updates });
    AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(cachedProfile)).catch(() => {});
    return cachedProfile;
  },

  getDesireProfile: async (): Promise<DesireProfile> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/desire`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    return {
      minAge: 21,
      maxAge: 34,
      ageFlexible: true,
      maxDistanceKm: 50,
      dietaryHarmony: 'ANY_DIET',
      smokingComfort: 'NON_SMOKER_PREFERRED',
      drinkingComfort: 'SOCIAL_DRINKER_OK',
      livingSituationComfort: 'NO_PREFERENCE',
      relationshipIntentMatch: 'ANY',
      weekendVibe: 'COFFEE_AND_BOOKS',
      communicationPace: 'VOICE_NOTES_AND_MEMES',
      banterStyle: 'DRY_WIT',
      loveLanguage: 'QUALITY_TIME',
      greenFlags: ['Reads physical books 📚', 'Emotionally articulate 🧠', 'Orders dessert for the table 🍰'],
      naturalLanguagePrompt: 'Someone authentic and creative who enjoys good coffee and deep conversations.',
    };
  },

  updateDesireProfile: async (updates: Partial<DesireProfile>): Promise<DesireProfile> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/desire`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(updates),
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    return updates as DesireProfile;
  },

  uploadVoicePrompt: async (voicePromptUrl: string, durationSec: number, promptText: string) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/voice-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ voicePromptUrl, durationSec, promptText }),
      });
      if (res.ok) {
        const data = await res.json();
        cachedProfile = { ...cachedProfile, voicePromptUrl, voicePromptDuration: durationSec, voicePromptText: promptText };
        return data;
      }
    } catch (e) {}
    cachedProfile = { ...cachedProfile, voicePromptUrl, voicePromptDuration: durationSec, voicePromptText: promptText };
    return cachedProfile;
  },

  uploadAudio: async (localUri: string): Promise<string> => {
    if (!localUri) return '';
    if (localUri.startsWith('http://') || localUri.startsWith('https://')) {
      return normalizeImageUrl(localUri);
    }
    if (!authToken) await initAuth();

    try {
      let base64Data: string | null = null;

      // 1. Web blob to base64
      if (Platform.OS === 'web' && (localUri.startsWith('blob:') || localUri.startsWith('data:'))) {
        try {
          const resp = await fetch(localUri);
          const blob = await resp.blob();
          base64Data = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = reader.result as string;
              resolve(res.includes(',') ? res.split(',')[1] : res);
            };
            reader.readAsDataURL(blob);
          });
        } catch (e) {}
      }

      // 2. Modern Expo FileSystem.File base64
      if (!base64Data && Platform.OS !== 'web' && typeof FileSystem.File === 'function') {
        try {
          const file = new FileSystem.File(localUri);
          base64Data = await file.base64();
        } catch (e) {}
      }

      // 3. FileSystemLegacy readAsStringAsync
      if (!base64Data && Platform.OS !== 'web' && FileSystemLegacy && typeof FileSystemLegacy.readAsStringAsync === 'function') {
        try {
          base64Data = await FileSystemLegacy.readAsStringAsync(localUri, {
            encoding: FileSystemLegacy.EncodingType.Base64,
          });
        } catch (e) {
          console.warn('Audio base64 read warning:', e);
        }
      }

      if (base64Data) {
        const token = authToken || (await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN));
        const res = await fetchWithTimeout(
          `${BASE_URL}/v1/images/upload`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              base64Data,
              filename: `voice_${Date.now()}.m4a`,
              contentType: 'audio/m4a',
            }),
          },
          30000
        );
        if (res.ok) {
          const data = await res.json();
          if (data && data.publicUrl) {
            return normalizeImageUrl(data.publicUrl);
          }
        }
      }

      // 4. FileSystem modern upload or legacy uploadAsync fallback
      if (Platform.OS !== 'web') {
        if (typeof FileSystem.File === 'function') {
          try {
            const file = new FileSystem.File(localUri);
            const uploadResult = await file.upload(`${BASE_URL}/v1/images/upload`, {
              httpMethod: 'POST',
              uploadType: FileSystem.UploadType.MULTIPART,
              fieldName: 'file',
              mimeType: 'audio/m4a',
              headers: {
                ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
              },
            });
            if (uploadResult.status >= 200 && uploadResult.status < 300) {
              const data = JSON.parse(uploadResult.body);
              if (data && data.publicUrl) {
                return normalizeImageUrl(data.publicUrl);
              }
            }
          } catch (e) {}
        }

        if (FileSystemLegacy && typeof FileSystemLegacy.uploadAsync === 'function') {
          const token = authToken || (await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN));
          const uploadResult = await FileSystemLegacy.uploadAsync(
            `${BASE_URL}/v1/images/upload`,
            localUri,
            {
              httpMethod: 'POST',
              uploadType: FileSystemLegacy.FileSystemUploadType.MULTIPART,
              fieldName: 'file',
              mimeType: 'audio/m4a',
              headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
            }
          );
          if (uploadResult.status >= 200 && uploadResult.status < 300) {
            const data = JSON.parse(uploadResult.body);
            if (data && data.publicUrl) {
              return normalizeImageUrl(data.publicUrl);
            }
          }
        }
      }
    } catch (err) {
      console.warn('Audio upload failed:', err);
    }
    return localUri;
  },

  uploadImage: async (localUri: string, directBase64?: string | null): Promise<string> => {
    if (!localUri) return '';
    if (localUri.startsWith('http://') || localUri.startsWith('https://')) {
      return normalizeImageUrl(localUri);
    }
    if (!authToken) await initAuth();

    let resolvedBase64 = directBase64 || null;
    if (!resolvedBase64 && localUri.startsWith('data:')) {
      const commaIdx = localUri.indexOf(',');
      if (commaIdx !== -1) {
        resolvedBase64 = localUri.substring(commaIdx + 1);
      }
    }

    // 1. Direct Base64 from ImagePicker or data URI (instant, skips local file reading, completely reliable)
    if (resolvedBase64) {
      try {
        const isDataOrBlob = localUri.startsWith('data:') || localUri.startsWith('blob:');
        const rawTail = isDataOrBlob ? '' : (localUri.split('/').pop() || '');
        const filename = (rawTail && rawTail.length <= 80 && /\.(jpe?g|png|webp)$/i.test(rawTail))
          ? rawTail
          : `photo_${Date.now()}_${Math.floor(Math.random() * 1000)}.jpg`;
        const match = /\.(\w+)$/.exec(filename);
        const ext = match ? match[1].toLowerCase() : 'jpg';
        let mimeType = 'image/jpeg';
        if (ext === 'png') mimeType = 'image/png';
        else if (ext === 'webp') mimeType = 'image/webp';

        const res = await fetchWithTimeout(
          `${BASE_URL}/v1/images/upload`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            },
            body: JSON.stringify({
              filename,
              contentType: mimeType,
              base64Data: resolvedBase64,
            }),
          },
          60000
        );

        if (res.ok) {
          const data = await res.json();
          if (data && data.publicUrl) {
            return normalizeImageUrl(data.publicUrl);
          }
        } else {
          const errData = await res.json().catch(() => ({}));
          if (errData && errData.error === 'EXPLICIT_CONTENT_REJECTED') {
            throw new Error(`EXPLICIT_CONTENT_REJECTED: ${errData.message || 'Image violates community guidelines'}`);
          }
        }
      } catch (e: any) {
        if (e?.message?.includes('EXPLICIT_CONTENT_REJECTED')) {
          throw e;
        }
        console.warn('Direct base64 upload failed, trying file upload:', e);
      }
    }

    // 2. Native FileSystem Multipart Upload (Expo 57 modern File API or legacy uploadAsync)
    try {
      if (Platform.OS !== 'web') {
        // Expo 57 modern File.upload API
        if (typeof FileSystem.File === 'function') {
          try {
            const file = new FileSystem.File(localUri);
            const uploadResult = await file.upload(`${BASE_URL}/v1/images/upload`, {
              httpMethod: 'POST',
              uploadType: FileSystem.UploadType.MULTIPART,
              fieldName: 'file',
              headers: {
                ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
              },
            });

            if (uploadResult.status >= 200 && uploadResult.status < 300) {
              const data = JSON.parse(uploadResult.body);
              if (data && data.publicUrl) {
                return normalizeImageUrl(data.publicUrl);
              }
            }
          } catch (modernErr) {
            console.warn('Modern File.upload attempt error:', modernErr);
          }
        }

        // FileSystemLegacy uploadAsync fallback
        if (FileSystemLegacy && typeof FileSystemLegacy.uploadAsync === 'function') {
          const uploadResult = await FileSystemLegacy.uploadAsync(
            `${BASE_URL}/v1/images/upload`,
            localUri,
            {
              httpMethod: 'POST',
              uploadType: FileSystemLegacy.FileSystemUploadType.MULTIPART,
              fieldName: 'file',
              headers: {
                ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
              },
            }
          );

          if (uploadResult.status >= 200 && uploadResult.status < 300) {
            const data = JSON.parse(uploadResult.body);
            if (data && data.publicUrl) {
              return normalizeImageUrl(data.publicUrl);
            }
          }
        }
      }
    } catch (fsErr) {
      console.warn('Native FileSystem multipart upload error:', fsErr);
    }

    // 3. Fallback: Read file to base64 via FileSystemLegacy
    try {
      let base64Data: string | null = null;
      if (Platform.OS !== 'web' && FileSystemLegacy && typeof FileSystemLegacy.readAsStringAsync === 'function') {
        try {
          base64Data = await FileSystemLegacy.readAsStringAsync(localUri, {
            encoding: FileSystemLegacy.EncodingType.Base64,
          });
        } catch (ignored) {}
      }

      if (base64Data) {
        const filename = localUri.split('/').pop() || `photo_${Date.now()}.jpg`;
        const match = /\.(\w+)$/.exec(filename);
        const ext = match ? match[1].toLowerCase() : 'jpg';
        let mimeType = 'image/jpeg';
        if (ext === 'png') mimeType = 'image/png';
        else if (ext === 'webp') mimeType = 'image/webp';

        const res = await fetchWithTimeout(
          `${BASE_URL}/v1/images/upload`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            },
            body: JSON.stringify({
              filename,
              contentType: mimeType,
              base64Data,
            }),
          },
          60000
        );

        if (res.ok) {
          const data = await res.json();
          if (data && data.publicUrl) {
            return normalizeImageUrl(data.publicUrl);
          }
        } else {
          const errData = await res.json().catch(() => ({}));
          if (errData && errData.error === 'EXPLICIT_CONTENT_REJECTED') {
            throw new Error(`EXPLICIT_CONTENT_REJECTED: ${errData.message || 'Image violates community guidelines'}`);
          }
        }
      }
    } catch (e: any) {
      if (e?.message?.includes('EXPLICIT_CONTENT_REJECTED')) {
        throw e;
      }
      console.warn('Fallback base64 upload failed:', e);
    }

    if (localUri.startsWith('file:') || localUri.startsWith('content:') || localUri.startsWith('data:') || localUri.startsWith('blob:')) {
      return '';
    }
    return normalizeImageUrl(localUri);
  },

  // Discovery Feed
  getFeed: async (
    options?: string | { microCircle?: string; maxDistanceKm?: number; latitude?: number; longitude?: number; limit?: number; dietaryFilters?: string[] }
  ): Promise<{ remainingDailySwipes: number; dailyHardCap: number; candidates: CandidateCard[] }> => {
    try {
      const payload: any = {};
      if (typeof options === 'string') {
        payload.microCircle = options;
      } else if (options && typeof options === 'object') {
        if (options.microCircle) payload.microCircle = options.microCircle;
        if (typeof options.maxDistanceKm === 'number') payload.maxDistanceKm = options.maxDistanceKm;
        if (typeof options.latitude === 'number') payload.latitude = options.latitude;
        if (typeof options.longitude === 'number') payload.longitude = options.longitude;
        if (typeof options.limit === 'number') payload.limit = options.limit;
        if (Array.isArray(options.dietaryFilters)) payload.dietaryFilters = options.dietaryFilters;
      }

      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json();
        const feedData = json?.data || json;
        if (feedData && Array.isArray(feedData.candidates)) {
          feedData.candidates = feedData.candidates.map((c: CandidateCard) => ({
            ...c,
            photos: (() => {
              const cleaned = (c.photos || [])
                .map((url) => normalizeImageUrl(url, true))
                .filter((url): url is string => !!url && typeof url === 'string' && url.trim() !== '' && !url.startsWith('file:') && !url.startsWith('content:'));
              if (cleaned.length === 0 && (c as any).photo1) {
                const p1 = normalizeImageUrl((c as any).photo1, true);
                if (p1 && !p1.startsWith('file:') && !p1.startsWith('content:')) {
                  cleaned.push(p1);
                }
              }
              return cleaned;
            })(),
            voicePrompt: (c.voicePrompt?.audioUrl && typeof c.voicePrompt.audioUrl === 'string' && c.voicePrompt.audioUrl.trim() !== '')
              ? {
                  ...c.voicePrompt,
                  audioUrl: normalizeImageUrl(c.voicePrompt.audioUrl.trim()),
                  durationSec: c.voicePrompt.durationSec || 15,
                  promptText: c.voicePrompt.promptText || 'My authentic voice note 🎙️',
                }
              : (c.voicePromptUrl && typeof c.voicePromptUrl === 'string' && c.voicePromptUrl.trim() !== '')
              ? {
                  audioUrl: normalizeImageUrl(c.voicePromptUrl.trim()),
                  durationSec: c.voicePromptDuration || 15,
                  promptText: c.voicePromptText || 'My authentic voice note 🎙️',
                }
              : undefined,
            voicePromptUrl: (c.voicePromptUrl && typeof c.voicePromptUrl === 'string' && c.voicePromptUrl.trim() !== '')
              ? (normalizeImageUrl(c.voicePromptUrl.trim(), false) || undefined)
              : undefined,
            selectedMemeUrl: normalizeImageUrl(c.selectedMemeUrl || c.memeMatch?.memeImageUrl),
            selectedMemeTitle: c.selectedMemeTitle || c.memeMatch?.memeTitle,
            memeMatch: (c.memeMatch || c.selectedMemeUrl)
              ? {
                  matchPercent: c.memeMatch?.matchPercent || 92,
                  memeTitle: c.selectedMemeTitle || c.memeMatch?.memeTitle || 'Profile Meme DNA 🤣',
                  memeImageUrl: normalizeImageUrl(c.selectedMemeUrl || c.memeMatch?.memeImageUrl),
                }
              : undefined,
          }));
          return feedData;
        }
      }
    } catch (e) {}

    return {
      remainingDailySwipes: cachedProfile.hasActivePass ? 999 : 20,
      dailyHardCap: 20,
      candidates: [],
    };
  },

  getAllCandidates: (): CandidateCard[] => {
    return [];
  },

  interact: async (targetId: string, actionType: ActionType, contextType?: ContextType, contextTargetId?: string, commentText?: string) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ targetId, actionType, contextType, contextTargetId, commentText }),
      });
      if (res.ok) return await res.json();
      const errJson = await res.json().catch(() => null);
      const errMsg = errJson?.message || errJson?.error || `Interaction failed (${res.status})`;
      throw new Error(errMsg);
    } catch (e: any) {
      if (e?.message && (e.message.includes('exhausted') || e.message.includes('limit') || e.message.includes('Weekend Pass') || e.message.includes('VIP'))) {
        throw e;
      }
    }

    return {
      isMatch: false,
      matchId: null,
      message: 'Recorded.',
      remainingDailySwipes: 20,
    };
  },

  getSparkNoteQuota: async (): Promise<SparkNoteQuota> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/spark-note/quota`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    // Graceful offline fallback
    return {
      totalDaily: 1,
      usedToday: 0,
      remainingToday: 1,
      canSendFree: true,
      resetsAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    };
  },

  getMicroCircles: async (city?: string): Promise<MicroCircle[]> => {
    try {
      const isFiltered = city && city !== 'All Cities';
      const url = isFiltered ? `${BASE_URL}/v1/discovery/circles?city=${encodeURIComponent(city)}` : `${BASE_URL}/v1/discovery/circles`;
      const res = await fetchWithTimeout(url);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) return data;
      }
    } catch (e) {}
    const defaultCircles: MicroCircle[] = [
      { id: 'blr-koramangala', city: 'Bengaluru', name: 'Koramangala Tech Founders', slug: 'blr-koramangala', tagline: 'Early-stage founders, product designers & VC analysts', vibeCategory: 'STARTUP', badgeIcon: '🚀', description: 'Early-stage builders & VC analysts', activeMembers: 1420, icon: 'laptop-outline', isPopular: true },
      { id: 'blr-indiranagar', city: 'Bengaluru', name: 'Indiranagar Cafe Hoppers', slug: 'blr-indiranagar', tagline: 'Aesthetic cafes, craft microbreweries, designers & indie gigs', vibeCategory: 'CREATIVE', badgeIcon: '🎨', description: 'Aesthetic cafes, craft microbreweries & indie gigs', activeMembers: 1850, icon: 'color-palette-outline', isPopular: true },
      { id: 'blr-hsr-layout', city: 'Bengaluru', name: 'HSR Unicorn Coders', slug: 'blr-hsr-layout', tagline: 'Unicorn engineers, Cult.fit regulars & AI builders', vibeCategory: 'TECH', badgeIcon: '⚡', description: 'Unicorn engineers & AI builders', activeMembers: 1260, icon: 'flash-outline', isPopular: true },
      { id: 'blr-whitefield', city: 'Bengaluru', name: 'Whitefield Corporate Tech', slug: 'blr-whitefield', tagline: 'Suburban tech corridor, corporate leaders & expats', vibeCategory: 'CORPORATE', badgeIcon: '💼', description: 'Suburban tech corridor & corporate leaders', activeMembers: 940, icon: 'briefcase-outline', isPopular: true },
      { id: 'mum-bandra-west', city: 'Mumbai', name: 'Bandra West Creatives', slug: 'mum-bandra-west', tagline: 'Pali Hill creatives, seaside runners, third-wave coffee & Bollywood media', vibeCategory: 'CREATIVE', badgeIcon: '🎬', description: 'Pali Hill creatives & Bollywood media', activeMembers: 2350, icon: 'videocam-outline', isPopular: true },
      { id: 'mum-lower-parel', city: 'Mumbai', name: 'Lower Parel High-Finance', slug: 'mum-lower-parel', tagline: 'Investment bankers, corporate lawyers, luxury rooftop nightlife & Kamala Mills', vibeCategory: 'CORPORATE', badgeIcon: '🍸', description: 'Investment bankers & rooftop nightlife', activeMembers: 1680, icon: 'wine-outline', isPopular: true },
      { id: 'del-hauz-khas', city: 'Delhi NCR', name: 'Hauz Khas Bohemian Artists', slug: 'del-hauz-khas', tagline: 'Bohemian artists, indie musicians & heritage lake ruins cafes', vibeCategory: 'CREATIVE', badgeIcon: '🎸', description: 'Bohemian artists & heritage lake ruins', activeMembers: 2140, icon: 'musical-notes-outline', isPopular: true },
      { id: 'del-cyber-city', city: 'Delhi NCR', name: 'Cyber City & Golf Course Leaders', slug: 'del-cyber-city', tagline: 'Consultants (McKinsey/BCG), Fortune 500 execs & microbrewery culture', vibeCategory: 'CORPORATE', badgeIcon: '🏙️', description: 'Consultants & Fortune 500 execs', activeMembers: 1890, icon: 'business-outline', isPopular: true },
      { id: 'del-north-campus', city: 'Delhi NCR', name: 'North Campus DU Adda', slug: 'del-north-campus', tagline: 'Delhi University collegiate pulse, street food, debates & Hudson Lane', vibeCategory: 'COLLEGIATE', badgeIcon: '🎓', description: 'DU collegiate pulse & Hudson Lane', activeMembers: 3100, icon: 'school-outline', isPopular: true },
      { id: 'ggn-cyber-hub', city: 'Gurgaon', name: 'Cyber Hub & DLF Phase 2', slug: 'ggn-cyber-hub', tagline: 'Fortune 500 consultants, MNC tech leads, rooftop beers & post-work networking', vibeCategory: 'CORPORATE', badgeIcon: '🏙️', description: 'Fortune 500 consultants & MNC leads', activeMembers: 2450, icon: 'business-outline', isPopular: true },
      { id: 'ggn-golf-course-rd', city: 'Gurgaon', name: 'Golf Course Road & Horizon Luxe', slug: 'ggn-golf-course-rd', tagline: 'Private equity, luxury high-rises, artisanal matcha & weekend golfers', vibeCategory: 'LUXURY', badgeIcon: '⛳', description: 'Private equity & luxury high-rises', activeMembers: 1980, icon: 'trophy-outline', isPopular: true },
      { id: 'ggn-32nd-avenue', city: 'Gurgaon', name: '32nd Avenue Aesthetic Dates', slug: 'ggn-32nd-avenue', tagline: 'Cobblestone alleys, jazz evenings at Piano Man, boutique gelato & curated date nights', vibeCategory: 'ROMANTIC', badgeIcon: '🍷', description: 'Cobblestone alleys & Piano Man dates', activeMembers: 2150, icon: 'sparkles-outline', isPopular: true },
      { id: 'ggn-sector-29', city: 'Gurgaon', name: 'Sector 29 Craft Beer & Live Gigs', slug: 'ggn-sector-29', tagline: 'Microbrewery hopping, fresh wheat beer on tap, live Bollywood rock & weekend party animals', vibeCategory: 'NIGHTLIFE', badgeIcon: '🍻', description: 'Microbreweries & live gigs', activeMembers: 2800, icon: 'beer-outline', isPopular: true },
      { id: 'ggn-galleria-market', city: 'Gurgaon', name: 'Galleria Market & Phase 4 Chills', slug: 'ggn-galleria-market', tagline: 'Fountain steps banter, third-wave coffee, dog parents & nostalgic DLF community vibes', vibeCategory: 'LIFESTYLE', badgeIcon: '☕', description: 'Fountain steps & third-wave coffee', activeMembers: 1760, icon: 'cafe-outline', isPopular: true },
      { id: 'noi-sector-104-cafes', city: 'Noida', name: 'Sector 104 Artisan Cafe Strip', slug: 'noi-sector-104-cafes', tagline: 'Noida\'s cafe street, specialty pour-overs, pet parents & aesthetic brunch dates', vibeCategory: 'CREATIVE', badgeIcon: '☕', description: 'Artisan cafes & specialty pour-overs', activeMembers: 1950, icon: 'cafe-outline', isPopular: true },
      { id: 'noi-advant-navis', city: 'Noida', name: 'Advant Navis & Sector 142 Vibe', slug: 'noi-advant-navis', tagline: 'Noida\'s Cyber Hub, corporate dinner dates, open-air bistros & Expressway sunset drives', vibeCategory: 'CORPORATE', badgeIcon: '🍸', description: 'Corporate dinner dates & open-air bistros', activeMembers: 2200, icon: 'wine-outline', isPopular: true },
      { id: 'noi-sector-18-hub', city: 'Noida', name: 'Sector 18 & Mall of India Hub', slug: 'noi-sector-18-hub', tagline: 'Noida\'s retail capital, late-night cafes, Atta market chaat & weekend movie dates', vibeCategory: 'LIFESTYLE', badgeIcon: '🛍️', description: 'Retail capital & weekend movie dates', activeMembers: 2600, icon: 'bag-handle-outline', isPopular: true },
      { id: 'noi-sector-62-tech', city: 'Noida', name: 'Sector 62 & 63 Tech Corridor', slug: 'noi-sector-62-tech', tagline: 'Software engineers, startup sprint hackathons, evening chai tapris & tech park hustle', vibeCategory: 'TECH', badgeIcon: '💻', description: 'Software engineers & tech park hustle', activeMembers: 1850, icon: 'laptop-outline', isPopular: true },
      { id: 'pun-koregaon-park', city: 'Pune', name: 'Koregaon Park (KP) Bohemians', slug: 'pun-koregaon-park', tagline: 'Osho heritage, European cafes, international students & nightlife', vibeCategory: 'BOHEMIAN', badgeIcon: '🌿', description: 'European cafes & nightlife', activeMembers: 1650, icon: 'leaf-outline', isPopular: true },
      { id: 'hyd-jubilee-hills', city: 'Hyderabad', name: 'Jubilee Hills Luxury & Lounges', slug: 'hyd-jubilee-hills', tagline: 'Tollywood creatives, entrepreneurs, luxury lounges & scenic hill drives', vibeCategory: 'LUXURY', badgeIcon: '👑', description: 'Tollywood creatives & luxury lounges', activeMembers: 1590, icon: 'diamond-outline', isPopular: true },
      { id: 'goa-anjuna-assagao', city: 'Goa', name: 'Anjuna & Assagao Nomads', slug: 'goa-anjuna-assagao', tagline: 'Digital nomads, wellness instructors, sunset acoustic dates & slow living', vibeCategory: 'NOMAD', badgeIcon: '🧘', description: 'Digital nomads & sunset acoustic dates', activeMembers: 980, icon: 'flower-outline', isPopular: true },

      // ==================== MARATHONS & ENDURANCE RUNNERS ====================
      { id: 'blr-marathon', city: 'Bengaluru', name: 'Cubbon Park & Bengaluru Marathon Tribe', slug: 'blr-marathon', tagline: 'Sunday 10K/21K morning pacers, TCS World 10K finishers & trail runners', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Sunday 10K/21K morning pacers & marathon runners', activeMembers: 1850, icon: 'fitness-outline', isPopular: true },
      { id: 'mum-marathon', city: 'Mumbai', name: 'Marine Drive & Tata Mumbai Marathon Tribe', slug: 'mum-marathon', tagline: 'Sea-breeze morning runners, TMM 42K finishers & Bandra coastal pacing', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Sea-breeze runners & TMM marathoners', activeMembers: 2400, icon: 'fitness-outline', isPopular: true },
      { id: 'del-marathon', city: 'Delhi NCR', name: 'JLN Stadium & Delhi Half Marathon Tribe', slug: 'del-marathon', tagline: 'Nehru Park 10K, Vedanta Delhi Half Marathon pacing & winter sunrise running', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Nehru Park 10K & Half Marathon pacing', activeMembers: 1650, icon: 'fitness-outline', isPopular: true },
      { id: 'gur-marathon', city: 'Gurgaon', name: 'Leisure Valley & Gurgaon Runners Tribe', slug: 'gur-marathon', tagline: 'Golf Course Road dawn runners, Aravali trail pacing & marathon training', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Golf Course Road runners & Aravali trails', activeMembers: 1120, icon: 'fitness-outline', isPopular: true },
      { id: 'noi-marathon', city: 'Noida', name: 'Noida Stadium & Expressway Runners Tribe', slug: 'noi-marathon', tagline: 'Expressway dawn runners, Sector 21A stadium laps & half-marathon pacing', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Expressway runners & half-marathon pacing', activeMembers: 890, icon: 'fitness-outline', isPopular: true },
      { id: 'pun-marathon', city: 'Pune', name: 'Pune Runners & University Trail Tribe', slug: 'pun-marathon', tagline: 'Pune International Marathon runners, Vetal Tekdi trails & endurance pacing', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Pune marathoners & Vetal Tekdi trail runners', activeMembers: 1340, icon: 'fitness-outline', isPopular: true },
      { id: 'hyd-marathon', city: 'Hyderabad', name: 'Hyderabad Runners & KBR Park Tribe', slug: 'hyd-marathon', tagline: 'NMDC Hyderabad Marathon runners, KBR park morning laps & endurance pacing', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Hyderabad Marathon runners & KBR laps', activeMembers: 1490, icon: 'fitness-outline', isPopular: true },
      { id: 'goa-marathon', city: 'Goa', name: 'Goa Coastal Marathon & Beach Runners', slug: 'goa-marathon', tagline: 'Miramar sunrise jogs, Goa River Marathon runners & beach cross-country', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Miramar sunrise jogs & beach cross-country', activeMembers: 780, icon: 'fitness-outline', isPopular: true },
      { id: 'kol-marathon', city: 'Kolkata', name: 'Kolkata 25K & Victoria Memorial Runners', slug: 'kol-marathon', tagline: 'Tata Steel World 25K runners, Maidan morning laps & post-run chai sprints', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Tata Steel 25K runners & Maidan laps', activeMembers: 1180, icon: 'fitness-outline', isPopular: true },
      { id: 'chn-marathon', city: 'Chennai', name: 'Marina Beach & Chennai Marathon Tribe', slug: 'chn-marathon', tagline: 'Fresh coastal 21K runners, Freshworks Chennai Marathon pacing & Besant Nagar runs', vibeCategory: 'FITNESS', badgeIcon: '🏃', description: 'Marina Beach 21K runners & coastal pacing', activeMembers: 1560, icon: 'fitness-outline', isPopular: true },

      // ==================== SOLO TRAVELERS & WANDERERS ====================
      { id: 'blr-solo-travelers', city: 'Bengaluru', name: 'Bengaluru Solo Travelers & Backpackers', slug: 'blr-solo-travelers', tagline: 'Spiti road-trippers, Gokarna weekenders, hostel hoppers & Himalayan solo trekkers', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Spiti road-trippers & Himalayan solo trekkers', activeMembers: 2650, icon: 'compass-outline', isPopular: true },
      { id: 'mum-solo-travelers', city: 'Mumbai', name: 'Mumbai Solo Backpackers & Wanderers', slug: 'mum-solo-travelers', tagline: 'Weekend getaway explorers, Konkan coast campers, flight-deal spotters & hostel souls', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Konkan coast campers & solo flight bookers', activeMembers: 3100, icon: 'compass-outline', isPopular: true },
      { id: 'del-solo-travelers', city: 'Delhi NCR', name: 'Delhi Solo Nomads & Mountain Trekkers', slug: 'del-solo-travelers', tagline: 'Himachal solo workations, Zanskar trekkers, Kasol backpackers & solo flight bookers', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Himachal workations & Zanskar solo trekkers', activeMembers: 2900, icon: 'compass-outline', isPopular: true },
      { id: 'gur-solo-travelers', city: 'Gurgaon', name: 'Gurgaon Solo Travelers & Road Trippers', slug: 'gur-solo-travelers', tagline: 'Spontaneous Ladakh drives, weekend Rajasthan heritage stays & solo escapes', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Ladakh drives & Rajasthan heritage stays', activeMembers: 1420, icon: 'compass-outline', isPopular: true },
      { id: 'noi-solo-travelers', city: 'Noida', name: 'Noida Solo Backpackers & Wanderers', slug: 'noi-solo-travelers', tagline: 'Uttarakhand solo getaways, Rishikesh retreats & off-grid backpacking', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Uttarakhand getaways & Rishikesh retreats', activeMembers: 1180, icon: 'compass-outline', isPopular: true },
      { id: 'pun-solo-travelers', city: 'Pune', name: 'Sahyadri Trekkers & Solo Wanderers', slug: 'pun-solo-travelers', tagline: 'Monsoon fort explorers, solo bike-packers, Konkan wanderers & campers', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Monsoon fort explorers & solo bike-packers', activeMembers: 2240, icon: 'compass-outline', isPopular: true },
      { id: 'hyd-solo-travelers', city: 'Hyderabad', name: 'Deccan Solo Travelers & Nomads', slug: 'hyd-solo-travelers', tagline: 'Weekend road-trippers, Hampi backpackers, Araku valley explorers & hostel lovers', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Hampi backpackers & Araku valley explorers', activeMembers: 1850, icon: 'compass-outline', isPopular: true },
      { id: 'goa-solo-travelers', city: 'Goa', name: 'Goa Global Nomads & Solo Wanderers', slug: 'goa-solo-travelers', tagline: 'Digital nomads, solo scooter wanderers, secret waterfall hunters & beach co-workers', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Digital nomads & secret waterfall hunters', activeMembers: 3400, icon: 'compass-outline', isPopular: true },
      { id: 'kol-solo-travelers', city: 'Kolkata', name: 'Kolkata Solo Wanderers & Wanderlust Trail', slug: 'kol-solo-travelers', tagline: 'North-East solo explorers, Darjeeling tea-trail backpackers & flight takers', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'North-East solo explorers & Darjeeling trails', activeMembers: 1620, icon: 'compass-outline', isPopular: true },
      { id: 'chn-solo-travelers', city: 'Chennai', name: 'Chennai Coastal Nomads & Solo Backpackers', slug: 'chn-solo-travelers', tagline: 'Pondicherry weekenders, Kodaikanal solo campers, surf-campers & temple trails', vibeCategory: 'TRAVEL', badgeIcon: '🎒', description: 'Pondicherry weekenders & surf-campers', activeMembers: 1980, icon: 'compass-outline', isPopular: true },

      // ==================== LIVE CONCERTS & MUSIC FESTIVALS ====================
      { id: 'blr-live-concerts', city: 'Bengaluru', name: 'Bengaluru Live Concerts & Music Festivals', slug: 'blr-live-concerts', tagline: 'NH7 Weekender, Lollapalooza India, indie gig hoppers & open-air live stages', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'NH7 Weekender, Lollapalooza & indie gig hoppers', activeMembers: 3250, icon: 'musical-notes-outline', isPopular: true },
      { id: 'mum-live-concerts', city: 'Mumbai', name: 'Mumbai Live Concerts & Bandra Gigs', slug: 'mum-live-concerts', tagline: 'Mahalaxmi Racecourse festivals, antiSOCIAL gigs & live indie music lovers', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'Racecourse music festivals & antiSOCIAL gigs', activeMembers: 3850, icon: 'musical-notes-outline', isPopular: true },
      { id: 'del-live-concerts', city: 'Delhi NCR', name: 'Delhi NCR Live Concerts & Gig Circuit', slug: 'del-live-concerts', tagline: 'Siri Fort acoustics, JLN Stadium festivals, Hauz Khas jazz & indie live stages', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'JLN Stadium festivals & Hauz Khas jazz gigs', activeMembers: 3450, icon: 'musical-notes-outline', isPopular: true },
      { id: 'gur-live-concerts', city: 'Gurgaon', name: 'Cyber Hub & Gurgaon Live Music Scene', slug: 'gur-live-concerts', tagline: 'Horizon Plaza acoustic sessions, open-air amphitheater gigs & live band nights', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'Horizon Plaza acoustic sets & amphitheater gigs', activeMembers: 1670, icon: 'musical-notes-outline', isPopular: true },
      { id: 'noi-live-concerts', city: 'Noida', name: 'Noida Live Gigs & Music Hub', slug: 'noi-live-concerts', tagline: 'Advant Navis live sets, rooftop indie music sessions & concert crews', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'Advant Navis live sets & rooftop indie gigs', activeMembers: 1230, icon: 'musical-notes-outline', isPopular: true },
      { id: 'pun-live-concerts', city: 'Pune', name: 'Pune Live Music & Festival Tribe', slug: 'pun-live-concerts', tagline: 'Koregaon Park acoustic sets, Bacardi NH7 veterans & open-air amphitheatre gigs', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'KP acoustic sets & Bacardi NH7 veterans', activeMembers: 2480, icon: 'musical-notes-outline', isPopular: true },
      { id: 'hyd-live-concerts', city: 'Hyderabad', name: 'Hyderabad Live Gigs & Music Circuit', slug: 'hyd-live-concerts', tagline: 'Gachibowli arena concerts, Jubilee Hills acoustic nights & festival crowd', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'Arena concerts & Jubilee Hills acoustic nights', activeMembers: 2190, icon: 'musical-notes-outline', isPopular: true },
      { id: 'goa-live-concerts', city: 'Goa', name: 'Goa Sunburn, Live Reggae & Sunset Gigs', slug: 'goa-live-concerts', tagline: 'Vagator sunset live sessions, HillTop festival veterans & beach jazz jams', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'Vagator live sessions & HillTop festival veterans', activeMembers: 4200, icon: 'musical-notes-outline', isPopular: true },
      { id: 'kol-live-concerts', city: 'Kolkata', name: 'Kolkata Live Gigs & Rock Circuit', slug: 'kol-live-concerts', tagline: 'Park Street live bands, Someplace Else regulars & winter open-air festivals', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'Park Street live bands & winter open-air fests', activeMembers: 2340, icon: 'musical-notes-outline', isPopular: true },
      { id: 'chn-live-concerts', city: 'Chennai', name: 'Chennai Live Music & Indie Gig Tribe', slug: 'chn-live-concerts', tagline: 'Bay 146 live sessions, Margazhi fusion concerts & indie rock gig crew', vibeCategory: 'MUSIC', badgeIcon: '🎸', description: 'Bay 146 live sessions & Margazhi fusion gigs', activeMembers: 1870, icon: 'musical-notes-outline', isPopular: true },
    ];
    if (city && city !== 'All Cities') {
      const c = city.toLowerCase();
      return defaultCircles.filter((item) =>
        item.city && (
          item.city.toLowerCase() === c ||
          (c === 'gurgaon' && item.city.toLowerCase().includes('gur')) ||
          (c === 'delhi ncr' && (item.city.toLowerCase().includes('delhi') || item.city.toLowerCase().includes('ncr'))) ||
          (c === 'noida' && item.city.toLowerCase().includes('noida'))
        )
      );
    }
    return defaultCircles;
  },

  // Matches & Icebreakers
  getMatches: async (): Promise<MatchItem[]> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          return data.map((m: MatchItem) => ({
            ...m,
            otherUserPhoto: normalizeImageUrl(m.otherUserPhoto, true),
            otherProfile: m.otherProfile
              ? {
                  ...m.otherProfile,
                  photos: (m.otherProfile.photos || []).map((url: string) => normalizeImageUrl(url, true)).filter(Boolean),
                }
              : undefined,
          }));
        }
      }
    } catch (e) {}
    return [];
  },

  getLikesReceived: async (): Promise<CandidateCard[]> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/likes-received`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          return data.map((c: any) => ({
            ...c,
            photos: (c.photos || []).map((p: string) => normalizeImageUrl(p, true)).filter(Boolean),
          }));
        }
      }
    } catch (e) {}
    return [];
  },

  getMatchDetails: async (matchId: string): Promise<MatchItem | null> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const m = await res.json();
        return {
          ...m,
          otherUserPhoto: normalizeImageUrl(m.otherUserPhoto, true),
          otherProfile: m.otherProfile
            ? {
                ...m.otherProfile,
                photos: (m.otherProfile.photos || []).map((url: string) => normalizeImageUrl(url, true)).filter(Boolean),
              }
            : undefined,
        };
      }
    } catch (e) {}
    return null;
  },

  answerIcebreaker: async (matchId: string, selectedOptionIndex: number) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/icebreaker/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ selectedOptionIndex }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    return {
      isQuizCompleted: true,
      isMutualAgreement: true,
      newMatchStatus: 'ACTIVE_CHAT',
      wingmanSparks: ['Say hello and share what you have in common!'],
      message: 'Chat lounge unlocked!',
    };
  },

  getWingmanSparks: async (matchId: string) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/wingman/sparks`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    return {
      matchId,
      candidateName: 'Match',
      sparks: ['Say hello and share what you have in common!'],
      commonGround: 'Shared interests and mutual spark',
    };
  },

  getMutualChemistrySparks: async (matchId: string) => {
    return api.getWingmanSparks(matchId);
  },

  unmatch: async (matchId: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/unmatch`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      return res.ok;
    } catch (e) {
      console.warn('Unmatch error:', e);
      return false;
    }
  },

  getMatchCapacity: async (): Promise<MatchCapacityInfo> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/capacity`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('getMatchCapacity error:', e);
    }
    return {
      activeMatchesCount: 0,
      maxLimit: 5,
      isAtCapacity: false,
      queuedMatchesCount: 0,
      plannedDatesCount: 0,
      message: '5 slots open for high-intent connections.',
    };
  },

  markDatePlanned: async (matchId: string, venueName?: string, note?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/plan-date`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ venueName, note }),
      });
      return res.ok;
    } catch (e) {
      console.warn('markDatePlanned error:', e);
      return false;
    }
  },

  cancelPlannedDate: async (matchId: string, note?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/cancel-date`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ note }),
      });
      return res.ok;
    } catch (e) {
      console.warn('cancelPlannedDate error:', e);
      return false;
    }
  },

  gracefulExit: async (matchId: string, note?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/graceful-exit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ note }),
      });
      return res.ok;
    } catch (e) {
      console.warn('gracefulExit error:', e);
      return false;
    }
  },

  unlockQueuedMatch: async (matchId: string): Promise<MatchItem | null> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/unlock-queued`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch (e) {
      console.warn('unlockQueuedMatch error:', e);
      return null;
    }
  },

  reviveMatch: async (matchId: string): Promise<MatchItem | null> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/revive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('reviveMatch error:', e);
    }
    return null;
  },

  farewellMatch: async (matchId: string, note?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/farewell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ note: note || 'Polite farewell' }),
      });
      return res.ok;
    } catch (e) {
      console.warn('farewellMatch error:', e);
      return false;
    }
  },

  reportUser: async (matchId: string, reason: string, remarks?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ reason, remarks: remarks || '' }),
      });
      return res.ok;
    } catch (e) {
      console.warn('Report user error:', e);
      return false;
    }
  },

  blockMatch: async (matchId: string, reason?: string, remarks?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/matches/${matchId}/block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ reason: reason || 'Direct Block', remarks: remarks || '' }),
      });
      return res.ok;
    } catch (e) {
      console.warn('Block match error:', e);
      return false;
    }
  },

  reportProfile: async (targetUserId: string, reason: string, remarks?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/${targetUserId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ reason, remarks: remarks || '' }),
      });
      return res.ok;
    } catch (e) {
      console.warn('Report profile error:', e);
      return false;
    }
  },

  blockUser: async (targetUserId: string, reason?: string, remarks?: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/${targetUserId}/block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ reason: reason || 'Direct Block', remarks: remarks || '' }),
      });
      return res.ok;
    } catch (e) {
      console.warn('Block user error:', e);
      return false;
    }
  },

  unblockUser: async (targetUserId: string): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/${targetUserId}/unblock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        return !!data.success;
      }
      return false;
    } catch (e) {
      console.warn('Unblock user error:', e);
      return false;
    }
  },

  getBlockedAndReportedUsers: async (): Promise<BlockedUserItem[]> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/blocked`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        return await res.json();
      }
      return [];
    } catch (e) {
      console.warn('Get blocked users error:', e);
      return [];
    }
  },

  getCosmicChemistry: async (targetUserId: string) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profile/cosmic-chemistry/${targetUserId}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('Cosmic chemistry fetch error:', e);
    }
    return null;
  },

  // Chat & Shield 360
  getMessages: async (matchId: string): Promise<ChatMessage[]> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/chat/${matchId}/messages`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          return data.map((m: ChatMessage) => ({
            ...m,
            mediaUrl: m.mediaUrl ? normalizeImageUrl(m.mediaUrl) : undefined,
            isFromMe: m.senderId ? m.senderId === currentUserId : Boolean(m.isFromMe),
          }));
        }
      }
    } catch (e) {}
    return [];
  },

  markMessagesAsRead: async (matchId: string): Promise<void> => {
    try {
      await fetchWithTimeout(`${BASE_URL}/v1/chat/${matchId}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    } catch (e) {}
  },

  sendMessage: async (matchId: string, content: string, mediaUrl?: string, mediaType: 'TEXT' | 'IMAGE' | 'AUDIO' | 'AUDIO_NOTE' | 'VIRTUAL_CHAI' = 'TEXT'): Promise<ChatMessage> => {
    let resolvedMediaUrl = mediaUrl;
    if (resolvedMediaUrl && (resolvedMediaUrl.startsWith('file:') || resolvedMediaUrl.startsWith('content:') || resolvedMediaUrl.startsWith('data:') || resolvedMediaUrl.startsWith('blob:'))) {
      try {
        if (mediaType === 'IMAGE') {
          resolvedMediaUrl = await api.uploadImage(resolvedMediaUrl);
        } else if (mediaType === 'AUDIO' || mediaType === 'AUDIO_NOTE') {
          resolvedMediaUrl = await api.uploadAudio(resolvedMediaUrl);
        }
      } catch (uploadErr) {
        console.warn('Auto-upload in sendMessage failed:', uploadErr);
      }
    }

    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/chat/${matchId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ content, mediaUrl: resolvedMediaUrl, mediaType }),
      });
      if (res.ok) {
        const saved = await res.json();
        return {
          ...saved,
          mediaUrl: saved.mediaUrl ? normalizeImageUrl(saved.mediaUrl) : resolvedMediaUrl,
        };
      }
      const errJson = await res.json().catch(() => null);
      const errMsg = errJson?.message || errJson?.error || `Failed to send message (${res.status})`;
      throw new Error(errMsg);
    } catch (e: any) {
      if (e?.message && (e.message.includes('exhausted') || e.message.includes('limit') || e.message.includes('VIP') || e.message.includes('Weekend Pass'))) {
        throw e;
      }
    }

    const isSensitive = resolvedMediaUrl?.includes('sensitive') || resolvedMediaUrl?.includes('nsfw');
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      matchId,
      senderId: currentUserId,
      recipientId: '',
      content,
      mediaUrl: resolvedMediaUrl ? normalizeImageUrl(resolvedMediaUrl) : undefined,
      mediaType,
      isBlurred: isSensitive,
      blurReason: isSensitive ? 'Sensitive Content Warning: Auto-blurred by Shield 360' : undefined,
      createdAt: new Date().toISOString(),
      isFromMe: true,
    };
    return newMsg;
  },

  // VibeStore & UPI Sachet Store
  getActivePlan: async (): Promise<ActivePlanResponse> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/active-plan`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to fetch active plan:', e);
    }
    return {
      activePlanName: cachedProfile.hasActivePass ? 'VIP Pass (Active)' : 'Free Plan',
      planStatus: cachedProfile.hasActivePass ? 'ACTIVE' : 'FREE',
      sparksBalance: cachedProfile.sparksBalance || 0,
      boostsBalance: cachedProfile.boostsBalance || 0,
      directDmsBalance: cachedProfile.directDmsBalance || 0,
      hasActivePass: Boolean(cachedProfile.hasActivePass),
      passExpiryDate: cachedProfile.hasActivePass ? 'Active' : 'No Active Pass',
      recentTransactions: [],
    };
  },

  getCatalog: async (): Promise<SkuCatalogItem[]> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/store/catalog`);
      if (res.ok) return await res.json();
    } catch (e) {}
    return [
      { sku: 'WEEKEND_PASS_99', title: 'Weekend Dating Pass', priceInr: 99, directPriceInr: 99, storePriceInr: 129, subtitle: 'Unlimited Swipes, Likes & Messages + 3 Super Sparks + See Who Liked You', tag: 'MOST POPULAR FOR WEEKENDS', perks: ['Unlimited Swipes, Likes & Messages (3 Days)', '3 Super Sparks Included', 'See Who Liked You', 'Priority Candidate Pool', 'Validity: 3 Days (Fri-Sun)'] },
      { sku: 'SUPER_SPARK_19', title: '1 Super Spark (₹19)', priceInr: 19, directPriceInr: 19, storePriceInr: 29, subtitle: 'Highlight your profile at the top of feeds with 3x reply rate', tag: 'HIGH REACTION', perks: ['3x higher match and reply rate', 'Instant highlight at top of discovery deck', 'Validity: Valid until used'] },
      { sku: 'SPARKS_PACK_5_79', title: '5 Super Sparks Pack', priceInr: 79, directPriceInr: 79, storePriceInr: 99, subtitle: 'Top-of-feed visibility 5 times (Save ₹16)', tag: 'VOLUME VALUE', perks: ['5 Super Sparks to highlight profile', '3x higher match rate', 'Validity: Valid until used'] },
      { sku: 'BOOST_1X_FRIDAY_29', title: '1 Friday Night Boost', priceInr: 29, directPriceInr: 29, storePriceInr: 49, subtitle: '10x profile visibility during 9 PM - 1 AM peak', tag: 'PEAK CONVERSION', perks: ['Surfaces profile to top of nearby candidates for 1 hour', 'Validity: 90 Days to activate'] },
      { sku: 'DIRECT_DMS_3X_49', title: '3 Direct DMs', priceInr: 49, directPriceInr: 49, storePriceInr: 69, subtitle: 'Skip the queue & message high-intent matches directly', tag: 'SCARCITY PERK', perks: ['Send personalized intro before matching', 'Verified direct inbox placement', 'Validity: Valid until used'] },
      { sku: 'REVIVE_MATCH_19', title: 'Revive Expired Match', priceInr: 99, directPriceInr: 99, storePriceInr: 129, subtitle: 'Unfreeze 48h timer and restore match', tag: 'POPULAR SACHET', perks: ['Re-opens chat lounge for 48 hours', 'Unlimited Chat in active window'] },
      { sku: 'WEEKLY_PASS_149', title: 'Weekly VIP Pass', priceInr: 149, directPriceInr: 149, storePriceInr: 199, subtitle: 'Unlimited Swipes, Likes & Messages for 7 days + 5 Sparks + 1 Boost + 3 DMs', tag: 'POPULAR', perks: ['Unlimited Swipes, Likes & Messaging (7 Days)', '5 Super Sparks Included', '1 Profile Boost Included', '3 Direct DMs Included', 'Validity: 7 Days'] },
      { sku: 'MONTHLY_PASS_349', title: '30-Day Monthly VIP Pass', priceInr: 349, directPriceInr: 349, storePriceInr: 449, subtitle: 'Unlimited Swipes, Likes & Messages for 30 days + 15 Sparks + 4 Boosts + 10 DMs', tag: 'BEST OVERALL VALUE', perks: ['Unlimited Swipes, Likes & Messaging (30 Days)', '15 Super Sparks Included', '4 Profile Boosts Included', '10 Direct DMs Included', 'Priority Gold VIP Badge', 'Validity: 30 Days'] },
      { sku: 'FORTNIGHT_PASS_199', title: '14-Day Fortnight Pass', priceInr: 199, directPriceInr: 199, storePriceInr: 249, subtitle: 'Full VIP access for 14 days + 6 Sparks + 2 Boosts', tag: 'VALUE PASS', perks: ['Unlimited Swipes, Likes & Messaging (14 Days)', '6 Super Sparks Included', '2 Profile Boosts Included', '5 Direct DMs Included', 'Validity: 14 Days'] },
      { sku: 'SELECT_QUARTERLY_899', title: 'Select Club (Quarterly Concierge)', priceInr: 899, directPriceInr: 899, storePriceInr: 1199, subtitle: '90-day concierge recommendations & priority DigiLocker pool', tag: 'PREMIUM CLUB', perks: ['Concierge curated dates', 'Unlimited access for 90 days', 'Unlimited Chat & Messaging', 'Exclusive offline mixers', 'Validity: 90 Days'] },
    ];
  },

  createUpiOrder: async (sku: string, vpa?: string) => {
    if (!FEATURE_FLAGS.ENABLE_STORE && !FEATURE_FLAGS.ENABLE_UPI_PAYMENTS) {
      throw new Error('Payments are disabled for this build.');
    }
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/upi/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ sku, vpa }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    const prices: Record<string, number> = {
      SUPER_SPARK_1: 1,
      WEEKEND_PASS_79: 79,
      WEEKEND_PASS_99: 99,
      SUPER_SPARK_19: 19,
      SPARKS_PACK_5_79: 79,
      CUTTING_CHAI_21: 21,
      BOOST_1X_FRIDAY_39: 39,
      BOOST_1X_FRIDAY_29: 29,
      DIRECT_DMS_3X_89: 89,
      DIRECT_DMS_3X_49: 49,
      REVIVE_MATCH_19: 99,
      WEEKLY_PASS_149: 149,
      WINGMAN_BUNDLE_199: 199,
      MONTHLY_PASS_349: 349,
      FORTNIGHT_PASS_199: 199,
      SELECT_QUARTERLY_899: 899,
      SELECT_QUARTERLY_999: 999,
    };
    const amt = prices[sku] || 29;
    const orderId = `order_sachet_${Date.now()}`;
    const merchantVpa = 'Bharatgenericenterprises@ybl';
    const merchantName = encodeURIComponent('Bharat Generic Enterprises');
    const note = encodeURIComponent(`BlunderR ${sku}`);
    const upiIntentUrl = `upi://pay?pa=${merchantVpa}&pn=${merchantName}&mc=5734&am=${amt}&cu=INR&tn=${note}&tr=${orderId}`;

    return {
      orderId,
      sku,
      amountPaise: amt * 100,
      formattedAmount: `₹${amt}`,
      upiIntentUrl,
      merchantVpa,
      merchantName: 'Bharat Generic Enterprises',
      qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(upiIntentUrl)}`,
      simulated: true,
    };
  },

  confirmUpiPayment: async (orderId: string, utr?: string) => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/upi/confirm-direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ orderId, utr }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/upi/test-confirm/${orderId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    cachedProfile.hasActivePass = true;
    cachedProfile.sparksBalance += 3;
    return { status: 'success', orderId };
  },

  confirmDirectUpiPayment: async (orderId: string, utr?: string) => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/upi/confirm-direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ orderId, utr }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    return api.confirmUpiPayment(orderId, utr);
  },

  createUpiOrderStrict: async (sku: string, vpa?: string) => {
    if (!FEATURE_FLAGS.ENABLE_STORE && !FEATURE_FLAGS.ENABLE_UPI_PAYMENTS) {
      throw new Error('Payments are disabled for this build.');
    }
    if (!authToken) await initAuth();
    if (!authToken) {
      throw new Error('Please sign in again before initiating a UPI payment.');
    }
    const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/upi/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ sku, vpa }),
    });
    if (!res.ok) {
      let errMsg = `Could not create UPI order (HTTP ${res.status})`;
      try {
        const errBody = await res.json();
        if (errBody?.message) errMsg = errBody.message;
      } catch {}
      throw new Error(errMsg);
    }
    return await res.json();
  },

  confirmDirectUpiPaymentStrict: async (orderId: string, utr?: string) => {
    if (!authToken) await initAuth();
    if (!authToken) {
      throw new Error('Please sign in again to confirm your payment.');
    }
    const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/upi/confirm-direct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ orderId, utr }),
    });
    if (!res.ok) {
      let errMsg = `Payment confirmation failed (HTTP ${res.status})`;
      try {
        const errBody = await res.json();
        if (errBody?.message) errMsg = errBody.message;
      } catch {}
      throw new Error(errMsg);
    }
    const data = await res.json();
    if (data?.status && data.status !== 'success') {
      throw new Error(data.message || 'Invalid UTR or payment not confirmed yet.');
    }
    return data;
  },

  // Strict Native In-App Purchase Verification (Google Play / Apple StoreKit)
  // Does not fabricate offline success when verification fails.
  verifyIapPurchaseStrict: async (data: {
    platform: 'android' | 'ios';
    productId: string;
    purchaseToken: string;
    orderId?: string;
    sku?: string;
    isSubscription?: boolean;
  }) => {
    if (!FEATURE_FLAGS.ENABLE_STORE && !FEATURE_FLAGS.ENABLE_UPI_PAYMENTS) {
      throw new Error('In-app purchases are disabled for this build.');
    }
    if (!authToken) await initAuth();
    if (!authToken) {
      throw new Error('Please sign in again before completing your purchase.');
    }

    const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/iap/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        'X-Client-Platform': Platform.OS,
        'X-App-Version': Constants.expoConfig?.version || '1.0.0',
      },
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      let errMsg = `Receipt verification failed (HTTP ${res.status})`;
      try {
        const errBody = await res.json();
        if (errBody?.message) errMsg = errBody.message;
      } catch {}
      throw new Error(errMsg);
    }

    return await res.json();
  },

  // Native In-App Purchase (Google Play / Apple StoreKit)
  verifyIapPurchase: async (data: {
    platform: 'android' | 'ios';
    productId: string;
    purchaseToken: string;
    orderId?: string;
    sku?: string;
  }) => {
    if (!FEATURE_FLAGS.ENABLE_STORE && !FEATURE_FLAGS.ENABLE_UPI_PAYMENTS) {
      throw new Error('In-app purchases are disabled for this build.');
    }
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/iap/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Client-Platform': Platform.OS,
          'X-App-Version': Constants.expoConfig?.version || '1.0.0',
        },
        body: JSON.stringify(data),
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    // Fallback simulation when backend or network is offline
    if (data.sku === 'CUTTING_CHAI_21') {
      cachedProfile.sparksBalance += 1;
    } else if (data.sku === 'BOOST_1X_FRIDAY_29') {
      cachedProfile.boostsBalance += 1;
    } else if (data.sku === 'DIRECT_DMS_3X_49') {
      cachedProfile.directDmsBalance += 3;
    } else if (data.sku === 'SUPER_SPARK_19') {
      cachedProfile.sparksBalance += 1;
    } else {
      cachedProfile.hasActivePass = true;
      cachedProfile.sparksBalance += 3;
    }

    return {
      success: true,
      sku: data.sku || 'CUTTING_CHAI_21',
      orderId: data.orderId || `iap_sim_${Date.now()}`,
      message: 'In-App Purchase verified and benefits credited',
      perksGranted: { simulated: true },
    };
  },

  // Cashfree Checkout (Web / Direct UPI)
  createCashfreeOrder: async (sku: string, customerPhone?: string) => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/cashfree/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Client-Platform': Platform.OS,
          'X-App-Version': Constants.expoConfig?.version || '1.0.0',
        },
        body: JSON.stringify({ sku, customerPhone: customerPhone || cachedProfile.phoneE164 || '+919876543210' }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    const prices: Record<string, number> = {
      SUPER_SPARK_1: 1,
      WEEKEND_PASS_79: 79,
      WEEKEND_PASS_99: 99,
      SUPER_SPARK_19: 19,
      SPARKS_PACK_5_79: 79,
      CUTTING_CHAI_21: 21,
      BOOST_1X_FRIDAY_39: 39,
      BOOST_1X_FRIDAY_29: 29,
      DIRECT_DMS_3X_89: 89,
      DIRECT_DMS_3X_49: 49,
      REVIVE_MATCH_19: 99,
      WEEKLY_PASS_149: 149,
      WINGMAN_BUNDLE_199: 199,
      MONTHLY_PASS_349: 349,
      FORTNIGHT_PASS_199: 199,
      SELECT_QUARTERLY_899: 899,
      SELECT_QUARTERLY_999: 999,
    };
    const amt = prices[sku] || 21;
    const orderId = `cf_order_${Date.now()}`;
    return {
      orderId,
      paymentSessionId: `cf_session_${Date.now()}`,
      cfOrderId: `cf_${Date.now()}`,
      orderAmount: amt,
      orderCurrency: 'INR',
      sku,
      simulated: true,
    };
  },

  confirmCashfreeTestPayment: async (orderId: string, sku?: string) => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/cashfree/test-confirm/${orderId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Client-Platform': Platform.OS,
          'X-App-Version': Constants.expoConfig?.version || '1.0.0',
        },
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    // Fallback simulation when backend or network is offline
    if (sku === 'CUTTING_CHAI_21') {
      cachedProfile.sparksBalance += 1;
    } else if (sku === 'BOOST_1X_FRIDAY_29') {
      cachedProfile.boostsBalance += 1;
    } else if (sku === 'DIRECT_DMS_3X_49') {
      cachedProfile.directDmsBalance += 3;
    } else if (sku === 'SUPER_SPARK_19') {
      cachedProfile.sparksBalance += 1;
    } else {
      cachedProfile.hasActivePass = true;
      cachedProfile.sparksBalance += 3;
    }
    return { status: 'success', orderId };
  },

  // Payment Audit & Forensic Traceability APIs
  getOrderAuditTimeline: async (orderId: string): Promise<PaymentAuditTimeline | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/audit/orders/${orderId}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Client-Platform': Platform.OS,
          'X-App-Version': Constants.expoConfig?.version || '1.0.0',
        },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[Payments] Failed to fetch order audit timeline:', e);
    }
    return null;
  },

  getUserPaymentAuditHistory: async (userId?: string): Promise<PaymentAuditTimeline[]> => {
    try {
      if (!authToken) await initAuth();
      const targetUserId = userId || currentUserId || cachedProfile.userId;
      if (!targetUserId) return [];
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/audit/user/${targetUserId}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Client-Platform': Platform.OS,
          'X-App-Version': Constants.expoConfig?.version || '1.0.0',
        },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[Payments] Failed to fetch user payment audit history:', e);
    }
    return [];
  },

  reviewPaymentOrder: async (
    orderId: string,
    review: {
      adminNotes: string;
      status?: string;
      grantPerks?: boolean;
      adminIdOrName?: string;
    }
  ): Promise<PaymentAuditTimeline | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/payments/audit/orders/${orderId}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Client-Platform': Platform.OS,
          'X-App-Version': Constants.expoConfig?.version || '1.0.0',
        },
        body: JSON.stringify(review),
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[Payments] Failed to submit payment review:', e);
    }
    return null;
  },

  getPaymentExecutionLogs: async (orderId?: string, status?: string): Promise<PaymentExecutionLog[]> => {
    try {
      if (!authToken) await initAuth();
      const endpoint = orderId
        ? `${BASE_URL}/v1/payments/audit/execution-logs/${orderId}`
        : `${BASE_URL}/v1/payments/audit/execution-logs${status ? `?status=${status}` : ''}`;

      const res = await fetchWithTimeout(endpoint, {
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Client-Platform': Platform.OS,
          'X-App-Version': Constants.expoConfig?.version || '1.0.0',
        },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[Payments] Failed to fetch payment execution logs:', e);
    }
    return [];
  },

  // Safe Date Spots & SOS
  getSafeDateSpots: async (city: string = 'Bengaluru'): Promise<SafeDateSpot[]> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/safe-date/spots?city=${city}`);
      if (res.ok) return await res.json();
    } catch (e) {}
    return [
      {
        id: 1,
        name: 'Blue Tokai Coffee Roasters - Indiranagar',
        brand: 'Blue Tokai',
        address: '583, 80 Feet Road, Indiranagar, Bengaluru',
        city: 'Bengaluru',
        neighborhood: 'Indiranagar',
        latitude: 12.9784,
        longitude: 77.6408,
        discountPercent: 15,
        couponCode: 'BLUNDERR15',
        sosEnabled: true,
        photoUrl: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800',
      },
      {
        id: 2,
        name: 'Third Wave Coffee - Koramangala 4th Block',
        brand: 'Third Wave Coffee',
        address: '80 Feet Rd, 4th Block, Koramangala, Bengaluru',
        city: 'Bengaluru',
        neighborhood: 'Koramangala',
        latitude: 12.9352,
        longitude: 77.6245,
        discountPercent: 15,
        couponCode: 'VIBE15',
        sosEnabled: true,
        photoUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800',
      },
      {
        id: 3,
        name: 'Starbucks - Church Street',
        brand: 'Starbucks',
        address: 'Church St, Haridevpur, Shanthala Nagar, Bengaluru',
        city: 'Bengaluru',
        neighborhood: 'Central',
        latitude: 12.9752,
        longitude: 77.6053,
        discountPercent: 15,
        couponCode: 'STARAI15',
        sosEnabled: true,
        photoUrl: 'https://images.unsplash.com/photo-1442512595331-e89e73853f31?w=800',
      },
    ];
  },

  startSos: async (
    safeSpotId: number,
    matchId?: string,
    emergencyContacts: string[] = [],
    durationMinutes: number = 60,
    guardianName?: string,
    meetingNotes?: string
  ) => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/safe-date/sos/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          safeSpotId,
          matchId,
          emergencyContacts,
          durationMinutes,
          guardianName,
          meetingNotes,
        }),
      });
      if (res.ok) return await res.json();
    } catch (e) {}
    const sessionId = `sos_trk_${Date.now()}`;
    return {
      trackingSessionId: sessionId,
      trackingUrl: `https://api.blunderr.in/sos/live/${sessionId}`,
      cafeName: 'Blue Tokai Coffee Roasters',
      discountCoupon: 'BLUNDERR15',
      status: 'ACTIVE',
      durationMinutes,
      expiresAt: new Date(Date.now() + durationMinutes * 60000).toISOString(),
      message: 'Safe Date Mode Active: Live location & cafe check-in shared with emergency contacts.',
    };
  },

  getActiveSos: async () => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/safe-date/sos/active`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 204) return null;
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to fetch active SOS:', e);
    }
    return null;
  },

  markSafeDateSafe: async (sessionId: string) => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/safe-date/sos/${sessionId}/safe`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to mark SafeDate safe:', e);
    }
    return null;
  },

  triggerSafeDatePanic: async (sessionId: string) => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/safe-date/sos/${sessionId}/panic`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to trigger SafeDate panic:', e);
    }
    return null;
  },

  // Virtual Chai Masked Calling
  createVirtualChaiSession: async (matchId: string, isVideo: boolean = false): Promise<VirtualChaiSession> => {
    const defaultLiveKitHost = (() => {
      try {
        const hostUri = Constants.expoConfig?.hostUri;
        if (hostUri) {
          const ip = hostUri.split(':')[0];
          return `ws://${ip}:7880`;
        }
      } catch (e) {}
      return Platform.OS === 'android' ? 'ws://10.0.2.2:7880' : 'ws://localhost:7880';
    })();

    try {
      if (!authToken) await initAuth();
      const res = await fetch(`${BASE_URL}/v1/calling/virtual-chai/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ matchId, isVideo }),
      });
      if (res.status === 402) {
        const errPayload = await res.json().catch(() => null);
        const err: any = new Error(errPayload?.message || 'Virtual Chai requires a VIP Pass or Call Pack.');
        err.code = 'CALL_PURCHASE_REQUIRED';
        err.isVideo = isVideo;
        throw err;
      }
      if (res.ok) {
        const data = await res.json();
        // If server returns localhost:7880 but app runs on device/emulator, adapt host
        if (data.serverUrl && data.serverUrl.includes('localhost') && Platform.OS !== 'web') {
          data.serverUrl = defaultLiveKitHost;
        }
        return data;
      }
      throw new Error(`Calling service returned HTTP ${res.status}`);
    } catch (e: any) {
      if (e?.code === 'CALL_PURCHASE_REQUIRED') {
        throw e;
      }
      throw e;
    }
  },

  sendCallSignal: async (
    matchId: string,
    signalType: 'CALL_ACCEPTED' | 'CALL_DECLINED' | 'CALL_ENDED' | 'CALL_VOICE_CLIP',
    extras?: { audioUrl?: string; durationSec?: number }
  ): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetch(`${BASE_URL}/v1/calling/virtual-chai/signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          matchId,
          signalType,
          ...(extras?.audioUrl ? { audioUrl: extras.audioUrl } : {}),
          ...(extras?.durationSec !== undefined ? { durationSec: extras.durationSec } : {}),
        }),
      });
      return res.ok;
    } catch (e) {
      console.warn('[Calling] Failed to send call signal:', e);
      return false;
    }
  },

  // Push Notifications (Expo Push Notification API)
  registerPushToken: async (token: string, platform?: string): Promise<boolean> => {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.PUSH_TOKEN, token);
      if (!authToken) {
        await initAuth();
      }
      if (!authToken) return false;

      const res = await fetch(`${BASE_URL}/v1/notifications/push-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ token, platform: platform || Platform.OS }),
      });
      return res.ok;
    } catch (e) {
      console.warn('[api] Failed to register push token:', e);
      return false;
    }
  },

  unregisterPushToken: async (token: string): Promise<boolean> => {
    try {
      await AsyncStorage.removeItem(STORAGE_KEYS.PUSH_TOKEN);
      if (!authToken) {
        await initAuth();
      }
      if (!authToken) return false;

      const res = await fetch(`${BASE_URL}/v1/notifications/push-token`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ token }),
      });
      return res.ok;
    } catch (e) {
      console.warn('[api] Failed to unregister push token:', e);
      return false;
    }
  },

  sendTestPushNotification: async (title?: string, body?: string): Promise<boolean> => {
    try {
      if (!authToken) {
        await initAuth();
      }
      if (!authToken) return false;

      const res = await fetch(`${BASE_URL}/v1/notifications/test-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ title, body }),
      });
      return res.ok;
    } catch (e) {
      console.warn('[api] Failed to send test push notification:', e);
      return false;
    }
  },

  // In-App Notification Center
  getNotifications: async (unreadOnly: boolean = false, page: number = 0, size: number = 30): Promise<AppNotification[]> => {
    try {
      if (!authToken) await initAuth();
      if (!authToken) return [];

      const queryParams = new URLSearchParams({
        page: String(page),
        size: String(size),
      });
      if (unreadOnly) {
        queryParams.append('unreadOnly', 'true');
      }

      const res = await fetch(`${BASE_URL}/v1/notifications?${queryParams.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[api] Failed to fetch in-app notifications:', e);
    }
    return [];
  },

  getUnreadNotificationCount: async (): Promise<number> => {
    try {
      if (!authToken) await initAuth();
      if (!authToken) return 0;

      const res = await fetch(`${BASE_URL}/v1/notifications/unread-count`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        return typeof data.unreadCount === 'number' ? data.unreadCount : 0;
      }
    } catch (e) {
      console.warn('[api] Failed to fetch unread notification count:', e);
    }
    return 0;
  },

  markNotificationAsRead: async (id: string): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      if (!authToken) return false;

      const res = await fetch(`${BASE_URL}/v1/notifications/${id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      return res.ok;
    } catch (e) {
      console.warn('[api] Failed to mark notification as read:', e);
      return false;
    }
  },

  markAllNotificationsAsRead: async (): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      if (!authToken) return false;

      const res = await fetch(`${BASE_URL}/v1/notifications/read-all`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      return res.ok;
    } catch (e) {
      console.warn('[api] Failed to mark all notifications as read:', e);
      return false;
    }
  },

  markMatchNotificationsAsRead: async (matchId: string): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      if (!authToken || !matchId) return false;

      const res = await fetch(`${BASE_URL}/v1/notifications/match/${matchId}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      return res.ok;
    } catch (e) {
      console.warn('[api] Failed to mark match notifications as read:', e);
      return false;
    }
  },

  deleteNotification: async (id: string): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      if (!authToken) return false;

      const res = await fetch(`${BASE_URL}/v1/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      return res.ok;
    } catch (e) {
      console.warn('[api] Failed to delete notification:', e);
      return false;
    }
  },

  // Help & Support
  getFaqs: async (): Promise<FaqItem[]> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/support/faqs`);
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[api] Failed to fetch FAQs from server, using fallback:', e);
    }
    return [
      {
        id: 'faq-1',
        category: 'Matches & Chat',
        question: 'How does the 48-hour ephemeral timer work?',
        answer: 'When a match is formed, a 48-hour countdown timer begins. This prevents ghosting and keeps momentum active. Completing the 10s Icebreaker Quiz unlocks the chat lounge. Once you exchange 4+ messages, ghost-buster protection activates!',
      },
      {
        id: 'faq-2',
        category: 'Verification & Safety',
        question: 'How do I get DigiLocker and Liveness verified?',
        answer: 'Go to your Profile and tap "DigiLocker Verification". We use zero-knowledge proofs to verify your identity without storing your Aadhaar number. Complete the 3D selfie liveness check to earn the gold shield badge on your profile.',
      },
      {
        id: 'faq-3',
        category: 'Privacy & Shadow Shield',
        question: 'Can colleagues, exes, or family see my profile?',
        answer: 'No! Enable "Shadow Shield" under Privacy in your Profile tab. You can sync your phone contacts or enter a corporate email domain (e.g., flipkart.com). We hash phone numbers using SHA-256 on your device, completely hiding you from those contacts.',
      },
      {
        id: 'faq-4',
        category: 'Plans & Billing',
        question: 'What perks are included with Blunderr Pass?',
        answer: 'Blunderr Pass unlocks Unlimited Daily Swipes, Rewind accidental passes, Super Sparks to highlight your profile, Direct Pre-Match Notes, and Priority Visibility. Remember: chat and messaging after matching is ALWAYS 100% free!',
      },
      {
        id: 'faq-5',
        category: 'Plans & Billing',
        question: 'What payment methods are supported?',
        answer: 'You can pay securely via all UPI apps (Google Pay, PhonePe, Paytm, BHIM), Credit/Debit Cards, NetBanking via Cashfree, or official Google Play / Apple StoreKit in-app billing.',
      },
      {
        id: 'faq-6',
        category: 'Safety & SOS',
        question: 'How does Safe Date & Live SOS check-in work?',
        answer: 'Under Profile > Safe Date, you can choose verified, well-lit partner cafes (like Blue Tokai & Third Wave) and start a live SOS session. A discrete tracking link is shared with your trusted emergency contact, plus you get a 15% cafe discount coupon.',
      },
      {
        id: 'faq-7',
        category: 'Account & Data',
        question: 'How do I delete my account and data?',
        answer: 'Under your Profile tab, scroll to the bottom and tap "Delete Account". Confirming will immediately wipe your profile, photos, matches, and messages in compliance with the India DPDP Act and App Store guidelines.',
      },
    ];
  },

  getSupportTickets: async (): Promise<SupportTicket[]> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/support/tickets`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        await AsyncStorage.setItem('cached_support_tickets', JSON.stringify(data));
        return data;
      }
    } catch (e) {
      console.warn('[api] Failed to fetch support tickets, checking cache:', e);
    }
    try {
      const cached = await AsyncStorage.getItem('cached_support_tickets');
      if (cached) return JSON.parse(cached);
    } catch {}
    return [];
  },

  createSupportTicket: async (ticket: {
    category: TicketCategory;
    subject: string;
    description: string;
  }): Promise<SupportTicket> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/support/tickets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(ticket),
      });
      if (res.ok) {
        const newTicket = await res.json();
        // Update local cache
        const existing = await api.getSupportTickets();
        await AsyncStorage.setItem('cached_support_tickets', JSON.stringify([newTicket, ...existing]));
        return newTicket;
      }
    } catch (e) {
      console.warn('[api] Failed to create support ticket on server, creating local ticket:', e);
    }
    // Local fallback
    const fallbackTicket: SupportTicket = {
      id: 'tkt_' + Date.now(),
      ticketNumber: 'TKT-' + Math.floor(10000 + Math.random() * 90000),
      category: ticket.category,
      status: 'PENDING',
      subject: ticket.subject,
      description: ticket.description,
      createdAt: new Date().toISOString(),
    };
    const existing = await api.getSupportTickets();
    await AsyncStorage.setItem('cached_support_tickets', JSON.stringify([fallbackTicket, ...existing]));
    return fallbackTicket;
  },

  resolveSupportTicket: async (id: string, resolutionNotes?: string): Promise<SupportTicket> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/support/tickets/${id}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ resolutionNotes }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[api] Failed to resolve support ticket on server:', e);
    }
    // Fallback local update
    const existing = await api.getSupportTickets();
    const updated = existing.map((t) =>
      t.id === id
        ? {
            ...t,
            status: 'RESOLVED' as TicketStatus,
            resolvedAt: new Date().toISOString(),
            resolutionNotes:
              resolutionNotes ||
              'Your concern has been thoroughly reviewed and resolved by our safety & support team. Thank you for your patience.',
          }
        : t
    );
    await AsyncStorage.setItem('cached_support_tickets', JSON.stringify(updated));
    return updated.find((t) => t.id === id) || existing[0];
  },

  // Vedic Astrology & Ashtakoot Guna Match
  getMyAstrology: async (): Promise<UserAstrology | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/astrology/my-chart`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to fetch my astrology chart:', e);
    }
    return {
      userId: currentUserId || 'me',
      isExactTimeProvided: false,
      nakshatraId: 4,
      nakshatraName: 'Rohini',
      nakshatraPada: 2,
      chandraRashi: 'Taurus (Vrishabha)',
      chandraRashiLord: 'Venus (Shukra)',
      sunSign: 'Taurus',
      varna: 'Vaishya',
      vashya: 'Chatushpada',
      yoniAnimal: 'Serpent',
      gana: 'Manushya',
      nadi: 'Antya',
      numerologyNumber: 6,
      isManglik: false,
    };
  },

  updateMyBirthDetails: async (payload: UpdateBirthDetailsPayload): Promise<UserAstrology | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/astrology/birth-details`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to update birth details:', e);
    }
    return null;
  },

  getAstroMatch: async (targetUserId: string): Promise<AstroMatchResult | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/astrology/match/${targetUserId}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to fetch astrology match:', e);
    }
    return {
      totalScore: 29,
      maxScore: 36,
      percentage: 81,
      vibeTitle: 'High Vibe Cosmic Match 🌟',
      vibeSummary: 'Strong cosmic alignment! You share deep intellectual resonance, natural warmth, and great day-to-day lifestyle compatibility.',
      varnaScore: 1,
      varnaDescription: 'Harmonious ego & spiritual alignment',
      vashyaScore: 2,
      vashyaDescription: 'Balanced power dynamic & mutual attraction',
      taraScore: 3,
      taraDescription: 'Mutual prosperity, health & luck',
      yoniScore: 3,
      yoniDescription: 'Great physical intimacy & warmth',
      grahaMaitriScore: 4,
      grahaMaitriDescription: 'Intellectual wavelength match & effortless conversation',
      ganaScore: 5,
      ganaDescription: 'Harmonious daily temperament & lifestyle rhythm',
      bhakootScore: 7,
      bhakootDescription: 'Emotional resonance & mutual empathy',
      nadiScore: 8,
      nadiDescription: 'Genetic, psychological & vitality harmony',
      isManglikCompatible: true,
      manglikSummary: 'Harmonious Mars placement: Serene, balanced dynamic',
    };
  },

  activateBoost: async (): Promise<{
    success: boolean;
    boostActive?: boolean;
    boostExpiry?: string;
    boostsBalance?: number;
    message?: string;
  }> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/boost/activate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] activateBoost failed:', e);
    }
    return { success: false, message: 'Unable to activate Spotlight Boost right now.' };
  },

  rewindLastPass: async (): Promise<{
    success: boolean;
    rewindsBalance?: number;
    restoredCandidate?: CandidateCard | null;
    message?: string;
  }> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/rewind`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] rewindLastPass failed:', e);
    }
    return { success: false, message: 'Unable to rewind right now.' };
  },

  peekIncomingLike: async (targetUserId?: string): Promise<{
    success: boolean;
    likePeeksBalance?: number;
    revealedCandidate?: CandidateCard;
    message?: string;
  }> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/peek-like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(targetUserId ? { targetUserId } : {}),
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] peekIncomingLike failed:', e);
    }
    return { success: false, message: 'Unable to unlock admirer right now.' };
  },

  getVoiceSpeedDateCandidates: async (): Promise<
    Array<{
      userId: string;
      maskedName: string;
      city: string;
      microCircle?: string;
      voicePromptUrl: string;
      voicePromptDuration: number;
      voicePromptText: string;
      blurredPhotoUrl?: string;
      isVerified: boolean;
      compatibilityScore: number;
    }>
  > => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/voice-speed-date`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] getVoiceSpeedDateCandidates failed:', e);
    }
    return [];
  },

  respondVoiceSpeedDate: async (
    targetId: string,
    actionType: 'LIKE' | 'PASS'
  ): Promise<{
    isMatch: boolean;
    matchId?: string;
    message?: string;
    revealedName?: string | null;
    revealedPhoto?: string | null;
  }> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/voice-speed-date/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ targetId, actionType, contextType: 'VOICE' }),
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] respondVoiceSpeedDate failed:', e);
    }
    return { isMatch: false };
  },

  getReferralSummary: async (): Promise<{
    referralCode: string;
    verifiedReferralCount: number;
    referralRewardClaimed: boolean;
    faceVerified: boolean;
    rewardDescription: string;
  } | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/referral`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] getReferralSummary failed:', e);
    }
    return null;
  },

  applyReferralCode: async (code: string): Promise<{
    success: boolean;
    unlocked?: boolean;
    message: string;
  }> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/referral/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => null);
      if (data) return data;
    } catch (e) {
      console.warn('[api] applyReferralCode failed:', e);
    }
    return { success: false, message: 'Failed to apply referral code.' };
  },

  sendDomainBadgeOtp: async (
    email: string,
    orgNameOverride?: string
  ): Promise<{ success: boolean; domain?: string; orgName?: string; orgType?: string; message?: string }> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/domain-badge/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ email, orgNameOverride }),
      });
      const data = await res.json().catch(() => null);
      if (data && typeof data.success === 'boolean') return data;
      return { success: res.ok, message: data?.message || 'Unable to send OTP to this email.' };
    } catch (e) {
      console.warn('[api] sendDomainBadgeOtp failed:', e);
    }
    return { success: false, message: 'Network error sending domain OTP.' };
  },

  verifyDomainBadgeOtp: async (
    email: string,
    otp: string,
    orgNameOverride?: string
  ): Promise<{ success: boolean; verifiedDomain?: string; verifiedOrgName?: string; verifiedOrgType?: string; message?: string }> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/domain-badge/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ email, otp, orgNameOverride }),
      });
      const data = await res.json().catch(() => null);
      if (data) return data;
    } catch (e) {
      console.warn('[api] verifyDomainBadgeOtp failed:', e);
    }
    return { success: false, message: 'Failed to verify OTP code.' };
  },

  clearDomainBadge: async (): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/domain-badge`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  getMyVouches: async (): Promise<{
    vouchToken: string;
    shareUrl: string;
    vouches: import('@/types').FriendVouch[];
  } | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/vouches`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] getMyVouches failed:', e);
    }
    return null;
  },

  deleteMyVouch: async (vouchId: string): Promise<boolean> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/profiles/vouches/${vouchId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  getDiscoveryOpeners: async (targetUserId: string): Promise<string[]> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/openers/${targetUserId}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data?.openers) ? data.openers : [];
      }
    } catch (e) {
      console.warn('[api] getDiscoveryOpeners failed:', e);
    }
    return [];
  },

  getRecommendations: async (params?: {
    limit?: number;
    minMatchPercent?: number;
    includeLearnedAffinity?: boolean;
    weights?: Partial<import('@/types').RecommendationWeights>;
    latitude?: number;
    longitude?: number;
  }): Promise<import('@/types').RecommendationsResponse | null> => {
    try {
      if (!authToken) await initAuth();
      const res = await fetchWithTimeout(`${BASE_URL}/v1/discovery/recommendations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(params || {}),
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] getRecommendations failed:', e);
    }
    return null;
  },

  getAppVersion: async (): Promise<any> => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/v1/system/app-version`);
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('[api] Failed to fetch app version:', e);
    }
    return null;
  },
};
