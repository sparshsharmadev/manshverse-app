import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Alert,
  RefreshControl,
  Switch,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "../src/lib/supabase";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from "../src/lib/firestore";
import { getUsageDayKey } from "../src/lib/account";
import {
  calculatePlanExpiry,
  DEFAULT_PLAN_LIMITS,
  limitInputValue,
  MODEL_LIMIT_FIELDS,
  normalizePlanLimits,
  PLAN_ORDER,
  serializePlanLimits,
} from "../src/lib/plans";
import StarsBackground from "../src/components/StarsBackground";
import { THEME } from "../src/lib/theme";

const makeDrafts = (limits: any = DEFAULT_PLAN_LIMITS) => {
  const normalized = normalizePlanLimits(limits);
  const drafts: Record<string, Record<string, string>> = {};
  for (const planId of PLAN_ORDER) {
    drafts[planId] = {};
    for (const field of MODEL_LIMIT_FIELDS) {
      drafts[planId][field.key] = limitInputValue(normalized[planId][field.key]);
    }
  }
  return drafts;
};

export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"overview" | "users" | "limits" | "settings">("overview");

  // Analytics stats
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalConvs: 0,
    todayUsage: {} as Record<string, number>,
    planDist: { free: 0, pro: 0, ultra: 0, creator: 0 },
    activeToday: 0,
    paidUsers: 0,
    pendingRequests: [] as any[],
  });

  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [manualPlan, setManualPlan] = useState<"free" | "pro" | "ultra">("pro");
  const [manualDays, setManualDays] = useState("30");
  const [actionLoading, setActionLoading] = useState(false);

  // Limits
  const [limitDrafts, setLimitDrafts] = useState(makeDrafts(DEFAULT_PLAN_LIMITS));
  const [savingLimits, setSavingLimits] = useState(false);

  // Platform Settings
  const [platformSettings, setPlatformSettings] = useState({
    maintenanceMode: false,
    globalNotice: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Check user admin role
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u?.app_metadata?.role !== "admin") {
        Alert.alert("Access Denied", "Creator / Admin role is required.");
        router.replace("/(tabs)/chat");
      }
    });
  }, []);

  const loadData = useCallback(async () => {
    try {
      // 1. Fetch Users from profiles table
      const { data: profileRows } = await supabase.from("profiles").select("*");
      const userList = (profileRows || []).map((row: any) => ({
        id: row.id,
        ...(row.data || {}),
      }));
      setUsers(userList);

      // 2. Fetch platform settings
      const settingsSnap = await getDoc(doc(supabase, "settings", "platform"));
      if (settingsSnap.exists()) {
        const sData = settingsSnap.data();
        if (sData.planLimits) {
          setLimitDrafts(makeDrafts(sData.planLimits));
        }
        setPlatformSettings({
          maintenanceMode: Boolean(sData.maintenanceMode),
          globalNotice: sData.globalNotice || "",
        });
      }

      // 3. Fetch plan requests
      const { data: reqRows } = await supabase.from("plan_requests").select("*").order("created_at", { ascending: false });
      const requests = (reqRows || []).map((r: any) => ({
        id: r.id,
        ...(r.data || {}),
      }));

      // 4. Compute distributions & stats
      const planDist = { free: 0, pro: 0, ultra: 0, creator: 0 };
      let paidCount = 0;

      userList.forEach((u: any) => {
        const p = u.plan || "free";
        if (p === "pro") {
          planDist.pro++;
          paidCount++;
        } else if (p === "ultra") {
          planDist.ultra++;
          paidCount++;
        } else if (u.isCreator || u.role === "admin") {
          planDist.creator++;
        } else {
          planDist.free++;
        }
      });

      // 5. Fetch today's usage records
      const todayKey = getUsageDayKey();
      const { data: usageRows } = await supabase.from("daily_usage").select("*").eq("day", todayKey);
      const usageSummary: Record<string, number> = {};
      (usageRows || []).forEach((uRow: any) => {
        const data = uRow.data || {};
        for (const [k, v] of Object.entries(data)) {
          if (typeof v === "number") {
            usageSummary[k] = (usageSummary[k] || 0) + v;
          }
        }
      });

      // 6. Fetch total conversations count
      const { count: convCount } = await supabase.from("conversations").select("*", { count: "exact", head: true });

      setStats({
        totalUsers: userList.length,
        totalConvs: convCount || 0,
        todayUsage: usageSummary,
        planDist,
        activeToday: usageRows?.length || 0,
        paidUsers: paidCount,
        pendingRequests: requests.filter((r: any) => r.status === "pending"),
      });
    } catch (err: any) {
      console.warn("Analytics load error:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleApproveRequest = async (req: any) => {
    setActionLoading(true);
    try {
      const expiry = calculatePlanExpiry(30);
      await updateDoc(doc(supabase, "users", req.userId), {
        plan: req.requestedPlan,
        planExpiry: expiry.toISOString(),
      });
      await updateDoc(doc(supabase, "plan_requests", req.id), {
        status: "approved",
        reviewedAt: new Date().toISOString(),
      });
      Alert.alert("Approved", `Upgraded user to ${req.requestedPlan.toUpperCase()} (30 days).`);
      loadData();
    } catch {
      Alert.alert("Error", "Could not approve request.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectRequest = async (req: any) => {
    setActionLoading(true);
    try {
      await updateDoc(doc(supabase, "plan_requests", req.id), {
        status: "rejected",
        reviewedAt: new Date().toISOString(),
      });
      Alert.alert("Rejected", "Plan request marked rejected.");
      loadData();
    } catch {
      Alert.alert("Error", "Could not reject request.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleApplyUserPlan = async () => {
    if (!selectedUser?.id) return;
    setActionLoading(true);
    try {
      const days = Number(manualDays) || 30;
      const expiry = manualPlan === "free" ? null : calculatePlanExpiry(days).toISOString();
      await updateDoc(doc(supabase, "users", selectedUser.id), {
        plan: manualPlan,
        planExpiry: expiry,
      });
      Alert.alert("Success", `Updated user plan to ${manualPlan.toUpperCase()}.`);
      setSelectedUser(null);
      loadData();
    } catch {
      Alert.alert("Error", "Could not update user plan.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleBan = async () => {
    if (!selectedUser?.id) return;
    setActionLoading(true);
    try {
      const isBanned = Boolean(selectedUser.isBanned);
      await updateDoc(doc(supabase, "users", selectedUser.id), {
        isBanned: !isBanned,
      });
      Alert.alert("Success", `User ${isBanned ? "unbanned" : "suspended"}.`);
      setSelectedUser(null);
      loadData();
    } catch {
      Alert.alert("Error", "Could not update ban status.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveLimits = async () => {
    setSavingLimits(true);
    try {
      const normalized = normalizePlanLimits(limitDrafts);
      await setDoc(
        doc(supabase, "settings", "platform"),
        { planLimits: serializePlanLimits(normalized) },
        { merge: true }
      );
      Alert.alert("Saved", "Daily model limits saved across platform.");
    } catch {
      Alert.alert("Error", "Could not save plan limits.");
    } finally {
      setSavingLimits(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await setDoc(
        doc(supabase, "settings", "platform"),
        {
          maintenanceMode: platformSettings.maintenanceMode,
          globalNotice: platformSettings.globalNotice.trim(),
        },
        { merge: true }
      );
      Alert.alert("Saved", "Platform settings updated.");
    } catch {
      Alert.alert("Error", "Could not save platform settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      u.id.toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* Topbar */}
      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <View style={styles.topbarCenter}>
          <Text style={styles.topbarTitle}>Creator Analytics</Text>
          <Text style={styles.topbarSub}>Manshverse Admin Panel</Text>
        </View>
        <TouchableOpacity onPress={loadData} style={styles.refreshBtn}>
          <Ionicons name="refresh" size={18} color={THEME.colors.accent} />
        </TouchableOpacity>
      </View>

      {/* Tab Navigation */}
      <View style={styles.tabBar}>
        {(["overview", "users", "limits", "settings"] as const).map((t) => {
          const isActive = tab === t;
          return (
            <TouchableOpacity
              key={t}
              style={[styles.tabBtn, isActive && styles.tabBtnActive]}
              onPress={() => setTab(t)}
            >
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor={THEME.colors.accent}
          />
        }
      >
        {loading && !refreshing ? (
          <ActivityIndicator color={THEME.colors.accent} size="large" style={{ marginVertical: 40 }} />
        ) : tab === "overview" ? (
          /* ── OVERVIEW TAB ── */
          <View style={styles.tabContent}>
            {/* Stat Cards Grid */}
            <View style={styles.statGrid}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>TOTAL USERS</Text>
                <Text style={styles.statValue}>{stats.totalUsers}</Text>
                <Text style={styles.statSub}>{stats.activeToday} active today</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statLabel}>PAID USERS</Text>
                <Text style={[styles.statValue, { color: THEME.colors.accent }]}>
                  {stats.paidUsers}
                </Text>
                <Text style={styles.statSub}>Pro & Ultra tiers</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statLabel}>CONVERSATIONS</Text>
                <Text style={styles.statValue}>{stats.totalConvs}</Text>
                <Text style={styles.statSub}>Across all accounts</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statLabel}>PENDING UPGRADES</Text>
                <Text style={[styles.statValue, { color: "#fbbf24" }]}>
                  {stats.pendingRequests.length}
                </Text>
                <Text style={styles.statSub}>Awaiting verification</Text>
              </View>
            </View>

            {/* Today's Model Usage */}
            <Text style={styles.sectionHeader}>{"TODAY'S MODEL USAGE"}</Text>
            <View style={styles.card}>
              {MODEL_LIMIT_FIELDS.map((m) => {
                const count = stats.todayUsage[m.key] || 0;
                return (
                  <View key={m.key} style={styles.usageRow}>
                    <View style={styles.usageInfo}>
                      <View style={[styles.usageDot, { backgroundColor: m.color }]} />
                      <Text style={styles.usageName}>{m.short}</Text>
                    </View>
                    <Text style={styles.usageCount}>{count} messages</Text>
                  </View>
                );
              })}
            </View>

            {/* Pending Upgrade Requests */}
            <Text style={styles.sectionHeader}>PENDING UPGRADE REQUESTS</Text>
            {stats.pendingRequests.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.emptyText}>No pending plan upgrade requests.</Text>
              </View>
            ) : (
              stats.pendingRequests.map((req) => (
                <View key={req.id} style={styles.requestCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reqName}>{req.requesterName || "User"}</Text>
                    <Text style={styles.reqEmail}>{req.requesterEmail}</Text>
                    <Text style={styles.reqPlan}>
                      Requested: <Text style={{ color: THEME.colors.accent }}>{req.requestedPlan.toUpperCase()}</Text> · ₹{req.amount}
                    </Text>
                    {req.utr ? <Text style={styles.reqUtr}>UTR: {req.utr}</Text> : null}
                  </View>

                  <View style={styles.reqActions}>
                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={() => handleApproveRequest(req)}
                      disabled={actionLoading}
                    >
                      <Ionicons name="checkmark" size={16} color="#ffffff" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.rejectBtn}
                      onPress={() => handleRejectRequest(req)}
                      disabled={actionLoading}
                    >
                      <Ionicons name="close" size={16} color="#fca5a5" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : tab === "users" ? (
          /* ── USERS TAB ── */
          <View style={styles.tabContent}>
            {/* Search */}
            <View style={styles.searchWrapper}>
              <Ionicons name="search" size={16} color="#666" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search user name or email..."
                placeholderTextColor="#666"
                value={userSearch}
                onChangeText={setUserSearch}
              />
            </View>

            <View style={styles.usersList}>
              {filteredUsers.map((u) => (
                <TouchableOpacity
                  key={u.id}
                  style={styles.userRow}
                  onPress={() => {
                    setSelectedUser(u);
                    setManualPlan(u.plan || "free");
                  }}
                >
                  <View style={styles.userRowAvatar}>
                    <Text style={styles.userRowAvatarText}>
                      {(u.name || u.email || "U").charAt(0).toUpperCase()}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.userRowName}>{u.name || "User"}</Text>
                    <Text style={styles.userRowEmail}>{u.email}</Text>
                  </View>

                  <View style={styles.userPlanTag}>
                    <Text style={styles.userPlanTagText}>{(u.plan || "free").toUpperCase()}</Text>
                  </View>

                  {u.isBanned ? (
                    <View style={styles.bannedTag}>
                      <Text style={styles.bannedTagText}>BANNED</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : tab === "limits" ? (
          /* ── LIMITS TAB ── */
          <View style={styles.tabContent}>
            <Text style={styles.sectionHeader}>CONFIGURE DAILY MESSAGE LIMITS</Text>
            <Text style={styles.sectionDesc}>
              {"Leave empty or enter 'inf' for unlimited usage."}
            </Text>

            {PLAN_ORDER.map((planId) => (
              <View key={planId} style={styles.limitCard}>
                <Text style={styles.limitPlanTitle}>{planId.toUpperCase()} PLAN</Text>
                {MODEL_LIMIT_FIELDS.map((m) => (
                  <View key={m.key} style={styles.limitRow}>
                    <Text style={styles.limitModelName}>{m.short}</Text>
                    <TextInput
                      style={styles.limitInput}
                      placeholder="∞"
                      placeholderTextColor="#555"
                      keyboardType="numeric"
                      value={limitDrafts[planId]?.[m.key] || ""}
                      onChangeText={(val) => {
                        setLimitDrafts((prev) => ({
                          ...prev,
                          [planId]: {
                            ...prev[planId],
                            [m.key]: val,
                          },
                        }));
                      }}
                    />
                  </View>
                ))}
              </View>
            ))}

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleSaveLimits}
              disabled={savingLimits}
            >
              {savingLimits ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Save Plan Limits ↗</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          /* ── SETTINGS TAB ── */
          <View style={styles.tabContent}>
            <Text style={styles.sectionHeader}>PLATFORM CONTROLS</Text>

            <View style={styles.card}>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Maintenance Mode</Text>
                  <Text style={styles.switchDesc}>
                    When active, non-admin users will see the maintenance screen.
                  </Text>
                </View>
                <Switch
                  value={platformSettings.maintenanceMode}
                  onValueChange={(val) =>
                    setPlatformSettings((p) => ({ ...p, maintenanceMode: val }))
                  }
                  trackColor={{ false: "#333", true: THEME.colors.accent }}
                  thumbColor="#fff"
                />
              </View>

              <View style={styles.noticeBox}>
                <Text style={styles.fieldLabel}>Global Notice Banner</Text>
                <TextInput
                  style={[styles.input, { minHeight: 70 }]}
                  placeholder="Optional announcement banner displayed on web & mobile..."
                  placeholderTextColor="#666"
                  multiline
                  value={platformSettings.globalNotice}
                  onChangeText={(txt) =>
                    setPlatformSettings((p) => ({ ...p, globalNotice: txt }))
                  }
                />
              </View>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveSettings}
                disabled={savingSettings}
              >
                {savingSettings ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Update Settings</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* User Detail & Control Modal */}
      <Modal visible={Boolean(selectedUser)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>{selectedUser?.name || "User"}</Text>
                <Text style={styles.modalEmail}>{selectedUser?.email}</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedUser(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.fieldLabel}>Assign Plan Tier</Text>
              <View style={styles.planSelectorRow}>
                {(["free", "pro", "ultra"] as const).map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.planSelectBtn, manualPlan === p && styles.planSelectBtnActive]}
                    onPress={() => setManualPlan(p)}
                  >
                    <Text style={[styles.planSelectText, manualPlan === p && styles.planSelectTextActive]}>
                      {p.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {manualPlan !== "free" && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabel}>Duration (Days)</Text>
                  <TextInput
                    style={styles.input}
                    value={manualDays}
                    onChangeText={setManualDays}
                    keyboardType="numeric"
                  />
                </View>
              )}

              <TouchableOpacity
                style={[styles.saveBtn, { marginTop: 18 }]}
                onPress={handleApplyUserPlan}
                disabled={actionLoading}
              >
                <Text style={styles.saveBtnText}>Apply Plan Changes</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.banBtn,
                  selectedUser?.isBanned ? styles.unbanBtn : null,
                ]}
                onPress={handleToggleBan}
                disabled={actionLoading}
              >
                <Text style={[styles.banBtnText, selectedUser?.isBanned && { color: "#4ade80" }]}>
                  {selectedUser?.isBanned ? "Unban Account" : "Suspend Account (Ban)"}
                </Text>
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
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: THEME.colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  topbarCenter: {
    alignItems: "center",
  },
  topbarTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
  },
  topbarSub: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: THEME.colors.muted,
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: THEME.colors.surfaceSubtle,
    padding: 3,
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 6,
  },
  tabBtnActive: {
    backgroundColor: THEME.colors.accent,
  },
  tabText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 11.5,
    color: THEME.colors.muted,
  },
  tabTextActive: {
    fontFamily: THEME.fonts.bold,
    color: "#ffffff",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 50,
  },
  tabContent: {
    gap: 16,
  },
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statCard: {
    width: "48%",
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  statLabel: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    letterSpacing: 1,
    color: THEME.colors.quiet,
  },
  statValue: {
    fontFamily: THEME.fonts.bold,
    fontSize: 26,
    color: "#fff",
    marginVertical: 4,
  },
  statSub: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: THEME.colors.muted,
  },
  sectionHeader: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginTop: 6,
  },
  sectionDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12,
    color: THEME.colors.muted,
    marginBottom: 6,
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  usageRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
  },
  usageInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  usageDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  usageName: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.ink,
  },
  usageCount: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#fff",
  },
  emptyText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: THEME.colors.muted,
  },
  requestCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  reqName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: "#fff",
  },
  reqEmail: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11.5,
    color: THEME.colors.muted,
  },
  reqPlan: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12,
    color: THEME.colors.ink,
    marginTop: 4,
  },
  reqUtr: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: THEME.colors.quiet,
  },
  reqActions: {
    flexDirection: "row",
    gap: 8,
  },
  approveBtn: {
    backgroundColor: THEME.colors.accent,
    width: 34,
    height: 34,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  rejectBtn: {
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderColor: "rgba(239, 68, 68, 0.3)",
    borderWidth: 1,
    width: 34,
    height: 34,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0a0a0a",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    color: "#fff",
  },
  usersList: {
    gap: 8,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  userRowAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: THEME.colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  userRowAvatarText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#fff",
  },
  userRowName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13.5,
    color: "#fff",
  },
  userRowEmail: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: THEME.colors.muted,
  },
  userPlanTag: {
    backgroundColor: "rgba(176, 28, 40, 0.14)",
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  userPlanTagText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: THEME.colors.accent,
  },
  bannedTag: {
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  bannedTagText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9,
    color: "#fca5a5",
  },
  limitCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  limitPlanTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    letterSpacing: 1,
    color: THEME.colors.accent,
    marginBottom: 10,
  },
  limitRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  limitModelName: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.ink,
  },
  limitInput: {
    backgroundColor: "#0a0a0a",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 6,
    width: 75,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#fff",
    textAlign: "center",
  },
  saveBtn: {
    backgroundColor: THEME.colors.accent,
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: "center",
  },
  saveBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13.5,
    color: "#ffffff",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  switchTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: "#fff",
  },
  switchDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11.5,
    color: THEME.colors.muted,
    marginTop: 2,
  },
  noticeBox: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 12,
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  input: {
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#0e0c12",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    padding: 20,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    paddingBottom: 14,
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
  },
  modalEmail: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12,
    color: THEME.colors.muted,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalBody: {
    gap: 12,
  },
  planSelectorRow: {
    flexDirection: "row",
    gap: 8,
  },
  planSelectBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 6,
    backgroundColor: THEME.colors.surface,
    alignItems: "center",
  },
  planSelectBtnActive: {
    backgroundColor: THEME.colors.accent,
  },
  planSelectText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    color: THEME.colors.muted,
  },
  planSelectTextActive: {
    color: "#ffffff",
  },
  banBtn: {
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    borderColor: "rgba(239, 68, 68, 0.3)",
    borderWidth: 1,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  unbanBtn: {
    backgroundColor: "rgba(74, 222, 128, 0.1)",
    borderColor: "rgba(74, 222, 128, 0.3)",
  },
  banBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#fca5a5",
  },
});
