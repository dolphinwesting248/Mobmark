// app/editor.tsx

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Markdown from 'react-native-markdown-display';
import { useApp } from '../src/context/AppContext';
import { useAutoSave } from '../src/hooks/useAutoSave';
import { useTheme } from '../src/hooks/useTheme';
import { EditorToolbar } from '../src/components/EditorToolbar';
import { defaultThemeStyles } from '../src/themes/defaultTheme';

export default function EditorScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const editorRef = useRef<TextInput>(null);

  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);

  // Persist cursor across mode switches
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  useAutoSave(2000);

  const content = state.currentFile?.content ?? '';

  useEffect(() => {
    if (!state.currentFile) return;
    const text = state.currentFile.content;
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    setLineCount(text.split('\n').length);
  }, [state.currentFile?.content]);

  const handleInsert = useCallback(
    (snippet: string) => {
      if (!state.currentFile) return;
      const { start, end } = selectionRef.current;
      const text = state.currentFile.content;
      const newContent = text.slice(0, start) + snippet + text.slice(end);
      const newPos = start + snippet.length;
      selectionRef.current = { start: newPos, end: newPos };
      actions.updateContent(newContent);
      setTimeout(() => {
        editorRef.current?.setSelection(newPos, newPos);
      }, 50);
    },
    [state.currentFile, actions],
  );

  useEffect(() => {
    if (!state.currentFile) {
      router.replace('/');
    }
  }, [state.currentFile]);

  if (!state.currentFile) {
    return null;
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.bgColor }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.borderColor, paddingTop: insets.top + 4 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={[styles.backText, { color: theme.accentColor }]}>◀</Text>
        </TouchableOpacity>
        <Text style={[styles.fileName, { color: theme.headingColor }]} numberOfLines={1}>
          {state.currentFile.name}
        </Text>
        <TouchableOpacity onPress={actions.toggleEditMode} style={styles.modeBtn}>
          <Text style={[styles.modeText, { color: theme.accentColor }]}>
            {state.editMode === 'preview' ? '✏️' : '👁'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {state.editMode === 'preview' ? (
        <View style={styles.previewContainer}>
          {content ? (
            <Markdown
              style={defaultThemeStyles}
              onLinkPress={(url: string) => {
                if (url.startsWith('http')) {
                  Linking.openURL(url).catch(() => {});
                  return false;
                }
                return true;
              }}
            >
              {content}
            </Markdown>
          ) : (
            <View style={styles.loadingContainer}>
              <Text style={{ color: theme.mutedColor }}>Empty document</Text>
            </View>
          )}
        </View>
      ) : (
        <TextInput
          ref={editorRef}
          style={[
            styles.editor,
            {
              color: theme.textColor,
              backgroundColor: theme.bgColor,
              fontSize: state.preferences.fontSize,
            },
          ]}
          value={content}
          onChangeText={actions.updateContent}
          onSelectionChange={(e) => {
            selectionRef.current = e.nativeEvent.selection;
          }}
          multiline
          textAlignVertical="top"
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
        />
      )}

      {/* Footer */}
      <View style={[styles.footer, { borderTopColor: theme.borderColor, paddingBottom: insets.bottom }]}>
        <Text style={[styles.stats, { color: theme.mutedColor }]}>
          {wordCount} words | {lineCount} lines
        </Text>
        {state.editMode === 'source' && <EditorToolbar onInsert={handleInsert} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { paddingRight: 12 },
  backText: { fontSize: 18 },
  fileName: { flex: 1, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  modeBtn: { paddingLeft: 12 },
  modeText: { fontSize: 22 },
  previewContainer: { flex: 1, paddingHorizontal: 20, paddingVertical: 16 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  editor: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    lineHeight: 24,
    textAlignVertical: 'top',
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  stats: { fontSize: 11, paddingVertical: 6, textAlign: 'right' },
});
