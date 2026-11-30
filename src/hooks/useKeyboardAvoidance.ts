import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  Keyboard,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";

type MeasurableTarget = {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

export function useKeyboardVisible(active = true) {
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (!active) {
      setKeyboardVisible(false);
      setKeyboardHeight(0);
      return;
    }

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardVisible(true);
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [active]);

  return { keyboardVisible, keyboardHeight };
}

export function useFormAutoScroll(
  scrollRef: RefObject<ScrollViewInstance | null>,
  active = true,
) {
  const scrollOffsetYRef = useRef(0);
  const focusedTargetRef = useRef<MeasurableTarget | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const measureAndScroll = useCallback(
    (target: MeasurableTarget | null) => {
      if (!activeRef.current) return;
      const scrollNode = scrollRef.current;
      if (!scrollNode || !target) return;
      if (
        typeof scrollNode.measureInWindow !== "function" ||
        typeof target.measureInWindow !== "function"
      ) {
        return;
      }

      try {
        scrollNode.measureInWindow((_sx, sy, _sw, sh) => {
          if (!activeRef.current || sh <= 0) return;
          if (focusedTargetRef.current !== target) return;
          try {
            target.measureInWindow?.((_ix, iy, _iw, ih) => {
              if (!activeRef.current || !scrollRef.current) return;
              if (ih <= 0 && iy === 0) return;
              const visibleBottom = sy + sh - 24;
              const visibleTop = sy + 16;
              try {
                if (iy + ih > visibleBottom) {
                  const delta = iy + ih - visibleBottom;
                  scrollRef.current.scrollTo({
                    y: Math.max(0, scrollOffsetYRef.current + delta),
                    animated: true,
                  });
                } else if (iy < visibleTop) {
                  const delta = visibleTop - iy;
                  scrollRef.current.scrollTo({
                    y: Math.max(0, scrollOffsetYRef.current - delta),
                    animated: true,
                  });
                }
              } catch {
                // Ignore scrollTo errors if ScrollView unmounted mid-measure.
              }
            });
          } catch {
            focusedTargetRef.current = null;
          }
        });
      } catch {
        focusedTargetRef.current = null;
      }
    },
    [scrollRef],
  );

  const scheduleMeasure = useCallback(
    (delayMs = 110) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        measureAndScroll(focusedTargetRef.current);
      }, delayMs);
    },
    [measureAndScroll],
  );

  useEffect(() => {
    if (!active) {
      focusedTargetRef.current = null;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (scrollEndTimerRef.current) {
        clearTimeout(scrollEndTimerRef.current);
        scrollEndTimerRef.current = null;
      }
      return;
    }

    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      scheduleMeasure(40);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      focusedTargetRef.current = null;
    });

    return () => {
      focusedTargetRef.current = null;
      showSub.remove();
      hideSub.remove();
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (scrollEndTimerRef.current) {
        clearTimeout(scrollEndTimerRef.current);
        scrollEndTimerRef.current = null;
      }
    };
  }, [active, scheduleMeasure]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffsetYRef.current = e.nativeEvent.contentOffset.y;
    },
    [],
  );

  const onInputFocus = useCallback(
    (e: NativeSyntheticEvent<unknown>) => {
      const candidate = (e.currentTarget ?? e.target) as unknown;
      if (
        candidate &&
        typeof candidate === "object" &&
        typeof (candidate as MeasurableTarget).measureInWindow === "function"
      ) {
        focusedTargetRef.current = candidate as MeasurableTarget;
        scheduleMeasure(120);
      }
    },
    [scheduleMeasure],
  );

  const onTargetFocus = useCallback(
    (target: unknown) => {
      if (
        target &&
        typeof target === "object" &&
        typeof (target as MeasurableTarget).measureInWindow === "function"
      ) {
        focusedTargetRef.current = target as MeasurableTarget;
        scheduleMeasure(100);
      }
    },
    [scheduleMeasure],
  );

  const recenterFocusedInput = useCallback(() => {
    if (focusedTargetRef.current) {
      scheduleMeasure(90);
    }
  }, [scheduleMeasure]);

  const scrollToEnd = useCallback(
    (delayMs = 80) => {
      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
      scrollEndTimerRef.current = setTimeout(() => {
        scrollEndTimerRef.current = null;
        if (!activeRef.current) return;
        try {
          scrollRef.current?.scrollToEnd({ animated: true });
        } catch {
          // Ignore if unmounted.
        }
      }, delayMs);
    },
    [scrollRef],
  );

  return {
    handleScroll,
    onInputFocus,
    onTargetFocus,
    recenterFocusedInput,
    scrollToEnd,
  };
}
