import { firebaseConfig, firebaseConfigured } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInAnonymously, updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, setDoc, getDoc, collection, query, where,
  orderBy, limit, getDocs, addDoc, updateDoc, serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const stateKey = "aikatsuEncoreChecklist_v2";
let auth, db, currentUser = null, busy = false;
let friendCache = [];
const panel = document.createElement("section");
panel.id = "friendsView";
panel.hidden = true;
panel.innerHTML = `
<style>
#friendsView{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:14px;color:var(--text)}
#friendsView h2{font-size:18px;margin:2px 0 12px}
#friendsView h3{font-size:14px;margin:16px 0 8px}
#friendsView .frow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#friendsView input,#friendsView textarea{min-width:0;flex:1;padding:11px;border:1px solid var(--line);border-radius:12px;background:var(--surface2);color:var(--text)}
#friendsView textarea{width:100%;min-height:76px;resize:vertical}
#friendsView button{padding:9px 12px;border-radius:12px;background:var(--pink);color:white;font-weight:800}
#friendsView button.secondary{background:var(--pink2);color:var(--text);border:1px solid var(--line)}
#friendsView button:disabled{opacity:.5}
#friendsView .fcard{padding:12px;margin:8px 0;border:1px solid var(--line);border-radius:14px;background:var(--surface2)}
#friendsView .fmuted{font-size:12px;color:var(--muted)}
#friendsView .fstatus{font-size:11px;color:var(--muted);margin-top:5px}
#friendsView .fnotice{padding:11px;border-radius:12px;background:var(--pink2);font-size:12px;margin:10px 0}
#friendsView .fhidden{display:none}
#friendsView .fsection{border-top:1px solid var(--line);margin-top:16px;padding-top:12px}
#friendsView .fshare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:8px}
#friendsView .fshare-card{min-width:0;border:1px solid var(--line);border-radius:12px;padding:7px;background:var(--surface)}
#friendsView .fshare-card img{width:100%;aspect-ratio:3/4;object-fit:contain;border-radius:8px;background:var(--surface2)}
#friendsView .fshare-card .fshare-name{font-size:12px;font-weight:700;margin-top:5px}
#friendsView .fshare-card .fshare-meta{font-size:10px;color:var(--muted)}
#friendsView .fshare-card .fshare-count{font-size:11px;margin-top:3px}
#friendsView .fshared-controls{display:grid;gap:8px;margin:10px 0}
#friendsView .fshared-controls select{flex:1;min-width:0;padding:10px;border:1px solid var(--line);border-radius:12px;background:var(--surface2);color:var(--text)}
#friendsView .fshare-card.is-unowned img{opacity:.38;filter:grayscale(.35)}
</style>
<div class="frow" style="justify-content:space-between"><h2>フレンド</h2><button class="secondary" id="fRefresh">更新</button></div>
<div id="fNotice" class="fnotice">Firebaseに接続していません。</div>
<div id="fAuth">
  <h3>メールアドレス不要で利用できます</h3>
  <p class="fmuted">この端末用のユーザーIDを自動発行します。表示名を設定して開始してください。</p>
  <input id="fName" autocomplete="nickname" placeholder="公開する表示名（あとから変更できます）">
  <div class="frow" style="margin-top:8px"><button id="fRegister">匿名で開始</button></div>
</div>
<div id="fAccount" class="fhidden">
  <div class="fcard"><b id="fCurrentName"></b><div class="frow" style="margin-top:6px"><div class="fmuted">ユーザーID：<b id="fMyUid"></b></div><button type="button" class="secondary" id="fCopyUid">IDをコピー</button></div><div class="frow" style="margin-top:8px"><input id="fEditName" placeholder="公開表示名"><button id="fSaveProfile">名前を保存</button></div></div>
  <div class="fsection"><h3>カード情報の同期</h3><div class="fmuted">この端末のカード所持情報を、フレンドに公開する一覧へ全件反映します。</div><div class="frow" style="margin-top:8px"><button type="button" id="fSyncCards">カードを全件再同期</button><span id="fSyncCount" class="fmuted" aria-live="polite"></span></div></div>
  <div class="fsection">
    <h3>ユーザー検索</h3><div class="frow"><input id="fSearch" placeholder="表示名または6桁の数字IDで検索"><button id="fSearchBtn">検索</button></div><div id="fSearchResults"></div>
  </div>
  <div class="fsection"><h3>フレンド申請</h3><div id="fIncoming"></div><div id="fOutgoing"></div><h3>フレンド一覧</h3><div id="fFriends"></div></div>
  <div class="fsection">
    <h3>カード交換の提案・相談</h3>
    <div class="fmuted">交換の相談記録だけを送ります。カードの所持数・所持状態は一切変更されません。</div>
    <div class="frow" style="margin-top:8px"><select id="fTradeFriend" style="flex:1;min-width:0;padding:10px;border-radius:12px;background:var(--surface2);color:var(--text);border:1px solid var(--line)"><option value="">相手を選択</option></select><input id="fTradeCard" placeholder="カード番号（例：E1-01）"></div>
    <textarea id="fTradeMessage" placeholder="交換について相談したい内容（任意・1000文字以内）" style="margin-top:8px"></textarea>
    <button id="fTradeSend" style="margin-top:8px">提案を送る</button><div id="fTrades"></div>
  </div>
  <div class="fsection"><h3>公開設定</h3><div class="fmuted">プロフィールとカード一覧は全員に公開されます。メールアドレスは公開しません。カード情報の編集は本人だけができます。</div></div>
</div>`;
document.querySelector("main").insertBefore(panel, document.querySelector("#cardsView"));
const tabs = document.querySelector(".tabs");
const tab = document.createElement("button");
tab.className = "tab";
tab.type = "button";
tab.dataset.tab = "friends";
tab.textContent = "フレンド";
tabs.appendChild(tab);
tabs.addEventListener("click", e => {
  const b = e.target.closest(".tab");
  if (!b) return;
  if (b.dataset.tab === "friends") {
    e.preventDefault(); e.stopImmediatePropagation();
    tabs.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === b));
    ["cardsView","coordsView","mycoordsView","binderView"].forEach(id => { const el=$(id); if(el) el.hidden=true; });
    panel.hidden=false;
    loadSocial().catch(showError);
  } else panel.hidden=true;
}, true);

function notice(msg, error=false){ $("fNotice").textContent=msg; $("fNotice").style.color=error?"#c44":"var(--text)"; }
function showError(e){ console.error(e); notice(e?.message || "処理に失敗しました。設定と通信状態を確認してください。", true); }
function requireAuth(){ if(!currentUser) throw new Error("先にログインしてください。"); }
function localState(){ try{return JSON.parse(localStorage.getItem(stateKey)||"{}")||{};}catch{return{};} }
function cardList(){ return window.__binderAPI?.cards || []; }
function isPromo(c){ return c?.promo===true || c?.isPromo===true || c?.kind==="promo"; }
function normalCardImageUrl(no,rarity){ return "https://raw.githubusercontent.com/min-poke/cardlist-aikatsu-encore/main/images/cards/"+encodeURIComponent(no+"_"+rarity)+".webp"; }
function sharedCardImageUrl(c){ return c.parallel ? "https://raw.githubusercontent.com/min-poke/cardlist-aikatsu-encore/main/images/cards/"+encodeURIComponent(c.no+"_"+c.rarity+"_p1")+".webp" : normalCardImageUrl(c.no,c.rarity); }
function sharedCardImageError(img,no,rarity,parallel){ if(parallel && img.dataset.fallback!=="1"){img.dataset.fallback="1";img.src=normalCardImageUrl(no,rarity);return;} img.style.display="none"; }
window.sharedCardImageError=sharedCardImageError;
function profileRef(uid){ return doc(db,"users",uid); }
async function ensureProfile(user, displayName=""){
  const ref=profileRef(user.uid), snap=await getDoc(ref);
  const name=(displayName || user.displayName || "アイカツユーザー").trim().slice(0,30);
  if(!snap.exists()){
    await setDoc(ref,{uid:user.uid,displayName:name,displayNameLower:name.toLowerCase(),photoURL:user.photoURL||"",bio:"",searchTerms:[...new Set(name.toLowerCase().split(/\s+/))],createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  } else if(displayName && snap.data().displayName!==name){
    const oldTerms=snap.data().searchTerms||[];
    await setDoc(ref,{displayName:name,displayNameLower:name.toLowerCase(),updatedAt:serverTimestamp(),searchTerms:[...new Set([...oldTerms,...name.toLowerCase().split(/\s+/)])]},{merge:true});
  }
  let profile=(await getDoc(ref)).data();
  let marker=(profile.searchTerms||[]).find(x=>/^id:\d{6}$/.test(x));
  if(!marker){
    for(let attempt=0;attempt<12;attempt++){
      const candidate=String(Math.floor(100000+Math.random()*900000));
      const tag="id:"+candidate;
      const taken=await getDocs(query(collection(db,"users"),where("searchTerms","array-contains",tag),limit(1)));
      if(taken.empty){
        const terms=profile.searchTerms||[];
        await setDoc(ref,{searchTerms:[...new Set([...terms,tag])],updatedAt:serverTimestamp()},{merge:true});
        marker=tag;
        break;
      }
    }
    if(!marker) throw new Error("数字IDを発行できませんでした。少し待って再試行してください。");
    profile=(await getDoc(ref)).data();
  }
  return {...profile,shortId:marker.slice(3)};
}
async function publishCards(ids=null){
 requireAuth();
 const all=cardList();
 if(!all.length) throw new Error("カード一覧を読み込めません。カード画面を一度開いてから再試行してください。");
 const normal=all.filter(c=>!isPromo(c)); const normalIds=new Set(normal.map(c=>String(c.id)));
 const selected=ids===null?normal:all.filter(c=>ids.includes(String(c.id))&&!isPromo(c)); const own=localState();
 let n=0,batch=writeBatch(db),inBatch=0;
 for(const c of selected){const v=own[c.id]||{},ref=doc(db,"cardCollections",currentUser.uid,"cards",String(c.id).replaceAll("/","_"));
 batch.set(ref,{cardId:String(c.id),cardNo:String(c.no||c.id),name:String(c.name||""),brand:String(c.brand||""),type:String(c.type||""),category:String(c.category||""),rarity:String(c.rarity||""),parallel:c.parallel===true,have:Math.max(0,Math.min(9999,Number(v.have)||0)),want:v.want===true,updatedAt:serverTimestamp()});n++;inBatch++;
 if(inBatch===400){await batch.commit();batch=writeBatch(db);inBatch=0;}}
 const removeRefs=[];
 if(ids===null){const existing=await getDocs(collection(db,"cardCollections",currentUser.uid,"cards"));existing.docs.forEach(d=>{if(!normalIds.has(String(d.data().cardId)))removeRefs.push(d.ref);});}
 else{for(const id of ids){if(!normalIds.has(String(id)))removeRefs.push(doc(db,"cardCollections",currentUser.uid,"cards",String(id).replaceAll("/","_")));}}
 for(const ref of removeRefs){batch.delete(ref);inBatch++;if(inBatch===400){await batch.commit();batch=writeBatch(db);inBatch=0;}}
 if(inBatch)await batch.commit();return n;
}
async function getRequests(field,uid,coll="friendRequests"){
  const q=query(collection(db,coll),where(field,"==",uid),limit(50));
  return (await getDocs(q)).docs.map(d=>({id:d.id,...d.data()}));
}
async function getFriends(){
  const [sent,received]=await Promise.all([getRequests("senderUid",currentUser.uid),getRequests("recipientUid",currentUser.uid)]);
  const accepted=[...sent,...received].filter(x=>x.status==="accepted");
  const ids=[...new Set(accepted.map(x=>x.senderUid===currentUser.uid?x.recipientUid:x.senderUid))];
  const profiles=await Promise.all(ids.map(async uid=>{const s=await getDoc(profileRef(uid));return s.exists()?s.data():null;}));
  friendCache=profiles.filter(Boolean);
  const sel=$("fTradeFriend");sel.innerHTML='<option value="">相手を選択</option>'+friendCache.map(p=>'<option value="'+esc(p.uid)+'">'+esc(p.displayName||"ユーザー")+'</option>').join("");
  $("fFriends").innerHTML=friendCache.length?friendCache.map(p=>'<div class="fcard"><b>'+esc(p.displayName||"ユーザー")+'</b><div class="fmuted">'+esc(p.bio||"")+'</div><button class="secondary" data-f-view="'+esc(p.uid)+'">公開カードを見る</button><div id="fCards-'+esc(p.uid)+'"></div></div>').join(""):'<div class="fmuted">まだフレンドがいません。</div>';
}
async function loadSocial(){
  if(!currentUser)return;
  const [sent,received]=await Promise.all([getRequests("senderUid",currentUser.uid),getRequests("recipientUid",currentUser.uid)]);
  const incoming=received.filter(x=>x.status==="pending"), outgoing=sent.filter(x=>x.status==="pending");
  $("fIncoming").innerHTML=incoming.length?incoming.map(x=>'<div class="fcard"><b>フレンド申請が届いています</b><div class="fmuted">'+esc(x.senderUid)+'</div><div class="frow"><button data-f-accept="'+x.id+'">承認</button><button class="secondary" data-f-reject="'+x.id+'">拒否</button></div></div>').join(""):'<div class="fmuted">受信した申請はありません。</div>';
  $("fOutgoing").innerHTML=outgoing.length?outgoing.map(x=>'<div class="fcard"><span class="fmuted">送信済み：'+esc(x.recipientUid)+'</span><button class="secondary" data-f-cancel="'+x.id+'">取り消す</button></div>').join(""):'';
  await getFriends();
  const [tradeSent,tradeReceived]=await Promise.all([getRequests("senderUid",currentUser.uid,"tradeRequests"),getRequests("recipientUid",currentUser.uid,"tradeRequests")]);
  const trades=[...tradeSent,...tradeReceived].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  $("fTrades").innerHTML=trades.length?trades.map(x=>'<div class="fcard"><b>'+esc(x.cardNo||"カード交換相談")+'</b><div class="fmuted">'+(x.senderUid===currentUser.uid?"自分から":"相手から")+' ・ '+esc(x.status)+'</div><div>'+esc(x.message||"")+'</div>'+(x.status==="pending"?'<div class="frow">'+(x.recipientUid===currentUser.uid?'<button data-t-accept="'+x.id+'">相談を受ける</button><button class="secondary" data-t-decline="'+x.id+'">辞退</button>':'<button class="secondary" data-t-cancel="'+x.id+'">取り消す</button>')+'</div>':'')+'</div>').join(""):'<div class="fmuted">交換相談はまだありません。</div>';
}
const sharedViews=new Map();
const sharedFilters=new Map();
function renderSharedView(uid){
 const view=sharedViews.get(uid); if(!view)return;
 const {docs,canonical}=view;
 const f=sharedFilters.get(uid)||{kind:"normal",owned:"all",series:"all",rarity:"all",q:""};
 const visible=docs.filter(x=>{
  const c=canonical.get(String(x.cardId)); if(!c)return false;
  const owned=Number(x.have)>0;
  return (f.kind==="all"||(f.kind==="parallel"?c.parallel===true:c.parallel!==true))
   &&(f.owned==="all"||(f.owned==="owned"?owned:!owned))
   &&(f.series==="all"||(f.series==="1"?String(c.no).startsWith("E1-"):String(c.no).startsWith("E2-")))
   &&(f.rarity==="all"||String(c.rarity)===f.rarity)
   &&(!f.q||[c.no,c.name,c.brand,c.category,c.type].join(" ").toLowerCase().includes(f.q.toLowerCase()));
 });
 const el=$("fCards-"+uid); if(!el)return;
 const rarities=[...new Set([...canonical.values()].map(c=>String(c.rarity||"")).filter(Boolean))].sort();
 el.innerHTML='<div class="fshared-controls">'
 +'<input data-shared-q placeholder="カード番号・カード名・ブランドで検索" value="'+esc(f.q)+'">'
 +'<div class="frow"><select data-shared-series><option value="all">弾：全て</option><option value="1">1弾</option><option value="2">2弾</option></select><select data-shared-rarity><option value="all">レアリティ：全て</option>'+rarities.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("")+'</select></div>'
 +'<div class="frow"><button type="button" data-shared-kind="normal" class="'+(f.kind==="normal"?"":"secondary")+'">通常</button><button type="button" data-shared-kind="parallel" class="'+(f.kind==="parallel"?"":"secondary")+'">パラレル</button><button type="button" data-shared-kind="all" class="'+(f.kind==="all"?"":"secondary")+'">すべて</button></div>'
 +'<div class="frow"><button type="button" data-shared-owned="unowned" class="'+(f.owned==="unowned"?"":"secondary")+'">未所持だけ</button><button type="button" data-shared-owned="owned" class="'+(f.owned==="owned"?"":"secondary")+'">所持だけ</button><button type="button" data-shared-owned="all" class="'+(f.owned==="all"?"":"secondary")+'">全て</button></div></div>'
 +'<div class="fmuted">該当カード：'+visible.length+'枚</div>'
 +(visible.length?'<div class="fshare-grid">'+visible.map(x=>{
  const c=canonical.get(String(x.cardId)),img=sharedCardImageUrl(c),owned=Number(x.have)>0;
  return '<div class="fshare-card '+(owned?'is-owned':'is-unowned')+'"><img loading="lazy" decoding="async" src="'+esc(img)+'" alt="'+esc(c.no)+' '+esc(c.name)+'" onerror="sharedCardImageError(this,&#39;'+esc(c.no)+'&#39;,&#39;'+esc(c.rarity)+'&#39;,'+(c.parallel?'true':'false')+')"><div class="fshare-name">'+esc(c.no)+' '+esc(c.name)+'</div><div class="fshare-meta">'+esc(c.rarity)+(c.parallel?' ・ PARALLEL':'')+' ・ '+esc(c.category)+' ・ '+esc(c.brand)+'</div><div class="fshare-count">'+(owned?'所持 ×'+Number(x.have):'未所持')+'</div></div>';
 }).join("")+'</div>':'<div class="fmuted">条件に合うカードがありません。</div>');
 const series=el.querySelector("[data-shared-series]"),rarity=el.querySelector("[data-shared-rarity]");
 if(series)series.value=f.series;if(rarity)rarity.value=f.rarity;
}
async function searchUsers(){
  requireAuth();const term=$("fSearch").value.trim();
  if(term.length<1){$("fSearchResults").innerHTML='<div class="fmuted">表示名または6桁の数字IDを入力してください。</div>';return;}
  const lower=term.toLowerCase();
  let docs=[];
  if(/^\d{6}$/.test(term)){
    const byId=await getDocs(query(collection(db,"users"),where("searchTerms","array-contains","id:"+term),limit(5)));
    docs=byId.docs.map(d=>d.data());
  }else{
    const q=query(collection(db,"users"),orderBy("displayNameLower"),where("displayNameLower",">=",lower),where("displayNameLower","<=",lower+"\uf8ff"),limit(15));
    docs=(await getDocs(q)).docs.map(d=>d.data());
  }
  if(term.length>=20){const exact=await getDoc(profileRef(term));if(exact.exists()&&!docs.some(p=>p.uid===term))docs.push(exact.data());}
  docs=docs.filter(p=>p.uid!==currentUser.uid);
  const [sent,received]=await Promise.all([getRequests("senderUid",currentUser.uid),getRequests("recipientUid",currentUser.uid)]);
  const known=new Set([...sent,...received].filter(x=>["pending","accepted"].includes(x.status)).map(x=>x.senderUid===currentUser.uid?x.recipientUid:x.senderUid));
  $("fSearchResults").innerHTML=docs.length?docs.map(p=>{const id=(p.searchTerms||[]).find(x=>/^id:\d{6}$/.test(x))?.slice(3)||"未発行";return '<div class="fcard"><b>'+esc(p.displayName||"ユーザー")+'</b><div class="fmuted">ユーザーID：'+esc(id)+'</div><div class="fmuted">'+esc(p.bio||"")+'</div>'+(known.has(p.uid)?'<div class="fstatus">申請済み、またはフレンドです</div>':'<button data-f-add="'+esc(p.uid)+'">フレンド申請</button>')+'</div>';}).join(""):'<div class="fmuted">ユーザーが見つかりません。</div>';
}
panel.addEventListener("input",e=>{
 const el=e.target.closest("[data-shared-q]");if(!el)return;
 const card=el.closest("[id^='fCards-']");if(!card)return;
 const uid=card.id.slice(7),f=sharedFilters.get(uid);if(!f)return;
 f.q=el.value;renderSharedView(uid);
 const next=$( "fCards-"+uid)?.querySelector("[data-shared-q]");if(next){next.focus();next.setSelectionRange(f.q.length,f.q.length);}
});
panel.addEventListener("change",e=>{
 const card=e.target.closest("[id^='fCards-']");if(!card)return;
 const uid=card.id.slice(7),f=sharedFilters.get(uid);if(!f)return;
 if(e.target.matches("[data-shared-series]"))f.series=e.target.value;
 if(e.target.matches("[data-shared-rarity]"))f.rarity=e.target.value;
 renderSharedView(uid);
});
panel.addEventListener("click",e=>{
 const btn=e.target.closest("[data-shared-kind],[data-shared-owned]");if(!btn)return;
 const card=btn.closest("[id^='fCards-']");if(!card)return;
 const uid=card.id.slice(7),f=sharedFilters.get(uid);if(!f)return;
 if(btn.dataset.sharedKind)f.kind=btn.dataset.sharedKind;
 if(btn.dataset.sharedOwned)f.owned=btn.dataset.sharedOwned;
 renderSharedView(uid);
});
panel.addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b||busy)return;busy=true;b.disabled=true;
 try{
  const d=b.dataset;
  if(d.fSearchBtn!==undefined) await searchUsers();
  else if(d.fAdd){await addDoc(collection(db,"friendRequests"),{senderUid:currentUser.uid,recipientUid:d.fAdd,status:"pending",createdAt:serverTimestamp()});notice("フレンド申請を送信しました。");await loadSocial();}
  else if(d.fAccept||d.fReject||d.fCancel){const id=d.fAccept||d.fReject||d.fCancel;const status=d.fAccept?"accepted":d.fReject?"rejected":"cancelled";await updateDoc(doc(db,"friendRequests",id),{status,updatedAt:serverTimestamp()});await loadSocial();notice("申請を更新しました。");}
  else if(d.fView){
   const q=query(collection(db,"cardCollections",d.fView,"cards"),orderBy("cardNo"));
   const docs=(await getDocs(q)).docs.map(x=>x.data());
   const canonical=new Map(cardList().filter(c=>!isPromo(c)).map(c=>[String(c.id),c]));
   sharedViews.set(d.fView,{docs,canonical});
   sharedFilters.set(d.fView,{kind:"normal",owned:"all",series:"all",rarity:"all",q:""});
   renderSharedView(d.fView);
  }
  else if(d.tAccept||d.tDecline||d.tCancel){const id=d.tAccept||d.tDecline||d.tCancel;const status=d.tAccept?"accepted":d.tDecline?"declined":"cancelled";await updateDoc(doc(db,"tradeRequests",id),{status,updatedAt:serverTimestamp()});await loadSocial();notice("交換相談を更新しました。カード所持数は変更されません。");}
 }catch(err){showError(err);}finally{busy=false;b.disabled=false;}
});
$("fRefresh").onclick=()=>loadSocial().catch(showError);
$("fSyncCards").onclick=async()=>{const b=$("fSyncCards");try{requireAuth();b.disabled=true;$("fSyncCount").textContent="同期中…";const n=await publishCards();$("fSyncCount").textContent=n+"枚を同期しました";notice("通常カードを全件再同期しました（"+n+"枚）。プロモは公開していません。");}catch(e){showError(e);$("fSyncCount").textContent="同期に失敗しました";}finally{b.disabled=false;}};
$("fCopyUid").onclick=async()=>{try{const id=$("fMyUid").textContent;if(!id)throw new Error("ユーザーIDがありません。");await navigator.clipboard.writeText(id);notice("6桁のユーザーIDをコピーしました。");}catch(e){notice("コピーできませんでした。IDを長押ししてコピーしてください。",true);}};
$("fRegister").onclick=async()=>{try{const name=$("fName").value.trim().slice(0,30);if(!name)throw new Error("公開する表示名を入力してください。");const cred=auth.currentUser?{user:auth.currentUser}:await signInAnonymously(auth);currentUser=cred.user;await updateProfile(cred.user,{displayName:name});const p=await ensureProfile(cred.user,name);$("fAuth").classList.add("fhidden");$("fAccount").classList.remove("fhidden");$("fCurrentName").textContent=p.displayName||name;$("fMyUid").textContent=p.shortId;$("fEditName").value=p.displayName||name;notice("フレンド機能を開始しました。6桁の数字IDを発行しました。");await syncMyCards();await loadSocial();}catch(e){showError(e);}};
$("fSaveProfile").onclick=async()=>{try{requireAuth();const name=$("fEditName").value.trim().slice(0,30);if(!name)throw new Error("表示名を入力してください。");const existing=(await getDoc(profileRef(currentUser.uid))).data()||{};const idTerms=(existing.searchTerms||[]).filter(x=>/^id:[0-9]{6}$/.test(x));await setDoc(profileRef(currentUser.uid),{displayName:name,displayNameLower:name.toLowerCase(),updatedAt:serverTimestamp(),searchTerms:[...new Set([...name.toLowerCase().split(/\s+/),...idTerms])]},{merge:true});await updateProfile(currentUser,{displayName:name});$("fCurrentName").textContent=name;notice("プロフィールを保存しました。");}catch(e){showError(e);}};
$("fSearchBtn").onclick=()=>searchUsers().catch(showError);
$("fTradeSend").onclick=async()=>{try{requireAuth();const to=$("fTradeFriend").value,cardNo=$("fTradeCard").value.trim(),message=$("fTradeMessage").value.trim();if(!to)throw new Error("フレンドを選択してください。");if(message.length>1000)throw new Error("相談文は1000文字以内にしてください。");await addDoc(collection(db,"tradeRequests"),{senderUid:currentUser.uid,recipientUid:to,status:"pending",cardNo:cardNo.slice(0,30),message,createdAt:serverTimestamp()});$("fTradeCard").value="";$("fTradeMessage").value="";notice("交換相談を送信しました。所持数は変更されていません。");await loadSocial();}catch(e){showError(e);}};
async function syncMyCards(ids=null){
 if(!currentUser||!firebaseConfigured)return;
 try{const n=await publishCards(ids);notice("ログイン中：カード情報を公開同期しました（"+n+"枚）。");}
 catch(e){console.warn("カード同期エラー",e);notice("ログイン中ですがカード同期に失敗しました："+(e.message||"権限を確認してください"),true);}
}
let syncTimer, pendingSyncIds=new Set(), fullSyncPending=false;
function scheduleSync(ids=null){
 if(ids===null)fullSyncPending=true;else ids.forEach(id=>pendingSyncIds.add(id));
 clearTimeout(syncTimer);
 syncTimer=setTimeout(()=>{
  const idsToSync=fullSyncPending?null:[...pendingSyncIds];
  pendingSyncIds=new Set();fullSyncPending=false;
  if(idsToSync===null||idsToSync.length)syncMyCards(idsToSync);
 },1200);
}
if(firebaseConfigured){
 try{
  const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);
  let anonymousSignInStarted=false;
  onAuthStateChanged(auth,async user=>{
   currentUser=user;
   if(user){
    try{
     const existing=await getDoc(profileRef(user.uid));
     if(!existing.exists()){
      $("fAuth").classList.remove("fhidden");
      $("fAccount").classList.add("fhidden");
      notice("匿名アカウントを準備しました。公開する表示名を入力してください。");
      return;
     }
     const p=await ensureProfile(user);
     $("fAuth").classList.add("fhidden");
     $("fAccount").classList.remove("fhidden");
     $("fCurrentName").textContent=p.displayName||"ユーザー";
     $("fMyUid").textContent=p.shortId;
     $("fEditName").value=p.displayName||"";
     await syncMyCards();
     await loadSocial();
    }catch(e){showError(e);}
   }else{
    $("fAuth").classList.remove("fhidden");
    $("fAccount").classList.add("fhidden");
    notice("匿名アカウントを準備しています…");
    friendCache=[];
    if(!anonymousSignInStarted){
     anonymousSignInStarted=true;
     signInAnonymously(auth).catch(showError);
    }
   }
  });
  const originalSet=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   if(k!==stateKey){return originalSet.call(this,k,v);}
   let before={},after={};
   try{before=JSON.parse(this.getItem(k)||"{}")||{};}catch{}
   try{after=JSON.parse(String(v)||"{}")||{};}catch{}
   const ids=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(id=>JSON.stringify(before[id]||{})!==JSON.stringify(after[id]||{}));
   const result=originalSet.call(this,k,v);
   if(ids.length)scheduleSync(ids);
   return result;
  };
  window.addEventListener("focus",()=>{if(currentUser)scheduleSync();});
  window.addEventListener("aikatsu-state-updated",()=>scheduleSync());
 }catch(e){showError(e);}
}else{
 notice("Firebase設定が未入力です。firebase-config.js にWebアプリの設定値を入力すると利用できます。",true);
 ["fRegister","fSearchBtn","fTradeSend","fSaveProfile"].forEach(id=>$(id).disabled=true);
}
