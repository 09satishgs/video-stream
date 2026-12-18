import { createTheme } from '@mui/material/styles';

export const COLORS = {
  pureBlack: '#000000',
  bgBlack: '#0a0a0c',
  slateDark: '#12151a',
  slateSurface: '#181c22',
  grayHover: '#222730',
  grayElevated: '#2a303b',
  grayBorder: '#343b48',
  grayMuted: '#9aa2b1',
  white: '#ffffff',
  whiteHover: '#e2e5ea',
  redDanger: '#d32f2f',
  redDangerHover: '#b71c1c',
};

export const appTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: COLORS.white,
      contrastText: COLORS.bgBlack,
    },
    secondary: {
      main: COLORS.slateSurface,
      contrastText: COLORS.white,
    },
    error: {
      main: COLORS.redDanger,
    },
    background: {
      default: COLORS.bgBlack,
      paper: COLORS.slateDark,
    },
    text: {
      primary: COLORS.white,
      secondary: COLORS.grayMuted,
    },
    divider: COLORS.grayBorder,
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h4: { fontWeight: 700, letterSpacing: '-0.02em' },
    h5: { fontWeight: 700, letterSpacing: '-0.01em' },
    h6: { fontWeight: 600 },
    body2: { fontSize: '0.82rem' },
    caption: { fontSize: '0.72rem' },
  },
  shape: {
    borderRadius: 6,
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: COLORS.bgBlack,
          color: COLORS.white,
          margin: 0,
          padding: 0,
          overflowX: 'hidden',
          '&.tv-mode-active *:focus-visible, &.tv-mode-active [data-tv-focused="true"]': {
            outline: `3px solid ${COLORS.white}`,
            outlineOffset: '2px',
            backgroundColor: COLORS.grayHover,
          },
        },
        '*::-webkit-scrollbar': {
          width: '6px',
          height: '6px',
        },
        '*::-webkit-scrollbar-track': {
          background: COLORS.bgBlack,
        },
        '*::-webkit-scrollbar-thumb': {
          background: COLORS.grayBorder,
          borderRadius: '3px',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: COLORS.slateDark,
          backgroundImage: 'none',
          borderBottom: `1px solid ${COLORS.grayBorder}`,
          boxShadow: 'none',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          backgroundColor: COLORS.slateDark,
          borderColor: COLORS.grayBorder,
        },
      },
    },
    MuiButton: {
      defaultProps: {
        size: 'small',
      },
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          borderRadius: 4,
          padding: '4px 10px',
          minWidth: 'auto',
        },
        containedPrimary: {
          backgroundColor: COLORS.white,
          color: COLORS.bgBlack,
          '&:hover': {
            backgroundColor: COLORS.whiteHover,
          },
        },
        outlined: {
          borderColor: COLORS.grayBorder,
          color: COLORS.white,
          '&:hover': {
            borderColor: COLORS.white,
            backgroundColor: COLORS.grayHover,
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundColor: COLORS.slateSurface,
          border: `1px solid ${COLORS.grayBorder}`,
          transition: 'background-color 140ms ease, border-color 140ms ease, transform 140ms ease',
          '&:hover': {
            backgroundColor: COLORS.grayHover,
            borderColor: COLORS.grayMuted,
          },
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          backgroundColor: COLORS.slateSurface,
          border: `1px solid ${COLORS.grayBorder}`,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: COLORS.slateDark,
          border: `1px solid ${COLORS.grayBorder}`,
        },
      },
    },
  },
});
