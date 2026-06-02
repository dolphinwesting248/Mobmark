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
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findStats, setFindStats] = useState({ current: 0, total: 0 });
  const [previewSelection, setPreviewSelection] = useState('');
  const pendingJumpRef = useRef<{ text: string; before: string; after: string; ratio: number } | null>(null);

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
      setEditorHTML(buildEditorHTML(contentRef.current, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      setHeadings(extractHeadings(contentRef.current));
      // Restore scroll, and handle jump-to-selection if pending
      setTimeout(() => {
        const jump = pendingJumpRef.current;
        if (jump) {
          pendingJumpRef.current = null;
          const escText = jump.text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          const escRx = jump.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const escBefore = (jump.before || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          const escAfter = (jump.after || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          const ratio = jump.ratio || 0;
          editorRef.current?.injectJavaScript(
            `(function(){var q='${escText}';var full=document.body.innerText;var rx=new RegExp('${escRx}','gi');var matches=[],m;while((m=rx.exec(full))!==null)matches.push(m.index);window.getSelection().removeAllRanges();if(matches.length===0){return;}if(matches.length===1){window.find(q);}else{var ctxWords='${escBefore} ${escText} ${escAfter}'.toLowerCase().split(/\\s+/).filter(function(w){return w.length>1;});var best=0,bestScore=-1;var r=Math.max(0,${ratio}*full.length);matches.sort(function(a,b){return Math.abs(a-r)-Math.abs(b-r);});for(var i=0;i<Math.min(matches.length,8);i++){var pos=matches[i];var around=full.substring(Math.max(0,pos-150),Math.min(full.length,pos+q.length+150)).toLowerCase();var score=0;for(var j=0;j<ctxWords.length;j++){if(around.indexOf(ctxWords[j])!==-1)score++;}if(score>bestScore){bestScore=score;best=i;}}var tgt=matches.length<=8?best:matches.indexOf(matches.sort(function(a,b){return Math.abs(a-r)-Math.abs(b-r);})[best]);if(tgt<0)tgt=0;window.scrollTo(0,0);for(var i=0;i<=tgt;i++){window.find(q);}}var s=window.getSelection();if(s.rangeCount){var r=s.getRangeAt(0);r.collapse(true);}setTimeout(function(){document.getElementById('editor').blur();},80);true;})();`
          );
        } else if (editorScrollYRef.current > 0) {
          editorRef.current?.injectJavaScript(
            `window.scrollTo(0,${editorScrollYRef.current});true;`
          );
        }
      }, 150);
    }
  }, [isPreview]);

  // Handle WebView messages (content + scroll from both WebViews)
  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'find') {
        setFindStats({ current: data.current || 0, total: data.total || 0 });
      } else if (data.type === 'selection') {
        setPreviewSelection(data.text || '');
        if (data.text) {
          pendingJumpRef.current = { text: data.text, before: data.before || '', after: data.after || '', ratio: data.ratio || 0 };
        }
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

  const handleJumpToSelection = useCallback(() => {
    if (!previewSelection) return;
    // pendingJumpRef already set by handleWebViewMessage
    setPreviewSelection('');
    actions.toggleEditMode();
  }, [previewSelection, actions]);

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

      {!isPreview && !findVisible && <EditorToolbar onInsert={handleInsert} />}

      <View style={styles.contentArea}>
        {isPreview && previewSelection !== '' && (
          <TouchableOpacity style={styles.jumpBtn} onPress={handleJumpToSelection}>
            <Ionicons name="create-outline" size={16} color="#fff" />
            <Text style={styles.jumpBtnText}>Edit here</Text>
          </TouchableOpacity>
        )}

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
            onMessage={handleWebViewMessage}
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
  findStats: { fontSize: 12, marginRight: 4 },
  jumpBtn: {
    position: 'absolute',
    bottom: 16,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#bc6a3a',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 20,
    zIndex: 10,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  jumpBtnText: { color: '#fff', fontSize: 14, fontWeight: '600', marginLeft: 8 },
});
