import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  insertionSlotToTargetIndex,
  reorderOrderKeys,
  resolveVerticalDragTarget,
  type DragEntryMeta,
  type VerticalDragTarget,
  type VerticalRect,
} from "../domain/groupingEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { useDragScroll } from "./DragScrollContext";

const LONG_PRESS_MS = 300;
const MOVE_CANCEL_THRESHOLD = 8;

type LocalItemRect = {
  sectionId: string;
  y: number;
  height: number;
};

export type DraggableEntriesController = {
  enabled: boolean;
  draggingKey: string | null;
  mergeTargetKey: string | null;
  insertSlotIndex: number | null;
  dragY: Animated.Value;
  liftScale: Animated.Value;
  registerSectionOffset: (sectionId: string, y: number) => void;
  registerItemRect: (
    key: string,
    sectionId: string,
    y: number,
    height: number,
  ) => void;
  isSectionDragging: (keysInSection: string[]) => boolean;
  shouldShowTopLine: (visualIndex: number) => boolean;
  shouldShowBottomLine: (visualIndex: number) => boolean;
  onItemTouchBegin: (key: string, pageX: number, pageY: number) => void;
  onItemPreDragMove: (key: string, pageX: number, pageY: number) => boolean;
  onItemResponderGrant: (key: string) => void;
  onItemDragMove: (key: string, pageY: number) => void;
  onItemDragRelease: (key: string) => void;
  onItemDragTerminate: (key: string) => void;
  onItemTouchFinish: (key: string) => void;
};

export function useDraggableEntries({
  entries,
  enabled = true,
  onReorder,
  onMerge,
}: {
  entries: DragEntryMeta[];
  enabled?: boolean;
  onReorder: (nextOrderKeys: string[]) => void;
  onMerge: (source: DragEntryMeta, target: DragEntryMeta) => void;
}): DraggableEntriesController {
  const { setScrollLocked, markDragStarted, markDragEnded } = useDragScroll();

  const canDrag = enabled && entries.length > 1;
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [mergeTargetKey, setMergeTargetKey] = useState<string | null>(null);
  const [insertSlotIndex, setInsertSlotIndex] = useState<number | null>(null);

  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const canDragRef = useRef(canDrag);
  canDragRef.current = canDrag;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const onMergeRef = useRef(onMerge);
  onMergeRef.current = onMerge;

  const sectionOffsetsRef = useRef<Record<string, number>>({});
  const itemLocalRectsRef = useRef<Record<string, LocalItemRect>>({});

  const dragY = useRef(new Animated.Value(0)).current;
  const liftScale = useRef(new Animated.Value(1)).current;

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const responderGrantedRef = useRef(false);
  const startPageXRef = useRef(0);
  const startPageYRef = useRef(0);
  const currentTargetRef = useRef<VerticalDragTarget>({ kind: "none" });

  const clearTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const getOrderedRects = useCallback((): VerticalRect[] => {
    const out: VerticalRect[] = [];
    for (const entry of entriesRef.current) {
      const local = itemLocalRectsRef.current[entry.key];
      if (!local) continue;
      const sectionOffset =
        local.sectionId === "root"
          ? 0
          : (sectionOffsetsRef.current[local.sectionId] ?? 0);
      out.push({
        key: entry.key,
        y: sectionOffset + local.y,
        height: local.height,
      });
    }
    return out;
  }, []);

  const finishDrag = useCallback(
    (commit: boolean) => {
      clearTimer();
      const draggedKey = activeKeyRef.current;
      const target = currentTargetRef.current;

      activeKeyRef.current = null;
      responderGrantedRef.current = false;
      currentTargetRef.current = { kind: "none" };

      dragY.stopAnimation();
      dragY.setValue(0);
      liftScale.stopAnimation();
      liftScale.setValue(1);

      setDraggingKey(null);
      setMergeTargetKey(null);
      setInsertSlotIndex(null);

      if (draggedKey) {
        setScrollLocked(false);
        markDragEnded();
      }

      if (!commit || !draggedKey) return;

      const list = entriesRef.current;
      const fromIndex = list.findIndex((e) => e.key === draggedKey);
      if (fromIndex < 0) return;

      if (target.kind === "merge") {
        const source = list[fromIndex];
        const targetEntry = list.find((e) => e.key === target.targetKey);
        if (source && targetEntry && source.key !== targetEntry.key) {
          onMergeRef.current(source, targetEntry);
        }
        return;
      }

      if (target.kind === "reorder") {
        const destIndex = insertionSlotToTargetIndex(
          fromIndex,
          target.insertIndex,
          list.length,
        );
        if (destIndex !== fromIndex) {
          const nextOrder = reorderOrderKeys(
            list.map((e) => e.key),
            fromIndex,
            destIndex,
          );
          onReorderRef.current(nextOrder);
        }
      }
    },
    [clearTimer, dragY, liftScale, markDragEnded, setScrollLocked],
  );

  useEffect(() => {
    return () => {
      clearTimer();
      if (activeKeyRef.current) {
        setScrollLocked(false);
        markDragEnded();
      }
    };
  }, [clearTimer, markDragEnded, setScrollLocked]);

  const activateDrag = useCallback(
    (key: string) => {
      if (!canDragRef.current) return;
      if (!entriesRef.current.some((e) => e.key === key)) return;
      activeKeyRef.current = key;
      currentTargetRef.current = { kind: "none" };
      dragY.setValue(0);
      markDragStarted();
      setScrollLocked(true);
      setDraggingKey(key);
      setMergeTargetKey(null);
      setInsertSlotIndex(null);
      Animated.spring(liftScale, {
        toValue: 1.03,
        damping: 18,
        stiffness: 320,
        mass: 0.7,
        useNativeDriver: true,
      }).start();
    },
    [dragY, liftScale, markDragStarted, setScrollLocked],
  );

  const registerSectionOffset = useCallback((sectionId: string, y: number) => {
    sectionOffsetsRef.current[sectionId] = y;
  }, []);

  const registerItemRect = useCallback(
    (key: string, sectionId: string, y: number, height: number) => {
      itemLocalRectsRef.current[key] = { sectionId, y, height };
    },
    [],
  );

  const onItemTouchBegin = useCallback(
    (key: string, pageX: number, pageY: number) => {
      if (!canDragRef.current) return;
      clearTimer();
      startPageXRef.current = pageX;
      startPageYRef.current = pageY;
      longPressTimerRef.current = setTimeout(() => {
        longPressTimerRef.current = null;
        activateDrag(key);
      }, LONG_PRESS_MS);
    },
    [activateDrag, clearTimer],
  );

  const onItemPreDragMove = useCallback(
    (key: string, pageX: number, pageY: number) => {
      if (activeKeyRef.current === key) return true;
      const dist = Math.hypot(
        pageX - startPageXRef.current,
        pageY - startPageYRef.current,
      );
      if (dist > MOVE_CANCEL_THRESHOLD) {
        clearTimer();
      }
      return false;
    },
    [clearTimer],
  );

  const onItemResponderGrant = useCallback((key: string) => {
    if (activeKeyRef.current === key) {
      responderGrantedRef.current = true;
    }
  }, []);

  const onItemDragMove = useCallback(
    (key: string, pageY: number) => {
      if (activeKeyRef.current !== key) return;
      const dy = pageY - startPageYRef.current;
      dragY.setValue(dy);

      const rects = getOrderedRects();
      const draggedRect = rects.find((r) => r.key === key);
      if (!draggedRect) return;

      const dragCenterY = draggedRect.y + draggedRect.height / 2 + dy;
      const nextTarget = resolveVerticalDragTarget(rects, key, dragCenterY);
      const prev = currentTargetRef.current;

      const changed =
        prev.kind !== nextTarget.kind ||
        (prev.kind === "merge" &&
          nextTarget.kind === "merge" &&
          prev.targetKey !== nextTarget.targetKey) ||
        (prev.kind === "reorder" &&
          nextTarget.kind === "reorder" &&
          prev.insertIndex !== nextTarget.insertIndex);

      if (changed) {
        currentTargetRef.current = nextTarget;
        if (nextTarget.kind === "merge") {
          setMergeTargetKey(nextTarget.targetKey);
          setInsertSlotIndex(null);
        } else if (nextTarget.kind === "reorder") {
          setMergeTargetKey(null);
          setInsertSlotIndex(nextTarget.insertIndex);
        } else {
          setMergeTargetKey(null);
          setInsertSlotIndex(null);
        }
      }
    },
    [dragY, getOrderedRects],
  );

  const onItemDragRelease = useCallback(
    (key: string) => {
      if (activeKeyRef.current === key) {
        finishDrag(true);
      }
    },
    [finishDrag],
  );

  const onItemDragTerminate = useCallback(
    (key: string) => {
      if (activeKeyRef.current === key) {
        finishDrag(false);
      }
    },
    [finishDrag],
  );

  const onItemTouchFinish = useCallback(
    (key: string) => {
      clearTimer();
      if (activeKeyRef.current === key && !responderGrantedRef.current) {
        finishDrag(false);
      }
    },
    [clearTimer, finishDrag],
  );

  const isSectionDragging = useCallback(
    (keysInSection: string[]) =>
      draggingKey !== null && keysInSection.includes(draggingKey),
    [draggingKey],
  );

  const totalCount = entries.length;
  const shouldShowTopLine = useCallback(
    (visualIndex: number) =>
      insertSlotIndex !== null && insertSlotIndex === visualIndex,
    [insertSlotIndex],
  );
  const shouldShowBottomLine = useCallback(
    (visualIndex: number) =>
      insertSlotIndex !== null &&
      visualIndex === totalCount - 1 &&
      insertSlotIndex === totalCount,
    [insertSlotIndex, totalCount],
  );

  return {
    enabled: canDrag,
    draggingKey,
    mergeTargetKey,
    insertSlotIndex,
    dragY,
    liftScale,
    registerSectionOffset,
    registerItemRect,
    isSectionDragging,
    shouldShowTopLine,
    shouldShowBottomLine,
    onItemTouchBegin,
    onItemPreDragMove,
    onItemResponderGrant,
    onItemDragMove,
    onItemDragRelease,
    onItemDragTerminate,
    onItemTouchFinish,
  };
}

export function DraggableEntryItem({
  entryKey,
  visualIndex,
  sectionId = "root",
  mergeHintLabel,
  controller,
  children,
}: {
  entryKey: string;
  visualIndex: number;
  sectionId?: string;
  mergeHintLabel?: string;
  controller: DraggableEntriesController;
  children: ReactNode;
}) {
  const { tr } = useI18n();
  const isDragging = controller.draggingKey === entryKey;
  const isMergeTarget = controller.mergeTargetKey === entryKey;
  const showTopLine = controller.shouldShowTopLine(visualIndex);
  const showBottomLine = controller.shouldShowBottomLine(visualIndex);

  const keyRef = useRef(entryKey);
  keyRef.current = entryKey;
  const ctrlRef = useRef(controller);
  ctrlRef.current = controller;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: (evt) => {
          ctrlRef.current.onItemTouchBegin(
            keyRef.current,
            evt.nativeEvent.pageX,
            evt.nativeEvent.pageY,
          );
          return false;
        },
        onMoveShouldSetPanResponderCapture: (evt) =>
          ctrlRef.current.onItemPreDragMove(
            keyRef.current,
            evt.nativeEvent.pageX,
            evt.nativeEvent.pageY,
          ),
        onPanResponderGrant: () => {
          ctrlRef.current.onItemResponderGrant(keyRef.current);
        },
        onPanResponderMove: (evt) => {
          ctrlRef.current.onItemDragMove(keyRef.current, evt.nativeEvent.pageY);
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: () => {
          ctrlRef.current.onItemDragRelease(keyRef.current);
        },
        onPanResponderTerminate: () => {
          ctrlRef.current.onItemDragTerminate(keyRef.current);
        },
      }),
    [],
  );

  return (
    <Animated.View
      onLayout={(e) => {
        const { y, height } = e.nativeEvent.layout;
        controller.registerItemRect(entryKey, sectionId, y, height);
      }}
      onTouchEnd={() => ctrlRef.current.onItemTouchFinish(keyRef.current)}
      onTouchCancel={() => ctrlRef.current.onItemTouchFinish(keyRef.current)}
      {...(controller.enabled ? pan.panHandlers : {})}
      style={[
        styles.itemWrap,
        isDragging && styles.itemDragging,
        isMergeTarget && styles.itemMergeTarget,
        isDragging
          ? {
              transform: [
                { translateY: controller.dragY },
                { scale: controller.liftScale },
              ],
            }
          : isMergeTarget
            ? { transform: [{ scale: 1.015 }] }
            : undefined,
      ]}
    >
      {showTopLine ? <DropInsertionLine position="top" /> : null}
      {children}
      {isMergeTarget ? (
        <View pointerEvents="none" style={styles.mergeOverlay}>
          <View style={styles.mergeBadge}>
            <Ionicons name="link-outline" size={13} color={C.white} />
            <Text style={styles.mergeBadgeText} numberOfLines={1}>
              {mergeHintLabel || tr("Knytt sammen", "Link together")}
            </Text>
          </View>
        </View>
      ) : null}
      {showBottomLine ? <DropInsertionLine position="bottom" /> : null}
    </Animated.View>
  );
}

function DropInsertionLine({ position }: { position: "top" | "bottom" }) {
  return (
    <View
      pointerEvents="none"
      style={[
        styles.insertLineWrap,
        position === "top" ? styles.insertLineTop : styles.insertLineBottom,
      ]}
    >
      <View style={styles.insertDot} />
      <View style={styles.insertBar} />
    </View>
  );
}

const styles = StyleSheet.create({
  itemWrap: {
    position: "relative",
    zIndex: 1,
  },
  itemDragging: {
    zIndex: 120,
    elevation: 14,
    opacity: 0.96,
    shadowColor: C.ink,
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  itemMergeTarget: {
    zIndex: 40,
  },
  mergeOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 9,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: C.green,
    backgroundColor: "rgba(12, 98, 78, 0.1)",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  mergeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: C.green,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: -11,
    maxWidth: "85%",
    shadowColor: C.ink,
    shadowOpacity: 0.16,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  mergeBadgeText: {
    color: C.white,
    fontSize: 11,
    fontWeight: "800",
  },
  insertLineWrap: {
    position: "absolute",
    left: 4,
    right: 4,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 80,
  },
  insertLineTop: {
    top: -6,
  },
  insertLineBottom: {
    bottom: 2,
  },
  insertDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: C.green,
    marginRight: -2,
  },
  insertBar: {
    flex: 1,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: C.green,
  },
});
