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
  Alert,
} from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../src/context/AppContext';
import { useTheme } from '../src/hooks/useTheme';
import { EditorToolbar } from '../src/components/EditorToolbar';
import { OutlineModal } from '../src/components/OutlineModal';
import { markdownToHTML, extractHeadings, HeadingItem } from '../src/services/markdown.service';
import { buildPreviewHTML } from '../src/services/theme.service';
import { writeFile } from '../src/services/file.service';

export default function EditorScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const { theme, css } = useTheme();
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView>(null);
  const editorRef = useRef<TextInput>(null);

  const contentRef = useRef(state.currentFile?.content ?? '');
  const lastSavedRef = useRef(state.currentFile?.content ?? '');

  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);
  const [initialContent] = useState(state.currentFile?.content ?? '');

  const isPreview = state.editMode === 'preview';
  const [switchingMode, setSwitchingMode] = useState(false);

  const [previewHTML, setPreviewHTML] = useState('');
  const webViewScrollYRef = useRef(0);
  const [outlineVisible, setOutlineVisible] = useState(false);
  const [headings, setHeadings] = useState<HeadingItem[]>([]);

  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const cursorStateRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const fileBaseUrl = state.currentFile
    ? state.currentFile.uri.substring(0, state.currentFile.uri.lastIndexOf('/') + 1)
    : '';

  // Warn on large files
  useEffect(() => {
    const len = contentRef.current.length;
    if (len > 128000) {
      Alert.alert('Large file', `This file is ${(len / 1024).toFixed(0)}KB. Editing may be slow.`);
    }
  }, []);

  // Save: write file + sync context only if content changed (called on mode switch / back)
  const persist = useCallback(() => {
    const text = contentRef.current;
    if (!state.currentFile) return;
    if (text === lastSavedRef.current) return;
    lastSavedRef.current = text;
    actions.updateContent(text);
    writeFile(state.currentFile.uri, text).catch(() => {});
  }, [state.currentFile, actions]);

  // Stats: compute once
  const updateStats = useCallback(() => {
    const text = contentRef.current;
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    setLineCount(text.split('\n').length);
  }, []);

  // onChangeText: ref only, zero overhead
  const handleChangeText = useCallback((text: string) => {
    contentRef.current = text;
  }, []);

  // Mode switch
  useEffect(() => {
    if (isPreview) {
      // Fire-and-forget save (don't block preview generation)
      persist();
      // Show loading, generate preview
      setSwitchingMode(true);
      (async () => {
        const text = contentRef.current;
        let body: string;
        if (!text) {
          body = '';
        } else {
          try { body = markdownToHTML(text); } catch { body = '<p>Render error</p>'; }
        }
        updateStats();
        setHeadings(extractHeadings(text));
        setPreviewHTML(buildPreviewHTML(body, css));
        setSwitchingMode(false);
      })();
    } else {
      setHeadings(extractHeadings(contentRef.current));
      setTimeout(() => {
        editorRef.current?.setSelection(cursorStateRef.current.start, cursorStateRef.current.end);
      }, 80);
    }
  }, [isPreview]);

  // Extract headings on mount
  useEffect(() => {
    setHeadings(extractHeadings(contentRef.current));
  }, []);

  // Save on back
  const handleBack = useCallback(() => {
    persist();
    router.back();
  }, [persist]);

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (typeof data.scrollY === 'number') webViewScrollYRef.current = data.scrollY;
    } catch {}
  }, []);

  const handleWebViewLoadEnd = useCallback(() => {
    if (webViewScrollYRef.current > 0) {
      setTimeout(() => {
        webViewRef.current?.injectJavaScript(
          `window.scrollTo(0, ${webViewScrollYRef.current}); true;`
        );
      }, 100);
    }
  }, []);

  const scrollToHeading = useCallback((_id: string, text: string) => {
    if (isPreview) {
      const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      webViewRef.current?.injectJavaScript(
        `var hs=document.querySelectorAll('h1,h2,h3,h4,h5,h6'); for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim()==='${escaped}'){hs[i].scrollIntoView({behavior:'smooth',block:'start'});break;}} true;`
      );
    } else {
      // Edit mode: find heading in raw text, move cursor to scroll
      const raw = contentRef.current;
      const lines = raw.split('\n');
      let charPos = 0;
      for (const line of lines) {
        const trimmed = line.replace(/^#+\s*/, '').trim();
        if (trimmed === text) {
          cursorStateRef.current = { start: charPos, end: charPos };
          selectionRef.current = { start: charPos, end: charPos };
          editorRef.current?.setSelection(charPos, charPos);
          return;
        }
        charPos += line.length + 1; // +1 for \n
      }
    }
  }, [isPreview]);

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
    },
    [state.currentFile],
  );

  useEffect(() => {
    if (!state.currentFile) router.replace('/');
  }, [state.currentFile]);

  if (!state.currentFile) return null;

  return (
    <View style={[styles.container, { backgroundColor: theme.bgColor }]}>
      <View style={[styles.header, { borderBottomColor: theme.borderColor, paddingTop: insets.top + 4 }]}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={theme.accentColor} />
        </TouchableOpacity>
        <Text style={[styles.fileName, { color: theme.headingColor }]} numberOfLines={1}>
          {state.currentFile.name}
        </Text>
        <TouchableOpacity onPress={() => setOutlineVisible(true)} style={styles.modeBtn}>
          <Ionicons name="list-outline" size={24} color={theme.accentColor} />
        </TouchableOpacity>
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
        {isPreview && (
          <WebView
            ref={webViewRef}
            source={{ html: previewHTML || buildPreviewHTML('', css), baseUrl: fileBaseUrl }}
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

      {switchingMode && (
        <View style={styles.switchOverlay}>
          <View style={styles.switchBox}>
            <ActivityIndicator size="large" color="#bc6a3a" />
            <Text style={styles.switchText}>Rendering preview...</Text>
          </View>
        </View>
      )}

      <OutlineModal
        visible={outlineVisible}
        headings={headings}
        onSelect={scrollToHeading}
        onClose={() => setOutlineVisible(false)}
      />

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
  switchOverlay: {
    position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.15)',
    zIndex: 10,
  },
  switchBox: {
    backgroundColor: '#fcfaf7',
    borderRadius: 14,
    paddingVertical: 28,
    paddingHorizontal: 36,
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
