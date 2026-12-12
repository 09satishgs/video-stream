import React from 'react';
import { Box, IconButton, Paper, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useDebugToast } from '../../context/DebugToastContext';
import { COLORS } from '../../theme';

export const DebugToast: React.FC = () => {
  const { enabled, messages, dismiss } = useDebugToast();
  if (!enabled || messages.length === 0) return null;

  return (
    <Box
      sx={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        zIndex: 2000,
        maxWidth: 360,
        pointerEvents: 'none',
      }}
    >
      <Stack spacing={0.5}>
        {messages.map((m) => (
          <Paper
            key={m.id}
            sx={{
              p: 1,
              backgroundColor: COLORS.grayElevated,
              border: `1px solid ${COLORS.grayBorder}`,
              pointerEvents: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 1,
            }}
          >
            <Typography variant="caption" sx={{ flex: 1, wordBreak: 'break-word', color: COLORS.white }}>
              {m.text}
            </Typography>
            <IconButton size="small" onClick={() => dismiss(m.id)} sx={{ p: 0.25 }}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Paper>
        ))}
      </Stack>
    </Box>
  );
};
