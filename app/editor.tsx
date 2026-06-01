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
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../src/context/AppContext';
import { useTheme } from '../src/hooks/useTheme';
import { EditorToolbar } from '../src/components/EditorToolbar';
import { markdownToHTML } from '../src/services/markdown.service';
import { buildPreviewHTML } from '../src/services/theme.service';
// import { writeFile } from '../src/services/file.service'; // TEST: disabled

export default function EditorScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const { theme, css } = useTheme();
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView>(null);
  const editorRef = useRef<TextInput>(null);

  const contentRef = useRef(state.currentFile?.content ?? '');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);
  const [initialContent] = useState(state.currentFile?.content ?? '');

  const isPreview = state.editMode === 'preview';

  const [previewHTML, setPreviewHTML] = useState('');
  const webViewScrollYRef = useRef(0);

  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const cursorStateRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const fileBaseUrl = state.currentFile
    ? state.currentFile.uri.substring(0, state.currentFile.uri.lastIndexOf('/') + 1)
    : '';

  const syncToContext = useCallback(
    (text: string) => actions.updateContent(text),
    [actions],
  );

  const handleChangeText = useCallback(
    (text: string) => {
      contentRef.current = text;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => syncToContext(text), 500);
    },
    [syncToContext],
  );

  // Auto-save — temporarily disabled for perf test
  // useEffect(() => {
  //   const text = state.currentFile?.content;
  //   if (!text || !state.currentFile) return;
  //   writeFile(state.currentFile.uri, text).catch(() => {});
  // }, [state.currentFile?.content]);

  // Stats polling
  useEffect(() => {
    const timer = setInterval(() => {
      const text = contentRef.current;
      setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
      setLineCount(text.split('\n').length);
    }, 800);
    return () => clearInterval(timer);
  }, []);

  // Generate preview on mode switch (WebView cold-loaded each time)
  useEffect(() => {
    if (!isPreview) return;
    (async () => {
      const text = contentRef.current;
      let body: string;
      if (!text) {
        body = '<p style="color: #999;">Empty document</p>';
      } else {
        try { body = await markdownToHTML(text); } catch { body = '<p>Render error</p>'; }
      }
      setPreviewHTML(buildPreviewHTML(body, css));
    })();
  }, [isPreview]);

  // Restore cursor when switching to source
  useEffect(() => {
    if (!isPreview) {
      setTimeout(() => {
        editorRef.current?.setSelection(cursorStateRef.current.start, cursorStateRef.current.end);
      }, 80);
    }
  }, [isPreview]);

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (typeof data.scrollY === 'number') webViewScrollYRef.current = data.scrollY;
    } catch {}
  }, []);

  // Restore WebView scroll after load
  const handleWebViewLoadEnd = useCallback(() => {
    if (webViewScrollYRef.current > 0) {
      setTimeout(() => {
        webViewRef.current?.injectJavaScript(
          `window.scrollTo(0, ${webViewScrollYRef.current}); true;`
        );
      }, 100);
    }
  }, []);

  const handleInsert = useCallback(
    (snippet: string, cursorOffset: number) => {
      if (!state.currentFile) return;
      const { start, end } = selectionRef.current;
      const text = contentRef.current;
      const newContent = text.slice(0, start) + snippet + text.slice(end);
      const newPos = start + cursorOffset;
      selectionRef.current = { start: newPos, end: newPos };
      cursorStateRef.current = { start: newPos, end: newPos };
      contentRef.current = newContent;
      editorRef.current?.setNativeProps({ text: newContent });
      setTimeout(() => editorRef.current?.setSelection(newPos, newPos), 50);
      syncToContext(newContent);
    },
    [state.currentFile, syncToContext],
  );

  useEffect(() => {
    if (!state.currentFile) router.replace('/');
  }, [state.currentFile]);

  if (!state.currentFile) return null;

  return (
    <View style={[styles.container, { backgroundColor: theme.bgColor }]}>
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

      {!isPreview && <EditorToolbar onInsert={handleInsert} />}

      <View style={styles.contentArea}>
        {/* WebView: mounted only in preview mode (saves memory in source mode) */}
        {isPreview && (
          <WebView
            ref={webViewRef}
            source={{ html: previewHTML || buildPreviewHTML('<p style="color: #999;">Empty document</p>', css), baseUrl: fileBaseUrl }}
            style={styles.panel}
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
        )}

        {/* TextInput: always mounted (display toggle preserves cursor), cheap native view */}
        <TextInput
          ref={editorRef}
          style={[
            styles.panel,
            styles.editor,
            isPreview ? { display: 'none' as const } : { display: 'flex' as const },
            { color: theme.textColor, backgroundColor: theme.bgColor, fontSize: state.preferences.fontSize },
          ]}
          defaultValue={initialContent}
          onChangeText={handleChangeText}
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
          editable={!isPreview}
        />
      </View>

      <View style={[styles.footer, { borderTopColor: theme.borderColor, paddingBottom: insets.bottom }]}>
        <Text style={[styles.stats, { color: theme.mutedColor }]}>
          {wordCount} words | {lineCount} lines
        </Text>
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
  fileName: { flex: 1, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  modeBtn: { paddingLeft: 12 },
  contentArea: { flex: 1, position: 'relative' },
  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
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
