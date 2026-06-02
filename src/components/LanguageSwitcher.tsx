// src/components/LanguageSwitcher.tsx

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, LangCode, setStoredLanguage } from '../i18n';

interface Props {
  currentLang: LangCode;
  onLanguageChange: (code: LangCode) => void;
}

export function LanguageSwitcher({ currentLang, onLanguageChange }: Props) {
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{t('settings.language')}</Text>
      <View style={styles.options}>
        {LANGUAGES.map(lang => (
          <TouchableOpacity
            key={lang.code}
            style={[styles.option, currentLang === lang.code && styles.optionActive]}
            onPress={() => {
              setStoredLanguage(lang.code);
              onLanguageChange(lang.code);
            }}
          >
            <Text style={[styles.optionText, currentLang === lang.code && styles.optionTextActive]}>
              {lang.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
  },
  label: { fontSize: 14, fontWeight: '600', color: '#1c1815', marginBottom: 10 },
  options: { flexDirection: 'row', gap: 10 },
  option: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#f0ede8',
    borderWidth: 1,
    borderColor: '#e0dcd6',
  },
  optionActive: {
    backgroundColor: 'rgba(188,106,58,0.12)',
    borderColor: '#bc6a3a',
  },
  optionText: { fontSize: 14, color: '#6b625a', fontWeight: '600' },
  optionTextActive: { color: '#bc6a3a' },
});
