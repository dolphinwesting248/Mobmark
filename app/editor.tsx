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
import { OutlineModal } from '../src/components/OutlineModal';
import { PromptModal } from '../src/components/PromptModal';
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
  const [largeFilePrompt, setLargeFilePrompt] = useState(false);
  const [findVisible, setFindVisible] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findIdx, setFindIdx] = useState(0);
  const [findTotal, setFindTotal] = useState(0);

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
            `window.scrollTo(0,${editorScrollYRef.current});true;`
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
      if (data.type === 'findCount') {
        setFindTotal(data.total || 0);
        setFindIdx(data.idx || 0);
      }
    } catch {}
  }, []);

  const handleEditorMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'content' && typeof data.text === 'string') {
        contentRef.current = data.text;
      } else if (data.type === 'editscroll' && typeof data.scrollY === 'number') {
        editorScrollYRef.current = data.scrollY;
      } else if (data.type === 'findCount') {
        setFindTotal(data.total || 0);
        setFindIdx(data.idx || 0);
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

  // Insert snippet into editor WebView
  const handleInsert = useCallback(
    (snippet: string, cursorOffset: number) => {
      // For contentEditable pre: insert text at cursor via Selection API
      const safe = snippet.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');
      editorRef.current?.injectJavaScript(
        `var el=document.getElementById('editor');el.focus();var sel=window.getSelection();if(sel.rangeCount){var r=sel.getRangeAt(0);r.deleteContents();var t=document.createTextNode('${safe}');r.insertNode(t);var np=r.startOffset+${cursorOffset};r.setStart(t,np);r.collapse(true);sel.removeAllRanges();sel.addRange(r);}el.dispatchEvent(new Event('input',{bubbles:true}));true;`
      );
    },
    [],
  );

  // In-document find — edit mode uses text search + selection, preview uses window.find
  const initFind = useCallback((query: string) => {
    const safe = query.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    if (isPreview) {
      previewRef.current?.injectJavaScript(
        `(function(){window._findIdx=0;window._findQ='${safe}';var el=document.getElementById('write')||document.body;var text=el.innerText||el.textContent;var esc=window._findQ.replace(/[.*+?^$\{\}()|[\\]\\\\]/g,'\\\\$&');var regex=new RegExp(esc,'gi');var matches=text.match(regex);window._findTotal=matches?matches.length:0;window._findIdx=window._findTotal>0?1:0;if(window._findTotal>0)window.find(window._findQ,false,false,true);window.ReactNativeWebView.postMessage(JSON.stringify({type:'findCount',total:window._findTotal,idx:window._findIdx}));})();true;`
      );
    } else {
      // Edit mode: manual text search in contentEditable pre
      editorRef.current?.injectJavaScript(
        `(function(){window._findIdx=0;window._findQ='${safe}';var el=document.getElementById('editor');if(!el)return;var text=el.innerText||el.textContent;var esc=window._findQ.replace(/[.*+?^$\{\}()|[\\]\\\\]/g,'\\\\$&');var regex=new RegExp(esc,'gi');var match,positions=[];while((match=regex.exec(text))!==null){positions.push(match.index);}if(regex.lastIndex)regex.lastIndex=0;window._findTotal=positions.length;window._positions=positions;if(positions.length>0){window._findIdx=1;var sel=window.getSelection();var r=document.createRange();var node=el.firstChild||el;if(node.nodeType===3){r.setStart(node,positions[0]);r.setEnd(node,positions[0]+window._findQ.length);}else{var walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);var currentPos=0;var targetNode=null,targetOffset=0;while(walker.nextNode()){var n=walker.currentNode;var len=n.textContent.length;if(currentPos+len>positions[0]){targetNode=n;targetOffset=positions[0]-currentPos;break;}currentPos+=len;}if(targetNode){r.setStart(targetNode,targetOffset);r.setEnd(targetNode,targetOffset+window._findQ.length);}}sel.removeAllRanges();sel.addRange(r);r.startContainer.parentElement.scrollIntoView({behavior:'smooth',block:'center'});}window.ReactNativeWebView.postMessage(JSON.stringify({type:'findCount',total:window._findTotal,idx:window._findIdx}));})();true;`
      );
    }
  }, [isPreview]);

  const stepFind = useCallback((backwards?: boolean) => {
    if (isPreview) {
      previewRef.current?.injectJavaScript(
        `(function(){if(!window._findQ||!window._findTotal)return;var back=${backwards ? 'true' : 'false'};window.find(window._findQ,false,back,true);if(back){window._findIdx=window._findIdx<=1?window._findTotal:window._findIdx-1;}else{window._findIdx=window._findIdx>=window._findTotal?1:window._findIdx+1;}window.ReactNativeWebView.postMessage(JSON.stringify({type:'findCount',total:window._findTotal,idx:window._findIdx}));})();true;`
      );
    } else {
      editorRef.current?.injectJavaScript(
        `(function(){if(!window._findQ||!window._findTotal||!window._positions)return;var back=${backwards ? 'true' : 'false'};if(back){window._findIdx=window._findIdx<=1?window._findTotal:window._findIdx-1;}else{window._findIdx=window._findIdx>=window._findTotal?1:window._findIdx+1;}var pos=window._positions[window._findIdx-1];var sel=window.getSelection();var r=document.createRange();var el=document.getElementById('editor');var walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);var currentPos=0;var targetNode=null,targetOffset=0;while(walker.nextNode()){var n=walker.currentNode;var len=n.textContent.length;if(currentPos+len>pos){targetNode=n;targetOffset=pos-currentPos;break;}currentPos+=len;}if(targetNode){r.setStart(targetNode,targetOffset);r.setEnd(targetNode,targetOffset+window._findQ.length);sel.removeAllRanges();sel.addRange(r);r.startContainer.parentElement.scrollIntoView({behavior:'smooth',block:'center'});}window.ReactNativeWebView.postMessage(JSON.stringify({type:'findCount',total:window._findTotal,idx:window._findIdx}));})();true;`
      );
    }
  }, [isPreview]);

  const handleFindSubmit = useCallback(() => {
    const q = findQuery.trim();
    if (!q) return;
    initFind(q);
  }, [findQuery, initFind]);

  const handleFindNext = useCallback(() => {
    if (!findQuery.trim()) return;
    stepFind(false);
  }, [findQuery, stepFind]);

  const handleFindPrev = useCallback(() => {
    if (!findQuery.trim()) return;
    stepFind(true);
  }, [findQuery, stepFind]);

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
          {findTotal > 0 && (
            <Text style={styles.findCount}>{findIdx}/{findTotal}</Text>
          )}
          <TouchableOpacity onPress={handleFindPrev} style={styles.findBtn}>
            <Ionicons name="chevron-up" size={20} color={theme.accentColor} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleFindNext} style={styles.findBtn}>
            <Ionicons name="chevron-down" size={20} color={theme.accentColor} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setFindVisible(false); setFindQuery(''); setFindTotal(0); setFindIdx(0); }} style={styles.findBtn}>
            <Ionicons name="close" size={20} color="#999" />
          </TouchableOpacity>
        </View>
      )}

      {!isPreview && !findVisible && <EditorToolbar onInsert={handleInsert} />}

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

      <PromptModal
        visible={largeFilePrompt}
        level="warning"
        title="Large file"
        message={`This file is ${(contentRef.current.length / 1024).toFixed(0)}KB. Editing may be slow.`}
        onClose={() => setLargeFilePrompt(false)}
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
  findCount: { fontSize: 12, color: '#999', marginHorizontal: 4, fontVariant: ['tabular-nums'] },
});
