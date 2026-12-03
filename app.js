
/* =====================================
   ICHU CHAT - COMPACT APP ENGINE
   Existing Supabase Database
===================================== */

const SUPABASE_URL = "https://vgnxiqsyupcqdojbwrlq.supabase.co";
const SUPABASE_KEY = "sb_publishable_1drJCBu9oa_is9CVrCZXMA_J7M3nCLB";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);
let user = null, profile = null, currentChat = null, channel = null;
let publicChatId = null;

const phone = v => String(v || "").replace(/\D/g, "");
const email = v => phone(v) + "@ichuchat.invalid";
const safe = v => String(v ?? "").replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])
);
const note = msg => {
  if ($("toast")) {
    $("toast").textContent = msg;
    $("toast").style.display = "block";
    setTimeout(() => $("toast").style.display = "none", 3000);
  } else alert(msg);
};

async function run(q) {
  const {data,error} = await q;
  if (error) throw error;
  return data;
}

function show(id) {
  ["authScreen","mainScreen","chatScreen"].forEach(x => {
    if ($(x)) $(x).style.display = x === id ? "block" : "none";
  });
}

async function loadProfile() {
  profile = await run(db.from("profiles").select("*").eq("id",user.id).maybeSingle());
  if (!profile) {
    profile = await run(db.from("profiles").insert({
      id:user.id, full_name:user.user_metadata?.full_name || "ICHU User",
      username: phone(user.email?.split("@")[0])
    }).select().single());
  }
  if ($("welcomeName")) $("welcomeName").textContent = profile.full_name;
  if ($("profileInfo")) $("profileInfo").innerHTML =
    `<h3>${safe(profile.full_name)}</h3><p>${safe(profile.username)}</p>`;
}

async function ensurePublicChat() {
  let c = await run(db.from("chats").select("*")
    .eq("chat_type","public").limit(1).maybeSingle());
  if (!c) c = await run(db.from("chats").insert({
    chat_type:"public", title:"ICHU CHAT PUBLIC", created_by:user.id
  }).select().single());
  publicChatId = c.id;
  return c.id;
}

async function register() {
  const name = $("fullName")?.value.trim();
  const ph = phone($("phone")?.value);
  const pass = $("password")?.value;
  if (!name || ph.length < 6 || !pass || pass.length < 6)
    return note("പേരും ശരിയായ ഫോൺ നമ്പറും 6 അക്കമെങ്കിലും ഉള്ള പാസ്‌വേഡും നൽകുക");

  try {
    const r = await db.auth.signUp({
      email:email(ph), password:pass,
      options:{data:{full_name:name}}
    });
    if (r.error) throw r.error;
    if (!r.data.session) return note("ഇമെയിൽ സ്ഥിരീകരണം ആവശ്യമാണ്. Supabase Auth-ൽ Email Confirm ക്രമീകരിക്കുക.");
    user = r.data.user;
    await loadProfile();
    await startApp();
  } catch(e) { note(e.message); }
}

async function login() {
  const ph = phone($("phone")?.value);
  const pass = $("password")?.value;
  if (!ph || !pass) return note("ഫോൺ നമ്പറും പാസ്‌വേഡും നൽകുക");
  try {
    const r = await db.auth.signInWithPassword({email:email(ph),password:pass});
    if (r.error) throw r.error;
    user = r.data.user;
    await startApp();
  } catch(e) { note("Login: " + e.message); }
}

async function logout() {
  await db.auth.signOut();
  user = profile = currentChat = null;
  show("authScreen");
}

async function startApp() {
  if (!user) return show("authScreen");
  await loadProfile();
  await ensurePublicChat();
  show("mainScreen");
  await loadChats();
  await loadStatuses();
}

async function openChat(id,title,type="private") {
  currentChat = {id,title,type};
  if ($("chatTitle")) $("chatTitle").textContent = title;
  if ($("chatSubtitle")) $("chatSubtitle").textContent =
    type === "public" ? "Public Community" : "ICHU CHAT";
  show("chatScreen");
  await loadMessages();
  if (channel) await db.removeChannel(channel);
  channel = db.channel("chat-"+id)
    .on("postgres_changes",{
      event:"INSERT",schema:"public",table:"messages",
      filter:"chat_id=eq."+id
    },loadMessages).subscribe();
}

async function loadMessages() {
  if (!currentChat) return;
  try {
    const rows = await run(db.from("messages").select("*")
      .eq("chat_id",currentChat.id).order("created_at"));
    if ($("messages")) $("messages").innerHTML = rows.map(m => `
      <div class="message ${m.sender_id===user.id?"mine":"other"}">
        <small>${m.sender_id===user.id?"You":"Member"}</small>
        <p>${safe(m.content)}</p>
        <small>${new Date(m.created_at).toLocaleString()}</small>
        <button data-react="${m.id}">❤️</button>
      </div>`).join("");
    $("messages")?.scrollTo(0,$("messages").scrollHeight);

    for (const m of rows) {
      if (m.sender_id !== user.id) {
        await db.from("message_receipts").upsert({
          message_id:m.id,user_id:user.id,status:"read"
        },{onConflict:"message_id,user_id"});
      }
    }
  } catch(e) { note(e.message); }
}

async function sendMessage(e) {
  e?.preventDefault();
  const input = $("messageInput");
  const content = input?.value.trim();
  if (!content || !currentChat) return;
  try {
    await run(db.from("messages").insert({
      chat_id:currentChat.id, sender_id:user.id,
      message_type:"text", content
    }));
    input.value = "";
    await loadMessages();
  } catch(e) { note(e.message); }
}

async function loadChats() {
  try {
    const memberships = await run(db.from("chat_members")
      .select("chat_id").eq("user_id",user.id));
    const ids = memberships.map(x=>x.chat_id);
    let chats = [];
    if (ids.length) chats = await run(db.from("chats").select("*").in("id",ids));
    const pub = await run(db.from("chats").select("*")
      .eq("chat_type","public").limit(1).maybeSingle());
    if (pub && !chats.some(c=>c.id===pub.id)) chats.unshift(pub);

    if ($("chatList")) $("chatList").innerHTML = chats.map(c=>`
      <button class="chat-item" data-chat="${c.id}" data-title="${safe(c.title||c.chat_type)}" data-type="${c.chat_type}">
        💬 ${safe(c.title||c.chat_type)}
      </button>`).join("");
  } catch(e) { note(e.message); }
}

async function findMember() {
  const ph = phone($("phoneSearch")?.value);
  if (!ph) return note("ഫോൺ നമ്പർ നൽകുക");
  try {
    const p = await run(db.from("profiles").select("*")
      .eq("username",ph).maybeSingle());
    if (!p) return note("ഈ നമ്പറിൽ അംഗത്തെ കണ്ടെത്താനായില്ല");
    if (p.id === user.id) return note("ഇത് നിങ്ങളുടെ സ്വന്തം നമ്പറാണ്");

    const existing = await run(db.from("chat_members").select("chat_id")
      .eq("user_id",user.id));
    for (const m of existing) {
      const members = await run(db.from("chat_members").select("user_id")
        .eq("chat_id",m.chat_id));
      if (members.some(x=>x.user_id===p.id)) {
        const c = await run(db.from("chats").select("*").eq("id",m.chat_id).maybeSingle());
        if (c?.chat_type==="private") return openChat(c.id,p.full_name);
      }
    }

    const c = await run(db.from("chats").insert({
      chat_type:"private",title:p.full_name,created_by:user.id
    }).select().single());
    await run(db.from("chat_members").insert([
      {chat_id:c.id,user_id:user.id},
      {chat_id:c.id,user_id:p.id}
    ]));
    await loadChats();
    openChat(c.id,p.full_name);
  } catch(e) { note(e.message); }
}

async function createGroup() {
  const title = prompt("ഗ്രൂപ്പിന്റെ പേര് നൽകുക");
  if (!title?.trim()) return;
  const numbers = prompt("അംഗങ്ങളുടെ ഫോൺ നമ്പറുകൾ കോമ ഉപയോഗിച്ച് നൽകുക");
  try {
    const c = await run(db.from("chats").insert({
      chat_type:"group",title:title.trim(),created_by:user.id
    }).select().single());
    const members = [{chat_id:c.id,user_id:user.id}];
    if (numbers) {
      for (const n of numbers.split(",")) {
        const p = await run(db.from("profiles").select("id")
          .eq("username",phone(n)).maybeSingle());
        if (p && !members.some(m=>m.user_id===p.id))
          members.push({chat_id:c.id,user_id:p.id});
      }
    }
    await run(db.from("chat_members").insert(members));
    await loadChats();
    note("ഗ്രൂപ്പ് സൃഷ്ടിച്ചു");
    openChat(c.id,title,"group");
  } catch(e) { note(e.message); }
}

async function loadStatuses() {
  try {
    const rows = await run(db.from("statuses").select("*,profiles(full_name)")
      .gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}));
    if ($("statusList")) $("statusList").innerHTML = rows.map(s=>`
      <div class="status-item"><b>${safe(s.profiles?.full_name||"Member")}</b>
      <p>${safe(s.content||"")}</p>
      <small>${new Date(s.created_at).toLocaleString()}</small></div>`).join("");
  } catch(e) { note(e.message); }
}

async function addStatus() {
  const content = prompt("നിങ്ങളുടെ സ്റ്റാറ്റസ് എഴുതുക");
  if (!content?.trim()) return;
  try {
    await run(db.from("statuses").insert({
      user_id:user.id,content:content.trim(),
      expires_at:new Date(Date.now()+86400000).toISOString()
    }));
    await loadStatuses();
    note("സ്റ്റാറ്റസ് ചേർത്തു");
  } catch(e) { note(e.message); }
}

async function reactToMessage(id) {
  try {
    await run(db.from("message_reactions").insert({
      message_id:id,user_id:user.id,reaction:"❤️"
    }));
    note("റിയാക്ഷൻ ചേർത്തു");
  } catch(e) { note(e.message); }
}

async function updateProfile() {
  const name = prompt("പുതിയ പേര്",profile?.full_name||"");
  if (!name?.trim()) return;
  try {
    await run(db.from("profiles").update({full_name:name.trim()}).eq("id",user.id));
    await loadProfile();
    note("പ്രൊഫൈൽ പുതുക്കി");
  } catch(e) { note(e.message); }
}

function bind(id,event,fn) {
  $(id)?.addEventListener(event,fn);
}

bind("loginBtn","click",login);
bind("registerBtn","click",register);
bind("logoutBtn","click",logout);
bind("messageForm","submit",sendMessage);
bind("createGroupBtn","click",createGroup);
bind("searchBtn","click",findMember);
bind("addStatusBtn","click",addStatus);
bind("backBtn","click",()=>show("mainScreen"));
bind("chatMenuBtn","click",updateProfile);

document.addEventListener("click",e=>{
  const chat = e.target.closest("[data-chat]");
  if (chat) openChat(chat.dataset.chat,chat.dataset.title,chat.dataset.type);
  const react = e.target.closest("[data-react]");
  if (react) reactToMessage(react.dataset.react);
  if (e.target.closest("#publicChatBtn") && publicChatId)
    openChat(publicChatId,"ICHU CHAT PUBLIC","public");
});

["chatsTab","groupsTab","statusTab","profileTab"].forEach(id=>{
  bind(id,"click",async()=>{
    if (id==="chatsTab") await loadChats();
    if (id==="groupsTab") await loadChats();
    if (id==="statusTab") await loadStatuses();
    if (id==="profileTab") await updateProfile();
  });
});

db.auth.getSession().then(async({data})=>{
  user = data.session?.user || null;
  if (user) await startApp();
  else show("authScreen");
});

db.auth.onAuthStateChange((_event,session)=>{
  if (!session) {
    user = null;
    show("authScreen");
  }
});
