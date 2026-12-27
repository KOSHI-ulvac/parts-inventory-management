"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "../../lib/supabase";
import { createPart, readParts, updatePart, removePart, type PartValues } from "../../lib/supabase-parts";
import type { Part } from "../../lib/inventory";

const blank: PartValues = { part_number: "", name: "", model: "" };
const errorText = (e: unknown) => e instanceof Error ? e.message : "処理に失敗しました。";

export default function SupabasePartsPage() {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [starting, setStarting] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [profile, setProfile] = useState<{ name: string; role: string } | null>(null);
  const [rows, setRows] = useState<Part[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [form, setForm] = useState<PartValues>(blank);
  const [editing, setEditing] = useState<number | null>(null);
  const [keyword, setKeyword] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const uid = session?.user.id;

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    try {
      const c = getSupabaseClient();
      if (!c) { setStarting(false); return; }
      setClient(c);
      setConfigured(true);
      const { data: { subscription } } = c.auth.onAuthStateChange((_event, current) => {
        if (active) { setSession(current); setStarting(false); }
      });
      unsubscribe = () => subscription.unsubscribe();
    } catch (e) {
      setNotice({ text: errorText(e), error: true });
      setStarting(false);
    }
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    let active = true;
    setProfile(null);
    setRows([]);
    setConnected(false);
    setForm(blank);
    setEditing(null);
    if (!client || !uid) { setLoading(false); return; }
    setLoading(true);
    void (async () => {
      try {
        const { data, error } = await client.from("users").select("name,role").eq("auth_user_id", uid).maybeSingle();
        if (error) throw new Error(error.message);
        if (!data || data.role !== "admin") throw new Error("管理者権限が設定されていません。");
        const parts = await readParts(client);
        if (active) {
          setProfile(data);
          setRows(parts);
          setConnected(true);
        }
      } catch (e) {
        if (active) setNotice({ text: errorText(e), error: true });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [client, uid]);

  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!client || busy) return;
    setBusy(true); setNotice(null);
    try {
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message);
      setPassword("");
    } catch (e) {
      setNotice({ text: errorText(e), error: true });
    } finally { setBusy(false); }
  }
  async function signOut() {
    if (!client || busy) return;
    setBusy(true); setNotice(null);
    try {
      const { error } = await client.auth.signOut();
      if (error) throw new Error(error.message);
      setRows([]); setProfile(null); setConnected(false);
    } catch (e) { setNotice({ text: errorText(e), error: true }); }
    finally { setBusy(false); }
  }
  async function refresh() {
    if (!client || !connected || busy) return;
    setBusy(true); setNotice(null);
    try {
      setRows(await readParts(client));
      setNotice({ text: "Supabaseから最新データを取得しました。" });
    } catch (e) { setNotice({ text: errorText(e), error: true }); }
    finally { setBusy(false); }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!client || !connected || profile?.role !== "admin" || busy) return;
    setBusy(true); setNotice(null);
    try {
      const updated = editing === null
        ? await createPart(client, form)
        : await updatePart(client, editing, form);
      setRows(old => [...old.filter(p => p.id !== updated.id), updated].sort((a, b) => a.part_number.localeCompare(b.part_number)));
      setNotice({ text: editing === null ? "部品をデータベースに登録しました。" : "部品情報をデータベースで更新しました。" });
      setForm(blank); setEditing(null);
    } catch (e) { setNotice({ text: errorText(e), error: true }); }
    finally { setBusy(false); }
  }
  async function erase(p: Part) {
    if (!client || !connected || profile?.role !== "admin" || busy) return;
    if (!window.confirm(p.part_number + " の部品情報をデータベースから削除しますか？")) return;
    setBusy(true); setNotice(null);
    try {
      await removePart(client, p.id);
      setRows(old => old.filter(v => v.id !== p.id));
      if (editing === p.id) { setEditing(null); setForm(blank); }
      setNotice({ text: "部品情報をデータベースから削除しました。" });
    } catch (e) { setNotice({ text: errorText(e), error: true }); }
    finally { setBusy(false); }
  }
  const visible = rows.filter(p => [p.part_number, p.name, p.model].join(" ").toLowerCase().includes(keyword.trim().toLowerCase()));

  return <div className="shell">
    <aside className="sidebar">
      <Link href="/" className="brand" style={{textDecoration:"none"}}><span className="brand-icon">▦</span><span>全国拠点<span className="brand-line">部品在庫管理ツール</span></span></Link>
      <div className="nav-heading">業務メニュー</div>
      <nav aria-label="業務メニュー">
        <Link href="/" className="nav-item" style={{textDecoration:"none"}}><span className="nav-icon">▦</span>デモダッシュボード</Link>
        <span className="nav-item active" aria-current="page"><span className="nav-icon">▤</span>部品マスター（DB）</span>
      </nav>
      {profile && <div className="sidebar-bottom"><span className="avatar">{profile.name.slice(0,1)}</span><div><strong>{profile.name}</strong><small>Supabase Auth · 管理者</small></div></div>}
      {session && <button className="logout" disabled={busy} onClick={signOut}>ログアウト ↗</button>}
    </aside>
    <main className="workspace">
      <div className="topbar"><span>在庫管理 / 部品マスター</span><span className={"badge " + (connected ? "green" : "neutral")}>{connected ? "Supabase 接続済み" : "Supabase 未接続"}</span></div>
      <div className="content">
        <header className="page-header"><div><h1>部品マスター（DB）</h1><p>Supabase の部品テーブルを直接検索・登録・編集・削除します。</p></div></header>
        {notice && <div className={"notice " + (notice.error ? "error" : "success")} role={notice.error ? "alert" : "status"}><span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="通知を閉じる">×</button></div>}
        {starting ? <section className="panel">認証を確認しています…</section>
          : !configured ? <section className="panel"><h3>Supabase の接続設定が必要です</h3><p>環境変数 NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY を設定して再ビルドしてください。</p><p className="fine">秘密鍵（service_role / secret key）は使用しないでください。</p></section>
          : !session ? <section className="panel form-medium">
            <div className="panel-head"><h3>管理者ログイン</h3></div>
            <form className="form-stack" onSubmit={signIn}>
              <label className="field"><span>メールアドレス</span><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required/></label>
              <label className="field"><span>パスワード</span><input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required/></label>
              <button type="submit" className="btn primary" disabled={busy}>{busy ? "ログイン中…" : "ログイン"}</button>
            </form>
            <p className="fine" style={{marginTop:15}}>Supabase Authで作成し、usersテーブルに登録した管理者アカウントをご利用ください。</p>
          </section> : loading ? <section className="panel">部品情報を取得しています…</section>
          : !connected ? <section className="panel"><h3>接続・権限を確認してください</h3><p>管理者登録と接続設定を確認し、ログアウトして再度ログインしてください。</p><button className="btn secondary" onClick={signOut} disabled={busy}>ログアウト</button></section>
          : <div className="two-col">
            <section className="panel">
              <div className="panel-head"><h3>{editing === null ? "新規部品登録" : "部品情報の編集"}</h3></div>
              <form className="form-stack" onSubmit={save}>
                <label className="field"><span>部品番号</span><input value={form.part_number} onChange={e => setForm({...form, part_number:e.target.value})} placeholder="PT-TEST-001" maxLength={50} required disabled={busy}/></label>
                <label className="field"><span>部品名</span><input value={form.name} onChange={e => setForm({...form, name:e.target.value})} maxLength={100} required disabled={busy}/></label>
                <label className="field"><span>型式</span><input value={form.model} onChange={e => setForm({...form, model:e.target.value})} maxLength={100} required disabled={busy}/></label>
                <div className="actions"><button type="submit" className="btn primary" disabled={busy}>{editing === null ? "登録" : "更新"}</button>{editing !== null && <button type="button" className="btn secondary" disabled={busy} onClick={() => {setEditing(null);setForm(blank);}}>キャンセル</button>}</div>
              </form>
            </section>
            <section className="panel">
              <div className="panel-head"><h3>登録部品一覧</h3><button className="btn secondary" disabled={busy} onClick={refresh}>再読み込み</button></div>
              <label className="field"><span>部品検索（{visible.length}件）</span><input placeholder="部品番号・部品名・型式" value={keyword} onChange={e => setKeyword(e.target.value)}/></label>
              <div className="table-scroll" style={{marginTop:16}}><table><thead><tr><th>部品番号</th><th>部品名</th><th>型式</th><th>操作</th></tr></thead><tbody>
                {visible.map(p => <tr key={p.id}><td className="code-text">{p.part_number}</td><td>{p.name}</td><td>{p.model}</td><td><div className="row-actions"><button className="text-button" disabled={busy} onClick={() => {setEditing(p.id);setForm({part_number:p.part_number,name:p.name,model:p.model});}}>編集</button><button className="text-button danger" disabled={busy} onClick={() => erase(p)}>削除</button></div></td></tr>)}
                {!visible.length && <tr><td colSpan={4} className="empty">該当する部品がありません。</td></tr>}
              </tbody></table></div>
            </section>
          </div>}
        <footer><span>部品マスターのみ Supabase に接続。既存デモ画面の在庫データとは同期しません。</span><Link href="/">デモ画面に戻る</Link></footer>
      </div>
    </main>
  </div>;
}
