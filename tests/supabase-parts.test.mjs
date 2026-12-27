import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { readParts, createPart, updatePart, removePart } from "../lib/supabase-parts.ts";

const record = { id: 7, part_number:"PT-TEST", name:"テスト部品", model:"TEST", created_at:"2026-12-27T00:00:00Z" };
function setup(responses) {
  const calls = [];
  const client = createClient("http://localhost:54321", "test-publishable-key", {
    auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
    global: {fetch: async (input, init) => {
      calls.push({url:new URL(typeof input === "string" ? input : input.url), method:init?.method ?? "GET", body:init?.body ? JSON.parse(init.body) : undefined});
      const next = responses.shift();
      assert.ok(next, "Unexpected fetch");
      return new Response(JSON.stringify(next.body), {status:next.status ?? 200, headers:{"Content-Type":"application/json"}});
    }}
  });
  return {client,calls};
}

test("Supabase部品CRUDが正しいテーブル・メソッド・IDを使用する", async () => {
  const {client,calls} = setup([{body:[record]}, {body:record,status:201}, {body:{...record,name:"更新済み"}}, {body:{id:7}}]);
  assert.deepEqual(await readParts(client), [record]);
  assert.deepEqual(await createPart(client, {part_number:" PT-TEST ",name:"テスト部品",model:"TEST"}),record);
  assert.equal((await updatePart(client,7,{part_number:"PT-TEST",name:"更新済み",model:"TEST"})).name,"更新済み");
  await removePart(client,7);
  assert.deepEqual(calls.map(c=>c.method),["GET","POST","PATCH","DELETE"]);
  for(const c of calls) assert.equal(c.url.pathname,"/rest/v1/parts");
  assert.equal(calls[0].url.searchParams.get("order"),"part_number.asc");
  assert.equal(calls[1].body.part_number,"PT-TEST");
  assert.equal(calls[2].url.searchParams.get("id"),"eq.7");
  assert.equal(calls[3].url.searchParams.get("id"),"eq.7");
});
test("空欄は送信せず、一意制約と外部キー制約エラーを明示する", async () => {
 const {client,calls} = setup([{body:{code:"23505",message:"duplicate"},status:409},{body:{code:"23503",message:"foreign key"},status:409}]);
 await assert.rejects(createPart(client,{part_number:"",name:"test",model:"test"}),/すべて/);
 assert.equal(calls.length,0);
 await assert.rejects(createPart(client,{part_number:"PT-TEST",name:"test",model:"test"}),/同じ部品番号/);
 await assert.rejects(removePart(client,7),/関連情報/);
});
