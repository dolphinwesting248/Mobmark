// src/components/OutlineModal.tsx

import React, { useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Pressable,
  FlatList,
  Animated,
} from 'react-native';
import { HeadingItem } from '../services/markdown.service';

const PANEL_WIDTH = 280;
const ITEM_HEIGHT = 44;

interface Props {
  visible: boolean;
  headings: HeadingItem[];
  onSelect: (id: string, text: string) => void;
  onClose: () => void;
}

export function OutlineModal({ visible, headings, onSelect, onClose }: Props) {
  const translateX = useRef(new Animated.Value(PANEL_WIDTH)).current;
  const listRef = useRef<FlatList>(null);
  const scrollYRef = useRef(0);
  const [renderList, setRenderList] = React.useState(false);

  useEffect(() => {
    if (visible) {
      setRenderList(false);
      Animated.timing(translateX, { toValue: 0, duration: 180, useNativeDriver: true }).start();
      // Defer list render until after slide animation (180ms)
      setTimeout(() => {
        setRenderList(true);
        setTimeout(() => {
          if (scrollYRef.current > 0) {
            listRef.current?.scrollToOffset({ offset: scrollYRef.current, animated: false });
          }
        }, 50);
      }, 200);
    } else {
      setRenderList(false);
    }
  }, [visible]);

  const handleScroll = useCallback((e: any) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  const getItemLayout = useCallback(
    (_: any, index: number) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }),
    [],
  );

  const handleClose = () => {
    Animated.timing(translateX, { toValue: PANEL_WIDTH, duration: 150, useNativeDriver: true }).start(() => onClose());
  };

  const renderItem = useCallback(
    ({ item }: { item: HeadingItem }) => (
      <TouchableOpacity
        style={[styles.item, { paddingLeft: 16 + (item.level - 1) * 16 }]}
        onPress={() => { onSelect(item.id, item.text); handleClose(); }}
      >
        <Text style={[styles.itemText, item.level <= 2 && styles.itemBold]} numberOfLines={1}>
          {item.text}
        </Text>
      </TouchableOpacity>
    ),
    [onSelect, handleClose],
  );

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <Pressable style={styles.overlay} onPress={handleClose} />
      <Animated.View style={[styles.panel, { transform: [{ translateX }] }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Outline</Text>
          <TouchableOpacity onPress={handleClose}>
            <Text style={styles.close}>✕</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.list}>
          {renderList && (
            <FlatList
              ref={listRef}
              data={headings}
              renderItem={renderItem}
              keyExtractor={(_, i) => String(i)}
              onScroll={handleScroll}
              scrollEventThrottle={100}
              getItemLayout={getItemLayout}
              windowSize={5}
              removeClippedSubviews
              initialNumToRender={15}
              maxToRenderPerBatch={10}
            />
          )}
        </View>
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
