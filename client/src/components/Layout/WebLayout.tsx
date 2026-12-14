import React, { useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Divider,
  FormControlLabel,
  IconButton,
  Menu,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  Switch,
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
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useViewMode, type ForcedViewMode } from '../../context/ViewModeContext';
import { useDebugToast } from '../../context/DebugToastContext';
import { COLORS } from '../../theme';

export type AppRoute = 'home' | 'explorer' | 'history' | 'play';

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
  const { forcedMode, setForcedMode } = useViewMode();
  const { enabled: debugEnabled, setEnabled: setDebugEnabled } = useDebugToast();

  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [syncing, setSyncing] = useState(false);
  const [generatingThumbs, setGeneratingThumbs] = useState(false);
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);

  const handleGenerateThumbnails = async () => {
    if (generatingThumbs) return;
    setGeneratingThumbs(true);
    try {
      await apiFetch('/video/thumbnails/generate', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setGeneratingThumbs(false);
      setSettingsAnchor(null);
    }
  };

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await apiFetch('/video/sync', { method: 'POST' });
    } catch {
      // error logged by DebugToast if enabled
    } finally {
      setSyncing(false);
    }
  };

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
            <Button
              startIcon={<HomeIcon fontSize="small" />}
              onClick={() => onNavigate('#/home')}
              sx={{
                color: activeRoute === 'home' ? COLORS.bgBlack : COLORS.white,
                backgroundColor: activeRoute === 'home' ? COLORS.white : 'transparent',
                '&:hover': {
                  backgroundColor: activeRoute === 'home' ? '#e2e5ea' : COLORS.grayHover,
                },
              }}
            >
              Home
            </Button>
            <Button
              startIcon={<FolderIcon fontSize="small" />}
              onClick={() => onNavigate('#/explorer')}
              sx={{
                color: activeRoute === 'explorer' ? COLORS.bgBlack : COLORS.white,
                backgroundColor: activeRoute === 'explorer' ? COLORS.white : 'transparent',
                '&:hover': {
                  backgroundColor: activeRoute === 'explorer' ? '#e2e5ea' : COLORS.grayHover,
                },
              }}
            >
              Explorer
            </Button>
            <Button
              startIcon={<HistoryIcon fontSize="small" />}
              onClick={() => onNavigate('#/history')}
              sx={{
                color: activeRoute === 'history' ? COLORS.bgBlack : COLORS.white,
                backgroundColor: activeRoute === 'history' ? COLORS.white : 'transparent',
                '&:hover': {
                  backgroundColor: activeRoute === 'history' ? '#e2e5ea' : COLORS.grayHover,
                },
              }}
            >
              History
            </Button>
          </Stack>

          {profile?.isAdmin && (
            <IconButton
              size="small"
              onClick={handleSync}
              disabled={syncing}
              title="Sync Jellyfin Library"
            >
              <SyncIcon
                fontSize="small"
                sx={
                  syncing
                    ? {
                        animation: 'spin 1s linear infinite',
                        '@keyframes spin': {
                          '0%': { transform: 'rotate(0deg)' },
                          '100%': { transform: 'rotate(360deg)' },
                        },
                      }
                    : undefined
                }
              />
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
        <Box sx={{ px: 2, py: 1, minWidth: 200 }}>
          <Typography variant="caption" sx={{ color: COLORS.grayMuted, fontWeight: 700 }}>
            VIEW MODE
          </Typography>
          <RadioGroup
            value={forcedMode}
            onChange={(e) => setForcedMode(e.target.value as ForcedViewMode)}
          >
            <FormControlLabel value="auto" control={<Radio size="small" />} label="Auto" />
            <FormControlLabel value="web" control={<Radio size="small" />} label="Web" />
            <FormControlLabel value="mobile" control={<Radio size="small" />} label="Mobile" />
            <FormControlLabel value="tv" control={<Radio size="small" />} label="TV" />
          </RadioGroup>
          <Divider sx={{ my: 0.75 }} />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={debugEnabled}
                onChange={(e) => setDebugEnabled(e.target.checked)}
              />
            }
            label={<Typography variant="body2">Debug Toast</Typography>}
          />
          <Divider sx={{ my: 0.75 }} />
          <Button
            fullWidth
            variant="outlined"
            size="small"
            disabled={generatingThumbs}
            onClick={handleGenerateThumbnails}
          >
            {generatingThumbs ? 'Starting...' : 'Generate Thumbnails'}
          </Button>
        </Box>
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
