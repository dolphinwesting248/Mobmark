// src/components/OutlineModal.tsx

import React, { useRef, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Pressable, FlatList, Animated, Easing } from 'react-native';
import { HeadingItem } from '../services/markdown.service';
import { useTheme } from '../hooks/useTheme';

const PANEL_WIDTH = 280;
const ITEM_HEIGHT = 44;

interface Props { visible: boolean; headings: HeadingItem[]; onSelect: (id: string, text: string) => void; onClose: () => void; }

export function OutlineModal({ visible, headings, onSelect, onClose }: Props) {
  const { theme } = useTheme();
  const translateX = useRef(new Animated.Value(PANEL_WIDTH)).current;
  const listRef = useRef<FlatList>(null);
  const scrollYRef = useRef(0);

  useEffect(() => {
    if (visible) {
      Animated.timing(translateX, {
        toValue: 0,
        duration: 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [visible]);

  const restoreScroll = useCallback(() => {
    if (scrollYRef.current > 0) {
      listRef.current?.scrollToOffset({ offset: scrollYRef.current, animated: false });
    }
  }, []);

  const handleScroll = useCallback((e: any) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  const getItemLayout = useCallback(
    (_: any, index: number) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }),
    [],
  );

  const handleClose = () => {
    Animated.timing(translateX, {
      toValue: PANEL_WIDTH,
      duration: 200,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const renderItem = useCallback(
    ({ item }: { item: HeadingItem }) => (
      <TouchableOpacity
        style={[styles.item, { paddingLeft: 16 + (item.level - 1) * 16 }]}
        onPress={() => { onSelect(item.id, item.text); handleClose(); }}
      >
        <Text style={[styles.itemText, { color: item.level <= 2 ? theme.headingColor : theme.textColor }]} numberOfLines={1}>
          {item.text}
        </Text>
      </TouchableOpacity>
    ),
    [onSelect, handleClose],
  );

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <Pressable style={[styles.overlay, { backgroundColor: 'rgba(0,0,0,0.25)' }]} onPress={handleClose} />
      <Animated.View style={[styles.panel, { backgroundColor: theme.bgColor, borderLeftColor: theme.borderColor, transform: [{ translateX }] }]}>
        <View style={[styles.header, { borderBottomColor: theme.borderColor }]}>
          <Text style={[styles.title, { color: theme.headingColor }]}>Outline</Text>
          <TouchableOpacity onPress={handleClose}>
            <Text style={[styles.close, { color: theme.mutedColor }]}>✕</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          ref={listRef}
          data={headings}
          renderItem={renderItem}
          keyExtractor={(_, i) => String(i)}
          style={styles.list}
          onScroll={handleScroll}
          scrollEventThrottle={100}
          getItemLayout={getItemLayout}
          onLayout={restoreScroll}
          windowSize={5}
          removeClippedSubviews
          initialNumToRender={15}
          maxToRenderPerBatch={10}
        />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  panel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: PANEL_WIDTH,
    backgroundColor: '#fcfaf7',
    borderLeftWidth: 1,
    borderLeftColor: '#ddd5ca',
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
  },
  title: { fontSize: 17, fontWeight: '600', color: '#1c1815' },
  close: { fontSize: 20, color: '#999', padding: 4 },
  list: { flex: 1, paddingTop: 8 },
  item: { height: ITEM_HEIGHT, justifyContent: 'center', paddingRight: 20 },
  itemText: { fontSize: 14, color: '#6b625a', lineHeight: 20 },
  itemBold: { fontWeight: '600', color: '#1c1815' },
});
