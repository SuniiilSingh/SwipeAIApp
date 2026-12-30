import React from 'react';
import { View } from 'react-native';

export interface VirtualChaiStageProps {
  serverUrl: string;
  token: string;
  connect: boolean;
  isVideo: boolean;
  isMuted: boolean;
  isSpeaker: boolean;
  onDisconnected?: () => void;
  fallbackOverlay?: React.ReactNode;
}

export default function VirtualChaiStage({ fallbackOverlay }: VirtualChaiStageProps) {
  return <View style={{ flex: 1, width: '100%', height: '100%' }}>{fallbackOverlay}</View>;
}
