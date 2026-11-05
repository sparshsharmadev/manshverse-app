import React, { useEffect, useRef } from "react";
import { View, StyleSheet, Animated } from "react-native";
import { STARS, Star } from "../lib/stars";

function SingleStar({ star }: { star: Star }) {
  const anim = useRef(new Animated.Value(star.opacity)).current;

  useEffect(() => {
    let isMounted = true;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: Math.min(star.opacity * 2.2, 0.9),
          duration: star.duration / 2,
          useNativeDriver: true,
        }),
        Animated.timing(anim, {
          toValue: star.opacity,
          duration: star.duration / 2,
          useNativeDriver: true,
        }),
      ])
    );

    const timer = setTimeout(() => {
      if (isMounted) loop.start();
    }, star.delay);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      loop.stop();
    };
  }, [anim, star.duration, star.delay, star.opacity]);

  return (
    <Animated.View
      style={[
        styles.star,
        {
          left: star.left,
          top: star.top,
          width: star.size,
          height: star.size,
          borderRadius: star.size / 2,
          opacity: anim,
        },
      ]}
    />
  );
}

export default function StarsBackground() {
  return (
    <View style={styles.container} pointerEvents="none">
      {STARS.map((star) => (
        <SingleStar key={star.id} star={star} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
    overflow: "hidden",
    zIndex: 0,
  },
  star: {
    position: "absolute",
    backgroundColor: "#ffffff",
  },
});
