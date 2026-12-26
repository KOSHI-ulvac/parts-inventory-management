export type Department = { id: number; name: string; location: string; created_at: string };
export type User = { id: number; department_id: number; name: string; login_id: string; role: "admin" | "staff" };
export type Part = { id: number; part_number: string; name: string; model: string; created_at: string };
export type Inventory = { id: number; part_id: number; department_id: number; quantity: number; minimum_stock: number; updated_at: string };
export type StockHistory = { id: number; inventory_id: number; user_id: number; stock_type: "in" | "out"; quantity: number; created_at: string };
export type TransferStatus = "pending" | "in_transit" | "completed" | "rejected";
export type Transfer = { id: number; source_inventory_id: number; target_inventory_id: number; user_id: number; quantity: number; status: TransferStatus; created_at: string };
export type Data = { departments: Department[]; users: User[]; parts: Part[]; inventories: Inventory[]; stock_histories: StockHistory[]; transfer_requests: Transfer[] };

export const statusLabels: Record<TransferStatus, string> = {
  pending: "依頼中", in_transit: "移動中", completed: "完了", rejected: "却下"
};
const nextId = (items: { id: number }[]) => Math.max(0, ...items.map(item => item.id)) + 1;
const now = () => new Date().toISOString();

export function seedData(): Data {
  const created_at = "2026-12-24T00:00:00.000Z";
  const departments = [
    ["東京技術部", "東京都"], ["大阪サービス部", "大阪府"], ["福岡メンテナンス部", "福岡県"],
    ["北海道サービス部", "北海道"], ["東北技術部", "宮城県"], ["中部技術部", "愛知県"]
  ].map(([name, location], index) => ({ id: index + 1, name, location, created_at }));
  const parts = [
    ["PT-101", "冷却ファンユニット", "CF-200"], ["PT-102", "温度センサー", "TS-100"],
    ["PT-103", "真空ポンプ", "VP-300"], ["PT-104", "制御基板", "PCB-01"],
    ["PT-105", "電磁バルブ", "SV-200"], ["PT-106", "圧力センサー", "PS-100"],
    ["PT-107", "Oリング", "OR-50"], ["PT-108", "電源ユニット", "PU-100"]
  ].map(([part_number, name, model], index) => ({ id: index + 1, part_number, name, model, created_at }));
  const quantities = [
    [24, 12, 6, 8, 10, 15], [2, 16, 11, 9, 0, 6], [5, 8, 4, 6, 3, 7],
    [7, 5, 3, 0, 4, 6], [21, 10, 9, 7, 15, 6], [8, 10, 6, 7, 9, 3],
    [50, 36, 28, 22, 18, 40], [8, 7, 4, 3, 5, 6]
  ];
  const inventories = parts.flatMap((part, p) => departments.map((dept, d) => ({
    id: p * departments.length + d + 1, part_id: part.id, department_id: dept.id,
    quantity: quantities[p][d], minimum_stock: part.id === 7 ? 10 : [3, 4, 8].includes(part.id) ? 3 : 5,
    updated_at: created_at
  })));
  return {
    departments, parts, inventories,
    users: [
      { id: 1, department_id: 1, name: "デモ管理者", login_id: "demo01", role: "admin" },
      { id: 2, department_id: 1, name: "東京担当者", login_id: "demo02", role: "staff" },
      { id: 3, department_id: 2, name: "大阪担当者", login_id: "demo03", role: "staff" }
    ],
    stock_histories: [
      { id: 1, inventory_id: 1, user_id: 1, stock_type: "in", quantity: 10, created_at: "2026-12-25T01:30:00.000Z" },
      { id: 2, inventory_id: 8, user_id: 3, stock_type: "out", quantity: 2, created_at: "2026-12-25T05:20:00.000Z" },
      { id: 3, inventory_id: 37, user_id: 1, stock_type: "in", quantity: 20, created_at: "2026-12-26T00:50:00.000Z" }
    ],
    transfer_requests: [
      { id: 1, source_inventory_id: 8, target_inventory_id: 7, user_id: 2, quantity: 4, status: "pending", created_at: "2026-12-26T02:00:00.000Z" },
      { id: 2, source_inventory_id: 1, target_inventory_id: 2, user_id: 3, quantity: 2, status: "in_transit", created_at: "2026-12-25T04:00:00.000Z" }
    ]
  };
}

function positive(quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error("数量は1以上の整数で入力してください。");
}
function getInventory(data: Data, id: number) {
  const row = data.inventories.find(i => i.id === id);
  if (!row) throw new Error("対象の在庫が見つかりません。");
  return row;
}
function admin(user: User) {
  if (user.role !== "admin") throw new Error("管理者のみ操作できます。");
}
export function updateStock(data: Data, user: User, inventoryId: number, type: "in" | "out", quantity: number): Data {
  positive(quantity);
  const inv = getInventory(data, inventoryId);
  if (user.role !== "admin" && inv.department_id !== user.department_id) throw new Error("所属部署の在庫のみ更新できます。");
  if (type === "out" && quantity > inv.quantity) throw new Error("在庫数量が不足しています。");
  const timestamp = now();
  return {
    ...data,
    inventories: data.inventories.map(i => i.id === inv.id ? { ...i, quantity: i.quantity + (type === "in" ? quantity : -quantity), updated_at: timestamp } : i),
    stock_histories: [...data.stock_histories, { id: nextId(data.stock_histories), inventory_id: inv.id, user_id: user.id, stock_type: type, quantity, created_at: timestamp }]
  };
}
export function savePart(data: Data, user: User, values: Pick<Part, "part_number" | "name" | "model">, id?: number): Data {
  admin(user);
  const part_number = values.part_number.trim(), name = values.name.trim(), model = values.model.trim();
  if (!part_number || !name || !model) throw new Error("すべての項目を入力してください。");
  if (data.parts.some(p => p.id !== id && p.part_number.toLowerCase() === part_number.toLowerCase())) throw new Error("同じ部品番号がすでに登録されています。");
  if (id !== undefined) {
    if (!data.parts.some(p => p.id === id)) throw new Error("部品が見つかりません。");
    return { ...data, parts: data.parts.map(p => p.id === id ? { ...p, part_number, name, model } : p) };
  }
  const part_id = nextId(data.parts);
  const timestamp = now();
  const first = nextId(data.inventories);
  return {
    ...data,
    parts: [...data.parts, { id: part_id, part_number, name, model, created_at: timestamp }],
    inventories: [...data.inventories, ...data.departments.map((d, index) => ({
      id: first + index, part_id, department_id: d.id, quantity: 0, minimum_stock: 5, updated_at: timestamp
    }))]
  };
}
export function deletePart(data: Data, user: User, id: number): Data {
  admin(user);
  const rows = data.inventories.filter(i => i.part_id === id);
  const ids = new Set(rows.map(i => i.id));
  if (rows.some(i => i.quantity > 0) || data.stock_histories.some(h => ids.has(h.inventory_id)) ||
      data.transfer_requests.some(t => ids.has(t.source_inventory_id) || ids.has(t.target_inventory_id))) {
    throw new Error("在庫や履歴のある部品は削除できません。");
  }
  return { ...data, parts: data.parts.filter(p => p.id !== id), inventories: data.inventories.filter(i => i.part_id !== id) };
}
export function createTransfer(data: Data, user: User, sourceId: number, targetId: number, quantity: number): Data {
  positive(quantity);
  const source = getInventory(data, sourceId), target = getInventory(data, targetId);
  if (source.part_id !== target.part_id || source.department_id === target.department_id) throw new Error("同じ部品について異なる部署を指定してください。");
  if (user.role !== "admin" && target.department_id !== user.department_id) throw new Error("移動先はご自身の所属部署にしてください。");
  if (source.quantity < quantity) throw new Error("移動元の在庫数量が不足しています。");
  return { ...data, transfer_requests: [...data.transfer_requests, {
    id: nextId(data.transfer_requests), source_inventory_id: sourceId, target_inventory_id: targetId, user_id: user.id, quantity, status: "pending", created_at: now()
  }] };
}
export function allowedTransitions(status: TransferStatus): TransferStatus[] {
  return status === "pending" ? ["in_transit", "rejected"] : status === "in_transit" ? ["completed", "rejected"] : [];
}
export function changeTransfer(data: Data, user: User, id: number, status: TransferStatus): Data {
  const request = data.transfer_requests.find(t => t.id === id);
  if (!request) throw new Error("移動依頼が見つかりません。");
  const source = getInventory(data, request.source_inventory_id), target = getInventory(data, request.target_inventory_id);
  if (user.role !== "admin" && source.department_id !== user.department_id) throw new Error("移動元の担当者または管理者のみ更新できます。");
  if (!allowedTransitions(request.status).includes(status)) throw new Error("このステータスに変更することはできません。");
  const transfer_requests = data.transfer_requests.map(t => t.id === id ? { ...t, status } : t);
  if (status !== "completed") return { ...data, transfer_requests };
  if (source.quantity < request.quantity) throw new Error("移動元の在庫数量が不足しています。");
  const timestamp = now();
  const historyId = nextId(data.stock_histories);
  return {
    ...data, transfer_requests,
    inventories: data.inventories.map(i => i.id === source.id ? { ...i, quantity: i.quantity - request.quantity, updated_at: timestamp }
      : i.id === target.id ? { ...i, quantity: i.quantity + request.quantity, updated_at: timestamp } : i),
    stock_histories: [...data.stock_histories,
      { id: historyId, inventory_id: source.id, user_id: user.id, stock_type: "out", quantity: request.quantity, created_at: timestamp },
      { id: historyId + 1, inventory_id: target.id, user_id: user.id, stock_type: "in", quantity: request.quantity, created_at: timestamp }]
  };
}
export function saveUser(data: Data, actor: User, value: Omit<User, "id">, id?: number): Data {
  admin(actor);
  const name = value.name.trim(), login_id = value.login_id.trim();
  if (!name || !login_id || !data.departments.some(d => d.id === value.department_id) || !["admin", "staff"].includes(value.role)) throw new Error("氏名、ログインID、部署、権限を確認してください。");
  if (data.users.some(u => u.id !== id && u.login_id.toLowerCase() === login_id.toLowerCase())) throw new Error("同じログインIDがすでに登録されています。");
  if (id === actor.id && value.role !== "admin") throw new Error("ログイン中の管理者自身の権限は変更できません。");
  if (id !== undefined && !data.users.some(u => u.id === id)) throw new Error("ユーザーが見つかりません。");
  const user = { ...value, name, login_id, id: id ?? nextId(data.users) };
  return { ...data, users: id === undefined ? [...data.users, user] : data.users.map(u => u.id === id ? user : u) };
}
