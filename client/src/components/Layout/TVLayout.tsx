import React, { useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
} from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import FolderIcon from '@mui/icons-material/Folder';
import HistoryIcon from '@mui/icons-material/History';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import SettingsIcon from '@mui/icons-material/Settings';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import SyncIcon from '@mui/icons-material/Sync';
import { useAuth } from '../../context/AuthContext';
import { SPIN_ICON_SX, useLayoutActions } from '../../hooks/useLayoutActions';
import { SettingsMenuContent } from './SettingsMenuContent';
import { ShortcutBadge, VirtualDpadLegend, useRemoteAction } from '../../tv/RemoteShortcutContext';
import type { RemoteShortcutVar } from '../../tv/remoteShortcutConfig';
import type { AppRoute } from './WebLayout';
import { COLORS } from '../../theme';

const TV_NAV_ITEMS: Array<{
  route: AppRoute;
  label: string;
  hash: string;
  icon: React.ReactNode;
  shortcutVar: RemoteShortcutVar;
}> = [
  { route: 'home', label: 'Home', hash: '#/home', icon: <HomeIcon />, shortcutVar: 'Go_To_Homepage' },
  { route: 'explorer', label: 'Explorer', hash: '#/explorer', icon: <FolderIcon />, shortcutVar: 'Go_To_Explorer' },
  { route: 'history', label: 'History', hash: '#/history', icon: <HistoryIcon />, shortcutVar: 'Go_To_History' },
];

interface TVLayoutProps {
  activeRoute: AppRoute;
  onNavigate: (hash: string) => void;
  children: React.ReactNode;
}

export const TVLayout: React.FC<TVLayoutProps> = ({
  activeRoute,
  onNavigate,
  children,
}) => {
  const { profile, logout } = useAuth();
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);

  const { syncing, generatingThumbs, handleSync, handleGenerateThumbnails } = useLayoutActions(
    () => setSettingsAnchor(null)
  );

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore fullscreen errors
    }
  };

  useRemoteAction('Go_To_Homepage', () => onNavigate('#/home'));
  useRemoteAction('Go_To_Explorer', () => onNavigate('#/explorer'));
  useRemoteAction('Go_To_History', () => onNavigate('#/history'));
  useRemoteAction('Toggle_Fullscreen', () => void toggleFullscreen());
  useRemoteAction('Sync_Library', profile?.isAdmin ? handleSync : null);

  return (
    <Box sx={{ minHeight: '100vh', backgroundColor: COLORS.bgBlack, display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ minHeight: 64, px: 2.5, gap: 1.5 }}>
          <Stack direction="row" spacing={1} sx={{ flex: 1 }}>
            {TV_NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.route;
              return (
                <Button
                  key={item.route}
                  size="large"
                  startIcon={item.icon}
                  onClick={() => onNavigate(item.hash)}
                  sx={{
                    minHeight: 46,
                    px: 2,
                    fontSize: '1rem',
                    color: isActive ? COLORS.bgBlack : COLORS.white,
                    backgroundColor: isActive ? COLORS.white : COLORS.slateSurface,
                    border: `1px solid ${isActive ? COLORS.white : COLORS.grayBorder}`,
                    '&:hover': {
                      backgroundColor: isActive ? COLORS.whiteHover : COLORS.grayHover,
                    },
                  }}
                >
                  {item.label}
                  <ShortcutBadge varName={item.shortcutVar} />
                </Button>
              );
            })}
          </Stack>

          {profile?.isAdmin && (
            <Button
              size="large"
              variant="outlined"
              onClick={handleSync}
              disabled={syncing}
              title="Sync Jellyfin Library"
              startIcon={<SyncIcon sx={syncing ? SPIN_ICON_SX : undefined} />}
              sx={{ minHeight: 46, px: 1.5, color: COLORS.white, borderColor: COLORS.grayBorder }}
            >
              Sync
              <ShortcutBadge varName="Sync_Library" />
            </Button>
          )}

          <Button
            size="large"
            variant="outlined"
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
            startIcon={isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
            sx={{ minHeight: 46, px: 1.5, color: COLORS.white, borderColor: COLORS.grayBorder }}
          >
            <ShortcutBadge varName="Toggle_Fullscreen" />
          </Button>

          <Button
            tabIndex={-1}
            data-tv-unfocusable="true"
            size="large"
            variant="outlined"
            onClick={(e) => setSettingsAnchor(e.currentTarget)}
            title="Settings"
            startIcon={<SettingsIcon />}
            sx={{ minHeight: 46, px: 1.5, color: COLORS.white, borderColor: COLORS.grayBorder }}
          />

          <Button
            tabIndex={-1}
            data-tv-unfocusable="true"
            size="large"
            startIcon={<AccountCircleIcon />}
            onClick={(e) => setProfileAnchor(e.currentTarget)}
            sx={{
              minHeight: 46,
              px: 2,
              color: COLORS.white,
              border: `1px solid ${COLORS.grayBorder}`,
            }}
          >
            {profile?.name || 'Profile'}
          </Button>
        </Toolbar>
      </AppBar>

      <Menu
        anchorEl={settingsAnchor}
        open={Boolean(settingsAnchor)}
        onClose={() => setSettingsAnchor(null)}
      >
        <SettingsMenuContent
          generatingThumbs={generatingThumbs}
          onGenerateThumbnails={handleGenerateThumbnails}
          minWidth={240}
        />
      </Menu>

      <Menu
        anchorEl={profileAnchor}
        open={Boolean(profileAnchor)}
        onClose={() => setProfileAnchor(null)}
      >
        <MenuItem
          sx={{ minHeight: 46, fontSize: '1rem' }}
          onClick={() => {
            setProfileAnchor(null);
            logout();
          }}
        >
          Switch Profile / Logout
        </MenuItem>
      </Menu>

      <Box component="main" sx={{ flex: 1, p: 2, pb: 14 }}>
        {children}
      </Box>

      <Box
        sx={{
          position: 'fixed',
          bottom: activeRoute === 'home' ? 78 : 20,
          right: 24,
          zIndex: 1000,
          pointerEvents: 'none',
        }}
      >
        <VirtualDpadLegend />
      </Box>
    </Box>
  );
};
