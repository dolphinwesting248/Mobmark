// src/types/index.ts

/** Supported editor modes */
export type EditorMode = 'preview' | 'source';

/** Parsed CSS theme — variable names to hex/rgb values */
export interface ThemeVariables {
  bgColor: string;
  textColor: string;
  headingColor: string;
  accentColor: string;
  borderColor: string;
  codeBgColor: string;
  quoteBgColor: string;
  mutedColor: string;
  fontBody: string;
  fontMono: string;
  fontSize: string;
}

/** Stored theme record */
export interface Theme {
  id: string;
  name: string;
  cssContent: string; // cached CSS (populated from file on load)
  fileName: string;    // CSS file name (e.g., "default.css")
  isPreset: boolean;
}

/** A file or folder entry in the directory listing */
export interface FileInfo {
  uri: string;
  name: string;
  size: number;
  lastModified: number;
  isDirectory?: boolean;
}

/** Currently open file state */
export interface CurrentFile {
  uri: string;
  name: string;
  content: string;
}

/** User preferences */
export interface AppPreferences {
  defaultDir: string;
  fontSize: number;
}

/** Global app state */
export interface AppState {
  currentFile: CurrentFile | null;
  editMode: EditorMode;
  themes: Theme[];
  activeThemeId: string;
  preferences: AppPreferences;
}

/** Actions dispatched to the reducer */
export type AppAction =
  | { type: 'SET_FILE'; payload: CurrentFile | null }
  | { type: 'SET_CONTENT'; payload: string }
  | { type: 'SET_EDIT_MODE'; payload: EditorMode }
  | { type: 'SET_THEMES'; payload: Theme[] }
  | { type: 'ADD_THEME'; payload: Theme }
  | { type: 'REMOVE_THEME'; payload: string }
  | { type: 'SET_ACTIVE_THEME'; payload: string }
  | { type: 'SET_PREFERENCES'; payload: Partial<AppPreferences> };

/** Required CSS variable names that every theme must define */
export const REQUIRED_CSS_VARS = [
  '--bg-color',
  '--text-color',
  '--heading-color',
  '--accent-color',
  '--border-color',
  '--code-bg-color',
  '--quote-bg-color',
  '--control-text-color',
  '--font-body',
  '--font-mono',
] as const;

export type RequiredCSSVar = (typeof REQUIRED_CSS_VARS)[number];

/** Default preferences */
export const DEFAULT_PREFERENCES: AppPreferences = {
  defaultDir: '',
  fontSize: 15,
};

/** Initial app state */
export const INITIAL_STATE: AppState = {
  currentFile: null,
  editMode: 'preview',
  themes: [],
  activeThemeId: '',
  preferences: DEFAULT_PREFERENCES,
};
