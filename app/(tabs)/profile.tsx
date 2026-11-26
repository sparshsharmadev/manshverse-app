import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Image,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import { supabase } from "../../src/lib/supabase";
import {
  updateProfile,
  signOut,
  updatePassword,
  sendEmailVerification,
  reauthenticateWithCredential,
} from "../../src/lib/supabaseAuth";
import { deleteDoc, doc, getDoc, setDoc } from "../../src/lib/firestore";
import { getUsageDayKey } from "../../src/lib/account";
import BrandMark from "../../src/components/BrandMark";
import AppIcon from "../../src/components/AppIcon";
import StarsBackground from "../../src/components/StarsBackground";
import KeyboardSafeContainer from "../../src/components/KeyboardSafeContainer";
import { THEME } from "../../src/lib/theme";

const CLOUD_NAME = "ddmuer2zp";
const UPLOAD_PRESET = "manshverse_uploads";

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState<any>(null);
  const [dbProfile, setDbProfile] = useState<any>(null);
  const [usageToday, setUsageToday] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [photoURL, setPhotoURL] = useState("");

  const [savingName, setSavingName] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sendingVerification, setSendingVerification] = useState(false);

  // Password change state
  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  // Modals
  const [signOutModal, setSignOutModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Toast / notification
  const [toastMessage, setToastMessage] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 3500);
  };

  const loadProfileData = async (uid: string) => {
    try {
      const [{ data, error }, usageSnap] = await Promise.all([
        supabase.from("profiles").select("data").eq("id", uid).maybeSingle(),
        getDoc(doc(supabase, "users", uid, "usage", getUsageDayKey())).catch(() => null),
      ]);

      if (!error && data?.data) {
        setDbProfile(data.data);
        if (data.data.phone) setPhone(data.data.phone);
        if (data.data.photoURL) setPhotoURL(data.data.photoURL);
        if (data.data.name) setName(data.data.name);
      }
      if (usageSnap?.exists()) {
        setUsageToday(usageSnap.data() || {});
      }
    } catch {}
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        const u = data.session.user;
        setUser(u);
        setName(u.user_metadata?.display_name || u.user_metadata?.full_name || u.email?.split("@")[0] || "");
        setPhotoURL(u.user_metadata?.avatar_url || "");
        loadProfileData(u.id);
      }
    });
  }, []);

  const isCreator = user?.app_metadata?.role === "admin";
  const userPlan = isCreator ? "creator" : dbProfile?.plan || "free";
  const emailVerified = Boolean(user?.email_confirmed_at);
  const hasEmailPassword =
    user?.app_metadata?.provider === "email" ||
    (Array.isArray(user?.identities) && user.identities.some((item: any) => item.provider === "email"));
  const totalTodayCount = Object.values(usageToday).reduce(
    (sum, val) => sum + (typeof val === "number" ? val : 0),
    0
  );
  const savedMemoriesCount = Array.isArray(dbProfile?.memories) ? dbProfile.memories.length : 0;

  const handleSaveName = async () => {
    if (!name.trim()) return;
    setSavingName(true);
    try {
      await updateProfile(user, { displayName: name.trim() });
      await setDoc(doc(supabase, "users", user.id), { name: name.trim() }, { merge: true });
      showToast("Display name updated.");
    } catch {
      showToast("Failed to update name.");
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePhone = async () => {
    setSavingPhone(true);
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("data")
        .eq("id", user.id)
        .maybeSingle();

      await supabase.from("profiles").upsert(
        {
          id: user.id,
          data: {
            ...(profile?.data || {}),
            phone: phone.trim(),
            updatedAt: new Date().toISOString(),
          },
        },
        { onConflict: "id" }
      );
      showToast("Phone number saved.");
    } catch {
      showToast("Could not save phone number.");
    } finally {
      setSavingPhone(false);
    }
  };

  const handlePickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (!res.canceled && res.assets[0].uri) {
      setUploading(true);
      try {
        const formData = new FormData();
        formData.append("file", {
          uri: res.assets[0].uri,
          type: "image/jpeg",
          name: "avatar.jpg",
        } as any);
        formData.append("upload_preset", UPLOAD_PRESET);
        formData.append("folder", "manshverse_avatars");

        const uploadRes = await fetch(
          `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
          { method: "POST", body: formData }
        );
        const uploadData = await uploadRes.json();

        if (uploadData.secure_url) {
          const newPhoto = uploadData.secure_url;
          await updateProfile(user, { photoURL: newPhoto });
          await setDoc(doc(supabase, "users", user.id), { photoURL: newPhoto }, { merge: true });
          setPhotoURL(newPhoto);
          showToast("Profile photo updated.");
        } else {
          showToast("Upload failed. Try again.");
        }
      } catch {
        showToast("Photo upload failed.");
      } finally {
        setUploading(false);
      }
    }
  };

  const handleResendVerification = async () => {
    setSendingVerification(true);
    try {
      await sendEmailVerification(user);
      showToast("Verification email sent.");
    } catch {
      showToast("Failed to send verification email.");
    } finally {
      setSendingVerification(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPass || !newPass) {
      showToast("Please fill both password fields.");
      return;
    }
    if (newPass.length < 8) {
      showToast("New password must be at least 8 characters.");
      return;
    }
    setChangingPass(true);
    try {
      await reauthenticateWithCredential(user, {
        email: user.email,
        password: currentPass,
      });
      await updatePassword(user, newPass);
      setCurrentPass("");
      setNewPass("");
      showToast("Password updated successfully.");
    } catch {
      showToast("Incorrect current password or error updating.");
    } finally {
      setChangingPass(false);
    }
  };

  const handleCopyUserId = async () => {
    if (user?.id) {
      await Clipboard.setStringAsync(user.id);
      showToast("User ID copied.");
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      router.replace("/(auth)/login");
    } catch {
      showToast("Could not sign out. Please retry.");
    }
  };

  const handleDeleteAccount = async () => {
    if (!user?.id || deleteConfirmText.trim().toUpperCase() !== "DELETE") return;
    setDeletingAccount(true);
    try {
      await deleteDoc(doc(supabase, "users", user.id));
      await signOut().catch(() => {});
      setDeleteModal(false);
      router.replace("/(auth)/login");
    } catch {
      showToast("Could not delete account. Please contact support.");
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* Top Bar */}
      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <Text style={styles.topbarTitle}>YOUR SPACE / ACCOUNT SETTINGS</Text>
        <View style={styles.topbarBrand}>
          <BrandMark size={24} />
          <Text style={styles.brandText}>
            Manshverse<Text style={{ color: THEME.colors.accent }}>.</Text>
          </Text>
        </View>
      </View>

      <KeyboardSafeContainer>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Toast message banner */}
        {toastMessage ? (
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        ) : null}

        <Text style={styles.heroKicker}>YOUR SPACE / ACCOUNT SETTINGS</Text>

        {/* Hero */}
        <View style={styles.heroCard}>
          <TouchableOpacity
            style={styles.avatarWrapper}
            onPress={handlePickPhoto}
            disabled={uploading}
          >
            {photoURL ? (
              <Image source={{ uri: photoURL }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarText}>{(name || "U").charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.avatarOverlay}>
              {uploading ? (
                <ActivityIndicator color={THEME.colors.accent} size="small" />
              ) : (
                <Ionicons name="camera" size={14} color="#fff" />
              )}
            </View>
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.heroName} numberOfLines={1}>
              {name || "User"}
            </Text>
            <Text style={styles.heroEmail} numberOfLines={1}>
              {user?.email}
            </Text>

            <View style={styles.badgesRow}>
              {isCreator ? (
                <View style={[styles.badge, styles.badgeCreator]}>
                  <Text style={styles.badgeCreatorText}>CREATOR</Text>
                </View>
              ) : (
                <View style={[styles.badge, styles.badgePlan]}>
                  <Text style={styles.badgePlanText}>{userPlan.toUpperCase()}</Text>
                </View>
              )}

              <View
                style={[
                  styles.badge,
                  emailVerified ? styles.badgeVerified : styles.badgeUnverified,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    emailVerified ? styles.badgeVerifiedText : styles.badgeUnverifiedText,
                  ]}
                >
                  {emailVerified ? "Verified" : "Unverified"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Quick User ID copy */}
        <TouchableOpacity style={styles.copyIdBtn} onPress={handleCopyUserId}>
          <Text style={styles.copyIdText} numberOfLines={1}>
            UID: {user?.id || "—"}
          </Text>
          <Ionicons name="copy-outline" size={14} color={THEME.colors.accent} />
        </TouchableOpacity>

        {/* Daily Activity Snapshot */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{totalTodayCount}</Text>
            <Text style={styles.statLabel}>MESSAGES TODAY</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{savedMemoriesCount}</Text>
            <Text style={styles.statLabel}>SAVED MEMORIES</Text>
          </View>
        </View>

        {/* Account Details Section */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ACCOUNT DETAILS</Text>
          <View style={styles.card}>
            {/* Display Name */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Display Name</Text>
              <View style={styles.inlineActionRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={name}
                  onChangeText={setName}
                  placeholder="Your Name"
                  placeholderTextColor="#666"
                />
                <TouchableOpacity
                  style={[styles.smallBtn, savingName && styles.btnDisabled]}
                  onPress={handleSaveName}
                  disabled={savingName}
                >
                  {savingName ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.smallBtnText}>Save</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Phone Number */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Phone Number (Optional)</Text>
              <View style={styles.inlineActionRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+91 98765 43210"
                  placeholderTextColor="#666"
                  keyboardType="phone-pad"
                />
                <TouchableOpacity
                  style={[styles.smallBtn, savingPhone && styles.btnDisabled]}
                  onPress={handleSavePhone}
                  disabled={savingPhone}
                >
                  {savingPhone ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.smallBtnText}>Save</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Email Verification Banner */}
            {!emailVerified && (
              <View style={styles.verifyRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.verifyTitle}>Verify Your Email</Text>
                  <Text style={styles.verifySubtitle}>
                    Confirm your address to unlock full model limits and security.
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.verifyBtn}
                  onPress={handleResendVerification}
                  disabled={sendingVerification}
                >
                  {sendingVerification ? (
                    <ActivityIndicator size="small" color={THEME.colors.accent} />
                  ) : (
                    <Text style={styles.verifyBtnText}>Send Link</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* Membership & Upgrade */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>MEMBERSHIP & PLAN</Text>
          <TouchableOpacity
            style={styles.planCard}
            onPress={() => router.push("/upgrade")}
            activeOpacity={0.8}
          >
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={styles.planName}>{userPlan.toUpperCase()} PLAN</Text>
                {userPlan === "free" ? (
                  <View style={styles.upgradeBadge}>
                    <Text style={styles.upgradeBadgeText}>UPGRADE</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.planDesc}>
                {userPlan === "free"
                  ? "Daily message quotas apply. Upgrade for higher limits and priority models."
                  : "Enjoy higher message limits, faster Groq reasoning, and artifact synthesis."}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={THEME.colors.accent} />
          </TouchableOpacity>
        </View>

        {/* Creator / Admin Section (if admin) */}
        {isCreator && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>CREATOR TOOLS</Text>
            <TouchableOpacity
              style={styles.adminCard}
              onPress={() => router.push("/analytics")}
              activeOpacity={0.8}
            >
              <View style={styles.adminIconBox}>
                <AppIcon name="chart" size={20} color={THEME.colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.adminTitle}>Admin & Analytics Dashboard</Text>
                <Text style={styles.adminDesc}>
                  Monitor usage, approve plan upgrades, inspect conversations, and set maintenance.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.colors.accent} />
            </TouchableOpacity>
          </View>
        )}

        {/* Security & Password (email/password accounts only) */}
        {hasEmailPassword ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>SECURITY & PASSWORD</Text>
            <View style={styles.card}>
              <TextInput
                style={[styles.input, { marginBottom: 10 }]}
                placeholder="Current password"
                placeholderTextColor="#666"
                secureTextEntry
                value={currentPass}
                onChangeText={setCurrentPass}
              />
              <TextInput
                style={[styles.input, { marginBottom: 14 }]}
                placeholder="New password (min 8 characters)"
                placeholderTextColor="#666"
                secureTextEntry
                value={newPass}
                onChangeText={setNewPass}
              />
              <TouchableOpacity
                style={[styles.secondaryBtn, changingPass && styles.btnDisabled]}
                onPress={handleChangePassword}
                disabled={changingPass}
              >
                {changingPass ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.secondaryBtnText}>Update Password</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Product & Legal Information */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ABOUT & LEGAL</Text>
          <View style={styles.linksCard}>
            {[
              { label: "About Manshverse", page: "about" },
              { label: "Help & Support", page: "help" },
              { label: "Terms of Service", page: "terms" },
              { label: "Privacy Policy", page: "privacy" },
              { label: "Code of Conduct", page: "conduct" },
              { label: "How AI Works Here", page: "ai" },
            ].map((item, idx) => (
              <TouchableOpacity
                key={item.page}
                style={[
                  styles.linkRow,
                  idx !== 5 ? { borderBottomWidth: 1, borderBottomColor: THEME.colors.borderSubtle } : null,
                ]}
                onPress={() => router.push({ pathname: "/info", params: { page: item.page } })}
              >
                <Text style={styles.linkText}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={15} color="#666" />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Sign Out Button */}
        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={() => setSignOutModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="log-out-outline" size={18} color="#fca5a5" />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

        {/* Delete Account */}
        <TouchableOpacity
          style={styles.deleteAccountBtn}
          onPress={() => {
            setDeleteConfirmText("");
            setDeleteModal(true);
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="trash-outline" size={16} color={THEME.colors.quiet} />
          <Text style={styles.deleteAccountText}>Delete Account Permanently</Text>
        </TouchableOpacity>
      </ScrollView>
      </KeyboardSafeContainer>

      {/* Sign Out Confirmation Modal */}
      <Modal visible={signOutModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Sign Out</Text>
            <Text style={styles.confirmDesc}>
              Are you sure you want to sign out of your Manshverse account?
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setSignOutModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dangerBtn}
                onPress={handleSignOut}
              >
                <Text style={styles.dangerBtnText}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <Modal visible={deleteModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Delete Account</Text>
            <Text style={styles.confirmDesc}>
              This permanently deletes your profile, conversations, memories, and artifacts. Type{" "}
              <Text style={{ color: "#fca5a5", fontWeight: "700" }}>DELETE</Text> to confirm.
            </Text>
            <TextInput
              style={[styles.input, { marginBottom: 18 }]}
              placeholder="Type DELETE"
              placeholderTextColor="#666"
              autoCapitalize="characters"
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
            />
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setDeleteModal(false)}
                disabled={deletingAccount}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.dangerBtn,
                  (deleteConfirmText.trim().toUpperCase() !== "DELETE" || deletingAccount) &&
                    styles.btnDisabled,
                ]}
                onPress={handleDeleteAccount}
                disabled={deleteConfirmText.trim().toUpperCase() !== "DELETE" || deletingAccount}
              >
                {deletingAccount ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.dangerBtnText}>Delete Forever</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 54 : 38,
    paddingBottom: 14,
    backgroundColor: THEME.colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    zIndex: 10,
  },
  topbarTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9,
    letterSpacing: 1.3,
    color: "#fff",
  },
  topbarBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: "#ccc",
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 48,
  },
  toast: {
    backgroundColor: "rgba(4, 120, 87, 0.95)",
    borderColor: "rgba(74, 222, 128, 0.3)",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    alignItems: "center",
  },
  toastText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 13,
    color: "#4ade80",
  },
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: "transparent",
    borderColor: THEME.colors.border,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderRadius: 0,
    paddingVertical: 22,
    paddingHorizontal: 2,
    marginBottom: 14,
  },
  heroKicker: {
    color: THEME.colors.accent,
    fontFamily: "monospace",
    fontSize: 8,
    letterSpacing: 1.1,
    marginBottom: 2,
  },
  avatarWrapper: {
    position: "relative",
  },
  avatarImage: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: THEME.colors.accent,
  },
  avatarPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 24,
    color: "#fff",
  },
  avatarOverlay: {
    position: "absolute",
    bottom: -2,
    right: -2,
    backgroundColor: "#000",
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  heroName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 24,
    letterSpacing: -0.8,
    color: THEME.colors.ink,
    marginBottom: 2,
  },
  heroEmail: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    color: THEME.colors.muted,
    marginBottom: 8,
  },
  badgesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 5,
  },
  badgeCreator: {
    backgroundColor: THEME.colors.accent,
  },
  badgeCreatorText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: "#ffffff",
  },
  badgePlan: {
    backgroundColor: THEME.colors.accentMuted,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
  },
  badgePlanText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: THEME.colors.accent,
  },
  badgeVerified: {
    backgroundColor: "rgba(74, 222, 128, 0.12)",
    borderColor: "rgba(74, 222, 128, 0.3)",
    borderWidth: 1,
  },
  badgeVerifiedText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: "#4ade80",
  },
  badgeUnverified: {
    backgroundColor: "rgba(251, 191, 36, 0.12)",
    borderColor: "rgba(251, 191, 36, 0.3)",
    borderWidth: 1,
  },
  badgeUnverifiedText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: "#fbbf24",
  },
  badgeText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
  },
  copyIdBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 46,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 24,
  },
  copyIdText: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 11.5,
    color: THEME.colors.muted,
  },
  section: {
    marginBottom: 24,
  },
  sectionLabel: {
    fontFamily: THEME.fonts.mono,
    fontSize: 10.5,
    letterSpacing: 1.2,
    color: THEME.colors.accentHover,
    marginBottom: 10,
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.md,
    padding: 16,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 12,
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  inlineActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
    color: "#fff",
  },
  smallBtn: {
    backgroundColor: THEME.colors.accent,
    minHeight: 46,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: THEME.radii.sm,
  },
  smallBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#ffffff",
  },
  btnDisabled: {
    opacity: 0.6,
  },
  verifyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(251, 191, 36, 0.08)",
    borderColor: "rgba(251, 191, 36, 0.2)",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginTop: 6,
  },
  verifyTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#fbbf24",
  },
  verifySubtitle: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: "#aaa",
    marginTop: 2,
  },
  verifyBtn: {
    backgroundColor: "rgba(251, 191, 36, 0.15)",
    borderColor: "rgba(251, 191, 36, 0.35)",
    borderWidth: 1,
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  verifyBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    color: "#fbbf24",
  },
  planCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  planName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 15,
    color: THEME.colors.accent,
  },
  upgradeBadge: {
    backgroundColor: "rgba(176, 28, 40, 0.16)",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  upgradeBadgeText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9,
    color: THEME.colors.accent,
  },
  planDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: THEME.colors.muted,
    marginTop: 4,
  },
  adminCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  adminIconBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "rgba(176, 28, 40, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  adminTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14.5,
    color: "#fff",
  },
  adminDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11.5,
    color: THEME.colors.muted,
    marginTop: 2,
  },
  secondaryBtn: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtnText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 13,
    color: "#fff",
  },
  linksCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 50,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  linkText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13.5,
    color: THEME.colors.ink,
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(239, 68, 68, 0.08)",
    borderColor: "rgba(239, 68, 68, 0.25)",
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 14,
    marginTop: 8,
  },
  signOutText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: "#fca5a5",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 24,
  },
  statBox: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.md,
    padding: 14,
  },
  statValue: {
    fontFamily: THEME.fonts.extraBold,
    fontSize: 22,
    color: THEME.colors.accent,
  },
  statLabel: {
    fontFamily: THEME.fonts.mono,
    fontSize: 9,
    letterSpacing: 0.9,
    color: THEME.colors.muted,
    marginTop: 4,
  },
  deleteAccountBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    marginTop: 10,
  },
  deleteAccountText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12.5,
    color: THEME.colors.quiet,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 20,
  },
  confirmTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 17,
    color: "#fff",
    marginBottom: 8,
  },
  confirmDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: THEME.colors.muted,
    marginBottom: 20,
  },
  confirmActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  cancelBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  cancelBtnText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.muted,
  },
  dangerBtn: {
    backgroundColor: "#ef4444",
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  dangerBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#fff",
  },
});
