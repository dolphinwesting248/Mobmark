// src/components/AIChatPanel.tsx

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { WebView } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../hooks/useTheme";
import { useApp } from "../context/AppContext";
import { AIMessage, AISession } from "../types";
import { chatStream } from "../services/ai.service";
import { markdownToHTML } from "../services/markdown.service";
import { mermaidUrl } from "../services/mermaid-cache.service";
import { echartsUrl } from "../services/echarts-cache.service";
import { graphvizUrl } from "../services/graphviz-cache.service";
import { abcjsUrl } from "../services/abcjs-cache.service";
import { katexStyleTag } from "../services/katex-cache.service";
import {
  createSession,
  loadSessions,
  saveSessions,
} from "../services/ai-sessions.service";

function buildChatHTML(theme: any, messages: { role: string; content: string }[]): string {
  const rows = messages.map(m => {
    const isUser = m.role === "user";
    const body = isUser ? escapeHTML(m.content) : markdownToHTML(m.content);
    const bubbleColor = isUser ? (theme.accentColor + '20') : (theme.borderColor + '40');
    const align = isUser ? 'flex-end' : 'flex-start';
    return `<div style="display:flex;justify-content:${align};margin-bottom:12px"><div style="max-width:88%;background:${bubbleColor};border-radius:14px;padding:10px 14px;font-size:15px;line-height:1.55;color:${theme.textColor};word-break:break-word">${body}</div></div>`;
  }).join('');
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">${katexStyleTag()}<style>body{font-family:-apple-system,system-ui,sans-serif;margin:0;padding:10px 14px;color:${theme.textColor};background:${theme.bgColor}}a{color:${theme.accentColor};word-break:break-word;overflow-wrap:break-word}code{background:${theme.codeBgColor || 'rgba(128,128,128,0.12)'};padding:2px 6px;border-radius:4px;font-size:0.9em}pre{background:${theme.codeBgColor || 'rgba(128,128,128,0.12)'};padding:10px 14px;border-radius:8px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap}pre code{background:transparent;padding:0}blockquote{border-left:3px solid ${theme.borderColor};margin:8px 0;padding-left:14px;color:${theme.mutedColor}}table{display:block;overflow-x:auto;max-width:100%;border-collapse:collapse;-webkit-overflow-scrolling:touch}td,th{border:1px solid ${theme.borderColor};padding:6px 10px;white-space:nowrap}td:last-child,th:last-child{white-space:normal}img{max-width:100%}ul,ol{padding-left:20px}.page-section{display:block!important}.katex-display{overflow-x:auto;overflow-y:hidden}.katex{font-size:1em!important}.mermaid-container{text-align:center;overflow-x:auto;padding:12px 0;margin:8px 0;cursor:pointer;-webkit-tap-highlight-color:rgba(128,128,128,0.15)}.mermaid-container svg{max-width:100%;height:auto}.mermaid-container:active{opacity:0.85}
.echarts-container{width:100%;overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:rgba(128,128,128,0.15);margin:8px 0}.echarts-container:active{opacity:0.85}
.graphviz-container{text-align:center;overflow-x:auto;padding:12px 0;margin:8px 0;cursor:pointer;-webkit-tap-highlight-color:rgba(128,128,128,0.15)}.graphviz-container svg{max-width:100%;height:auto}.graphviz-container:active{opacity:0.85}
.csv-container{margin:8px 0}.csv-wrap{overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch}.csv-table{border-collapse:collapse;font-size:0.9em;width:100%}.csv-table th{background:${theme.codeBgColor || 'rgba(128,128,128,0.12)'};color:${theme.headingColor};font-weight:600;padding:8px 12px;text-align:left;border:1px solid ${theme.borderColor};white-space:nowrap}.csv-table td{padding:6px 12px;border:1px solid ${theme.borderColor};color:${theme.textColor}}.csv-table tr:nth-child(even) td{background:${theme.codeBgColor || 'rgba(128,128,128,0.06)'}}
.abc-container{overflow-x:auto;padding:12px 0;margin:8px 0}.abc-container svg{max-width:100%;height:auto}
/* Syntax highlight — theme-aware */
.hljs-keyword,.hljs-selector-tag,.hljs-literal{color:#d73a49}
.hljs-string,.hljs-regexp,.hljs-addition{color:#22863a}
.hljs-comment,.hljs-quote,.hljs-deletion{color:${theme.mutedColor}}
.hljs-number,.hljs-variable,.hljs-template-variable{color:#005cc5}
.hljs-built_in,.hljs-title.class_{color:#6f42c1}
.hljs-function .hljs-title,.hljs-title.function_{color:#6f42c1}
.hljs-tag{color:#22863a}
.hljs-emphasis{font-style:italic}
.hljs-strong{font-weight:bold}
.hljs-symbol,.hljs-bullet,.hljs-link,.hljs-subst,.hljs-params{color:#e36209}
.hljs-meta{color:${theme.mutedColor}}
.hljs-attr,.hljs-attribute{color:${theme.accentColor}}
</style></head><body>${rows}<script>(function(){var blocks=document.querySelectorAll('pre code.language-csv');if(!blocks.length)return;blocks.forEach(function(el){try{var raw=(el.textContent||'').trim();if(!raw)return;var delim=',';var head=raw.split('\\n')[0]||'';var best=0;[',',';','\\t','|'].forEach(function(d){var n=head.split(d).length-1;if(n>best){best=n;delim=d}});function p(t,d){var rs=[];var r=[];var f='';var q=false;for(var i=0;i<t.length;i++){var ch=t[i];if(q){if(ch==='\"'){if(t[i+1]==='\"'){f+='\"';i++}else q=false}else f+=ch}else{if(ch==='\"')q=true;else if(ch===d){r.push(f.trim());f=''}else if(ch==='\\n'||(ch==='\\r'&&t[i+1]==='\\n')){if(ch==='\\r')i++;r.push(f.trim());f='';if(r.length&&r.some(function(v){return v!==''}))rs.push(r);r=[]}else f+=ch}}r.push(f.trim());if(r.length&&r.some(function(v){return v!==''}))rs.push(r);return rs}var rows=p(raw,delim);if(!rows.length)return;var hdr=rows[0];var html='<div class=\"csv-wrap\"><table class=\"csv-table\"><thead><tr>';for(var h=0;h<hdr.length;h++)html+='<th>'+(hdr[h]||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</th>';html+='</tr></thead><tbody>';for(var r=1;r<rows.length;r++){html+='<tr>';for(var c=0;c<hdr.length;c++)html+='<td>'+((rows[r][c]||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'))+'</td>';html+='</tr>'}html+='</tbody></table></div>';var c2=document.createElement('div');c2.className='csv-container';c2.innerHTML=html;var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(c2,pre)}catch(e){}})})();
(function(){var blocks=document.querySelectorAll('pre code.language-abc');if(!blocks.length)return;var s=document.createElement('script');s.src='${abcjsUrl()}';s.onload=function(){var st=getComputedStyle(document.documentElement);function cv(names,fb){for(var i=0;i<names.length;i++){var v=st.getPropertyValue(names[i]).trim();if(v)return v}return fb}var text=cv(['--text-color','--color','--fg-color'],'#333');blocks.forEach(function(el){try{var code=el.textContent||'';var c=document.createElement('div');c.className='abc-container';var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(c,pre);ABCJS.renderAbc(c,code,{responsive:'resize',staffwidth:Math.min(window.innerWidth-40,720),paddingtop:0,paddingbottom:0,paddingright:0,paddingleft:0,staffColor:text,selectionColor:text,add_classes:true})}catch(e){}})};s.onerror=function(){};document.head.appendChild(s)})();
(function(){var blocks=document.querySelectorAll('pre code.language-mermaid');if(!blocks.length)return;var s=document.createElement('script');s.src='${mermaidUrl()}';s.onload=function(){var st=getComputedStyle(document.documentElement);function cv(names,fb){for(var i=0;i<names.length;i++){var v=st.getPropertyValue(names[i]).trim();if(v)return v}return fb}var bg=cv(['--bg-color','--background-color','--background'],'#fff');var text=cv(['--text-color','--color','--fg-color'],'#333');var accent=cv(['--accent-color','--link-color','--primary-color','--accent'],'#bc6a3a');var border=cv(['--border-color','--table-border-color','--border'],'#ddd');var codeBg=cv(['--code-bg-color','--code-background'],'rgba(128,128,128,0.08)');mermaid.initialize({startOnLoad:false,theme:'base',themeVariables:{lineColor:border,primaryColor:accent+'30',primaryTextColor:text,primaryBorderColor:accent,secondaryColor:bg,tertiaryColor:codeBg,background:bg,mainBkg:bg,nodeBorder:border,clusterBkg:bg,clusterBorder:border,titleColor:text,edgeLabelBackground:bg,nodeTextColor:text}});blocks.forEach(function(el,i){try{var code=el.textContent||'';code=code.replace(/(\\w+)\\[([^\\]]*[\\^<>|][^\\]]*)\\]/g,function(m,id,label){return label.startsWith('\"')?m:id+'[\"'+label+'\"]'});code=code.replace(/(\\w+)\\{([^\\}]*[\\^<>|][^\\}]*)\\}/g,function(m,id,label){return label.startsWith('\"')?m:id+'{\"'+label+'\"}'});code=code.replace(/(\\w+)\\(([^\\)]*[\\^<>|][^\\)]*)\\)/g,function(m,id,label){return label.startsWith('\"')?m:id+'(\"'+label+'\")'});mermaid.render('mermaid-diagram-'+i,code).then(function(r){var c=document.createElement('div');c.className='mermaid-container';c.innerHTML=r.svg;var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(c,pre)}).catch(function(){})}catch(e){}})};s.onerror=function(){};document.head.appendChild(s)})();(function(){var blocks=document.querySelectorAll('pre code.language-echarts');if(!blocks.length)return;var s=document.createElement('script');s.src='${echartsUrl()}';s.onload=function(){var st=getComputedStyle(document.documentElement);function cv(names,fb){for(var i=0;i<names.length;i++){var v=st.getPropertyValue(names[i]).trim();if(v)return v}return fb}var bg=cv(['--bg-color','--background-color','--background'],'transparent');var text=cv(['--text-color','--color','--fg-color'],'#333');var accent=cv(['--accent-color','--link-color','--primary-color','--accent'],'#5470c6');blocks.forEach(function(el,i){try{var code=el.textContent||'';var opt=JSON.parse(code);var height=opt.height||400;delete opt.height;var c=document.createElement('div');c.className='echarts-container';c.style.height=height+'px';var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(c,pre);var chart=echarts.init(c,null,{renderer:'svg'});chart.setOption(Object.assign({},opt,{backgroundColor:'transparent',textStyle:{color:text}}))}catch(e){}})};s.onerror=function(){};document.head.appendChild(s)})();(function(){var blocks=document.querySelectorAll('pre code.language-dot');if(!blocks.length)return;var s=document.createElement('script');s.src='${graphvizUrl()}';s.onload=function(){var st=getComputedStyle(document.documentElement);function cv(names,fb){for(var i=0;i<names.length;i++){var v=st.getPropertyValue(names[i]).trim();if(v)return v}return fb}var text=cv(['--text-color','--color','--fg-color'],'#333');var border=cv(['--border-color','--table-border-color','--border'],'#999');Viz.instance().then(function(viz){blocks.forEach(function(el,i){try{var code=el.textContent||'';var prelude='\\n  bgcolor=\"transparent\";\\n  node [fontcolor=\"'+text+'\", color=\"'+border+'\"];\\n  edge [fontcolor=\"'+border+'\", color=\"'+border+'\"];\\n  graph [fontcolor=\"'+text+'\"];\\n';var themed=/^\\s*(strict\\s+)?(di)?graph\\s/.test(code)?code.replace(/(\\{)/,'$1'+prelude):'digraph {'+prelude+code+'\\n}';var svg=viz.renderString(themed,{format:'svg'});var c=document.createElement('div');c.className='graphviz-container';c.innerHTML=svg;var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(c,pre)}catch(e){}})})};s.onerror=function(){};document.head.appendChild(s)})();</script></body></html>`;
}

function escapeHTML(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

interface Props {
  visible: boolean;
  fileUri: string;
  contextText: string;
  onClose: () => void;
}

export function AIChatPanel({ visible, fileUri, contextText, onClose }: Props) {
  const { theme } = useTheme();
  const { state } = useApp();
  const quickCommands = state.preferences.aiQuickCommands;
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [sessions, setSessions] = useState<AISession[]>([]);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [streamText, setStreamText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [contextExpanded, setContextExpanded] = useState(true);
  const [tabModalVisible, setTabModalVisible] = useState(false);
  const [tabModalSession, setTabModalSession] = useState<AISession | null>(null);
  const [tabRenameInput, setTabRenameInput] = useState('');
  const chatRef = useRef<WebView>(null);

  const scrollYRef = useRef(0);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;
  const chatSource = useMemo(() => ({
    html: buildChatHTML(theme, activeSession?.messages || []),
  }), [theme, activeSession?.messages]);

  // Save scroll before source reload, restore after
  const onChatMessage = useCallback((e: any) => {
    const d = (e.nativeEvent.data || '');
    if (d.startsWith('s:')) {
      scrollYRef.current = parseInt(d.slice(2), 10) || 0;
    }
  }, []);

  const restoreScroll = useCallback(() => {
    if (scrollYRef.current > 0) {
      chatRef.current?.injectJavaScript(`window.scrollTo(0,${scrollYRef.current});true;`);
    }
  }, []);

  // Stream text pushed via JS injection — doesn't reload WebView
  useEffect(() => {
    if (streamText) {
      const safe = JSON.stringify('<div style="display:flex;justify-content:flex-start;margin-bottom:12px"><div style="max-width:88%;background:' + theme.borderColor + '40;border-radius:14px;padding:10px 14px;font-size:15px;line-height:1.55;color:' + theme.textColor + ';word-break:break-word;white-space:pre-wrap">' + escapeHTML(streamText) + '</div></div>');
      chatRef.current?.injectJavaScript(
        `var el=document.getElementById('stream-msg');if(!el){el=document.createElement('div');el.id='stream-msg';document.body.appendChild(el);}el.innerHTML=${safe};true;`
      );
    } else {
      chatRef.current?.injectJavaScript("var el=document.getElementById('stream-msg');if(el){el.remove();}true;");
    }
  }, [streamText, theme.textColor, theme.borderColor]);

  useEffect(() => {
    if (visible && fileUri) {
      loadSessions(fileUri).then((s) => {
        setSessions(s);
        setActiveSessionId(null);
      });
      setError(null);
      setStreamText("");
    }
  }, [visible, fileUri]);

  const persist = useCallback(
    (updated: AISession[]) => {
      sessionsRef.current = updated;
      setSessions(updated);
      saveSessions(fileUri, updated);
    },
    [fileUri],
  );

  const ensureSession = useCallback((): AISession => {
    if (activeSession) return activeSession;
    const s = createSession(fileUri, contextText, contextText.substring(0, 60));
    persist([s, ...sessionsRef.current]);
    setActiveSessionId(s.id);
    return s;
  }, [activeSession, fileUri, contextText, persist]);

  const handleSend = useCallback(async (quickText?: string) => {
    const text = (quickText || input).trim();
    if (!text || streaming) return;
    setInput("");
    setError(null);

    const session = ensureSession();
    const userMsg: AIMessage = { role: "user", content: text };

    // Build full message list for API
    const apiMessages: AIMessage[] = [
      {
        role: "system",
        content:
          "You are a helpful assistant. Follow these format rules:\n" +
          "- Use Markdown: **bold**, *italic*, `code`, code blocks, lists, tables.\n" +
          "- Inline math: $...$ (e.g. $a^2+b^2=c^2$). NEVER use \\(...\\).\n" +
          "- Display math: $$...$$ on its own line. NEVER use \\[...\\].\n" +
          "- No spaces inside $ delimiters: $x+1$ not $ x+1 $.\n" +
          "- For Mermaid diagrams: wrap node labels in double quotes if they contain ^ <> [] {} () or | characters.\n" +
          "  Example: A[\"a^2 + b^2\"] not A[a^2 + b^2].\n" +
          "- For tabular data, use csv code blocks. Supports , ; \\t | delimiters.\n" +
          "Use the provided context to answer accurately.",
      },
    ];
    if (
      contextText &&
      !session.messages.some((m) => m.content === contextText)
    ) {
      apiMessages.push({
        role: "user",
        content: "Context:\n```\n" + contextText + "\n```",
      });
    }
    for (const m of session.messages) apiMessages.push(m);
    apiMessages.push(userMsg);

    // Optimistic update — add user message
    const updated: AISession = {
      ...session,
      messages: [...session.messages, userMsg],
      updatedAt: Date.now(),
    };
    persist(sessionsRef.current.map((s) => (s.id === updated.id ? updated : s)));

    setStreaming(true);
    setStreamText("");

    let fullReply = "";
    try {
      await chatStream(apiMessages, (chunk) => {
        fullReply += chunk;
        setStreamText(fullReply);
      });
    } catch (e: any) {
      setError(e?.message || "Request failed");
    }

    setStreaming(false);
    setStreamText("");

    if (fullReply) {
      const final: AISession = {
        ...updated,
        title: updated.title || text.substring(0, 60),
        messages: [
          ...updated.messages,
          { role: "assistant", content: fullReply },
        ],
        updatedAt: Date.now(),
      };
      persist(sessionsRef.current.map((s) => (s.id === final.id ? final : s)));
    }
  }, [input, streaming, contextText, ensureSession, persist]);

  const handleNewSession = useCallback(() => {
    setActiveSessionId(null);
    setStreamText("");
    setError(null);
  }, []);

  const handleDeleteSession = useCallback(
    (id: string) => {
      const next = sessionsRef.current.filter((s) => s.id !== id);
      persist(next);
      if (activeSessionId === id)
        setActiveSessionId(next.length > 0 ? next[0].id : null);
    },
    [activeSessionId, persist],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: "rgba(0,0,0,0.35)" }]}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : -80}
      >
        <View
          style={[
            styles.panel,
            { backgroundColor: theme.bgColor, borderColor: theme.borderColor },
          ]}
        >
          {/* Header */}
          <View
            style={[styles.header, { borderBottomColor: theme.borderColor }]}
          >
            <TouchableOpacity onPress={onClose}>
              <Ionicons
                name="chevron-down"
                size={24}
                color={theme.mutedColor}
              />
            </TouchableOpacity>
            <Text style={[styles.title, { color: theme.headingColor }]}>
              Ask AI
            </Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <TouchableOpacity onPress={handleNewSession}>
                <Ionicons
                  name="add-circle-outline"
                  size={22}
                  color={theme.accentColor}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Session tabs */}
          {sessions.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.tabBar, { borderBottomColor: theme.borderColor }]}
              contentContainerStyle={{ paddingRight: 14 }}
            >
              {sessions.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[
                    styles.tab,
                    {
                      borderBottomColor:
                        s.id === activeSessionId
                          ? theme.accentColor
                          : "transparent",
                    },
                  ]}
                  onPress={() => setActiveSessionId(s.id)}
                  onLongPress={() => { setTabModalSession(s); setTabRenameInput(s.title || ''); setTabModalVisible(true); }}
                >
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color:
                          s.id === activeSessionId
                            ? theme.accentColor
                            : theme.mutedColor,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {(s.title || 'New').length > 12 ? (s.title || 'New').substring(0, 12) + '…' : (s.title || 'New')}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {/* Context */}
          {contextText ? (
            <TouchableOpacity
              style={[
                styles.contextBar,
                { borderBottomColor: theme.borderColor },
              ]}
              onPress={() => setContextExpanded(!contextExpanded)}
            >
              <Ionicons
                name={contextExpanded ? "chevron-up" : "chevron-down"}
                size={14}
                color={theme.mutedColor}
              />
              <Text style={[styles.contextLabel, { color: theme.mutedColor }]}>
                Context
              </Text>
              {contextExpanded && (
                <Text
                  style={[styles.contextText, { color: theme.mutedColor }]}
                  numberOfLines={3}
                >
                  {contextText}
                </Text>
              )}
            </TouchableOpacity>
          ) : null}

          {/* Messages */}
          <WebView
            ref={chatRef}
            source={chatSource}
            style={[styles.msgList, { backgroundColor: theme.bgColor }]}
            scrollEnabled={true}
            originWhitelist={["*"]}
            allowFileAccess
            showsVerticalScrollIndicator={false}
            onMessage={onChatMessage}
            onLoadEnd={restoreScroll}
            injectedJavaScript="setInterval(function(){window.ReactNativeWebView.postMessage('s:'+window.scrollY)},300);true;"
          />
          {streaming && !streamText && (
            <ActivityIndicator size="small" color={theme.accentColor} style={{ paddingVertical: 8 }} />
          )}
          {error && (
            <View style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={[styles.msgText, { color: "#c0392b" }]}>{error}</Text>
            </View>
          )}

          {/* Quick commands */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.cmdRow, { borderTopColor: theme.borderColor }]} contentContainerStyle={{ gap: 8, alignItems: 'center', paddingRight: 14 }}>
            {quickCommands.map((cmd) => (
              <TouchableOpacity
                key={cmd}
                style={[styles.cmdChip, { borderColor: theme.borderColor }]}
                onPress={() => handleSend(cmd)}
              >
                <Text style={[styles.cmdChipText, { color: theme.accentColor }]}>{cmd}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Input */}
          <View
            style={[styles.inputBar, { borderTopColor: theme.borderColor }]}
          >
            <TextInput
              style={[
                styles.input,
                { color: theme.textColor, borderColor: theme.borderColor },
              ]}
              value={input}
              onChangeText={setInput}
              placeholder="Ask about the selection..."
              placeholderTextColor={theme.mutedColor}
              multiline
              maxLength={2000}
              onSubmitEditing={() => handleSend()}
              editable={!streaming}
              returnKeyType="send"
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                {
                  backgroundColor:
                    input.trim() && !streaming
                      ? theme.accentColor
                      : theme.borderColor,
                },
              ]}
              onPress={() => handleSend()}
              disabled={!input.trim() || streaming}
            >
              <Ionicons name="send" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Tab action modal */}
      <Modal visible={tabModalVisible} transparent animationType="fade" onRequestClose={() => setTabModalVisible(false)}>
        <View style={[styles.overlay, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
          <View style={[styles.tabModal, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
            <Text style={[styles.tabModalTitle, { color: theme.headingColor }]}>Session</Text>
            <TextInput
              style={[styles.tabInput, { color: theme.textColor, borderColor: theme.borderColor }]}
              value={tabRenameInput}
              onChangeText={setTabRenameInput}
              placeholder="Session title"
              placeholderTextColor={theme.mutedColor}
              autoFocus
            />
            <View style={styles.tabModalActions}>
              <TouchableOpacity onPress={() => {
                if (tabModalSession && tabRenameInput.trim()) {
                  const next = sessionsRef.current.map(s => s.id === tabModalSession.id ? { ...s, title: tabRenameInput.trim() } : s);
                  persist(next);
                }
                setTabModalVisible(false);
              }}>
                <Text style={{ color: theme.accentColor, fontSize: 15, fontWeight: '600' }}>Rename</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => {
                if (tabModalSession) handleDeleteSession(tabModalSession.id);
                setTabModalVisible(false);
              }}>
                <Text style={{ color: '#c0392b', fontSize: 15, fontWeight: '600' }}>Delete</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setTabModalVisible(false)}>
                <Text style={{ color: theme.mutedColor, fontSize: 15 }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  panel: {
    width: "100%",
    height: "80%",
    maxHeight: "90%",
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 17, fontWeight: "600" },
  tabBar: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    maxHeight: 36,
  },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderBottomWidth: 2,
    marginRight: 4,
  },
  tabText: { fontSize: 12, fontWeight: "600" },
  contextBar: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  contextLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  contextText: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  msgList: { flex: 1, paddingHorizontal: 14, paddingVertical: 10 },
  msgRow: { marginBottom: 12 },
  msgUser: { alignItems: "flex-end" },
  msgAssistant: { alignItems: "flex-start" },
  msgBubble: {
    maxWidth: "88%",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  msgText: { fontSize: 15, lineHeight: 22 },
  cmdRow: {
    paddingHorizontal: 14, paddingVertical: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: 40,
  },
  cmdChip: {
    borderWidth: 1, borderRadius: 14,
    paddingVertical: 3, paddingHorizontal: 10,
  },
  cmdChipText: { fontSize: 12, fontWeight: "600" },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 100,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 2,
  },
  overlay: { flex: 1, justifyContent: "center", alignItems: "center" },
  tabModal: { width: 260, borderRadius: 14, borderWidth: 1, padding: 20 },
  tabModalTitle: { fontSize: 16, fontWeight: "600", marginBottom: 12 },
  tabInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, marginBottom: 14 },
  tabModalActions: { flexDirection: "row", justifyContent: "space-around" },
});
