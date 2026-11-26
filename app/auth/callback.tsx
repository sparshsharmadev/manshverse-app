import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { supabase } from "../../src/lib/supabase";
import BrandMark from "../../src/components/BrandMark";
import { THEME } from "../../src/lib/theme";

export default function OAuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; error_description?: string }>();
  const url = Linking.useURL();
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;

    const completeAuth = async () => {
      try {
        const parsed = url ? Linking.parse(url) : null;
        const code =
          typeof params.code === "string"
            ? params.code
            : typeof parsed?.queryParams?.code === "string"
              ? parsed.queryParams.code
              : null;

        const errDesc =
          typeof params.error_description === "string"
            ? params.error_description
            : typeof parsed?.queryParams?.error_description === "string"
              ? parsed.queryParams.error_description
              : null;

        if (errDesc) throw new Error(errDesc);

        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          const userId = data.session?.user?.id;
          const { data: profile } = userId
            ? await supabase.from("profiles").select("data").eq("id", userId).maybeSingle()
            : { data: null };
          if (active) {
            router.replace(profile?.data?.onboardingCompleted === false ? "/(auth)/onboarding" : "/(tabs)/chat");
          }
          return;
        }

        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData.session) {
          if (active) router.replace("/(tabs)/chat");
          return;
        }

        if (active) setErrorMsg("Sign-in session could not be verified.");
      } catch (err: any) {
        if (active) setErrorMsg(err?.message || "Could not complete sign-in.");
      }
    };

    completeAuth();
    return () => {
      active = false;
    };
  }, [params.code, params.error_description, url]);

  return (
    <View style={styles.container}>
      <BrandMark size={40} />
      {errorMsg ? (
        <>
          <Text style={styles.title}>Sign-in interrupted</Text>
          <Text style={styles.subtitle}>{errorMsg}</Text>
          <TouchableOpacity style={styles.btn} onPress={() => router.replace("/(auth)/login")}>
            <Text style={styles.btnText}>Back to Sign In</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <ActivityIndicator color={THEME.colors.accent} size="small" />
          <Text style={styles.subtitle}>Completing sign-in…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },
  title: {
    fontFamily: THEME.fonts.bold,
    fontSize: 18,
    color: THEME.colors.ink,
  },
  subtitle: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: THEME.colors.muted,
    textAlign: "center",
  },
  btn: {
    marginTop: 8,
    backgroundColor: THEME.colors.accent,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: THEME.radii.sm,
  },
  btnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#ffffff",
  },
});
