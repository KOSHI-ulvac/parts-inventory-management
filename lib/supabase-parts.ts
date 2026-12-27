import type { SupabaseClient } from "@supabase/supabase-js";
import type { Part } from "./inventory";

export type PartValues = Pick<Part, "part_number" | "name" | "model">;
const fields = "id,part_number,name,model,created_at";
function validate(values: PartValues): PartValues {
  const part_number = values.part_number.trim();
  const name = values.name.trim();
  const model = values.model.trim();
  if (!part_number || !name || !model) throw new Error("すべての項目を入力してください。");
  if (part_number.length > 50 || name.length > 100 || model.length > 100) throw new Error("入力可能な文字数を超えています。");
  return { part_number, name, model };
}
function fail(error: { message: string; code?: string }): never {
  if (error.code === "23505") throw new Error("同じ部品番号が登録されています。");
  if (error.code === "23503") throw new Error("在庫などの関連情報がある部品は削除できません。");
  if (error.code === "42501") throw new Error("この操作は許可されていません。管理者権限を確認してください。");
  throw new Error(error.message);
}

// Read
export async function readParts(client: SupabaseClient): Promise<Part[]> {
  const { data, error } = await client.from("parts").select(fields).order("part_number");
  if (error) fail(error);
  return (data ?? []) as Part[];
}
// Create
export async function createPart(client: SupabaseClient, values: PartValues): Promise<Part> {
  const { data, error } = await client.from("parts").insert(validate(values)).select(fields).single();
  if (error) fail(error);
  return data as Part;
}
// Update
export async function updatePart(client: SupabaseClient, id: number, values: PartValues): Promise<Part> {
  const { data, error } = await client.from("parts").update(validate(values)).eq("id", id).select(fields).single();
  if (error) fail(error);
  return data as Part;
}
// Delete
export async function removePart(client: SupabaseClient, id: number): Promise<void> {
  const { error } = await client.from("parts").delete().eq("id", id).select("id").single();
  if (error) fail(error);
}
