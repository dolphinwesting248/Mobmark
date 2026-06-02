// app/editor.tsx

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
  BackHandler,
  Modal,
} from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../src/context/AppContext';
import { useTheme } from '../src/hooks/useTheme';
import { EditorToolbar } from '../src/components/EditorToolbar';
import { OutlineModal } from '../src/components/OutlineModal';
import { PromptModal } from '../src/components/PromptModal';
import { markdownToHTML, extractHeadings, HeadingItem } from '../src/services/markdown.service';
import { buildPreviewHTML, buildEditorHTML } from '../src/services/theme.service';
import { writeFile, readFile } from '../src/services/file.service';
import * as DocumentPicker from 'expo-document-picker';

export default function EditorScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const { theme, css } = useTheme();
  const insets = useSafeAreaInsets();
  const previewRef = useRef<WebView>(null);
  const editorRef = useRef<WebView>(null);

  const contentRef = useRef(state.currentFile?.content ?? '');
  const lastSavedRef = useRef(state.currentFile?.content ?? '');
  const historyRef = useRef<Array<{ uri: string; name: string; content: string }>>([]);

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
  const [largeFilePrompt, setLargeFilePrompt] = useState(false);
  const [findVisible, setFindVisible] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findStats, setFindStats] = useState({ current: 0, total: 0 });
  const [tableDimsVisible, setTableDimsVisible] = useState(false);
  const [tableRows, setTableRows] = useState('3');
  const [tableCols, setTableCols] = useState('3');
  const [tableError, setTableError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [hasSelection, setHasSelection] = useState(false);

  const fileBaseUrl = state.currentFile
    ? state.currentFile.uri.substring(0, state.currentFile.uri.lastIndexOf('/') + 1)
    : '';

  // Warn on large files
  useEffect(() => {
    const len = contentRef.current.length;
    if (len > 128000) {
      setLargeFilePrompt(true);
    }
  }, []);

  // Defer editor HTML build — unblocks initial render / preview WebView
  useEffect(() => {
    if (contentRef.current.length > 50000) {
      const timer = setTimeout(() => {
        setEditorHTML(buildEditorHTML(contentRef.current, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      }, 100);
      return () => clearTimeout(timer);
    }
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
      setPreviewHTML(buildPreviewHTML(body, css, state.preferences.fontSize));
      setSwitchingMode(false);
    } else {
      // Rebuild editor HTML with latest content before WebView mounts
      setEditorHTML(buildEditorHTML(contentRef.current, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      setHeadings(extractHeadings(contentRef.current));
      // Restore scroll after mount — rAF waits for layout
      if (editorScrollYRef.current > 0) {
        requestAnimationFrame(() => {
          editorRef.current?.injectJavaScript(
            `requestAnimationFrame(function(){window.scrollTo(0,${editorScrollYRef.current});});true;`
          );
        });
      }
    }
  }, [isPreview]);

  // Handle WebView messages (content + scroll from both WebViews)
  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'find') {
        setFindStats({ current: data.current || 0, total: data.total || 0 });
      } else if (data.type === 'link' && data.url) {
        Linking.openURL(data.url).catch(() => {});
      } else if (typeof data.scrollY === 'number') {
        webViewScrollYRef.current = data.scrollY;
      }
    } catch {}
  }, []);

  const handleEditorMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'find') {
        setFindStats({ current: data.current || 0, total: data.total || 0 });
      } else if (data.type === 'content' && typeof data.text === 'string') {
        contentRef.current = data.text;
      } else if (data.type === 'editscroll' && typeof data.scrollY === 'number') {
        editorScrollYRef.current = data.scrollY;
      } else if (data.type === 'selection') {
        setHasSelection(data.hasSelection);
      }
    } catch {}
  }, []);

  // Restore preview scroll
  const handlePreviewLoadEnd = useCallback(() => {
    if (webViewScrollYRef.current > 0) {
      previewRef.current?.injectJavaScript(
        `requestAnimationFrame(function(){requestAnimationFrame(function(){window.scrollTo(0,${webViewScrollYRef.current});});});true;`
      );
    }
  }, []);

  // Scroll to heading — same approach for both modes via scrollIntoView
  const scrollToHeading = useCallback((id: string, text: string) => {
    if (isPreview) {
      const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      previewRef.current?.injectJavaScript(
        `var hs=document.querySelectorAll('h1,h2,h3,h4,h5,h6');for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim()==='${escaped}'){hs[i].scrollIntoView({behavior:'smooth',block:'start'});break;}}true;`
      );
    } else {
      // Edit mode: heading lines have span#id from buildEditorHTML
      editorRef.current?.injectJavaScript(
        `var el=document.getElementById('${id}');if(el)el.scrollIntoView({behavior:'smooth',block:'start'});true;`
      );
    }
  }, [isPreview]);

  // Insert formatting with selection wrapping
  const handleInsert = useCallback(
    (prefix: string, suffix: string) => {
      const p = prefix.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');
      const s = suffix.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');
      const cursorPos = prefix.length;
      editorRef.current?.injectJavaScript(
        `(function(){var el=document.getElementById('editor');el.focus();var sel=window.getSelection();if(!sel.rangeCount)return;var r=sel.getRangeAt(0);var t='${p}';var u='${s}';var nt;if(!r.collapsed){var txt=r.toString();r.deleteContents();nt=document.createTextNode(t+txt+u);r.insertNode(nt);r.setStart(nt,0);r.setEnd(nt,nt.length);sel.removeAllRanges();sel.addRange(r);}else if(u){nt=document.createTextNode(t+u);r.insertNode(nt);var np=${cursorPos};r.setStart(nt,np);r.collapse(true);sel.removeAllRanges();sel.addRange(r);}else{nt=document.createTextNode(t);r.insertNode(nt);r.setStartAfter(nt);r.collapse(true);sel.removeAllRanges();sel.addRange(r);}el.dispatchEvent(new Event('input',{bubbles:true}));})();true;`
      );
    },
    [],
  );

  // In-document find with match counter
  const doFind = useCallback((query: string, backwards?: boolean, reset?: boolean) => {
    const ref = isPreview ? previewRef : editorRef;
    const esc = query.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const rx = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const csFlag = findCaseSensitive ? '' : 'i';
    const step = backwards ? -1 : 1;
    const initIdx = reset ? 1 : `(function(){var t=window.__findTotal||0;if(!t)return 0;var n=(window.__findIdx||0)+${step};if(n<1)return t;if(n>t)return 1;return n;})()`;
    ref.current?.injectJavaScript(
      `(function(){var t=document.body.innerText;var m=t.match(new RegExp('${rx}','g${csFlag}'));window.__findTotal=m?m.length:0;window.getSelection().removeAllRanges();window.__findIdx=${initIdx};if(window.__findTotal===0||window.__findIdx===0){window.__findIdx=0;}else{window.scrollTo(0,0);for(var i=0;i<window.__findIdx;i++){window.find('${esc}',${findCaseSensitive ? 1 : 0},0);}}window.ReactNativeWebView.postMessage(JSON.stringify({type:'find',current:window.__findIdx,total:window.__findTotal}));})();true;`
    );
  }, [isPreview, findCaseSensitive]);

  const handleFindSubmit = useCallback(() => {
    if (findQuery.trim()) doFind(findQuery.trim(), false, true);
  }, [findQuery, doFind]);

  const handleFindNext = useCallback(() => {
    if (findQuery.trim()) doFind(findQuery.trim());
  }, [findQuery, doFind]);

  const handleFindPrev = useCallback(() => {
    if (findQuery.trim()) doFind(findQuery.trim(), true);
  }, [findQuery, doFind]);

  const handleImageInsert = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const uri = result.assets[0].uri;
      handleInsert('![', `](${uri})`);
    } catch {
      setImageError('Failed to select image.');
    }
  }, [handleInsert]);

  const handleTableDims = useCallback(() => {
    const r = parseInt(tableRows, 10);
    const c = parseInt(tableCols, 10);
    if (!r || r < 1 || r > 10) { setTableError('Rows must be 1–10.'); return; }
    if (!c || c < 1 || c > 8) { setTableError('Columns must be 1–8.'); return; }
    const header = '|' + '  |'.repeat(c) + '\\n';
    const sep = '|' + ' --- |'.repeat(c) + '\\n';
    const row = '|' + '  |'.repeat(c) + '\\n';
    const snippet = '\\n' + header + sep + row.repeat(Math.max(0, r - 1));
    editorRef.current?.injectJavaScript(
      `var el=document.getElementById('editor');el.focus();var sel=window.getSelection();if(sel.rangeCount){var r=sel.getRangeAt(0);r.deleteContents();var t=document.createTextNode('${snippet}');r.insertNode(t);r.setStart(t,3);r.collapse(true);sel.removeAllRanges();sel.addRange(r);el.dispatchEvent(new Event('input',{bubbles:true}));}true;`
    );
    setTableDimsVisible(false);
  }, [tableRows, tableCols, editorRef]);

  const handleBack = useCallback(() => {
    const prev = historyRef.current.pop();
    if (prev) {
      persist();
      contentRef.current = prev.content;
      lastSavedRef.current = prev.content;
      actions.openFile({ uri: prev.uri, name: prev.name, content: prev.content });
      updateStats(prev.content);
      setHeadings(extractHeadings(prev.content));
      if (isPreview) {
        const body = markdownToHTML(prev.content);
        setPreviewHTML(buildPreviewHTML(body, css, state.preferences.fontSize));
      } else {
        setEditorHTML(buildEditorHTML(prev.content, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      }
    } else {
      persist();
      router.back();
    }
  }, [persist, isPreview, css, theme, state.preferences.fontSize, actions]);

  // Hardware back button → close overlays first, then history/back
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (findVisible) { setFindVisible(false); return true; }
      if (outlineVisible) { setOutlineVisible(false); return true; }
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack, findVisible, outlineVisible]);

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
        <TouchableOpacity onPress={() => setFindVisible(!findVisible)} style={styles.modeBtn}>
          <Ionicons name="search-outline" size={22} color={theme.accentColor} />
        </TouchableOpacity>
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

      {findVisible && (
        <View style={[styles.findBar, { borderBottomColor: theme.borderColor }]}>
          <TextInput
            style={[styles.findInput, { color: theme.textColor }]}
            placeholder="Find in document..."
            placeholderTextColor="#999"
            value={findQuery}
            onChangeText={setFindQuery}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={handleFindSubmit}
          />
          {findQuery.trim() !== '' && (
            <Text style={[styles.findStats, { color: theme.mutedColor }]}>
              {findStats.current}/{findStats.total}
            </Text>
          )}
          <TouchableOpacity
            onPress={() => { setFindCaseSensitive(!findCaseSensitive); if (findQuery.trim()) doFind(findQuery.trim(), false, true); }}
            style={[styles.findBtn, findCaseSensitive && { backgroundColor: 'rgba(188,106,58,0.15)', borderRadius: 4 }]}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: findCaseSensitive ? theme.accentColor : '#999' }}>Aa</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleFindPrev} style={styles.findBtn}>
            <Ionicons name="chevron-up" size={20} color={theme.accentColor} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleFindNext} style={styles.findBtn}>
            <Ionicons name="chevron-down" size={20} color={theme.accentColor} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setFindVisible(false); setFindQuery(''); }} style={styles.findBtn}>
            <Ionicons name="close" size={20} color="#999" />
          </TouchableOpacity>
        </View>
      )}

      {!isPreview && !findVisible && (
        <EditorToolbar
          onInsert={handleInsert}
          onTableInsert={() => setTableDimsVisible(true)}
          onImageInsert={handleImageInsert}
          hasSelection={hasSelection}
          textColor={theme.textColor}
          mutedColor={theme.mutedColor}
          accentColor={theme.accentColor}
          borderColor={theme.borderColor}
          bgColor={theme.bgColor}
        />
      )}

      {/* Table dimensions modal */}
      <Modal visible={tableDimsVisible} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setTableDimsVisible(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Table size</Text>
            <View style={styles.dimsRow}>
              <View style={styles.dimField}>
                <Text style={styles.dimLabel}>Rows</Text>
                <TextInput
                  style={styles.dimInput}
                  keyboardType="number-pad"
                  maxLength={2}
                  value={tableRows}
                  onChangeText={t => setTableRows(t.replace(/\D/g, ''))}
                  onSubmitEditing={handleTableDims}
                />
              </View>
              <Text style={styles.dimSep}>×</Text>
              <View style={styles.dimField}>
                <Text style={styles.dimLabel}>Columns</Text>
                <TextInput
                  style={styles.dimInput}
                  keyboardType="number-pad"
                  maxLength={2}
                  value={tableCols}
                  onChangeText={t => setTableCols(t.replace(/\D/g, ''))}
                  onSubmitEditing={handleTableDims}
                />
              </View>
            </View>
            <View style={styles.modalButtons}>
              <TouchableOpacity onPress={() => setTableDimsVisible(false)}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleTableDims}>
                <Text style={styles.modalOk}>Insert</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      <View style={styles.contentArea}>
        {/* Preview WebView — mounted only in preview mode */}
        {isPreview && (
          <WebView
            ref={previewRef}
            source={{ html: previewHTML || buildPreviewHTML('', css, state.preferences.fontSize), baseUrl: fileBaseUrl }}
            style={styles.panel}
            originWhitelist={['*']}
            allowFileAccess
            scrollEnabled
            showsVerticalScrollIndicator
            onMessage={handleWebViewMessage}
            onLoadEnd={handlePreviewLoadEnd}
            injectedJavaScriptBeforeContentLoaded={`document.addEventListener('click',function(e){var a=e.target.closest('a');if(a&&a.href&&/^https?:\\/\\//.test(a.href)){e.preventDefault();window.ReactNativeWebView.postMessage(JSON.stringify({type:'link',url:a.href}));}});true;`}
            onShouldStartLoadWithRequest={(request) => {
              if (request.url.startsWith('about:blank')) return true;
              if (request.url.startsWith('data:')) return true;
              if (request.url.endsWith('.md') || request.url.includes('.md#')) {
                const uri = request.url.split('#')[0];
                persist();
                // Push current file to history
                if (state.currentFile) {
                  historyRef.current.push({
                    uri: state.currentFile.uri,
                    name: state.currentFile.name,
                    content: contentRef.current,
                  });
                }
                readFile(uri).then(content => {
                  const name = uri.split('/').pop() || 'file.md';
                  contentRef.current = content;
                  lastSavedRef.current = content;
                  actions.openFile({ uri, name, content });
                  updateStats(content);
                  setHeadings(extractHeadings(content));
                  if (isPreview) {
                    const body = markdownToHTML(content);
                    setPreviewHTML(buildPreviewHTML(body, css, state.preferences.fontSize));
                  } else {
                    setEditorHTML(buildEditorHTML(content, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
                  }
                }).catch(() => {});
                return false;
              }
              if (request.url.startsWith('file://')) return true;
              return request.url.startsWith('http') ? false : true;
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

      <PromptModal
        visible={largeFilePrompt}
        level="warning"
        title="Large file"
        message={`This file is ${(contentRef.current.length / 1024).toFixed(0)}KB. Editing may be slow.`}
        onClose={() => setLargeFilePrompt(false)}
      />

      <PromptModal
        visible={!!tableError}
        level="error"
        title="Invalid table size"
        message={tableError ?? ''}
        onClose={() => setTableError(null)}
      />

      <PromptModal
        visible={!!imageError}
        level="error"
        title="Error"
        message={imageError ?? ''}
        onClose={() => setImageError(null)}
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
  findBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#f0ede8',
  },
  findInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  findBtn: { padding: 6, marginLeft: 4 },
  findStats: { fontSize: 12, marginRight: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { width: 260, backgroundColor: '#fcfaf7', borderRadius: 14, padding: 22, borderWidth: 1, borderColor: '#ddd5ca', elevation: 10 },
  modalTitle: { fontSize: 16, fontWeight: '600', color: '#1c1815', marginBottom: 18, textAlign: 'center' },
  dimsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  dimField: { alignItems: 'center' },
  dimLabel: { fontSize: 12, color: '#999', marginBottom: 6, textTransform: 'uppercase', fontWeight: '600' },
  dimInput: { width: 64, height: 44, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, textAlign: 'center', fontSize: 18, color: '#1c1815', backgroundColor: '#fff' },
  dimSep: { fontSize: 20, color: '#999', marginHorizontal: 16, marginTop: 14 },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 20 },
  modalCancel: { fontSize: 16, color: '#999' },
  modalOk: { fontSize: 16, color: '#bc6a3a', fontWeight: '600' },
});
