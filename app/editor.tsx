// app/editor.tsx

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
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
import { buildPreviewHTML, buildEditorHTML } from '../src/services/theme.service';
import { writeFile } from '../src/services/file.service';

export default function EditorScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const { theme, css } = useTheme();
  const insets = useSafeAreaInsets();
  const previewRef = useRef<WebView>(null);
  const editorRef = useRef<WebView>(null);

  const contentRef = useRef(state.currentFile?.content ?? '');
  const lastSavedRef = useRef(state.currentFile?.content ?? '');

  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(0);

  const isPreview = state.editMode === 'preview';
  const [switchingMode, setSwitchingMode] = useState(false);

  const [previewHTML, setPreviewHTML] = useState('');
  const [editorHTML, setEditorHTML] = useState('');
  const webViewScrollYRef = useRef(0);
  const editorScrollYRef = useRef(0);
  const [outlineVisible, setOutlineVisible] = useState(false);
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [scrollToHeadingText, setScrollToHeadingText] = useState<string | null>(null);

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

  // Build initial editor HTML
  useEffect(() => {
    setEditorHTML(buildEditorHTML(contentRef.current, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
  }, []);

  // Save only if content changed
  const persist = useCallback(() => {
    const text = contentRef.current;
    if (!state.currentFile) return;
    if (text === lastSavedRef.current) return;
    lastSavedRef.current = text;
    actions.updateContent(text);
    writeFile(state.currentFile.uri, text).catch(() => {});
  }, [state.currentFile, actions]);

  // Stats on content change
  const updateStats = useCallback((text: string) => {
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    setLineCount(text.split('\n').length);
  }, []);

  // Mode switch
  useEffect(() => {
    if (isPreview) {
      persist();
      setSwitchingMode(true);
      const text = contentRef.current;
      updateStats(text);
      setHeadings(extractHeadings(text));
      let body: string;
      if (!text) body = '';
      else { try { body = markdownToHTML(text); } catch { body = '<p>Render error</p>'; } }
      setPreviewHTML(buildPreviewHTML(body, css));
      setSwitchingMode(false);
    } else {
      // Rebuild editor HTML with latest content before WebView mounts
      setEditorHTML(buildEditorHTML(contentRef.current, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      setHeadings(extractHeadings(contentRef.current));
      // Restore scroll after mount
      setTimeout(() => {
        if (editorScrollYRef.current > 0) {
          editorRef.current?.injectJavaScript(
            `document.getElementById('editor').scrollTop=${editorScrollYRef.current};true;`
          );
        }
      }, 150);
    }
  }, [isPreview]);

  // Handle WebView messages (content + scroll from both WebViews)
  const handlePreviewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (typeof data.scrollY === 'number') webViewScrollYRef.current = data.scrollY;
    } catch {}
  }, []);

  const handleEditorMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'content' && typeof data.text === 'string') {
        contentRef.current = data.text;
      } else if (data.type === 'editscroll' && typeof data.scrollY === 'number') {
        editorScrollYRef.current = data.scrollY;
      }
    } catch {}
  }, []);

  // Restore preview scroll
  const handlePreviewLoadEnd = useCallback(() => {
    if (webViewScrollYRef.current > 0) {
      setTimeout(() => {
        previewRef.current?.injectJavaScript(`window.scrollTo(0,${webViewScrollYRef.current});true;`);
      }, 100);
    }
  }, []);

  // Scroll to heading — preview injects directly, edit uses state-driven effect
  const scrollToHeading = useCallback((_id: string, text: string) => {
    if (isPreview) {
      const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      previewRef.current?.injectJavaScript(
        `var hs=document.querySelectorAll('h1,h2,h3,h4,h5,h6');for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim()==='${escaped}'){hs[i].scrollIntoView({behavior:'smooth',block:'start'});break;}}true;`
      );
    } else {
      setScrollToHeadingText(text);
    }
  }, [isPreview]);

  // Edit mode heading scroll — driven by state to guarantee ref is fresh
  useEffect(() => {
    if (scrollToHeadingText === null || isPreview) return;
    const text = scrollToHeadingText;
    const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").toLowerCase();
    setTimeout(() => {
      editorRef.current?.injectJavaScript(
        `var ta=document.getElementById('editor');if(!ta)return;var style=getComputedStyle(ta);var lh=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.5;var lines=ta.value.split('\\n');var target='${escaped}';var found=-1;for(var i=0;i<lines.length;i++){var raw=lines[i].replace(/^#+\\s*/,'').trim();var stripped=raw.replace(/[*_~\`]/g,'').replace(/\\[|\\]|\\(.*?\\)/g,'').replace(/\\s+/g,' ').trim().toLowerCase();if(stripped===target){found=i;break;}}if(found>=0){ta.scrollTop=Math.max(0,found*lh-60);}true;`
      );
    }, 50);
    setScrollToHeadingText(null);
  }, [scrollToHeadingText]);

  // Insert snippet into editor WebView
  const handleInsert = useCallback(
    (snippet: string, cursorOffset: number) => {
      editorRef.current?.injectJavaScript(
        `var ta=document.getElementById('editor');var p=ta.selectionStart;var t=ta.value;ta.value=t.slice(0,p)+'${snippet.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\n/g,'\\n')}'+t.slice(ta.selectionEnd);var np=p+${cursorOffset};ta.selectionStart=ta.selectionEnd=np;ta.focus();ta.dispatchEvent(new Event('input'));true;`
      );
    },
    [],
  );

  const handleBack = useCallback(() => {
    persist();
    router.back();
  }, [persist]);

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
        {/* Preview WebView — mounted only in preview mode */}
        {isPreview && (
          <WebView
            ref={previewRef}
            source={{ html: previewHTML || buildPreviewHTML('', css), baseUrl: fileBaseUrl }}
            style={styles.panel}
            originWhitelist={['*']}
            allowFileAccess
            scrollEnabled
            showsVerticalScrollIndicator
            onMessage={handlePreviewMessage}
            onLoadEnd={handlePreviewLoadEnd}
            onShouldStartLoadWithRequest={(request) => {
              if (request.url === 'about:blank') return true;
              if (request.navigationType !== 'click') return true;
              if (request.url.startsWith('http')) { Linking.openURL(request.url).catch(() => {}); return false; }
              return true;
            }}
          />
        )}

        {/* Editor WebView — mounted only in source mode */}
        {!isPreview && (
          <WebView
            ref={editorRef}
            source={{ html: editorHTML }}
            style={styles.panel}
            originWhitelist={['*']}
            scrollEnabled
            showsVerticalScrollIndicator
            onMessage={handleEditorMessage}
            hideKeyboardAccessoryView
          />
        )}
      </View>

      {switchingMode && (
        <View style={styles.switchOverlay}>
          <View style={styles.switchBox}>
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
    top: 0, left: 0, right: 0, bottom: 0,
  },
  switchOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.15)', zIndex: 10,
  },
  switchBox: {
    backgroundColor: '#fcfaf7', borderRadius: 14,
    paddingVertical: 28, paddingHorizontal: 36, alignItems: 'center',
    borderWidth: 1, borderColor: '#ddd5ca', elevation: 8,
  },
  switchText: { fontSize: 15, color: '#6b625a' },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16, paddingVertical: 4,
  },
  stats: { fontSize: 11, paddingVertical: 6, textAlign: 'right' },
});
