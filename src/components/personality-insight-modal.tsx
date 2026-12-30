import React from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { ChemistryInsight } from '@/utils/personality';
import { hapticFeedback } from '@/utils/haptics';

interface PersonalityInsightModalProps {
  visible: boolean;
  insight: ChemistryInsight | null;
  candidateName: string;
  onClose: () => void;
}

export default function PersonalityInsightModal({
  visible,
  insight,
  candidateName,
  onClose,
}: PersonalityInsightModalProps) {
  if (!insight) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={styles.modalCard}>
              {/* Score Avatar Bubble */}
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreText}>{insight.score}</Text>
              </View>

              <Text style={styles.modalTitle}>{insight.title}</Text>
              <Text style={styles.modalSub}>
                Psychological compatibility breakdown with {candidateName.split(' ')[0]}
              </Text>

              <View style={styles.insightBox}>
                <Text style={styles.insightText}>{insight.description}</Text>
              </View>

              <TouchableOpacity
                style={styles.closeBtn}
                activeOpacity={0.85}
                onPress={() => {
                  hapticFeedback.light();
                  onClose();
                }}>
                <Text style={styles.closeBtnText}>Got It ✓</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#0F172A',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.3)',
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
  },
  scoreBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(139, 92, 246, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.45)',
    marginBottom: 14,
  },
  scoreText: {
    color: '#C4B5FD',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  modalSub: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 16,
  },
  insightBox: {
    width: '100%',
    backgroundColor: 'rgba(30, 41, 59, 0.7)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 20,
  },
  insightText: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '500',
    textAlign: 'center',
  },
  closeBtn: {
    width: '100%',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  closeBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
