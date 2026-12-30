import { CandidateCard } from '@/types';

export interface ChemistryInsight {
  title: string;
  score: string;
  description: string;
}

export interface PersonalityBadgeItem {
  id: string;
  label: string;
  emoji: string;
  category: 'mbti' | 'loveLanguage' | 'chronotype' | 'pet' | 'lifestyle' | 'vibe';
}

const DEFAULT_ARCHETYPES: Record<string, { mbti: string; love: string; rhythm: string; pet: string; vibe: string }> = {
  tara: {
    mbti: 'INFJ • Advocate',
    love: 'Quality Time 💝',
    rhythm: 'Early Bird 🌅',
    pet: 'Dog Parent 🐕',
    vibe: 'Architecture & Jazz 🎷',
  },
  kabir: {
    mbti: 'INTJ • Architect',
    love: 'Acts of Service 🛠️',
    rhythm: 'Night Owl 🌙',
    pet: 'Animal Lover 🐾',
    vibe: 'Marathon & Espresso ☕',
  },
  ananya: {
    mbti: 'ENFP • Campaigner',
    love: 'Words of Affirmation 💬',
    rhythm: 'Spontaneous ✨',
    pet: 'Cat Enthusiast 🐈',
    vibe: 'Indie Books & Chai 📚',
  },
  rohan: {
    mbti: 'ENTP • Visionary',
    love: 'Physical Touch 🫂',
    rhythm: '2 AM Thinker 🌌',
    pet: 'Dog Friendly 🐕',
    vibe: 'Vinyl Records & VC 🎸',
  },
  meera: {
    mbti: 'INFP • Mediator',
    love: 'Quality Time 💝',
    rhythm: 'Sunset Chaser 🌇',
    pet: 'Rescue Pet Lover 🐾',
    vibe: '35mm Film & Bakeries 🥐',
  },
  aryan: {
    mbti: 'ISTP • Craftsman',
    love: 'Shared Adventures 🏔️',
    rhythm: 'Sunrise Cyclist 🚲',
    pet: 'Dog Parent 🐕',
    vibe: 'Espresso & Biking ☕',
  },
  rhea: {
    mbti: 'INFJ • Advocate',
    love: 'Quality Time 💝',
    rhythm: 'Early Bird 🌅',
    pet: 'Dog Parent 🐕',
    vibe: 'Chai & Indie Gigs 🎧',
  },
  aanya: {
    mbti: 'INTP • Logician',
    love: 'Intellectual Banter 🧠',
    rhythm: 'Night Owl 🌙',
    pet: 'Stargazer 🔭',
    vibe: 'Museums & Sourdough 🥖',
  },
};

export function getCandidatePersonalityBadges(c: CandidateCard): PersonalityBadgeItem[] {
  const nameKey = (c.displayName || '').trim().toLowerCase();
  const archetype = DEFAULT_ARCHETYPES[nameKey] || {
    mbti: c.mbti || 'ENFP • Creative',
    love: c.loveLanguage || 'Quality Time 💝',
    rhythm: c.chronotype || 'Early Bird 🌅',
    pet: c.petPreference || 'Dog Parent 🐕',
    vibe: 'Chai & Banter ☕',
  };

  const badges: PersonalityBadgeItem[] = [
    {
      id: 'mbti',
      label: c.mbti || archetype.mbti,
      emoji: '🧬',
      category: 'mbti',
    },
    {
      id: 'loveLanguage',
      label: c.loveLanguage || archetype.love,
      emoji: '💝',
      category: 'loveLanguage',
    },
    {
      id: 'chronotype',
      label: c.chronotype || archetype.rhythm,
      emoji: '🌅',
      category: 'chronotype',
    },
    {
      id: 'pet',
      label: c.petPreference || archetype.pet,
      emoji: '🐾',
      category: 'pet',
    },
    {
      id: 'vibe',
      label: archetype.vibe,
      emoji: '✨',
      category: 'vibe',
    },
  ];

  return badges;
}

export function getChemistryInsight(badge: PersonalityBadgeItem, candidateName: string): ChemistryInsight {
  const cleanName = candidateName.split(' ')[0] || 'Match';

  switch (badge.category) {
    case 'mbti':
      return {
        title: `${badge.label} Dynamic`,
        score: '94% Chemistry',
        description: `Both of you possess strong intuitive and empathetic traits. You connect deeply on ideas and creative projects rather than draining small talk.`,
      };
    case 'loveLanguage':
      return {
        title: `Love Language: ${badge.label}`,
        score: '98% Alignment',
        description: `You and ${cleanName} both prioritize focused, uninterrupted presence over superficial public gestures. High relationship emotional security expected.`,
      };
    case 'chronotype':
      return {
        title: `Daily Rhythm Harmony`,
        score: '91% Sync',
        description: `Complementary energy cycles! Weekend morning coffee runs or late evening walks will feel effortless to plan together.`,
      };
    case 'pet':
      return {
        title: `Animal Connection`,
        score: '100% Bond',
        description: `Pet lovers share an instant emotional shortcut. You will never disagree on pet-friendly cafes or outdoor park strolls.`,
      };
    case 'vibe':
    default:
      return {
        title: `Lifestyle & Shared Vibe`,
        score: '95% Vibe Match',
        description: `Shared cultural frequencies turn first dates into effortless multi-hour conversations without awkward silences.`,
      };
  }
}
