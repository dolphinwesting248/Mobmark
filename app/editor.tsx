// app/editor.tsx

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
  ActivityIndicator,
  Modal,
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
import { writeFile } from '../src/services/file.service';

export default function EditorScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const { theme, css } = useTheme();
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView>(null);
  const editorRef = useRef<TextInput>(null);

  // Content via ref — no re-render on keystroke
  const contentRef = useRef(state.currentFile?.content ?? '');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);
  const [initialContent] = useState(state.currentFile?.content ?? '');

  const isPreview = state.editMode === 'preview';
  const [switching, setSwitching] = useState(false);
  const switchIdRef = useRef(0);

  // Preview state
  const [previewHTML, setPreviewHTML] = useState('');
  const webViewReadyRef = useRef(false);
  const webViewScrollYRef = useRef(0);

  // Cursor persistence
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const cursorStateRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const fileBaseUrl = state.currentFile
    ? state.currentFile.uri.substring(0, state.currentFile.uri.lastIndexOf('/') + 1)
    : '';

  // -- Debounced sync to context (for auto-save) --
  const syncToContext = useCallback(
    (text: string) => {
      actions.updateContent(text);
    },
    [actions],
  );

  const handleChangeText = useCallback(
    (text: string) => {
      contentRef.current = text;
      // Debounce context sync
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        syncToContext(text);
      }, 500);
    },
    [syncToContext],
  );

  // Auto-save: write file when context content updates
  useEffect(() => {
    const text = state.currentFile?.content;
    if (!text || !state.currentFile) return;
    writeFile(state.currentFile.uri, text).catch(() => {});
  }, [state.currentFile?.content]);

  // -- Stats (debounced, from ref) --
  useEffect(() => {
    const timer = setInterval(() => {
      const text = contentRef.current;
      setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
      setLineCount(text.split('\n').length);
    }, 800);
    return () => clearInterval(timer);
  }, []);

  // -- Preview HTML helpers --
  const generateBodyHTML = useCallback(async (md: string): Promise<string> => {
    if (!md) return '<p style="color: #999;">Empty document</p>';
    try {
      return await markdownToHTML(md);
    } catch {
      return '<p>Render error</p>';
    }
  }, []);

  // Initial preview and on mode switch
  useEffect(() => {
    switchIdRef.current += 1;
    const myId = switchIdRef.current;
    setSwitching(true);

    if (isPreview) {
      const text = contentRef.current;
      (async () => {
        const body = await generateBodyHTML(text);
        if (switchIdRef.current !== myId) return; // superseded by newer switch
        if (webViewReadyRef.current) {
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
          setPreviewHTML(buildPreviewHTML(body, css));
        }
        setSwitching(false);
      })();
    } else {
      setTimeout(() => {
        if (switchIdRef.current !== myId) return;
        editorRef.current?.setSelection(
          cursorStateRef.current.start,
          cursorStateRef.current.end,
        );
        setSwitching(false);
      }, 80);
    }
  }, [isPreview]);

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
      const text = contentRef.current;
      const newContent = text.slice(0, start) + snippet + text.slice(end);
      const newPos = start + cursorOffset;
      selectionRef.current = { start: newPos, end: newPos };
      cursorStateRef.current = { start: newPos, end: newPos };
      contentRef.current = newContent;
      // Force TextInput update and persistent sync
      editorRef.current?.setNativeProps({ text: newContent });
      setTimeout(() => {
        editorRef.current?.setSelection(newPos, newPos);
      }, 50);
      syncToContext(newContent);
    },
    [state.currentFile, syncToContext],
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
        <WebView
          ref={webViewRef}
          source={{ html: previewHTML || buildPreviewHTML('<p style="color: #999;">Empty document</p>', css), baseUrl: fileBaseUrl }}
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

      <Modal visible={switching} transparent animationType="fade">
        <View style={styles.switchOverlay}>
          <View style={styles.switchBox}>
            <ActivityIndicator size="large" color="#bc6a3a" />
            <Text style={styles.switchText}>Rendering preview...</Text>
          </View>
        </View>
      </Modal>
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
  switchOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  switchBox: {
    backgroundColor: '#fcfaf7',
    borderRadius: 14,
    paddingVertical: 28,
    paddingHorizontal: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  switchText: { marginTop: 14, fontSize: 15, color: '#6b625a' },
});
