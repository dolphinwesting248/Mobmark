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
  ScrollView,
  ActivityIndicator,
  Image,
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
import { ContextMenuModal, ContextMenuAction } from '../src/components/ContextMenuModal';
import { TableEditorModal } from '../src/components/TableEditorModal';
import { markdownToHTML, extractHeadings, HeadingItem } from '../src/services/markdown.service';
import { buildPreviewHTML, buildEditorHTML } from '../src/services/theme.service';
import { writeFile, readFile, addRecentFile } from '../src/services/file.service';
import { loadTranslateConfig, translateTextStream } from '../src/services/translate.service';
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
  const [readProgress, setReadProgress] = useState(0);

  const isPreview = state.editMode === 'preview';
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
  const [replaceQuery, setReplaceQuery] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [tableDimsVisible, setTableDimsVisible] = useState(false);
  const [tableRows, setTableRows] = useState('3');
  const [tableCols, setTableCols] = useState('3');
  const [tableError, setTableError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [hasSelection, setHasSelection] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [ctxMenuVisible, setCtxMenuVisible] = useState(false);
  const ctxMenuStateRef = useRef<{ hasSelection: boolean; selectedText?: string }>({ hasSelection: false });
  const [translateVisible, setTranslateVisible] = useState(false);
  const [translateResult, setTranslateResult] = useState('');
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  interface NoteEntry { c: string; s?: string; }
  const [noteNotes, setNoteNotes] = useState<NoteEntry[]>([]);
  const [noteText, setNoteText] = useState('');
  const [noteView, setNoteView] = useState<'list' | 'detail'>('list');
  const [selectedNoteIdx, setSelectedNoteIdx] = useState(0);
  const [noteShowText, setNoteShowText] = useState(true);
  const [noteEditing, setNoteEditing] = useState(false);
  const [noteInputVisible, setNoteInputVisible] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [noteEditText, setNoteEditText] = useState('');
  const [tableEditVisible, setTableEditVisible] = useState(false);
  const [tableEditTables, setTableEditTables] = useState<string[]>([]);
  const [imageViewSrc, setImageViewSrc] = useState('');
  const [imageViewAlt, setImageViewAlt] = useState('');
  const [modeSwitching, setModeSwitching] = useState(false);
  const translateScrollRef = useRef<ScrollView>(null);
  const twRef = useRef<{ buffer: string; pos: number; timer: ReturnType<typeof setTimeout> | null }>({ buffer: '', pos: 0, timer: null });
  const pendingModeSwitchRef = useRef(false);
  const toggleEditModeRef = useRef<() => void>(() => {});
  const previewPageRef = useRef(0);
  const pendingPageRestoreRef = useRef<number | null>(null);
  const isPreviewRef = useRef(isPreview);
  isPreviewRef.current = isPreview;
  const headingsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const feedTypewriter = useCallback((chunk: string) => {
    if (!chunk || typeof chunk !== 'string') return;
    const tw = twRef.current;
    tw.buffer += chunk;
    if (tw.timer) return;
    const pump = () => {
      if (tw.pos >= tw.buffer.length) { tw.timer = null; return; }
      const ch = tw.buffer[tw.pos];
      tw.pos++;
      if (ch !== undefined) setTranslateResult(prev => prev + ch);
      tw.timer = setTimeout(pump, 20);
    };
    pump();
  }, []);

  const resetTypewriter = useCallback(() => {
    const tw = twRef.current;
    if (tw.timer) { clearTimeout(tw.timer); tw.timer = null; }
    tw.buffer = '';
    tw.pos = 0;
  }, []);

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

  // Incremental editor content update via JS injection — avoids full HTML rebuild
  const updateEditorContent = useCallback((content: string) => {
    if (editorRef.current) {
      const safe = JSON.stringify(content);
      editorRef.current.injectJavaScript(
        `var el=document.getElementById('editor');if(el){el.innerText=${safe};}true;`
      );
    } else {
      setEditorHTML(buildEditorHTML(content, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
    }
  }, [theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize]);

  // Debounced headings extraction
  const syncHeadings = useCallback((text: string) => {
    if (headingsTimerRef.current) clearTimeout(headingsTimerRef.current);
    headingsTimerRef.current = setTimeout(() => {
      setHeadings(extractHeadings(text));
    }, 400);
  }, []);

  // Throttled stats update (avoids re-render on every keystroke-origin change)
  const syncStats = useCallback((text: string) => {
    if (statsTimerRef.current) clearTimeout(statsTimerRef.current);
    statsTimerRef.current = setTimeout(() => {
      setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
      setLineCount(text.split('\n').length);
    }, 800);
  }, []);

  // Refresh preview HTML — saves current page to restore after WebView reload
  const refreshPreview = useCallback((bodyHTML: string) => {
    pendingPageRestoreRef.current = previewPageRef.current;
    setPreviewHTML(bodyHTML);
  }, []);

  toggleEditModeRef.current = actions.toggleEditMode;

  // Toggle edit/preview mode — set target HTML before switching so WebView loads correct source first
  const handleToggleMode = useCallback(() => {
    setModeSwitching(true);
    if (!isPreview && editorRef.current) {
      pendingModeSwitchRef.current = true;
      editorRef.current.injectJavaScript(
        `window.ReactNativeWebView.postMessage(JSON.stringify({type:'content', text: document.getElementById('editor').innerText}));true;`
      );
      setTimeout(() => {
        if (pendingModeSwitchRef.current) {
          pendingModeSwitchRef.current = false;
          persist();
          const text = contentRef.current;
          updateStats(text);
          setHeadings(extractHeadings(text));
          let body = '';
          if (text) { try { body = markdownToHTML(text); } catch { body = '<p>Render error</p>'; } }
          setPreviewHTML(buildPreviewHTML(body, css));
          actions.toggleEditMode();
        }
      }, 500);
    } else {
      setEditorHTML(buildEditorHTML(contentRef.current, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      setHeadings(extractHeadings(contentRef.current));
      actions.toggleEditMode();
    }
  }, [isPreview, actions, css, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize, persist, updateStats]);

  // Restore editor HTML after coming back from preview — set in handleToggleMode for initial switch
  useEffect(() => {
    if (!isPreview) {
      setEditorHTML(buildEditorHTML(contentRef.current, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      setHeadings(extractHeadings(contentRef.current));
    }
  }, [isPreview]);

  // Handle WebView messages (content + scroll from both WebViews)
  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'note' && data.notes) {
        setNoteText(data.text || '');
        setNoteNotes(data.notes.length > 0 && typeof data.notes[0] === 'object' ? data.notes : data.notes.map((n: string) => ({ c: n })));
        setNoteView('list');
        setNoteShowText(true);
        setNoteModalVisible(true);
      } else if (data.type === 'find') {
        setFindStats({ current: data.current || 0, total: data.total || 0 });
      } else if (data.type === 'page' && typeof data.page === 'number') {
        previewPageRef.current = data.page;
      } else if (data.type === 'link' && data.url) {
        Linking.openURL(data.url).catch(() => {});
      } else if (data.type === 'imageView' && data.src) {
        setImageViewSrc(data.src);
        setImageViewAlt(data.alt || '');
      } else if (typeof data.scrollY === 'number') {
        webViewScrollYRef.current = data.scrollY;
        if (typeof data.progress === 'number') setReadProgress(data.progress);
      } else if (data.type === 'contextmenu') {
        ctxMenuStateRef.current = data;
        setCtxMenuVisible(true);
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
        if (pendingModeSwitchRef.current) {
          pendingModeSwitchRef.current = false;
          toggleEditModeRef.current();
        }
      } else if (data.type === 'editscroll' && typeof data.scrollY === 'number') {
        editorScrollYRef.current = data.scrollY;
        if (typeof data.progress === 'number') setReadProgress(data.progress);
      } else if (data.type === 'selection') {
        setHasSelection(data.hasSelection);
      } else if (data.type === 'undostate') {
        setCanUndo(data.canUndo);
        setCanRedo(data.canRedo);
      } else if (data.type === 'contextmenu') {
        ctxMenuStateRef.current = data;
        setCtxMenuVisible(true);
      }
    } catch {}
  }, []);

  // Restore preview scroll
  const handlePreviewLoadEnd = useCallback(() => {
    setModeSwitching(false);
    if (webViewScrollYRef.current > 0) {
      previewRef.current?.injectJavaScript(
        `requestAnimationFrame(function(){requestAnimationFrame(function(){window.scrollTo(0,${webViewScrollYRef.current});});});true;`
      );
    }
    const restorePage = pendingPageRestoreRef.current;
    if (restorePage !== null && restorePage > 0) {
      pendingPageRestoreRef.current = null;
      previewRef.current?.injectJavaScript(
        `if(window.__showPage)window.__showPage(${restorePage});true;`
      );
    }
  }, []);

  // Restore editor scroll + progress after WebView loads
  const handleEditorLoadEnd = useCallback(() => {
    setModeSwitching(false);
    if (editorScrollYRef.current > 0) {
      editorRef.current?.injectJavaScript(
        `requestAnimationFrame(function(){window.scrollTo(0,${editorScrollYRef.current});});true;`
      );
    }
  }, []);

  // Scroll to heading — cross-page aware in preview mode
  const scrollToHeading = useCallback((id: string, text: string) => {
    if (isPreview) {
      const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');
      previewRef.current?.injectJavaScript(
        `(function(){var el=document.getElementById('${id}');if(!el){var hs=document.querySelectorAll('h1,h2,h3,h4,h5,h6');for(var i=0;i<hs.length;i++){var t=(hs[i].textContent||'').replace(/\\s+/g,' ').trim();var q='${escaped}'.replace(/\\s+/g,' ').trim();if(t===q){el=hs[i];break;}}}if(el){var page=el.closest('.page-section');if(page&&window.__showPage){var pn=parseInt(page.getAttribute('data-page'));window.__showPage(pn);setTimeout(function(){el.scrollIntoView({behavior:'smooth',block:'start'});},400);}else if(page){var pages=document.querySelectorAll('.page-section');for(var j=0;j<pages.length;j++)pages[j].style.display='none';page.style.display='block';el.scrollIntoView({behavior:'smooth',block:'start'});}else{el.scrollIntoView({behavior:'smooth',block:'start'});}}})();true;`
      );
    } else {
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

  // In-document find with match counter — current page only in preview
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

  const handleReplace = useCallback(() => {
    const q = findQuery.trim();
    const r = replaceQuery;
    if (!q || isPreview) return;
    const rxEscaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "\\'");
    const csFlag = findCaseSensitive ? '' : 'i';
    editorRef.current?.injectJavaScript(
      `(function(){var el=document.getElementById('editor');el.focus();var sel=window.getSelection();if(!sel.rangeCount||sel.isCollapsed)return;var range=sel.getRangeAt(0);range.deleteContents();var rep=${JSON.stringify(r)};if(rep.length){var tn=document.createTextNode(rep);range.insertNode(tn);range.collapse(false);}sel.removeAllRanges();sel.addRange(range);el.dispatchEvent(new Event('input',{bubbles:true}));setTimeout(function(){var t=el.innerText;var m=t.match(new RegExp('${rxEscaped}','g${csFlag}'));var total=m?m.length:0;var cur=window.__findIdx;if(cur>total)cur=total||0;window.__findTotal=total;window.__findIdx=cur;window.ReactNativeWebView.postMessage(JSON.stringify({type:'find',current:cur,total:total}));},60);})();true;`
    );
  }, [findQuery, replaceQuery, findCaseSensitive, isPreview]);

  const handleReplaceAll = useCallback(() => {
    const q = findQuery.trim();
    const r = replaceQuery;
    if (!q || isPreview) return;
    const rxEscaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "\\'");
    const csFlag = findCaseSensitive ? '' : 'i';
    editorRef.current?.injectJavaScript(
      `(function(){var el=document.getElementById('editor');var t=el.innerText;var rx=new RegExp('${rxEscaped}','g${csFlag}');var m=t.match(rx);var c=m?m.length:0;if(!c)return;el.innerText=t.replace(rx,${JSON.stringify(r)}.replace(/\\$/g,'$$$$'));el.dispatchEvent(new Event('input',{bubbles:true}));window.__findTotal=0;window.__findIdx=0;window.ReactNativeWebView.postMessage(JSON.stringify({type:'find',current:0,total:0}));})();true;`
    );
  }, [findQuery, replaceQuery, findCaseSensitive, isPreview]);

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
        refreshPreview(buildPreviewHTML(body, css));
      } else {
        setEditorHTML(buildEditorHTML(prev.content, theme.bgColor, theme.textColor, theme.accentColor, state.preferences.fontSize));
      }
    } else {
      persist();
      router.back();
    }
  }, [persist, isPreview, css, theme, state.preferences.fontSize, actions]);

  const hasTaskItems = ctxMenuStateRef.current.selectedText && /\[[ x]\]/i.test(ctxMenuStateRef.current.selectedText);

  const ctxActions: ContextMenuAction[] = !isPreview
    ? [
        { key: "copy", label: "Copy", icon: "copy-outline" },
        { key: "cut", label: "Cut", icon: "cut-outline" },
        { key: "delete", label: "Delete", icon: "trash-outline" },
        { key: "selectAll", label: "Select All", icon: "checkbox-outline" },
        ...(hasTaskItems
          ? [
              {
                key: "toggleTask",
                label: "Toggle Check",
                icon: "checkmark-done-outline" as const,
              },
            ]
          : []),
        { key: "addNote", label: "Add Note", icon: "pencil-outline" },
      ]
    : [
        ...(ctxMenuStateRef.current.hasSelection
          ? [
              { key: "copy", label: "Copy", icon: "copy-outline" as const },
              {
                key: "selectAll",
                label: "Select All",
                icon: "checkbox-outline" as const,
              },
              {
                key: "translate",
                label: "Translate",
                icon: "language-outline" as const,
              },
            ]
          : []),
      ];

  const handleCtxAction = useCallback((key: string) => {
    setCtxMenuVisible(false);
    const ref = isPreview ? previewRef : editorRef;

    switch (key) {
      case 'cut':
        ref.current?.injectJavaScript('document.execCommand("cut");true;');
        break;
      case 'copy':
        ref.current?.injectJavaScript('document.execCommand("copy");true;');
        break;
      case 'delete':
        ref.current?.injectJavaScript(
          `(function(){var el=document.getElementById('editor');el.focus();document.execCommand('delete');el.dispatchEvent(new Event('input',{bubbles:true}));})();true;`
        );
        break;
      case 'selectAll':
        if (isPreview) {
          ref.current?.injectJavaScript(
            `var s=window.getSelection();var r=document.createRange();r.selectNodeContents(document.getElementById('write')||document.body);s.removeAllRanges();s.addRange(r);true;`
          );
        } else {
          ref.current?.injectJavaScript('document.execCommand("selectAll");true;');
        }
        break;
      case 'toggleTask':
        ref.current?.injectJavaScript(
          `(function(){var s=window.getSelection();if(!s.rangeCount)return;var r=s.getRangeAt(0);var t=r.toString();if(!t)return;var u=t.replace(/\\[x\\]/gi,'\\uE000').replace(/\\[ \\]/g,'[x]').replace(/\\uE000/g,'[ ]');if(u===t)return;r.deleteContents();var n=document.createTextNode(u);r.insertNode(n);r.setStartAfter(n);r.collapse(true);s.removeAllRanges();s.addRange(r);document.getElementById('editor').dispatchEvent(new Event('input',{bubbles:true}));})();true;`
        );
        break;
      case 'addNote': {
        const text = ctxMenuStateRef.current.selectedText;
        if (text) { setNoteText(text); setNoteInput(''); setNoteInputVisible(true); }
        break;
      }
      case 'translate': {
        const text = ctxMenuStateRef.current.selectedText;
        if (!text) break;
        doTranslate(text);
        break;
      }
    }
  }, [isPreview]);

  const doTranslate = useCallback(async (text: string) => {
    setTranslateVisible(true);
    setTranslateResult('');
    setTranslating(true);
    setTranslateError(null);
    resetTypewriter();
    try {
      const config = await loadTranslateConfig();
      if (!config || !config.endpoint || !config.apiKey || !config.targetLang || !config.model) {
        setTranslateError('Translation not configured. Fill all fields in Settings.');
        return;
      }
      let first = true;
      await translateTextStream(text, config, (chunk) => {
        if (first) { first = false; setTranslating(false); }
        feedTypewriter(chunk);
      });
    } catch (e: any) {
      setTranslateError(e?.message || 'Translation failed');
    } finally {
      setTranslating(false);
    }
  }, [feedTypewriter, resetTypewriter]);

  const handleAddNote = useCallback((note: string) => {
    setNoteInputVisible(false);
    if (!note.trim() || !noteText) return;
    const src = contentRef.current;
    const idx = src.indexOf(noteText);
    if (idx === -1) return;
    const noteRegex = /==([\s\S]+?)==((?:\{[^}]*\})+)/g;
    let m: RegExpExecArray | null;
    while ((m = noteRegex.exec(src)) !== null) {
      if (idx >= m.index && idx < m.index + m[0].length) {
        const tagged = noteText.trim() !== m[1].trim() ? note.trim() + '::' + noteText.trim() : note.trim();
        const newBlock = m[2] + '{' + tagged + '}';
        const newContent = src.substring(0, m.index) + '==' + m[1] + '==' + newBlock + src.substring(m.index + m[0].length);
        contentRef.current = newContent;
        persist();
        syncStats(newContent);
        syncHeadings(newContent);
        const body = markdownToHTML(newContent);
        refreshPreview(buildPreviewHTML(body, css));
        if (!isPreviewRef.current) updateEditorContent(newContent);
        return;
      }
    }
    const before = src.substring(0, idx);
    const after = src.substring(idx + noteText.length);
    const newContent = before + '==' + noteText + '=={' + note.trim() + '}' + after;
    contentRef.current = newContent;
    persist();
    syncStats(newContent);
    syncHeadings(newContent);
    const body = markdownToHTML(newContent);
    refreshPreview(buildPreviewHTML(body, css));
    if (!isPreviewRef.current) updateEditorContent(newContent);
  }, [noteText, persist, css, updateEditorContent, syncStats, syncHeadings]);

  const handleDeleteNote = useCallback((idx: number) => {
    const src = contentRef.current;
    const fmt = (n: NoteEntry) => '{' + n.c + (n.s ? '::' + n.s : '') + '}';
    const notesBlock = noteNotes.map(fmt).join('');
    const fullPattern = '==' + noteText + '==' + notesBlock;
    const pos = src.indexOf(fullPattern);
    if (pos === -1) return;
    const remaining = noteNotes.filter((_, i) => i !== idx);
    let newContent: string;
    if (remaining.length === 0) {
      newContent = src.substring(0, pos) + noteText + src.substring(pos + fullPattern.length);
    } else {
      const newBlock = remaining.map(fmt).join('');
      newContent = src.substring(0, pos) + '==' + noteText + '==' + newBlock + src.substring(pos + fullPattern.length);
    }
    setNoteNotes(remaining);
    if (remaining.length === 0) setNoteModalVisible(false); else setNoteView('list');
    contentRef.current = newContent;
    persist();
    syncStats(newContent);
    syncHeadings(newContent);
    const body = markdownToHTML(newContent);
    refreshPreview(buildPreviewHTML(body, css));
    if (!isPreviewRef.current) updateEditorContent(newContent);
  }, [noteText, noteNotes, persist, css, updateEditorContent, syncStats, syncHeadings]);

  const handleEditNote = useCallback((idx: number, newText: string) => {
    if (!newText.trim()) return;
    const src = contentRef.current;
    const fmt = (n: NoteEntry) => '{' + n.c + (n.s ? '::' + n.s : '') + '}';
    const notesBlock = noteNotes.map(fmt).join('');
    const fullPattern = '==' + noteText + '==' + notesBlock;
    const pos = src.indexOf(fullPattern);
    if (pos === -1) return;
    const updated = noteNotes.map((n, i) => i === idx ? { ...n, c: newText.trim() } : n);
    const newBlock = updated.map(fmt).join('');
    const newContent = src.substring(0, pos) + '==' + noteText + '==' + newBlock + src.substring(pos + fullPattern.length);
    setNoteNotes(updated);
    setNoteEditText('');
    setNoteView('detail');
    contentRef.current = newContent;
    persist();
    syncStats(newContent);
    syncHeadings(newContent);
    const body = markdownToHTML(newContent);
    refreshPreview(buildPreviewHTML(body, css));
    if (!isPreviewRef.current) updateEditorContent(newContent);
  }, [noteText, noteNotes, persist, css, updateEditorContent, syncStats, syncHeadings]);

  const handleTableSave = useCallback((tableIdx: number, newTable: string) => {
    const src = contentRef.current;
    const oldTable = tableEditTables[tableIdx];
    if (!oldTable) return;
    const idx = src.indexOf(oldTable);
    if (idx === -1) return;
    const newContent = src.substring(0, idx) + newTable + src.substring(idx + oldTable.length);
    contentRef.current = newContent;
    const next = [...tableEditTables];
    next[tableIdx] = newTable;
    setTableEditTables(next);
    persist();
    syncStats(newContent);
    syncHeadings(newContent);
    const body = markdownToHTML(newContent);
    refreshPreview(buildPreviewHTML(body, css));
    if (!isPreviewRef.current) updateEditorContent(newContent);
  }, [tableEditTables, persist, css, updateEditorContent, syncStats, syncHeadings]);

  const handleTableDelete = useCallback((tableIdx: number) => {
    const src = contentRef.current;
    const oldTable = tableEditTables[tableIdx];
    if (!oldTable) return;
    const idx = src.indexOf(oldTable);
    if (idx === -1) return;
    const before = src.substring(0, idx).replace(/\n{2,}$/, '\n');
    const after = src.substring(idx + oldTable.length).replace(/^\n{2,}/, '\n');
    const newContent = before + after;
    contentRef.current = newContent;
    if (tableEditTables.length <= 1) {
      setTableEditVisible(false);
    } else {
      setTableEditTables(tableEditTables.filter((_, i) => i !== tableIdx));
    }
    persist();
    syncStats(newContent);
    syncHeadings(newContent);
    const body = markdownToHTML(newContent);
    refreshPreview(buildPreviewHTML(body, css));
    if (!isPreviewRef.current) updateEditorContent(newContent);
  }, [tableEditTables, persist, css, updateEditorContent, syncStats, syncHeadings]);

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
        <View style={styles.fileNameRow}>
          {!isPreview && (
            <TouchableOpacity
              onPress={() => editorRef.current?.injectJavaScript('document.execCommand("undo");true;')}
              style={{ marginRight: 24 }}
            >
              <Ionicons
                name={canUndo ? 'arrow-back' : 'arrow-back-outline'}
                size={22}
                color={canUndo ? theme.accentColor : theme.mutedColor}
              />
            </TouchableOpacity>
          )}
          <Text style={[styles.fileName, { color: theme.headingColor }]} numberOfLines={1}>
            {state.currentFile.name}
          </Text>
          {!isPreview && (
            <TouchableOpacity
              onPress={() => editorRef.current?.injectJavaScript('document.execCommand("redo");true;')}
              style={{ marginLeft: 24 }}
            >
              <Ionicons
                name={canRedo ? 'arrow-forward' : 'arrow-forward-outline'}
                size={22}
                color={canRedo ? theme.accentColor : theme.mutedColor}
              />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity onPress={() => setFindVisible(!findVisible)} style={styles.modeBtn}>
          <Ionicons name="search-outline" size={22} color={theme.accentColor} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setOutlineVisible(true)} style={styles.modeBtn}>
          <Ionicons name="list-outline" size={24} color={theme.accentColor} />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleToggleMode} style={styles.modeBtn}>
          <Ionicons
            name={isPreview ? 'create-outline' : 'eye-outline'}
            size={24}
            color={theme.accentColor}
          />
        </TouchableOpacity>
      </View>

      {findVisible && (
        <View style={[styles.findBar, { borderBottomColor: theme.borderColor, backgroundColor: theme.bgColor }]}>
          <View style={styles.findRow}>
            <TextInput
              style={[styles.findInput, { color: theme.textColor }]}
              placeholder="Find..."
              placeholderTextColor={theme.mutedColor}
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
            {!isPreview && (
              <TouchableOpacity
                onPress={() => setShowReplace(!showReplace)}
                style={[styles.findBtn, showReplace && { backgroundColor: 'rgba(188,106,58,0.15)', borderRadius: 4 }]}
              >
                <Ionicons name="swap-horizontal-outline" size={18} color={showReplace ? theme.accentColor : '#999'} />
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => { setFindVisible(false); setFindQuery(''); setReplaceQuery(''); setShowReplace(false); }} style={styles.findBtn}>
              <Ionicons name="close" size={20} color="#999" />
            </TouchableOpacity>
          </View>
          {!isPreview && showReplace && (
            <View style={styles.findRow}>
              <TextInput
                style={[styles.findInput, { color: theme.textColor }]}
                placeholder="Replace with..."
                placeholderTextColor={theme.mutedColor}
                value={replaceQuery}
                onChangeText={setReplaceQuery}
                returnKeyType="done"
                onSubmitEditing={handleReplace}
              />
              <TouchableOpacity
                onPress={handleReplace}
                style={[styles.replaceBtn, { borderColor: theme.borderColor }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '600', color: findQuery.trim() ? theme.accentColor : theme.mutedColor }}>Replace</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleReplaceAll}
                style={[styles.replaceBtn, { borderColor: theme.borderColor }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '600', color: findQuery.trim() ? theme.accentColor : theme.mutedColor }}>All</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {!isPreview && (
        <EditorToolbar
          onInsert={handleInsert}
          onTableInsert={() => setTableDimsVisible(true)}
          onTableEdit={() => {
            const src = contentRef.current;
            const lines = src.split(/\r?\n/);
            const blocks: string[][] = [];
            for (let i = 0; i < lines.length; i++) {
              if (lines[i].includes('|')) {
                const start = i;
                while (i < lines.length && lines[i].includes('|')) i++;
                blocks.push(lines.slice(start, i));
              }
            }
            if (blocks.length > 0) {
              setTableEditTables(blocks.map(b => b.join('\n')));
              setTableEditVisible(true);
            }
          }}
          onImageInsert={handleImageInsert}
          hasSelection={hasSelection}
          textColor={theme.textColor}
          mutedColor={theme.mutedColor}
          accentColor={theme.accentColor}
          borderColor={theme.borderColor}
          bgColor={theme.bgColor}
          toolbarOrder={state.preferences.toolbarOrder}
          toolbarDisabled={state.preferences.toolbarDisabled}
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
              source={{ html: previewHTML || buildPreviewHTML('', css), baseUrl: fileBaseUrl }}
              style={[styles.panel, { backgroundColor: theme.bgColor }]}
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
                      refreshPreview(buildPreviewHTML(body, css));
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
              style={[styles.panel, { backgroundColor: theme.bgColor }]}
              originWhitelist={['*']}
              scrollEnabled
              showsVerticalScrollIndicator
              onMessage={handleEditorMessage}
              onLoadEnd={handleEditorLoadEnd}
              hideKeyboardAccessoryView
            />
          )}
      </View>

      <OutlineModal
        visible={outlineVisible}
        headings={headings}
        onSelect={scrollToHeading}
        onClose={() => setOutlineVisible(false)}
      />

      <ContextMenuModal
        visible={ctxMenuVisible && ctxActions.length > 0}
        actions={ctxActions}
        onPress={handleCtxAction}
        onClose={() => setCtxMenuVisible(false)}
        bgColor={theme.bgColor}
        textColor={theme.textColor}
        borderColor={theme.borderColor}
        accentColor={theme.accentColor}
        mutedColor={theme.mutedColor}
      />

      <TableEditorModal
        visible={tableEditVisible}
        tables={tableEditTables}
        onSave={handleTableSave}
        onDelete={handleTableDelete}
        onClose={() => setTableEditVisible(false)}
      />

      {/* Image viewer modal */}
      <Modal visible={!!imageViewSrc} transparent animationType="fade" onRequestClose={() => setImageViewSrc('')}>
        <TouchableOpacity style={styles.imageOverlay} activeOpacity={1} onPress={() => setImageViewSrc('')}>
          <Image source={{ uri: imageViewSrc }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
          {imageViewAlt ? (
            <View style={styles.imageAltBar}>
              <Text style={styles.imageAltText} numberOfLines={2}>{imageViewAlt}</Text>
            </View>
          ) : null}
          <TouchableOpacity style={styles.imageCloseBtn} onPress={() => setImageViewSrc('')}>
            <Ionicons name="close-circle" size={32} color="rgba(255,255,255,0.8)" />
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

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

      <Modal visible={noteInputVisible} transparent animationType="fade" onRequestClose={() => setNoteInputVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.translateCard, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
            <View style={[styles.translateHeader, { borderBottomColor: theme.borderColor }]}>
              <Text style={[styles.translateTitle, { color: theme.headingColor }]}>Add Note</Text>
              <TouchableOpacity onPress={() => setNoteInputVisible(false)}>
                <Ionicons name="close" size={22} color={theme.mutedColor} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.noteInput, { color: theme.textColor, borderColor: theme.borderColor }]}
              value={noteInput}
              onChangeText={setNoteInput}
              placeholder="Write your note..."
              placeholderTextColor={theme.mutedColor}
              multiline
              autoFocus
            />
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: theme.accentColor, marginHorizontal: 18, marginBottom: 12 }]}
              onPress={() => handleAddNote(noteInput)}
            >
              <Text style={styles.saveBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={noteModalVisible} transparent animationType="fade" onRequestClose={() => { setNoteEditing(false); setNoteModalVisible(false); }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.translateCard, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
            {noteView === 'detail' ? (
              <>
                <View style={[styles.translateHeader, { borderBottomColor: theme.borderColor }]}>
                  <TouchableOpacity onPress={() => { setNoteEditing(false); setNoteView('list'); }}>
                    <Ionicons name="chevron-back" size={22} color={theme.accentColor} />
                  </TouchableOpacity>
                  <Text style={[styles.translateTitle, { color: theme.headingColor, flex: 1, textAlign: 'center' }]}>Note</Text>
                  <TouchableOpacity onPress={() => { setNoteEditing(false); setNoteModalVisible(false); }}>
                    <Ionicons name="close" size={22} color={theme.mutedColor} />
                  </TouchableOpacity>
                </View>
                <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator>
                  {/* Note section with edit */}
                  <View style={[styles.noteSectionHeader, { marginTop: 12 }]}>
                    <Text style={[styles.translateLabel, { color: theme.mutedColor }]}>Note</Text>
                    {!noteEditing && (
                      <TouchableOpacity onPress={() => { setNoteEditing(true); setNoteEditText(noteNotes[selectedNoteIdx]?.c || ''); }}>
                        <Ionicons name="pencil-outline" size={16} color={theme.accentColor} />
                      </TouchableOpacity>
                    )}
                  </View>
                  {noteEditing ? (
                    <View style={[styles.noteContentCard, { backgroundColor: theme.borderColor + '10', borderColor: theme.accentColor, borderWidth: 1.5 }]}>
                      <TextInput
                        style={[styles.translateText, { color: theme.textColor, paddingVertical: 8, paddingHorizontal: 10 }]}
                        value={noteEditText}
                        onChangeText={setNoteEditText}
                        onBlur={() => { handleEditNote(selectedNoteIdx, noteEditText); setNoteEditing(false); }}
                        autoFocus
                        multiline
                        selectTextOnFocus
                      />
                    </View>
                  ) : (
                    <View style={[styles.noteContentCard, { backgroundColor: theme.borderColor + '10', borderColor: theme.borderColor }]}>
                      <Text style={[styles.translateText, { color: theme.textColor }]}>{noteNotes[selectedNoteIdx]?.c || ''}</Text>
                    </View>
                  )}
                  {/* Text section with toggle */}
                  <View style={[styles.noteSectionHeader, { marginTop: 12 }]}>
                    <Text style={[styles.translateLabel, { color: theme.mutedColor }]}>Text</Text>
                    <TouchableOpacity onPress={() => setNoteShowText(!noteShowText)}>
                      <Ionicons name={noteShowText ? 'eye-outline' : 'eye-off-outline'} size={18} color={theme.mutedColor} />
                    </TouchableOpacity>
                  </View>
                  {noteShowText && (
                    <View style={[styles.noteTextCard, { backgroundColor: theme.borderColor + '20', borderColor: theme.borderColor }]}>
                      <Text style={[styles.translateText, { color: theme.headingColor }]}>{noteNotes[selectedNoteIdx]?.s || noteText}</Text>
                    </View>
                  )}
                </ScrollView>
                <View style={[styles.translateFooter, { borderTopColor: theme.borderColor }]}>
                  <TouchableOpacity onPress={() => handleDeleteNote(selectedNoteIdx)}>
                    <Text style={{ color: '#d32f2f', fontSize: 14, fontWeight: '600' }}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <View style={[styles.translateHeader, { borderBottomColor: theme.borderColor }]}>
                  <Text style={[styles.translateTitle, { color: theme.headingColor }]}>Notes</Text>
                  <TouchableOpacity onPress={() => setNoteModalVisible(false)}>
                    <Ionicons name="close" size={22} color={theme.mutedColor} />
                  </TouchableOpacity>
                </View>
                <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator>
                  {noteNotes.map((n, i) => (
                    <TouchableOpacity
                      key={i}
                      style={[styles.noteItem, { borderBottomColor: theme.borderColor }]}
                      onPress={() => { setSelectedNoteIdx(i); setNoteShowText(true); setNoteEditing(false); setNoteView('detail'); }}
                    >
                      <Text style={[styles.noteItemText, { color: theme.textColor }]} numberOfLines={2}>{n.c}</Text>
                      <Ionicons name="arrow-forward" size={16} color={theme.mutedColor} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity
                  style={[styles.saveBtn, { backgroundColor: theme.accentColor, marginHorizontal: 18, marginVertical: 12 }]}
                  onPress={() => { setNoteInput(''); setNoteInputVisible(true); setNoteModalVisible(false); }}
                >
                  <Text style={styles.saveBtnText}>Add Note</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={translateVisible} transparent animationType="fade" onRequestClose={() => { setTranslateVisible(false); resetTypewriter(); }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.translateCard, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
            <View style={[styles.translateHeader, { borderBottomColor: theme.borderColor }]}>
              <Text style={[styles.translateTitle, { color: theme.headingColor }]}>Translation</Text>
              <TouchableOpacity onPress={() => { setTranslateVisible(false); resetTypewriter(); }}>
                <Ionicons name="close" size={22} color={theme.mutedColor} />
              </TouchableOpacity>
            </View>
            <ScrollView
              ref={translateScrollRef}
              style={styles.translateBody}
              showsVerticalScrollIndicator
              onContentSizeChange={() => translateScrollRef.current?.scrollToEnd({ animated: false })}
            >
              {translateError ? (
                <Text style={[styles.translateError, { color: '#d32f2f' }]}>{translateError}</Text>
              ) : (
                <>
                  {translating && <ActivityIndicator size="small" color={theme.accentColor} style={{ paddingVertical: 8 }} />}
                  {translateResult ? (
                    <Text style={[styles.translateText, { color: theme.textColor }]} selectable>{translateResult}</Text>
                  ) : null}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <View style={[styles.footer, { borderTopColor: theme.borderColor, paddingBottom: insets.bottom }]}>
        <Text style={[styles.progressText, { color: theme.mutedColor }]}>{readProgress}%</Text>
        <Text style={[styles.stats, { color: theme.mutedColor }]}>
          {wordCount} words | {lineCount} lines
        </Text>
      </View>

      <Modal visible={modeSwitching} transparent animationType="fade">
        <View style={styles.switchOverlay}>
          <ActivityIndicator size="large" color={theme.accentColor} />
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
  fileNameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  fileName: { fontSize: 16, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  modeBtn: { paddingLeft: 12 },
  contentArea: { flex: 1, position: 'relative' },
  panel: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
  },
  imageOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  imageAltBar: { position: 'absolute', bottom: 40, left: 20, right: 20, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14 },
  imageAltText: { color: 'rgba(255,255,255,0.85)', fontSize: 14, textAlign: 'center' },
  imageCloseBtn: { position: 'absolute', top: 48, right: 16, zIndex: 10 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16, paddingVertical: 4,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  progressText: { fontSize: 11, fontWeight: '600', paddingVertical: 6 },
  stats: { fontSize: 11, paddingVertical: 6 },
  findBar: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#f0ede8',
  },
  findRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
  },
  findInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  findBtn: { padding: 6, marginLeft: 4 },
  findStats: { fontSize: 12, marginRight: 4 },
  replaceBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    marginLeft: 6,
  },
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
  translateCard: { width: 320, maxHeight: '60%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  translateHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  translateTitle: { fontSize: 16, fontWeight: '600' },
  translateBody: { flexShrink: 1 },
  translateText: { fontSize: 15, lineHeight: 22, paddingHorizontal: 18, paddingVertical: 14 },
  translateError: { fontSize: 14, textAlign: 'center', paddingVertical: 16 },
  translateFooter: { flexDirection: 'row', justifyContent: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10, paddingHorizontal: 18, gap: 20 },
  noteInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 80, marginHorizontal: 18, marginTop: 12, marginBottom: 8 },
  saveBtn: { paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginTop: 4 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  noteItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  noteItemText: { flex: 1, fontSize: 15, lineHeight: 22 },
  noteSectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingTop: 10 },
  noteTextCard: { borderWidth: 1, borderRadius: 8, padding: 10, marginHorizontal: 18, marginTop: 4 },
  noteContentCard: { borderWidth: 1, borderRadius: 8, padding: 10, marginHorizontal: 18, marginBottom: 14 },
  translateLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 },
  switchOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' },
});
