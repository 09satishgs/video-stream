import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { Box } from '@mui/material';
import {
  REMOTE_SHORTCUT_MAPPINGS,
  type RemoteShortcutMapping,
  type RemoteShortcutVar,
} from './remoteShortcutConfig';
import {
  activateFocusedElement,
  moveSpatialFocus,
  type SpatialDirection,
} from './spatialNavigation';
import { COLORS } from '../theme';

const DPAD_DIRECTION_MAP: Partial<Record<RemoteShortcutVar, SpatialDirection>> = {
  DPAD_UP: 'up',
  DPAD_DOWN: 'down',
  DPAD_LEFT: 'left',
  DPAD_RIGHT: 'right',
};

type ActionHandler = () => void;

interface RemoteShortcutContextValue {
  registerAction: (varName: RemoteShortcutVar, handler: ActionHandler) => () => void;
  getDisplayLabel: (varName: RemoteShortcutVar) => string | number | null;
}

const RemoteShortcutContext = createContext<RemoteShortcutContextValue | null>(null);

function matchesKeyboardEvent(e: KeyboardEvent, mapping: RemoteShortcutMapping): boolean {
  const hasBinding =
    (mapping.KEY !== undefined && mapping.KEY !== null && mapping.KEY !== '') ||
    (mapping.code !== undefined && mapping.code !== null && mapping.code !== '') ||
    (mapping.keyCode !== undefined && mapping.keyCode !== null) ||
    (mapping.which !== undefined && mapping.which !== null);

  if (!hasBinding) return false;

  if (mapping.KEY !== undefined && mapping.KEY !== null && mapping.KEY !== '' && e.key !== mapping.KEY) {
    return false;
  }
  if (mapping.code !== undefined && mapping.code !== null && mapping.code !== '' && e.code !== mapping.code) {
    return false;
  }
  const legacyKeyCode = (e as unknown as { keyCode?: number }).keyCode;
  if (mapping.keyCode !== undefined && mapping.keyCode !== null && legacyKeyCode !== mapping.keyCode) {
    return false;
  }
  const legacyWhich = (e as unknown as { which?: number }).which;
  if (mapping.which !== undefined && mapping.which !== null && legacyWhich !== mapping.which) {
    return false;
  }
  if (mapping.loc !== undefined && mapping.loc !== null && e.location !== mapping.loc) {
    return false;
  }
  return true;
}

export const RemoteShortcutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const handlersRef = useRef<Map<RemoteShortcutVar, ActionHandler[]>>(new Map());

  const labelMap = useMemo(() => {
    const map = new Map<RemoteShortcutVar, string | number>();
    for (const m of REMOTE_SHORTCUT_MAPPINGS) {
      map.set(m.var, m.displayLabel);
    }
    return map;
  }, []);

  const registerAction = useCallback((varName: RemoteShortcutVar, handler: ActionHandler) => {
    const list = handlersRef.current.get(varName) ?? [];
    list.push(handler);
    handlersRef.current.set(varName, list);

    return () => {
      const current = handlersRef.current.get(varName);
      if (!current) return;
      const idx = current.lastIndexOf(handler);
      if (idx >= 0) current.splice(idx, 1);
      if (current.length === 0) handlersRef.current.delete(varName);
    };
  }, []);

  const getDisplayLabel = useCallback(
    (varName: RemoteShortcutVar) => labelMap.get(varName) ?? null,
    [labelMap]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;

      const matched = REMOTE_SHORTCUT_MAPPINGS.filter((m) => matchesKeyboardEvent(e, m));
      if (matched.length === 0) return;

      for (const mapping of matched) {
        const stack = handlersRef.current.get(mapping.var);
        if (stack && stack.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          stack[stack.length - 1]();
          return;
        }

        // Built-in Virtual D-Pad navigation & OK activation
        const dpadDir = DPAD_DIRECTION_MAP[mapping.var];
        if (dpadDir) {
          e.preventDefault();
          e.stopPropagation();
          moveSpatialFocus(dpadDir);
          return;
        }
        if (mapping.var === 'DPAD_OK') {
          e.preventDefault();
          e.stopPropagation();
          activateFocusedElement();
          return;
        }

        // Built-in default handlers for global navigation & scrolling
        if (mapping.var === 'SCROLL_UP') {
          e.preventDefault();
          e.stopPropagation();
          window.scrollBy({ top: -320, behavior: 'smooth' });
          return;
        }
        if (mapping.var === 'SCROLL_DOWN') {
          e.preventDefault();
          e.stopPropagation();
          window.scrollBy({ top: 320, behavior: 'smooth' });
          return;
        }
        if (mapping.var === 'NAV_BACK') {
          e.preventDefault();
          e.stopPropagation();
          window.history.back();
          return;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <RemoteShortcutContext.Provider value={{ registerAction, getDisplayLabel }}>
      {children}
    </RemoteShortcutContext.Provider>
  );
};

export function useRemoteAction(
  varName: RemoteShortcutVar,
  handler: ActionHandler | null | undefined
): void {
  const ctx = useContext(RemoteShortcutContext);
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!ctx || !handlerRef.current) return;
    return ctx.registerAction(varName, () => handlerRef.current?.());
  }, [ctx, varName]);
}

export function useShortcutLabel(varName: RemoteShortcutVar): string | number | null {
  const ctx = useContext(RemoteShortcutContext);
  return ctx ? ctx.getDisplayLabel(varName) : null;
}

export const ShortcutBadge: React.FC<{ varName: RemoteShortcutVar }> = ({ varName }) => {
  const label = useShortcutLabel(varName);
  if (label === null || label === undefined || label === '') return null;

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 20,
        height: 20,
        px: 0.6,
        ml: 0.75,
        borderRadius: '4px',
        fontSize: '0.7rem',
        fontWeight: 800,
        lineHeight: 1,
        backgroundColor: COLORS.grayElevated,
        color: COLORS.white,
        border: `1px solid ${COLORS.grayBorder}`,
      }}
    >
      {label}
    </Box>
  );
};

const DPAD_GRID_CELLS: Array<{ varName: RemoteShortcutVar | null; isCenter?: boolean }> = [
  { varName: null },
  { varName: 'DPAD_UP' },
  { varName: null },
  { varName: 'DPAD_LEFT' },
  { varName: 'DPAD_OK', isCenter: true },
  { varName: 'DPAD_RIGHT' },
  { varName: null },
  { varName: 'DPAD_DOWN' },
  { varName: null },
];

export const VirtualDpadLegend: React.FC = () => {
  const ctx = useContext(RemoteShortcutContext);
  if (!ctx) return null;

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 52px)',
        gridTemplateRows: 'repeat(3, 28px)',
        gap: 0.4,
        p: 0.6,
        borderRadius: 1.5,
        backgroundColor: 'rgba(18, 21, 26, 0.9)',
        border: `1px solid ${COLORS.grayBorder}`,
      }}
    >
      {DPAD_GRID_CELLS.map((cell, idx) => {
        if (!cell.varName) {
          return <Box key={`empty-${idx}`} />;
        }
        const label = ctx.getDisplayLabel(cell.varName);
        if (label === null) {
          return <Box key={cell.varName} />;
        }
        return (
          <Box
            key={cell.varName}
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: cell.isCenter ? '50%' : '5px',
              fontSize: '0.72rem',
              fontWeight: 800,
              backgroundColor: cell.isCenter ? COLORS.white : COLORS.grayElevated,
              color: cell.isCenter ? COLORS.bgBlack : COLORS.white,
              border: `1px solid ${cell.isCenter ? COLORS.white : COLORS.grayBorder}`,
            }}
          >
            {label}
          </Box>
        );
      })}
    </Box>
  );
};
