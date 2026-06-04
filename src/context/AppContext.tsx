// src/context/AppContext.tsx

import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import {
  AppState,
  AppAction,
  INITIAL_STATE,
  AppPreferences,
  Theme,
  CurrentFile,
  DEFAULT_PREFERENCES,
} from '../types';
import { loadThemes, saveThemes, getActiveThemeId, setActiveThemeId } from '../services/theme.service';
import { ensureMobmarkDir } from '../services/file.service';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LIGHT_CSS, PRESET_VERSION } from '../themes/default';
import { DARK_CSS } from '../themes/dark';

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

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);

  useEffect(() => {
    const init = async () => {
      await ensureMobmarkDir();

      let themes = await loadThemes();
      const storedVersion = await AsyncStorage.getItem(PRESET_VERSION_KEY);
      const needsUpdate = storedVersion !== String(PRESET_VERSION);

      // Migrate old "Default" preset to "Light"
      const oldDefaultIdx = themes.findIndex((t) => t.isPreset && t.name === 'Default');
      if (oldDefaultIdx !== -1) {
        themes[oldDefaultIdx] = { ...themes[oldDefaultIdx], name: 'Light', cssContent: LIGHT_CSS };
      }

      const presets = [
        { id: 'preset_light', name: 'Light', cssContent: LIGHT_CSS },
        { id: 'preset_dark', name: 'Dark', cssContent: DARK_CSS },
      ];
      for (const preset of presets) {
        const idx = themes.findIndex((t) => t.isPreset && t.name === preset.name);
        if (idx === -1) {
          themes.unshift({ ...preset, isPreset: true });
        } else if (needsUpdate) {
          themes[idx] = { ...themes[idx], cssContent: preset.cssContent };
        }
      }

      if (needsUpdate) {
        await saveThemes(themes);
        await AsyncStorage.setItem(PRESET_VERSION_KEY, String(PRESET_VERSION));
      }
      dispatch({ type: 'SET_THEMES', payload: themes });

      const activeId = await getActiveThemeId();
      if (activeId) {
        dispatch({ type: 'SET_ACTIVE_THEME', payload: activeId });
      } else if (themes.length > 0) {
        dispatch({ type: 'SET_ACTIVE_THEME', payload: themes[0].id });
      }

      const rawPrefs = await AsyncStorage.getItem(PREFS_KEY);
      if (rawPrefs) {
        const stored = JSON.parse(rawPrefs) as Partial<AppPreferences>;
        const prefs: AppPreferences = { ...DEFAULT_PREFERENCES, ...stored };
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
      const updated = [...state.themes, theme];
      await saveThemes(updated);
      dispatch({ type: 'ADD_THEME', payload: theme });
    },

    async deleteTheme(id: string) {
      const theme = state.themes.find((t) => t.id === id);
      if (!theme || theme.isPreset) return;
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
      const themes = await loadThemes();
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
