// src/context/AppContext.tsx

import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import {
  AppState,
  AppAction,
  INITIAL_STATE,
  AppPreferences,
  Theme,
  CurrentFile,
} from '../types';
import {
  loadThemes,
  saveThemes,
  getActiveThemeId,
  setActiveThemeId,
  generateThemeId,
  seedDefaultCSS,
  readThemeCSS,
  writeThemeCSS,
  deleteThemeCSS,
} from '../services/theme.service';
import { ensureMobmarkDir } from '../services/file.service';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CSS, PRESET_VERSION } from '../themes/default';

const PREFS_KEY = 'mobmark_preferences';
const PRESET_VERSION_KEY = 'mobmark_preset_version';

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  actions: AppActions;
}

interface AppActions {
  openFile: (file: CurrentFile) => void;
  closeFile: () => void;
  updateContent: (content: string) => void;
  toggleEditMode: () => void;
  addTheme: (theme: Theme) => Promise<void>;
  deleteTheme: (id: string) => Promise<void>;
  selectTheme: (id: string) => Promise<void>;
  updatePreferences: (prefs: Partial<AppPreferences>) => Promise<void>;
  refreshThemes: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_FILE':
      return { ...state, currentFile: action.payload };
    case 'SET_CONTENT':
      return {
        ...state,
        currentFile: state.currentFile
          ? { ...state.currentFile, content: action.payload }
          : null,
      };
    case 'SET_EDIT_MODE':
      return { ...state, editMode: action.payload };
    case 'SET_THEMES':
      return { ...state, themes: action.payload };
    case 'ADD_THEME':
      return { ...state, themes: [...state.themes, action.payload] };
    case 'REMOVE_THEME':
      return { ...state, themes: state.themes.filter((t) => t.id !== action.payload) };
    case 'SET_ACTIVE_THEME':
      return { ...state, activeThemeId: action.payload };
    case 'SET_PREFERENCES':
      return { ...state, preferences: { ...state.preferences, ...action.payload } };
    default:
      return state;
  }
}

/** Load CSS from file for each theme, populate cssContent */
async function hydrateThemes(themes: Theme[]): Promise<Theme[]> {
  const result: Theme[] = [];
  for (const t of themes) {
    try {
      const css = await readThemeCSS(t.fileName);
      result.push({ ...t, cssContent: css });
    } catch {
      // File missing — keep entry with empty cssContent (will be removed on seed)
      result.push({ ...t, cssContent: '' });
    }
  }
  return result;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);

  useEffect(() => {
    const init = async () => {
      await ensureMobmarkDir();

      // Seed default.css to styles/ if missing or outdated
      await seedDefaultCSS(DEFAULT_CSS);
      const storedVersion = await AsyncStorage.getItem(PRESET_VERSION_KEY);
      const needsUpdate = storedVersion !== String(PRESET_VERSION);
      if (needsUpdate) {
        await writeThemeCSS('default.css', DEFAULT_CSS);
        await AsyncStorage.setItem(PRESET_VERSION_KEY, String(PRESET_VERSION));
      }

      let themes = await loadThemes();

      // Ensure preset entry exists in theme list
      const presetIndex = themes.findIndex((t) => t.isPreset);
      if (presetIndex === -1) {
        themes.unshift({
          id: generateThemeId(),
          name: 'Default',
          cssContent: '',
          fileName: 'default.css',
          isPreset: true,
        });
        await saveThemes(themes);
      } else if (needsUpdate) {
        themes[presetIndex] = { ...themes[presetIndex], cssContent: '' };
        await saveThemes(themes);
      }

      // Hydrate cssContent from files
      themes = await hydrateThemes(themes);
      dispatch({ type: 'SET_THEMES', payload: themes });

      const activeId = await getActiveThemeId();
      if (activeId) {
        dispatch({ type: 'SET_ACTIVE_THEME', payload: activeId });
      } else if (themes.length > 0) {
        dispatch({ type: 'SET_ACTIVE_THEME', payload: themes[0].id });
      }

      const rawPrefs = await AsyncStorage.getItem(PREFS_KEY);
      if (rawPrefs) {
        const prefs = JSON.parse(rawPrefs) as AppPreferences;
        dispatch({ type: 'SET_PREFERENCES', payload: prefs });
      }
    };
    init();
  }, []);

  const actions: AppActions = {
    openFile(file: CurrentFile) {
      dispatch({ type: 'SET_FILE', payload: file });
      dispatch({ type: 'SET_EDIT_MODE', payload: 'preview' });
    },

    closeFile() {
      dispatch({ type: 'SET_FILE', payload: null });
    },

    updateContent(content: string) {
      dispatch({ type: 'SET_CONTENT', payload: content });
    },

    toggleEditMode() {
      dispatch({
        type: 'SET_EDIT_MODE',
        payload: state.editMode === 'preview' ? 'source' : 'preview',
      });
    },

    async addTheme(theme: Theme) {
      // Write CSS to file
      await writeThemeCSS(theme.fileName, theme.cssContent);
      const updated = [...state.themes, theme];
      await saveThemes(updated);
      dispatch({ type: 'ADD_THEME', payload: theme });
    },

    async deleteTheme(id: string) {
      const theme = state.themes.find((t) => t.id === id);
      if (!theme || theme.isPreset) return;
      // Delete CSS file
      await deleteThemeCSS(theme.fileName).catch(() => {});
      await saveThemes(state.themes.filter((t) => t.id !== id));
      dispatch({ type: 'REMOVE_THEME', payload: id });

      if (state.activeThemeId === id && state.themes.length > 1) {
        const next = state.themes.find((t) => t.id !== id);
        if (next) {
          await setActiveThemeId(next.id);
          dispatch({ type: 'SET_ACTIVE_THEME', payload: next.id });
        }
      }
    },

    async selectTheme(id: string) {
      await setActiveThemeId(id);
      dispatch({ type: 'SET_ACTIVE_THEME', payload: id });
    },

    async updatePreferences(prefs: Partial<AppPreferences>) {
      const updated = { ...state.preferences, ...prefs };
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(updated));
      dispatch({ type: 'SET_PREFERENCES', payload: updated });
    },

    async refreshThemes() {
      let themes = await loadThemes();
      themes = await hydrateThemes(themes);
      dispatch({ type: 'SET_THEMES', payload: themes });
    },
  };

  return (
    <AppContext.Provider value={{ state, dispatch, actions }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
