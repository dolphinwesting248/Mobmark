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
import { WebView } from 'react-native-webview';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../src/context/AppContext';
import { useAutoSave } from '../src/hooks/useAutoSave';
import { useTheme } from '../src/hooks/useTheme';
import { EditorToolbar } from '../src/components/EditorToolbar';
import { markdownToHTML } from '../src/services/markdown.service';
import { buildPreviewHTML } from '../src/services/theme.service';

export default function EditorScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const { theme, css } = useTheme();
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView>(null);
  const editorRef = useRef<TextInput>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const [previewHTML, setPreviewHTML] = useState('');
  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const isPreview = state.editMode === 'preview';

  useAutoSave(2000);

  const content = state.currentFile?.content ?? '';

  useEffect(() => {
    if (!state.currentFile) return;
    const text = state.currentFile.content;
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    setLineCount(text.split('\n').length);
  }, [state.currentFile?.content]);

  useEffect(() => {
    (async () => {
      if (!content) {
        setPreviewHTML(buildPreviewHTML('<p style="color: #999;">Empty document</p>', css));
        setLoading(false);
        return;
      }
      try {
        const html = await markdownToHTML(content);
        setPreviewHTML(buildPreviewHTML(html, css));
      } catch {
        setPreviewHTML(buildPreviewHTML('<p>Render error</p>', css));
      }
      setLoading(false);
    })();
  }, [content, css]);

  // Regenerate preview when switching to preview mode
  useEffect(() => {
    if (state.editMode === 'preview' && content) {
      (async () => {
        const html = await markdownToHTML(content);
        setPreviewHTML(buildPreviewHTML(html, css));
      })();
    }
  }, [state.editMode]);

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

      {/* Content — TextInput bottom layer, WebView top layer (WebView on top receives touches directly) */}
      <View style={styles.contentArea}>
        <TextInput
          ref={editorRef}
          style={[
            styles.panel,
            styles.editor,
            {
              color: theme.textColor,
              backgroundColor: theme.bgColor,
              fontSize: state.preferences.fontSize,
            },
            // In preview mode: hide TextInput, let WebView receive touches
            isPreview ? styles.panelHidden : styles.panelVisible,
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
          editable={!isPreview}
        />

        {loading ? (
          <View
            style={[
              styles.panel,
              styles.loadingContainer,
              isPreview ? styles.panelVisible : styles.panelHidden,
            ]}
          >
            <Text style={{ color: theme.mutedColor }}>Loading preview...</Text>
          </View>
        ) : (
          <WebView
            ref={webViewRef}
            source={{ html: previewHTML }}
            style={[
              styles.panel,
              isPreview ? styles.panelVisible : styles.panelHidden,
            ]}
            originWhitelist={['*']}
            scrollEnabled
            showsVerticalScrollIndicator
            onShouldStartLoadWithRequest={(request) => {
              if (request.url === 'about:blank') return true;
              if (request.navigationType !== 'click') return true;
              if (request.url.startsWith('http')) {
                Linking.openURL(request.url).catch(() => {});
                return false;
              }
              return true;
            }}
          />
        )}
      </View>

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
  contentArea: { flex: 1, position: 'relative' },
  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  panelVisible: { opacity: 1 },
  panelHidden: { opacity: 0, pointerEvents: 'none' },
  loadingContainer: { justifyContent: 'center', alignItems: 'center' },
  editor: {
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
