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

  const [previewHTML, setPreviewHTML] = useState('');
  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Persist cursor & scroll across mode switches
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const cursorStateRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const webViewScrollYRef = useRef(0);

  useAutoSave(2000);

  const content = state.currentFile?.content ?? '';

  useEffect(() => {
    if (!state.currentFile) return;
    const text = state.currentFile.content;
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    setLineCount(text.split('\n').length);
  }, [state.currentFile?.content]);

  // Generate preview HTML
  useEffect(() => {
    (async () => {
      if (!content) {
        setPreviewHTML(buildPreviewHTML('<p style="color: #999;">Empty document</p>', css));
        setLoading(false);
        return;
      }
      try {
        const html = await markdownToHTML(content);
        setPreviewHTML(buildPreviewHTML(html + scrollReporterScript, css));
      } catch {
        setPreviewHTML(buildPreviewHTML('<p>Render error</p>', css));
      }
      setLoading(false);
    })();
  }, [content, css]);

  // Regenerate preview when switching to preview mode, restore cursor when switching to source
  useEffect(() => {
    if (state.editMode === 'preview' && content) {
      (async () => {
        const html = await markdownToHTML(content);
        setPreviewHTML(buildPreviewHTML(html + scrollReporterScript, css));
        // Restore scroll position
        setTimeout(() => {
          webViewRef.current?.injectJavaScript(
            `window.scrollTo(0, ${webViewScrollYRef.current}); true;`
          );
        }, 100);
      })();
    } else if (state.editMode === 'source') {
      // Restore cursor after TextInput remounts
      setTimeout(() => {
        const pos = cursorStateRef.current;
        editorRef.current?.setSelection(pos.start, pos.end);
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

  const handleInsert = useCallback(
    (snippet: string) => {
      if (!state.currentFile) return;
      const { start, end } = selectionRef.current;
      const text = state.currentFile.content;
      const newContent = text.slice(0, start) + snippet + text.slice(end);
      const newPos = start + snippet.length;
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
          {loading ? (
            <View style={styles.loadingContainer}>
              <Text style={{ color: theme.mutedColor }}>Loading preview...</Text>
            </View>
          ) : (
            <WebView
              ref={webViewRef}
              source={{ html: previewHTML }}
              style={styles.webview}
              originWhitelist={['*']}
              scrollEnabled
              showsVerticalScrollIndicator
              onMessage={handleWebViewMessage}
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
            const sel = e.nativeEvent.selection;
            selectionRef.current = sel;
            cursorStateRef.current = sel;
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

// Injected into WebView HTML to report scroll position back to RN
const scrollReporterScript = `
<script>
let scrollTimer;
window.addEventListener('scroll', function() {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(function() {
    window.ReactNativeWebView.postMessage(JSON.stringify({scrollY: window.scrollY}));
  }, 150);
}, {passive: true});
</script>`;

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
  previewContainer: { flex: 1 },
  webview: { flex: 1, backgroundColor: 'transparent' },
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
