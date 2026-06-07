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
  cssContent: string;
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

/** Toolbar item key identifiers */
export const TOOLBAR_KEYS = [
  'h2', 'h3', 'bold', 'italic', 'strikethrough', 'highlight',
  'sup', 'sub', 'inlineMath', 'blockMath',
  'inlineCode', 'codeBlock', 'blockquote', 'emoji',
  'link', 'image', 'ulist', 'olist', 'tasklist',
  'hr', 'pagebreak', 'table', 'editTable',
  'mermaid', 'echarts', 'dot', 'csv', 'abc',
] as const;
export type ToolbarKey = (typeof TOOLBAR_KEYS)[number];

export const DEFAULT_TOOLBAR_ORDER: ToolbarKey[] = [...TOOLBAR_KEYS];

/** Remote file entry from sync provider */
export interface RemoteFile {
  path: string;
  lastModified: number;
  size: number;
  etag?: string;
}

/** AI chat message */
export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** AI chat session stored as sidecar file */
export interface AISession {
  id: string;
  title: string;
  fileUri: string;
  context: string;
  messages: AIMessage[];
  createdAt: number;
  updatedAt: number;
}

export type SyncProviderType = 'webdav' | 'rest';

export interface WebDAVConfig {
  url: string;
  username: string;
  password: string;
}

export interface RestSyncConfig {
  url: string;
  token: string;
}

export interface AIConfig {
  endpoint: string;
  apiKey: string;
  model: string;
}

/** User preferences */
export interface AppPreferences {
  defaultDir: string;
  fontSize: number;
  toolbarOrder: ToolbarKey[];
  toolbarDisabled: ToolbarKey[];
  syncProviderType: SyncProviderType;
  webdavConfig: WebDAVConfig;
  restConfig: RestSyncConfig;
  aiConfig: AIConfig;
  aiQuickCommands: string[];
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
  defaultDir: "",
  fontSize: 15,
  toolbarOrder: DEFAULT_TOOLBAR_ORDER,
  toolbarDisabled: [],
  syncProviderType: "webdav",
  webdavConfig: { url: "", username: "", password: "" },
  restConfig: { url: "", token: "" },
  aiConfig: { endpoint: "", apiKey: "", model: "" },
  aiQuickCommands: [],
};

/** Initial app state */
export const INITIAL_STATE: AppState = {
  currentFile: null,
  editMode: 'preview',
  themes: [],
  activeThemeId: '',
  preferences: DEFAULT_PREFERENCES,
};
