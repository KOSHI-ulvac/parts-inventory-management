"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  seedData, updateStock, savePart, deletePart, createTransfer, changeTransfer, allowedTransitions,
  saveUser, statusLabels, type Data, type User, type TransferStatus, type Inventory
} from "../lib/inventory";

type Page = "dashboard" | "inventory" | "parts" | "stock" | "history" | "request" | "transfers" | "users" | "login";
const nav: { id: Page; label: string; icon: string; admin?: boolean }[] = [
  { id: "dashboard", label: "ダッシュボード", icon: "▦" },
  { id: "inventory", label: "部品検索・在庫一覧", icon: "⌕" },
  { id: "parts", label: "部品登録・編集", icon: "＋", admin: true },
  { id: "stock", label: "入出庫管理", icon: "⇄" },
  { id: "history", label: "入出庫履歴", icon: "◷" },
  { id: "request", label: "部品移動依頼", icon: "↗" },
  { id: "transfers", label: "移動依頼状況", icon: "☷" },
  { id: "users", label: "ユーザー管理", icon: "♙", admin: true },
];
const num = (v: number) => v.toLocaleString("ja-JP");
const date = (v: string) => new Date(v).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "2-digit", day: "2-digit", year: "numeric" });
const dateTime = (v: string) => date(v) + " " + new Date(v).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}</label>; }
function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="panel"><div className="panel-head"><h3>{title}</h3>{action}</div>{children}</section>;
}
function Table({ headings, children }: { headings: string[]; children: ReactNode }) {
  return <div className="table-scroll"><table><thead><tr>{headings.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
function Empty({ cols, text = "該当する情報がありません。" }: { cols: number; text?: string }) { return <tr><td colSpan={cols} className="empty">{text}</td></tr>; }
const statusClass = (s: TransferStatus) => s === "completed" ? "green" : s === "rejected" ? "red" : s === "in_transit" ? "blue" : "amber";
function StockBadge({ row }: { row: Inventory }) {
  return <span className={"badge " + (row.quantity === 0 ? "red" : row.quantity < row.minimum_stock ? "amber" : "green")}>{row.quantity === 0 ? "在庫切れ" : row.quantity < row.minimum_stock ? "在庫不足" : "正常"}</span>;
}

export default function Home() {
  const [data, setData] = useState<Data>(seedData);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState<Page>("dashboard");
  const [userId, setUserId] = useState<number | null>(1);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [keyword, setKeyword] = useState("");
  const [department, setDepartment] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [partForm, setPartForm] = useState({ part_number: "", name: "", model: "" });
  const [editPart, setEditPart] = useState<number>();
  const [stockId, setStockId] = useState(1);
  const [stockType, setStockType] = useState<"in" | "out">("in");
  const [stockQty, setStockQty] = useState("");
  const [histType, setHistType] = useState("");
  const [histDept, setHistDept] = useState("");
  const [histFrom, setHistFrom] = useState("");
  const [histTo, setHistTo] = useState("");
  const [transferPart, setTransferPart] = useState(1);
  const [sourceDept, setSourceDept] = useState(2);
  const [targetDept, setTargetDept] = useState(1);
  const [transferQty, setTransferQty] = useState("");
  const [transferFilter, setTransferFilter] = useState("");
  const [userForm, setUserForm] = useState<Omit<User, "id">>({ name: "", login_id: "", department_id: 1, role: "staff" });
  const [editUser, setEditUser] = useState<number>();
  const [loginId, setLoginId] = useState("demo01");
  const [password, setPassword] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("parts-inventory-demo-v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.parts) && Array.isArray(parsed.users) && Array.isArray(parsed.inventories) && Array.isArray(parsed.departments) && Array.isArray(parsed.stock_histories) && Array.isArray(parsed.transfer_requests)) setData(parsed);
      }
    } catch { /* 起動時はサンプルデータを表示 */ }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) {
      try { localStorage.setItem("parts-inventory-demo-v1", JSON.stringify(data)); } catch { /* 保存制限時も操作可能 */ }
    }
  }, [ready, data]);
  const user = data.users.find(u => u.id === userId);
  const part = (id: number) => data.parts.find(p => p.id === id);
  const dept = (id: number) => data.departments.find(d => d.id === id)?.name || "―";
  const inv = (id: number) => data.inventories.find(i => i.id === id);
  const isAdmin = user?.role === "admin";
  const short = data.inventories.filter(i => i.quantity < i.minimum_stock);
  const pending = data.transfer_requests.filter(t => t.status === "pending" || t.status === "in_transit");
  const visibleRows = data.inventories.filter(i => {
    const p = part(i.part_id);
    return !!p && [p.part_number, p.name, p.model].join(" ").toLowerCase().includes(keyword.trim().toLowerCase()) &&
      (!department || i.department_id === Number(department)) && (!lowOnly || i.quantity < i.minimum_stock);
  });
  const activeStock = inv(stockId);
  const source = data.inventories.find(i => i.part_id === transferPart && i.department_id === sourceDept);
  const target = data.inventories.find(i => i.part_id === transferPart && i.department_id === targetDept);
  const go = (id: Page) => {
    setMessage(null);
    if (id === "stock" && (!activeStock || (user?.role === "staff" && activeStock.department_id !== user.department_id))) {
      setStockId(data.inventories.find(i => user?.role === "admin" || i.department_id === user?.department_id)?.id ?? 0);
    }
    if (id === "request" && !part(transferPart)) setTransferPart(data.parts[0]?.id ?? 0);
    if (id === "request" && user?.role === "staff") {
      setTargetDept(user.department_id);
      if (sourceDept === user.department_id) setSourceDept(data.departments.find(d => d.id !== user.department_id)?.id ?? 0);
    }
    setPage(id);
  };
  const run = (operation: () => Data, text: string, after?: () => void) => {
    try { const updated = operation(); setData(updated); setMessage({ text }); after?.(); }
    catch (e) { setMessage({ text: e instanceof Error ? e.message : "処理に失敗しました。", error: true }); }
  };
  const showAll = () => { setKeyword(""); setDepartment(""); setLowOnly(false); go("inventory"); };
  const findStock = (id: number) => { setStockId(id); setStockQty(""); setMessage(null); setPage("stock"); };
  const login = (id: number) => { setUserId(id); setPassword(""); go("dashboard"); };
  const fmtTransfer = (id: number) => "TR-" + String(id).padStart(3, "0");

  if (!user || page === "login") {
    return <main className="login-shell"><div className="login-card">
      <div className="brand-icon">▦</div>
      <h1>全国拠点<br/>部品在庫管理ツール</h1>
      <p className="muted">装置修理用部品の在庫を一元管理</p>
      <form className="form-stack" onSubmit={e => {
        e.preventDefault();
        const match = data.users.find(u => u.login_id === loginId.trim());
        if (match && password === "demo") login(match.id);
        else setMessage({ text: "ログインIDまたはデモパスワードが正しくありません。", error: true });
      }}>
        <Field label="ログインID"><input value={loginId} onChange={e => setLoginId(e.target.value)} required /></Field>
        <Field label="デモパスワード"><input type="password" value={password} placeholder="demo" onChange={e => setPassword(e.target.value)} required /></Field>
        <button className="btn primary" type="submit">ログイン</button>
      </form>
      {message && <p className="notice error" role="alert">{message.text}</p>}
      <div className="demo-options"><button className="btn secondary" onClick={() => login(1)}>管理者で体験</button><button className="btn secondary" onClick={() => login(2)}>担当者で体験</button></div>
      <p className="fine">デモ認証です。実在するアカウントやパスワードは使用しないでください。</p>
    </div></main>;
  }

  const inventoryTable = (rows: Inventory[], compact = false) => (
    <Table headings={compact ? ["部品名 / 番号", "部署", "在庫数", "状況"] : ["部品番号", "部品名・型式", "部署", "在庫数", "最低在庫", "状況", "操作"]}>
      {rows.map(i => {
        const p = part(i.part_id);
        return <tr key={i.id}>
          {!compact && <td className="code-text">{p?.part_number}</td>}
          <td><strong>{p?.name}</strong><small>{compact ? p?.part_number : p?.model}</small></td>
          <td>{dept(i.department_id)}</td><td className="qty">{num(i.quantity)} <span>個</span></td>
          {!compact && <td>{i.minimum_stock} 個</td>}
          <td><StockBadge row={i}/></td>
          {!compact && <td>{(isAdmin || i.department_id === user.department_id) && <button className="text-button" onClick={() => findStock(i.id)}>入出庫</button>}</td>}
        </tr>;
      })}
      {!rows.length && <Empty cols={compact ? 4 : 7}/>}
    </Table>
  );
  const transferTable = (list: Data["transfer_requests"], compact = false) => (
    <Table headings={compact ? ["依頼 / 部品", "移動元 → 移動先", "数量", "状況"] : ["依頼番号・日時", "部品", "移動元", "移動先", "数量", "依頼者", "状況・更新"]}>
      {list.map(t => {
        const from = inv(t.source_inventory_id), to = inv(t.target_inventory_id);
        const transitions = (isAdmin || from?.department_id === user.department_id) ? allowedTransitions(t.status) : [];
        return <tr key={t.id}>
          <td><strong>{fmtTransfer(t.id)}</strong><small>{compact ? part(from?.part_id ?? 0)?.name : date(t.created_at)}</small></td>
          {!compact && <td>{part(from?.part_id ?? 0)?.name}</td>}
          {compact ? <td>{dept(from?.department_id ?? 0)}<small>→ {dept(to?.department_id ?? 0)}</small></td> : <><td>{dept(from?.department_id ?? 0)}</td><td>{dept(to?.department_id ?? 0)}</td></>}
          <td className="qty">{t.quantity} <span>個</span></td>
          {!compact && <td>{data.users.find(u => u.id === t.user_id)?.name || "―"}</td>}
          <td><span className={"badge " + statusClass(t.status)}>{statusLabels[t.status]}</span>
            {!compact && transitions.length > 0 && <select aria-label={fmtTransfer(t.id) + "の状況更新"} className="compact-select" value="" onChange={e => {
              if (e.target.value) run(() => changeTransfer(data, user, t.id, e.target.value as TransferStatus), "移動依頼の状況を更新しました。");
            }}><option value="">状況を変更</option>{transitions.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</select>}
          </td>
        </tr>;
      })}
      {!list.length && <Empty cols={compact ? 4 : 7}/>}
    </Table>
  );

  return <div className="shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => go("dashboard")}><span className="brand-icon">▦</span><span>全国拠点<span className="brand-line">部品在庫管理ツール</span></span></button>
      <div className="nav-heading">業務メニュー</div>
      <nav aria-label="業務メニュー">{nav.filter(n => !n.admin || isAdmin).map(n => <button key={n.id} className={"nav-item " + (page === n.id ? "active" : "")} onClick={() => go(n.id)} aria-current={page === n.id ? "page" : undefined}><span className="nav-icon" aria-hidden="true">{n.icon}</span>{n.label}</button>)}<Link href="/supabase-parts" className="nav-item" style={{textDecoration:"none"}}><span className="nav-icon" aria-hidden="true">▤</span>部品マスター（DB）</Link></nav>
      <div className="sidebar-bottom"><span className="avatar">{user.name.slice(0, 1)}</span><div><strong>{user.name}</strong><small>{dept(user.department_id)} · {isAdmin ? "管理者" : "担当者"}</small></div></div>
      <button className="logout" onClick={() => {setUserId(null); go("login");}}>ログアウト ↗</button>
    </aside>
    <main className="workspace">
      <div className="topbar"><span>在庫管理 <span className="slash">/</span> {nav.find(n => n.id === page)?.label}</span><span className="demo-label"><i/> デモ環境</span></div>
      <div className="content">
        <header className="page-header"><div><h1>{page === "dashboard" ? "ダッシュボード" : nav.find(n => n.id === page)?.label}</h1><p>{page === "dashboard" ? "全国の修理用部品の在庫・不足状況・移動依頼を一元管理します。" : "全国拠点 部品在庫管理ツール"}</p></div>{page === "dashboard" && <button className="btn primary" onClick={() => go("request")}>＋ 部品移動を依頼</button>}</header>
        {message && <div className={"notice " + (message.error ? "error" : "success")} role={message.error ? "alert" : "status"}><span>{message.text}</span><button onClick={() => setMessage(null)} aria-label="閉じる">×</button></div>}
        {page === "dashboard" && <>
          <div className="metrics">
            <button className="metric" onClick={showAll}><span className="metric-label">登録部品数 <i className="metric-icon blue">▦</i></span><strong>{num(data.parts.length)} <small>種類</small></strong><span className="metric-bottom">全部品を検索 ↗</span></button>
            <button className="metric" onClick={showAll}><span className="metric-label">全国の合計在庫 <i className="metric-icon blue">▤</i></span><strong>{num(data.inventories.reduce((sum, i) => sum + i.quantity, 0))} <small>個</small></strong><span className="metric-bottom">{data.departments.length} 部署の在庫</span></button>
            <button className="metric" onClick={() => {setLowOnly(true);setKeyword("");setDepartment("");go("inventory");}}><span className="metric-label">在庫不足 <i className="metric-icon amber">!</i></span><strong className="warning-text">{short.length} <small>件</small></strong><span className="metric-bottom">{short.filter(i => i.quantity === 0).length} 件の在庫切れを含む</span></button>
            <button className="metric" onClick={() => {setTransferFilter("");go("transfers");}}><span className="metric-label">対応中の移動依頼 <i className="metric-icon blue">⇄</i></span><strong>{pending.length} <small>件</small></strong><span className="metric-bottom">依頼状況を確認 ↗</span></button>
          </div>
          <Panel title="部品を探す"><form className="search-strip" onSubmit={e => {e.preventDefault();setLowOnly(false);go("inventory");}}>
            <input aria-label="部品検索" placeholder="部品番号・部品名・型式を入力" value={keyword} onChange={e => setKeyword(e.target.value)}/>
            <select aria-label="部署" value={department} onChange={e => setDepartment(e.target.value)}><option value="">全部署</option>{data.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <button className="btn primary" type="submit">検索する</button>
          </form></Panel>
          <div className="dashboard-columns">
            <Panel title="部署別の在庫数" action={<button className="text-button" onClick={showAll}>在庫一覧 ↗</button>}>
              <div className="bars">{data.departments.map(d => {
                const sum = data.inventories.filter(i => i.department_id === d.id).reduce((s, i) => s + i.quantity, 0);
                const max = Math.max(1, ...data.departments.map(d => data.inventories.filter(i => i.department_id === d.id).reduce((s, i) => s + i.quantity, 0)));
                return <button key={d.id} className="bar-row" onClick={() => {setDepartment(String(d.id));setKeyword("");setLowOnly(false);go("inventory");}}><span>{d.name}</span><span className="bar-track"><span style={{width: (sum / max * 100) + "%"}}/></span><strong>{sum} 個</strong></button>;
              })}</div>
            </Panel>
            <Panel title="在庫不足部品" action={<button className="text-button" onClick={() => {setKeyword("");setDepartment("");setLowOnly(true);go("inventory");}}>すべて確認 ↗</button>}>{inventoryTable([...short].sort((a,b) => a.quantity-b.quantity).slice(0,5), true)}</Panel>
          </div>
          <Panel title="最近の移動依頼" action={<button className="text-button" onClick={() => go("transfers")}>依頼一覧 ↗</button>}>{transferTable(data.transfer_requests.filter(t => isAdmin || [inv(t.source_inventory_id)?.department_id,inv(t.target_inventory_id)?.department_id].includes(user.department_id)).slice(-3).reverse(), true)}</Panel>
        </>}
        {page === "inventory" && <Panel title="全国部署別在庫一覧" action={<span className="muted">{visibleRows.length} 件</span>}>
          <div className="search-strip"><input placeholder="部品番号・部品名・型式で検索" aria-label="キーワード" value={keyword} onChange={e => setKeyword(e.target.value)}/><select aria-label="部署" value={department} onChange={e => setDepartment(e.target.value)}><option value="">全部署</option>{data.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select><button className="btn secondary" onClick={showAll}>条件をクリア</button></div>
          <label className="check-row"><input type="checkbox" checked={lowOnly} onChange={e => setLowOnly(e.target.checked)}/> 在庫不足・在庫切れのみ</label>
          {inventoryTable(visibleRows)}
        </Panel>}
        {page === "parts" && isAdmin && <div className="two-col">
          <Panel title={editPart ? "部品情報の編集" : "新規部品登録"}><form className="form-stack" onSubmit={e => {e.preventDefault();run(() => savePart(data,user,partForm,editPart),editPart ? "部品情報を更新しました。" : "部品を登録しました。",() => {setPartForm({part_number:"",name:"",model:""});setEditPart(undefined);});}}>
            <Field label="部品番号"><input value={partForm.part_number} onChange={e => setPartForm({...partForm,part_number:e.target.value})} placeholder="PT-109" required maxLength={50}/></Field>
            <Field label="部品名"><input value={partForm.name} onChange={e => setPartForm({...partForm,name:e.target.value})} required maxLength={100}/></Field>
            <Field label="型式"><input value={partForm.model} onChange={e => setPartForm({...partForm,model:e.target.value})} required maxLength={100}/></Field>
            <div className="actions"><button className="btn primary" type="submit">{editPart ? "更新する" : "登録する"}</button>{editPart && <button type="button" className="btn secondary" onClick={() => {setEditPart(undefined);setPartForm({part_number:"",name:"",model:""});}}>キャンセル</button>}</div>
          </form></Panel>
          <Panel title="登録部品一覧"><Table headings={["部品番号", "部品名・型式", "操作"]}>{data.parts.map(p => <tr key={p.id}><td className="code-text">{p.part_number}</td><td><strong>{p.name}</strong><small>{p.model}</small></td><td><div className="row-actions"><button className="text-button" onClick={() => {setEditPart(p.id);setPartForm({part_number:p.part_number,name:p.name,model:p.model});setMessage(null);}}>編集</button><button className="text-button danger" onClick={() => {if (window.confirm(p.name+" を削除しますか？")) run(() => deletePart(data,user,p.id),"部品を削除しました。",()=>{if(editPart===p.id){setEditPart(undefined);setPartForm({part_number:"",name:"",model:""});}});}}>削除</button></div></td></tr>)}{!data.parts.length && <Empty cols={3}/>}</Table></Panel>
        </div>}
        {page === "stock" && <Panel title="入出庫登録" action={<button className="text-button" onClick={() => go("history")}>履歴を確認 ↗</button>}>
          <form className="form-stack form-medium" onSubmit={e => {e.preventDefault();run(() => updateStock(data,user,stockId,stockType,Number(stockQty)),stockType==="in"?"入庫を登録しました。":"出庫を登録しました。",()=>setStockQty(""));}}>
            <Field label="対象部品・部署"><select value={stockId} onChange={e => setStockId(Number(e.target.value))}>{data.inventories.filter(i => isAdmin || i.department_id === user.department_id).map(i => <option key={i.id} value={i.id}>{part(i.part_id)?.name} / {dept(i.department_id)}</option>)}</select></Field>
            {activeStock && <div className="current-stock"><span>現在の在庫数量</span><strong>{activeStock.quantity} 個</strong><StockBadge row={activeStock}/></div>}
            <Field label="入出庫区分"><select value={stockType} onChange={e => setStockType(e.target.value as "in"|"out")}><option value="in">入庫</option><option value="out">出庫</option></select></Field>
            <Field label="数量（個）"><input type="number" min="1" step="1" required value={stockQty} onChange={e => setStockQty(e.target.value)} placeholder="数量を入力"/></Field>
            <div><button type="submit" className="btn primary">登録する</button></div>
          </form>
        </Panel>}
        {page === "history" && <Panel title="入出庫履歴一覧">
          <div className="filter-grid"><Field label="区分"><select value={histType} onChange={e => setHistType(e.target.value)}><option value="">すべての区分</option><option value="in">入庫</option><option value="out">出庫</option></select></Field><Field label="部署"><select value={histDept} onChange={e => setHistDept(e.target.value)}><option value="">全部署</option>{data.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field><Field label="開始日"><input type="date" value={histFrom} onChange={e => setHistFrom(e.target.value)}/></Field><Field label="終了日"><input type="date" value={histTo} onChange={e => setHistTo(e.target.value)}/></Field></div>
          <Table headings={["日時","部品番号・部品名","部署","区分","数量","担当者"]}>{(() => {
            const list = [...data.stock_histories].filter(h => {
              const day = new Date(h.created_at).toLocaleDateString("sv-SE", {timeZone:"Asia/Tokyo"});
              return (!histType || h.stock_type === histType) && (!histDept || inv(h.inventory_id)?.department_id === Number(histDept)) && (!histFrom || day >= histFrom) && (!histTo || day <= histTo);
            }).sort((a,b) => b.created_at.localeCompare(a.created_at));
            return list.length ? list.map(h => {const row = inv(h.inventory_id), p = part(row?.part_id ?? 0);return <tr key={h.id}><td>{dateTime(h.created_at)}</td><td><strong>{p?.name}</strong><small>{p?.part_number}</small></td><td>{dept(row?.department_id ?? 0)}</td><td><span className={"badge "+(h.stock_type==="in"?"green":"blue")}>{h.stock_type==="in"?"入庫":"出庫"}</span></td><td className="qty">{h.quantity} 個</td><td>{data.users.find(u=>u.id===h.user_id)?.name}</td></tr>;}) : <Empty cols={6}/>;
          })()}</Table>
        </Panel>}
        {page === "request" && <Panel title="部品移動依頼の登録" action={<button className="text-button" onClick={() => go("transfers")}>依頼状況 ↗</button>}><form className="form-stack form-medium" onSubmit={e => {e.preventDefault();run(() => createTransfer(data,user,source?.id??0,target?.id??0,Number(transferQty)),"移動依頼を登録しました。",()=>setTransferQty(""));}}>
          <Field label="移動する部品"><select value={transferPart} onChange={e=>setTransferPart(Number(e.target.value))}>{data.parts.map(p=><option key={p.id} value={p.id}>{p.part_number} / {p.name}</option>)}</select></Field>
          <div className="form-columns"><Field label="移動元部署"><select value={sourceDept} onChange={e=>setSourceDept(Number(e.target.value))}>{data.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field><Field label="移動先部署"><select value={targetDept} onChange={e=>setTargetDept(Number(e.target.value))} disabled={!isAdmin}>{data.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field></div>
          <div className="current-stock"><span>移動元の在庫</span><strong>{source?.quantity ?? 0} 個</strong>{source && <StockBadge row={source}/>}</div>
          <Field label="移動数量（個）"><input type="number" min="1" step="1" required value={transferQty} onChange={e=>setTransferQty(e.target.value)}/></Field>
          <p className="fine">登録時には在庫数を変更せず、移動が完了したときに双方の在庫へ反映します。</p>
          <div><button className="btn primary" type="submit">移動を依頼する</button></div>
        </form></Panel>}
        {page === "transfers" && <Panel title="部品移動依頼一覧" action={<button className="btn primary" onClick={()=>go("request")}>＋ 新規依頼</button>}>
          <div className="search-strip narrow"><select value={transferFilter} onChange={e=>setTransferFilter(e.target.value)} aria-label="ステータス"><option value="">すべての状況</option>{Object.entries(statusLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></div>
          {transferTable(data.transfer_requests.filter(t => (!transferFilter || t.status===transferFilter) && (isAdmin || [inv(t.source_inventory_id)?.department_id,inv(t.target_inventory_id)?.department_id].includes(user.department_id))).sort((a,b)=>b.created_at.localeCompare(a.created_at)))}
        </Panel>}
        {page === "users" && isAdmin && <div className="two-col">
          <Panel title={editUser ? "ユーザー情報の編集" : "ユーザー登録"}><form className="form-stack" onSubmit={e=>{e.preventDefault();run(()=>saveUser(data,user,userForm,editUser),editUser?"ユーザー情報を更新しました。":"ユーザーを登録しました。",()=>{setEditUser(undefined);setUserForm({name:"",login_id:"",department_id:1,role:"staff"});});}}>
            <Field label="氏名"><input value={userForm.name} required maxLength={100} onChange={e=>setUserForm({...userForm,name:e.target.value})}/></Field>
            <Field label="ログインID"><input value={userForm.login_id} required maxLength={50} onChange={e=>setUserForm({...userForm,login_id:e.target.value})}/></Field>
            <Field label="所属部署"><select value={userForm.department_id} onChange={e=>setUserForm({...userForm,department_id:Number(e.target.value)})}>{data.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            <Field label="権限"><select value={userForm.role} onChange={e=>setUserForm({...userForm,role:e.target.value as "admin"|"staff"})}><option value="staff">担当者</option><option value="admin">管理者</option></select></Field>
            <p className="fine">デモ版では共通パスワード demo を使用します。本番認証は未接続です。</p>
            <div className="actions"><button type="submit" className="btn primary">{editUser?"更新する":"登録する"}</button>{editUser&&<button type="button" className="btn secondary" onClick={()=>{setEditUser(undefined);setUserForm({name:"",login_id:"",department_id:1,role:"staff"});}}>キャンセル</button>}</div>
          </form></Panel>
          <Panel title="ユーザー一覧"><Table headings={["氏名 / ログインID","部署","権限","操作"]}>{data.users.map(u=><tr key={u.id}><td><strong>{u.name}</strong><small>{u.login_id}</small></td><td>{dept(u.department_id)}</td><td><span className={"badge "+(u.role==="admin"?"blue":"neutral")}>{u.role==="admin"?"管理者":"担当者"}</span></td><td><button className="text-button" onClick={()=>{setEditUser(u.id);setUserForm({name:u.name,login_id:u.login_id,department_id:u.department_id,role:u.role});setMessage(null);}}>編集</button></td></tr>)}</Table></Panel>
        </div>}
        <footer><span>ポートフォリオ用プロトタイプ · 架空データ · Supabase未接続</span><button className="text-button" onClick={()=>{if(window.confirm("デモデータを初期状態に戻しますか？")){setData(seedData());setUserId(1);setKeyword("");setDepartment("");setLowOnly(false);setStockId(1);setTransferPart(1);setSourceDept(2);setTargetDept(1);setEditPart(undefined);setEditUser(undefined);setPartForm({part_number:"",name:"",model:""});setUserForm({name:"",login_id:"",department_id:1,role:"staff"});setPage("dashboard");setMessage({text:"デモデータを初期状態に戻しました。"});}}}>デモをリセット</button></footer>
      </div>
    </main>
  </div>;
}
