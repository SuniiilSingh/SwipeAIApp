export type Gender = 'MALE' | 'FEMALE' | 'NON_BINARY';

export type DatingIntent =
  | 'MARRIAGE_MINDED'
  | 'SERIOUS_DATING'
  | 'CASUAL_DATES'
  | 'FIGURING_IT_OUT';

export type DietaryPreference =
  | 'STRICT_JAIN'
  | 'PURE_VEG'
  | 'VEGAN'
  | 'EGGETARIAN'
  | 'NON_VEG';

export type LivingStatus = 'WITH_PARENTS' | 'INDEPENDENT_FLAT' | 'PG';

export type MatchStatus =
  | 'PENDING_ICEBREAKER'
  | 'ACTIVE_CHAT'
  | 'DATE_PLANNED'
  | 'QUEUED_CAPACITY'
  | 'EXPIRED'
  | 'UNMATCHED';

export interface MatchCapacityInfo {
  activeMatchesCount: number;
  maxLimit: number;
  isAtCapacity: boolean;
  queuedMatchesCount: number;
  plannedDatesCount: number;
  message: string;
}

export type ActionType = 'LIKE' | 'PASS' | 'SUPER_SPARK';
export type ContextType = 'PHOTO' | 'VOICE' | 'PROMPT' | 'MEME';

export interface UserProfile {
  userId: string;
  phoneE164: string;
  displayName: string;
  fullName?: string;
  bio?: string;
  age: number;
  birthDate?: string;
  gender?: Gender;
  intent?: DatingIntent;
  digilockerVerified: boolean;
  whatsappVerified: boolean;
  faceVerified?: boolean;
  isDiscreetMode?: boolean;
  needsLivenessRetry?: boolean;
  livenessStatus?: 'VERIFIED' | 'PENDING' | 'RETRY_NEEDED' | string;
  verificationStatus?: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'RETRY_NEEDED' | string;
  livenessScore: number;
  karmaScore: number;
  dietaryPref?: DietaryPreference;
  livingStatus?: LivingStatus;
  languagesSpoken: string[];
  zodiacSign: string;
  sunSign: string;
  moonSign: string;
  voicePromptUrl?: string;
  voicePromptDuration?: number;
  voicePromptText?: string;
  company?: string;
  occupation?: string;
  job?: string;
  education?: string;
  institute?: string;
  interests?: string;
  height?: number;
  location?: string;
  maxDistanceKm?: number;
  latitude?: number;
  longitude?: number;
  sexualOrientation?: string;
  showOrientationOnProfile?: boolean;
  genderDisplay?: string;
  showGenderOnProfile?: boolean;
  genderPreferenceDisplay?: string;
  relationshipIntent?: string;
  profilePromptQuestion?: string;
  profilePromptAnswer?: string;
  photo1?: string;
  photo2?: string;
  photo3?: string;
  photo4?: string;
  photo5?: string;
  photo6?: string;
  selfieUrl?: string;
  smokingHabit?: string;
  drinkingHabit?: string;
  hobbies?: string;
  vacationPreference?: string;
  mbti?: string;
  loveLanguage?: string;
  chronotype?: string;
  petPreference?: string;
  personalityBadges?: string[];
  completionPercentage?: number;
  city?: string;
  neighborhood?: string;
  microCircle?: string;
  microCircles?: string[];
  photos: string[];
  sparksBalance: number;
  boostsBalance: number;
  directDmsBalance: number;
  hasActivePass: boolean;
  selectedMemeUrl?: string;
  selectedMemeTitle?: string;
  photosVerificationJson?: string;
  rewindsBalance?: number;
  likePeeksBalance?: number;
  isBoostActive?: boolean;
  boostExpiry?: string;
  referralCode?: string;
  verifiedReferralCount?: number;
  referralRewardClaimed?: boolean;
  audioCallCredits?: number;
  videoCallCredits?: number;
  verifiedDomain?: string;
  verifiedOrgName?: string;
  verifiedOrgType?: string;
  vouchToken?: string;
  friendVouches?: FriendVouch[];
}

export interface FriendVouch {
  id: string;
  authorName: string;
  relationshipTag: string;
  vouchTag: string;
  quote: string;
  createdAt?: string;
}

export interface CandidateCard {
  userId: string;
  displayName: string;
  age: number;
  isDigilockerVerified: boolean;
  isWhatsappVerified: boolean;
  livenessScore: number;
  distanceKm: number;
  fuzzyDistance?: string;
  culturalBadges: {
    diet: DietaryPreference;
    living: LivingStatus;
    languages: string[];
    zodiac: string;
  };
  voicePrompt?: {
    audioUrl: string;
    durationSec: number;
    promptText: string;
  };
  voicePromptUrl?: string;
  voicePromptDuration?: number;
  voicePromptText?: string;
  selectedMemeUrl?: string;
  selectedMemeTitle?: string;
  memeMatch?: {
    matchPercent: number;
    memeTitle: string;
    memeImageUrl: string;
  };
  cosmicChemistry?: {
    synergyTag: string;
    score: number;
  };
  compatibilityScore: number;
  bio: string;
  isDiscreetMode?: boolean;
  fullName?: string;
  company?: string;
  occupation?: string;
  job?: string;
  education?: string;
  institute?: string;
  height?: number;
  interests?: string;
  sexualOrientation?: string;
  genderDisplay?: string;
  relationshipIntent?: string;
  profilePromptQuestion?: string;
  profilePromptAnswer?: string;
  sunSign?: string;
  moonSign?: string;
  karmaScore?: number;
  smokingHabit?: string;
  drinkingHabit?: string;
  hobbies?: string;
  vacationPreference?: string;
  mbti?: string;
  loveLanguage?: string;
  chronotype?: string;
  petPreference?: string;
  personalityBadges?: string[];
  languagesSpoken?: string[];
  city?: string;
  neighborhood?: string;
  microCircle?: string;
  microCircles?: string[];
  photos: (string | any)[];
  photo1?: string | any;
  photo2?: string;
  desireMatchPercent?: number;
  desireMatchHighlights?: string[];
  commentText?: string;
  contextType?: string;
  contextTargetId?: string;
  isFaceVerified?: boolean;
  photosVerificationJson?: string;
  isSharedCommunity?: boolean;
  verifiedOrgName?: string;
  verifiedOrgType?: string;
  friendVouches?: FriendVouch[];
}

export interface SparkNoteQuota {
  totalDaily: number;
  usedToday: number;
  remainingToday: number;
  canSendFree: boolean;
  resetsAt: string;
}

export interface DesireProfile {
  userId?: string;
  isConfigured?: boolean;
  minAge: number;
  maxAge: number;
  ageFlexible: boolean;
  maxDistanceKm: number;
  dietaryHarmony: string;
  smokingComfort: string;
  drinkingComfort: string;
  livingSituationComfort: string;
  relationshipIntentMatch: string;
  weekendVibe: string;
  communicationPace: string;
  banterStyle: string;
  loveLanguage: string;
  greenFlags: string[];
  preferredProfessions?: string[];
  naturalLanguagePrompt?: string;
  updatedAt?: string;
}

export interface IcebreakerQuiz {
  quizId: string;
  title: string;
  question: string;
  options: string[];
  userAAnswer?: number | null;
  userBAnswer?: number | null;
  hasAnswered?: boolean;
  isCompleted: boolean;
  isMutualAgreement: boolean;
  wingmanRecommendation?: string;
}

export interface MatchItem {
  id: string;
  otherUserId: string;
  otherUserName: string;
  otherUserPhoto: string;
  otherUserAge: number;
  isDigilockerVerified: boolean;
  status: MatchStatus;
  messagesCount: number;
  remainingHours: number;
  expiresAt: string;
  matchedAt: string;
  icebreakerQuiz?: IcebreakerQuiz;
  lastMessage?: string;
  lastMessageTime?: string;
  lastMessageSenderId?: string;
  otherProfile?: CandidateCard;
  e2eeSecret?: string;
  datePlannedAt?: string;
  dateVenue?: string;
  dateNote?: string;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  senderId: string;
  recipientId: string;
  content: string;
  mediaUrl?: string;
  mediaType: 'TEXT' | 'AUDIO' | 'AUDIO_NOTE' | 'IMAGE' | 'MEME' | 'VIRTUAL_CHAI' | 'SYSTEM';
  status?: 'SENT' | 'DELIVERED' | 'READ';
  isEncrypted?: boolean;
  encryptionAlgo?: string;
  isBlurred?: boolean;
  blurReason?: string;
  readAt?: string;
  createdAt: string;
  isFromMe: boolean;
}

export interface SafeDateSpot {
  id: number;
  name: string;
  brand: string;
  address: string;
  city: string;
  neighborhood?: string;
  latitude: number;
  longitude: number;
  discountPercent: number;
  couponCode: string;
  sosEnabled: boolean;
  photoUrl?: string;
}

export interface SkuCatalogItem {
  sku: string;
  title: string;
  priceInr: number;
  storePriceInr?: number;
  directPriceInr?: number;
  googleProductId?: string;
  appleProductId?: string;
  subtitle: string;
  tag?: string;
  perks: string[];
}

export interface MicroCircle {
  id: string;
  city?: string;
  name: string;
  slug?: string;
  tagline?: string;
  vibeCategory?: string;
  badgeIcon?: string;
  description: string;
  activeMembers: number;
  icon: string;
  isPopular?: boolean;
}

export interface VirtualChaiSession {
  roomName: string;
  participantToken: string;
  serverUrl: string;
  callerMaskedName: string;
  recipientMaskedName: string;
  phoneMasked: boolean;
  isVideo?: boolean;
  isSimulated?: boolean;
}

export type NotificationType = 'MATCH' | 'LIKE' | 'CHAT' | 'CHAT_UNLOCKED' | 'SYSTEM' | 'REPORT_ACTION' | 'OFFER';

export interface BlockedUserItem {
  targetUserId: string;
  displayName: string;
  age: number;
  city: string;
  photoUrl?: string;
  type: 'BLOCKED' | 'REPORTED' | 'REPORTED_AND_BLOCKED';
  reason?: string;
  remarks?: string;
  createdAt?: string;
  adminActionStatus?: 'UNDER_REVIEW' | 'ACTION_TAKEN' | 'RESOLVED' | 'DISMISSED';
  adminActionMessage?: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: {
    type?: string;
    matchId?: string;
    url?: string;
    [key: string]: any;
  };
  isRead: boolean;
  createdAt: string;
}

export interface PaymentAuditEvent {
  id: string;
  event: string;
  status: string;
  decryptedMetadata?: string;
  clientIp?: string;
  userAgent?: string;
  timestamp: string;
}

export interface PaymentAuditTimeline {
  orderId: string;
  userId: string;
  paymentProvider: 'APPLE_STOREKIT' | 'GOOGLE_PLAY' | 'CASHFREE' | 'RAZORPAY_UPI';
  sku: string;
  amountPaise: number;
  currency: string;
  status: 'PENDING' | 'CAPTURED' | 'FAILED' | 'REFUNDED' | 'DISPUTED';
  paymentId?: string;
  externalTransactionId?: string;
  clientIp?: string;
  userAgent?: string;
  failureReason?: string;
  adminNotes?: string;
  reviewedBy?: string;
  createdAt: string;
  capturedAt?: string;
  updatedAt?: string;
  decryptedRawPayload?: string;
  events: PaymentAuditEvent[];
}

export interface PaymentExecutionLog {
  id: string;
  orderId?: string;
  userId?: string;
  action: string;
  status: 'SUCCESS' | 'FAILED';
  executionTimeMs: number;
  summary: string;
  errorMessage?: string;
  createdAt: string;
}

export type TicketCategory =
  | 'PAYMENTS_BILLING'
  | 'PROFILE_VERIFICATION'
  | 'SAFETY_HARASSMENT'
  | 'MATCHES_CHAT'
  | 'APP_BUG'
  | 'OTHER';

export type TicketStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  category: TicketCategory;
  status: TicketStatus;
  subject: string;
  description: string;
  resolutionNotes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface TransactionHistoryItem {
  orderId: string;
  title: string;
  amountFormatted: string;
  date: string;
  status: string;
  provider: string;
}

export interface ActivePlanResponse {
  activePlanName: string;
  planStatus: string;
  sparksBalance: number;
  boostsBalance: number;
  directDmsBalance: number;
  hasActivePass: boolean;
  passExpiryDate?: string;
  passExpiryDaysLeft?: number;
  passValidUntil?: string;
  rewindsBalance?: number;
  likePeeksBalance?: number;
  audioCallCredits?: number;
  videoCallCredits?: number;
  boostActive?: boolean;
  boostExpiry?: string;
  recentTransactions: TransactionHistoryItem[];
}
export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export interface MicroCommunity {
  id: string;
  city: string;
  name: string;
  slug: string;
  tagline?: string;
  vibeCategory?: string;
  badgeIcon?: string;
  description?: string;
  activeMembers?: number;
  icon?: string;
  isPopular?: boolean;
}

export interface UserAstrology {
  userId: string;
  birthTime?: string | null;
  birthCity?: string | null;
  isExactTimeProvided: boolean;
  nakshatraId: number;
  nakshatraName: string;
  nakshatraPada: number;
  chandraRashi: string;
  chandraRashiLord?: string;
  sunSign: string;
  lagnaSign?: string | null;
  varna?: string;
  vashya?: string;
  yoniAnimal?: string;
  gana?: string;
  nadi?: string;
  numerologyNumber: number;
  isManglik: boolean;
}

export interface AstroSummary {
  displayName: string;
  sunSign: string;
  chandraRashi: string;
  nakshatraName: string;
  nakshatraPada: number;
  yoniAnimal?: string;
  gana?: string;
  nadi?: string;
  numerologyNumber?: number;
  isManglik: boolean;
  isExactTime?: boolean;
}

export interface AstroMatchResult {
  totalScore: number;
  maxScore: number;
  percentage: number;
  vibeTitle: string;
  vibeSummary: string;
  varnaScore: number;
  varnaDescription?: string;
  vashyaScore: number;
  vashyaDescription?: string;
  taraScore: number;
  taraDescription?: string;
  yoniScore: number;
  yoniDescription?: string;
  grahaMaitriScore: number;
  grahaMaitriDescription?: string;
  ganaScore: number;
  ganaDescription?: string;
  bhakootScore: number;
  bhakootDescription?: string;
  nadiScore: number;
  nadiDescription?: string;
  isManglikCompatible: boolean;
  manglikSummary?: string;
  viewer?: AstroSummary;
  candidate?: AstroSummary;
}

export interface UpdateBirthDetailsPayload {
  birthTime?: string;
  birthCity?: string;
  birthLat?: number;
  birthLng?: number;
}

export interface RecommendationWeights {
  interests: number;
  lifestyle: number;
  intent: number;
  career: number;
  proximity: number;
  trustCosmic: number;
}

export interface RecommendationDimensionScore {
  key: string;
  label: string;
  percent: number;
  weight: number;
  detail: string;
}

export interface PreferenceAnalysisSummary {
  hasConfiguredDesire: boolean;
  preferenceSource?: string;
  derivedSummary?: string;
  viewerAge?: number;
  preferredMinAge: number;
  preferredMaxAge: number;
  preferredMaxDistanceKm: number;
  preferredIntent: string;
  preferredDiet: string;
  viewerInterests: string[];
  preferredProfessions: string[];
  greenFlags: string[];
  learnedAffinityTraits: string[];
  pastLikesAnalyzed: number;
  totalCandidatesEvaluated: number;
  activeWeights: RecommendationWeights;
}

export interface RecommendedProfileItem {
  userId: string;
  rank: number;
  recommendationPercent: number;
  tierLabel: string;
  learnedAffinityDelta: number;
  matchReasons: string[];
  dimensionBreakdown: RecommendationDimensionScore[];
  profile: CandidateCard;
}

export interface RecommendationsResponse {
  status: string;
  analysis: PreferenceAnalysisSummary;
  recommendations: RecommendedProfileItem[];
}


