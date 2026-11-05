import { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { onAuthStateChanged } from "../src/lib/supabaseAuth";
import BrandMark from "../src/components/BrandMark";
import StarsBackground from "../src/components/StarsBackground";
import { THEME } from "../src/lib/theme";

export default function Index() {
  useEffect(() => {
    const unsub = onAuthStateChanged(null, (user) => {
      if (user) {
        router.replace("/(tabs)/chat");
      } else {
        router.replace("/(auth)/login");
      }
    });
    return unsub;
  }, []);

  return (
    <View style={styles.container}>
      <StarsBackground />
      <BrandMark size={52} />
      <ActivityIndicator color={THEME.colors.accent} size="small" style={styles.spinner} />
      <Text style={styles.title}>MANSHVERSE</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  spinner: {
    marginTop: 8,
  },
  title: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    letterSpacing: 3,
    color: THEME.colors.muted,
    textTransform: "uppercase",
  },
});
