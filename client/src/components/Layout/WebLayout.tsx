import React, { useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Typography,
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
import { COLORS } from '../../theme';

export type AppRoute = 'home' | 'explorer' | 'history' | 'play';

const NAV_ITEMS: Array<{ route: AppRoute; label: string; hash: string; icon: React.ReactNode }> = [
  { route: 'home', label: 'Home', hash: '#/home', icon: <HomeIcon fontSize="small" /> },
  { route: 'explorer', label: 'Explorer', hash: '#/explorer', icon: <FolderIcon fontSize="small" /> },
  { route: 'history', label: 'History', hash: '#/history', icon: <HistoryIcon fontSize="small" /> },
];

interface WebLayoutProps {
  activeRoute: AppRoute;
  onNavigate: (hash: string) => void;
  children: React.ReactNode;
}

export const WebLayout: React.FC<WebLayoutProps> = ({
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

  return (
    <Box sx={{ minHeight: '100vh', backgroundColor: COLORS.bgBlack, display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky">
        <Toolbar variant="dense" sx={{ minHeight: 46, px: 1.5, gap: 1 }}>
          <Typography
            variant="subtitle1"
            onClick={() => onNavigate('#/home')}
            sx={{
              fontWeight: 800,
              letterSpacing: '-0.03em',
              cursor: 'pointer',
              mr: 1.5,
              color: COLORS.white,
            }}
          >
            LOCALFLIX
          </Typography>

          <Stack direction="row" spacing={0.5} sx={{ flex: 1 }}>
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.route;
              return (
                <Button
                  key={item.route}
                  startIcon={item.icon}
                  onClick={() => onNavigate(item.hash)}
                  sx={{
                    color: isActive ? COLORS.bgBlack : COLORS.white,
                    backgroundColor: isActive ? COLORS.white : 'transparent',
                    '&:hover': {
                      backgroundColor: isActive ? COLORS.whiteHover : COLORS.grayHover,
                    },
                  }}
                >
                  {item.label}
                </Button>
              );
            })}
          </Stack>

          {profile?.isAdmin && (
            <IconButton
              size="small"
              onClick={handleSync}
              disabled={syncing}
              title="Sync Jellyfin Library"
            >
              <SyncIcon fontSize="small" sx={syncing ? SPIN_ICON_SX : undefined} />
            </IconButton>
          )}

          <IconButton size="small" onClick={toggleFullscreen} title="Toggle Fullscreen">
            {isFullscreen ? <FullscreenExitIcon fontSize="small" /> : <FullscreenIcon fontSize="small" />}
          </IconButton>

          <IconButton
            size="small"
            onClick={(e) => setSettingsAnchor(e.currentTarget)}
            title="Settings"
          >
            <SettingsIcon fontSize="small" />
          </IconButton>

          <Button
            size="small"
            startIcon={<AccountCircleIcon fontSize="small" />}
            onClick={(e) => setProfileAnchor(e.currentTarget)}
            sx={{ color: COLORS.white }}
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
          minWidth={200}
        />
      </Menu>

      <Menu
        anchorEl={profileAnchor}
        open={Boolean(profileAnchor)}
        onClose={() => setProfileAnchor(null)}
      >
        <MenuItem
          onClick={() => {
            setProfileAnchor(null);
            logout();
          }}
        >
          Switch Profile / Logout
        </MenuItem>
      </Menu>

      <Box component="main" sx={{ flex: 1, p: 1.5 }}>
        {children}
      </Box>
    </Box>
  );
};
