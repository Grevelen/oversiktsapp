import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Person, PersonFilter } from "../domain/types";
import {
  isDepartment,
  reorderPeople,
  resolveHorizontalDragIndex,
  type HorizontalRect,
} from "../domain/peopleEngine";
import {
  isAllPersonFilter,
  isFilterBucketSelected,
  togglePersonFilterBucket,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

const LONG_PRESS_MS = 280;
const MOVE_CANCEL_THRESHOLD = 8;

type ChipVariant = "header" | "bar";
type ScrollViewHandle = ComponentRef<typeof ScrollView> & {
  setNativeProps?: (props: { scrollEnabled: boolean }) => void;
};

export function DraggablePeopleChips({
  people,
  value,
  onChange,
  onReorderPeople,
  variant = "header",
}: {
  people: Person[];
  value: PersonFilter;
  onChange: (next: PersonFilter) => void;
  onReorderPeople?: (nextPeople: Person[]) => void;
  variant?: ChipVariant;
}) {
  const { tr } = useI18n();
  const scrollRef = useRef<ScrollViewHandle>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const setNativeScrollEnabled = useCallback((enabled: boolean) => {
    scrollRef.current?.setNativeProps?.({ scrollEnabled: enabled });
  }, []);

  const peopleRef = useRef(people);
  peopleRef.current = people;
  const onReorderRef = useRef(onReorderPeople);
  onReorderRef.current = onReorderPeople;

  const rectsRef = useRef<Record<string, HorizontalRect>>({});
  const shiftAnimsRef = useRef<Record<string, Animated.Value>>({});
  const dragX = useRef(new Animated.Value(0)).current;
  const liftScale = useRef(new Animated.Value(1)).current;

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragActiveIdRef = useRef<string | null>(null);
  const responderGrantedRef = useRef(false);
  const startPageXRef = useRef(0);
  const startPageYRef = useRef(0);
  const fromIndexRef = useRef(-1);
  const targetIndexRef = useRef(-1);
  const suppressPressUntilRef = useRef(0);

  const gap = variant === "header" ? 6 : 8;
  const canReorder = Boolean(onReorderPeople) && people.length > 1;

  const getShiftAnim = useCallback((id: string) => {
    if (!shiftAnimsRef.current[id]) {
      shiftAnimsRef.current[id] = new Animated.Value(0);
    }
    return shiftAnimsRef.current[id];
  }, []);

  const clearTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const resetAllAnims = useCallback(() => {
    dragX.stopAnimation();
    dragX.setValue(0);
    liftScale.stopAnimation();
    liftScale.setValue(1);
    for (const key of Object.keys(shiftAnimsRef.current)) {
      shiftAnimsRef.current[key].stopAnimation();
      shiftAnimsRef.current[key].setValue(0);
    }
  }, [dragX, liftScale]);

  const finishDrag = useCallback(
    (commit: boolean) => {
      clearTimer();
      const activeId = dragActiveIdRef.current;
      const fromIdx = fromIndexRef.current;
      const toIdx = targetIndexRef.current;

      dragActiveIdRef.current = null;
      responderGrantedRef.current = false;
      fromIndexRef.current = -1;
      targetIndexRef.current = -1;

      setNativeScrollEnabled(true);
      setDraggingId(null);

      if (activeId) {
        suppressPressUntilRef.current = Date.now() + 320;
      }

      resetAllAnims();

      if (
        commit &&
        activeId &&
        fromIdx >= 0 &&
        toIdx >= 0 &&
        fromIdx !== toIdx &&
        onReorderRef.current
      ) {
        const nextPeople = reorderPeople(peopleRef.current, fromIdx, toIdx);
        onReorderRef.current(nextPeople);
      }
    },
    [clearTimer, resetAllAnims, setNativeScrollEnabled],
  );

  useEffect(() => {
    return () => {
      clearTimer();
      setNativeScrollEnabled(true);
    };
  }, [clearTimer, setNativeScrollEnabled]);

  const updateSiblingShifts = useCallback(
    (fromIdx: number, nextTarget: number) => {
      const list = peopleRef.current;
      const dragged = list[fromIdx];
      if (!dragged) return;
      const draggedRect = rectsRef.current[dragged.id];
      const shiftDist = (draggedRect?.width ?? 72) + gap;

      for (let i = 0; i < list.length; i += 1) {
        if (i === fromIdx) continue;
        let offset = 0;
        if (fromIdx < nextTarget && i > fromIdx && i <= nextTarget) {
          offset = -shiftDist;
        } else if (fromIdx > nextTarget && i >= nextTarget && i < fromIdx) {
          offset = shiftDist;
        }
        Animated.spring(getShiftAnim(list[i].id), {
          toValue: offset,
          damping: 22,
          stiffness: 320,
          mass: 0.75,
          overshootClamping: true,
          useNativeDriver: true,
        }).start();
      }
    },
    [gap, getShiftAnim],
  );

  const activateDrag = useCallback(
    (personId: string) => {
      const idx = peopleRef.current.findIndex((p) => p.id === personId);
      if (idx < 0 || peopleRef.current.length < 2 || !onReorderRef.current) {
        return;
      }
      dragActiveIdRef.current = personId;
      fromIndexRef.current = idx;
      targetIndexRef.current = idx;
      dragX.setValue(0);
      setNativeScrollEnabled(false);
      setDraggingId(personId);
      Animated.spring(liftScale, {
        toValue: 1.08,
        damping: 18,
        stiffness: 320,
        mass: 0.7,
        useNativeDriver: true,
      }).start();
    },
    [dragX, liftScale, setNativeScrollEnabled],
  );

  const handleDragMove = useCallback(
    (pageX: number) => {
      const activeId = dragActiveIdRef.current;
      const fromIdx = fromIndexRef.current;
      if (!activeId || fromIdx < 0) return;

      const dx = pageX - startPageXRef.current;
      dragX.setValue(dx);

      const list = peopleRef.current;
      const rects: HorizontalRect[] = [];
      for (const p of list) {
        const r = rectsRef.current[p.id];
        if (!r) return;
        rects.push(r);
      }

      const draggedRect = rects[fromIdx];
      const dragCenterX = draggedRect.x + draggedRect.width / 2 + dx;
      const nextTarget = resolveHorizontalDragIndex(rects, fromIdx, dragCenterX);
      if (nextTarget !== targetIndexRef.current) {
        targetIndexRef.current = nextTarget;
        updateSiblingShifts(fromIdx, nextTarget);
      }
    },
    [dragX, updateSiblingShifts],
  );

  const chipStyle =
    variant === "header" ? S.headerQuickChip : S.personFilterChip;
  const chipOnStyle =
    variant === "header" ? S.headerQuickChipOn : S.personFilterChipOn;
  const textStyle =
    variant === "header" ? S.headerQuickChipText : S.personFilterText;
  const textOnStyle =
    variant === "header" ? S.headerQuickChipTextOn : S.personFilterTextOn;
  const dotStyle = variant === "header" ? S.headerScopeDot : S.personDot;
  const iconSize = variant === "header" ? 11 : 12;

  const allSelected = isAllPersonFilter(value);
  const sharedSelected = isFilterBucketSelected(value, "shared");

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      scrollEnabled={draggingId === null}
      style={variant === "header" ? styles.headerScroll : styles.barScroll}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        variant === "header" ? S.headerPeopleScroll : S.personFilterRow,
        styles.scrollContentPad,
      ]}
    >
      <Pressable
        onPress={() => {
          if (Date.now() < suppressPressUntilRef.current) return;
          onChange("all");
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: allSelected }}
        style={({ pressed }) => [
          chipStyle,
          allSelected && chipOnStyle,
          pressed && S.pressedSubtle,
        ]}
      >
        <Text style={[textStyle, allSelected && textOnStyle]}>
          {tr("Alle", "All")}
        </Text>
      </Pressable>

      <Pressable
        onPress={() => {
          if (Date.now() < suppressPressUntilRef.current) return;
          onChange(togglePersonFilterBucket(value, "shared"));
        }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: sharedSelected }}
        style={({ pressed }) => [
          chipStyle,
          sharedSelected && chipOnStyle,
          pressed && S.pressedSubtle,
        ]}
      >
        <Ionicons
          name="layers-outline"
          size={iconSize}
          color={sharedSelected ? C.white : C.sub}
        />
        <Text style={[textStyle, sharedSelected && textOnStyle]}>
          {tr("Felles", "Shared")}
        </Text>
      </Pressable>

      <View style={[styles.peopleRow, { gap }]}>
        {people.map((person) => {
          const active = isFilterBucketSelected(value, person.id);
          const isDragging = draggingId === person.id;
          const shiftAnim = getShiftAnim(person.id);

          return (
            <DraggablePersonChip
              key={person.id}
              person={person}
              active={active}
              isDragging={isDragging}
              canReorder={canReorder}
              chipStyle={chipStyle}
              chipOnStyle={chipOnStyle}
              textStyle={textStyle}
              textOnStyle={textOnStyle}
              dotStyle={dotStyle}
              iconSize={iconSize}
              dragX={dragX}
              liftScale={liftScale}
              shiftAnim={shiftAnim}
              onLayoutRect={(rect) => {
                rectsRef.current[person.id] = rect;
              }}
              onPress={() => {
                if (
                  dragActiveIdRef.current ||
                  Date.now() < suppressPressUntilRef.current
                ) {
                  return;
                }
                onChange(togglePersonFilterBucket(value, person.id));
              }}
              onTouchBegin={(pageX, pageY) => {
                if (!canReorder) return;
                clearTimer();
                startPageXRef.current = pageX;
                startPageYRef.current = pageY;
                longPressTimerRef.current = setTimeout(() => {
                  longPressTimerRef.current = null;
                  activateDrag(person.id);
                }, LONG_PRESS_MS);
              }}
              onPreDragMove={(pageX, pageY) => {
                if (dragActiveIdRef.current === person.id) return true;
                const dist = Math.hypot(
                  pageX - startPageXRef.current,
                  pageY - startPageYRef.current,
                );
                if (dist > MOVE_CANCEL_THRESHOLD) {
                  clearTimer();
                }
                return false;
              }}
              onResponderGrant={() => {
                responderGrantedRef.current = true;
              }}
              onDragMove={handleDragMove}
              onDragRelease={() => finishDrag(true)}
              onDragTerminate={() => finishDrag(false)}
              onTouchFinish={() => {
                clearTimer();
                if (
                  dragActiveIdRef.current === person.id &&
                  !responderGrantedRef.current
                ) {
                  finishDrag(false);
                }
              }}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}

function DraggablePersonChip({
  person,
  active,
  isDragging,
  canReorder,
  chipStyle,
  chipOnStyle,
  textStyle,
  textOnStyle,
  dotStyle,
  iconSize,
  dragX,
  liftScale,
  shiftAnim,
  onLayoutRect,
  onPress,
  onTouchBegin,
  onPreDragMove,
  onResponderGrant,
  onDragMove,
  onDragRelease,
  onDragTerminate,
  onTouchFinish,
}: {
  person: Person;
  active: boolean;
  isDragging: boolean;
  canReorder: boolean;
  chipStyle: object;
  chipOnStyle: object;
  textStyle: object;
  textOnStyle: object;
  dotStyle: object;
  iconSize: number;
  dragX: Animated.Value;
  liftScale: Animated.Value;
  shiftAnim: Animated.Value;
  onLayoutRect: (rect: HorizontalRect) => void;
  onPress: () => void;
  onTouchBegin: (pageX: number, pageY: number) => void;
  onPreDragMove: (pageX: number, pageY: number) => boolean;
  onResponderGrant: () => void;
  onDragMove: (pageX: number) => void;
  onDragRelease: () => void;
  onDragTerminate: () => void;
  onTouchFinish: () => void;
}) {
  const callbacksRef = useRef({
    onTouchBegin,
    onPreDragMove,
    onResponderGrant,
    onDragMove,
    onDragRelease,
    onDragTerminate,
    onTouchFinish,
  });
  callbacksRef.current = {
    onTouchBegin,
    onPreDragMove,
    onResponderGrant,
    onDragMove,
    onDragRelease,
    onDragTerminate,
    onTouchFinish,
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: (evt) => {
          callbacksRef.current.onTouchBegin(
            evt.nativeEvent.pageX,
            evt.nativeEvent.pageY,
          );
          return false;
        },
        onMoveShouldSetPanResponderCapture: (evt) =>
          callbacksRef.current.onPreDragMove(
            evt.nativeEvent.pageX,
            evt.nativeEvent.pageY,
          ),
        onPanResponderGrant: () => {
          callbacksRef.current.onResponderGrant();
        },
        onPanResponderMove: (evt) => {
          callbacksRef.current.onDragMove(evt.nativeEvent.pageX);
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: () => {
          callbacksRef.current.onDragRelease();
        },
        onPanResponderTerminate: () => {
          callbacksRef.current.onDragTerminate();
        },
      }),
    [],
  );

  const dept = isDepartment(person);

  return (
    <Animated.View
      onLayout={(e) => {
        const { x, width } = e.nativeEvent.layout;
        onLayoutRect({ x, width });
      }}
      onTouchEnd={() => callbacksRef.current.onTouchFinish()}
      onTouchCancel={() => callbacksRef.current.onTouchFinish()}
      {...(canReorder ? pan.panHandlers : {})}
      style={[
        isDragging ? styles.liftedWrap : styles.restingWrap,
        {
          transform: isDragging
            ? [{ translateX: dragX }, { scale: liftScale }]
            : [{ translateX: shiftAnim }],
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          chipStyle,
          active && chipOnStyle,
          isDragging && styles.chipDragging,
          pressed && !isDragging && S.pressedSubtle,
        ]}
      >
        {dept ? (
          <Ionicons
            name="briefcase-outline"
            size={iconSize}
            color={active ? C.white : person.color}
          />
        ) : (
          <View
            style={[
              dotStyle,
              { backgroundColor: person.color },
              active && S.personDotActive,
            ]}
          />
        )}
        <Text numberOfLines={1} style={[textStyle, active && textOnStyle]}>
          {person.name}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  headerScroll: {
    flex: 1,
    marginVertical: -5,
  },
  barScroll: {
    marginVertical: -5,
  },
  scrollContentPad: {
    paddingVertical: 5,
  },
  peopleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  restingWrap: {
    zIndex: 1,
  },
  liftedWrap: {
    zIndex: 100,
    elevation: 10,
  },
  chipDragging: {
    borderColor: C.green,
    shadowColor: C.ink,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
});
