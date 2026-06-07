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
  TOOLBAR_KEYS,
} from '../types';
import { loadThemes, saveThemes, getActiveThemeId, setActiveThemeId } from '../services/theme.service';
import { ensureMobmarkDir } from '../services/file.service';
import { initMermaidCache } from '../services/mermaid-cache.service';
import { initKatexCache } from '../services/katex-cache.service';
import { initEchartsCache } from '../services/echarts-cache.service';
import { initGraphvizCache } from '../services/graphviz-cache.service';
import { initAbcjsCache } from '../services/abcjs-cache.service';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LIGHT_CSS } from '../themes/default';
import { DARK_CSS } from '../themes/dark';

const PREFS_KEY = 'mobmark_preferences';

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  actions: AppActions;
  cachePrompt: boolean;
  cacheDownloading: boolean;
  cacheProgress: { done: number; total: number };
  onDownloadCaches: () => void;
  onSkipCaches: () => void;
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

const MERMAID_CACHE_FILE = FileSystem.cacheDirectory + 'mermaid.min.js';
const KATEX_CACHE_FILE = FileSystem.cacheDirectory + 'katex/katex.min.css';
const ECHARTS_CACHE_FILE = FileSystem.cacheDirectory + 'echarts.min.js';
const GRAPHVIZ_CACHE_FILE = FileSystem.cacheDirectory + 'viz-standalone.js';
const ABCJS_CACHE_FILE = FileSystem.cacheDirectory + 'abcjs-basic-min.js';
const CACHE_PROMPT_KEY = 'mobmark_cache_prompt_shown';

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const [cachePrompt, setCachePrompt] = React.useState(false);
  const [cacheDownloading, setCacheDownloading] = React.useState(false);
  const [cacheProgress, setCacheProgress] = React.useState({ done: 0, total: 1 });

  const checkCaches = async () => {
    try {
      const [mInfo, kInfo, eInfo, gInfo, aInfo, promptShown] = await Promise.all([
        FileSystem.getInfoAsync(MERMAID_CACHE_FILE),
        FileSystem.getInfoAsync(KATEX_CACHE_FILE),
        FileSystem.getInfoAsync(ECHARTS_CACHE_FILE),
        FileSystem.getInfoAsync(GRAPHVIZ_CACHE_FILE),
        FileSystem.getInfoAsync(ABCJS_CACHE_FILE),
        AsyncStorage.getItem(CACHE_PROMPT_KEY),
      ]);
      const allCached = mInfo.exists && kInfo.exists && eInfo.exists && gInfo.exists && aInfo.exists;
      if (allCached) {
        initMermaidCache();
        initKatexCache();
        initEchartsCache();
        initGraphvizCache();
        initAbcjsCache();
        return;
      }
      // Only prompt on first launch — never again after that
      if (!promptShown) {
        setCachePrompt(true);
        await AsyncStorage.setItem(CACHE_PROMPT_KEY, '1');
      }
    } catch {}
  };

  const handleDownloadCaches = async () => {
    setCacheDownloading(true);
    // Pre-known totals: mermaid=1, echarts=1, katex ≈ 1 CSS + ~21 fonts
    let mDone = 0, kDone = 0, eDone = 0, gDone = 0, aDone = 0;
    let mTotal = 1, kTotal = 22, eTotal = 1, gTotal = 1, aTotal = 1;
    setCacheProgress({ done: 0, total: mTotal + kTotal + eTotal + gTotal + aTotal });
    try {
      await initMermaidCache((d, _t) => {
        mDone = d;
        setCacheProgress({ done: mDone + kDone + eDone + gDone + aDone, total: mTotal + kTotal + eTotal + gTotal + aTotal });
      });
      await initKatexCache((d, t) => {
        kDone = d; kTotal = t;
        setCacheProgress({ done: mDone + kDone + eDone + gDone + aDone, total: mTotal + kTotal + eTotal + gTotal + aTotal });
      });
      await initEchartsCache((d, _t) => {
        eDone = d;
        setCacheProgress({ done: mDone + kDone + eDone + gDone + aDone, total: mTotal + kTotal + eTotal + gTotal + aTotal });
      });
      await initGraphvizCache((d, _t) => {
        gDone = d;
        setCacheProgress({ done: mDone + kDone + eDone + gDone + aDone, total: mTotal + kTotal + eTotal + gTotal + aTotal });
      });
      await initAbcjsCache((d, _t) => {
        aDone = d;
        setCacheProgress({ done: mDone + kDone + eDone + gDone + aDone, total: mTotal + kTotal + eTotal + gTotal + aTotal });
      });
    } catch {} finally {
      setCacheDownloading(false);
      setCachePrompt(false);
    }
  };

  const handleSkipCaches = () => {
    setCachePrompt(false);
    // CDN fallback used automatically by mermaidUrl()/katexStyleTag()
  };

  useEffect(() => {
    const init = async () => {
      await ensureMobmarkDir();
      await checkCaches();

      let themes = await loadThemes();

      const presets = [
        { id: 'preset_light', name: 'Light', cssContent: LIGHT_CSS },
        { id: 'preset_dark', name: 'Dark', cssContent: DARK_CSS },
      ];
      for (const preset of presets) {
        const idx = themes.findIndex((t) => t.isPreset && t.name === preset.name);
        if (idx === -1) {
          themes.unshift({ ...preset, isPreset: true });
        }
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
        // Ensure new toolbar keys exist in order/disabled
        if (prefs.toolbarOrder) {
          const allKeys = new Set(TOOLBAR_KEYS);
          const existing = new Set(prefs.toolbarOrder);
          for (const k of allKeys) { if (!existing.has(k)) prefs.toolbarOrder.push(k); }
          prefs.toolbarDisabled = prefs.toolbarDisabled.filter(k => allKeys.has(k));
        }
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
    <AppContext.Provider value={{ state, dispatch, actions, cachePrompt, cacheDownloading, cacheProgress, onDownloadCaches: handleDownloadCaches, onSkipCaches: handleSkipCaches }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
