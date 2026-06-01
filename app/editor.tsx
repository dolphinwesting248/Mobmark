// app/editor.tsx

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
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

  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);

  // Both panels kept mounted; display toggle preserves scroll + cursor
  const isPreview = state.editMode === 'preview';

  // Preview state
  const [previewHTML, setPreviewHTML] = useState('');
  const webViewReadyRef = useRef(false);
  const webViewScrollYRef = useRef(0);

  // Cursor persistence
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const cursorStateRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  useAutoSave(2000);

  const content = state.currentFile?.content ?? '';

  // Base URL for resolving relative image paths
  const fileBaseUrl = state.currentFile
    ? state.currentFile.uri.substring(0, state.currentFile.uri.lastIndexOf('/') + 1)
    : '';

  // Word/line stats
  useEffect(() => {
    if (!state.currentFile) return;
    const text = state.currentFile.content;
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    setLineCount(text.split('\n').length);
  }, [state.currentFile?.content]);

  // Generate preview body HTML (no wrapper — raw body only)
  const generateBodyHTML = useCallback(async (md: string): Promise<string> => {
    if (!md) return '<p style="color: #999;">Empty document</p>';
    try {
      return await markdownToHTML(md);
    } catch {
      return '<p>Render error</p>';
    }
  }, []);

  // On mode switch: generate or inject preview
  useEffect(() => {
    if (!content && !state.currentFile) return;

    if (isPreview) {
      (async () => {
        const body = await generateBodyHTML(content);
        if (webViewReadyRef.current) {
          // Hot swap: inject content without full reload
          const escaped = body.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$/g, '\\$');
          webViewRef.current?.injectJavaScript(
            `document.getElementById('write').innerHTML = \`${escaped}\`; true;`
          );
          setTimeout(() => {
            webViewRef.current?.injectJavaScript(
              `window.scrollTo(0, ${webViewScrollYRef.current}); true;`
            );
          }, 50);
        } else {
          // Cold start: full page load
          setPreviewHTML(buildPreviewHTML(body, css));
        }
      })();
    } else {
      // Restore cursor on switching to source
      setTimeout(() => {
        editorRef.current?.setSelection(cursorStateRef.current.start, cursorStateRef.current.end);
      }, 80);
    }
  }, [state.editMode]);

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (typeof data.scrollY === 'number') {
        webViewScrollYRef.current = data.scrollY;
      }
    } catch {}
  }, []);

  const handleWebViewLoadEnd = useCallback(() => {
    webViewReadyRef.current = true;
  }, []);

  const handleInsert = useCallback(
    (snippet: string, cursorOffset: number) => {
      if (!state.currentFile) return;
      const { start, end } = selectionRef.current;
      const text = state.currentFile.content;
      const newContent = text.slice(0, start) + snippet + text.slice(end);
      const newPos = start + cursorOffset;
      selectionRef.current = { start: newPos, end: newPos };
      cursorStateRef.current = { start: newPos, end: newPos };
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
          <Ionicons name="chevron-back" size={24} color={theme.accentColor} />
        </TouchableOpacity>
        <Text style={[styles.fileName, { color: theme.headingColor }]} numberOfLines={1}>
          {state.currentFile.name}
        </Text>
        <TouchableOpacity onPress={actions.toggleEditMode} style={styles.modeBtn}>
          <Ionicons
            name={isPreview ? 'create-outline' : 'eye-outline'}
            size={24}
            color={theme.accentColor}
          />
        </TouchableOpacity>
      </View>

      {/* Toolbar — above content, source mode only */}
      {!isPreview && <EditorToolbar onInsert={handleInsert} />}

      {/* KeyboardAvoidingView pushes content up when keyboard appears */}
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {/* Content — both panels kept mounted via display toggle */}
        <View style={styles.contentArea}>
        <WebView
          ref={webViewRef}
          source={{
            html: previewHTML || buildPreviewHTML('<p style="color: #999;">Empty document</p>', css),
            baseUrl: fileBaseUrl,
          }}
          style={[styles.panel, isPreview ? styles.panelShow : styles.panelHide]}
          originWhitelist={['*']}
          allowFileAccess
          scrollEnabled
          showsVerticalScrollIndicator
          onMessage={handleWebViewMessage}
          onLoadEnd={handleWebViewLoadEnd}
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
        <TextInput
          ref={editorRef}
          style={[
            styles.panel,
            styles.editor,
            isPreview ? styles.panelHide : styles.panelShow,
            {
              color: theme.textColor,
              backgroundColor: theme.bgColor,
              fontSize: state.preferences.fontSize,
            },
          ]}
          value={content}
          onChangeText={actions.updateContent}
          onSelectionChange={(e) => {
            const sel = e.nativeEvent.selection;
            selectionRef.current = sel;
            cursorStateRef.current = sel;
          }}
          multiline
          textAlignVertical="top"
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          editable={isPreview ? false : true}
        />
      </View>

      {/* Footer */}
      <View style={[styles.footer, { borderTopColor: theme.borderColor, paddingBottom: insets.bottom }]}>
        <Text style={[styles.stats, { color: theme.mutedColor }]}>
          {wordCount} words | {lineCount} lines
        </Text>
      </View>
      </KeyboardAvoidingView>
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
  fileName: { flex: 1, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  modeBtn: { paddingLeft: 12 },
  keyboardView: { flex: 1 },
  contentArea: { flex: 1, position: 'relative' },
  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  panelShow: { display: 'flex' as const },
  panelHide: { display: 'none' as const },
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
