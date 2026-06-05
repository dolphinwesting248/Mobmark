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
import { Theme, ToolbarKey } from "../../src/types";
import {
  loadTranslateConfig,
  saveTranslateConfig,
} from "../../src/services/translate.service";
import { testConnection } from "../../src/services/webdav.service";
import { pushToRemote, pullFromRemote, SyncResult } from "../../src/services/sync.service";
import { ensureMobmarkDir } from "../../src/services/file.service";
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
};

const LANGUAGES: Array<{ code: string; name: string }> = [
  { code: "en", name: "English" },
  { code: "zh", name: "Chinese" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "es", name: "Spanish" },
  { code: "pt", name: "Portuguese" },
  { code: "ru", name: "Russian" },
  { code: "ar", name: "Arabic" },
];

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
  const [translateEndpoint, setTranslateEndpoint] = useState("");
  const [translateApiKey, setTranslateApiKey] = useState("");
  const [translateTargetLang, setTranslateTargetLang] = useState("en");
  const [translateModel, setTranslateModel] = useState("");
  const [langPickerVisible, setLangPickerVisible] = useState(false);
  const [translateModalVisible, setTranslateModalVisible] = useState(false);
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
  const [webdavUrl, setWebdavUrl] = useState(state.preferences.webdavUrl);
  const [webdavUser, setWebdavUser] = useState(state.preferences.webdavUser);
  const [webdavPass, setWebdavPass] = useState(state.preferences.webdavPass);
  const [webdavEnabled, setWebdavEnabled] = useState(
    state.preferences.webdavEnabled,
  );
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [syncProgress, setSyncProgress] = useState({ current: 0, total: 0, name: '' });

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

  useEffect(() => {
    loadTranslateConfig().then((c) => {
      if (c) {
        setTranslateEndpoint(c.endpoint);
        setTranslateApiKey(c.apiKey);
        setTranslateTargetLang(c.targetLang);
        setTranslateModel(c.model);
      }
    });
  }, []);

  // Auto-save translation config on change (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      const endpoint = translateEndpoint.trim();
      const key = translateApiKey.trim();
      const lang = translateTargetLang.trim();
      const model = translateModel.trim();
      if (endpoint && key && lang && model) {
        saveTranslateConfig({ endpoint, apiKey: key, targetLang: lang, model });
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [translateEndpoint, translateApiKey, translateTargetLang, translateModel]);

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

  // Auto-save WebDAV config (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      actions.updatePreferences({
        webdavUrl,
        webdavUser,
        webdavPass,
        webdavEnabled,
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [webdavUrl, webdavUser, webdavPass, webdavEnabled]);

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
  const langName =
    LANGUAGES.find((l) => l.code === translateTargetLang)?.name ??
    translateTargetLang;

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
        {/* THEME section */}
        <Text style={[styles.sectionTitle, { color: theme.mutedColor }]}>
          Theme
        </Text>
        <TouchableOpacity
          style={[
            styles.sectionCard,
            {
              borderColor: theme.borderColor,
              flexDirection: "row",
              alignItems: "center",
            },
          ]}
          onPress={() => setThemePickerVisible(true)}
        >
          <View
            style={[
              styles.themeDot,
              {
                backgroundColor: getThemeBg(activeTheme?.cssContent ?? ""),
                borderColor: theme.borderColor,
              },
            ]}
          />
          <Text
            style={[styles.themeName, { color: theme.headingColor, flex: 1 }]}
          >
            {themeName}
          </Text>
          <Ionicons name="chevron-forward" size={20} color={theme.mutedColor} />
        </TouchableOpacity>

        {/* TRANSLATION section */}
        <Text
          style={[
            styles.sectionTitle,
            { color: theme.mutedColor, marginTop: 20 },
          ]}
        >
          Translation
        </Text>
        <TouchableOpacity
          style={[
            styles.sectionCard,
            {
              borderColor: theme.borderColor,
              flexDirection: "row",
              alignItems: "center",
            },
          ]}
          onPress={() => setTranslateModalVisible(true)}
        >
          <Ionicons
            name="language-outline"
            size={20}
            color={theme.accentColor}
            style={{ marginRight: 12 }}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: theme.textColor,
                fontSize: 15,
                fontWeight: "600",
              }}
            >
              {translateModel || "Not configured"}
            </Text>
            <Text
              style={{ color: theme.mutedColor, fontSize: 12, marginTop: 2 }}
              numberOfLines={1}
            >
              {translateEndpoint
                ? `${translateEndpoint.split("/").pop()}`
                : "Tap to configure"}{" "}
              → {langName}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.mutedColor} />
        </TouchableOpacity>

        {/* EDITOR section */}
        <Text
          style={[
            styles.sectionTitle,
            { color: theme.mutedColor, marginTop: 20 },
          ]}
        >
          Editor
        </Text>
        <View style={[styles.sectionCard, { borderColor: theme.borderColor }]}>
          <View style={styles.fieldRow}>
            <View style={styles.fieldRowHorizontal}>
              <Text
                style={[
                  styles.fieldLabel,
                  { color: theme.mutedColor, marginBottom: 0 },
                ]}
              >
                Font Size
              </Text>
              <View style={styles.fontSizeRow}>
                <TouchableOpacity
                  style={[styles.fontBtn, { borderColor: theme.borderColor }]}
                  onPress={() => adjustFontSize(-1)}
                >
                  <Ionicons name="remove" size={18} color={theme.textColor} />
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
                  <Ionicons name="add" size={18} color={theme.textColor} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.fieldRowHorizontal}>
            <Text
              style={[
                styles.fieldLabel,
                { color: theme.mutedColor, marginBottom: 0 },
              ]}
            >
              Shortcuts
            </Text>
            <TouchableOpacity
              style={[styles.toolbarBtn, { borderColor: theme.borderColor }]}
              onPress={() => setToolbarModalVisible(true)}
            >
              <Text
                style={{
                  color: theme.accentColor,
                  fontSize: 14,
                  fontWeight: "600",
                }}
              >
                {localToolbarOrder.length - localToolbarDisabled.length}/
                {localToolbarOrder.length} enabled
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.accentColor}
                style={{ marginLeft: 4 }}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* SYNC section */}
        <Text
          style={[
            styles.sectionTitle,
            { color: theme.mutedColor, marginTop: 20 },
          ]}
        >
          Sync
        </Text>
        <TouchableOpacity
          style={[
            styles.sectionCard,
            {
              borderColor: theme.borderColor,
              flexDirection: "row",
              alignItems: "center",
            },
          ]}
          onPress={() => setSyncModalVisible(true)}
        >
          <Ionicons
            name="cloud-outline"
            size={20}
            color={theme.accentColor}
            style={{ marginRight: 12 }}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: theme.textColor,
                fontSize: 15,
                fontWeight: "600",
              }}
            >
              {webdavUrl ? "WebDAV" : "Not configured"}
            </Text>
            <Text
              style={{ color: theme.mutedColor, fontSize: 12, marginTop: 2 }}
              numberOfLines={1}
            >
              {webdavUrl
                ? webdavUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")
                : "Tap to configure cloud sync"}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.mutedColor} />
        </TouchableOpacity>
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

      {/* Translation config modal */}
      <Modal
        visible={translateModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTranslateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.translateModalCard,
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
                Translation
              </Text>
              <TouchableOpacity onPress={() => setTranslateModalVisible(false)}>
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
                  value={translateEndpoint}
                  onChangeText={setTranslateEndpoint}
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
                  value={translateApiKey}
                  onChangeText={setTranslateApiKey}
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
                  value={translateModel}
                  onChangeText={setTranslateModel}
                  placeholder="gpt-4o-mini"
                  placeholderTextColor={theme.mutedColor}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  Target Language
                </Text>
                <TouchableOpacity
                  style={[
                    styles.fieldInput,
                    styles.langPicker,
                    { borderColor: theme.borderColor },
                  ]}
                  onPress={() => setLangPickerVisible(true)}
                >
                  <Text style={{ color: theme.textColor, fontSize: 15 }}>
                    {langName} ({translateTargetLang})
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={theme.mutedColor}
                  />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Language picker modal */}
      <Modal
        visible={langPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLangPickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.langModalCard,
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
                Target Language
              </Text>
              <TouchableOpacity onPress={() => setLangPickerVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {LANGUAGES.map((l) => (
                <TouchableOpacity
                  key={l.code}
                  style={[
                    styles.langOption,
                    { borderBottomColor: theme.borderColor },
                  ]}
                  onPress={() => {
                    setTranslateTargetLang(l.code);
                    setLangPickerVisible(false);
                  }}
                >
                  <Text style={[styles.langName, { color: theme.textColor }]}>
                    {l.name}
                  </Text>
                  <Text style={[styles.langCode, { color: theme.mutedColor }]}>
                    {l.code}
                  </Text>
                  {translateTargetLang === l.code && (
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={theme.accentColor}
                    />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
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
            <View style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
              {/* Enabled row */}
              <Text
                style={[styles.toolSectionLabel, { color: theme.mutedColor }]}
              >
                Enabled
                {swapSource
                  ? " — tap another to swap positions"
                  : " — tap to reorder"}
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
                          } else if (swapSource === key) {
                            setSwapSource(null);
                          } else {
                            setSwapSource(key);
                          }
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
              {/* Disabled row */}
              <Text
                style={[
                  styles.toolSectionLabel,
                  { color: theme.mutedColor, marginTop: 14 },
                ]}
              >
                Disabled — tap to enable
              </Text>
              <View style={styles.toolChipRow}>
                {localToolbarOrder
                  .filter((k) => localToolbarDisabled.includes(k))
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
                {localToolbarDisabled.length === 0 && (
                  <Text
                    style={{
                      color: theme.mutedColor,
                      fontSize: 13,
                      fontStyle: "italic",
                    }}
                  >
                    All shortcuts enabled
                  </Text>
                )}
              </View>
            </View>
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
              styles.translateModalCard,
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
                WebDAV
              </Text>
              <TouchableOpacity onPress={() => setSyncModalVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  WebDAV URL
                </Text>
                <TextInput
                  style={[
                    styles.fieldInput,
                    { color: theme.textColor, borderColor: theme.borderColor },
                  ]}
                  value={webdavUrl}
                  onChangeText={setWebdavUrl}
                  placeholder="https://dav.jianguoyun.com/dav/mobmark/"
                  placeholderTextColor={theme.mutedColor}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  Username
                </Text>
                <TextInput
                  style={[
                    styles.fieldInput,
                    { color: theme.textColor, borderColor: theme.borderColor },
                  ]}
                  value={webdavUser}
                  onChangeText={setWebdavUser}
                  placeholder="username"
                  placeholderTextColor={theme.mutedColor}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>
                  Password
                </Text>
                <TextInput
                  style={[
                    styles.fieldInput,
                    { color: theme.textColor, borderColor: theme.borderColor },
                  ]}
                  value={webdavPass}
                  onChangeText={setWebdavPass}
                  placeholderTextColor={theme.mutedColor}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Password"
                />
              </View>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
                <TouchableOpacity
                  style={[
                    styles.syncBtn,
                    { backgroundColor: theme.accentColor, flex: 1 },
                  ]}
                  onPress={async () => {
                    setSyncLoading(true);
                    const ok = await testConnection({
                      url: webdavUrl,
                      username: webdavUser,
                      password: webdavPass,
                    });
                    setSyncLoading(false);
                    setPrompt({
                      title: ok ? "Connected" : "Error",
                      message: ok
                        ? "WebDAV connection successful."
                        : "Connection failed. Check URL and credentials.",
                      level: ok ? "info" : "error",
                    });
                  }}
                >
                  <Text style={styles.saveBtnText}>
                    Test Connection
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <TouchableOpacity
                  style={[styles.syncBtn, { backgroundColor: theme.accentColor + 'cc', flex: 1 }]}
                  onPress={async () => {
                    setSyncLoading(true);
                    setSyncProgress({ current: 0, total: 0, name: '' });
                    const raw = await AsyncStorage.getItem("mobmark_sync_enabled");
                    const enabledUris = new Set<string>(raw ? JSON.parse(raw) : []);
                    const r = await pushToRemote({ url: webdavUrl, username: webdavUser, password: webdavPass }, enabledUris,
                      (c, t, n) => setSyncProgress({ current: c, total: t, name: n }));
                    setSyncLoading(false);
                    setSyncResult(r);
                  }}
                >
                  <Text style={styles.saveBtnText}>Push to Cloud</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.syncBtn, { backgroundColor: theme.accentColor + '99', flex: 1 }]}
                  onPress={async () => {
                    setSyncLoading(true);
                    setSyncProgress({ current: 0, total: 0, name: '' });
                    const r = await pullFromRemote({ url: webdavUrl, username: webdavUser, password: webdavPass },
                      (c, t, n) => setSyncProgress({ current: c, total: t, name: n }));
                    if (r.downloaded.length > 0) {
                      const raw = await AsyncStorage.getItem('mobmark_sync_enabled');
                      const synced = new Set<string>(raw ? JSON.parse(raw) : []);
                      const root = await ensureMobmarkDir();
                      for (const f of r.downloaded) {
                        synced.delete(root + f);
                      }
                      await AsyncStorage.setItem('mobmark_sync_enabled', JSON.stringify([...synced]));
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
          <View style={[styles.resultCard, { backgroundColor: theme.bgColor, borderColor: theme.borderColor, padding: 24 }]}>
            <ActivityIndicator size="large" color={theme.accentColor} style={{ marginBottom: 16 }} />
            {syncProgress.total > 0 && (
              <View style={{ marginBottom: 12, width: '100%' }}>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.borderColor, overflow: 'hidden' }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.accentColor, width: (Math.round(syncProgress.current / syncProgress.total * 100) + '%') as any }} />
                </View>
                <Text style={{ color: theme.mutedColor, fontSize: 11, marginTop: 6, textAlign: 'center' }}>
                  {syncProgress.current}/{syncProgress.total}
                </Text>
              </View>
            )}
            <Text style={[styles.resultItem, { color: theme.mutedColor, textAlign: 'center' }]} numberOfLines={1}>
              {syncProgress.total > 0 ? syncProgress.name : 'Connecting...'}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Sync result modal */}
      <Modal visible={!!syncResult} transparent animationType="fade" onRequestClose={() => setSyncResult(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.resultCard, { backgroundColor: theme.bgColor, borderColor: theme.borderColor, maxHeight: '60%' }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.borderColor }]}>
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>Sync Results</Text>
              <TouchableOpacity onPress={() => setSyncResult(null)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
              {syncResult && syncResult.uploaded.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={[styles.resultLabel, { color: theme.accentColor }]}>↑ Uploaded ({syncResult.uploaded.length})</Text>
                  {syncResult.uploaded.map((f, i) => (
                    <Text key={i} style={[styles.resultItem, { color: theme.textColor }]}>{f}</Text>
                  ))}
                </View>
              )}
              {syncResult && syncResult.downloaded.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={[styles.resultLabel, { color: theme.accentColor }]}>↓ Downloaded ({syncResult.downloaded.length})</Text>
                  {syncResult.downloaded.map((f, i) => (
                    <Text key={i} style={[styles.resultItem, { color: theme.textColor }]}>{f}</Text>
                  ))}
                </View>
              )}
              {syncResult && syncResult.conflicts.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={[styles.resultLabel, { color: '#c0392b' }]}>⚠ Conflicts ({syncResult.conflicts.length})</Text>
                  {syncResult.conflicts.map((f, i) => (
                    <Text key={i} style={[styles.resultItem, { color: '#c0392b' }]}>{f}</Text>
                  ))}
                </View>
              )}
              {syncResult && syncResult.uploaded.length === 0 && syncResult.downloaded.length === 0 && syncResult.conflicts.length === 0 && (
                <Text style={{ color: theme.mutedColor, textAlign: 'center', paddingVertical: 20 }}>No changes detected.</Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
}

function getThemeBg(css: string): string {
  const match = css.match(/--bg-color\s*:\s*([^;]+);/);
  return match ? match[1].trim() : "#ffffff";
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 8,
  },
  sectionCard: { borderWidth: 1, borderRadius: 10, padding: 14 },
  themeDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    marginRight: 14,
  },
  themeName: { fontSize: 16, fontWeight: "600" },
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
  fieldRowHorizontal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fieldLabel: { fontSize: 12, fontWeight: "600", marginBottom: 4 },
  fieldInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
  },
  langPicker: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
  toolbarBtn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  syncBtn: { paddingVertical: 10, borderRadius: 8, alignItems: "center" },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  translateModalCard: {
    width: 340,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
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
  langModalCard: {
    width: 280,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  langOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  langName: { flex: 1, fontSize: 16 },
  langCode: { fontSize: 13, marginRight: 12 },
  resultCard: { width: 300, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  resultLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 4, marginTop: 4 },
  resultItem: { fontSize: 13, paddingVertical: 3, paddingLeft: 8 },
});
