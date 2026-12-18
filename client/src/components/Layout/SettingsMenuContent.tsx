import React from 'react';
import {
  Box,
  Button,
  Divider,
  FormControlLabel,
  Radio,
  RadioGroup,
  Switch,
  Typography,
} from '@mui/material';
import { useViewMode, type ForcedViewMode } from '../../context/ViewModeContext';
import { useDebugToast } from '../../context/DebugToastContext';
import { COLORS } from '../../theme';

interface SettingsMenuContentProps {
  generatingThumbs: boolean;
  onGenerateThumbnails: () => void;
  minWidth?: number;
}

export const SettingsMenuContent: React.FC<SettingsMenuContentProps> = ({
  generatingThumbs,
  onGenerateThumbnails,
  minWidth = 200,
}) => {
  const { forcedMode, setForcedMode } = useViewMode();
  const { enabled: debugEnabled, setEnabled: setDebugEnabled } = useDebugToast();

  return (
    <Box sx={{ px: 2, py: 1, minWidth }}>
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
        onClick={onGenerateThumbnails}
      >
        {generatingThumbs ? 'Starting...' : 'Generate Thumbnails'}
      </Button>
    </Box>
  );
};
