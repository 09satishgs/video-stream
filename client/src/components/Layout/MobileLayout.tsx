import React, { useState } from 'react';
import {
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Toolbar,
  Typography,
} from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import FolderIcon from '@mui/icons-material/Folder';
import HistoryIcon from '@mui/icons-material/History';
import SettingsIcon from '@mui/icons-material/Settings';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import SyncIcon from '@mui/icons-material/Sync';
import { useAuth } from '../../context/AuthContext';
import { SPIN_ICON_SX, useLayoutActions } from '../../hooks/useLayoutActions';
import { SettingsMenuContent } from './SettingsMenuContent';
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
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const { syncing, generatingThumbs, handleSync, handleGenerateThumbnails } = useLayoutActions(
    () => setMenuAnchor(null)
  );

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
              <SyncIcon fontSize="small" sx={syncing ? SPIN_ICON_SX : undefined} />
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
        <SettingsMenuContent
          generatingThumbs={generatingThumbs}
          onGenerateThumbnails={handleGenerateThumbnails}
          minWidth={190}
        />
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
