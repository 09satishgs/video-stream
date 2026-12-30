import React, { useEffect, useState } from 'react';
import { IconButton, Tooltip } from '@mui/material';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { COLORS } from '../../theme';

function isDocumentFullscreen(): boolean {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export const DashboardSwitchButton: React.FC = () => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(isDocumentFullscreen);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(isDocumentFullscreen());
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  if (isFullscreen) return null;

  const dashboardUrl = `${window.location.protocol}//${window.location.hostname}/`;

  return (
    <Tooltip title="Switch App (Dashboard)" placement="right">
      <IconButton
        component="a"
        href={dashboardUrl}
        aria-label="Switch App (Dashboard)"
        tabIndex={-1}
        data-tv-unfocusable="true"
        sx={{
          position: 'fixed',
          bottom: 20,
          left: 20,
          zIndex: 1200,
          width: 48,
          height: 48,
          borderRadius: '50%',
          backgroundColor: COLORS.white,
          color: COLORS.bgBlack,
          border: `1px solid ${COLORS.grayBorder}`,
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
          transition: 'background-color 140ms ease, transform 140ms ease',
          '&:hover': {
            backgroundColor: COLORS.whiteHover,
          },
          '&:active': {
            transform: 'scale(0.95)',
          },
        }}
      >
        <SwapHorizIcon />
      </IconButton>
    </Tooltip>
  );
};
