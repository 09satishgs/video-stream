import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import PersonIcon from '@mui/icons-material/Person';
import BackspaceIcon from '@mui/icons-material/Backspace';
import CloseIcon from '@mui/icons-material/Close';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useViewMode } from '../context/ViewModeContext';
import type { PublicProfile } from '../types/api';
import { COLORS } from '../theme';

export const ProfileSelector: React.FC = () => {
  const { login } = useAuth();
  const { resolvedMode } = useViewMode();
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedProfile) return;
    const timer = window.setTimeout(() => {
      pinInputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [selectedProfile, error]);

  useEffect(() => {
    apiFetch<{ profiles: PublicProfile[] }>('/profiles')
      .then((res) => setProfiles(res.profiles))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load profiles'))
      .finally(() => setLoading(false));
  }, []);

  const submitLogin = async (profile: PublicProfile, enteredPin?: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await login(profile.id, enteredPin, resolvedMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
      setPin('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileClick = (p: PublicProfile) => {
    setError(null);
    if (!p.hasPin) {
      void submitLogin(p);
    } else {
      setSelectedProfile(p);
      setPin('');
    }
  };

  const handlePinChange = (raw: string) => {
    if (submitting) return;
    const next = raw.replace(/\D/g, '').slice(0, 4);
    setPin(next);
    if (next.length === 4 && selectedProfile) {
      void submitLogin(selectedProfile, next);
    }
  };

  const handleDigit = (digit: string) => {
    if (submitting || pin.length >= 4) return;
    handlePinChange(pin + digit);
    pinInputRef.current?.focus();
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    pinInputRef.current?.focus();
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        backgroundColor: COLORS.bgBlack,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 0.5, letterSpacing: '-0.03em' }}>
        LOCALFLIX
      </Typography>
      <Typography variant="body2" sx={{ color: COLORS.grayMuted, mb: 3 }}>
        Select a household profile
      </Typography>

      {loading ? (
        <CircularProgress size={28} />
      ) : (
        <Grid container spacing={1.5} justifyContent="center" sx={{ maxWidth: 680 }}>
          {profiles.map((p) => (
            <Grid size={{ xs: 6, sm: 4 }} key={p.id}>
              <Card>
                <CardActionArea
                  data-tv-focusable="true"
                  onClick={() => handleProfileClick(p)}
                  sx={{ p: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}
                >
                  <Box
                    sx={{
                      width: 56,
                      height: 56,
                      borderRadius: '50%',
                      backgroundColor: COLORS.grayElevated,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                    }}
                  >
                    <PersonIcon sx={{ fontSize: 30, color: COLORS.white }} />
                    {p.hasPin && (
                      <LockIcon
                        sx={{
                          fontSize: 16,
                          position: 'absolute',
                          bottom: -2,
                          right: -2,
                          backgroundColor: COLORS.slateDark,
                          borderRadius: '50%',
                          p: 0.25,
                        }}
                      />
                    )}
                  </Box>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    {p.name}
                  </Typography>
                </CardActionArea>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {error && !selectedProfile && (
        <Typography variant="body2" color="error" sx={{ mt: 2 }}>
          {error}
        </Typography>
      )}

      <Dialog
        open={Boolean(selectedProfile)}
        onClose={() => setSelectedProfile(null)}
        fullScreen={resolvedMode === 'mobile'}
        maxWidth="xs"
        fullWidth
        slotProps={{
          transition: {
            onEntered: () => pinInputRef.current?.focus(),
          },
        }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.25 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            Enter PIN — {selectedProfile?.name}
          </Typography>
          <IconButton size="small" onClick={() => setSelectedProfile(null)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pb: 2.5 }}>
          <Stack alignItems="center" spacing={2}>
            <Box
              onClick={() => pinInputRef.current?.focus()}
              sx={{ position: 'relative', cursor: 'text', py: 1, px: 2 }}
            >
              <Box
                component="input"
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label="Profile PIN"
                autoFocus
                maxLength={4}
                value={pin}
                disabled={submitting}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  handlePinChange(e.target.value)
                }
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === 'Escape') {
                    setSelectedProfile(null);
                  }
                }}
                sx={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  opacity: 0,
                  border: 0,
                  p: 0,
                  m: 0,
                  cursor: 'text',
                }}
              />
              <Stack direction="row" spacing={1.5}>
                {[0, 1, 2, 3].map((i) => (
                  <Box
                    key={i}
                    sx={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      border: `2px solid ${COLORS.white}`,
                      backgroundColor: pin.length > i ? COLORS.white : 'transparent',
                    }}
                  />
                ))}
              </Stack>
            </Box>

            {error && (
              <Typography variant="caption" color="error">
                {error}
              </Typography>
            )}

            <Grid container spacing={1} sx={{ maxWidth: 240 }}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <Grid size={4} key={digit}>
                  <Button
                    fullWidth
                    variant="outlined"
                    onClick={() => handleDigit(digit)}
                    disabled={submitting}
                    sx={{ py: 1.25, fontSize: '1.1rem' }}
                  >
                    {digit}
                  </Button>
                </Grid>
              ))}
              <Grid size={4} />
              <Grid size={4}>
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={() => handleDigit('0')}
                  disabled={submitting}
                  sx={{ py: 1.25, fontSize: '1.1rem' }}
                >
                  0
                </Button>
              </Grid>
              <Grid size={4}>
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={handleBackspace}
                  disabled={submitting}
                  sx={{ py: 1.25 }}
                >
                  <BackspaceIcon fontSize="small" />
                </Button>
              </Grid>
            </Grid>
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
};
