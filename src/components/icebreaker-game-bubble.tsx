import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export interface IcebreakerGameData {
  gameId: string;
  prompt: string;
  options: [string, string];
  senderPick: string;
  responderPick?: string;
}

export const ICEBREAKER_GAMES: Array<{ id: string; prompt: string; options: [string, string] }> = [
  {
    id: 'chai_vs_coffee',
    prompt: 'First hangout vibe check:',
    options: ['Tapri Chai at midnight 🍵', 'Specialty Coffee & walk ☕'],
  },
  {
    id: 'trip_vibe',
    prompt: 'Weekend escape pick:',
    options: ['Hills & Maggi ⛰️', 'Beach sunset & shacks 🏖️'],
  },
  {
    id: 'friday_night',
    prompt: 'Ideal Friday evening:',
    options: ['Live Indie Gig 🎸', 'Board games & deep talk 🎲'],
  },
  {
    id: 'food_debate',
    prompt: 'Sunday morning fuel:',
    options: ['Filter Kaapi & Masala Dosa 🥞', 'Croissant & Avocado Toast 🥐'],
  },
  {
    id: 'date_style',
    prompt: 'Pick our spontaneous plan:',
    options: ['Long drive & playlist 🚗', 'Arcade + Gelato challenge 🍨'],
  },
];

export function parseIcebreakerGame(content?: string): {
  type: 'POLL' | 'ANSWER' | 'NONE';
  data: IcebreakerGameData | null;
} {
  if (!content) return { type: 'NONE', data: null };

  if (content.startsWith('[BLUNDERR_GAME_POLL]')) {
    try {
      const jsonStr = content.replace('[BLUNDERR_GAME_POLL]', '').trim();
      return { type: 'POLL', data: JSON.parse(jsonStr) };
    } catch {
      return { type: 'NONE', data: null };
    }
  }

  if (content.startsWith('[BLUNDERR_GAME_ANSWER]')) {
    try {
      const jsonStr = content.replace('[BLUNDERR_GAME_ANSWER]', '').trim();
      return { type: 'ANSWER', data: JSON.parse(jsonStr) };
    } catch {
      return { type: 'NONE', data: null };
    }
  }

  return { type: 'NONE', data: null };
}

interface IcebreakerGameBubbleProps {
  type: 'POLL' | 'ANSWER';
  data: IcebreakerGameData;
  isFromMe: boolean;
  partnerName: string;
  resolvedAnswer?: string;
  onSelectOption?: (option: string) => void;
}

export default function IcebreakerGameBubble({
  type,
  data,
  isFromMe,
  partnerName,
  resolvedAnswer,
  onSelectOption,
}: IcebreakerGameBubbleProps) {
  const answer = data.responderPick || resolvedAnswer;
  const matchedPick = Boolean(answer && answer === data.senderPick);

  if (type === 'ANSWER') {
    return (
      <View style={[styles.wrap, isFromMe ? styles.wrapRight : styles.wrapLeft]}>
        <View style={styles.answerCard}>
          <Text style={styles.kicker}>🎲 THIS OR THAT • REVEALED</Text>
          <Text style={styles.prompt}>{data.prompt}</Text>
          <Text style={styles.answerPick}>
            {isFromMe ? 'You' : partnerName} picked: <Text style={{ color: '#FCD34D' }}>{data.responderPick || data.senderPick}</Text>
          </Text>
          {matchedPick && (
            <View style={styles.matchPill}>
              <Text style={styles.matchPillText}>🔥 Exact Match! Same Wavelength</Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, isFromMe ? styles.wrapRight : styles.wrapLeft]}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.kicker}>🎲 ICEBREAKER MINI-GAME</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{answer ? 'Played ✓' : 'Live Poll'}</Text>
          </View>
        </View>
        <Text style={styles.prompt}>{data.prompt}</Text>

        <View style={styles.optionsCol}>
          {data.options.map((opt, idx) => {
            const isSenderPick = opt === data.senderPick;
            const isResponderPick = opt === answer;
            const canTap = !isFromMe && !answer && Boolean(onSelectOption);
            return (
              <TouchableOpacity
                key={idx}
                style={[
                  styles.optionBtn,
                  (isSenderPick || isResponderPick) && styles.optionBtnActive,
                ]}
                disabled={!canTap}
                activeOpacity={0.78}
                onPress={() => onSelectOption?.(opt)}>
                <Text style={styles.optionText}>{opt}</Text>
                <View style={styles.pickTags}>
                  {(isFromMe ? isSenderPick : (Boolean(answer) && isSenderPick)) && (
                    <Text style={styles.pickTag}>{isFromMe ? 'You' : partnerName}</Text>
                  )}
                  {isResponderPick && (
                    <Text style={[styles.pickTag, { backgroundColor: '#10B981' }]}>
                      {isFromMe ? partnerName : 'You'}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {!answer && (
          <Text style={styles.hint}>
            {isFromMe
              ? `Waiting for ${partnerName} to tap & reveal...`
              : 'Tap your pick to reveal what they chose!'}
          </Text>
        )}
        {matchedPick && (
          <View style={styles.matchPill}>
            <Text style={styles.matchPillText}>🎉 Same pick! Plan this date now</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginVertical: 6,
    width: '100%',
  },
  wrapRight: {
    alignItems: 'flex-end',
  },
  wrapLeft: {
    alignItems: 'flex-start',
  },
  card: {
    width: '86%',
    backgroundColor: '#17132A',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.45)',
  },
  answerCard: {
    width: '82%',
    backgroundColor: '#151B28',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  kicker: {
    color: '#C4B5FD',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  badge: {
    backgroundColor: 'rgba(139, 92, 246, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    color: '#EDE9FE',
    fontSize: 10,
    fontWeight: '800',
  },
  prompt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  optionsCol: {
    gap: 8,
  },
  optionBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  optionBtnActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.22)',
    borderColor: '#A78BFA',
  },
  optionText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  pickTags: {
    flexDirection: 'row',
    gap: 4,
  },
  pickTag: {
    backgroundColor: '#FF385C',
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  hint: {
    color: '#9CA3AF',
    fontSize: 11,
    marginTop: 8,
    fontStyle: 'italic',
  },
  answerPick: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  matchPill: {
    marginTop: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.5)',
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  matchPillText: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '800',
  },
});
