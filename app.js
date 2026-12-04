
/* =================================
   ICHU CHAT - FIXED APP ENGINE
   Existing Supabase Database
================================= */

const SUPABASE_URL = "https://vgnxiqsyupcqdojbwrlq.supabase.co";
const SUPABASE_KEY = "sb_publishable_1drJCBu9oa_is9CVrCZXMA_J7M3nCLB";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);
let me = null, activeChat = null, realtime = null, activeChatType = null;
let registering = false;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const phoneDigits = s => String(s || "").replace(/\D/g, "");
const loginEmail = p => phoneDigits(p) + "@ichuchat.invalid";

function visible(id, yes) {
  const el = $(id);
  if (!el) return;
  el.classList.toggle("hidden", !yes);
  el.style.display = yes ? "" : "none";
}

/* PERSONAL LANGUAGE + MESSAGE TRANSLATION */
const languageNames = { ml:"മലയാളം", en:"English", ar:"العربية", hi:"हिन्दी", ur:"اردو" };
const languageText = {
  ml:{languageTitle:"🌐 ഭാഷ തിരഞ്ഞെടുക്കുക",languageHelp:"ആപ്പിൽ നിങ്ങൾക്ക് ഇഷ്ടമുള്ള ഭാഷ തിരഞ്ഞെടുക്കുക.",chooseLanguage:"ആപ്പിന്റെ ഭാഷ",translationNote:"സന്ദേശം വിവർത്തനം ചെയ്യാൻ Translate അമർത്തുക. സന്ദേശം Google Translate-ലേക്ക് പോകും.",translate:"വിവർത്തനം",settings:"ക്രമീകരണങ്ങൾ",chats:"ചാറ്റുകൾ",groups:"ഗ്രൂപ്പുകൾ",status:"സ്റ്റാറ്റസ്",profile:"പ്രൊഫൈൽ",logout:"പുറത്തുകടക്കുക",message:"സന്ദേശം",welcomeTitle:"ICHU CHAT-ലേക്ക് സ്വാഗതം",authSubtitle:"നിങ്ങളുടെ സ്വന്തം ചാറ്റ് ലോകം",nameLabel:"പേര്",namePlaceholder:"നിങ്ങളുടെ പേര്",phoneLabel:"ഫോൺ നമ്പർ",phonePlaceholder:"ഫോൺ നമ്പർ",passwordLabel:"പാസ്‌വേഡ്",passwordPlaceholder:"പാസ്‌വേഡ്",login:"ലോഗിൻ",homeSubtitle:"എല്ലാവരുമായും ബന്ധം നിലനിർത്തൂ.",communityTitle:"🌍 ICHU COMMUNITY",privateChats:"സ്വകാര്യ ചാറ്റുകൾ",searchPhonePlaceholder:"ഫോൺ നമ്പർ ഉപയോഗിച്ച് തിരയുക",search:"തിരയുക",myGroups:"എന്റെ ഗ്രൂപ്പുകൾ",createGroup:"ഗ്രൂപ്പ് സൃഷ്ടിക്കുക",statusUpdates:"സ്റ്റാറ്റസ് അപ്‌ഡേറ്റുകൾ",addStatus:"സ്റ്റാറ്റസ് ചേർക്കുക",myProfile:"എന്റെ പ്രൊഫൈൽ",settingsSubtitle:"ICHU CHAT ക്രമീകരണങ്ങൾ",addNumberTitle:"നമ്പർ ചേർക്കുക",addNumberHelp:"ICHU CHAT അക്കൗണ്ടുള്ള ഫോൺ നമ്പർ നൽകി സ്വകാര്യ ചാറ്റ് തുടങ്ങാം.",groupManagement:"ഗ്രൂപ്പ് നിയന്ത്രണം",groupManagementHelp:"പുതിയ ഗ്രൂപ്പ് സൃഷ്ടിക്കാം. നിലവിലുള്ള ഗ്രൂപ്പുകൾ താഴെ കാണാം.",removeChatsTitle:"ചാറ്റുകൾ / ഗ്രൂപ്പുകൾ നീക്കം ചെയ്യുക",createAccount:"പുതിയ അക്കൗണ്ട് സൃഷ്ടിക്കുക",memberPhonePlaceholder:"അംഗത്തിന്റെ ഫോൺ നമ്പർ"},
  en:{languageTitle:"🌐 Choose Language",languageHelp:"Choose your preferred language for the app.",chooseLanguage:"App Language",translationNote:"Tap Translate under a message. The message text is sent to Google Translate.",translate:"Translate",settings:"Settings",chats:"Chats",groups:"Groups",status:"Status",profile:"Profile",logout:"Logout",message:"Message",welcomeTitle:"Welcome to ICHU CHAT",authSubtitle:"Your own world of chat",nameLabel:"Name",namePlaceholder:"Your name",phoneLabel:"Phone number",phonePlaceholder:"Phone number",passwordLabel:"Password",passwordPlaceholder:"Password",login:"Login",homeSubtitle:"Stay connected with everyone.",communityTitle:"🌍 ICHU COMMUNITY",privateChats:"Private Chats",searchPhonePlaceholder:"Search by phone number",search:"Search",myGroups:"My Groups",createGroup:"Create Group",statusUpdates:"Status Updates",addStatus:"Add Status",myProfile:"My Profile",settingsSubtitle:"ICHU CHAT settings",addNumberTitle:"Add a number",addNumberHelp:"Enter a phone number registered with ICHU CHAT to start a private chat.",groupManagement:"Group management",groupManagementHelp:"Create a new group or view your existing groups below.",removeChatsTitle:"Remove chats / groups",createAccount:"Create New Account",memberPhonePlaceholder:"Member phone number"},
  ar:{languageTitle:"🌐 اختر اللغة",languageHelp:"اختر لغتك المفضلة للتطبيق.",chooseLanguage:"لغة التطبيق",translationNote:"اضغط على ترجمة أسفل الرسالة. سيُرسل النص إلى Google Translate.",translate:"ترجمة",settings:"الإعدادات",chats:"المحادثات",groups:"المجموعات",status:"الحالة",profile:"الملف الشخصي",logout:"تسجيل الخروج",message:"رسالة",welcomeTitle:"مرحباً بك في ICHU CHAT",authSubtitle:"عالم الدردشة الخاص بك",nameLabel:"الاسم",namePlaceholder:"اسمك",phoneLabel:"رقم الهاتف",phonePlaceholder:"رقم الهاتف",passwordLabel:"كلمة المرور",passwordPlaceholder:"كلمة المرور",login:"تسجيل الدخول",homeSubtitle:"ابقَ على تواصل مع الجميع.",communityTitle:"🌍 مجتمع ICHU",privateChats:"المحادثات الخاصة",searchPhonePlaceholder:"ابحث برقم الهاتف",search:"بحث",myGroups:"مجموعاتي",createGroup:"إنشاء مجموعة",statusUpdates:"تحديثات الحالة",addStatus:"إضافة حالة",myProfile:"ملفي الشخصي",settingsSubtitle:"إعدادات ICHU CHAT",addNumberTitle:"إضافة رقم",addNumberHelp:"أدخل رقم هاتف مسجلاً في ICHU CHAT لبدء محادثة خاصة.",groupManagement:"إدارة المجموعات",groupManagementHelp:"أنشئ مجموعة جديدة أو اعرض مجموعاتك الحالية أدناه.",removeChatsTitle:"إزالة المحادثات / المجموعات",createAccount:"إنشاء حساب جديد",memberPhonePlaceholder:"رقم هاتف العضو"},
  hi:{languageTitle:"🌐 भाषा चुनें",languageHelp:"ऐप के लिए अपनी पसंदीदा भाषा चुनें।",chooseLanguage:"ऐप की भाषा",translationNote:"संदेश का अनुवाद करने के लिए Translate दबाएँ। संदेश Google Translate को भेजा जाएगा।",translate:"अनुवाद",settings:"सेटिंग्स",chats:"चैट",groups:"समूह",status:"स्टेटस",profile:"प्रोफ़ाइल",logout:"लॉग आउट",message:"संदेश",welcomeTitle:"ICHU CHAT में आपका स्वागत है",authSubtitle:"आपकी अपनी चैट दुनिया",nameLabel:"नाम",namePlaceholder:"आपका नाम",phoneLabel:"फ़ोन नंबर",phonePlaceholder:"फ़ोन नंबर",passwordLabel:"पासवर्ड",passwordPlaceholder:"पासवर्ड",login:"लॉग इन",homeSubtitle:"सबसे जुड़े रहें।",communityTitle:"🌍 ICHU समुदाय",privateChats:"निजी चैट",searchPhonePlaceholder:"फ़ोन नंबर से खोजें",search:"खोजें",myGroups:"मेरे समूह",createGroup:"समूह बनाएँ",statusUpdates:"स्टेटस अपडेट",addStatus:"स्टेटस जोड़ें",myProfile:"मेरी प्रोफ़ाइल",settingsSubtitle:"ICHU CHAT सेटिंग्स",addNumberTitle:"नंबर जोड़ें",addNumberHelp:"निजी चैट शुरू करने के लिए ICHU CHAT से जुड़ा फ़ोन नंबर दर्ज करें।",groupManagement:"समूह प्रबंधन",groupManagementHelp:"नया समूह बनाएँ या नीचे अपने मौजूदा समूह देखें।",removeChatsTitle:"चैट / समूह हटाएँ",createAccount:"नया खाता बनाएँ",memberPhonePlaceholder:"सदस्य का फ़ोन नंबर"},
  ur:{languageTitle:"🌐 زبان منتخب کریں",languageHelp:"ایپ کے لیے اپنی پسندیدہ زبان منتخب کریں۔",chooseLanguage:"ایپ کی زبان",translationNote:"پیغام کا ترجمہ کرنے کے لیے Translate دبائیں۔ متن Google Translate کو بھیجا جائے گا۔",translate:"ترجمہ",settings:"ترتیبات",chats:"چیٹس",groups:"گروپس",status:"اسٹیٹس",profile:"پروفائل",logout:"لاگ آؤٹ",message:"پیغام",welcomeTitle:"ICHU CHAT میں خوش آمدید",authSubtitle:"آپ کی اپنی چیٹ دنیا",nameLabel:"نام",namePlaceholder:"آپ کا نام",phoneLabel:"فون نمبر",phonePlaceholder:"فون نمبر",passwordLabel:"پاس ورڈ",passwordPlaceholder:"پاس ورڈ",login:"لاگ اِن",homeSubtitle:"سب کے ساتھ رابطے میں رہیں۔",communityTitle:"🌍 ICHU کمیونٹی",privateChats:"نجی چیٹس",searchPhonePlaceholder:"فون نمبر سے تلاش کریں",search:"تلاش",myGroups:"میرے گروپس",createGroup:"گروپ بنائیں",statusUpdates:"اسٹیٹس اپ ڈیٹس",addStatus:"اسٹیٹس شامل کریں",myProfile:"میری پروفائل",settingsSubtitle:"ICHU CHAT کی ترتیبات",addNumberTitle:"نمبر شامل کریں",addNumberHelp:"نجی چیٹ شروع کرنے کے لیے ICHU CHAT کا فون نمبر درج کریں۔",groupManagement:"گروپ مینجمنٹ",groupManagementHelp:"نیا گروپ بنائیں یا نیچے اپنے موجودہ گروپس دیکھیں۔",removeChatsTitle:"چیٹس / گروپس ہٹائیں",createAccount:"نیا اکاؤنٹ بنائیں",memberPhonePlaceholder:"رکن کا فون نمبر"},
};
let appLanguage = "ml";
function languageKey() { return "ichu_language_" + (me?.id || "guest"); }
function applyLanguage() {
  appLanguage = localStorage.getItem(languageKey()) || "ml";
  const dict = languageText[appLanguage] || languageText.ml;
  document.documentElement.lang = appLanguage;
  document.documentElement.dir = appLanguage === "ar" || appLanguage === "ur" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.dataset.i18n;
    if (dict[key]) el.textContent = dict[key];
  });
  const selector = $("appLanguage");
  if (selector) selector.value = appLanguage;
  const msg = $("messageInput");
  if (msg) msg.placeholder = dict.message;
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    const key = el.dataset.i18nPlaceholder;
    if (dict[key]) el.placeholder = dict[key];
  });
  document.querySelectorAll("[data-tab]").forEach(btn => {
    const key = btn.dataset.tab;
    const span = btn.querySelector("span");
    if (span && dict[key]) span.textContent = dict[key];
  });
  const logoutBtn = $("logoutBtn");
  if (logoutBtn) logoutBtn.textContent = dict.logout;
  const registerBtn = $("registerBtn");
  if (registerBtn && dict.createAccount && !registering) registerBtn.textContent = dict.createAccount;
}
function chooseAppLanguage(value) {
  if (!languageText[value]) return;
  appLanguage = value;
  localStorage.setItem(languageKey(), value);
  applyLanguage();
  note("Language changed to " + languageNames[value]);
}
function translateMessage(text) {
  const target = appLanguage || "ml";
  const url = "https://translate.google.com/?sl=auto&tl=" +
    encodeURIComponent(target) + "&text=" + encodeURIComponent(text) + "&op=translate";
  window.open(url, "_blank", "noopener");
}

function note(message) {
  const el = $("authMessage");
  if (el) el.textContent = message;
  const toast = $("toast");
  if (toast) {
    toast.textContent = message;
    toast.style.display = "block";
    clearTimeout(note.timer);
    note.timer = setTimeout(() => toast.style.display = "none", 3000);
  }
}

function showTab(tab) {
  ["chats", "groups", "status", "profile"].forEach(name =>
    visible(name + "Tab", name === tab)
  );
  document.querySelectorAll("[data-tab]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.tab === tab)
  );
}

async function refreshHome() {
  await Promise.all([loadChats(), loadGroups(), loadStatuses(), loadProfile()]);
}

async function showApp() {
  visible("authScreen", !me);
  visible("mainScreen", !!me);
  visible("chatScreen", false);
  visible("settingsScreen", false);
  visible("communityScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);

  if (me) {
    applyLanguage();
    if ($("welcomeName")) $("welcomeName").textContent =
      "Hello, " + (me.full_name || me.phone || "ICHU");
    showTab("chats");
    await refreshHome();
  }
}

/* REGISTER */

async function register() {
  if (!registering) {
    registering = true;
    visible("registerFields", true);
    if ($("registerBtn")) $("registerBtn").textContent = "Create Account";
    note("നിങ്ങളുടെ പേര് നൽകി വീണ്ടും Create Account അമർത്തുക");
    $("fullName")?.focus();
    return;
  }

  const name = $("fullName")?.value.trim();
  const phone = phoneDigits($("phone")?.value);
  const password = $("password")?.value;

  if (!name || phone.length < 8 || !password || password.length < 6)
    return note("പേര്, ശരിയായ ഫോൺ നമ്പർ, കുറഞ്ഞത് 6 അക്ഷരമുള്ള പാസ്‌വേഡ് നൽകുക");

  const { data, error } = await db.auth.signUp({
    email: loginEmail(phone),
    password,
    options: { data: { full_name: name } }
  });

  if (error) return note(error.message);

  if (!data.session) {
    return note("Email confirmation ആവശ്യമാണ്. Supabase Auth settings പരിശോധിക്കുക.");
  }

  me = { ...data.user, phone, full_name: name };

  const { error: profileError } = await db.from("profiles").upsert({
    id: me.id,
    full_name: name,
    phone: phone,
    username: "user" + phone
  });

  if (profileError) return note(profileError.message);
  registering = false;
  await showApp();
}

/* LOGIN */

async function login() {
  const phone = phoneDigits($("phone")?.value);
  const password = $("password")?.value;

  if (phone.length < 8 || !password)
    return note("ഫോൺ നമ്പറും പാസ്‌വേഡും നൽകുക");

  const { data, error } = await db.auth.signInWithPassword({
    email: loginEmail(phone), password
  });

  if (error) return note(error.message);

  const { data: profile } = await db.from("profiles")
    .select("*").eq("id", data.user.id).maybeSingle();

  const savedName = profile?.full_name ||
    data.user.user_metadata?.full_name || phone;

  // Save this account's phone number so other members can find it.
  const { error: saveProfileError } = await db.from("profiles").upsert({
    id: data.user.id,
    full_name: savedName,
    phone: phone,
    username: profile?.username || ("user" + phone)
  });

  if (saveProfileError) return note("Profile update: " + saveProfileError.message);

  me = {
    ...data.user,
    phone,
    full_name: savedName
  };

  await showApp();
}

/* LOGOUT */

async function logout() {
  if (realtime) await db.removeChannel(realtime);
  realtime = null;
  await db.auth.signOut();
  me = null;
  activeChat = null;
  registering = false;
  visible("registerFields", false);
  if ($("registerBtn")) $("registerBtn").textContent = "Create New Account";
  await showApp();
}

/* PUBLIC COMMUNITY - MEMBERSHIP USING EXISTING chat_members TABLE */

async function getCommunityChat() {
  const { data, error } = await db.from("chats")
    .select("*").eq("chat_type", "public").limit(1).maybeSingle();
  if (error) throw error;
  if (data) return data;

  const { data: created, error: createError } = await db.from("chats")
    .insert({
      chat_type: "public",
      title: "ICHU COMMUNITY",
      created_by: me.id
    }).select().single();
  if (createError) throw createError;
  return created;
}

async function openCommunityPage() {
  visible("homeScreen", false);
  visible("settingsScreen", false);
  visible("communityScreen", true);
  visible("bottomNav", false);

  const button = $("joinCommunityBtn");
  if (!button || !me) return;
  button.disabled = true;
  button.textContent = "സ്ഥിതി പരിശോധിക്കുന്നു...";
  try {
    const community = await getCommunityChat();
    const { data: membership, error } = await db.from("chat_members")
      .select("user_id").eq("chat_id", community.id)
      .eq("user_id", me.id).maybeSingle();
    if (error) throw error;
    button.textContent = membership ? "Open ICHU COMMUNITY →" : "Join Community →";
  } catch (e) {
    button.textContent = "Join Community →";
    note("Community പരിശോധിക്കാൻ കഴിഞ്ഞില്ല: " + e.message);
  } finally {
    button.disabled = false;
  }
}

function closeCommunityPage() {
  visible("communityScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);
}

async function publicChat() {
  if (!me) return;
  let community;
  try {
    community = await getCommunityChat();
  } catch (e) {
    return note("Community തുറക്കാനായില്ല: " + e.message);
  }

  const { data: membership, error: checkError } = await db.from("chat_members")
    .select("user_id").eq("chat_id", community.id)
    .eq("user_id", me.id).maybeSingle();
  if (checkError) return note("അംഗത്വം പരിശോധിക്കാനായില്ല: " + checkError.message);

  if (!membership) {
    const { error: joinError } = await db.from("chat_members").insert({
      chat_id: community.id,
      user_id: me.id
    });
    if (joinError) return note("Community-യിൽ ചേരാനായില്ല: " + joinError.message);
  }

  visible("communityScreen", false);
  await openChat(community.id, community.title || "ICHU COMMUNITY", "public");
}

async function leaveCommunity() {
  if (activeChatType !== "public" || !activeChat) return;
  if (!confirm("ICHU COMMUNITY-യിൽ നിന്ന് പുറത്തുകടക്കണോ? പിന്നീട് വീണ്ടും Join ചെയ്യാം.")) return;
  const communityId = activeChat;
  const { error } = await db.from("chat_members")
    .delete().eq("chat_id", communityId).eq("user_id", me.id);
  if (error) return note("Community വിടാനായില്ല: " + error.message);

  if (realtime) await db.removeChannel(realtime);
  realtime = null;
  activeChat = null;
  activeChatType = null;
  visible("chatScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);
  await refreshHome();
  note("നിങ്ങൾ ICHU COMMUNITY വിട്ടു. പിന്നീട് വീണ്ടും ചേരാം.");
}

/* OPEN CHAT */

async function openChat(id, title, type) {
  activeChat = id;
  activeChatType = type;
  visible("groupInfoPanel", false);
  if ($("chatTitle")) $("chatTitle").textContent = title || "Chat";
  if ($("chatSubtitle")) $("chatSubtitle").textContent =
    type === "public" ? "Public Community" :
    type === "group" ? "Group Chat" : "Private Chat";

  visible("homeScreen", false);
  visible("bottomNav", false);
  visible("chatScreen", true);

  if (realtime) await db.removeChannel(realtime);
  realtime = null;

  await loadMessages();

  realtime = db.channel("chat-" + id)
    .on("postgres_changes", {
      event: "*", schema: "public", table: "messages",
      filter: "chat_id=eq." + id
    }, () => loadMessages())
    .subscribe();
}

/* MESSAGES */

async function loadMessages() {
  if (!activeChat) return;

  const { data, error } = await db.from("messages")
    .select("*").eq("chat_id", activeChat)
    .order("created_at", { ascending: true }).limit(200);

  if (error) return note(error.message);

  const box = $("messages");
  if (!box) return;

  box.innerHTML = (data || []).map(m => `
    <div class="message ${m.sender_id === me.id ? "mine" : ""}">
      <small>${m.sender_id === me.id ? "You" : "Member"}
      · ${new Date(m.created_at).toLocaleTimeString()}</small>
      <div>${esc(m.content)}</div>
      <div class="message-tools">
        <button type="button" data-translate="${esc(m.content)}">${(languageText[appLanguage] || languageText.ml).translate}</button>
        <button type="button" data-react="${m.id}">❤️</button>
      </div>
    </div>
  `).join("");

  box.scrollTop = box.scrollHeight;
}

async function sendMessage(e) {
  e.preventDefault();
  const input = $("messageInput");
  const content = input?.value.trim();

  if (!content || !activeChat) return;

  const { error } = await db.from("messages").insert({
    chat_id: activeChat,
    sender_id: me.id,
    message_type: "text",
    content
  });

  if (error) return note(error.message);

  input.value = "";
  await loadMessages();
}

/* PRIVATE CHATS */

async function loadChats() {
  if (!me) return;

  const box = $("chatList");
  if (!box) return;

  const { data: members, error } = await db.from("chat_members")
    .select("chat_id").eq("user_id", me.id);

  if (error) return note(error.message);

  const ids = [...new Set((members || []).map(x => x.chat_id))];

  if (!ids.length) {
    box.innerHTML = "സ്വകാര്യ ചാറ്റുകളില്ല";
    return;
  }

  const { data, error: chatError } = await db.from("chats")
    .select("*").in("id", ids).eq("chat_type", "private");

  if (chatError) return note(chatError.message);

  box.innerHTML = (data || []).map(c => `
    <button data-open="${c.id}" data-title="${esc(c.title)}" data-type="private">
      💬 ${esc(c.title || "Private Chat")}
    </button>
  `).join("");
}

async function searchMember() {
  const phone = phoneDigits($("phoneSearch")?.value);
  if (phone.length < 8) return note("ഫോൺ നമ്പർ നൽകുക");

  // Find by the saved phone number first; keep legacy username lookup as fallback.
  let { data, error } = await db.from("profiles")
    .select("*").eq("phone", phone).maybeSingle();

  if (error) return note("Search error: " + error.message);

  if (!data) {
    const legacy = await db.from("profiles")
      .select("*").eq("username", "user" + phone).maybeSingle();
    data = legacy.data;
    error = legacy.error;
  }

  if (error) return note("Search error: " + error.message);
  if (!data) return note("അംഗത്തെ കണ്ടെത്താനായില്ല");
  if (data.id === me.id) return note("ഇത് നിങ്ങളുടെ സ്വന്തം നമ്പറാണ്");

  const { data: existingMembers, error: memberError } = await db
    .from("chat_members").select("chat_id").eq("user_id", me.id);

  if (memberError) return note(memberError.message);

  const ids = (existingMembers || []).map(x => x.chat_id);
  let existing = null;

  if (ids.length) {
    const { data: chats } = await db.from("chats")
      .select("*").in("id", ids).eq("chat_type", "private");

    for (const chat of chats || []) {
      const { data: other } = await db.from("chat_members")
        .select("user_id").eq("chat_id", chat.id).eq("user_id", data.id)
        .maybeSingle();
      if (other) { existing = chat; break; }
    }
  }

  if (existing) return openChat(existing.id, existing.title, "private");

  const { data: chat, error: createError } = await db.from("chats")
    .insert({
      chat_type: "private",
      title: data.full_name || phone,
      created_by: me.id
    }).select().single();

  if (createError) return note(createError.message);

  const { error: addError } = await db.from("chat_members").insert([
    { chat_id: chat.id, user_id: me.id },
    { chat_id: chat.id, user_id: data.id }
  ]);

  if (addError) return note(addError.message);

  await loadChats();
  await openChat(chat.id, chat.title, "private");
}

/* GROUPS */

async function createGroup() {
  const title = prompt("ഗ്രൂപ്പിന്റെ പേര് നൽകുക");
  if (!title?.trim()) return;

  const numbers = prompt("അംഗങ്ങളുടെ ഫോൺ നമ്പറുകൾ കോമ ഉപയോഗിച്ച് നൽകുക");
  const ids = [];

  for (const n of (numbers || "").split(",")) {
    const p = phoneDigits(n);
    if (!p) continue;

    const { data } = await db.from("profiles")
      .select("id").eq("username", "user" + p).maybeSingle();

    if (data && data.id !== me.id) ids.push(data.id);
  }

  const uniqueIds = [...new Set(ids)];

  const { data: chat, error } = await db.from("chats").insert({
    chat_type: "group",
    title: title.trim(),
    created_by: me.id
  }).select().single();

  if (error) return note(error.message);

  const rows = [me.id, ...uniqueIds].map(user_id => ({
    chat_id: chat.id, user_id
  }));

  const { error: memberError } = await db.from("chat_members").insert(rows);
  if (memberError) return note(memberError.message);

  await loadGroups();
  await openChat(chat.id, chat.title, "group");
}

async function loadGroups() {
  if (!me || !$("groupList")) return;

  const { data: members, error } = await db.from("chat_members")
    .select("chat_id").eq("user_id", me.id);

  if (error) return note(error.message);

  const ids = [...new Set((members || []).map(x => x.chat_id))];

  if (!ids.length) {
    $("groupList").innerHTML = "ഗ്രൂപ്പുകളില്ല";
    return;
  }

  const { data, error: groupError } = await db.from("chats")
    .select("*").in("id", ids).eq("chat_type", "group");

  if (groupError) return note(groupError.message);

  $("groupList").innerHTML = (data || []).map(c => `
    <button data-open="${c.id}" data-title="${esc(c.title)}" data-type="group">
      👥 ${esc(c.title)}
    </button>
  `).join("");
}


/* GROUP MEMBER MANAGEMENT */
async function openGroupInfo() {
  if (activeChatType !== "group" || !activeChat) {
    return note("ഈ സൗകര്യം ഗ്രൂപ്പ് ചാറ്റിൽ മാത്രം ലഭ്യമാണ്");
  }
  visible("chatMenuPanel", false);
  visible("groupInfoPanel", true);
  await loadGroupMembers();
}

function openChatMenu() {
  if (!activeChat) return;
  if (activeChatType === "group") return openGroupInfo();
  const panel = $("chatMenuPanel");
  if (!panel) return;
  const isMuted = localStorage.getItem("ichu_chat_muted_" + activeChat) === "1";
  const muteButton = panel.querySelector('[data-chat-action="mute"]');
  if (muteButton) muteButton.textContent = isMuted ? "🔔 Notifications Unmute" : "🔕 Notifications Mute";
  const willOpen = panel.classList.contains("hidden");
  visible("chatMenuPanel", willOpen);
  $("chatMenuBtn")?.setAttribute("aria-expanded", String(willOpen));
}

function handleChatMenuAction(action) {
  if (!activeChat) return;
  visible("chatMenuPanel", false);
  $("chatMenuBtn")?.setAttribute("aria-expanded", "false");
  if (action === "info") {
    note(activeChatType === "public" ? "ICHU COMMUNITY · പൊതുചർച്ചാ വേദി · A Product of ICHUNETCKD" : "ICHU CHAT · സ്വകാര്യ ചാറ്റ്");
    return;
  }
  if (action === "mute") {
    const key = "ichu_chat_muted_" + activeChat;
    const muted = localStorage.getItem(key) === "1";
    if (muted) localStorage.removeItem(key);
    else localStorage.setItem(key, "1");
    note(muted ? "ഈ ചാറ്റിന്റെ mute മാറ്റി" : "ഈ ചാറ്റ് ഈ ഉപകരണത്തിൽ mute ചെയ്തു");
    return;
  }
  if (action === "exit") {
    if (activeChatType === "public") return leaveCommunity();
    $("backBtn")?.click();
  }
}

async function loadGroupMembers() {
  const box = $("groupMemberList");
  if (!box || !activeChat) return;
  box.innerHTML = "<p>അംഗങ്ങളെ ലോഡ് ചെയ്യുന്നു...</p>";
  const { data: rows, error } = await db.from("chat_members")
    .select("user_id").eq("chat_id", activeChat);
  if (error) {
    box.innerHTML = "<p>" + esc(error.message) + "</p>";
    return;
  }
  const ids = [...new Set((rows || []).map(x => x.user_id))];
  if (!ids.length) {
    box.innerHTML = "<p>അംഗങ്ങളില്ല.</p>";
    return;
  }
  const { data: profiles, error: profileError } = await db.from("profiles")
    .select("id,full_name,phone,username").in("id", ids);
  if (profileError) {
    box.innerHTML = "<p>പേരുകൾ ലഭിച്ചില്ല: " + esc(profileError.message) + "</p>";
    return;
  }
  box.innerHTML = (profiles || []).map(p =>
    '<div class="manage-row"><div><b>' + esc(p.full_name || p.username || "ICHU CHAT Member") +
    '</b><small>' + esc(p.phone || "") + (p.id === me.id ? " · You" : "") +
    '</small></div></div>'
  ).join("");
}

async function addGroupMember() {
  if (activeChatType !== "group" || !activeChat) return;
  const input = $("groupMemberPhone");
  const phone = phoneDigits(input?.value);
  if (phone.length < 8) return note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
  const { data: profile, error } = await db.from("profiles")
    .select("id,full_name,phone").eq("phone", phone).maybeSingle();
  if (error) return note("തിരച്ചിൽ പരാജയപ്പെട്ടു: " + error.message);
  if (!profile) return note("ഈ നമ്പറിൽ ICHU CHAT അക്കൗണ്ട് കണ്ടെത്തിയില്ല");
  const { data: current, error: memberError } = await db.from("chat_members")
    .select("user_id").eq("chat_id", activeChat).eq("user_id", profile.id).maybeSingle();
  if (memberError) return note(memberError.message);
  if (current) return note("ഈ അംഗം ഇതിനകം ഗ്രൂപ്പിലുണ്ട്");
  const { error: addError } = await db.from("chat_members").insert({
    chat_id: activeChat, user_id: profile.id
  });
  if (addError) return note("അംഗത്തെ ചേർക്കാനായില്ല: " + addError.message);
  input.value = "";
  await loadGroupMembers();
  note("ഗ്രൂപ്പിൽ അംഗത്തെ ചേർത്തു");
}

async function leaveCurrentGroup() {
  if (activeChatType !== "group" || !activeChat) return;
  if (!confirm("ഈ ഗ്രൂപ്പിൽ നിന്ന് പുറത്തുകടക്കണോ?")) return;
  const leavingChat = activeChat;
  const { error } = await db.from("chat_members")
    .delete().eq("chat_id", leavingChat).eq("user_id", me.id);
  if (error) return note("ഗ്രൂപ്പ് വിടാനായില്ല: " + error.message);
  if (realtime) await db.removeChannel(realtime);
  realtime = null;
  activeChat = null;
  activeChatType = null;
  visible("groupInfoPanel", false);
  visible("chatScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);
  await refreshHome();
  note("നിങ്ങൾ ഗ്രൂപ്പിൽ നിന്ന് പുറത്തുകടന്നു");
}

/* STATUS */

async function loadStatuses() {
  if (!me || !$("statusList")) return;

  const { data, error } = await db.from("statuses").select("*")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  if (error) return note(error.message);

  $("statusList").innerHTML = (data || []).map(s => `
    <div class="status-item">
      <b>${esc(s.content)}</b>
      <small>${new Date(s.created_at).toLocaleString()}</small>
    </div>
  `).join("") || "പുതിയ സ്റ്റാറ്റസുകളില്ല";
}

async function addStatus() {
  const content = prompt("നിങ്ങളുടെ സ്റ്റാറ്റസ് എഴുതുക");
  if (!content?.trim()) return;

  const { error } = await db.from("statuses").insert({
    user_id: me.id,
    content: content.trim(),
    expires_at: new Date(Date.now() + 86400000).toISOString()
  });

  if (error) return note(error.message);

  await loadStatuses();
  note("സ്റ്റാറ്റസ് ചേർത്തു");
}

/* PROFILE */

async function loadProfile() {
  if (!me || !$("profileInfo")) return;

  const { data, error } = await db.from("profiles")
    .select("*").eq("id", me.id).maybeSingle();

  if (error) return note(error.message);

  $("profileInfo").innerHTML = `
    <h3>${esc(data?.full_name || me.full_name)}</h3>
    <p>ഫോൺ: ${esc(me.phone || "")}</p>
    <p>Username: ${esc(data?.username || "")}</p>
  `;

}

/* REACTIONS */

async function react(id) {
  const { error } = await db.from("message_reactions").insert({
    message_id: id,
    user_id: me.id,
    reaction: "❤️"
  });

  if (error) return note(error.message);
  note("റിയാക്ഷൻ ചേർത്തു");
}


/* SETTINGS AND ACCOUNT MANAGEMENT */
async function openSettings() {
  if (!me) return;
  visible("homeScreen", false);
  visible("chatScreen", false);
  visible("bottomNav", false);
  visible("settingsScreen", true);
  applyLanguage();
  await loadManageList();
}

async function closeSettings() {
  visible("settingsScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);
  await refreshHome();
}

async function addNumberFromSettings() {
  const input = $("settingsPhone");
  const value = phoneDigits(input?.value);
  if (value.length < 8) return note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
  if ($("phoneSearch")) $("phoneSearch").value = value;
  await searchMember();
  if (input) input.value = "";
}

async function loadManageList() {
  const box = $("settingsManageList");
  if (!box || !me) return;
  box.innerHTML = "<p>ലോഡ് ചെയ്യുന്നു...</p>";

  const { data: memberships, error } = await db.from("chat_members")
    .select("chat_id").eq("user_id", me.id);
  if (error) {
    box.innerHTML = "<p>ലിസ്റ്റ് ലഭിച്ചില്ല: " + esc(error.message) + "</p>";
    return;
  }
  const ids = [...new Set((memberships || []).map(x => x.chat_id))];
  if (!ids.length) {
    box.innerHTML = "<p>ഇപ്പോൾ ചാറ്റുകളോ ഗ്രൂപ്പുകളോ ഇല്ല.</p>";
    return;
  }

  const { data: chats, error: chatError } = await db.from("chats")
    .select("id,title,chat_type,created_by").in("id", ids)
    .in("chat_type", ["private", "group"]);
  if (chatError) {
    box.innerHTML = "<p>ലിസ്റ്റ് ലഭിച്ചില്ല: " + esc(chatError.message) + "</p>";
    return;
  }
  box.innerHTML = (chats || []).map(c =>
    '<div class="manage-row"><div><b>' +
    (c.chat_type === "group" ? "👥 " : "💬 ") + esc(c.title || "Chat") +
    '</b><small>' + (c.chat_type === "group" ? "ഗ്രൂപ്പ്" : "സ്വകാര്യ ചാറ്റ്") +
    '</small></div><button type="button" class="remove-btn" data-remove-chat="' +
    esc(c.id) + '">Remove</button></div>'
  ).join("") || "<p>മാനേജ് ചെയ്യാനുള്ള ചാറ്റുകളില്ല.</p>";
}

async function removeMyMembership(chatId) {
  if (!confirm("ഈ ചാറ്റ് നിങ്ങളുടെ ലിസ്റ്റിൽ നിന്ന് മാറ്റട്ടേ? മറ്റുള്ളവരുടെ സന്ദേശങ്ങൾ ഡിലീറ്റ് ചെയ്യില്ല.")) return;
  const { error } = await db.from("chat_members")
    .delete().eq("chat_id", chatId).eq("user_id", me.id);
  if (error) return note("നീക്കം ചെയ്യാനായില്ല: " + error.message);
  if (activeChat === chatId) {
    if (realtime) await db.removeChannel(realtime);
    realtime = null;
    activeChat = null;
    visible("chatScreen", false);
    visible("homeScreen", true);
    visible("bottomNav", true);
  }
  note("നിങ്ങളുടെ ലിസ്റ്റിൽ നിന്ന് നീക്കി");
  await loadManageList();
  await refreshHome();
}

/* NAVIGATION */

document.addEventListener("click", async e => {
  const tab = e.target.closest("[data-tab]");
  if (tab && me) {
    const name = tab.dataset.tab;
    showTab(name);
    if (name === "status") await loadStatuses();
    if (name === "profile") await loadProfile();
    applyLanguage();
    return;
  }

  const open = e.target.closest("[data-open]");
  if (open) return openChat(
    open.dataset.open, open.dataset.title, open.dataset.type
  );

  const translation = e.target.closest("[data-translate]");
  if (translation) return translateMessage(translation.dataset.translate);

  const reaction = e.target.closest("[data-react]");
  if (reaction) return react(reaction.dataset.react);
});

/* BUTTONS */

$("loginBtn")?.addEventListener("click", login);
$("registerBtn")?.addEventListener("click", register);
$("logoutBtn")?.addEventListener("click", logout);
$("publicChatBtn")?.addEventListener("click", openCommunityPage);
$("communityBackBtn")?.addEventListener("click", closeCommunityPage);
$("communityLaterBtn")?.addEventListener("click", closeCommunityPage);
$("joinCommunityBtn")?.addEventListener("click", publicChat);
$("searchBtn")?.addEventListener("click", searchMember);
$("createGroupBtn")?.addEventListener("click", createGroup);
$("addStatusBtn")?.addEventListener("click", addStatus);
$("messageForm")?.addEventListener("submit", sendMessage);

$("backBtn")?.addEventListener("click", async () => {
  if (realtime) await db.removeChannel(realtime);
  realtime = null;
  activeChat = null;
  visible("chatScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);
  await refreshHome();
});

$("settingsBtn")?.addEventListener("click", openSettings);
$("appLanguage")?.addEventListener("change", e => chooseAppLanguage(e.target.value));
$("settingsBackBtn")?.addEventListener("click", closeSettings);
$("settingsAddNumberBtn")?.addEventListener("click", addNumberFromSettings);
$("settingsCreateGroupBtn")?.addEventListener("click", createGroup);
$("settingsManageList")?.addEventListener("click", e => {
  const btn = e.target.closest("[data-remove-chat]");
  if (btn) removeMyMembership(btn.dataset.removeChat);
});

$("chatMenuBtn")?.addEventListener("click", openChatMenu);
$("chatMenuPanel")?.addEventListener("click", e => {
  const action = e.target.closest("[data-chat-action]");
  if (action) handleChatMenuAction(action.dataset.chatAction);
});
$("addGroupMemberBtn")?.addEventListener("click", addGroupMember);
$("closeGroupInfoBtn")?.addEventListener("click", () => visible("groupInfoPanel", false));
$("leaveGroupBtn")?.addEventListener("click", leaveCurrentGroup);

/* START */

async function startApp() {
  try {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session) {
      const u = data.session.user;
      const { data: profile } = await db.from("profiles")
        .select("*").eq("id", u.id).maybeSingle();

      const currentPhone = phoneDigits(u.email?.split("@")[0] || "");

      // Backfill the signed-in user's own phone for accounts created before this fix.
      if (currentPhone) {
        const { error: backfillError } = await db.from("profiles").upsert({
          id: u.id,
          full_name: profile?.full_name || u.user_metadata?.full_name || currentPhone,
          phone: currentPhone,
          username: profile?.username || ("user" + currentPhone)
        });
        if (backfillError) note("Profile phone save: " + backfillError.message);
      }

      me = {
        ...u,
        phone: currentPhone,
        full_name: profile?.full_name ||
          u.user_metadata?.full_name || "ICHU CHAT"
      };
    }

    await showApp();
    applyLanguage();
  } catch (e) {
    note("ആപ്പ് ആരംഭിക്കാൻ കഴിഞ്ഞില്ല: " + e.message);
  }
}

startApp();
   
