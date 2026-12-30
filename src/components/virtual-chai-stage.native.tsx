import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AndroidAudioTypePresets,
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useRoomContext,
  useTracks,
} from '@livekit/react-native';
import { Track } from 'livekit-client';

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

function LiveKitMediaCanvas({
  isVideo,
  isMuted,
  isSpeaker,
  fallbackOverlay,
}: {
  isVideo: boolean;
  isMuted: boolean;
  isSpeaker: boolean;
  fallbackOverlay?: React.ReactNode;
}) {
  const room = useRoomContext();
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });

  useEffect(() => {
    if (!room) return;
    room.localParticipant.setMicrophoneEnabled(!isMuted).catch(() => {});
  }, [room, isMuted]);

  useEffect(() => {
    if (!room) return;
    room.localParticipant.setCameraEnabled(isVideo).catch(() => {});
  }, [room, isVideo]);

  useEffect(() => {
    AudioSession.configureAudio({
      android: {
        preferredOutputList: isSpeaker ? ['speaker'] : ['earpiece'],
        audioTypeOptions: AndroidAudioTypePresets.communication,
      },
      ios: {
        defaultOutput: isSpeaker ? 'speaker' : 'earpiece',
      },
    }).catch(() => {});
  }, [isSpeaker]);

  const remoteTrack = tracks.find(
    (t) => isTrackReference(t) && !t.participant.isLocal
  );
  const localTrack = tracks.find(
    (t) => isTrackReference(t) && t.participant.isLocal
  );

  if (!isVideo) {
    return <View style={styles.fill}>{fallbackOverlay}</View>;
  }

  return (
    <View style={styles.fill}>
      {remoteTrack && isTrackReference(remoteTrack) ? (
        <VideoTrack trackRef={remoteTrack} style={styles.fill} objectFit="cover" />
      ) : (
        fallbackOverlay
      )}

      {localTrack && isTrackReference(localTrack) && (
        <View style={styles.localPip}>
          <VideoTrack
            trackRef={localTrack}
            style={styles.localPipVideo}
            objectFit="cover"
            mirror={true}
          />
        </View>
      )}
    </View>
  );
}

export default function VirtualChaiStage({
  serverUrl,
  token,
  connect,
  isVideo,
  isMuted,
  isSpeaker,
  onDisconnected,
  fallbackOverlay,
}: VirtualChaiStageProps) {
  useEffect(() => {
    if (!connect) return;
    let active = true;
    AudioSession.startAudioSession().catch((e) => {
      if (active) console.warn('[LiveKit] AudioSession start error:', e);
    });
    return () => {
      active = false;
      AudioSession.stopAudioSession().catch(() => {});
    };
  }, [connect]);

  return (
    <LiveKitRoom
      serverUrl={serverUrl}
      token={token}
      connect={connect}
      audio={!isMuted}
      video={isVideo}
      onDisconnected={onDisconnected}>
      <LiveKitMediaCanvas
        isVideo={isVideo}
        isMuted={isMuted}
        isSpeaker={isSpeaker}
        fallbackOverlay={fallbackOverlay}
      />
    </LiveKitRoom>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  localPip: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 110,
    height: 155,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: '#100B1A',
    elevation: 10,
  },
  localPipVideo: {
    width: '100%',
    height: '100%',
  },
});
