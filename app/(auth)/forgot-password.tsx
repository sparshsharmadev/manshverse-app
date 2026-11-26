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
import { Link } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../src/lib/supabase";
import BrandMark from "../../src/components/BrandMark";
import StarsBackground from "../../src/components/StarsBackground";
import KeyboardSafeContainer from "../../src/components/KeyboardSafeContainer";
import { THEME } from "../../src/lib/theme";

export default function ForgotPassword() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async () => {
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (resetError) {
        setError(resetError.message || "Couldn't reach the server. Try again.");
      } else {
        setSent(true);
      }
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setLoading(false);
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
          <Text style={styles.heading}>{sent ? "Check your inbox" : "Reset your password"}</Text>
          <Text style={styles.subheading}>
            {sent
              ? `Reset instructions were sent to ${email}. Check your email to set a new password.`
              : "We'll email you a secure link to choose a new password."}
          </Text>

          {error ? (
            <View style={styles.banner}>
              <Ionicons name="alert-circle-outline" size={16} color={THEME.colors.error} />
              <Text style={styles.bannerText}>{error}</Text>
            </View>
          ) : null}

          {!sent ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email address</Text>
                <TextInput
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor="#666"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    setError("");
                  }}
                />
              </View>

              <TouchableOpacity
                style={[styles.submitButton, loading && styles.submitButtonDisabled]}
                disabled={loading}
                onPress={handleSubmit}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.submitButtonText}>Send reset link</Text>
                )}
              </TouchableOpacity>
            </>
          ) : null}

          <View style={styles.footerRow}>
            <Link href="/(auth)/login" style={styles.footerLink}>
              Back to sign in
            </Link>
          </View>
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
    marginBottom: 24,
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
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 22,
  },
  footerLink: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 13.5,
    color: THEME.colors.accent,
  },
});
