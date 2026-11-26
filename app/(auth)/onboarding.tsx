import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../src/lib/supabase";
import BrandMark from "../../src/components/BrandMark";
import StarsBackground from "../../src/components/StarsBackground";
import KeyboardSafeContainer from "../../src/components/KeyboardSafeContainer";
import { THEME } from "../../src/lib/theme";

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSave = async (skip: boolean) => {
    setError("");
    setLoading(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setLoading(false);
        router.replace("/(auth)/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("data")
        .eq("id", user.id)
        .maybeSingle();

      const { error: saveError } = await supabase.from("profiles").upsert(
        {
          id: user.id,
          data: {
            ...(profile?.data || {}),
            ...(skip ? {} : { phone: phone.trim() }),
            onboardingCompleted: true,
            updatedAt: new Date().toISOString(),
          },
        },
        { onConflict: "id" }
      );

      setLoading(false);
      if (saveError) {
        setError("Couldn't save your details. Try again.");
        return;
      }

      router.replace("/(tabs)/chat");
    } catch {
      setLoading(false);
      setError("Couldn't save your details. Try again.");
    }
  };

  return (
    <KeyboardSafeContainer style={styles.container}>
      <StarsBackground />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 16, 24),
            paddingBottom: Math.max(insets.bottom + 24, 24),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandRow}>
          <BrandMark size={38} />
          <Text style={styles.brandTitle}>
            Manshverse<Text style={styles.brandPeriod}>.</Text>
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>Finish setting up</Text>
          <Text style={styles.subheading}>
            {"Add a phone number for your profile, if you'd like."}
          </Text>
          <Text style={styles.note}>
            {"This is optional and unverified. We won't send SMS messages or use it to sign you in."}
          </Text>

          {error ? (
            <View style={styles.banner}>
              <Ionicons name="alert-circle-outline" size={16} color={THEME.colors.error} />
              <Text style={styles.bannerText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Phone number (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="+91 98765 43210"
              placeholderTextColor="#666"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={(text) => {
                setPhone(text);
                setError("");
              }}
            />
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            disabled={loading}
            onPress={() => handleSave(false)}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.submitButtonText}>Finish setup</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.skipButton}
            disabled={loading}
            onPress={() => handleSave(true)}
          >
            <Text style={styles.skipButtonText}>Skip for now</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardSafeContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 42,
    alignSelf: "flex-start",
  },
  brandTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 22,
    color: "#ffffff",
    letterSpacing: -0.5,
  },
  brandPeriod: {
    color: THEME.colors.accent,
  },
  card: {
    backgroundColor: "transparent",
    borderColor: THEME.colors.border,
    borderTopWidth: 1,
    borderRadius: 0,
    paddingTop: 22,
    paddingHorizontal: 0,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  heading: {
    fontFamily: THEME.fonts.bold,
    fontSize: 34,
    lineHeight: 38,
    color: THEME.colors.ink,
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  subheading: {
    fontFamily: THEME.fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: THEME.colors.muted,
    marginBottom: 8,
  },
  note: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.colors.quiet,
    marginBottom: 20,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.errorBg,
    borderColor: THEME.colors.errorBorder,
    borderWidth: 1,
    borderRadius: 1,
    padding: 12,
    marginBottom: 18,
  },
  bannerText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.error,
    flex: 1,
  },
  fieldGroup: {
    marginBottom: 20,
  },
  label: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 12.5,
    color: THEME.colors.ink,
    marginBottom: 7,
  },
  input: {
    backgroundColor: "#0e0e0c",
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#ffffff",
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
  },
  submitButton: {
    backgroundColor: THEME.colors.accent,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitButtonText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14.5,
    color: "#ffffff",
    letterSpacing: 0.2,
  },
  skipButton: {
    marginTop: 14,
    paddingVertical: 10,
    alignItems: "center",
  },
  skipButtonText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 13.5,
    color: THEME.colors.muted,
  },
});
