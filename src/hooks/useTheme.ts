// src/hooks/useTheme.ts

import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { parseCSSVariables, cssToThemeVariables } from '../services/theme.service';
import { ThemeVariables } from '../types';

export function useTheme(): { theme: ThemeVariables; css: string; themeName: string } {
  const { state } = useApp();

  const activeTheme = useMemo(
    () => state.themes.find((t) => t.id === state.activeThemeId),
    [state.themes, state.activeThemeId],
  );

  const css = activeTheme?.cssContent ?? '';
  const themeName = activeTheme?.name ?? 'Default';

  const theme = useMemo((): ThemeVariables => {
    const vars = parseCSSVariables(css);
    return cssToThemeVariables(vars);
  }, [css]);

  return { theme, css, themeName };
}
