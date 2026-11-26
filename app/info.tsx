import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BrandMark from "../src/components/BrandMark";
import StarsBackground from "../src/components/StarsBackground";
import { THEME } from "../src/lib/theme";

const INFO_PAGES: Record<
  string,
  {
    number: string;
    eyebrow: string;
    title: string;
    lead: string;
    sections: [string, string][];
  }
> = {
  about: {
    number: "01",
    eyebrow: "A SPACE FOR THINKING",
    title: "What is Manshverse?",
    lead: "A place to work through ideas with AI, explore different perspectives, and turn conversations into things you can use.",
    sections: [
      [
        "One conversation, many directions",
        "Chat with Groq hosted models, try a guided persona, or use Decision Room to compare practical, reflective, and analytical views.",
      ],
      [
        "From conversation to work",
        "Use the artifact studio to preview and edit generated websites and documents, then export a copy for your own use.",
      ],
      [
        "Built as an independent project",
        "Manshverse is an evolving project. Features, model availability, and limits can change as the service develops.",
      ],
    ],
  },
  help: {
    number: "02",
    eyebrow: "HELP DESK",
    title: "Need a hand?",
    lead: "For account, access, or billing questions, email manshverse@gmail.com. Include the email on your account and a short description.",
    sections: [
      [
        "Model unavailable",
        "Refresh the conversation, check your daily limit, and try Mansh Mode or another available model.",
      ],
      [
        "Sign-in or verification",
        "Use Forgot Password on the sign-in screen. If a confirmation link expired, request a fresh email.",
      ],
      [
        "Plans and payments",
        "Plan upgrades currently use a manual request and review flow. Wait for confirmation before assuming a plan has changed.",
      ],
      [
        "Delete or export your information",
        "You can delete conversations from the chat history list and remove saved memories in Memory.",
      ],
    ],
  },
  terms: {
    number: "03",
    eyebrow: "SERVICE TERMS",
    title: "Terms of use.",
    lead: "These terms describe the current Manshverse service. By creating an account or using it, you agree to use the service lawfully and responsibly.",
    sections: [
      [
        "The service",
        "Manshverse provides AI chat, model routing, personas, Decision Room, saved memory, and artifact tools.",
      ],
      [
        "Your account",
        "Keep your sign-in credentials secure and provide accurate account information. You are responsible for activity under your account.",
      ],
      [
        "AI output and your decisions",
        "AI output can be inaccurate, incomplete, or out of date. Review it before relying on it, especially for consequential decisions.",
      ],
      [
        "Acceptable use",
        "Do not use Manshverse to break the law, threaten or harass people, expose private information, or create harmful code.",
      ],
    ],
  },
  privacy: {
    number: "04",
    eyebrow: "DATA & PRIVACY",
    title: "Your data, plainly.",
    lead: "This notice explains what the current app collects and how it is used. We aim to collect only what is needed to run Manshverse.",
    sections: [
      [
        "Information you provide",
        "Account details such as email, display name, optional profile photo and optional phone number; prompts and conversation messages.",
      ],
      [
        "Service providers",
        "Account and application data are securely stored through Supabase. Prompts and relevant context are sent to Groq when you request an AI response.",
      ],
      [
        "Retention and deletion",
        "Conversations and memories remain in your account until you delete them or request account deletion.",
      ],
    ],
  },
  conduct: {
    number: "05",
    eyebrow: "COMMUNITY STANDARD",
    title: "Code of conduct.",
    lead: "Manshverse should be useful and safe for people with different backgrounds and points of view.",
    sections: [
      [
        "Treat people with respect",
        "Do not use the service to threaten, target, demean, stalk, or harass someone. Disagreement is welcome; abuse is not.",
      ],
      [
        "Protect privacy",
        "Do not share another person's private credentials, intimate photos, or confidential material.",
      ],
      [
        "Respect boundaries",
        "Persona simulations are fictionalized interactions, not endorsements or authentic statements from the person represented.",
      ],
    ],
  },
  ai: {
    number: "06",
    eyebrow: "HOW AI WORKS HERE",
    title: "Know what you're using.",
    lead: "Manshverse sends your request to an available hosted language model and shows its response in the app.",
    sections: [
      [
        "Models and routing",
        "Mansh Mode selects among the models currently configured for the request (GPT OSS 20B, GPT OSS 120B, Qwen 3.8 27B).",
      ],
      [
        "No human review by default",
        "Prompts are processed by the model provider. They are not routinely read by a person.",
      ],
      [
        "Limitations",
        "Responses may confidently state errors or omit important context. Verify critical claims with reliable sources.",
      ],
    ],
  },
};

export default function InfoScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ page?: string }>();
  const pageKey = params.page || "about";
  const data = INFO_PAGES[pageKey] || INFO_PAGES.about;

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* Topbar */}
      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.topbarTitle}>{data.eyebrow}</Text>
        <BrandMark size={28} />
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom + 24, 54) }]}>
        <View style={styles.headerBox}>
          <Text style={styles.numberBadge}>{data.number} / 06</Text>
          <Text style={styles.title}>{data.title}</Text>
          <Text style={styles.leadText}>{data.lead}</Text>
        </View>

        <View style={styles.sectionsList}>
          {data.sections.map(([heading, body], idx) => (
            <View key={idx} style={styles.card}>
              <Text style={styles.cardHeading}>{heading}</Text>
              <Text style={styles.cardBody}>{body}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bgDark,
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
    fontSize: 13,
    letterSpacing: 1,
    color: THEME.colors.accent,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 54,
  },
  headerBox: {
    marginBottom: 26,
  },
  numberBadge: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginBottom: 8,
  },
  title: {
    fontFamily: THEME.fonts.bold,
    fontSize: 30,
    lineHeight: 36,
    color: "#fff",
    letterSpacing: -0.6,
    marginBottom: 10,
  },
  leadText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
    lineHeight: 22,
    color: THEME.colors.muted,
  },
  sectionsList: {
    gap: 12,
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  cardHeading: {
    fontFamily: THEME.fonts.bold,
    fontSize: 15,
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  cardBody: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: THEME.colors.muted,
  },
});
