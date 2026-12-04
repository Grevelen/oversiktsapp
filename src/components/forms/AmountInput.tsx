import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Platform,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  type TextInputSelectionChangeEvent,
} from "react-native";
import { editGroupedDigits } from "../../domain/formatters";

export function AmountInput({
  value,
  onChangeText,
  inputRef,
  onSelectionChange,
  keyboardType = "decimal-pad",
  returnKeyType = Platform.OS === "ios" ? "default" : "done",
  ...rest
}: Omit<TextInputProps, "value" | "onChangeText"> & {
  value: string;
  onChangeText: (formatted: string) => void;
  inputRef?: RefObject<TextInputInstance | null>;
}) {
  const localRef = useRef<TextInputInstance | null>(null);
  const selectionRef = useRef<{ start: number; end: number } | undefined>(
    undefined,
  );
  const pendingCursorRef = useRef<number | null>(null);
  const [cursorTick, setCursorTick] = useState(0);

  const setRef = useCallback(
    (node: TextInputInstance | null) => {
      localRef.current = node;
      if (inputRef) {
        (inputRef as { current: TextInputInstance | null }).current = node;
      }
    },
    [inputRef],
  );

  useLayoutEffect(() => {
    const pos = pendingCursorRef.current;
    if (pos === null) return;
    pendingCursorRef.current = null;
    const clamped = Math.max(0, Math.min(pos, value.length));
    selectionRef.current = { start: clamped, end: clamped };
    localRef.current?.setSelection(clamped, clamped);
  }, [value, cursorTick]);

  const handleChangeText = (nextRaw: string) => {
    const { text, cursor } = editGroupedDigits(
      value,
      nextRaw,
      selectionRef.current,
    );
    if (text !== nextRaw) {
      // Whenever formatting rewrites the native string (including inserting a
      // thousands separator at the end, e.g. "6750" -> "6 750"), explicitly
      // sync the cursor so iOS Fabric does not leave it behind the last digit.
      pendingCursorRef.current = cursor;
      selectionRef.current = { start: cursor, end: cursor };
      if (text === value) {
        setCursorTick((t) => t + 1);
      }
    } else {
      pendingCursorRef.current = null;
      selectionRef.current = { start: cursor, end: cursor };
    }
    onChangeText(text);
  };

  const handleSelectionChange = (e: TextInputSelectionChangeEvent) => {
    const sel = e.nativeEvent.selection;
    if (sel && pendingCursorRef.current === null) {
      selectionRef.current = { start: sel.start, end: sel.end };
    }
    onSelectionChange?.(e);
  };

  return (
    <TextInput
      {...rest}
      ref={setRef}
      value={value}
      onChangeText={handleChangeText}
      onSelectionChange={handleSelectionChange}
      keyboardType={keyboardType}
      returnKeyType={returnKeyType}
    />
  );
}
