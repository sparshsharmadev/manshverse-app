import React, { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { oauthErrorMessage } from "../lib/supabaseAuth";
import { THEME } from "../lib/theme";

WebBrowser.maybeCompleteAuthSession();

type Provider = "google" | "github";

export default function OAuthButtons({ onError, signupIntent = false }: { onError: (message: string) => void; signupIntent?: boolean }) {
  const [activeProvider, setActiveProvider] = useState<Provider | null>(null);

  const continueWith = async (provider: Provider) => {
    if (activeProvider) return;
    setActiveProvider(provider);
    onError("");

    try {
      const redirectTo = Linking.createURL("auth/callback");
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error || !data.url) throw error || new Error("The sign-in page could not be opened.");

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === "success" && result.url) {
        const callback = Linking.parse(result.url);
        const code = typeof callback.queryParams?.code === "string" ? callback.queryParams.code : null;
        if (!code) throw new Error("The sign-in return did not include an authorization code.");
        const { data: sessionData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
        const userId = sessionData.session?.user.id;
        const { data: profile } = userId
          ? await supabase.from("profiles").select("data").eq("id", userId).maybeSingle()
          : { data: null };
        router.replace(signupIntent || profile?.data?.onboardingCompleted === false ? "/(auth)/onboarding" : "/(tabs)/chat");
      }
    } catch (error: any) {
      onError(oauthErrorMessage(provider, error));
    } finally {
      setActiveProvider(null);
    }
  };

  return (
    <View style={styles.wrap}>
      <TouchableOpacity style={styles.button} onPress={() => continueWith("google")} disabled={Boolean(activeProvider)} accessibilityRole="button" accessibilityLabel="Continue with Google">
        {activeProvider === "google" ? <ActivityIndicator color={THEME.colors.ink} size="small" /> : <Ionicons name="logo-google" size={16} color={THEME.colors.ink} />}
        <Text style={styles.buttonText}>Continue with Google</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.button} onPress={() => continueWith("github")} disabled={Boolean(activeProvider)} accessibilityRole="button" accessibilityLabel="Continue with GitHub">
        {activeProvider === "github" ? <ActivityIndicator color={THEME.colors.ink} size="small" /> : <Ionicons name="logo-github" size={16} color={THEME.colors.ink} />}
        <Text style={styles.buttonText}>Continue with GitHub</Text>
      </TouchableOpacity>
      <View style={styles.divider}><View style={styles.rule} /><Text style={styles.or}>OR WITH EMAIL</Text><View style={styles.rule} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 9, marginBottom: 21 },
  button: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderWidth: 1, borderColor: THEME.colors.border, backgroundColor: THEME.colors.surface, borderRadius: 1 },
  buttonText: { color: THEME.colors.ink, fontFamily: THEME.fonts.semiBold, fontSize: 12.5 },
  divider: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 9 },
  rule: { flex: 1, height: 1, backgroundColor: THEME.colors.border },
  or: { color: THEME.colors.quiet, fontFamily: "monospace", fontSize: 8, letterSpacing: 0.8 },
});
