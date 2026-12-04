import type { RealtimeChannel } from "@supabase/supabase-js";
import type { AppData } from "../domain/types";
import { getFormattingPreferences } from "../domain/formatters";
import { migrateAppData } from "../domain/migrations";
import { supabase } from "./supabase";

export type CloudDataRecord = {
  payload: AppData;
  revision: number;
  updated_at: string;
};

export type HouseholdDataRecord = CloudDataRecord & {
  household_id: string;
  updated_by: string | null;
};

export type HouseholdMembership = {
  user_id?: string;
  role: "owner" | "member";
  joined_at: string;
  households:
    | { id: string; name: string; created_at: string }
    | { id: string; name: string; created_at: string }[]
    | null;
};

export type GroupMember = {
  user_id: string;
  email: string | null;
  display_name: string | null;
  role: "owner" | "member";
  joined_at: string;
};

export type AccountDeletionBlocker = {
  householdId: string;
  householdName: string;
  otherMembers: GroupMember[];
};

export async function bootstrapPersonalCloud(
  localData: AppData,
): Promise<CloudDataRecord> {
  const { data, error } = await supabase.rpc("bootstrap_user_data", {
    initial_payload: migrateAppData(localData),
  });
  if (error) throw error;
  return { ...data, payload: migrateAppData(data.payload) } as CloudDataRecord;
}

export async function loadPersonalCloud(): Promise<CloudDataRecord> {
  const { data, error } = await supabase
    .from("user_data")
    .select("*")
    .single();
  if (error) throw error;
  return { ...data, payload: migrateAppData(data.payload) } as CloudDataRecord;
}

export async function loadPersonalCloudMaybe(): Promise<CloudDataRecord | null> {
  const { data, error } = await supabase
    .from("user_data")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { ...data, payload: migrateAppData(data.payload) } as CloudDataRecord;
}

export async function savePersonalCloud(
  payload: AppData,
  revision: number,
): Promise<CloudDataRecord> {
  const { data, error } = await supabase.rpc("update_user_data", {
    next_payload: migrateAppData(payload),
    expected_revision: revision,
  });
  if (error) throw error;
  return { ...data, payload: migrateAppData(data.payload) } as CloudDataRecord;
}

export function subscribeToPersonalCloud(
  userId: string,
  onChange: (record: CloudDataRecord) => void,
): RealtimeChannel {
  return supabase
    .channel(`personal-cloud:${userId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "user_data",
        filter: `user_id=eq.${userId}`,
      },
      (event) => {
        const row = event.new as CloudDataRecord;
        onChange({ ...row, payload: migrateAppData(row.payload) });
      },
    )
    .subscribe();
}

export async function createHousehold(
  name: string,
  localData: AppData,
): Promise<string> {
  const { data, error } = await supabase.rpc("create_household", {
    household_name: name,
    initial_payload: migrateAppData(localData),
  });
  if (error) throw error;
  return data as string;
}

export async function getMyHouseholds(
  userId: string,
): Promise<HouseholdMembership[]> {
  const { data, error } = await supabase
    .from("household_members")
    .select("user_id, role, joined_at, households(id, name, created_at)")
    .eq("user_id", userId)
    .order("joined_at", { ascending: true });
  if (error) throw error;
  return (data || []) as HouseholdMembership[];
}

export async function loadHouseholdData(
  householdId: string,
): Promise<HouseholdDataRecord> {
  const { data, error } = await supabase
    .from("household_data")
    .select("*")
    .eq("household_id", householdId)
    .single();
  if (error) throw error;
  return {
    ...data,
    payload: migrateAppData(data.payload),
  } as HouseholdDataRecord;
}

export async function saveHouseholdData(
  householdId: string,
  payload: AppData,
  revision: number,
): Promise<HouseholdDataRecord> {
  const { data, error } = await supabase.rpc("update_household_data", {
    target_household: householdId,
    next_payload: migrateAppData(payload),
    expected_revision: revision,
  });
  if (error) throw error;
  return {
    ...data,
    payload: migrateAppData(data.payload),
  } as HouseholdDataRecord;
}

export async function createGroupInviteCode(
  householdId: string,
): Promise<string> {
  const { data, error } = await supabase.rpc("create_group_invite_code", {
    target_household: householdId,
  });
  if (error) throw error;
  return data as string;
}

export async function acceptGroupInviteCode(code: string): Promise<string> {
  const { data, error } = await supabase.rpc("redeem_group_invite_code", {
    raw_code: code,
  });

  if (error) throw error;

  const isEn = getFormattingPreferences().locale === "en";
  const result = data as
    | { status: "ok"; household_id: string }
    | { status: "invalid" }
    | { status: "locked"; retry_after_seconds?: number };

  if (result.status === "ok") {
    return result.household_id;
  }
  if (result.status === "locked") {
    const minutes = Math.max(
      1,
      Math.ceil((result.retry_after_seconds ?? 900) / 60),
    );
    throw new Error(
      isEn
        ? `Too many failed attempts. Try again in about ${minutes} min.`
        : `For mange feil forsøk. Prøv igjen om ca. ${minutes} min.`,
    );
  }
  throw new Error(
    isEn
      ? "The invite code is invalid or expired."
      : "Invitasjonskoden er ugyldig eller utløpt.",
  );
}

export async function renameGroup(
  householdId: string,
  name: string,
): Promise<void> {
  const { error } = await supabase.rpc("rename_household", {
    target_household: householdId,
    next_name: name,
  });
  if (error) throw error;
}

export async function getGroupMembers(
  householdId: string,
): Promise<GroupMember[]> {
  const { data, error } = await supabase.rpc("get_group_members", {
    target_household: householdId,
  });
  if (error) throw error;
  return (data || []) as GroupMember[];
}

export async function removeGroupMember(
  householdId: string,
  userId: string,
): Promise<void> {
  const { error } = await supabase.rpc("remove_group_member", {
    target_household: householdId,
    target_user: userId,
  });
  if (error) throw error;
}

export async function transferHouseholdOwnership(
  householdId: string,
  newOwnerUserId: string,
): Promise<void> {
  const { error } = await supabase.rpc("transfer_household_ownership", {
    target_household: householdId,
    new_owner: newOwnerUserId,
  });
  if (error) throw error;
}

export async function getAccountDeletionBlockers(
  userId: string,
): Promise<AccountDeletionBlocker[]> {
  const memberships = await getMyHouseholds(userId);
  const owned = memberships.filter((m) => m.role === "owner");
  const blockers: AccountDeletionBlocker[] = [];

  for (const membership of owned) {
    const rawHousehold = Array.isArray(membership.households)
      ? membership.households[0]
      : membership.households;
    if (!rawHousehold?.id) continue;
    const members = await getGroupMembers(rawHousehold.id);
    const otherMembers = members.filter(
      (member) => member.user_id !== userId && member.role !== "owner",
    );
    if (otherMembers.length > 0) {
      blockers.push({
        householdId: rawHousehold.id,
        householdName: rawHousehold.name,
        otherMembers,
      });
    }
  }

  return blockers;
}

export async function deleteGroup(householdId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_household", {
    target_household: householdId,
  });
  if (error) throw error;
}

export async function leaveHousehold(householdId: string): Promise<void> {
  const { error } = await supabase.rpc("leave_household", {
    target_household: householdId,
  });
  if (error) throw error;
}

export function subscribeToHousehold(
  householdId: string,
  onChange: (record: HouseholdDataRecord) => void,
): RealtimeChannel {
  return supabase
    .channel(`household:${householdId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "household_data",
        filter: `household_id=eq.${householdId}`,
      },
      (event) => {
        const row = event.new as HouseholdDataRecord;
        onChange({ ...row, payload: migrateAppData(row.payload) });
      },
    )
    .subscribe();
}

export async function removeRealtimeChannel(
  channel: RealtimeChannel,
): Promise<void> {
  await supabase.removeChannel(channel);
}
