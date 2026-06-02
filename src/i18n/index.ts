// src/i18n/index.ts

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './locales/en.json';
import zh from './locales/zh.json';

const LANG_KEY = 'mobmark_language';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'zh', label: '中文' },
] as const;

export type LangCode = (typeof LANGUAGES)[number]['code'];

export async function getStoredLanguage(): Promise<LangCode> {
  const stored = await AsyncStorage.getItem(LANG_KEY);
  if (stored && LANGUAGES.some(l => l.code === stored)) return stored as LangCode;
  const deviceLang = Localization.getLocales()[0]?.languageCode;
  return deviceLang?.startsWith('zh') ? 'zh' : 'en';
}

export async function setStoredLanguage(code: LangCode): Promise<void> {
  await AsyncStorage.setItem(LANG_KEY, code);
  await i18n.changeLanguage(code);
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, zh: { translation: zh } },
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  compatibilityJSON: 'v4',
});

export default i18n;
