import React, { type ComponentRef, useState, useEffect, useRef } from "react";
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
import AppIcon from "../../src/components/AppIcon";
import OAuthButtons from "../../src/components/OAuthButtons";
import KeyboardSafeContainer from "../../src/components/KeyboardSafeContainer";
import { THEME } from "../../src/lib/theme";

export default function SignUp() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState("");
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});

  useEffect(() => {
    if (!cooldown) return undefined;
    const timer = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const validate = () => {
    const errors: { name?: string; email?: string; password?: string } = {};
    if (!name.trim()) errors.name = "Enter your full name.";
    if (!email.trim()) {
      errors.email = "Enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (!password) {
      errors.password = "Enter your password.";
    } else if (password.length < 8) {
      errors.password = "Use at least 8 characters.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSignUp = async () => {
    setBanner("");
    if (!validate()) return;

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: name.trim(),
            full_name: name.trim(),
          },
        },
      });

      if (error) {
        if (error.message.includes("already registered") || error.message.includes("user_already_exists")) {
          setBanner("An account with this email already exists. Sign in instead.");
        } else {
          setBanner(error.message || "We couldn't create your account. Please try again.");
        }
        setLoading(false);
        return;
      }

      if (data?.session) {
        router.replace("/(auth)/onboarding");
      } else {
        setSent(true);
        setCooldown(30);
      }
    } catch {
      setBanner("Couldn't reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown || resending) return;
    setResending(true);
    setResendMessage("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
      });
      if (error) {
        setResendMessage("Could not resend confirmation link. Try again.");
      } else {
        setCooldown(30);
        setResendMessage("A fresh confirmation link is on its way.");
      }
    } catch {
      setResendMessage("Network error. Try again.");
    } finally {
      setResending(false);
    }
  };

  if (sent) {
    return (
      <View style={styles.container}>
        <StarsBackground />
        <View style={styles.confirmationCard}>
          <View style={styles.mailIconBox}>
            <AppIcon name="mail" size={32} color={THEME.colors.accent} />
          </View>
          <Text style={styles.eyebrow}>CHECK YOUR EMAIL</Text>
          <Text style={styles.heading}>Check your inbox</Text>
          <Text style={styles.subheading}>
            We sent a confirmation link to <Text style={{ color: "#fff", fontWeight: "700" }}>{email}</Text>.
            Open it to verify your email and finish setting up your account.
          </Text>

          {resendMessage ? (
            <Text
              style={[
                styles.resendNotice,
                resendMessage.startsWith("A fresh") ? styles.resendSuccess : styles.resendError,
              ]}
            >
              {resendMessage}
            </Text>
          ) : null}

          <TouchableOpacity
            style={[styles.submitButton, (cooldown > 0 || resending) && styles.submitButtonDisabled]}
            disabled={cooldown > 0 || resending}
            onPress={handleResend}
          >
            {resending ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.submitButtonText}>
                {cooldown ? `Resend email in ${cooldown}s` : "Resend email"}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setSent(false);
              setEmail("");
              setPassword("");
            }}
            style={styles.backBtn}
          >
            <Text style={styles.backBtnText}>Use a different email</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const scrollToFocused = () => {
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
          <Text style={styles.eyebrow}>CREATE ACCOUNT</Text>
          <Text style={styles.heading}>
            Step into a{"\n"}bigger universe<Text style={styles.period}>.</Text>
          </Text>
          <Text style={styles.subheading}>Make space for your next great question.</Text>

          <OAuthButtons onError={setBanner} signupIntent />

          {banner ? (
            <View style={styles.banner}>
              <Ionicons name="alert-circle-outline" size={16} color={THEME.colors.error} />
              <Text style={styles.bannerText}>{banner}</Text>
            </View>
          ) : null}

          {/* Name field */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Full name</Text>
            <TextInput
              style={[styles.input, fieldErrors.name ? styles.inputError : null]}
              placeholder="Your name"
              placeholderTextColor="#666"
              autoCapitalize="words"
              value={name}
              onFocus={scrollToFocused}
              onChangeText={(text) => {
                setName(text);
                if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
            />
            {fieldErrors.name && <Text style={styles.errorText}>{fieldErrors.name}</Text>}
          </View>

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
              onFocus={scrollToFocused}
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
                placeholder="At least 8 characters"
                placeholderTextColor="#666"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                value={password}
                onFocus={scrollToFocused}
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

          {/* Submit button */}
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            disabled={loading}
            onPress={handleSignUp}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.submitButtonText}>Create account</Text>
            )}
          </TouchableOpacity>

          <Text style={styles.legalText}>
            By creating an account you agree to the Terms and Privacy Policy.
          </Text>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/login" style={styles.footerLink}>
              Sign in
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
  confirmationCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 1,
    padding: 30,
    width: "90%",
    maxWidth: 440,
    alignSelf: "center",
    alignItems: "center",
  },
  mailIconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(176, 28, 40, 0.14)",
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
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
    fontFamily: THEME.fonts.bold,
    fontSize: 36,
    lineHeight: 39,
    color: THEME.colors.ink,
    letterSpacing: -1.8,
    marginBottom: 8,
    textAlign: "left",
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
    borderRadius: 1,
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
    borderRadius: 1,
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
  submitButton: {
    backgroundColor: THEME.colors.accent,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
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
  legalText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11.5,
    color: THEME.colors.quiet,
    textAlign: "center",
    marginTop: 14,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 20,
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
  resendNotice: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    marginBottom: 16,
    textAlign: "center",
  },
  resendSuccess: {
    color: THEME.colors.success,
  },
  resendError: {
    color: THEME.colors.error,
  },
  backBtn: {
    marginTop: 16,
    paddingVertical: 8,
  },
  backBtnText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 13,
    color: THEME.colors.accent,
  },
});
