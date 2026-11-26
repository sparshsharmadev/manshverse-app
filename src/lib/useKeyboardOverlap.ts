import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import { Dimensions, Keyboard, Platform, type ScaledSize, type View } from "react-native";

export type MeasurableViewRef = ComponentRef<typeof View>;

/**
 * Computes uncompensated keyboard height on Android by comparing current
 * window height against the pre-keyboard baseline window height.
 * Handles edge-to-edge / Expo Go (window doesn't resize -> full keyboard height)
 * and adjustResize builds (window shrinks -> 0 extra padding).
 */
export function useKeyboardOverlap(_containerRef?: React.RefObject<MeasurableViewRef | null>) {
  const [keyboardPad, setKeyboardPad] = useState(0);
  const baseWindowHeightRef = useRef(Dimensions.get("window").height);
  const kbOpenRef = useRef(false);

  const recalc = useCallback(() => {
    if (Platform.OS !== "android" || !kbOpenRef.current) return;
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return;

    const dimSub = Dimensions.addEventListener("change", ({ window }: { window: ScaledSize }) => {
      if (!kbOpenRef.current) {
        baseWindowHeightRef.current = window.height;
      }
    });

    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      kbOpenRef.current = true;
      const kbHeight = e.endCoordinates?.height || 0;
      const currentWindowHeight = Dimensions.get("window").height;
      const osShrunk = Math.max(0, baseWindowHeightRef.current - currentWindowHeight);
      const uncompensated = Math.max(0, Math.round(kbHeight - osShrunk));
      setKeyboardPad(uncompensated);
    });

    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      kbOpenRef.current = false;
      baseWindowHeightRef.current = Dimensions.get("window").height;
      setKeyboardPad(0);
    });

    return () => {
      dimSub.remove();
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return { keyboardPad, onContainerLayout: recalc };
}
