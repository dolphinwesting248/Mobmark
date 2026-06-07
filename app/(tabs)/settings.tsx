// app/settings.tsx

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ScrollView,
  TextInput,
  Animated,
  LayoutAnimation,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../../src/context/AppContext";
import { useTheme } from "../../src/hooks/useTheme";
import { ThemeList } from "../../src/components/ThemeList";
import { PromptModal } from "../../src/components/PromptModal";
import {
  generateThemeId,
  filterImportedCSS,
} from "../../src/services/theme.service";
import { Theme, ToolbarKey, SyncProviderType, AIConfig } from "../../src/types";
import { loadAIConfig, saveAIConfig } from "../../src/services/ai.service";
import { createWebDAVProvider } from "../../src/services/sync.webdav";
import { createRestProvider } from "../../src/services/sync.rest";
import {
  pushToRemote,
  pullFromRemote,
  SyncResult,
} from "../../src/services/sync.service";
import { SyncProvider } from "../../src/services/sync.provider";
import { ensureMobmarkDir } from "../../src/services/file.service";
import { initMermaidCache } from "../../src/services/mermaid-cache.service";
import { initKatexCache } from "../../src/services/katex-cache.service";
import { initEchartsCache } from "../../src/services/echarts-cache.service";
import { initGraphvizCache } from "../../src/services/graphviz-cache.service";
import { initAbcjsCache } from "../../src/services/abcjs-cache.service";
import * as FileSystem from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";

const TOOLBAR_LABELS: Record<ToolbarKey, { label: string }> = {
  h2: { label: "Heading 2" },
  h3: { label: "Heading 3" },
  bold: { label: "Bold" },
  italic: { label: "Italic" },
  strikethrough: { label: "Strikethrough" },
  highlight: { label: "Highlight" },
  sup: { label: "Superscript" },
  sub: { label: "Subscript" },
  inlineMath: { label: "Inline Math" },
  blockMath: { label: "Block Math" },
  inlineCode: { label: "Inline Code" },
  codeBlock: { label: "Code Block" },
  blockquote: { label: "Blockquote" },
  emoji: { label: "Emoji" },
  link: { label: "Link" },
  image: { label: "Image" },
  ulist: { label: "Unordered List" },
  olist: { label: "Ordered List" },
  tasklist: { label: "Task List" },
  hr: { label: "Horizontal Rule" },
  pagebreak: { label: "Page Break" },
  table: { label: "Table" },
  editTable: { label: "Edit Table" },
  mermaid: { label: "Mermaid" },
  echarts: { label: "ECharts" },
  dot: { label: "Graphviz" },
  csv: { label: "CSV Table" },
  abc: { label: "ABC Music" },
};

export default function SettingsScreen() {
  const { state, actions } = useApp();
  const { theme, themeName } = useTheme();
  const insets = useSafeAreaInsets();

  const screenFade = useRef(new Animated.Value(0)).current;
  useFocusEffect(
    useCallback(() => {
      screenFade.setValue(0);
      Animated.timing(screenFade, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }).start();
    }, []),
  );

  const [importing, setImporting] = useState(false);
  const [themePickerVisible, setThemePickerVisible] = useState(false);
  const [prompt, setPrompt] = useState<{
    title: string;
    message: string;
    level: "info" | "warning" | "error";
  } | null>(null);
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [cmdModalVisible, setCmdModalVisible] = useState(false);
  const [aiQuickCommands, setAiQuickCommands] = useState(
    state.preferences.aiQuickCommands,
  );
  const [aiEndpoint, setAiEndpoint] = useState("");
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiModel, setAiModel] = useState("");
  const [toolbarModalVisible, setToolbarModalVisible] = useState(false);
  const [syncModalVisible, setSyncModalVisible] = useState(false);
  const [localToolbarOrder, setLocalToolbarOrder] = useState<ToolbarKey[]>(
    state.preferences.toolbarOrder,
  );
  const [localToolbarDisabled, setLocalToolbarDisabled] = useState<
    ToolbarKey[]
  >(state.preferences.toolbarDisabled);
  const [localFontSize, setLocalFontSize] = useState(
    String(state.preferences.fontSize),
  );
  const [swapSource, setSwapSource] = useState<ToolbarKey | null>(null);
  const [webdavConfig, setWebdavConfig] = useState(
    state.preferences.webdavConfig,
  );
  const [restConfig, setRestConfig] = useState(state.preferences.restConfig);
  const [syncProviderType, setSyncProviderType] = useState(
    state.preferences.syncProviderType,
  );
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [resourceSizes, setResourceSizes] = useState({
    mermaid: 0,
    katex: 0,
    echarts: 0,
    dot: 0,
    abc: 0,
  });
  const [resourceLoading, setResourceLoading] = useState("");
  const [resourceModalVisible, setResourceModalVisible] = useState(false);
  const [syncProgress, setSyncProgress] = useState({
    current: 0,
    total: 0,
    name: "",
  });

  const buildProvider = useCallback((): SyncProvider | null => {
    if (syncProviderType === "rest") {
      if (!restConfig.url || !restConfig.token) return null;
      return createRestProvider(restConfig);
    }
    if (!webdavConfig.url || !webdavConfig.username || !webdavConfig.password)
      return null;
    return createWebDAVProvider(webdavConfig);
  }, [syncProviderType, webdavConfig, restConfig]);

  // Sync local state when preferences change externally
  useEffect(() => {
    setLocalToolbarOrder(state.preferences.toolbarOrder);
    setLocalToolbarDisabled(state.preferences.toolbarDisabled);
    setLocalFontSize(String(state.preferences.fontSize));
  }, [
    state.preferences.toolbarOrder,
    state.preferences.toolbarDisabled,
    state.preferences.fontSize,
  ]);

  const refreshResourceSizes = useCallback(async () => {
    const paths: [keyof typeof resourceSizes, string, string?][] = [
      ["mermaid", "mermaid.min.js"],
      ["katex", "katex/katex.min.css"],
      ["echarts", "echarts.min.js"],
      ["dot", "viz-standalone.js"],
      ["abc", "abcjs-basic-min.js"],
    ];
    const sizes: typeof resourceSizes = {
      mermaid: 0,
      katex: 0,
      echarts: 0,
      dot: 0,
      abc: 0,
    };
    for (const [key, file, subDir] of paths) {
      try {
        const info = await FileSystem.getInfoAsync(
          FileSystem.cacheDirectory + file,
        );
        if (info.exists && "size" in info) sizes[key] = info.size;
      } catch {}
    }
    setResourceSizes(sizes);
  }, []);

  useEffect(() => {
    if (resourceModalVisible) refreshResourceSizes();
  }, [resourceModalVisible]);

  const handleDownloadOne = useCallback(
    async (key: string) => {
      setResourceLoading(key);
      try {
        if (key === "mermaid") await initMermaidCache();
        else if (key === "katex") await initKatexCache();
        else if (key === "echarts") await initEchartsCache();
        else if (key === "dot") await initGraphvizCache();
        else if (key === "abc") await initAbcjsCache();
      } catch {}
      setResourceLoading("");
      refreshResourceSizes();
    },
    [refreshResourceSizes],
  );

  const handleDeleteOne = useCallback(
    async (key: string) => {
      const files: Record<string, string[]> = {
        mermaid: [FileSystem.cacheDirectory + "mermaid.min.js"],
        katex: [
          FileSystem.cacheDirectory + "katex/katex.min.css",
          FileSystem.cacheDirectory + "katex/fonts/",
        ],
        echarts: [FileSystem.cacheDirectory + "echarts.min.js"],
        dot: [FileSystem.cacheDirectory + "viz-standalone.js"],
        abc: [FileSystem.cacheDirectory + "abcjs-basic-min.js"],
      };
      for (const f of files[key] || []) {
        try {
          await FileSystem.deleteAsync(f, { idempotent: true });
        } catch {}
      }
      refreshResourceSizes();
    },
    [refreshResourceSizes],
  );

  // Load AI config
  useEffect(() => {
    loadAIConfig().then((c) => {
      if (c) {
        setAiEndpoint(c.endpoint);
        setAiApiKey(c.apiKey);
        setAiModel(c.model);
      }
    });
  }, []);

  // Auto-save AI config on change (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      const endpoint = aiEndpoint.trim();
      const key = aiApiKey.trim();
      const model = aiModel.trim();
      if (endpoint && key && model) {
        saveAIConfig({ endpoint, apiKey: key, model });
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [aiEndpoint, aiApiKey, aiModel]);

  // Auto-save toolbar prefs on change (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      actions.updatePreferences({
        toolbarOrder: localToolbarOrder,
        toolbarDisabled: localToolbarDisabled,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [localToolbarOrder, localToolbarDisabled]);

  // Auto-save sync config (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      actions.updatePreferences({
        syncProviderType,
        webdavConfig,
        restConfig,
        aiQuickCommands,
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [syncProviderType, webdavConfig, restConfig, aiQuickCommands]);

  // Auto-save font size on change (debounced)
  useEffect(() => {
    const n = parseInt(localFontSize, 10);
    if (n && n >= 10 && n <= 30) {
      const timer = setTimeout(() => {
        actions.updatePreferences({ fontSize: n });
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [localFontSize]);

  const handleImportCSS = async () => {
    setImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        setImporting(false);
        return;
      }
      const asset = result.assets[0];
      if (!asset.name.toLowerCase().endsWith(".css")) {
        setPrompt({
          title: "Error",
          message: "Only .css files are supported.",
          level: "error",
        });
        setImporting(false);
        return;
      }
      const response = await fetch(asset.uri);
      const rawCSS = await response.text();
      const cssContent = filterImportedCSS(rawCSS);
      const t: Theme = {
        id: generateThemeId(),
        name: asset.name.replace(/\.css$/i, ""),
        cssContent,
        isPreset: false,
      };
      await actions.addTheme(t);
      setPrompt({
        title: "Theme imported",
        message: `"${t.name}" added successfully.`,
        level: "info",
      });
    } catch {
      setPrompt({
        title: "Error",
        message: "Failed to import CSS file.",
        level: "error",
      });
    } finally {
      setImporting(false);
    }
  };

  const adjustFontSize = (delta: number) => {
    const n = Math.min(
      30,
      Math.max(10, (parseInt(localFontSize, 10) || 15) + delta),
    );
    setLocalFontSize(String(n));
  };

  const activeTheme = state.themes.find((t) => t.id === state.activeThemeId);

  return (
    <Animated.View style={{ flex: 1, opacity: screenFade }}>
      <PromptModal
        visible={!!prompt}
        level={prompt?.level ?? "info"}
        title={prompt?.title ?? ""}
        message={prompt?.message ?? ""}
        onClose={() => setPrompt(null)}
      />

      <ScrollView
        style={[styles.container, { backgroundColor: theme.bgColor }]}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 24,
        }}
      >
        {/* APPEARANCE section */}
        <Text style={[styles.listSectionHeader, { color: theme.mutedColor }]}>
          APPEARANCE
        </Text>
        <View style={[styles.listGroup, { borderColor: theme.borderColor }]}>
          <TouchableOpacity
            style={[styles.listRow, { borderBottomColor: theme.borderColor }]}
            onPress={() => setThemePickerVisible(true)}
          >
            <View
              style={[
                styles.themeDotSmall,
                {
                  backgroundColor: getThemeBg(activeTheme?.cssContent ?? ""),
                  borderColor: theme.borderColor,
                },
              ]}
            />
            <Text style={[styles.listRowLabel, { color: theme.textColor }]}>
              Theme
            </Text>
            <View style={{ flex: 1 }} />
            <Text
              style={[styles.listRowValue, { color: theme.mutedColor }]}
              numberOfLines={1}
            >
              {themeName}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.mutedColor}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>

          <View style={styles.listRow}>
            <Ionicons
              name="text-outline"
              size={20}
              color={theme.mutedColor}
              style={{ marginRight: 12 }}
            />
            <Text style={[styles.listRowLabel, { color: theme.textColor }]}>
              Font Size
            </Text>
            <View style={{ flex: 1 }} />
            <View style={styles.fontSizeRow}>
              <TouchableOpacity
                style={[styles.fontBtn, { borderColor: theme.borderColor }]}
                onPress={() => adjustFontSize(-1)}
              >
                <Ionicons name="remove" size={16} color={theme.textColor} />
              </TouchableOpacity>
              <TextInput
                style={[
                  styles.fontInput,
                  { color: theme.textColor, borderColor: theme.borderColor },
                ]}
                value={localFontSize}
                onChangeText={setLocalFontSize}
                onEndEditing={() => {
                  const n = parseInt(localFontSize, 10) || 15;
                  setLocalFontSize(String(Math.min(30, Math.max(10, n))));
                }}
                keyboardType="number-pad"
                maxLength={2}
              />
              <TouchableOpacity
                style={[styles.fontBtn, { borderColor: theme.borderColor }]}
                onPress={() => adjustFontSize(1)}
              >
                <Ionicons name="add" size={16} color={theme.textColor} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* EDITING section */}
        <Text
          style={[
            styles.listSectionHeader,
            { color: theme.mutedColor, marginTop: 22 },
          ]}
        >
          EDITING
        </Text>
        <View style={[styles.listGroup, { borderColor: theme.borderColor }]}>
          <TouchableOpacity
            style={[styles.listRow, { borderBottomColor: theme.borderColor }]}
            onPress={() => setToolbarModalVisible(true)}
          >
            <Ionicons
              name="apps-outline"
              size={20}
              color={theme.mutedColor}
              style={{ marginRight: 12 }}
            />
            <Text style={[styles.listRowLabel, { color: theme.textColor }]}>
              Toolbar Shortcuts
            </Text>
            <View style={{ flex: 1 }} />
            <Text style={[styles.listRowValue, { color: theme.accentColor }]}>
              {localToolbarOrder.length - localToolbarDisabled.length}/
              {localToolbarOrder.length} enabled
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.mutedColor}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.listRow}
            onPress={() => setAiModalVisible(true)}
          >
            <Ionicons
              name="bulb-outline"
              size={20}
              color={theme.mutedColor}
              style={{ marginRight: 12 }}
            />
            <Text style={[styles.listRowLabel, { color: theme.textColor }]}>
              AI
            </Text>
            <View style={{ flex: 1 }} />
            <Text
              style={[
                styles.listRowValue,
                { color: aiModel ? theme.accentColor : theme.mutedColor },
              ]}
              numberOfLines={1}
            >
              {aiModel || "Not configured"}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.mutedColor}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.listRow}
            onPress={() => setCmdModalVisible(true)}
          >
            <Ionicons
              name="flash-outline"
              size={20}
              color={theme.mutedColor}
              style={{ marginRight: 12 }}
            />
            <Text style={[styles.listRowLabel, { color: theme.textColor }]}>
              Quick Commands
            </Text>
            <View style={{ flex: 1 }} />
            <Text
              style={[
                styles.listRowValue,
                {
                  color:
                    aiQuickCommands.length > 0
                      ? theme.accentColor
                      : theme.mutedColor,
                },
              ]}
              numberOfLines={1}
            >
              {aiQuickCommands.length} commands
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.mutedColor}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>
        </View>

        {/* CLOUD section */}
        <Text
          style={[
            styles.listSectionHeader,
            { color: theme.mutedColor, marginTop: 22 },
          ]}
        >
          CLOUD
        </Text>
        <View style={[styles.listGroup, { borderColor: theme.borderColor }]}>
          <TouchableOpacity
            style={styles.listRow}
            onPress={() => setSyncModalVisible(true)}
          >
            <Ionicons
              name="cloud-outline"
              size={20}
              color={theme.mutedColor}
              style={{ marginRight: 12 }}
            />
            <Text style={[styles.listRowLabel, { color: theme.textColor }]}>
              {syncProviderType === "rest" ? "REST Sync" : "WebDAV Sync"}
            </Text>
            <View style={{ flex: 1 }} />
            <Text
              style={[
                styles.listRowValue,
                {
                  color: (
                    syncProviderType === "rest"
                      ? restConfig.url
                      : webdavConfig.url
                  )
                    ? theme.accentColor
                    : theme.mutedColor,
                },
              ]}
              numberOfLines={1}
            >
              {(syncProviderType === "rest" ? restConfig.url : webdavConfig.url)
                ? (syncProviderType === "rest"
                    ? restConfig.url
                    : webdavConfig.url
                  )
                    .replace(/^https?:\/\//, "")
                    .replace(/\/$/, "")
                : "Not configured"}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.mutedColor}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>
        </View>

        {/* RESOURCES section */}
        <Text
          style={[
            styles.listSectionHeader,
            { color: theme.mutedColor, marginTop: 22 },
          ]}
        >
          RESOURCES
        </Text>
        <View style={[styles.listGroup, { borderColor: theme.borderColor }]}>
          <TouchableOpacity
            style={styles.listRow}
            onPress={() => setResourceModalVisible(true)}
          >
            <Ionicons
              name="cloud-download-outline"
              size={20}
              color={theme.mutedColor}
              style={{ marginRight: 12 }}
            />
            <Text style={[styles.listRowLabel, { color: theme.textColor }]}>
              Offline Resources
            </Text>
            <View style={{ flex: 1 }} />
            <Text
              style={[styles.listRowValue, { color: theme.accentColor }]}
              numberOfLines={1}
            >
              {Object.values(resourceSizes).filter((s) => s > 0).length}/
              {Object.keys(resourceSizes).length} downloaded
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.mutedColor}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Theme picker modal */}
      <Modal
        visible={themePickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setThemePickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>
                Choose theme
              </Text>
              <TouchableOpacity onPress={() => setThemePickerVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <ThemeList />
            <TouchableOpacity
              style={[
                styles.importButton,
                { backgroundColor: theme.accentColor },
              ]}
              onPress={handleImportCSS}
              disabled={importing}
            >
              <Text style={styles.importButtonText}>
                {importing ? "Importing..." : "Import CSS theme"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* AI config modal */}
      <Modal
        visible={aiModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAiModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>
                AI
              </Text>
              <TouchableOpacity onPress={() => setAiModalVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  API Endpoint
                </Text>
                <TextInput
                  style={[
                    styles.fieldInput,
                    { color: theme.textColor, borderColor: theme.borderColor },
                  ]}
                  value={aiEndpoint}
                  onChangeText={setAiEndpoint}
                  placeholder="https://api.openai.com/v1/chat/completions"
                  placeholderTextColor={theme.mutedColor}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  API Key
                </Text>
                <TextInput
                  style={[
                    styles.fieldInput,
                    { color: theme.textColor, borderColor: theme.borderColor },
                  ]}
                  value={aiApiKey}
                  onChangeText={setAiApiKey}
                  placeholder="sk-..."
                  placeholderTextColor={theme.mutedColor}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  Model
                </Text>
                <TextInput
                  style={[
                    styles.fieldInput,
                    { color: theme.textColor, borderColor: theme.borderColor },
                  ]}
                  value={aiModel}
                  onChangeText={setAiModel}
                  placeholder="gpt-4o-mini"
                  placeholderTextColor={theme.mutedColor}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Quick commands modal */}
      <Modal
        visible={cmdModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCmdModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>
                Quick Commands
              </Text>
              <TouchableOpacity onPress={() => setCmdModalVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <View
              style={{
                paddingHorizontal: 16,
                paddingVertical: 8,
                maxHeight: 320,
              }}
            >
              <ScrollView showsVerticalScrollIndicator>
                {aiQuickCommands.map((cmd, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.cmdRow2,
                      { borderBottomColor: theme.borderColor },
                    ]}
                  >
                    <TextInput
                      style={[
                        styles.fieldInput,
                        {
                          color: theme.textColor,
                          borderColor: theme.borderColor,
                          flex: 1,
                        },
                      ]}
                      value={cmd}
                      onChangeText={(v) => {
                        const next = [...aiQuickCommands];
                        next[idx] = v;
                        setAiQuickCommands(next);
                      }}
                    />
                    <TouchableOpacity
                      onPress={() =>
                        setAiQuickCommands(
                          aiQuickCommands.filter((_, i) => i !== idx),
                        )
                      }
                    >
                      <Ionicons
                        name="close-circle"
                        size={22}
                        color="#c0392b"
                        style={{ marginLeft: 10 }}
                      />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
              <TouchableOpacity
                style={[
                  styles.syncBtn,
                  { backgroundColor: theme.accentColor, marginTop: 10 },
                ]}
                onPress={() => setAiQuickCommands([...aiQuickCommands, ""])}
              >
                <Text style={styles.saveBtnText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Toolbar shortcuts modal */}
      <Modal
        visible={toolbarModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setToolbarModalVisible(false);
          setSwapSource(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.toolbarModalCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>
                Toolbar Shortcuts
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setToolbarModalVisible(false);
                  setSwapSource(null);
                }}
              >
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              style={{ maxHeight: 400 }}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingVertical: 10,
              }}
            >
              {/* Enabled row */}
              <Text
                style={[styles.toolSectionLabel, { color: theme.mutedColor }]}
              >
                Enabled
              </Text>
              <View style={styles.toolChipRow}>
                {localToolbarOrder
                  .filter((k) => !localToolbarDisabled.includes(k))
                  .map((key) => {
                    const tool = TOOLBAR_LABELS[key];
                    if (!tool) return null;
                    const isSource = swapSource === key;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.toolChip,
                          {
                            backgroundColor: isSource
                              ? theme.accentColor
                              : theme.accentColor + "15",
                            borderColor: isSource
                              ? theme.accentColor
                              : theme.accentColor + "30",
                          },
                        ]}
                        onPress={() => {
                          LayoutAnimation.configureNext(
                            LayoutAnimation.Presets.easeInEaseOut,
                          );
                          if (swapSource && swapSource !== key) {
                            const next = [...localToolbarOrder];
                            const a = next.indexOf(swapSource);
                            const b = next.indexOf(key);
                            [next[a], next[b]] = [next[b], next[a]];
                            setLocalToolbarOrder(next);
                            setSwapSource(null);
                          } else if (swapSource === key) setSwapSource(null);
                          else setSwapSource(key);
                        }}
                        onLongPress={() => {
                          LayoutAnimation.configureNext(
                            LayoutAnimation.Presets.easeInEaseOut,
                          );
                          setLocalToolbarDisabled([
                            ...localToolbarDisabled,
                            key,
                          ]);
                          setSwapSource(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.toolChipText,
                            { color: isSource ? "#fff" : theme.accentColor },
                          ]}
                        >
                          {tool.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
              </View>
              {/* Basic row */}
              <Text
                style={[
                  styles.toolSectionLabel,
                  { color: theme.mutedColor, marginTop: 14 },
                ]}
              >
                Basic
              </Text>
              <View style={styles.toolChipRow}>
                {localToolbarOrder
                  .filter(
                    (k: ToolbarKey) =>
                      localToolbarDisabled.includes(k) &&
                      !(
                        [
                          "mermaid",
                          "echarts",
                          "dot",
                          "csv",
                          "abc",
                          "pagebreak",
                          "table",
                          "editTable",
                        ] as ToolbarKey[]
                      ).includes(k),
                  )
                  .map((key) => {
                    const tool = TOOLBAR_LABELS[key];
                    if (!tool) return null;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.toolChip,
                          {
                            backgroundColor: "transparent",
                            borderColor: theme.borderColor,
                          },
                        ]}
                        onPress={() => {
                          LayoutAnimation.configureNext(
                            LayoutAnimation.Presets.easeInEaseOut,
                          );
                          setLocalToolbarDisabled(
                            localToolbarDisabled.filter((k) => k !== key),
                          );
                          setSwapSource(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.toolChipText,
                            { color: theme.mutedColor },
                          ]}
                        >
                          {tool.label}
                        </Text>
                        <Ionicons
                          name="add-circle-outline"
                          size={14}
                          color={theme.mutedColor}
                          style={{ marginLeft: 4 }}
                        />
                      </TouchableOpacity>
                    );
                  })}
                {localToolbarOrder.filter(
                  (k: ToolbarKey) =>
                    localToolbarDisabled.includes(k) &&
                    !(
                      [
                        "mermaid",
                        "echarts",
                        "dot",
                        "csv",
                        "abc",
                        "pagebreak",
                        "table",
                        "editTable",
                      ] as ToolbarKey[]
                    ).includes(k),
                ).length === 0 && (
                  <Text
                    style={{
                      color: theme.mutedColor,
                      fontSize: 13,
                      fontStyle: "italic",
                    }}
                  >
                    No basic shortcuts disabled
                  </Text>
                )}
              </View>
              {/* Extensions row */}
              <Text
                style={[
                  styles.toolSectionLabel,
                  { color: theme.mutedColor, marginTop: 14 },
                ]}
              >
                Extensions
              </Text>
              <View style={styles.toolChipRow}>
                {localToolbarOrder
                  .filter(
                    (k: ToolbarKey) =>
                      (
                        [
                          "mermaid",
                          "echarts",
                          "dot",
                          "csv",
                          "abc",
                          "pagebreak",
                          "table",
                          "editTable",
                        ] as ToolbarKey[]
                      ).includes(k) && localToolbarDisabled.includes(k),
                  )
                  .map((key) => {
                    const tool = TOOLBAR_LABELS[key];
                    if (!tool) return null;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.toolChip,
                          {
                            backgroundColor: "transparent",
                            borderColor: theme.borderColor,
                          },
                        ]}
                        onPress={() => {
                          LayoutAnimation.configureNext(
                            LayoutAnimation.Presets.easeInEaseOut,
                          );
                          setLocalToolbarDisabled(
                            localToolbarDisabled.filter((k) => k !== key),
                          );
                          setSwapSource(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.toolChipText,
                            { color: theme.mutedColor },
                          ]}
                        >
                          {tool.label}
                        </Text>
                        <Ionicons
                          name="add-circle-outline"
                          size={14}
                          color={theme.mutedColor}
                          style={{ marginLeft: 4 }}
                        />
                      </TouchableOpacity>
                    );
                  })}
                {localToolbarOrder.filter(
                  (k: ToolbarKey) =>
                    (
                      [
                        "mermaid",
                        "echarts",
                        "dot",
                        "csv",
                        "abc",
                        "pagebreak",
                        "table",
                        "editTable",
                      ] as ToolbarKey[]
                    ).includes(k) && localToolbarDisabled.includes(k),
                ).length === 0 && (
                  <Text
                    style={{
                      color: theme.mutedColor,
                      fontSize: 13,
                      fontStyle: "italic",
                    }}
                  >
                    No extensions disabled
                  </Text>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Sync config modal */}
      <Modal
        visible={syncModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSyncModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>
                {syncProviderType === "rest" ? "REST API" : "WebDAV"}
              </Text>
              <TouchableOpacity onPress={() => setSyncModalVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              {/* Provider type selector */}
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  Provider
                </Text>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {(["webdav", "rest"] as SyncProviderType[]).map((type) => (
                    <TouchableOpacity
                      key={type}
                      style={[
                        styles.providerChip,
                        {
                          borderColor:
                            syncProviderType === type
                              ? theme.accentColor
                              : theme.borderColor,
                          backgroundColor:
                            syncProviderType === type
                              ? theme.accentColor + "15"
                              : "transparent",
                        },
                      ]}
                      onPress={() => setSyncProviderType(type)}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color:
                            syncProviderType === type
                              ? theme.accentColor
                              : theme.mutedColor,
                        }}
                      >
                        {type === "webdav" ? "WebDAV" : "REST API"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {syncProviderType === "webdav" ? (
                <>
                  <View style={styles.fieldRow}>
                    <Text
                      style={[styles.fieldLabel, { color: theme.mutedColor }]}
                    >
                      WebDAV URL
                    </Text>
                    <TextInput
                      style={[
                        styles.fieldInput,
                        {
                          color: theme.textColor,
                          borderColor: theme.borderColor,
                        },
                      ]}
                      value={webdavConfig.url}
                      onChangeText={(v) =>
                        setWebdavConfig({ ...webdavConfig, url: v })
                      }
                      placeholder="https://dav.jianguoyun.com/dav/mobmark/"
                      placeholderTextColor={theme.mutedColor}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                  <View style={styles.fieldRow}>
                    <Text
                      style={[styles.fieldLabel, { color: theme.mutedColor }]}
                    >
                      Username
                    </Text>
                    <TextInput
                      style={[
                        styles.fieldInput,
                        {
                          color: theme.textColor,
                          borderColor: theme.borderColor,
                        },
                      ]}
                      value={webdavConfig.username}
                      onChangeText={(v) =>
                        setWebdavConfig({ ...webdavConfig, username: v })
                      }
                      placeholder="username"
                      placeholderTextColor={theme.mutedColor}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                  <View style={styles.fieldRow}>
                    <Text
                      style={[styles.fieldLabel, { color: theme.mutedColor }]}
                    >
                      Password
                    </Text>
                    <TextInput
                      style={[
                        styles.fieldInput,
                        {
                          color: theme.textColor,
                          borderColor: theme.borderColor,
                        },
                      ]}
                      value={webdavConfig.password}
                      onChangeText={(v) =>
                        setWebdavConfig({ ...webdavConfig, password: v })
                      }
                      placeholder="password"
                      placeholderTextColor={theme.mutedColor}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.fieldRow}>
                    <Text
                      style={[styles.fieldLabel, { color: theme.mutedColor }]}
                    >
                      Server URL
                    </Text>
                    <TextInput
                      style={[
                        styles.fieldInput,
                        {
                          color: theme.textColor,
                          borderColor: theme.borderColor,
                        },
                      ]}
                      value={restConfig.url}
                      onChangeText={(v) =>
                        setRestConfig({ ...restConfig, url: v })
                      }
                      placeholder="https://myserver.com"
                      placeholderTextColor={theme.mutedColor}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                  <View style={styles.fieldRow}>
                    <Text
                      style={[styles.fieldLabel, { color: theme.mutedColor }]}
                    >
                      Auth Token
                    </Text>
                    <TextInput
                      style={[
                        styles.fieldInput,
                        {
                          color: theme.textColor,
                          borderColor: theme.borderColor,
                        },
                      ]}
                      value={restConfig.token}
                      onChangeText={(v) =>
                        setRestConfig({ ...restConfig, token: v })
                      }
                      placeholder="Bearer token"
                      placeholderTextColor={theme.mutedColor}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                </>
              )}
              <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
                <TouchableOpacity
                  style={[
                    styles.syncBtn,
                    { backgroundColor: theme.accentColor, flex: 1 },
                  ]}
                  onPress={async () => {
                    const p = buildProvider();
                    if (!p) return;
                    setSyncLoading(true);
                    const ok = await p.testConnection();
                    setSyncLoading(false);
                    setPrompt({
                      title: ok ? "Connected" : "Error",
                      message: ok
                        ? "Connection successful."
                        : "Connection failed. Check URL and credentials.",
                      level: ok ? "info" : "error",
                    });
                  }}
                >
                  <Text style={styles.saveBtnText}>Test Connection</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                <TouchableOpacity
                  style={[
                    styles.syncBtn,
                    { backgroundColor: theme.accentColor, flex: 1 },
                  ]}
                  onPress={async () => {
                    const p = buildProvider();
                    if (!p) return;
                    setSyncLoading(true);
                    setSyncProgress({ current: 0, total: 0, name: "" });
                    const raw = await AsyncStorage.getItem(
                      "mobmark_sync_enabled",
                    );
                    const enabledUris = new Set<string>(
                      raw ? JSON.parse(raw) : [],
                    );
                    const r = await pushToRemote(p, enabledUris, (c, t, n) =>
                      setSyncProgress({ current: c, total: t, name: n }),
                    );
                    setSyncLoading(false);
                    setSyncResult(r);
                  }}
                >
                  <Text style={styles.saveBtnText}>Push to Cloud</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.syncBtn,
                    { backgroundColor: theme.accentColor, flex: 1 },
                  ]}
                  onPress={async () => {
                    const p = buildProvider();
                    if (!p) return;
                    setSyncLoading(true);
                    setSyncProgress({ current: 0, total: 0, name: "" });
                    const r = await pullFromRemote(p, (c, t, n) =>
                      setSyncProgress({ current: c, total: t, name: n }),
                    );
                    if (r.downloaded.length > 0) {
                      const raw = await AsyncStorage.getItem(
                        "mobmark_sync_enabled",
                      );
                      const synced = new Set<string>(
                        raw ? JSON.parse(raw) : [],
                      );
                      const root = await ensureMobmarkDir();
                      for (const f of r.downloaded) {
                        synced.delete(root + f);
                      }
                      await AsyncStorage.setItem(
                        "mobmark_sync_enabled",
                        JSON.stringify([...synced]),
                      );
                    }
                    setSyncLoading(false);
                    setSyncResult(r);
                  }}
                >
                  <Text style={styles.saveBtnText}>Pull from Cloud</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Sync loading overlay */}
      <Modal visible={syncLoading} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.resultCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
                padding: 24,
              },
            ]}
          >
            <ActivityIndicator
              size="large"
              color={theme.accentColor}
              style={{ marginBottom: 16 }}
            />
            {syncProgress.total > 0 && (
              <View style={{ marginBottom: 12, width: "100%" }}>
                <View
                  style={{
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: theme.borderColor,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: theme.accentColor,
                      width: (Math.round(
                        (syncProgress.current / syncProgress.total) * 100,
                      ) + "%") as any,
                    }}
                  />
                </View>
                <Text
                  style={{
                    color: theme.mutedColor,
                    fontSize: 11,
                    marginTop: 6,
                    textAlign: "center",
                  }}
                >
                  {syncProgress.current}/{syncProgress.total}
                </Text>
              </View>
            )}
            <Text
              style={[
                styles.resultItem,
                { color: theme.mutedColor, textAlign: "center" },
              ]}
              numberOfLines={1}
            >
              {syncProgress.total > 0 ? syncProgress.name : "Connecting..."}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Sync result modal */}
      <Modal
        visible={!!syncResult}
        transparent
        animationType="fade"
        onRequestClose={() => setSyncResult(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.resultCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
                maxHeight: "60%",
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>
                Sync Results
              </Text>
              <TouchableOpacity onPress={() => setSyncResult(null)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
              {syncResult && syncResult.uploaded.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text
                    style={[styles.resultLabel, { color: theme.accentColor }]}
                  >
                    ↑ Uploaded ({syncResult.uploaded.length})
                  </Text>
                  {syncResult.uploaded.map((f, i) => (
                    <Text
                      key={i}
                      style={[styles.resultItem, { color: theme.textColor }]}
                    >
                      {f}
                    </Text>
                  ))}
                </View>
              )}
              {syncResult && syncResult.downloaded.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text
                    style={[styles.resultLabel, { color: theme.accentColor }]}
                  >
                    ↓ Downloaded ({syncResult.downloaded.length})
                  </Text>
                  {syncResult.downloaded.map((f, i) => (
                    <Text
                      key={i}
                      style={[styles.resultItem, { color: theme.textColor }]}
                    >
                      {f}
                    </Text>
                  ))}
                </View>
              )}
              {syncResult && syncResult.conflicts.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={[styles.resultLabel, { color: "#c0392b" }]}>
                    ⚠ Conflicts ({syncResult.conflicts.length})
                  </Text>
                  {syncResult.conflicts.map((f, i) => (
                    <Text
                      key={i}
                      style={[styles.resultItem, { color: "#c0392b" }]}
                    >
                      {f}
                    </Text>
                  ))}
                </View>
              )}
              {syncResult &&
                syncResult.uploaded.length === 0 &&
                syncResult.downloaded.length === 0 &&
                syncResult.conflicts.length === 0 && (
                  <Text
                    style={{
                      color: theme.mutedColor,
                      textAlign: "center",
                      paddingVertical: 20,
                    }}
                  >
                    No changes detected.
                  </Text>
                )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Resource manager modal */}
      <Modal
        visible={resourceModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setResourceModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.bgColor,
                borderColor: theme.borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>
                Offline Resources
              </Text>
              <TouchableOpacity onPress={() => setResourceModalVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              style={{ maxHeight: 400 }}
              contentContainerStyle={{ paddingBottom: 8 }}
            >
              {Object.keys(RESOURCE_INFO).map((key, i) => (
                <ResourceRow
                  key={key}
                  resourceKey={key}
                  size={resourceSizes[key as keyof typeof resourceSizes]}
                  loading={resourceLoading}
                  onDownload={handleDownloadOne}
                  onDelete={handleDeleteOne}
                  theme={theme}
                />
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "Not cached";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}

const RESOURCE_INFO: Record<string, { name: string; desc: string }> = {
  mermaid: {
    name: "Mermaid",
    desc: "Renders flowcharts, sequence diagrams, and more from code blocks.",
  },
  katex: {
    name: "KaTeX",
    desc: "Renders mathematical formulas, chemical equations, and scientific notation.",
  },
  echarts: {
    name: "ECharts",
    desc: "Renders interactive charts (bar, pie, line) from JSON configuration.",
  },
  dot: {
    name: "Graphviz",
    desc: "Renders directed/undirected graphs using DOT language.",
  },
  abc: {
    name: "ABC Music",
    desc: "Renders musical staff notation from ABC text format.",
  },
};

function ResourceRow({
  resourceKey,
  size,
  loading,
  onDownload,
  onDelete,
  theme,
}: {
  resourceKey: string;
  size: number;
  loading: string;
  onDownload: (k: string) => void;
  onDelete: (k: string) => void;
  theme: any;
}) {
  const info = RESOURCE_INFO[resourceKey];
  const isBusy = loading === resourceKey;
  return (
    <View>
      <View style={{ paddingVertical: 14, paddingHorizontal: 20 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 4,
          }}
        >
          <Ionicons
            name="document-outline"
            size={20}
            color={theme.accentColor}
            style={{ marginRight: 10 }}
          />
          <Text
            style={{
              fontSize: 15,
              fontWeight: "600",
              color: theme.headingColor,
            }}
          >
            {info.name}
          </Text>
          <View style={{ flex: 1 }} />
          <Text
            style={{
              fontSize: 12,
              color: size > 0 ? theme.accentColor : theme.mutedColor,
            }}
          >
            {formatBytes(size)}
          </Text>
        </View>
        <Text
          style={{
            fontSize: 13,
            color: theme.mutedColor,
            lineHeight: 18,
            marginBottom: 10,
            marginLeft: 30,
          }}
        >
          {info.desc}
        </Text>
        <View style={{ flexDirection: "row", gap: 10, marginLeft: 30 }}>
          {size > 0 ? (
            <TouchableOpacity
              onPress={() => onDelete(resourceKey)}
              disabled={isBusy}
              style={{
                borderWidth: 1,
                borderColor: "#c0392b",
                borderRadius: 6,
                paddingVertical: 6,
                paddingHorizontal: 16,
                opacity: isBusy ? 0.5 : 1,
              }}
            >
              <Text
                style={{ color: "#c0392b", fontSize: 13, fontWeight: "600" }}
              >
                Delete
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => onDownload(resourceKey)}
              disabled={isBusy}
              style={{
                backgroundColor: theme.accentColor,
                borderRadius: 6,
                paddingVertical: 6,
                paddingHorizontal: 16,
                opacity: isBusy ? 0.5 : 1,
              }}
            >
              {isBusy ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text
                  style={{ color: "#fff", fontSize: 13, fontWeight: "600" }}
                >
                  Download
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
      <View
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.borderColor,
          marginLeft: 20,
        }}
      />
    </View>
  );
}

function getThemeBg(css: string): string {
  for (const name of ["--bg-color", "--background-color", "--background"]) {
    const m = css.match(new RegExp(name + "\\s*:\\s*([^;]+);"));
    if (m) return m[1].trim();
  }
  return "#ffffff";
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  listSectionHeader: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  listGroup: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: "hidden",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listRowLabel: { fontSize: 15, fontWeight: "500" },
  listRowValue: { fontSize: 14, maxWidth: 140 },
  themeDotSmall: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    marginRight: 12,
  },
  importButton: {
    margin: 12,
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  importButtonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalCard: {
    width: 320,
    maxHeight: "70%",
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: { fontSize: 17, fontWeight: "600" },
  modalClose: { fontSize: 20, padding: 4 },
  fieldRow: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: "600", marginBottom: 4 },
  fieldInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
  },
  fontSizeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  fontBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  fontInput: {
    width: 56,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 16,
    textAlign: "center",
    fontWeight: "600",
  },
  syncBtn: { paddingVertical: 10, borderRadius: 8, alignItems: "center" },
  providerChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  toolbarModalCard: {
    width: 340,
    maxHeight: "75%",
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  toolSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 6,
  },
  toolChipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  toolChip: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  toolChipText: { fontSize: 13, fontWeight: "600" },
  resultCard: {
    width: 300,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  resultLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 4,
    marginTop: 4,
  },
  resultItem: { fontSize: 13, paddingVertical: 3, paddingLeft: 8 },
  cmdRow2: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
