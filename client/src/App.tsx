import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Box, CircularProgress, CssBaseline, ThemeProvider } from '@mui/material';
import { appTheme, COLORS } from './theme';
import { apiFetch } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ViewModeProvider, useViewMode } from './context/ViewModeContext';
import { DebugToastProvider } from './context/DebugToastContext';
import { DebugToast } from './components/Common/DebugToast';
import { DashboardSwitchButton } from './components/Common/DashboardSwitchButton';
import { WebLayout, type AppRoute } from './components/Layout/WebLayout';
import { MobileLayout } from './components/Layout/MobileLayout';
import { TVLayout } from './components/Layout/TVLayout';
import { ProfileSelector } from './pages/ProfileSelector';
import { Home } from './pages/Home';
import { Explorer } from './pages/Explorer';
import { TVExplorer } from './pages/TVExplorer';
import { History } from './pages/History';
import { PlayerPage } from './pages/PlayerPage';
import { useTvNavigation } from './hooks/useTvNavigation';

const RemoteShortcutProvider = lazy(() =>
  import('./tv/RemoteShortcutContext').then((m) => ({ default: m.RemoteShortcutProvider }))
);

function parseHash(rawHash: string): {
  route: AppRoute;
  path: string;
  start?: number;
} {
  const cleaned = rawHash.replace(/^#\/?/, '');
  const [routePart, queryPart] = cleaned.split('?');
  const params = new URLSearchParams(queryPart || '');
  const path = params.get('path') || '';
  const startRaw = params.get('start');
  const start = startRaw !== null ? Number(startRaw) : undefined;

  if (routePart === 'explorer') return { route: 'explorer', path };
  if (routePart === 'history') return { route: 'history', path };
  if (routePart === 'play' && path) return { route: 'play', path, start };
  return { route: 'home', path };
}

const AppShell: React.FC = () => {
  const { profile, isLoading } = useAuth();
  const { resolvedMode } = useViewMode();
  const [hash, setHash] = useState<string>(() => window.location.hash || '#/home');
  const hasSyncedOnOpenRef = useRef(false);

  useEffect(() => {
    if (!profile || hasSyncedOnOpenRef.current) return;
    hasSyncedOnOpenRef.current = true;
    void apiFetch('/video/sync', { method: 'POST' }).catch(() => {
      // ignore sync error on startup
    });
  }, [profile]);

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash || '#/home');
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextHash: string) => {
    window.location.hash = nextHash;
  }, []);

  const parsed = parseHash(hash);

  useTvNavigation({
    enabled: resolvedMode === 'tv' && parsed.route !== 'play',
    onBack: () => {
      if (parsed.route !== 'home') navigate('#/home');
    },
  });

  if (isLoading) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          backgroundColor: COLORS.bgBlack,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CircularProgress size={32} />
      </Box>
    );
  }

  if (!profile) {
    return <ProfileSelector />;
  }

  let content: React.ReactNode;
  if (parsed.route === 'play') {
    content = (
      <PlayerPage
        videoPath={parsed.path}
        initialTime={parsed.start}
        onNavigate={navigate}
      />
    );
  } else {
    let Layout = WebLayout;
    if (resolvedMode === 'mobile') Layout = MobileLayout;
    else if (resolvedMode === 'tv') Layout = TVLayout;

    const ExplorerComponent = resolvedMode === 'tv' ? TVExplorer : Explorer;

    content = (
      <Layout activeRoute={parsed.route} onNavigate={navigate}>
        {parsed.route === 'home' && <Home onNavigate={navigate} />}
        {parsed.route === 'explorer' && (
          <ExplorerComponent currentPath={parsed.path} onNavigate={navigate} />
        )}
        {parsed.route === 'history' && <History onNavigate={navigate} />}
      </Layout>
    );
  }

  if (resolvedMode === 'tv') {
    return (
      <Suspense fallback={null}>
        <RemoteShortcutProvider>{content}</RemoteShortcutProvider>
      </Suspense>
    );
  }

  return <>{content}</>;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider theme={appTheme}>
      <CssBaseline />
      <DebugToastProvider>
        <ViewModeProvider>
          <AuthProvider>
            <AppShell />
            <DashboardSwitchButton />
            <DebugToast />
          </AuthProvider>
        </ViewModeProvider>
      </DebugToastProvider>
    </ThemeProvider>
  );
};
