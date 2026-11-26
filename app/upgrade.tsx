import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Linking,
  Platform,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import { supabase } from "../src/lib/supabase";
import { collection, addDoc, serverTimestamp } from "../src/lib/firestore";
import BrandMark from "../src/components/BrandMark";
import AppIcon from "../src/components/AppIcon";
import StarsBackground from "../src/components/StarsBackground";
import KeyboardSafeContainer from "../src/components/KeyboardSafeContainer";
import { THEME } from "../src/lib/theme";

const UPI_ID = "sparshxmnsi@fam";
const SUPPORT_EMAIL = "manshverse@gmail.com";

const PLANS = [
  {
    id: "pro",
    name: "Pro",
    price: "₹99",
    amount: 99,
    period: "/month",
    color: THEME.colors.accent,
    features: [
      "50 GPT OSS 20B msgs/day",
      "75 GPT OSS 120B msgs/day",
      "75 Qwen 3.8 27B msgs/day",
      "Priority Groq reasoning",
      "Full Persona dialogues",
      "Artifact document & web exports",
    ],
  },
  {
    id: "ultra",
    name: "Ultra",
    price: "₹249",
    amount: 249,
    period: "/month",
    color: "#67e8f9",
    highlight: true,
    badge: "HIGHEST CAPABILITY",
    features: [
      "Unlimited GPT OSS 20B",
      "Unlimited GPT OSS 120B",
      "Unlimited Qwen 3.8 27B",
      "Maximum speed & token windows",
      "Decision Room multi-model consensus",
      "Early access to next-gen models",
    ],
  },
];

export default function UpgradeScreen() {
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [utrNumber, setUtrNumber] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<string>("pro");

  const handleCopyUpi = async () => {
    await Clipboard.setStringAsync(UPI_ID);
    Alert.alert("Copied", `UPI ID ${UPI_ID} copied to clipboard.`);
  };

  const openUPI = (amount: number) => {
    const url = `upi://pay?pa=${UPI_ID}&am=${amount}&cu=INR&tn=Manshverse+${selectedPlan.toUpperCase()}+Plan`;
    Linking.openURL(url).catch(() => {
      Alert.alert(
        "UPI Apps",
        `Could not open UPI app automatically. Please pay to UPI ID: ${UPI_ID}`
      );
    });
  };

  const handleNotifyCreator = async (planId: string, amount: number) => {
    setSubmitting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        Alert.alert("Sign In", "Please sign in to request an upgrade.");
        setSubmitting(false);
        return;
      }

      await addDoc(collection(supabase, "users", user.id, "planRequests"), {
        userId: user.id,
        requesterName: user.user_metadata?.display_name || user.email?.split("@")[0] || "User",
        requesterEmail: user.email || "",
        requestedPlan: planId,
        amount,
        utr: utrNumber.trim(),
        status: "pending",
        createdAt: serverTimestamp(),
      });

      setSubmitted(planId);
    } catch {
      Alert.alert("Error", "Could not submit upgrade request. Please email support directly.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <View style={styles.container}>
        <StarsBackground />
        <View style={styles.topbar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="close" size={20} color={THEME.colors.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.successWrapper}>
          <View style={styles.successIconBox}>
            <AppIcon name="check" size={32} color={THEME.colors.accent} />
          </View>
          <Text style={styles.successTitle}>Request Submitted</Text>
          <Text style={styles.successDesc}>
            Your {submitted.toUpperCase()} upgrade request is now submitted to the creator dashboard.
            {"\n\n"}
            Send your payment screenshot to{"\n"}
            <Text style={{ color: "#fff", fontWeight: "700" }}>{SUPPORT_EMAIL}</Text>
            {"\n"}from your registered email address.
            {"\n\n"}
            Your account will be upgraded within a few hours.
          </Text>

          <TouchableOpacity style={styles.primaryBtn} onPress={() => router.back()}>
            <Text style={styles.primaryBtnText}>Return to App</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* Topbar */}
      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.topbarTitle}>Upgrade Plan</Text>
        <BrandMark size={28} />
      </View>

      <KeyboardSafeContainer>
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom + 24, 54) }]} keyboardShouldPersistTaps="handled">
        {/* Intro */}
        <View style={styles.introBox}>
          <Text style={styles.kicker}>MANSHVERSE / TIERS</Text>
          <Text style={styles.heroTitle}>
            Expand your<Text style={{ color: THEME.colors.accent }}> ceiling.</Text>
          </Text>
          <Text style={styles.heroSubtitle}>
            Unlock higher quotas, continuous reasoning on GPT OSS 120B, and full multimodal access.
          </Text>
        </View>

        {/* Free Plan Snapshot */}
        <View style={styles.freeCard}>
          <View style={styles.freeCardHeader}>
            <View style={styles.freeDot} />
            <Text style={styles.freeCardTitle}>Free Plan (Current Tier)</Text>
          </View>
          <Text style={styles.freeCardText}>• 5 GPT OSS 20B messages / day</Text>
          <Text style={styles.freeCardText}>• 10 GPT OSS 120B messages / day</Text>
          <Text style={styles.freeCardText}>• 10 Qwen 3.8 27B messages / day</Text>
        </View>

        {/* Paid Plans */}
        {PLANS.map((plan) => {
          const isSelected = selectedPlan === plan.id;
          return (
            <View
              key={plan.id}
              style={[
                styles.planCard,
                isSelected ? styles.planCardSelected : null,
              ]}
            >
              {plan.badge && (
                <View style={styles.planBadge}>
                  <Text style={styles.planBadgeText}>{plan.badge}</Text>
                </View>
              )}

              <View style={styles.priceRow}>
                <Text style={styles.priceNumber}>{plan.price}</Text>
                <Text style={styles.pricePeriod}>{plan.period}</Text>
              </View>
              <Text style={[styles.planTitle, { color: plan.color }]}>
                {plan.name.toUpperCase()}
              </Text>

              <View style={styles.featuresList}>
                {plan.features.map((feat) => (
                  <View key={feat} style={styles.featureItem}>
                    <Ionicons name="checkmark-circle" size={15} color={plan.color} />
                    <Text style={styles.featureText}>{feat}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.planActions}>
                <TouchableOpacity
                  style={[styles.payUpiBtn, { borderColor: `${plan.color}50` }]}
                  onPress={() => {
                    setSelectedPlan(plan.id);
                    openUPI(plan.amount);
                  }}
                >
                  <AppIcon name="bolt" size={14} color={plan.color} />
                  <Text style={[styles.payUpiBtnText, { color: plan.color }]}>
                    Pay {plan.price} via UPI App
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.notifyBtn}
                  onPress={() => {
                    setSelectedPlan(plan.id);
                    handleNotifyCreator(plan.id, plan.amount);
                  }}
                  disabled={submitting}
                >
                  {submitting && selectedPlan === plan.id ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.notifyBtnText}>{"I've Paid — Request Activation ↗"}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        {/* Payment instructions */}
        <View style={styles.instructionsCard}>
          <Text style={styles.instHeading}>MANUAL UPI INSTRUCTIONS</Text>

          <View style={styles.upiCopyBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.upiLabel}>Official UPI VPA</Text>
              <Text style={styles.upiValue}>{UPI_ID}</Text>
            </View>
            <TouchableOpacity style={styles.copyBtn} onPress={handleCopyUpi}>
              <Ionicons name="copy-outline" size={16} color={THEME.colors.accent} />
              <Text style={styles.copyBtnText}>Copy</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.utrBox}>
            <Text style={styles.utrLabel}>Transaction / UTR ID (Optional)</Text>
            <TextInput
              style={styles.utrInput}
              placeholder="e.g. 4312XXXXXXXX"
              placeholderTextColor="#666"
              value={utrNumber}
              onChangeText={setUtrNumber}
            />
          </View>

          <View style={styles.stepRow}>
            <View style={styles.stepCircle}><Text style={styles.stepNum}>1</Text></View>
            <Text style={styles.stepDesc}>Pay via Google Pay, PhonePe, Paytm, or CRED to <Text style={{ color: "#fff", fontWeight: "700" }}>{UPI_ID}</Text></Text>
          </View>
          <View style={styles.stepRow}>
            <View style={styles.stepCircle}><Text style={styles.stepNum}>2</Text></View>
            <Text style={styles.stepDesc}>{'Tap "Request Activation" above'}</Text>
          </View>
          <View style={styles.stepRow}>
            <View style={styles.stepCircle}><Text style={styles.stepNum}>3</Text></View>
            <Text style={styles.stepDesc}>Email screenshot to <Text style={{ color: "#fff", fontWeight: "700" }}>{SUPPORT_EMAIL}</Text> for instant verification</Text>
          </View>
        </View>
      </ScrollView>
      </KeyboardSafeContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 54 : 38,
    paddingBottom: 12,
    backgroundColor: THEME.colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    zIndex: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: THEME.colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  topbarTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 54,
  },
  introBox: {
    marginBottom: 20,
  },
  kicker: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10,
    letterSpacing: 2,
    color: THEME.colors.accent,
    marginBottom: 8,
  },
  heroTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 28,
    lineHeight: 34,
    color: "#fff",
    letterSpacing: -0.6,
    marginBottom: 8,
  },
  heroSubtitle: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: THEME.colors.muted,
  },
  freeCard: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  freeCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  freeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#666",
  },
  freeCardTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13.5,
    color: THEME.colors.muted,
  },
  freeCardText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    color: "#777",
    marginBottom: 4,
  },
  planCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 20,
    marginBottom: 18,
  },
  planCardSelected: {
    borderColor: THEME.colors.accent,
  },
  planBadge: {
    backgroundColor: "rgba(103, 232, 249, 0.12)",
    borderColor: "rgba(103, 232, 249, 0.3)",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: "flex-start",
    marginBottom: 12,
  },
  planBadgeText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: "#67e8f9",
    letterSpacing: 0.5,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  priceNumber: {
    fontFamily: THEME.fonts.bold,
    fontSize: 34,
    color: "#fff",
    letterSpacing: -1,
  },
  pricePeriod: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    color: THEME.colors.muted,
  },
  planTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    letterSpacing: 1,
    marginBottom: 16,
    marginTop: 2,
  },
  featuresList: {
    gap: 10,
    marginBottom: 20,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  featureText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: THEME.colors.ink,
  },
  planActions: {
    gap: 10,
  },
  payUpiBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.colors.surfaceSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
  },
  payUpiBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
  },
  notifyBtn: {
    backgroundColor: THEME.colors.accent,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  notifyBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#ffffff",
  },
  instructionsCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    marginTop: 6,
  },
  instHeading: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10.5,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginBottom: 14,
  },
  upiCopyBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0a0a0a",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
  },
  upiLabel: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: THEME.colors.muted,
  },
  upiValue: {
    fontFamily: THEME.fonts.bold,
    fontSize: 15,
    color: "#fff",
    marginTop: 2,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.colors.surfaceRaised,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  copyBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    color: THEME.colors.accent,
  },
  utrBox: {
    marginBottom: 16,
  },
  utrLabel: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12,
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  utrInput: {
    backgroundColor: "#0a0a0a",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    color: "#fff",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 12,
  },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: THEME.colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepNum: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    color: THEME.colors.accent,
  },
  stepDesc: {
    flex: 1,
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.colors.muted,
  },
  successWrapper: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  successIconBox: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "rgba(176, 28, 40, 0.14)",
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  successTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 24,
    color: "#fff",
    marginBottom: 12,
  },
  successDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 14,
    lineHeight: 22,
    color: THEME.colors.muted,
    textAlign: "center",
    marginBottom: 28,
  },
  primaryBtn: {
    backgroundColor: THEME.colors.accent,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 8,
  },
  primaryBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: "#ffffff",
  },
});
