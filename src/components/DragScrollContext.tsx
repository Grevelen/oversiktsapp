import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from "react";
import type { ScrollView } from "react-native";

export type ScrollViewHandle = ComponentRef<typeof ScrollView>;

type NativeScrollHandle = ScrollViewHandle & {
  setNativeProps?: (props: { scrollEnabled: boolean }) => void;
};

type DragScrollContextValue = {
  setScrollLocked: (locked: boolean) => void;
  markDragStarted: () => void;
  markDragEnded: () => void;
  isDragBlockingPress: () => boolean;
};

const noop = () => {};

const DragScrollContext = createContext<DragScrollContextValue>({
  setScrollLocked: noop,
  markDragStarted: noop,
  markDragEnded: noop,
  isDragBlockingPress: () => false,
});

export function DragScrollProvider({
  scrollRef,
  onLockChange,
  children,
}: {
  scrollRef: RefObject<ScrollViewHandle | null>;
  onLockChange: (locked: boolean) => void;
  children: ReactNode;
}) {
  const draggingRef = useRef(false);
  const lastDragEndAtRef = useRef(0);

  const setScrollLocked = useCallback(
    (locked: boolean) => {
      const handle = scrollRef.current as NativeScrollHandle | null;
      handle?.setNativeProps?.({ scrollEnabled: !locked });
      onLockChange(locked);
    },
    [scrollRef, onLockChange],
  );

  const markDragStarted = useCallback(() => {
    draggingRef.current = true;
  }, []);

  const markDragEnded = useCallback(() => {
    draggingRef.current = false;
    lastDragEndAtRef.current = Date.now();
  }, []);

  const isDragBlockingPress = useCallback(
    () => draggingRef.current || Date.now() - lastDragEndAtRef.current < 320,
    [],
  );

  const value = useMemo(
    () => ({
      setScrollLocked,
      markDragStarted,
      markDragEnded,
      isDragBlockingPress,
    }),
    [setScrollLocked, markDragStarted, markDragEnded, isDragBlockingPress],
  );

  return (
    <DragScrollContext.Provider value={value}>
      {children}
    </DragScrollContext.Provider>
  );
}

export function useDragScroll() {
  return useContext(DragScrollContext);
}
