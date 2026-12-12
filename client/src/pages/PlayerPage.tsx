import React from 'react';
import { useViewMode } from '../context/ViewModeContext';
import { useVideoPlayer } from '../hooks/useVideoPlayer';
import { WebPlayerView } from '../components/Player/WebPlayerView';
import { MobilePlayerView } from '../components/Player/MobilePlayerView';
import { TVPlayerView } from '../components/Player/TVPlayerView';

interface PlayerPageProps {
  videoPath: string;
  initialTime?: number;
  onNavigate: (hash: string) => void;
}

export const PlayerPage: React.FC<PlayerPageProps> = ({
  videoPath,
  initialTime,
  onNavigate,
}) => {
  const { resolvedMode } = useViewMode();
  const { videoRef, containerRef, state, actions } = useVideoPlayer(
    videoPath,
    initialTime,
    onNavigate,
    () => window.history.back()
  );

  if (resolvedMode === 'mobile') {
    return (
      <MobilePlayerView
        videoRef={videoRef}
        containerRef={containerRef}
        state={state}
        actions={actions}
      />
    );
  }

  if (resolvedMode === 'tv') {
    return (
      <TVPlayerView
        videoRef={videoRef}
        containerRef={containerRef}
        state={state}
        actions={actions}
      />
    );
  }

  return (
    <WebPlayerView
      videoRef={videoRef}
      containerRef={containerRef}
      state={state}
      actions={actions}
    />
  );
};
