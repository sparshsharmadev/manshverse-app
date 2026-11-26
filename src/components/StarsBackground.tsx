import React, { useEffect, useState } from "react";
import { View, StyleSheet, Animated } from "react-native";
import { STARS, Star } from "../lib/stars";

const SingleStar = React.memo(function SingleStar({ star }: { star: Star }) {
  const [anim] = useState(() => new Animated.Value(star.opacity));

  useEffect(() => {
    let isMounted = true;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: Math.min(star.opacity * 2.1, 0.85),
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
});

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
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "transparent",
    overflow: "hidden",
    zIndex: 0,
  },
  star: {
    position: "absolute",
    backgroundColor: "#ffffff",
  },
});
