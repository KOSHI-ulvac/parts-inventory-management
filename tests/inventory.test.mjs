import { test } from "node:test";
import assert from "node:assert/strict";
import { seedData, updateStock, savePart, deletePart, createTransfer, changeTransfer, saveUser } from "../lib/inventory.ts";

const stock = (data, id) => data.inventories.find(i => i.id === id).quantity;
test("入出庫の在庫数と履歴を更新し、不正な数量を拒否", () => {
  const data = seedData(), user = data.users[0];
  const after = updateStock(data, user, 1, "in", 2);
  assert.equal(stock(after, 1), stock(data, 1) + 2);
  assert.equal(after.stock_histories.length, data.stock_histories.length + 1);
  assert.equal(stock(updateStock(after, user, 1, "out", 3), 1), stock(data, 1) - 1);
  assert.throws(() => updateStock(data,user,1,"out",9999));
  assert.throws(() => updateStock(data,user,1,"in",0));
  assert.throws(() => updateStock(data,user,1,"in",1.5));
});
test("移動依頼・移動中は未反映、完了で双方の在庫と履歴が同時に更新される", () => {
  const data = seedData(), user = data.users[0];
  const requested = createTransfer(data,user,1,2,5);
  const id = requested.transfer_requests.at(-1).id;
  assert.equal(stock(requested,1),stock(data,1));
  const moving = changeTransfer(requested,user,id,"in_transit");
  assert.equal(stock(moving,1),stock(data,1));
  const completed = changeTransfer(moving,user,id,"completed");
  assert.equal(stock(completed,1),stock(data,1)-5);
  assert.equal(stock(completed,2),stock(data,2)+5);
  assert.equal(completed.stock_histories.length,data.stock_histories.length+2);
  assert.throws(() => changeTransfer(completed,user,id,"completed"));
  assert.throws(() => createTransfer(data,user,1,1,1));
  assert.throws(() => createTransfer(data,user,1,8,1));
});
test("在庫不足を完了直前に再確認する", () => {
  const data=seedData(),user=data.users[0];
  const requested=createTransfer(data,user,1,2,10);
  const id=requested.transfer_requests.at(-1).id;
  const moving=changeTransfer(requested,user,id,"in_transit");
  const depleted=updateStock(moving,user,1,"out",23);
  assert.throws(()=>changeTransfer(depleted,user,id,"completed"));
  assert.equal(stock(depleted,1),1);
});
test("部品の重複登録、未使用部品のみ削除、一般担当者の操作制限", () => {
  const data=seedData(), admin=data.users[0], staff=data.users[1];
  assert.throws(()=>savePart(data,admin,{part_number:"PT-101",name:"test",model:"test"}));
  assert.throws(()=>deletePart(data,admin,1));
  assert.throws(()=>savePart(data,staff,{part_number:"NEW",name:"test",model:"test"}));
  assert.throws(()=>updateStock(data,staff,2,"out",1));
  const after=savePart(data,admin,{part_number:"NEW",name:"テスト部品",model:"T-1"});
  const id=after.parts.at(-1).id;
  assert.equal(after.inventories.filter(i=>i.part_id===id).length,data.departments.length);
  assert.equal(deletePart(after,admin,id).parts.length,data.parts.length);
});
test("ユーザーID重複・一般担当者の権限変更を拒否", () => {
  const data=seedData(), admin=data.users[0], staff=data.users[1];
  const value={name:"テスト担当",login_id:"new",department_id:2,role:"staff"};
  const after=saveUser(data,admin,value);
  assert.equal(after.users.length,data.users.length+1);
  assert.throws(()=>saveUser(after,admin,value));
  assert.throws(()=>saveUser(data,staff,{...value,role:"admin"}, staff.id));
});
