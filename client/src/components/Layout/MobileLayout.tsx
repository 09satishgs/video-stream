import React, { useState } from 'react';
import {
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Divider,
  FormControlLabel,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Switch,
  Toolbar,
  Typography,
} from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import FolderIcon from '@mui/icons-material/Folder';
import HistoryIcon from '@mui/icons-material/History';
import SettingsIcon from '@mui/icons-material/Settings';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import SyncIcon from '@mui/icons-material/Sync';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useViewMode, type ForcedViewMode } from '../../context/ViewModeContext';
import { useDebugToast } from '../../context/DebugToastContext';
import type { AppRoute } from './WebLayout';
import { COLORS } from '../../theme';

interface MobileLayoutProps {
  activeRoute: AppRoute;
  onNavigate: (hash: string) => void;
  children: React.ReactNode;
}

export const MobileLayout: React.FC<MobileLayoutProps> = ({
  activeRoute,
  onNavigate,
  children,
}) => {
  const { profile, logout } = useAuth();
  const { forcedMode, setForcedMode } = useViewMode();
  const { enabled: debugEnabled, setEnabled: setDebugEnabled } = useDebugToast();

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [generatingThumbs, setGeneratingThumbs] = useState(false);

  const handleGenerateThumbnails = async () => {
    if (generatingThumbs) return;
    setGeneratingThumbs(true);
    try {
      await apiFetch('/video/thumbnails/generate', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setGeneratingThumbs(false);
      setMenuAnchor(null);
    }
  };

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await apiFetch('/video/sync', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', backgroundColor: COLORS.bgBlack, pb: 7 }}>
      <AppBar position="sticky">
        <Toolbar variant="dense" sx={{ minHeight: 44, px: 1.25 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 800, flex: 1, letterSpacing: '-0.03em' }}>
            LOCALFLIX
          </Typography>
          <Typography variant="caption" sx={{ color: COLORS.grayMuted, mr: 0.5 }}>
            {profile?.name}
          </Typography>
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
          <IconButton size="small" onClick={(e) => setMenuAnchor(e.currentTarget)}>
            <SettingsIcon fontSize="small" />
          </IconButton>
        </Toolbar>
      </AppBar>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        <Box sx={{ px: 2, py: 1, minWidth: 190 }}>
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
        <Divider />
        <MenuItem
          onClick={() => {
            setMenuAnchor(null);
            logout();
          }}
        >
          <AccountCircleIcon fontSize="small" sx={{ mr: 1 }} /> Switch Profile
        </MenuItem>
      </Menu>

      <Box component="main" sx={{ p: 1 }}>
        {children}
      </Box>

      <Paper
        sx={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 1100,
          borderTop: `1px solid ${COLORS.grayBorder}`,
          backgroundColor: COLORS.slateDark,
        }}
        elevation={0}
      >
        <BottomNavigation
          value={activeRoute}
          onChange={(_e, val) => onNavigate(`#/${val}`)}
          sx={{
            height: 52,
            backgroundColor: COLORS.slateDark,
            '& .MuiBottomNavigationAction-root': {
              color: COLORS.grayMuted,
              minWidth: 60,
              py: 0.5,
            },
            '& .Mui-selected': {
              color: COLORS.white,
            },
          }}
        >
          <BottomNavigationAction label="Home" value="home" icon={<HomeIcon fontSize="small" />} />
          <BottomNavigationAction label="Explorer" value="explorer" icon={<FolderIcon fontSize="small" />} />
          <BottomNavigationAction label="History" value="history" icon={<HistoryIcon fontSize="small" />} />
        </BottomNavigation>
      </Paper>
    </Box>
  );
};
