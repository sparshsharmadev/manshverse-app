import React, { type ComponentRef, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { Link, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../src/lib/supabase";
import BrandMark from "../../src/components/BrandMark";
import StarsBackground from "../../src/components/StarsBackground";
import OAuthButtons from "../../src/components/OAuthButtons";
import KeyboardSafeContainer from "../../src/components/KeyboardSafeContainer";
import { THEME } from "../../src/lib/theme";

export default function Login() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) {
      errors.email = "Enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (!password) {
      errors.password = "Enter your password.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSignIn = async () => {
    setBanner("");
    if (!validate()) return;

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.message.includes("Invalid login credentials") || error.status === 400) {
          setBanner("Incorrect email or password.");
        } else if (error.message.includes("Email not confirmed")) {
          setBanner("Please verify your email address before signing in.");
        } else {
          setBanner(error.message || "Failed to sign in. Please try again.");
        }
        setLoading(false);
        return;
      }

      if (data?.session) {
        router.replace("/(tabs)/chat");
      }
    } catch {
      setBanner("Couldn't reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 140);
  };

  return (
    <KeyboardSafeContainer style={styles.container}>
      <StarsBackground />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 16, 32),
            paddingBottom: Math.max(insets.bottom + 24, 36),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandRow}>
          <BrandMark size={38} />
          <Text style={styles.brandTitle}>
            Manshverse<Text style={styles.brandPeriod}>.</Text>
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.eyebrow}>SIGN IN</Text>
          <Text style={styles.heading}>
            Your universe{"\n"}is still open<Text style={styles.period}>.</Text>
          </Text>
          <Text style={styles.subheading}>Pick up where your curiosity left off.</Text>

          <OAuthButtons onError={setBanner} />

          {banner ? (
            <View style={styles.banner}>
              <Ionicons name="alert-circle-outline" size={16} color={THEME.colors.error} />
              <Text style={styles.bannerText}>{banner}</Text>
            </View>
          ) : null}

          {/* Email field */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Email address</Text>
            <TextInput
              style={[styles.input, fieldErrors.email ? styles.inputError : null]}
              placeholder="you@example.com"
              placeholderTextColor="#666"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onFocus={scrollToBottom}
              onChangeText={(text) => {
                setEmail(text);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
            {fieldErrors.email && <Text style={styles.errorText}>{fieldErrors.email}</Text>}
          </View>

          {/* Password field */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={[styles.passwordWrapper, fieldErrors.password ? styles.inputError : null]}>
              <TextInput
                style={styles.passwordInput}
                placeholder="••••••••"
                placeholderTextColor="#666"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                value={password}
                onFocus={scrollToBottom}
                onChangeText={(text) => {
                  setPassword(text);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color="#888"
                />
              </TouchableOpacity>
            </View>
            {fieldErrors.password && <Text style={styles.errorText}>{fieldErrors.password}</Text>}
          </View>

          <View style={styles.forgotRow}>
            <Link href="/(auth)/forgot-password" style={styles.forgotLink}>
              Forgot password?
            </Link>
          </View>

          {/* Submit button */}
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            disabled={loading}
            onPress={handleSignIn}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.submitButtonText}>Sign in</Text>
            )}
          </TouchableOpacity>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>New to Manshverse? </Text>
            <Link href="/(auth)/signup" style={styles.footerLink}>
              Create an account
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
    paddingVertical: 36,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 48,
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
    borderColor: "transparent",
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
    paddingTop: 23,
    paddingHorizontal: 0,
    paddingBottom: 16,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  eyebrow: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10.5,
    letterSpacing: 2,
    color: THEME.colors.accent,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  heading: {
    fontFamily: THEME.fonts.extraBold,
    fontSize: 32,
    lineHeight: 37,
    color: THEME.colors.ink,
    letterSpacing: -0.8,
    marginBottom: 8,
  },
  period: {
    color: THEME.colors.accent,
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
    marginBottom: 16,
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
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#ffffff",
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
  },
  passwordWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0e0e0c",
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#ffffff",
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
  },
  eyeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputError: {
    borderColor: THEME.colors.error,
  },
  errorText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11.5,
    color: THEME.colors.error,
    marginTop: 5,
  },
  forgotRow: {
    alignItems: "flex-end",
    marginBottom: 20,
  },
  forgotLink: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12.5,
    color: THEME.colors.accent,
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
  footerText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: THEME.colors.muted,
  },
  footerLink: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: THEME.colors.accent,
  },
});
