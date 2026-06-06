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
import { AIMessage, AISession } from "../types";
import { chatStream } from "../services/ai.service";
import { markdownToHTML } from "../services/markdown.service";
import {
  createSession,
  loadSessions,
  saveSessions,
} from "../services/ai-sessions.service";

function MarkdownBlock({ content, theme }: { content: string; theme: any }) {
  const [height, setHeight] = useState(40);
  const source = useMemo(() => ({
    html: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>body{font-size:15px;font-family:-apple-system,system-ui,sans-serif;color:${theme.textColor};background:transparent;padding:0;margin:0;line-height:1.55;word-break:break-word}a{color:${theme.accentColor}}code{background:rgba(128,128,128,0.12);padding:2px 6px;border-radius:4px;font-size:0.9em}pre{background:rgba(128,128,128,0.12);padding:10px 14px;border-radius:8px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap}pre code{background:transparent;padding:0}blockquote{border-left:3px solid ${theme.borderColor};margin:8px 0;padding-left:14px;color:${theme.mutedColor}}table{border-collapse:collapse}td,th{border:1px solid ${theme.borderColor};padding:6px 10px}img{max-width:100%}ul,ol{padding-left:20px}</style></head><body>${markdownToHTML(content)}</body></html>`,
  }), [content, theme]);
  return (
    <WebView
      source={source}
      style={{ height, backgroundColor: "transparent" }}
      scrollEnabled={false}
      originWhitelist={["*"]}
      onMessage={(e) => {
        const h = parseInt(e.nativeEvent.data || "", 10);
        if (h > 0 && h !== height) setHeight(h);
      }}
      injectedJavaScript="setTimeout(function(){window.ReactNativeWebView.postMessage(String(document.body.scrollHeight+10))},150);true;"
    />
  );
}

interface Props {
  visible: boolean;
  fileUri: string;
  contextText: string;
  onClose: () => void;
}

export function AIChatPanel({ visible, fileUri, contextText, onClose }: Props) {
  const { theme } = useTheme();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [sessions, setSessions] = useState<AISession[]>([]);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [streamText, setStreamText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [contextExpanded, setContextExpanded] = useState(true);
  const scrollRef = useRef<ScrollView>(null);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  useEffect(() => {
    if (visible && fileUri) {
      loadSessions(fileUri).then((s) => {
        setSessions(s);
        setActiveSessionId(s.length > 0 ? s[s.length - 1].id : null);
      });
      setError(null);
    }
  }, [visible, fileUri]);

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }, [sessions, streamText]);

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
    persist([...sessionsRef.current, s]);
    setActiveSessionId(s.id);
    return s;
  }, [activeSession, fileUri, contextText, persist]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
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
          "You are a helpful assistant. Use the provided context to answer questions accurately.",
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
        setActiveSessionId(next.length > 0 ? next[next.length - 1].id : null);
    },
    [activeSessionId, persist],
  );

  const renderMessage = (msg: AIMessage, idx: number) => {
    const isUser = msg.role === "user";
    return (
      <View
        key={idx}
        style={[styles.msgRow, isUser ? styles.msgUser : styles.msgAssistant]}
      >
        <View
          style={[
            styles.msgBubble,
            {
              backgroundColor: isUser
                ? theme.accentColor + "20"
                : theme.borderColor + "40",
            },
          ]}
        >
          {isUser ? (
            <Text style={[styles.msgText, { color: theme.textColor }]} selectable>
              {msg.content}
            </Text>
          ) : (
            <MarkdownBlock content={msg.content} theme={theme} />
          )}
        </View>
      </View>
    );
  };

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
                  onLongPress={() => handleDeleteSession(s.id)}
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
                    {s.title || "New"}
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
          <ScrollView
            ref={scrollRef}
            style={styles.msgList}
            showsVerticalScrollIndicator
          >
            {activeSession?.messages.map(renderMessage)}
            {streaming && (
              <View style={styles.msgAssistant}>
                <View
                  style={[
                    styles.msgBubble,
                    { backgroundColor: theme.borderColor + "40" },
                  ]}
                >
                  {streamText ? (
                    <MarkdownBlock content={streamText} theme={theme} />
                  ) : (
                    <ActivityIndicator size="small" color={theme.accentColor} />
                  )}
                </View>
              </View>
            )}
            {error && (
              <View style={styles.msgAssistant}>
                <View
                  style={[styles.msgBubble, { backgroundColor: "#c0392b15" }]}
                >
                  <Text style={[styles.msgText, { color: "#c0392b" }]}>
                    {error}
                  </Text>
                </View>
              </View>
            )}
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
              onSubmitEditing={handleSend}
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
              onPress={handleSend}
              disabled={!input.trim() || streaming}
            >
              <Ionicons name="send" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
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
});
