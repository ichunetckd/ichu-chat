/* ICHU CHAT: five supported UI locales use complete locale-specific labels. */

/* =================================
   ICHU CHAT - FIXED APP ENGINE
   Existing Supabase Database
================================= */

const SUPABASE_URL = "https://vgnxiqsyupcqdojbwrlq.supabase.co";
const SUPABASE_KEY = "sb_publishable_1drJCBu9oa_is9CVrCZXMA_J7M3nCLB";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);


const $ = id => document.getElementById(id);

// PWA installation prompt: show the native browser install dialog when available.
let ichuInstallPrompt = null;
const installCard = $("installAppCard");
const installButton = $("installAppBtn");
const installHelp = $("installAppHelp");
const isStandaloneApp = () =>
  window.matchMedia?.("(display-mode: standalone)")?.matches ||
  window.navigator.standalone === true;

if (isStandaloneApp() && installCard) installCard.classList.add("hidden");

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  ichuInstallPrompt = event;
  if (installCard) installCard.classList.remove("hidden");
  if (installButton) installButton.innerHTML = '<span aria-hidden="true">↓</span> Install Now';
  if (installHelp) installHelp.textContent = "ഇപ്പോൾ തന്നെ ഇൻസ്റ്റാൾ ചെയ്യാം · Install directly";
});

installButton?.addEventListener("click", async () => {
  if (ichuInstallPrompt) {
    ichuInstallPrompt.prompt();
    const choice = await ichuInstallPrompt.userChoice;
    ichuInstallPrompt = null;
    if (choice?.outcome === "accepted") {
      if (installHelp) installHelp.textContent = "ICHU CHAT ഇൻസ്റ്റാൾ ചെയ്യുന്നു…";
    } else if (installHelp) {
      installHelp.textContent = "ഇൻസ്റ്റാൾ ചെയ്യാൻ വീണ്ടും ബട്ടൺ അമർത്താം.";
    }
    return;
  }
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) {
    if (installHelp) installHelp.textContent = "Safari-യിലെ Share ബട്ടൺ അമർത്തി “Add to Home Screen” തിരഞ്ഞെടുക്കുക.";
  } else if (/Android/i.test(ua)) {
    if (installHelp) installHelp.textContent = "Chrome ⋮ മെനു തുറന്ന് “Install app” അല്ലെങ്കിൽ “Add to Home screen” തിരഞ്ഞെടുക്കുക.";
  } else if (installHelp) {
    installHelp.textContent = "ബ്രൗസറിന്റെ മെനുവിൽ നിന്ന് “Install app” / “Add to Home Screen” തിരഞ്ഞെടുക്കുക.";
  }
});

window.addEventListener("appinstalled", () => {
  ichuInstallPrompt = null;
  if (installCard) installCard.classList.add("hidden");
});

// Bind login controls immediately, before the rest of the app initializes.
// This keeps login usable even if an unrelated feature later fails to initialize.
$("phone")?.addEventListener("input", event => { loginDraft.phone = event.target.value; });
$("password")?.addEventListener("input", event => { loginDraft.password = event.target.value; });
$("loginBtn")?.addEventListener("click", () => login());
window.__ichuLoginBound = !!$("loginBtn");
let me = null, activeChat = null, realtime = null, activeChatType = null;
let activeChatPeerProfile = null;
let activeChatCanModerate = false;
let chatOpenToken = 0;
let messageLoadToken = 0;
let sendingMessage = false;

// Capture chat-row taps before nested name/profile handlers can intercept them.
// This is the primary navigation path for private chats, groups and community.
document.addEventListener("click", event => {
  const row = event.target?.closest?.("[data-open]");
  if (!row) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!me) {
    note("ചാറ്റ് തുറക്കാൻ ആദ്യം ലോഗിൻ ചെയ്യുക.");
    return;
  }
  openChat(row.dataset.open, row.dataset.title, row.dataset.type).catch(error => {
    console.error("Chat open failed:", error);
    note("ചാറ്റ് തുറക്കാനായില്ല: " + (error?.message || "വീണ്ടും ശ്രമിക്കുക"));
  });
}, true);
let statusDraftFile = null;
let statusDraftMode = 'text';
let statusDraftColor = '#075e54';
let loadedStatusesById = new Map();
let statusPreviewObjectUrl = null;
let replyToMessage = null;
let visibleMessagesById = new Map();
let forwardingMessageId = null;
let registering = false;
let onlineChannel = null;
let onlineUserIds = new Set();
let lastSeenTimer = null;
let typingStopTimer = null;
let privacyPrefs = { lastSeen: true, readReceipts: true };
let voiceTypingRecognition = null;
let voiceRecorder = null;
let voiceStream = null;
let voiceChunks = [];
let voiceChatAtStart = null;
let voiceMimeType = "";
let voiceBytes = 0;
const MAX_VOICE_BYTES = 9 * 1024 * 1024;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const phoneDigits = s => String(s || "").replace(/\D/g, "");
const loginEmail = p => phoneDigits(p) + "@ichuchat.invalid";

/* PROFILE PHOTO DISPLAY HELPERS */
function safeAvatarUrl(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "vgnxiqsyupcqdojbwrlq.supabase.co") return "";
    if (!parsed.pathname.includes("/storage/v1/object/public/avatars/")) return "";
    return parsed.href;
  } catch (_) { return ""; }
}
function avatarMarkup(url, name, className = "list-avatar") {
  const safeUrl = safeAvatarUrl(url);
  const initial = esc((String(name || "I").trim().charAt(0) || "I").toUpperCase());
  return safeUrl
    ? `<img class="${className} photo-openable" src="${esc(safeUrl)}" alt="${esc(name || "Profile photo")}" data-view-photo="${esc(safeUrl)}" loading="lazy">`
    : `<span class="${className} avatar-fallback">${initial}</span>`;
}
function showPhoto(url) {
  const safeUrl = safeAvatarUrl(url);
  if (!safeUrl || !$("photoViewer") || !$("photoViewerImage")) return;
  $("photoViewerImage").src = safeUrl;
  visible("photoViewer", true);
}
function closePhoto() {
  visible("photoViewer", false);
  if ($("photoViewerImage")) $("photoViewerImage").removeAttribute("src");
}
async function loadChatHeaderAvatar(chatId, type) {
  const button = $("chatHeaderAvatar");
  if (!button) return;
  if (type === "private") activeChatPeerProfile = null;
  button.innerHTML = type === "group" || type === "public" ? "👥" : "I";
  button.removeAttribute("data-view-photo");
  if (type === "group" || type === "public") {
    const { data: chat } = await db.from("chats").select("*").eq("id", chatId).maybeSingle();
    if (activeChat !== chatId) return;
    if (chat?.avatar_url) {
      const safeUrl = safeAvatarUrl(chat.avatar_url);
      if (safeUrl) {
        button.innerHTML = avatarMarkup(safeUrl, chat.title || "Group", "chat-header-avatar-image");
        button.dataset.viewPhoto = safeUrl;
        button.setAttribute("aria-label", chat.title || "Group photo");
      }
    }
    return;
  }
  const { data: rows, error } = await db.from("chat_members").select("user_id").eq("chat_id", chatId);
  if (activeChat !== chatId || error) return;
  const otherId = (rows || []).map(x => x.user_id).find(id => id !== me.id);
  if (!otherId) return;
  const { data: profile } = await db.from("profiles").select("id,full_name,avatar_url,last_seen,privacy_last_seen").eq("id", otherId).maybeSingle();
  if (activeChat !== chatId || !profile) return;
  activeChatPeerProfile = {
    id: otherId,
    last_seen: profile.last_seen,
    privacy_last_seen: profile.privacy_last_seen
  };
  const subtitle = $("chatSubtitle");
  if (subtitle) subtitle.textContent = profile.privacy_last_seen === false ? "" : (onlineUserIds.has(otherId)
    ? (appLanguage === "ml" ? "ഓൺലൈൻ" : "Online")
    : formatLastSeen(profile.last_seen));
  const safeUrl = safeAvatarUrl(profile.avatar_url);
  button.innerHTML = avatarMarkup(safeUrl, profile.full_name, "chat-header-avatar-image");
  if (safeUrl) button.dataset.viewPhoto = safeUrl;
  button.setAttribute("aria-label", profile.full_name || "View profile photo");
}



// Use each viewer's device time zone. Database timestamps remain UTC/timestamptz.
function ichuTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; }
  catch (_) { return undefined; }
}

function ichuFormatDate(value, options = {}, locale) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  // Use English day-period markers so every device shows literal AM / PM.
  const hasClockTime = Boolean(options.hour || options.minute || options.second);
  const displayLocale = hasClockTime ? "en-US" : (locale || undefined);
  try {
    return new Intl.DateTimeFormat(displayLocale, {
      ...options,
      hour12: true,
      timeZone: ichuTimeZone()
    }).format(date);
  } catch (_) {
    return date.toLocaleString(displayLocale, {
      ...options,
      hour12: true,
      timeZone: ichuTimeZone()
    });
  }
}

function formatChatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const zone = ichuTimeZone();
  const dayKey = d => new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone
  }).format(d);
  const sameDay = dayKey(date) === dayKey(today);
  return sameDay
    ? ichuFormatDate(date, { hour: "2-digit", minute: "2-digit" })
    : ichuFormatDate(date, { day: "2-digit", month: "short" });
}

function formatLastSeen(value) {
  if (!value) return appLanguage === "ml" ? "അവസാനം കണ്ട സമയം ലഭ്യമല്ല" : "Last seen unavailable";
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (!Number.isFinite(seconds)) return appLanguage === "ml" ? "അവസാനം കണ്ട സമയം ലഭ്യമല്ല" : "Last seen unavailable";
  if (seconds < 60) return appLanguage === "ml" ? "ഇപ്പോൾ അടുത്തിടെ കണ്ടു" : "Last seen just now";
  if (seconds < 3600) {
    const n = Math.floor(seconds / 60);
    return appLanguage === "ml" ? n + " മിനിറ്റ് മുമ്പ് കണ്ടു" : "Last seen " + n + " min ago";
  }
  if (seconds < 86400) {
    const n = Math.floor(seconds / 3600);
    return appLanguage === "ml" ? n + " മണിക്കൂർ മുമ്പ് കണ്ടു" : "Last seen " + n + " hr ago";
  }
  return (appLanguage === "ml" ? "അവസാനം കണ്ടത് " : "Last seen ") + ichuFormatDate(value, { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

async function updateLastSeen() {
  if (!me || privacyPrefs.lastSeen === false) return;
  const { error } = await db.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", me.id);
  if (error) console.warn("Last seen update:", error.message);
}

async function loadPrivacySettings() {
  if (!me) return;
  const { data, error } = await db.from("profiles")
    .select("privacy_last_seen,privacy_read_receipts,privacy_notification_preview").eq("id", me.id).maybeSingle();
  if (error) { console.warn("Privacy settings:", error.message); return; }
  privacyPrefs = {
    lastSeen: data?.privacy_last_seen !== false,
    readReceipts: data?.privacy_read_receipts !== false,
    notificationPreview: data?.privacy_notification_preview === true
  };
  if ($("privacyLastSeen")) $("privacyLastSeen").checked = privacyPrefs.lastSeen;
  if ($("privacyReadReceipts")) $("privacyReadReceipts").checked = privacyPrefs.readReceipts;
  if ($("privacyNotificationPreview")) $("privacyNotificationPreview").checked = privacyPrefs.notificationPreview;
}

async function savePrivacyPreference(field, value) {
  if (!me || !["privacy_last_seen", "privacy_read_receipts", "privacy_notification_preview"].includes(field)) return;
  const update = { [field]: !!value };
  const { error } = await db.from("profiles").update(update).eq("id", me.id);
  if (error) {
    await loadPrivacySettings();
    return note("Privacy setting save failed: " + error.message);
  }
  if (field === "privacy_last_seen") {
    privacyPrefs.lastSeen = !!value;
    if (value) await updateLastSeen();
    if (activeChat && activeChatType === "private") await loadChatHeaderAvatar(activeChat, "private");
  } else if (field === "privacy_read_receipts") {
    privacyPrefs.readReceipts = !!value;
  } else {
    privacyPrefs.notificationPreview = !!value;
  }
  note(value ? "സ്വകാര്യതാ ക്രമീകരണം ഓൺ ചെയ്തു." : "സ്വകാര്യതാ ക്രമീകരണം ഓഫ് ചെയ്തു.");
}

async function startPresence() {
  if (!me) return;
  if (onlineChannel) await db.removeChannel(onlineChannel);
  onlineChannel = db.channel("ichu-global-presence", {
    config: { presence: { key: me.id } }
  });
  onlineChannel
    .on("presence", { event: "sync" }, () => {
      const state = onlineChannel?.presenceState?.() || {};
      onlineUserIds = new Set(Object.keys(state));
      // Presence changes are frequent. Update only the visible online dots;
      // do not re-query every chat and latest message on each sync event.
      if (me && $("chatList")) updateChatPresenceIndicators();
      if (me && activeChat && activeChatType === "private") updateActiveChatPresence();
    })
    .subscribe(async status => {
      if (status === "SUBSCRIBED" && onlineChannel) {
        await onlineChannel.track({
          user_id: me.id,
          online_at: new Date().toISOString()
        });
        await updateLastSeen();
        if (lastSeenTimer) clearInterval(lastSeenTimer);
        lastSeenTimer = setInterval(updateLastSeen, 60000);
      }
    });
}

function visible(id, yes) {
  const el = $(id);
  if (!el) return;
  el.classList.toggle("hidden", !yes);
  el.style.display = yes ? "" : "none";
}

/* PERSONAL LANGUAGE + MESSAGE TRANSLATION */
const languageNames = { ml:"മലയാളം", en:"English", ar:"العربية", hi:"हिन्दी", ur:"اردو" };
const languageText = {
  ml:{languageTitle:"🌐 ഭാഷ തിരഞ്ഞെടുക്കുക",languageHelp:"ആപ്പിൽ നിങ്ങൾക്ക് ഇഷ്ടമുള്ള ഭാഷ തിരഞ്ഞെടുക്കുക.",chooseLanguage:"ആപ്പിന്റെ ഭാഷ",translationNote:"സന്ദേശം വിവർത്തനം ചെയ്യാൻ Translate അമർത്തുക. സന്ദേശം Google Translate-ലേക്ക് പോകും.",translate:"വിവർത്തനം",settings:"ക്രമീകരണങ്ങൾ",chats:"ചാറ്റുകൾ",groups:"ഗ്രൂപ്പുകൾ",status:"സ്റ്റാറ്റസ്",calls:"കോളുകൾ",profile:"പ്രൊഫൈൽ",logout:"പുറത്തുകടക്കുക",message:"സന്ദേശം",welcomeTitle:"ICHU CHAT-ലേക്ക് സ്വാഗതം",authSubtitle:"നിങ്ങളുടെ സ്വന്തം ചാറ്റ് ലോകം",nameLabel:"പേര്",namePlaceholder:"നിങ്ങളുടെ പേര്",phoneLabel:"ഫോൺ നമ്പർ",phonePlaceholder:"ഫോൺ നമ്പർ",passwordLabel:"പാസ്‌വേഡ്",passwordPlaceholder:"പാസ്‌വേഡ്",login:"ലോഗിൻ",homeSubtitle:"എല്ലാവരുമായും ബന്ധം നിലനിർത്തൂ.",communityTitle:"🌍 ICHU COMMUNITY",privateChats:"സ്വകാര്യ ചാറ്റുകൾ",searchPhonePlaceholder:"ഫോൺ നമ്പർ ഉപയോഗിച്ച് തിരയുക",pickContact:"കോൺടാക്ട്",search:"തിരയുക",myGroups:"എന്റെ ഗ്രൂപ്പുകൾ",createGroup:"ഗ്രൂപ്പ് സൃഷ്ടിക്കുക",statusUpdates:"സ്റ്റാറ്റസ് അപ്‌ഡേറ്റുകൾ",addStatus:"സ്റ്റാറ്റസ് ചേർക്കുക",myProfile:"എന്റെ പ്രൊഫൈൽ",changePhoto:"ഫോട്ടോ മാറ്റുക",removePhoto:"ഫോട്ടോ നീക്കം ചെയ്യുക",photoSizeLimit:"JPG, PNG അല്ലെങ്കിൽ WebP · പരമാവധി 3 MB",uploadingPhoto:"ഫോട്ടോ അപ്‌ലോഡ് ചെയ്യുന്നു...",photoUploaded:"പ്രൊഫൈൽ ഫോട്ടോ അപ്‌ഡേറ്റ് ചെയ്തു",photoRemoved:"പ്രൊഫൈൽ ഫോട്ടോ നീക്കം ചെയ്തു",photoUploadError:"ഫോട്ടോ അപ്‌ലോഡ് ചെയ്യാനായില്ല",settingsSubtitle:"ICHU CHAT ക്രമീകരണങ്ങൾ",addNumberTitle:"നമ്പർ ചേർക്കുക",addNumberHelp:"ICHU CHAT അക്കൗണ്ടുള്ള ഫോൺ നമ്പർ നൽകി സ്വകാര്യ ചാറ്റ് തുടങ്ങാം.",groupManagement:"ഗ്രൂപ്പ് നിയന്ത്രണം",groupManagementHelp:"പുതിയ ഗ്രൂപ്പ് സൃഷ്ടിക്കാം. നിലവിലുള്ള ഗ്രൂപ്പുകൾ താഴെ കാണാം.",removeChatsTitle:"ചാറ്റുകൾ / ഗ്രൂപ്പുകൾ നീക്കം ചെയ്യുക",createAccount:"പുതിയ അക്കൗണ്ട് സൃഷ്ടിക്കുക",memberPhonePlaceholder:"അംഗത്തിന്റെ ഫോൺ നമ്പർ",communitySub:"ICHUNETCKD-യുടെ പ്രത്യേക വേദി",communityKicker:"ICHU CHAT-ന്റെ പ്രത്യേക സൗകര്യം",communityHero:"ഒരുമിച്ച് സംസാരിക്കാം",communityDesc:"ആശയങ്ങൾ പങ്കുവെക്കാനും പൊതുവായ വിഷയങ്ങൾ ചർച്ച ചെയ്യാനുമുള്ള പ്രത്യേക വേദി.",communityDiscussions:"പൊതുചർച്ചകൾ",communityDiscussionsHelp:"എല്ലാവർക്കും ഉപകാരപ്പെടുന്ന വിഷയങ്ങൾ പങ്കുവെക്കാം.",announcements:"പൊതുവായ അറിയിപ്പുകൾ",announcementsHelp:"പ്രധാനപ്പെട്ട വിവരങ്ങളും അറിയിപ്പുകളും പങ്കിടാം.",memberIdeas:"അംഗങ്ങളുടെ ആശയങ്ങൾ",memberIdeasHelp:"മറ്റുള്ളവരുമായി ആശയങ്ങൾ കൈമാറാം.",communityChoice:"ചേരണോ വേണ്ടയോ എന്നത് നിങ്ങളുടെ ഇഷ്ടം",communityChoiceHelp:"ചേരാത്തവർക്കും സ്വകാര്യ ചാറ്റുകളും ഗ്രൂപ്പുകളും ഉപയോഗിക്കാം.",joinCommunity:"ICHU COMMUNITY-യിൽ ചേരുക →",backToChats:"ഇപ്പോൾ വേണ്ട · ചാറ്റുകളിലേക്ക് മടങ്ങുക",communityInfo:"ICHU COMMUNITY · പൊതുചർച്ചാ വേദി",privateChatInfo:"ICHU CHAT · സ്വകാര്യ ചാറ്റ്",checking:"സ്ഥിതി പരിശോധിക്കുന്നു...",openCommunity:"ICHU COMMUNITY തുറക്കുക →",noPrivate:"സ്വകാര്യ ചാറ്റുകളില്ല",noGroups:"ഗ്രൂപ്പുകളില്ല",noStatuses:"പുതിയ സ്റ്റാറ്റസ് ഇല്ല",enterPhone:"ഫോൺ നമ്പർ നൽകുക",memberNotFound:"അംഗത്തെ കണ്ടെത്താനായില്ല",ownNumber:"ഇത് നിങ്ങളുടെ സ്വന്തം നമ്പറാണ്",groupNamePrompt:"ഗ്രൂപ്പിന്റെ പേര് നൽകുക",groupNumbersPrompt:"അംഗങ്ങളുടെ ഫോൺ നമ്പറുകൾ കോമ ഉപയോഗിച്ച് വേർതിരിച്ച് നൽകുക",groupOnly:"ഈ സൗകര്യം ഗ്രൂപ്പ് ചാറ്റുകളിൽ മാത്രമാണ്",loadingMembers:"അംഗങ്ങളെ ലോഡ് ചെയ്യുന്നു...",noMembers:"അംഗങ്ങളില്ല.",namesUnavailable:"പേരുകൾ ലഭിച്ചില്ല",you:"നിങ്ങൾ",phone:"ഫോൺ",username:"യൂസർനെയിം",addStatusPrompt:"നിങ്ങളുടെ സ്റ്റാറ്റസ് എഴുതുക",statusAdded:"സ്റ്റാറ്റസ് ചേർത്തു",loading:"ലോഡ് ചെയ്യുന്നു...",noChatsGroups:"ചാറ്റുകളോ ഗ്രൂപ്പുകളോ ഇല്ല.",remove:"നീക്കം ചെയ്യുക",group:"ഗ്രൂപ്പ്",privateChat:"സ്വകാര്യ ചാറ്റ്",removeConfirm:"ഈ ചാറ്റ് നിങ്ങളുടെ ലിസ്റ്റിൽ നിന്ന് നീക്കം ചെയ്യണോ?",removedFromList:"നിങ്ങളുടെ ലിസ്റ്റിൽ നിന്ന് നീക്കി",leaveConfirm:"ICHU COMMUNITY-യിൽ നിന്ന് പുറത്തുകടക്കണോ? പിന്നീട് വീണ്ടും ചേരാം.",leftCommunity:"ICHU COMMUNITY-യിൽ നിന്ന് പുറത്തുകടന്നു.",createAccountPrompt:"പേര് നൽകി വീണ്ടും Create Account അമർത്തുക",passwordHint:"പേരും ശരിയായ ഫോൺ നമ്പറും കുറഞ്ഞത് 6 അക്ഷരമുള്ള പാസ്‌വേഡും നൽകുക",phonePassword:"ഫോൺ നമ്പറും പാസ്‌വേഡും നൽകുക",validPhone:"ശരിയായ ഫോൺ നമ്പർ നൽകുക",createAccount:"പുതിയ അക്കൗണ്ട് സൃഷ്ടിക്കുക",translate:"വിവർത്തനം",mute:"അറിയിപ്പുകൾ നിശ്ശബ്ദമാക്കുക",unmute:"അറിയിപ്പുകൾ വീണ്ടും ഓണാക്കുക",muted:"ഈ ചാറ്റിന്റെ അറിയിപ്പുകൾ ഈ ഉപകരണത്തിൽ നിശ്ശബ്ദമാക്കി",unmuted:"ഈ ചാറ്റിന്റെ അറിയിപ്പുകൾ വീണ്ടും ഓണാക്കി",statusChecking:"സ്ഥിതി പരിശോധിക്കുന്നു...",communityCardHelp:"പ്രത്യേക പൊതുചർച്ചാ വേദി · അറിയാൻ ഇവിടെ അമർത്തുക →",chatInfoMenu:"ℹ️ ചാറ്റ് വിവരം",muteMenu:"🔕 അറിയിപ്പുകൾ നിശ്ശബ്ദമാക്കുക",exitChatMenu:"↩️ ചാറ്റിൽ നിന്ന് പുറത്തുകടക്കുക",groupMembers:"ഗ്രൂപ്പ് അംഗങ്ങൾ",close:"അടയ്ക്കുക",add:"ചേർക്കുക",leaveGroup:"ഗ്രൂപ്പ് വിടുക",removeChatsHelp:"Remove അമർത്തിയാൽ നിങ്ങളുടെ ലിസ്റ്റിൽ നിന്ന് മാത്രം മാറും. മറ്റുള്ളവരുടെ സന്ദേശങ്ങൾ ഡിലീറ്റ് ചെയ്യില്ല.",versionRights:"പതിപ്പ് 1.0.12 · © 2026 ICHUNETCKD. എല്ലാ അവകാശങ്ങളും സംരക്ഷിതം.",reactionAdded:"റിയാക്ഷൻ ചേർത്തു",hello:"ഹലോ",listUnavailable:"ലിസ്റ്റ് ലഭിച്ചില്ല",publicCommunity:"പൊതുസമൂഹം",groupChat:"ഗ്രൂപ്പ് ചാറ്റ്",privateChatSubtitle:"സ്വകാര്യ ചാറ്റ്",member:"അംഗം",memberName:"ICHU CHAT അംഗം"},
  en:{languageTitle:"🌐 Choose Language",languageHelp:"Choose your preferred language for the app.",chooseLanguage:"App Language",translationNote:"Tap Translate under a message. The message text is sent to Google Translate.",translate:"Translate",settings:"Settings",chats:"Chats",groups:"Groups",status:"Status",calls:"Calls",profile:"Profile",logout:"Logout",message:"Message",welcomeTitle:"Welcome to ICHU CHAT",authSubtitle:"Your own world of chat",nameLabel:"Name",namePlaceholder:"Your name",phoneLabel:"Phone number",phonePlaceholder:"Phone number",passwordLabel:"Password",passwordPlaceholder:"Password",login:"Login",homeSubtitle:"Stay connected with everyone.",communityTitle:"🌍 ICHU COMMUNITY",privateChats:"Private Chats",searchPhonePlaceholder:"Search by phone number",pickContact:"Contacts",search:"Search",myGroups:"My Groups",createGroup:"Create Group",statusUpdates:"Status Updates",addStatus:"Add Status",myProfile:"My Profile",changePhoto:"Change photo",removePhoto:"Remove photo",photoSizeLimit:"JPG, PNG or WebP · Maximum 3 MB",uploadingPhoto:"Uploading photo...",photoUploaded:"Profile photo updated",photoRemoved:"Profile photo removed",photoUploadError:"Could not upload photo",settingsSubtitle:"ICHU CHAT settings",addNumberTitle:"Add a number",addNumberHelp:"Enter a phone number registered with ICHU CHAT to start a private chat.",groupManagement:"Group management",groupManagementHelp:"Create a new group or view your existing groups below.",removeChatsTitle:"Remove chats / groups",createAccount:"Create New Account",memberPhonePlaceholder:"Member phone number",communitySub:"A Special Space by ICHUNETCKD",communityKicker:"A SPECIAL FEATURE OF ICHU CHAT",communityHero:"Let's Talk Together",communityDesc:"A special space for sharing ideas and discussing common topics.",communityDiscussions:"Public Discussions",communityDiscussionsHelp:"Share topics that may help everyone.",announcements:"Public Announcements",announcementsHelp:"Share important information and announcements.",memberIdeas:"Member Ideas",memberIdeasHelp:"Exchange ideas with others.",communityChoice:"Joining is your choice",communityChoiceHelp:"You can use private chats and groups even without joining.",joinCommunity:"Join ICHU COMMUNITY →",backToChats:"Not now · Back to Chats",communityInfo:"ICHU COMMUNITY · Public discussion space",privateChatInfo:"ICHU CHAT · Private chat",checking:"Checking status...",openCommunity:"Open ICHU COMMUNITY →",noPrivate:"No private chats",noGroups:"No groups",noStatuses:"No new status updates",enterPhone:"Enter a phone number",memberNotFound:"Member not found",ownNumber:"This is your own number",groupNamePrompt:"Enter group name",groupNumbersPrompt:"Enter member phone numbers separated by commas",groupOnly:"This feature is available only in group chats",loadingMembers:"Loading members...",noMembers:"No members.",namesUnavailable:"Names unavailable",you:"You",phone:"Phone",username:"Username",addStatusPrompt:"Write your status",statusAdded:"Status added",loading:"Loading...",noChatsGroups:"No chats or groups yet.",remove:"Remove",group:"Group",privateChat:"Private chat",removeConfirm:"Remove this chat from your list? Other people's messages will not be deleted.",removedFromList:"Removed from your list",leaveConfirm:"Leave ICHU COMMUNITY? You can join again later.",leftCommunity:"You left ICHU COMMUNITY. You can rejoin later.",createAccountPrompt:"Enter your name and press Create Account again",passwordHint:"Enter your name, valid phone number and a password of at least 6 characters",phonePassword:"Enter phone number and password",validPhone:"Enter a valid phone number",createAccount:"Create New Account",translate:"Translate",mute:"Mute notifications",unmute:"Unmute notifications",muted:"Notifications muted on this device",unmuted:"Notifications unmuted",statusChecking:"Checking status...",communityCardHelp:"Special public discussion space · Tap to learn more →",chatInfoMenu:"ℹ️ Chat information",muteMenu:"🔕 Mute notifications",exitChatMenu:"↩️ Exit chat",groupMembers:"Group members",close:"Close",add:"Add",leaveGroup:"Leave Group",removeChatsHelp:"Remove only hides it from your list. Other people's chats or messages will not be deleted.",versionRights:"Version 1.0.12 · © 2026 ICHUNETCKD. All Rights Reserved.",reactionAdded:"Reaction added",hello:"Hello",listUnavailable:"List unavailable",publicCommunity:"Public Community",groupChat:"Group Chat",privateChatSubtitle:"Private Chat",member:"Member",memberName:"ICHU CHAT Member"},
  ar:{languageTitle:"🌐 اختر اللغة",languageHelp:"اختر لغتك المفضلة للتطبيق.",chooseLanguage:"لغة التطبيق",translationNote:"اضغط على ترجمة أسفل الرسالة. سيُرسل النص إلى Google Translate.",translate:"ترجمة",settings:"الإعدادات",chats:"المحادثات",groups:"المجموعات",status:"الحالة",calls:"المكالمات",profile:"الملف الشخصي",logout:"تسجيل الخروج",message:"رسالة",welcomeTitle:"مرحباً بك في ICHU CHAT",authSubtitle:"عالم الدردشة الخاص بك",nameLabel:"الاسم",namePlaceholder:"اسمك",phoneLabel:"رقم الهاتف",phonePlaceholder:"رقم الهاتف",passwordLabel:"كلمة المرور",passwordPlaceholder:"كلمة المرور",login:"تسجيل الدخول",homeSubtitle:"ابقَ على تواصل مع الجميع.",communityTitle:"🌍 مجتمع ICHU",privateChats:"المحادثات الخاصة",searchPhonePlaceholder:"ابحث برقم الهاتف",pickContact:"جهات الاتصال",search:"بحث",myGroups:"مجموعاتي",createGroup:"إنشاء مجموعة",statusUpdates:"تحديثات الحالة",addStatus:"إضافة حالة",myProfile:"ملفي الشخصي",changePhoto:"تغيير الصورة",removePhoto:"إزالة الصورة",photoSizeLimit:"JPG أو PNG أو WebP · الحد الأقصى 3 MB",uploadingPhoto:"جارٍ رفع الصورة...",photoUploaded:"تم تحديث صورة الملف الشخصي",photoRemoved:"تمت إزالة صورة الملف الشخصي",photoUploadError:"تعذر رفع الصورة",settingsSubtitle:"إعدادات ICHU CHAT",addNumberTitle:"إضافة رقم",addNumberHelp:"أدخل رقم هاتف مسجلاً في ICHU CHAT لبدء محادثة خاصة.",groupManagement:"إدارة المجموعات",groupManagementHelp:"أنشئ مجموعة جديدة أو اعرض مجموعاتك الحالية أدناه.",removeChatsTitle:"إزالة المحادثات / المجموعات",createAccount:"إنشاء حساب جديد",memberPhonePlaceholder:"رقم هاتف العضو",communitySub:"مساحة خاصة من ICHUNETCKD",communityKicker:"ميزة خاصة في ICHU CHAT",communityHero:"لنتحدث معاً",communityDesc:"مساحة لمشاركة الأفكار ومناقشة الموضوعات العامة.",communityDiscussions:"نقاشات عامة",communityDiscussionsHelp:"شارك موضوعات تفيد الجميع.",announcements:"إعلانات عامة",announcementsHelp:"شارك المعلومات والإعلانات المهمة.",memberIdeas:"أفكار الأعضاء",memberIdeasHelp:"تبادل الأفكار مع الآخرين.",communityChoice:"الانضمام حسب رغبتك",communityChoiceHelp:"يمكنك استخدام المحادثات الخاصة والمجموعات دون الانضمام.",joinCommunity:"انضم إلى المجتمع ←",backToChats:"ليس الآن · العودة إلى المحادثات",communityInfo:"مجتمع ICHU · مساحة نقاش عامة",privateChatInfo:"ICHU CHAT · محادثة خاصة",checking:"جارٍ التحقق...",noPrivate:"لا توجد محادثات خاصة",noGroups:"لا توجد مجموعات",noStatuses:"لا توجد حالات جديدة",enterPhone:"أدخل رقم الهاتف",memberNotFound:"لم يتم العثور على العضو",ownNumber:"هذا رقمك الخاص",groupNamePrompt:"أدخل اسم المجموعة",groupNumbersPrompt:"أدخل أرقام الأعضاء مفصولة بفواصل",groupOnly:"هذه الميزة متاحة في محادثات المجموعات فقط",loadingMembers:"جارٍ تحميل الأعضاء...",noMembers:"لا يوجد أعضاء.",namesUnavailable:"الأسماء غير متاحة",you:"أنت",phone:"الهاتف",username:"اسم المستخدم",addStatusPrompt:"اكتب حالتك",statusAdded:"تمت إضافة الحالة",loading:"جارٍ التحميل...",noChatsGroups:"لا توجد محادثات أو مجموعات بعد.",remove:"إزالة",group:"مجموعة",privateChat:"محادثة خاصة",removeConfirm:"هل تريد إزالة هذه المحادثة من قائمتك؟ لن تُحذف رسائل الآخرين.",removedFromList:"تمت الإزالة من قائمتك",leaveConfirm:"هل تريد مغادرة مجتمع ICHU؟ يمكنك الانضمام مجدداً لاحقاً.",leftCommunity:"غادرت مجتمع ICHU. يمكنك العودة لاحقاً.",createAccountPrompt:"أدخل اسمك واضغط إنشاء حساب مرة أخرى",passwordHint:"أدخل الاسم ورقم هاتف صحيحاً وكلمة مرور من 6 أحرف على الأقل",phonePassword:"أدخل رقم الهاتف وكلمة المرور",validPhone:"أدخل رقم هاتف صحيحاً",createAccount:"إنشاء حساب جديد",translate:"ترجمة",mute:"كتم الإشعارات",unmute:"إلغاء كتم الإشعارات",muted:"تم كتم الإشعارات على هذا الجهاز",unmuted:"تم إلغاء كتم الإشعارات",statusChecking:"جارٍ التحقق...",communityCardHelp:"مساحة نقاش عامة خاصة · اضغط لمعرفة المزيد ←",chatInfoMenu:"ℹ️ معلومات المحادثة",muteMenu:"🔕 كتم الإشعارات",exitChatMenu:"↩️ مغادرة المحادثة",groupMembers:"أعضاء المجموعة",close:"إغلاق",add:"إضافة",leaveGroup:"مغادرة المجموعة",removeChatsHelp:"الإزالة تخفيها من قائمتك فقط. لن تُحذف محادثات أو رسائل الآخرين.",versionRights:"الإصدار 1.0.12 · © 2026 ICHUNETCKD. جميع الحقوق محفوظة.",reactionAdded:"تمت إضافة التفاعل",hello:"مرحباً",listUnavailable:"القائمة غير متاحة",publicCommunity:"المجتمع العام",groupChat:"محادثة جماعية",privateChatSubtitle:"محادثة خاصة",member:"عضو",memberName:"عضو في ICHU CHAT"},
  hi:{languageTitle:"🌐 भाषा चुनें",languageHelp:"ऐप के लिए अपनी पसंदीदा भाषा चुनें।",chooseLanguage:"ऐप की भाषा",translationNote:"संदेश का अनुवाद करने के लिए Translate दबाएँ। संदेश Google Translate को भेजा जाएगा।",translate:"अनुवाद",settings:"सेटिंग्स",chats:"चैट",groups:"समूह",status:"स्टेटस",calls:"कॉल",profile:"प्रोफ़ाइल",logout:"लॉग आउट",message:"संदेश",welcomeTitle:"ICHU CHAT में आपका स्वागत है",authSubtitle:"आपकी अपनी चैट दुनिया",nameLabel:"नाम",namePlaceholder:"आपका नाम",phoneLabel:"फ़ोन नंबर",phonePlaceholder:"फ़ोन नंबर",passwordLabel:"पासवर्ड",passwordPlaceholder:"पासवर्ड",login:"लॉग इन",homeSubtitle:"सबसे जुड़े रहें।",communityTitle:"🌍 ICHU समुदाय",privateChats:"निजी चैट",searchPhonePlaceholder:"फ़ोन नंबर से खोजें",pickContact:"संपर्क",search:"खोजें",myGroups:"मेरे समूह",createGroup:"समूह बनाएँ",statusUpdates:"स्टेटस अपडेट",addStatus:"स्टेटस जोड़ें",myProfile:"मेरी प्रोफ़ाइल",changePhoto:"फ़ोटो बदलें",removePhoto:"फ़ोटो हटाएँ",photoSizeLimit:"JPG, PNG या WebP · अधिकतम 3 MB",uploadingPhoto:"फ़ोटो अपलोड हो रही है...",photoUploaded:"प्रोफ़ाइल फ़ोटो अपडेट हुई",photoRemoved:"प्रोफ़ाइल फ़ोटो हटा दी गई",photoUploadError:"फ़ोटो अपलोड नहीं हो सकी",settingsSubtitle:"ICHU CHAT सेटिंग्स",addNumberTitle:"नंबर जोड़ें",addNumberHelp:"निजी चैट शुरू करने के लिए ICHU CHAT से जुड़ा फ़ोन नंबर दर्ज करें।",groupManagement:"समूह प्रबंधन",groupManagementHelp:"नया समूह बनाएँ या नीचे अपने मौजूदा समूह देखें।",removeChatsTitle:"चैट / समूह हटाएँ",createAccount:"नया खाता बनाएँ",memberPhonePlaceholder:"सदस्य का फ़ोन नंबर",communitySub:"ICHUNETCKD का विशेष मंच",communityKicker:"ICHU CHAT की विशेष सुविधा",communityHero:"आइए साथ बात करें",communityDesc:"विचार साझा करने और सामान्य विषयों पर चर्चा करने का विशेष मंच।",communityDiscussions:"सार्वजनिक चर्चाएँ",communityDiscussionsHelp:"सभी के काम आने वाले विषय साझा करें।",announcements:"सार्वजनिक घोषणाएँ",announcementsHelp:"महत्वपूर्ण जानकारी और घोषणाएँ साझा करें।",memberIdeas:"सदस्यों के विचार",memberIdeasHelp:"दूसरों के साथ विचार साझा करें।",communityChoice:"जुड़ना आपकी पसंद है",communityChoiceHelp:"जुड़े बिना भी निजी चैट और समूह उपयोग कर सकते हैं।",joinCommunity:"समुदाय से जुड़ें →",backToChats:"अभी नहीं · चैट पर लौटें",communityInfo:"ICHU समुदाय · सार्वजनिक चर्चा मंच",privateChatInfo:"ICHU CHAT · निजी चैट",checking:"स्थिति जाँची जा रही है...",noPrivate:"कोई निजी चैट नहीं",noGroups:"कोई समूह नहीं",noStatuses:"कोई नया स्टेटस नहीं",enterPhone:"फ़ोन नंबर दर्ज करें",memberNotFound:"सदस्य नहीं मिला",ownNumber:"यह आपका अपना नंबर है",groupNamePrompt:"समूह का नाम दर्ज करें",groupNumbersPrompt:"सदस्यों के फ़ोन नंबर कॉमा से अलग करके दर्ज करें",groupOnly:"यह सुविधा केवल समूह चैट में उपलब्ध है",loadingMembers:"सदस्य लोड हो रहे हैं...",noMembers:"कोई सदस्य नहीं।",namesUnavailable:"नाम उपलब्ध नहीं",you:"आप",phone:"फ़ोन",username:"यूज़रनेम",addStatusPrompt:"अपना स्टेटस लिखें",statusAdded:"स्टेटस जोड़ा गया",loading:"लोड हो रहा है...",noChatsGroups:"अभी कोई चैट या समूह नहीं है।",remove:"हटाएँ",group:"समूह",privateChat:"निजी चैट",removeConfirm:"क्या इस चैट को अपनी सूची से हटाएँ? दूसरों के संदेश नहीं हटेंगे।",removedFromList:"आपकी सूची से हटाया गया",leaveConfirm:"क्या ICHU समुदाय छोड़ना चाहते हैं? बाद में फिर जुड़ सकते हैं।",leftCommunity:"आपने ICHU समुदाय छोड़ दिया। बाद में फिर जुड़ सकते हैं।",createAccountPrompt:"अपना नाम दर्ज करें और फिर Create Account दबाएँ",passwordHint:"नाम, सही फ़ोन नंबर और कम से कम 6 अक्षरों का पासवर्ड दर्ज करें",phonePassword:"फ़ोन नंबर और पासवर्ड दर्ज करें",validPhone:"सही फ़ोन नंबर दर्ज करें",createAccount:"नया खाता बनाएँ",translate:"अनुवाद",mute:"सूचनाएँ म्यूट करें",unmute:"सूचनाएँ अनम्यूट करें",muted:"इस डिवाइस पर सूचनाएँ म्यूट की गईं",unmuted:"सूचनाएँ अनम्यूट की गईं",statusChecking:"स्थिति जाँची जा रही है...",communityCardHelp:"विशेष सार्वजनिक चर्चा मंच · अधिक जानने के लिए टैप करें →",chatInfoMenu:"ℹ️ चैट जानकारी",muteMenu:"🔕 सूचनाएँ म्यूट करें",exitChatMenu:"↩️ चैट से बाहर निकलें",groupMembers:"समूह के सदस्य",close:"बंद करें",add:"जोड़ें",leaveGroup:"समूह छोड़ें",removeChatsHelp:"हटाने से यह केवल आपकी सूची से हटेगा। दूसरों के संदेश डिलीट नहीं होंगे।",versionRights:"संस्करण 1.0.12 · © 2026 ICHUNETCKD. सर्वाधिकार सुरक्षित।",reactionAdded:"प्रतिक्रिया जोड़ी गई",hello:"नमस्ते",listUnavailable:"सूची उपलब्ध नहीं",publicCommunity:"सार्वजनिक समुदाय",groupChat:"समूह चैट",privateChatSubtitle:"निजी चैट",member:"सदस्य",memberName:"ICHU CHAT सदस्य"},
  ur:{languageTitle:"🌐 زبان منتخب کریں",languageHelp:"ایپ کے لیے اپنی پسندیدہ زبان منتخب کریں۔",chooseLanguage:"ایپ کی زبان",translationNote:"پیغام کا ترجمہ کرنے کے لیے Translate دبائیں۔ متن Google Translate کو بھیجا جائے گا۔",translate:"ترجمہ",settings:"ترتیبات",chats:"چیٹس",groups:"گروپس",status:"اسٹیٹس",calls:"کالز",profile:"پروفائل",logout:"لاگ آؤٹ",message:"پیغام",welcomeTitle:"ICHU CHAT میں خوش آمدید",authSubtitle:"آپ کی اپنی چیٹ دنیا",nameLabel:"نام",namePlaceholder:"آپ کا نام",phoneLabel:"فون نمبر",phonePlaceholder:"فون نمبر",passwordLabel:"پاس ورڈ",passwordPlaceholder:"پاس ورڈ",login:"لاگ اِن",homeSubtitle:"سب کے ساتھ رابطے میں رہیں۔",communityTitle:"🌍 ICHU کمیونٹی",privateChats:"نجی چیٹس",searchPhonePlaceholder:"فون نمبر سے تلاش کریں",pickContact:"رابطے",search:"تلاش",myGroups:"میرے گروپس",createGroup:"گروپ بنائیں",statusUpdates:"اسٹیٹس اپ ڈیٹس",addStatus:"اسٹیٹس شامل کریں",myProfile:"میری پروفائل",changePhoto:"تصویر تبدیل کریں",removePhoto:"تصویر ہٹائیں",photoSizeLimit:"JPG، PNG یا WebP · زیادہ سے زیادہ 3 MB",uploadingPhoto:"تصویر اپ لوڈ ہو رہی ہے...",photoUploaded:"پروفائل تصویر اپ ڈیٹ ہوگئی",photoRemoved:"پروفائل تصویر ہٹا دی گئی",photoUploadError:"تصویر اپ لوڈ نہیں ہوسکی",settingsSubtitle:"ICHU CHAT کی ترتیبات",addNumberTitle:"نمبر شامل کریں",addNumberHelp:"نجی چیٹ شروع کرنے کے لیے ICHU CHAT کا فون نمبر درج کریں۔",groupManagement:"گروپ مینجمنٹ",groupManagementHelp:"نیا گروپ بنائیں یا نیچے اپنے موجودہ گروپس دیکھیں۔",removeChatsTitle:"چیٹس / گروپس ہٹائیں",createAccount:"نیا اکاؤنٹ بنائیں",memberPhonePlaceholder:"رکن کا فون نمبر",communitySub:"ICHUNETCKD کی خصوصی جگہ",communityKicker:"ICHU CHAT کی خصوصی سہولت",communityHero:"آئیے مل کر بات کریں",communityDesc:"خیالات بانٹنے اور عام موضوعات پر گفتگو کے لیے خصوصی جگہ۔",communityDiscussions:"عوامی گفتگو",communityDiscussionsHelp:"سب کے لیے مفید موضوعات شیئر کریں۔",announcements:"عوامی اعلانات",announcementsHelp:"اہم معلومات اور اعلانات شیئر کریں۔",memberIdeas:"ارکان کے خیالات",memberIdeasHelp:"دوسروں کے ساتھ خیالات کا تبادلہ کریں۔",communityChoice:"شمولیت آپ کی مرضی ہے",communityChoiceHelp:"شامل ہوئے بغیر بھی نجی چیٹس اور گروپس استعمال کر سکتے ہیں۔",joinCommunity:"کمیونٹی میں شامل ہوں ←",backToChats:"ابھی نہیں · چیٹس پر واپس",communityInfo:"ICHU کمیونٹی · عوامی گفتگو کی جگہ",privateChatInfo:"ICHU CHAT · نجی چیٹ",checking:"حالت چیک ہو رہی ہے...",noPrivate:"کوئی نجی چیٹ نہیں",noGroups:"کوئی گروپ نہیں",noStatuses:"کوئی نئی اسٹیٹس نہیں",enterPhone:"فون نمبر درج کریں",memberNotFound:"رکن نہیں ملا",ownNumber:"یہ آپ کا اپنا نمبر ہے",groupNamePrompt:"گروپ کا نام درج کریں",groupNumbersPrompt:"ارکان کے فون نمبر کاما سے الگ کرکے درج کریں",groupOnly:"یہ سہولت صرف گروپ چیٹس میں دستیاب ہے",loadingMembers:"ارکان لوڈ ہو رہے ہیں...",noMembers:"کوئی رکن نہیں۔",namesUnavailable:"نام دستیاب نہیں",you:"آپ",phone:"فون",username:"یوزر نیم",addStatusPrompt:"اپنا اسٹیٹس لکھیں",statusAdded:"اسٹیٹس شامل ہوگیا",loading:"لوڈ ہو رہا ہے...",noChatsGroups:"ابھی کوئی چیٹ یا گروپ نہیں۔",remove:"ہٹائیں",group:"گروپ",privateChat:"نجی چیٹ",removeConfirm:"کیا اس چیٹ کو اپنی فہرست سے ہٹائیں؟ دوسروں کے پیغامات حذف نہیں ہوں گے۔",removedFromList:"آپ کی فہرست سے ہٹا دیا گیا",leaveConfirm:"کیا ICHU کمیونٹی چھوڑنی ہے؟ بعد میں دوبارہ شامل ہو سکتے ہیں۔",leftCommunity:"آپ ICHU کمیونٹی چھوڑ چکے ہیں۔ بعد میں دوبارہ شامل ہو سکتے ہیں۔",createAccountPrompt:"اپنا نام درج کریں اور دوبارہ Create Account دبائیں",passwordHint:"نام، درست فون نمبر اور کم از کم 6 حروف کا پاس ورڈ درج کریں",phonePassword:"فون نمبر اور پاس ورڈ درج کریں",validPhone:"درست فون نمبر درج کریں",createAccount:"نیا اکاؤنٹ بنائیں",translate:"ترجمہ",mute:"اطلاعات خاموش کریں",unmute:"اطلاعات بحال کریں",muted:"اس آلے پر اطلاعات خاموش کر دی گئیں",unmuted:"اطلاعات بحال کر دی گئیں",statusChecking:"حالت چیک ہو رہی ہے...",communityCardHelp:"خصوصی عوامی گفتگو کی جگہ · مزید جاننے کے لیے دبائیں ←",chatInfoMenu:"ℹ️ چیٹ کی معلومات",muteMenu:"🔕 اطلاعات خاموش کریں",exitChatMenu:"↩️ چیٹ سے باہر جائیں",groupMembers:"گروپ کے ارکان",close:"بند کریں",add:"شامل کریں",leaveGroup:"گروپ چھوڑیں",removeChatsHelp:"ہٹانے سے یہ صرف آپ کی فہرست سے ہٹے گا۔ دوسروں کے پیغامات حذف نہیں ہوں گے۔",versionRights:"ورژن 1.0.12 · © 2026 ICHUNETCKD. جملہ حقوق محفوظ ہیں۔",reactionAdded:"ردعمل شامل ہوگیا",hello:"السلام علیکم",listUnavailable:"فہرست دستیاب نہیں",publicCommunity:"عوامی کمیونٹی",groupChat:"گروپ چیٹ",privateChatSubtitle:"نجی چیٹ",member:"رکن",memberName:"ICHU CHAT کا رکن"},
}

// Missing-label fallback dictionary. Existing translations always take priority.
// English is the neutral fallback for any label not yet translated in a locale.
const languageFallbackText = {
  en: {
    calls:"Calls", statusHeading:"Status updates", statusMediaHelp:"Photo, video or text · Visible for 24 hours",
    writeStatus:"Write a status", coloredBackground:"Colored background", photoStatus:"Photo", cameraGallery:"Camera / Gallery",
    videoStatus:"Video", shareVideo:"Share video", recentStatuses:"Recent status updates", newStatus:"New status",
    statusHint:"Your status disappears after 24 hours.", statusPreview:"Status preview", statusPlaceholder:"Write something...",
    captionOptional:"Caption (optional)", captionPlaceholder:"Add a caption", cancel:"Cancel", publishStatus:"Post status",
    communityPrefsTitle:"Community preferences", communityPrefsHelp:"Choose which community posts you want to see.",
    countryLabel:"Country", countryExample:"Example: India", languagesLabel:"Languages", languageExample:"Example: Malayalam, English",
    stateLabel:"State", stateExample:"Example: Kerala", districtLabel:"District", districtExample:"Example: Kozhikode",
    cityLabel:"City / place", cityExample:"Example: Vadakara", feedLabel:"Community feed", feedAll:"Worldwide",
    feedCountry:"My country", feedLanguage:"My languages", feedRegion:"My region", shareLocationConsent:"I agree to share this location for community matching.",
    connectTitle:"Connect with your community", connectHelp:"Choose your country, language and place to find relevant conversations.",
    connectCountryLabel:"Country", connectLanguageLabel:"Language", connectPlaceLabel:"Place",
    connectSearch:"Find conversations", connectPrivacy:"Your location details are used only for community matching.",
    joinDescription:"Join the community to take part in public discussions. You can continue using private chats without joining.",
    settingsIntro:"Manage your ICHU CHAT account and app preferences.", settingsAboutShortcut:"About",
    checkUpdates:"Check for updates", updateNotChecked:"Updates have not been checked yet.", downloadUpdate:"Download update",
    settingsAlertsShortcut:"Alerts", pushEnable:"Enable notifications", pushHelp:"Allow notifications to receive new messages and call alerts.",
    settingsLanguageTitle:"Language settings", settingsPrivacyTitle:"Privacy settings", accountControl:"Account controls",
    privacyHelp:"Choose what other members can see about your activity.", lastSeen:"Last seen",
    lastSeenHelp:"Allow others to see when you were last active.", readReceipts:"Read receipts",
    readReceiptsHelp:"Let others know when you have read their messages.", notificationPreview:"Notification preview",
    notificationPreviewHelp:"Show a short message preview in notifications.",
    settingsContactsTitle:"Contacts", settingsGroupsTitle:"Groups", settingsManageTitle:"Manage",
    groupPhoto:"Group photo", changeGroupPhoto:"Change group photo", removeGroupPhoto:"Remove group photo",
    groupPhotoLimit:"JPG, PNG or WebP · Maximum 3 MB", searchThisChat:"Search this chat",
    audienceQuestion:"Who can see this text message?", audienceAll:"Everyone worldwide", audienceCountry:"Country",
    audienceLanguage:"Language", audienceState:"State", audienceDistrict:"District", audienceCity:"City / place",
    audienceValuePlaceholder:"Target country / language / place",
    audienceHint:"Only members matching the selected audience can see this message."
  },
  ml: {
    calls:"കോളുകൾ", statusHeading:"സ്റ്റാറ്റസുകൾ", statusMediaHelp:"ഫോട്ടോ, വീഡിയോ അല്ലെങ്കിൽ ടെക്സ്റ്റ് · 24 മണിക്കൂർ",
    writeStatus:"സ്റ്റാറ്റസ് എഴുതുക", coloredBackground:"നിറമുള്ള പശ്ചാത്തലം", photoStatus:"ഫോട്ടോ", cameraGallery:"ക്യാമറ / ഗാലറി",
    videoStatus:"വീഡിയോ", shareVideo:"വീഡിയോ പങ്കിടുക", recentStatuses:"പുതിയ സ്റ്റാറ്റസുകൾ", newStatus:"പുതിയ സ്റ്റാറ്റസ്",
    statusHint:"24 മണിക്കൂറിന് ശേഷം സ്റ്റാറ്റസ് അപ്രത്യക്ഷമാകും.", statusPreview:"സ്റ്റാറ്റസ് പ്രിവ്യൂ", statusPlaceholder:"എന്തെങ്കിലും എഴുതുക...",
    captionOptional:"ക്യാപ്ഷൻ (നിർബന്ധമില്ല)", captionPlaceholder:"ക്യാപ്ഷൻ ചേർക്കുക", cancel:"റദ്ദാക്കുക", publishStatus:"സ്റ്റാറ്റസ് പ്രസിദ്ധീകരിക്കുക",
    communityPrefsTitle:"കമ്മ്യൂണിറ്റി മുൻഗണനകൾ", communityPrefsHelp:"കമ്മ്യൂണിറ്റിയിൽ കാണേണ്ട പോസ്റ്റുകൾ തിരഞ്ഞെടുക്കുക.",
    countryLabel:"രാജ്യം", countryExample:"ഉദാഹരണം: ഇന്ത്യ", languagesLabel:"ഭാഷകൾ", languageExample:"ഉദാഹരണം: മലയാളം, ഇംഗ്ലീഷ്",
    stateLabel:"സംസ്ഥാനം", stateExample:"ഉദാഹരണം: കേരളം", districtLabel:"ജില്ല", districtExample:"ഉദാഹരണം: കോഴിക്കോട്",
    cityLabel:"നഗരം / സ്ഥലം", cityExample:"ഉദാഹരണം: വടകര", feedLabel:"കമ്മ്യൂണിറ്റി ഫീഡ്", feedAll:"ലോകമെമ്പാടും",
    feedCountry:"എന്റെ രാജ്യം", feedLanguage:"എന്റെ ഭാഷകൾ", feedRegion:"എന്റെ പ്രദേശം", shareLocationConsent:"കമ്മ്യൂണിറ്റി പൊരുത്തപ്പെടുത്തലിനായി ഈ സ്ഥലം പങ്കിടാൻ സമ്മതിക്കുന്നു.",
    connectTitle:"നിങ്ങളുടെ കമ്മ്യൂണിറ്റിയുമായി ബന്ധപ്പെടുക", connectHelp:"പ്രസക്തമായ ചർച്ചകൾ കണ്ടെത്താൻ രാജ്യം, ഭാഷ, സ്ഥലം തിരഞ്ഞെടുക്കുക.",
    connectCountryLabel:"രാജ്യം", connectLanguageLabel:"ഭാഷ", connectPlaceLabel:"സ്ഥലം",
    connectSearch:"ചർച്ചകൾ കണ്ടെത്തുക", connectPrivacy:"കമ്മ്യൂണിറ്റി പൊരുത്തപ്പെടുത്തലിനായി മാത്രമാണ് സ്ഥലവിവരങ്ങൾ ഉപയോഗിക്കുന്നത്.",
    joinDescription:"പൊതുചർച്ചകളിൽ പങ്കെടുക്കാൻ കമ്മ്യൂണിറ്റിയിൽ ചേരുക. ചേരാതെയും സ്വകാര്യ ചാറ്റുകൾ ഉപയോഗിക്കാം.",
    settingsIntro:"നിങ്ങളുടെ ICHU CHAT അക്കൗണ്ടും ആപ്പ് മുൻഗണനകളും നിയന്ത്രിക്കുക.", settingsAboutShortcut:"വിവരം",
    checkUpdates:"അപ്‌ഡേറ്റുകൾ പരിശോധിക്കുക", updateNotChecked:"ഇതുവരെ അപ്‌ഡേറ്റുകൾ പരിശോധിച്ചിട്ടില്ല.", downloadUpdate:"അപ്‌ഡേറ്റ് ഡൗൺലോഡ് ചെയ്യുക",
    settingsAlertsShortcut:"അറിയിപ്പുകൾ", pushEnable:"അറിയിപ്പുകൾ പ്രവർത്തനക്ഷമമാക്കുക", pushHelp:"പുതിയ സന്ദേശങ്ങളും കോൾ അറിയിപ്പുകളും ലഭിക്കാൻ അനുമതി നൽകുക.",
    settingsLanguageTitle:"ഭാഷാ ക്രമീകരണങ്ങൾ", settingsPrivacyTitle:"സ്വകാര്യതാ ക്രമീകരണങ്ങൾ", accountControl:"അക്കൗണ്ട് നിയന്ത്രണം",
    privacyHelp:"നിങ്ങളുടെ പ്രവർത്തനങ്ങളെക്കുറിച്ച് മറ്റുള്ളവർക്ക് കാണാനാകുന്നത് തിരഞ്ഞെടുക്കുക.", lastSeen:"അവസാനം കണ്ടത്",
    lastSeenHelp:"നിങ്ങൾ അവസാനമായി സജീവമായ സമയം മറ്റുള്ളവർക്ക് കാണാൻ അനുവദിക്കുക.", readReceipts:"വായിച്ചതിന്റെ അറിയിപ്പ്",
    readReceiptsHelp:"സന്ദേശം വായിച്ച വിവരം മറ്റുള്ളവരെ അറിയിക്കുക.", notificationPreview:"അറിയിപ്പ് പ്രിവ്യൂ",
    notificationPreviewHelp:"അറിയിപ്പിൽ സന്ദേശത്തിന്റെ ചെറിയ ഭാഗം കാണിക്കുക.",
    settingsContactsTitle:"കോൺടാക്ടുകൾ", settingsGroupsTitle:"ഗ്രൂപ്പുകൾ", settingsManageTitle:"നിയന്ത്രണം",
    groupPhoto:"ഗ്രൂപ്പ് ഫോട്ടോ", changeGroupPhoto:"ഗ്രൂപ്പ് ഫോട്ടോ മാറ്റുക", removeGroupPhoto:"ഗ്രൂപ്പ് ഫോട്ടോ നീക്കം ചെയ്യുക",
    groupPhotoLimit:"JPG, PNG അല്ലെങ്കിൽ WebP · പരമാവധി 3 MB", searchThisChat:"ഈ ചാറ്റിൽ തിരയുക",
    audienceQuestion:"ഈ ടെക്സ്റ്റ് സന്ദേശം ആരെല്ലാം കാണണം?", audienceAll:"ലോകമെമ്പാടുമുള്ള എല്ലാവരും", audienceCountry:"രാജ്യം",
    audienceLanguage:"ഭാഷ", audienceState:"സംസ്ഥാനം", audienceDistrict:"ജില്ല", audienceCity:"നഗരം / പ്രദേശം",
    audienceValuePlaceholder:"ലക്ഷ്യ രാജ്യം / ഭാഷ / സ്ഥലം",
    audienceHint:"തിരഞ്ഞെടുത്ത വിഭാഗത്തിലുള്ള അംഗങ്ങൾക്കു മാത്രമേ ഈ സന്ദേശം കാണാനാകൂ."
  },
  ar: {
    calls:"المكالمات",statusHeading:"تحديثات الحالة",statusMediaHelp:"صورة أو فيديو أو نص · لمدة 24 ساعة",writeStatus:"اكتب حالة",coloredBackground:"خلفية ملونة",photoStatus:"صورة",cameraGallery:"الكاميرا / المعرض",videoStatus:"فيديو",shareVideo:"مشاركة فيديو",recentStatuses:"آخر تحديثات الحالة",newStatus:"حالة جديدة",statusHint:"تختفي حالتك بعد 24 ساعة.",statusPreview:"معاينة الحالة",statusPlaceholder:"اكتب شيئاً...",captionOptional:"وصف (اختياري)",captionPlaceholder:"أضف وصفاً",cancel:"إلغاء",publishStatus:"نشر الحالة",
    communityPrefsTitle:"تفضيلات المجتمع",communityPrefsHelp:"اختر منشورات المجتمع التي تريد رؤيتها.",countryLabel:"الدولة",countryExample:"مثال: الهند",languagesLabel:"اللغات",languageExample:"مثال: المالايالامية، الإنجليزية",stateLabel:"الولاية",stateExample:"مثال: كيرالا",districtLabel:"المنطقة",districtExample:"مثال: كوزيكود",cityLabel:"المدينة / المكان",cityExample:"مثال: فاداكارا",feedLabel:"منشورات المجتمع",feedAll:"حول العالم",feedCountry:"بلدي",feedLanguage:"لغاتي",feedRegion:"منطقتي",shareLocationConsent:"أوافق على مشاركة هذا الموقع لمطابقة المجتمع.",
    connectTitle:"تواصل مع مجتمعك",connectHelp:"اختر الدولة واللغة والمكان للعثور على محادثات مناسبة.",connectCountryLabel:"الدولة",connectLanguageLabel:"اللغة",connectPlaceLabel:"المكان",connectSearch:"البحث عن محادثات",connectPrivacy:"تُستخدم تفاصيل موقعك لمطابقة المجتمع فقط.",joinDescription:"انضم إلى المجتمع للمشاركة في النقاشات العامة. يمكنك متابعة المحادثات الخاصة دون الانضمام.",settingsIntro:"إدارة حساب ICHU CHAT وتفضيلات التطبيق.",settingsAboutShortcut:"حول التطبيق",checkUpdates:"التحقق من التحديثات",updateNotChecked:"لم يتم التحقق من التحديثات بعد.",downloadUpdate:"تنزيل التحديث",settingsAlertsShortcut:"التنبيهات",pushEnable:"تفعيل الإشعارات",pushHelp:"اسمح بالإشعارات لتلقي الرسائل الجديدة وتنبيهات المكالمات.",settingsLanguageTitle:"إعدادات اللغة",settingsPrivacyTitle:"إعدادات الخصوصية",accountControl:"إدارة الحساب",privacyHelp:"اختر المعلومات التي يمكن للأعضاء الآخرين رؤيتها عن نشاطك.",lastSeen:"آخر ظهور",lastSeenHelp:"السماح للآخرين برؤية آخر وقت كنت فيه نشطاً.",readReceipts:"إيصالات القراءة",readReceiptsHelp:"إبلاغ الآخرين عند قراءة رسائلهم.",notificationPreview:"معاينة الإشعارات",notificationPreviewHelp:"إظهار جزء قصير من الرسالة في الإشعارات.",settingsContactsTitle:"جهات الاتصال",settingsGroupsTitle:"المجموعات",settingsManageTitle:"إدارة",groupPhoto:"صورة المجموعة",changeGroupPhoto:"تغيير صورة المجموعة",removeGroupPhoto:"إزالة صورة المجموعة",groupPhotoLimit:"JPG أو PNG أو WebP · الحد الأقصى 3 MB",searchThisChat:"البحث في هذه المحادثة",audienceQuestion:"من يمكنه رؤية هذه الرسالة النصية؟",audienceAll:"الجميع حول العالم",audienceCountry:"الدولة",audienceLanguage:"اللغة",audienceState:"الولاية",audienceDistrict:"المنطقة",audienceCity:"المدينة / المكان",audienceValuePlaceholder:"الدولة / اللغة / المكان المستهدف",audienceHint:"يمكن للأعضاء المطابقين للجمهور المحدد فقط رؤية هذه الرسالة."
  },
  hi: {
    calls:"कॉल",statusHeading:"स्टेटस अपडेट",statusMediaHelp:"फ़ोटो, वीडियो या टेक्स्ट · 24 घंटे तक",writeStatus:"स्टेटस लिखें",coloredBackground:"रंगीन बैकग्राउंड",photoStatus:"फ़ोटो",cameraGallery:"कैमरा / गैलरी",videoStatus:"वीडियो",shareVideo:"वीडियो साझा करें",recentStatuses:"हाल के स्टेटस अपडेट",newStatus:"नया स्टेटस",statusHint:"आपका स्टेटस 24 घंटे बाद हट जाएगा।",statusPreview:"स्टेटस प्रीव्यू",statusPlaceholder:"कुछ लिखें...",captionOptional:"कैप्शन (वैकल्पिक)",captionPlaceholder:"कैप्शन जोड़ें",cancel:"रद्द करें",publishStatus:"स्टेटस पोस्ट करें",
    communityPrefsTitle:"कम्युनिटी प्राथमिकताएँ",communityPrefsHelp:"चुनें कि आप कम्युनिटी की कौन-सी पोस्ट देखना चाहते हैं।",countryLabel:"देश",countryExample:"उदाहरण: भारत",languagesLabel:"भाषाएँ",languageExample:"उदाहरण: मलयालम, अंग्रेज़ी",stateLabel:"राज्य",stateExample:"उदाहरण: केरल",districtLabel:"ज़िला",districtExample:"उदाहरण: कोझिकोड",cityLabel:"शहर / स्थान",cityExample:"उदाहरण: वडकारा",feedLabel:"कम्युनिटी फ़ीड",feedAll:"दुनिया भर में",feedCountry:"मेरा देश",feedLanguage:"मेरी भाषाएँ",feedRegion:"मेरा क्षेत्र",shareLocationConsent:"कम्युनिटी मिलान के लिए मैं यह स्थान साझा करने की सहमति देता/देती हूँ।",
    connectTitle:"अपने समुदाय से जुड़ें",connectHelp:"प्रासंगिक बातचीत खोजने के लिए देश, भाषा और स्थान चुनें।",connectCountryLabel:"देश",connectLanguageLabel:"भाषा",connectPlaceLabel:"स्थान",connectSearch:"बातचीत खोजें",connectPrivacy:"आपके स्थान का विवरण केवल कम्युनिटी मिलान के लिए उपयोग होता है।",joinDescription:"सार्वजनिक चर्चाओं में भाग लेने के लिए कम्युनिटी से जुड़ें। बिना जुड़े भी निजी चैट जारी रख सकते हैं।",settingsIntro:"अपने ICHU CHAT खाते और ऐप की प्राथमिकताओं को प्रबंधित करें।",settingsAboutShortcut:"ऐप के बारे में",checkUpdates:"अपडेट जाँचें",updateNotChecked:"अभी तक अपडेट की जाँच नहीं हुई है।",downloadUpdate:"अपडेट डाउनलोड करें",settingsAlertsShortcut:"अलर्ट",pushEnable:"नोटिफ़िकेशन चालू करें",pushHelp:"नए संदेश और कॉल अलर्ट पाने के लिए नोटिफ़िकेशन की अनुमति दें।",settingsLanguageTitle:"भाषा सेटिंग",settingsPrivacyTitle:"गोपनीयता सेटिंग",accountControl:"खाता नियंत्रण",privacyHelp:"चुनें कि दूसरे सदस्य आपकी गतिविधि के बारे में क्या देख सकते हैं।",lastSeen:"आख़िरी बार देखा गया",lastSeenHelp:"दूसरों को आपका आख़िरी सक्रिय समय देखने दें।",readReceipts:"रीड रिसीट",readReceiptsHelp:"दूसरों को बताएं कि आपने उनके संदेश पढ़ लिए हैं।",notificationPreview:"नोटिफ़िकेशन प्रीव्यू",notificationPreviewHelp:"नोटिफ़िकेशन में संदेश का छोटा हिस्सा दिखाएँ।",settingsContactsTitle:"संपर्क",settingsGroupsTitle:"ग्रुप",settingsManageTitle:"प्रबंधन",groupPhoto:"ग्रुप फ़ोटो",changeGroupPhoto:"ग्रुप फ़ोटो बदलें",removeGroupPhoto:"ग्रुप फ़ोटो हटाएँ",groupPhotoLimit:"JPG, PNG या WebP · अधिकतम 3 MB",searchThisChat:"इस चैट में खोजें",audienceQuestion:"यह टेक्स्ट संदेश कौन देख सकता है?",audienceAll:"दुनिया भर के सभी लोग",audienceCountry:"देश",audienceLanguage:"भाषा",audienceState:"राज्य",audienceDistrict:"ज़िला",audienceCity:"शहर / स्थान",audienceValuePlaceholder:"लक्षित देश / भाषा / स्थान",audienceHint:"इस संदेश को केवल चुने गए दर्शकों से मेल खाने वाले सदस्य देख सकते हैं।"
  },
  ur: {
    calls:"کالز",statusHeading:"اسٹیٹس اپ ڈیٹس",statusMediaHelp:"تصویر، ویڈیو یا متن · 24 گھنٹے",writeStatus:"اسٹیٹس لکھیں",coloredBackground:"رنگین پس منظر",photoStatus:"تصویر",cameraGallery:"کیمرہ / گیلری",videoStatus:"ویڈیو",shareVideo:"ویڈیو شیئر کریں",recentStatuses:"حالیہ اسٹیٹس اپ ڈیٹس",newStatus:"نیا اسٹیٹس",statusHint:"آپ کا اسٹیٹس 24 گھنٹے بعد غائب ہو جائے گا۔",statusPreview:"اسٹیٹس کا پیش منظر",statusPlaceholder:"کچھ لکھیں...",captionOptional:"کیپشن (اختیاری)",captionPlaceholder:"کیپشن شامل کریں",cancel:"منسوخ",publishStatus:"اسٹیٹس شائع کریں",
    communityPrefsTitle:"کمیونٹی ترجیحات",communityPrefsHelp:"منتخب کریں کہ آپ کمیونٹی کی کون سی پوسٹس دیکھنا چاہتے ہیں۔",countryLabel:"ملک",countryExample:"مثال: بھارت",languagesLabel:"زبانیں",languageExample:"مثال: ملیالم، انگریزی",stateLabel:"ریاست",stateExample:"مثال: کیرالہ",districtLabel:"ضلع",districtExample:"مثال: کوژیکوڈ",cityLabel:"شہر / مقام",cityExample:"مثال: وڈاکارا",feedLabel:"کمیونٹی فیڈ",feedAll:"دنیا بھر میں",feedCountry:"میرا ملک",feedLanguage:"میری زبانیں",feedRegion:"میرا علاقہ",shareLocationConsent:"میں کمیونٹی میچنگ کے لیے یہ مقام شیئر کرنے کی اجازت دیتا/دیتی ہوں۔",
    connectTitle:"اپنی کمیونٹی سے جڑیں",connectHelp:"متعلقہ گفتگو تلاش کرنے کے لیے ملک، زبان اور مقام منتخب کریں۔",connectCountryLabel:"ملک",connectLanguageLabel:"زبان",connectPlaceLabel:"مقام",connectSearch:"گفتگو تلاش کریں",connectPrivacy:"آپ کے مقام کی تفصیلات صرف کمیونٹی میچنگ کے لیے استعمال ہوتی ہیں۔",joinDescription:"عوامی گفتگو میں حصہ لینے کے لیے کمیونٹی میں شامل ہوں۔ شامل ہوئے بغیر بھی نجی چیٹس جاری رکھ سکتے ہیں۔",settingsIntro:"اپنے ICHU CHAT اکاؤنٹ اور ایپ کی ترجیحات منظم کریں۔",settingsAboutShortcut:"ایپ کے بارے میں",checkUpdates:"اپ ڈیٹس چیک کریں",updateNotChecked:"ابھی تک اپ ڈیٹس چیک نہیں کی گئیں۔",downloadUpdate:"اپ ڈیٹ ڈاؤن لوڈ کریں",settingsAlertsShortcut:"الرٹس",pushEnable:"اطلاعات فعال کریں",pushHelp:"نئے پیغامات اور کال الرٹس حاصل کرنے کے لیے اطلاعات کی اجازت دیں۔",settingsLanguageTitle:"زبان کی ترتیبات",settingsPrivacyTitle:"رازداری کی ترتیبات",accountControl:"اکاؤنٹ کنٹرول",privacyHelp:"منتخب کریں کہ دوسرے اراکین آپ کی سرگرمی کے بارے میں کیا دیکھ سکتے ہیں۔",lastSeen:"آخری بار دیکھا گیا",lastSeenHelp:"دوسروں کو آپ کا آخری فعال وقت دیکھنے دیں۔",readReceipts:"پڑھنے کی رسیدیں",readReceiptsHelp:"دوسروں کو بتائیں کہ آپ نے ان کے پیغامات پڑھ لیے ہیں۔",notificationPreview:"اطلاع کا پیش منظر",notificationPreviewHelp:"اطلاعات میں پیغام کا مختصر حصہ دکھائیں۔",settingsContactsTitle:"رابطے",settingsGroupsTitle:"گروپس",settingsManageTitle:"انتظام",groupPhoto:"گروپ تصویر",changeGroupPhoto:"گروپ تصویر تبدیل کریں",removeGroupPhoto:"گروپ تصویر ہٹائیں",groupPhotoLimit:"JPG، PNG یا WebP · زیادہ سے زیادہ 3 MB",searchThisChat:"اس چیٹ میں تلاش کریں",audienceQuestion:"یہ متنی پیغام کون دیکھ سکتا ہے؟",audienceAll:"دنیا بھر کے تمام افراد",audienceCountry:"ملک",audienceLanguage:"زبان",audienceState:"ریاست",audienceDistrict:"ضلع",audienceCity:"شہر / مقام",audienceValuePlaceholder:"مطلوبہ ملک / زبان / مقام",audienceHint:"یہ پیغام صرف منتخب سامعین سے مطابقت رکھنے والے اراکین دیکھ سکتے ہیں۔"
  }

};
;

// Complete translations for the remaining visible app controls.
Object.assign(languageText.ml, {"statusHeading":"സ്റ്റാറ്റസ്","statusMediaHelp":"ഫോട്ടോ, വീഡിയോ, എഴുത്ത് · 24 മണിക്കൂർ","addStatus":"＋ സ്റ്റാറ്റസ് ചേർക്കുക","writeStatus":"എഴുത്ത്","photoStatus":"ഫോട്ടോ","videoStatus":"വീഡിയോ","coloredBackground":"നിറമുള്ള പശ്ചാത്തലം","cameraGallery":"ക്യാമറ / ഗാലറി","shareVideo":"വീഡിയോ പങ്കിടുക","recentStatuses":"പുതിയ സ്റ്റാറ്റസുകൾ","newStatus":"പുതിയ സ്റ്റാറ്റസ്","statusHint":"നിറമുള്ള പശ്ചാത്തലത്തിൽ നിങ്ങളുടെ സന്ദേശം എഴുതാം","statusPreview":"നിങ്ങളുടെ സ്റ്റാറ്റസ് ഇവിടെ കാണാം","statusPlaceholder":"എന്താണ് മനസ്സിലുള്ളത്?","captionOptional":"ക്യാപ്ഷൻ (ആവശ്യമെങ്കിൽ)","captionPlaceholder":"ഒരു കുറിപ്പ് ചേർക്കാം…","cancel":"റദ്ദാക്കുക","publishStatus":"സ്റ്റാറ്റസ് പങ്കിടുക","privacyTitle":"സ്വകാര്യത / PRIVACY","privacyHelp":"നിങ്ങളുടെ ഓൺലൈൻ വിവരങ്ങളും സന്ദേശം വായിച്ചതിന്റെ അടയാളവും നിയന്ത്രിക്കാം.","lastSeen":"Last Seen & Online","lastSeenHelp":"നിങ്ങളുടെ ഓൺലൈൻ നിലയും അവസാനമായി കണ്ട സമയവും","readReceipts":"Read Receipts","readReceiptsHelp":"നിങ്ങൾ സന്ദേശം വായിച്ചതിന്റെ നീല ടിക്ക്","pushEnable":"🔔 അറിയിപ്പുകൾ / Incoming Call Alerts ഓൺ ചെയ്യുക","pushHelp":"ഫോൺ അടച്ചിരിക്കുമ്പോൾ അറിയിപ്പ് ലഭിക്കാൻ ഇത് ഒരിക്കൽ ഓൺ ചെയ്യുക.","groupPhoto":"ഗ്രൂപ്പ് ഫോട്ടോ","changeGroupPhoto":"ഫോട്ടോ മാറ്റുക","removeGroupPhoto":"ഫോട്ടോ നീക്കം ചെയ്യുക","groupPhotoLimit":"JPG, PNG അല്ലെങ്കിൽ WebP · പരമാവധി 3 MB","searchThisChat":"ഈ ചാറ്റിൽ സന്ദേശം തിരയുക","speakerOff":"🔊 ശബ്ദം ഓഫ്","micOff":"🎙️ മൈക്ക് ഓഫ്","cameraOff":"📷 ക്യാമറ ഓഫ്","endCall":"📵 കോൾ അവസാനിപ്പിക്കുക","forwardMessage":"സന്ദേശം ഫോർവേഡ് ചെയ്യുക","discard":"🗑️ ഒഴിവാക്കുക","send":"➤ അയയ്ക്കുക","attach":"ഫോട്ടോ / വീഡിയോ / ഡോക്യുമെന്റ് അയയ്ക്കുക","settingsIntro":"നിങ്ങളുടെ അക്കൗണ്ടും ആപ്പ് അനുഭവവും ഒരിടത്ത് നിയന്ത്രിക്കാം","accountControl":"ACCOUNT CONTROL"});
Object.assign(languageText.en, {"statusHeading":"Status","statusMediaHelp":"Photo, video, text · 24 hours","addStatus":"＋ Add status","writeStatus":"Text","photoStatus":"Photo","videoStatus":"Video","coloredBackground":"Colored background","cameraGallery":"Camera / Gallery","shareVideo":"Share a video","recentStatuses":"Recent status updates","newStatus":"New status","statusHint":"Write your message on a colored background","statusPreview":"Your status preview appears here","statusPlaceholder":"What's on your mind?","captionOptional":"Caption (optional)","captionPlaceholder":"Add a note…","cancel":"Cancel","publishStatus":"Share status","privacyTitle":"Privacy","privacyHelp":"Control your online information and read receipts.","lastSeen":"Last Seen & Online","lastSeenHelp":"Your online status and last seen time","readReceipts":"Read Receipts","readReceiptsHelp":"Blue ticks when you read a message","pushEnable":"🔔 Enable notifications / Incoming Call Alerts","pushHelp":"Enable once to receive alerts when the app is closed.","groupPhoto":"Group photo","changeGroupPhoto":"Change photo","removeGroupPhoto":"Remove photo","groupPhotoLimit":"JPG, PNG or WebP · Maximum 3 MB","searchThisChat":"Search messages in this chat","speakerOff":"🔊 Speaker off","micOff":"🎙️ Microphone off","cameraOff":"📷 Camera off","endCall":"📵 End call","forwardMessage":"Forward message","discard":"🗑️ Discard","send":"➤ Send","attach":"Send photo / video / document","settingsIntro":"Manage your account and app experience in one place","accountControl":"ACCOUNT CONTROL"});
Object.assign(languageText.ar, {"statusHeading":"الحالة","statusMediaHelp":"صورة، فيديو، نص · 24 ساعة","addStatus":"＋ إضافة حالة","writeStatus":"نص","photoStatus":"صورة","videoStatus":"فيديو","coloredBackground":"خلفية ملونة","cameraGallery":"الكاميرا / المعرض","shareVideo":"مشاركة فيديو","recentStatuses":"الحالات الأخيرة","newStatus":"حالة جديدة","statusHint":"اكتب رسالتك على خلفية ملونة","statusPreview":"ستظهر معاينة حالتك هنا","statusPlaceholder":"بماذا تفكر؟","captionOptional":"تعليق (اختياري)","captionPlaceholder":"أضف ملاحظة…","cancel":"إلغاء","publishStatus":"مشاركة الحالة","privacyTitle":"الخصوصية","privacyHelp":"تحكم في معلومات اتصالك وإيصالات القراءة.","lastSeen":"آخر ظهور والاتصال","lastSeenHelp":"حالة اتصالك ووقت آخر ظهور","readReceipts":"إيصالات القراءة","readReceiptsHelp":"علامتا الصح الزرقاوان عند قراءة الرسالة","pushEnable":"🔔 تفعيل الإشعارات وتنبيهات المكالمات","pushHelp":"فعّلها مرة واحدة لتلقي التنبيهات عند إغلاق التطبيق.","groupPhoto":"صورة المجموعة","changeGroupPhoto":"تغيير الصورة","removeGroupPhoto":"إزالة الصورة","groupPhotoLimit":"JPG أو PNG أو WebP · الحد الأقصى 3 MB","searchThisChat":"ابحث في رسائل هذه المحادثة","speakerOff":"🔊 إيقاف الصوت","micOff":"🎙️ إيقاف الميكروفون","cameraOff":"📷 إيقاف الكاميرا","endCall":"📵 إنهاء المكالمة","forwardMessage":"إعادة توجيه الرسالة","discard":"🗑️ تجاهل","send":"➤ إرسال","attach":"إرسال صورة / فيديو / مستند","settingsIntro":"تحكم في حسابك وتجربة التطبيق من مكان واحد","accountControl":"إدارة الحساب"});
Object.assign(languageText.hi, {"statusHeading":"स्टेटस","statusMediaHelp":"फ़ोटो, वीडियो, टेक्स्ट · 24 घंटे","addStatus":"＋ स्टेटस जोड़ें","writeStatus":"टेक्स्ट","photoStatus":"फ़ोटो","videoStatus":"वीडियो","coloredBackground":"रंगीन बैकग्राउंड","cameraGallery":"कैमरा / गैलरी","shareVideo":"वीडियो साझा करें","recentStatuses":"हाल के स्टेटस","newStatus":"नया स्टेटस","statusHint":"रंगीन बैकग्राउंड पर अपना संदेश लिखें","statusPreview":"आपका स्टेटस यहाँ दिखेगा","statusPlaceholder":"आपके मन में क्या है?","captionOptional":"कैप्शन (वैकल्पिक)","captionPlaceholder":"एक नोट जोड़ें…","cancel":"रद्द करें","publishStatus":"स्टेटस साझा करें","privacyTitle":"गोपनीयता","privacyHelp":"अपनी ऑनलाइन जानकारी और रीड रिसीट नियंत्रित करें।","lastSeen":"लास्ट सीन और ऑनलाइन","lastSeenHelp":"आपकी ऑनलाइन स्थिति और अंतिम बार देखे जाने का समय","readReceipts":"रीड रिसीट","readReceiptsHelp":"संदेश पढ़ने पर नीले टिक","pushEnable":"🔔 नोटिफ़िकेशन / इनकमिंग कॉल अलर्ट चालू करें","pushHelp":"ऐप बंद होने पर अलर्ट पाने के लिए एक बार चालू करें।","groupPhoto":"ग्रुप फ़ोटो","changeGroupPhoto":"फ़ोटो बदलें","removeGroupPhoto":"फ़ोटो हटाएँ","groupPhotoLimit":"JPG, PNG या WebP · अधिकतम 3 MB","searchThisChat":"इस चैट में संदेश खोजें","speakerOff":"🔊 स्पीकर बंद","micOff":"🎙️ माइक बंद","cameraOff":"📷 कैमरा बंद","endCall":"📵 कॉल समाप्त करें","forwardMessage":"संदेश फ़ॉरवर्ड करें","discard":"🗑️ हटाएँ","send":"➤ भेजें","attach":"फ़ोटो / वीडियो / दस्तावेज़ भेजें","settingsIntro":"अपने खाते और ऐप अनुभव को एक ही जगह नियंत्रित करें","accountControl":"खाता नियंत्रण"});
Object.assign(languageText.ur, {"statusHeading":"اسٹیٹس","statusMediaHelp":"تصویر، ویڈیو، متن · 24 گھنٹے","addStatus":"＋ اسٹیٹس شامل کریں","writeStatus":"تحریر","photoStatus":"تصویر","videoStatus":"ویڈیو","coloredBackground":"رنگین پس منظر","cameraGallery":"کیمرہ / گیلری","shareVideo":"ویڈیو شیئر کریں","recentStatuses":"حالیہ اسٹیٹس","newStatus":"نیا اسٹیٹس","statusHint":"رنگین پس منظر پر اپنا پیغام لکھیں","statusPreview":"آپ کا اسٹیٹس یہاں نظر آئے گا","statusPlaceholder":"آپ کے ذہن میں کیا ہے؟","captionOptional":"کیپشن (اختیاری)","captionPlaceholder":"ایک نوٹ شامل کریں…","cancel":"منسوخ","publishStatus":"اسٹیٹس شیئر کریں","privacyTitle":"رازداری","privacyHelp":"اپنی آن لائن معلومات اور پڑھنے کی رسیدیں کنٹرول کریں۔","lastSeen":"آخری بار دیکھا اور آن لائن","lastSeenHelp":"آپ کی آن لائن حالت اور آخری بار دیکھنے کا وقت","readReceipts":"پڑھنے کی رسیدیں","readReceiptsHelp":"پیغام پڑھنے پر نیلے ٹِک","pushEnable":"🔔 نوٹیفکیشن / آنے والی کال کے الرٹس آن کریں","pushHelp":"ایپ بند ہونے پر الرٹس حاصل کرنے کے لیے ایک بار آن کریں۔","groupPhoto":"گروپ تصویر","changeGroupPhoto":"تصویر تبدیل کریں","removeGroupPhoto":"تصویر ہٹائیں","groupPhotoLimit":"JPG، PNG یا WebP · زیادہ سے زیادہ 3 MB","searchThisChat":"اس چیٹ میں پیغامات تلاش کریں","speakerOff":"🔊 اسپیکر بند","micOff":"🎙️ مائیک بند","cameraOff":"📷 کیمرہ بند","endCall":"📵 کال ختم کریں","forwardMessage":"پیغام آگے بھیجیں","discard":"🗑️ مسترد کریں","send":"➤ بھیجیں","attach":"تصویر / ویڈیو / دستاویز بھیجیں","settingsIntro":"اپنے اکاؤنٹ اور ایپ کے تجربے کو ایک جگہ کنٹرول کریں","accountControl":"اکاؤنٹ کنٹرول"});
Object.assign(languageText.ml, {"statusImageHint":"ഫോട്ടോ തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ ക്യാമറ ഉപയോഗിക്കുക","statusVideoHint":"വീഡിയോ തിരഞ്ഞെടുക്കുക","choosePhoto":"ഒരു ഫോട്ടോ തിരഞ്ഞെടുക്കുക.","chooseVideo":"ഒരു വീഡിയോ തിരഞ്ഞെടുക്കുക.","statusFileLimit":"സ്റ്റാറ്റസ് ഫയൽ 20 MB-ൽ താഴെയായിരിക്കണം.","writeYourStatus":"സ്റ്റാറ്റസ് എഴുതുക.","chooseStatusMedia":"ഫോട്ടോയോ വീഡിയോയോ തിരഞ്ഞെടുക്കുക.","sharingStatus":"പങ്കിടുന്നു…","statusPublished":"സ്റ്റാറ്റസ് പങ്കുവെച്ചു. 24 മണിക്കൂറിന് ശേഷം ഇത് സ്വയം അപ്രത്യക്ഷമാകും.","statusPublishFailed":"സ്റ്റാറ്റസ് പങ്കുവെക്കാനായില്ല","unknownError":"അറിയാത്ത പിശക്","videoStatusLabel":"വീഡിയോ സ്റ്റാറ്റസ്","statusLabel":"സ്റ്റാറ്റസ്","yourStatus":"നിങ്ങളുടെ സ്റ്റാറ്റസ്","noStatusNow":"ഇപ്പോൾ സ്റ്റാറ്റസുകളൊന്നുമില്ല","startStatusHint":"ഒരു ഫോട്ടോയോ വീഡിയോയോ സന്ദേശമോ പങ്കുവെച്ച് തുടങ്ങൂ.","deleteMyStatus":"🗑 എന്റെ സ്റ്റാറ്റസ് നീക്കം ചെയ്യുക","confirmDeleteStatus":"ഈ സ്റ്റാറ്റസ് നീക്കം ചെയ്യണോ?","statusDeleteFailed":"സ്റ്റാറ്റസ് നീക്കം ചെയ്യാനായില്ല","statusDeleted":"സ്റ്റാറ്റസ് നീക്കം ചെയ്തു."});
Object.assign(languageText.en, {"statusImageHint":"Choose a photo or use the camera","statusVideoHint":"Choose a video","choosePhoto":"Please choose a photo.","chooseVideo":"Please choose a video.","statusFileLimit":"Status files must be smaller than 20 MB.","writeYourStatus":"Write your status.","chooseStatusMedia":"Please choose a photo or video.","sharingStatus":"Sharing…","statusPublished":"Status shared. It will disappear automatically after 24 hours.","statusPublishFailed":"Could not share status","unknownError":"Unknown error","videoStatusLabel":"Video status","statusLabel":"Status","yourStatus":"Your status","noStatusNow":"No status updates yet","startStatusHint":"Share a photo, video or message to get started.","deleteMyStatus":"🗑 Delete my status","confirmDeleteStatus":"Delete this status?","statusDeleteFailed":"Could not delete status","statusDeleted":"Status deleted."});
Object.assign(languageText.ar, {"statusImageHint":"اختر صورة أو استخدم الكاميرا","statusVideoHint":"اختر فيديو","choosePhoto":"يرجى اختيار صورة.","chooseVideo":"يرجى اختيار فيديو.","statusFileLimit":"يجب أن يكون حجم ملف الحالة أقل من 20 MB.","writeYourStatus":"اكتب حالتك.","chooseStatusMedia":"يرجى اختيار صورة أو فيديو.","sharingStatus":"جارٍ المشاركة…","statusPublished":"تمت مشاركة الحالة. ستختفي تلقائيًا بعد 24 ساعة.","statusPublishFailed":"تعذرت مشاركة الحالة","unknownError":"خطأ غير معروف","videoStatusLabel":"حالة فيديو","statusLabel":"الحالة","yourStatus":"حالتك","noStatusNow":"لا توجد حالات حاليًا","startStatusHint":"شارك صورة أو فيديو أو رسالة للبدء.","deleteMyStatus":"🗑 حذف حالتي","confirmDeleteStatus":"هل تريد حذف هذه الحالة؟","statusDeleteFailed":"تعذر حذف الحالة","statusDeleted":"تم حذف الحالة."});
Object.assign(languageText.hi, {"statusImageHint":"फ़ोटो चुनें या कैमरे का उपयोग करें","statusVideoHint":"वीडियो चुनें","choosePhoto":"कृपया फ़ोटो चुनें।","chooseVideo":"कृपया वीडियो चुनें।","statusFileLimit":"स्टेटस फ़ाइल 20 MB से छोटी होनी चाहिए।","writeYourStatus":"अपना स्टेटस लिखें।","chooseStatusMedia":"कृपया फ़ोटो या वीडियो चुनें।","sharingStatus":"शेयर हो रहा है…","statusPublished":"स्टेटस साझा किया गया। यह 24 घंटे बाद अपने आप हट जाएगा।","statusPublishFailed":"स्टेटस साझा नहीं हो सका","unknownError":"अज्ञात त्रुटि","videoStatusLabel":"वीडियो स्टेटस","statusLabel":"स्टेटस","yourStatus":"आपका स्टेटस","noStatusNow":"अभी कोई स्टेटस नहीं है","startStatusHint":"शुरू करने के लिए फ़ोटो, वीडियो या संदेश साझा करें।","deleteMyStatus":"🗑 मेरा स्टेटस हटाएँ","confirmDeleteStatus":"क्या यह स्टेटस हटाएँ?","statusDeleteFailed":"स्टेटस हटाया नहीं जा सका","statusDeleted":"स्टेटस हटा दिया गया।"});
Object.assign(languageText.ur, {"statusImageHint":"تصویر منتخب کریں یا کیمرہ استعمال کریں","statusVideoHint":"ویڈیو منتخب کریں","choosePhoto":"براہِ کرم تصویر منتخب کریں۔","chooseVideo":"براہِ کرم ویڈیو منتخب کریں۔","statusFileLimit":"اسٹیٹس فائل 20 MB سے کم ہونی چاہیے۔","writeYourStatus":"اپنا اسٹیٹس لکھیں۔","chooseStatusMedia":"براہِ کرم تصویر یا ویڈیو منتخب کریں۔","sharingStatus":"شیئر کیا جا رہا ہے…","statusPublished":"اسٹیٹس شیئر ہوگیا۔ یہ 24 گھنٹے بعد خود بخود غائب ہوجائے گا۔","statusPublishFailed":"اسٹیٹس شیئر نہیں ہوسکا","unknownError":"نامعلوم خرابی","videoStatusLabel":"ویڈیو اسٹیٹس","statusLabel":"اسٹیٹس","yourStatus":"آپ کا اسٹیٹس","noStatusNow":"ابھی کوئی اسٹیٹس نہیں","startStatusHint":"شروع کرنے کے لیے تصویر، ویڈیو یا پیغام شیئر کریں۔","deleteMyStatus":"🗑 میرا اسٹیٹس حذف کریں","confirmDeleteStatus":"کیا یہ اسٹیٹس حذف کرنا ہے؟","statusDeleteFailed":"اسٹیٹس حذف نہیں ہوسکا","statusDeleted":"اسٹیٹس حذف ہوگیا۔"});

/* Complete language coverage for the refreshed home and status UI. */
Object.assign(languageText.ml, {
  languageChanged:"ഭാഷ മാറ്റി.", myStatus:"എന്റെ സ്റ്റാറ്റസ്", viewStatus:"സ്റ്റാറ്റസ് കാണുക",
  addStatusShort:"സ്റ്റാറ്റസ് ചേർക്കുക", newStatusShort:"പുതിയ സ്റ്റാറ്റസ്", memberStatus:"പുതിയ സ്റ്റാറ്റസ്",
  emptyHomeStatuses:"പുതിയ സ്റ്റാറ്റസുകൾ ഇവിടെ കാണാം", statusPhotoAlt:"സ്റ്റാറ്റസ് ഫോട്ടോ",
  close:"അടയ്ക്കുക", statusImageHint:"ഫോട്ടോ തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ ക്യാമറ ഉപയോഗിക്കുക"
});
Object.assign(languageText.en, {
  languageChanged:"Language changed.", myStatus:"My status", viewStatus:"View status",
  addStatusShort:"Add status", newStatusShort:"New status", memberStatus:"New status",
  emptyHomeStatuses:"New status updates will appear here", statusPhotoAlt:"Status photo",
  close:"Close", statusImageHint:"Choose a photo or use the camera"
});
Object.assign(languageText.ar, {
  languageChanged:"تم تغيير اللغة.", myStatus:"حالتي", viewStatus:"عرض الحالة",
  addStatusShort:"إضافة حالة", newStatusShort:"حالة جديدة", memberStatus:"حالة جديدة",
  emptyHomeStatuses:"ستظهر الحالات الجديدة هنا", statusPhotoAlt:"صورة الحالة",
  close:"إغلاق", statusImageHint:"اختر صورة أو استخدم الكاميرا"
});
Object.assign(languageText.hi, {
  languageChanged:"भाषा बदल दी गई।", myStatus:"मेरा स्टेटस", viewStatus:"स्टेटस देखें",
  addStatusShort:"स्टेटस जोड़ें", newStatusShort:"नया स्टेटस", memberStatus:"नया स्टेटस",
  emptyHomeStatuses:"नए स्टेटस यहाँ दिखाई देंगे", statusPhotoAlt:"स्टेटस फ़ोटो",
  close:"बंद करें", statusImageHint:"फ़ोटो चुनें या कैमरे का उपयोग करें"
});
Object.assign(languageText.ur, {
  languageChanged:"زبان تبدیل ہوگئی۔", myStatus:"میرا اسٹیٹس", viewStatus:"اسٹیٹس دیکھیں",
  addStatusShort:"اسٹیٹس شامل کریں", newStatusShort:"نیا اسٹیٹس", memberStatus:"نیا اسٹیٹس",
  emptyHomeStatuses:"نئے اسٹیٹس یہاں نظر آئیں گے", statusPhotoAlt:"اسٹیٹس تصویر",
  close:"بند کریں", statusImageHint:"تصویر منتخب کریں یا کیمرہ استعمال کریں"
});

Object.assign(languageText.ml, {
  connectTitle:"ICHU CONNECT · അംഗങ്ങളെ കണ്ടെത്തുക", connectHelp:"രാജ്യം, ഭാഷ, സ്ഥലം എന്നിവ ഉപയോഗിച്ച് അംഗങ്ങളെ കണ്ടെത്താം.",
  connectCountryLabel:"രാജ്യം", connectLanguageLabel:"ഭാഷ", connectPlaceLabel:"സ്ഥലം", connectSearch:"അംഗങ്ങളെ കണ്ടെത്തുക",
  connectPrivacy:"സ്വന്തം സ്ഥലം പങ്കിടാൻ സമ്മതിച്ച അംഗങ്ങളെ മാത്രമേ കാണിക്കൂ. ഫോൺ നമ്പർ കാണിക്കില്ല.",
  connectLoading:"അംഗങ്ങളെ തിരയുന്നു…", connectJoinFirst:"അംഗങ്ങളെ കണ്ടെത്താൻ ആദ്യം ICHU COMMUNITY-യിൽ ചേരുക.",
  connectNoMembers:"ഈ തിരച്ചിലിന് അനുയോജ്യമായ അംഗങ്ങളെ കണ്ടെത്താനായില്ല.", connectMember:"ICHU CHAT അംഗം",
  connectChat:"ചാറ്റ്", connectError:"അംഗങ്ങളെ ഇപ്പോൾ കണ്ടെത്താനായില്ല. വീണ്ടും ശ്രമിക്കുക."
});
Object.assign(languageText.en, {
  connectTitle:"ICHU CONNECT · Find Members", connectHelp:"Discover members by country, language and place.",
  connectCountryLabel:"Country", connectLanguageLabel:"Language", connectPlaceLabel:"Place", connectSearch:"Find Members",
  connectPrivacy:"Only members who opted to share their location appear. Phone numbers are never shown.",
  connectLoading:"Finding members…", connectJoinFirst:"Join ICHU COMMUNITY first to discover members.",
  connectNoMembers:"No members matched these filters.", connectMember:"ICHU CHAT member",
  connectChat:"Chat", connectError:"Members could not be loaded. Please try again."
});
Object.assign(languageText.ar, {
  connectTitle:"ICHU CONNECT · اكتشف الأعضاء", connectHelp:"ابحث عن الأعضاء حسب البلد واللغة والمكان.",
  connectCountryLabel:"البلد", connectLanguageLabel:"اللغة", connectPlaceLabel:"المكان", connectSearch:"البحث عن أعضاء",
  connectPrivacy:"يظهر فقط الأعضاء الذين وافقوا على مشاركة موقعهم. لا تظهر أرقام الهواتف.",
  connectLoading:"جارٍ البحث عن الأعضاء…", connectJoinFirst:"انضم إلى مجتمع ICHU أولاً لاكتشاف الأعضاء.",
  connectNoMembers:"لم يتم العثور على أعضاء بهذه المعايير.", connectMember:"عضو ICHU CHAT",
  connectChat:"محادثة", connectError:"تعذر تحميل الأعضاء. حاول مرة أخرى."
});
Object.assign(languageText.hi, {
  connectTitle:"ICHU CONNECT · सदस्य खोजें", connectHelp:"देश, भाषा और स्थान के अनुसार सदस्य खोजें।",
  connectCountryLabel:"देश", connectLanguageLabel:"भाषा", connectPlaceLabel:"स्थान", connectSearch:"सदस्य खोजें",
  connectPrivacy:"केवल वे सदस्य दिखेंगे जिन्होंने स्थान साझा करने की अनुमति दी है। फोन नंबर नहीं दिखेंगे।",
  connectLoading:"सदस्य खोजे जा रहे हैं…", connectJoinFirst:"सदस्य खोजने के लिए पहले ICHU COMMUNITY से जुड़ें।",
  connectNoMembers:"इन फ़िल्टर से कोई सदस्य नहीं मिला।", connectMember:"ICHU CHAT सदस्य",
  connectChat:"चैट", connectError:"सदस्य लोड नहीं हो सके। फिर कोशिश करें।"
});
Object.assign(languageText.ur, {
  connectTitle:"ICHU CONNECT · ممبرز تلاش کریں", connectHelp:"ملک، زبان اور مقام کے مطابق ممبرز تلاش کریں۔",
  connectCountryLabel:"ملک", connectLanguageLabel:"زبان", connectPlaceLabel:"مقام", connectSearch:"ممبرز تلاش کریں",
  connectPrivacy:"صرف وہ ممبرز دکھائے جائیں گے جنہوں نے مقام شیئر کرنے کی اجازت دی ہے۔ فون نمبر نہیں دکھائے جائیں گے۔",
  connectLoading:"ممبرز تلاش ہو رہے ہیں…", connectJoinFirst:"ممبرز تلاش کرنے کے لیے پہلے ICHU COMMUNITY میں شامل ہوں۔",
  connectNoMembers:"ان فلٹرز سے کوئی ممبر نہیں ملا۔", connectMember:"ICHU CHAT ممبر",
  connectChat:"چیٹ", connectError:"ممبرز لوڈ نہیں ہو سکے۔ دوبارہ کوشش کریں۔"
});


Object.assign(languageText.ml,{communityPrefsTitle:"🌐 Global Community തിരഞ്ഞെടുപ്പുകൾ",communityPrefsHelp:"ഈ വിവരങ്ങൾ നിർബന്ധമല്ല. ഒഴിവാക്കിയാലും ലോകമെമ്പാടുമുള്ളവരുമായി ചാറ്റ് ചെയ്യാം.",countryLabel:"രാജ്യം",languagesLabel:"ഭാഷകൾ",stateLabel:"സംസ്ഥാനം",districtLabel:"ജില്ല",cityLabel:"നഗരം / പ്രദേശം",feedLabel:"കാണേണ്ട സന്ദേശങ്ങൾ",feedAll:"എല്ലാ Global സന്ദേശങ്ങളും",feedCountry:"Global + എന്റെ രാജ്യം",feedLanguage:"Global + എന്റെ ഭാഷ",feedRegion:"Global + എന്റെ പ്രദേശം",shareLocationConsent:"എന്റെ രാജ്യം, ഭാഷ, പ്രദേശം മറ്റുള്ളവർക്ക് കാണിക്കാം",joinDescription:"വിവരങ്ങൾ ചേർക്കുന്നത് നിങ്ങളുടെ ഇഷ്ടമാണ്. ഒന്നും നൽകാതെ Global Chat-ൽ ചേരാം.",audienceQuestion:"ഈ സന്ദേശം ആർക്കാണ് കാണേണ്ടത്?",audienceAll:"🌍 ലോകമെമ്പാടുമുള്ള എല്ലാവരും",audienceCountry:"രാജ്യം",audienceLanguage:"ഭാഷ",audienceState:"സംസ്ഥാനം",audienceDistrict:"ജില്ല",audienceCity:"നഗരം / പ്രദേശം",audienceHint:"തിരഞ്ഞെടുത്ത വിഭാഗത്തിലുള്ള അംഗങ്ങൾക്കു മാത്രമേ സന്ദേശം കാണൂ.",countryExample:"ഉദാ: India",languageExample:"ഉദാ: Malayalam, English",stateExample:"ഉദാ: Kerala",districtExample:"ഉദാ: Kozhikode",cityExample:"നഗരം / പ്രദേശം",audienceValuePlaceholder:"ലക്ഷ്യ രാജ്യം / ഭാഷ / സ്ഥലം",liveFeedEyebrow:"പൊതു ചർച്ചകൾ",liveFeedTitle:"വേൾഡ് ഫീഡ്",liveFeedOffline:"ബന്ധിപ്പിച്ചിട്ടില്ല",liveFeedForYou:"നിങ്ങൾക്കായി",liveFeedWorld:"ലോകം",liveFeedComposeTitle:"ലോകവുമായി പങ്കിടൂ",liveFeedComposeHelp:"സുരക്ഷിത Feed സേവനം ബന്ധിപ്പിച്ച ശേഷം പോസ്റ്റ് ചെയ്യാം.",liveFeedPost:"പോസ്റ്റ്",liveFeedEmptyTitle:"നിങ്ങളുടെ വേൾഡ് ഫീഡ് തയ്യാറാക്കുന്നു",liveFeedEmptyHelp:"Feed സുരക്ഷിതമായി ബന്ധിപ്പിച്ചാൽ യഥാർത്ഥ പൊതുപോസ്റ്റുകൾ ഇവിടെ കാണാം. മാതൃകാ പോസ്റ്റുകൾ കാണിക്കുന്നില്ല."});
Object.assign(languageText.en,{communityPrefsTitle:"🌐 Global Community preferences",communityPrefsHelp:"These details are optional. Leave them blank to chat with everyone worldwide.",countryLabel:"Country",languagesLabel:"Languages",stateLabel:"State / Province",districtLabel:"District / County",cityLabel:"City / Area",feedLabel:"Messages to show",feedAll:"All global messages",feedCountry:"Global + my country",feedLanguage:"Global + my language",feedRegion:"Global + my region",shareLocationConsent:"Allow others to see my country, language and area",joinDescription:"Your details are optional. Join Global Chat without entering anything.",audienceQuestion:"Who should see this message?",audienceAll:"🌍 Everyone worldwide",audienceCountry:"Country",audienceLanguage:"Language",audienceState:"State / Province",audienceDistrict:"District / County",audienceCity:"City / Area",audienceHint:"Only members matching this selection will see the message.",countryExample:"e.g. India",languageExample:"e.g. Malayalam, English",stateExample:"e.g. Kerala",districtExample:"e.g. Kozhikode",cityExample:"City or area",audienceValuePlaceholder:"Target country / language / place",liveFeedEyebrow:"PUBLIC DISCUSSIONS",liveFeedTitle:"World Feed",liveFeedOffline:"Not connected",liveFeedForYou:"For You",liveFeedWorld:"World",liveFeedComposeTitle:"Share with the world",liveFeedComposeHelp:"Posting will be enabled after the secure feed service is connected.",liveFeedPost:"Post",liveFeedEmptyTitle:"Your world feed is being prepared",liveFeedEmptyHelp:"Real public posts will appear here after the feed is securely connected. No sample posts are shown."});
Object.assign(languageText.ar,{communityPrefsTitle:"🌐 تفضيلات المجتمع العالمي",communityPrefsHelp:"هذه المعلومات اختيارية. اتركها فارغة للدردشة مع الجميع حول العالم.",countryLabel:"البلد",languagesLabel:"اللغات",stateLabel:"الولاية",districtLabel:"المقاطعة",cityLabel:"المدينة / المنطقة",feedLabel:"الرسائل المعروضة",feedAll:"كل الرسائل العالمية",feedCountry:"العالمية + بلدي",feedLanguage:"العالمية + لغتي",feedRegion:"العالمية + منطقتي",shareLocationConsent:"السماح للآخرين برؤية بلدي ولغتي ومنطقتي",joinDescription:"المعلومات اختيارية. انضم إلى الدردشة العالمية دون إدخال أي شيء.",audienceQuestion:"من يمكنه رؤية هذه الرسالة؟",audienceAll:"🌍 الجميع حول العالم",audienceCountry:"البلد",audienceLanguage:"اللغة",audienceState:"الولاية",audienceDistrict:"المقاطعة",audienceCity:"المدينة / المنطقة",audienceHint:"ستظهر الرسالة فقط للأعضاء المطابقين لهذا الاختيار.",countryExample:"مثال: India",languageExample:"مثال: العربية، English",stateExample:"مثال: Kerala",districtExample:"مثال: Kozhikode",cityExample:"المدينة أو المنطقة",audienceValuePlaceholder:"البلد / اللغة / المكان المستهدف",liveFeedEyebrow:"نقاشات عامة",liveFeedTitle:"موجز العالم",liveFeedOffline:"غير متصل",liveFeedForYou:"من أجلك",liveFeedWorld:"العالم",liveFeedComposeTitle:"شارك العالم",liveFeedComposeHelp:"سيتم تفعيل النشر بعد ربط خدمة الموجز الآمنة.",liveFeedPost:"نشر",liveFeedEmptyTitle:"يجري إعداد موجز العالم",liveFeedEmptyHelp:"ستظهر المنشورات العامة الحقيقية هنا بعد ربط الموجز بأمان. لا نعرض منشورات تجريبية."});
Object.assign(languageText.hi,{communityPrefsTitle:"🌐 Global Community प्राथमिकताएँ",communityPrefsHelp:"ये विवरण वैकल्पिक हैं। खाली छोड़कर भी दुनिया भर के लोगों से चैट कर सकते हैं।",countryLabel:"देश",languagesLabel:"भाषाएँ",stateLabel:"राज्य",districtLabel:"ज़िला",cityLabel:"शहर / क्षेत्र",feedLabel:"दिखाए जाने वाले संदेश",feedAll:"सभी वैश्विक संदेश",feedCountry:"वैश्विक + मेरा देश",feedLanguage:"वैश्विक + मेरी भाषा",feedRegion:"वैश्विक + मेरा क्षेत्र",shareLocationConsent:"दूसरों को मेरा देश, भाषा और क्षेत्र देखने दें",joinDescription:"जानकारी देना वैकल्पिक है। बिना कुछ भरे Global Chat में शामिल हों।",audienceQuestion:"यह संदेश कौन देख सकता है?",audienceAll:"🌍 दुनिया भर के सभी लोग",audienceCountry:"देश",audienceLanguage:"भाषा",audienceState:"राज्य",audienceDistrict:"ज़िला",audienceCity:"शहर / क्षेत्र",audienceHint:"संदेश केवल चुनी गई जानकारी से मेल खाने वाले सदस्यों को दिखेगा।",countryExample:"जैसे: India",languageExample:"जैसे: Hindi, English",stateExample:"जैसे: Kerala",districtExample:"जैसे: Kozhikode",cityExample:"शहर या क्षेत्र",audienceValuePlaceholder:"लक्षित देश / भाषा / स्थान",liveFeedEyebrow:"सार्वजनिक चर्चाएँ",liveFeedTitle:"वर्ल्ड फ़ीड",liveFeedOffline:"कनेक्ट नहीं है",liveFeedForYou:"आपके लिए",liveFeedWorld:"दुनिया",liveFeedComposeTitle:"दुनिया के साथ साझा करें",liveFeedComposeHelp:"सुरक्षित फ़ीड सेवा जुड़ने के बाद पोस्ट करना शुरू होगा।",liveFeedPost:"पोस्ट",liveFeedEmptyTitle:"आपकी वर्ल्ड फ़ीड तैयार हो रही है",liveFeedEmptyHelp:"फ़ीड सुरक्षित रूप से जुड़ने के बाद वास्तविक सार्वजनिक पोस्ट यहाँ दिखेंगी। कोई नमूना पोस्ट नहीं दिखाई जाती।"});
Object.assign(languageText.ur,{communityPrefsTitle:"🌐 Global Community ترجیحات",communityPrefsHelp:"یہ معلومات اختیاری ہیں۔ خالی چھوڑ کر بھی دنیا بھر کے لوگوں سے چیٹ کر سکتے ہیں۔",countryLabel:"ملک",languagesLabel:"زبانیں",stateLabel:"ریاست",districtLabel:"ضلع",cityLabel:"شہر / علاقہ",feedLabel:"دکھائے جانے والے پیغامات",feedAll:"تمام عالمی پیغامات",feedCountry:"عالمی + میرا ملک",feedLanguage:"عالمی + میری زبان",feedRegion:"عالمی + میرا علاقہ",shareLocationConsent:"دوسروں کو میرا ملک، زبان اور علاقہ دکھانے دیں",joinDescription:"معلومات دینا اختیاری ہے۔ بغیر کچھ درج کیے Global Chat میں شامل ہوں۔",audienceQuestion:"یہ پیغام کون دیکھ سکتا ہے؟",audienceAll:"🌍 دنیا بھر کے تمام لوگ",audienceCountry:"ملک",audienceLanguage:"زبان",audienceState:"ریاست",audienceDistrict:"ضلع",audienceCity:"شہر / علاقہ",audienceHint:"پیغام صرف منتخب معلومات سے مطابقت رکھنے والے اراکین کو دکھایا جائے گا۔",countryExample:"مثلاً: India",languageExample:"مثلاً: اردو، English",stateExample:"مثلاً: Kerala",districtExample:"مثلاً: Kozhikode",cityExample:"شہر یا علاقہ",audienceValuePlaceholder:"مطلوبہ ملک / زبان / مقام",liveFeedEyebrow:"عوامی گفتگو",liveFeedTitle:"ورلڈ فیڈ",liveFeedOffline:"منسلک نہیں",liveFeedForYou:"آپ کے لیے",liveFeedWorld:"دنیا",liveFeedComposeTitle:"دنیا کے ساتھ شیئر کریں",liveFeedComposeHelp:"محفوظ فیڈ سروس منسلک ہونے کے بعد پوسٹ کرنا فعال ہوگا۔",liveFeedPost:"پوسٹ",liveFeedEmptyTitle:"آپ کی ورلڈ فیڈ تیار کی جا رہی ہے",liveFeedEmptyHelp:"فیڈ محفوظ طریقے سے منسلک ہونے کے بعد حقیقی عوامی پوسٹس یہاں نظر آئیں گی۔ نمونہ پوسٹس نہیں دکھائی جاتیں۔"});

const betaNoticeText = {
  ml: { title: "🚧 ICHU CHAT പരീക്ഷണ ഘട്ടത്തിലാണ്", body: "ചില സൗകര്യങ്ങൾ ഇപ്പോഴും വികസിപ്പിച്ചുകൊണ്ടിരിക്കുകയാണ്. നിങ്ങളുടെ അഭിപ്രായങ്ങളും നിർദേശങ്ങളും സ്വാഗതം ചെയ്യുന്നു." },
  en: { title: "🚧 ICHU CHAT is in beta", body: "Some features are still being developed. Your feedback and suggestions are welcome." },
  ar: { title: "🚧 ICHU CHAT في المرحلة التجريبية", body: "لا تزال بعض الميزات قيد التطوير. نرحب بآرائكم واقتراحاتكم." },
  hi: { title: "🚧 ICHU CHAT परीक्षण चरण में है", body: "कुछ सुविधाएँ अभी विकसित की जा रही हैं। आपकी राय और सुझावों का स्वागत है।" },
  ur: { title: "🚧 ICHU CHAT آزمائشی مرحلے میں ہے", body: "کچھ سہولیات ابھی تیار کی جا رہی ہیں۔ آپ کی رائے اور تجاویز خوش آمدید ہیں۔" }
};
let appLanguage = "ml";
Object.assign(languageText.ml, {"profileQrTitle":"എന്റെ ICHU പ്രൊഫൈൽ QR","profileQrHelp":"ഈ QR കോഡോ പ്രൊഫൈൽ ലിങ്കോ പങ്കിട്ട് ICHU CHAT-ൽ നിങ്ങളെ കണ്ടെത്താൻ മറ്റുള്ളവരെ അനുവദിക്കാം.","profileShare":"പ്രൊഫൈൽ ഷെയർ ചെയ്യുക","profileCopy":"പ്രൊഫൈൽ ലിങ്ക് പകർത്തുക","profileQrPrivacy":"ഷെയർ ചെയ്യുന്ന ലിങ്കിൽ നിങ്ങളുടെ ഫോൺ നമ്പർ ഉൾപ്പെടില്ല.","profileLinkCopied":"പ്രൊഫൈൽ ലിങ്ക് പകർത്തി.","profileCopyFailed":"ലിങ്ക് പകർത്താനായില്ല.","profileShareMessage":"എന്റെ ICHU CHAT പ്രൊഫൈൽ കാണൂ.","profileOwnLink":"ഇത് നിങ്ങളുടെ സ്വന്തം പ്രൊഫൈൽ ലിങ്കാണ്."});
Object.assign(languageText.en, {"profileQrTitle":"My ICHU Profile QR","profileQrHelp":"Share this QR code or profile link so others can find you on ICHU CHAT.","profileShare":"Share profile","profileCopy":"Copy profile link","profileQrPrivacy":"Your phone number is not included in the shared link.","profileLinkCopied":"Profile link copied.","profileCopyFailed":"Could not copy the profile link.","profileShareMessage":"View my ICHU CHAT profile.","profileOwnLink":"This is your own profile link."});
Object.assign(languageText.ar, {"profileQrTitle":"رمز QR لملفي في ICHU","profileQrHelp":"شارك رمز QR أو رابط الملف الشخصي ليتمكن الآخرون من العثور عليك في ICHU CHAT.","profileShare":"مشاركة الملف الشخصي","profileCopy":"نسخ رابط الملف الشخصي","profileQrPrivacy":"رقم هاتفك غير موجود في الرابط المشترك.","profileLinkCopied":"تم نسخ رابط الملف الشخصي.","profileCopyFailed":"تعذر نسخ الرابط.","profileShareMessage":"شاهد ملفي الشخصي على ICHU CHAT.","profileOwnLink":"هذا رابط ملفك الشخصي."});
Object.assign(languageText.hi, {"profileQrTitle":"मेरा ICHU प्रोफ़ाइल QR","profileQrHelp":"यह QR कोड या प्रोफ़ाइल लिंक साझा करें ताकि दूसरे आपको ICHU CHAT पर ढूँढ सकें।","profileShare":"प्रोफ़ाइल साझा करें","profileCopy":"प्रोफ़ाइल लिंक कॉपी करें","profileQrPrivacy":"साझा लिंक में आपका फ़ोन नंबर शामिल नहीं है।","profileLinkCopied":"प्रोफ़ाइल लिंक कॉपी हो गया।","profileCopyFailed":"लिंक कॉपी नहीं हो सका।","profileShareMessage":"मेरा ICHU CHAT प्रोफ़ाइल देखें।","profileOwnLink":"यह आपका अपना प्रोफ़ाइल लिंक है।"});
Object.assign(languageText.ur, {"profileQrTitle":"میرا ICHU پروفائل QR","profileQrHelp":"یہ QR کوڈ یا پروفائل لنک شیئر کریں تاکہ دوسرے آپ کو ICHU CHAT پر تلاش کر سکیں۔","profileShare":"پروفائل شیئر کریں","profileCopy":"پروفائل لنک کاپی کریں","profileQrPrivacy":"شیئر کیے گئے لنک میں آپ کا فون نمبر شامل نہیں ہے۔","profileLinkCopied":"پروفائل لنک کاپی ہو گیا۔","profileCopyFailed":"لنک کاپی نہیں ہو سکا۔","profileShareMessage":"میرا ICHU CHAT پروفائل دیکھیں۔","profileOwnLink":"یہ آپ کا اپنا پروفائل لنک ہے۔"});

function t(key) { const local = languageText[appLanguage] || languageText.ml; return local[key] || languageFallbackText[appLanguage]?.[key] || languageFallbackText.en[key] || languageText.ml[key] || key; }
function languageKey() { return "ichu_language_" + (me?.id || "guest"); }
Object.assign(languageText.ml, {calls:"കോളുകൾ"});
Object.assign(languageText.en, {calls:"Calls"});
Object.assign(languageText.ar, {calls:"المكالمات"});
Object.assign(languageText.hi, {calls:"कॉल"});
Object.assign(languageText.ur, {calls:"کالز"});

Object.assign(languageText.ml, {settingsAccountShortcut:"അക്കൗണ്ട്",settingsLanguageShortcut:"ഭാഷ",settingsPrivacyShortcut:"സ്വകാര്യത",settingsAlertsShortcut:"അറിയിപ്പുകൾ",settingsContactsShortcut:"കോൺടാക്ടുകൾ",settingsGroupsShortcut:"ഗ്രൂപ്പുകൾ",settingsManageShortcut:"നിയന്ത്രണം",settingsAboutShortcut:"വിവരം"});
Object.assign(languageText.en, {settingsAccountShortcut:"Account",settingsLanguageShortcut:"Language",settingsPrivacyShortcut:"Privacy",settingsAlertsShortcut:"Alerts",settingsContactsShortcut:"Contacts",settingsGroupsShortcut:"Groups",settingsManageShortcut:"Manage",settingsAboutShortcut:"About"});
Object.assign(languageText.ar, {settingsAccountShortcut:"الحساب",settingsLanguageShortcut:"اللغة",settingsPrivacyShortcut:"الخصوصية",settingsAlertsShortcut:"التنبيهات",settingsContactsShortcut:"جهات الاتصال",settingsGroupsShortcut:"المجموعات",settingsManageShortcut:"الإدارة",settingsAboutShortcut:"حول"});
Object.assign(languageText.hi, {settingsAccountShortcut:"खाता",settingsLanguageShortcut:"भाषा",settingsPrivacyShortcut:"गोपनीयता",settingsAlertsShortcut:"सूचनाएँ",settingsContactsShortcut:"संपर्क",settingsGroupsShortcut:"समूह",settingsManageShortcut:"प्रबंधन",settingsAboutShortcut:"जानकारी"});
Object.assign(languageText.ur, {settingsAccountShortcut:"اکاؤنٹ",settingsLanguageShortcut:"زبان",settingsPrivacyShortcut:"رازداری",settingsAlertsShortcut:"اطلاعات",settingsContactsShortcut:"رابطے",settingsGroupsShortcut:"گروپس",settingsManageShortcut:"انتظام",settingsAboutShortcut:"تعارف"});
Object.assign(languageText.ml,{checkUpdates:"അപ്ഡേറ്റ് പരിശോധിക്കുക",updateNotChecked:"പുതിയ പതിപ്പുണ്ടോ എന്ന് പരിശോധിക്കാം.",checkingUpdates:"അപ്ഡേറ്റ് പരിശോധിക്കുന്നു...",updateAvailable:"പുതിയ പതിപ്പ് ലഭ്യമാണ്.",updateCurrent:"നിങ്ങൾ ഏറ്റവും പുതിയ പതിപ്പാണ് ഉപയോഗിക്കുന്നത്.",updateCheckFailed:"ഇപ്പോൾ അപ്ഡേറ്റ് പരിശോധിക്കാൻ കഴിഞ്ഞില്ല.",downloadUpdate:"പുതിയ APK ഡൗൺലോഡ് ചെയ്യുക"});
Object.assign(languageText.en,{checkUpdates:"Check for updates",updateNotChecked:"Check whether a newer version is available.",checkingUpdates:"Checking for updates...",updateAvailable:"A newer version is available.",updateCurrent:"You are using the latest version.",updateCheckFailed:"Could not check for updates right now.",downloadUpdate:"Download latest APK"});
Object.assign(languageText.ar,{checkUpdates:"التحقق من التحديثات",updateNotChecked:"تحقق من توفر إصدار أحدث.",checkingUpdates:"جارٍ التحقق من التحديثات...",updateAvailable:"يتوفر إصدار أحدث.",updateCurrent:"أنت تستخدم أحدث إصدار.",updateCheckFailed:"تعذر التحقق من التحديثات الآن.",downloadUpdate:"تنزيل أحدث APK"});
Object.assign(languageText.hi,{checkUpdates:"अपडेट जाँचें",updateNotChecked:"जाँचें कि नया संस्करण उपलब्ध है या नहीं।",checkingUpdates:"अपडेट जाँचा जा रहा है...",updateAvailable:"नया संस्करण उपलब्ध है।",updateCurrent:"आप नवीनतम संस्करण उपयोग कर रहे हैं।",updateCheckFailed:"अभी अपडेट जाँच नहीं सके।",downloadUpdate:"नवीनतम APK डाउनलोड करें"});
Object.assign(languageText.ur,{checkUpdates:"اپ ڈیٹ چیک کریں",updateNotChecked:"دیکھیں کہ نیا ورژن دستیاب ہے یا نہیں۔",checkingUpdates:"اپ ڈیٹ چیک ہو رہا ہے...",updateAvailable:"نیا ورژن دستیاب ہے۔",updateCurrent:"آپ تازہ ترین ورژن استعمال کر رہے ہیں۔",updateCheckFailed:"ابھی اپ ڈیٹ چیک نہیں ہو سکا۔",downloadUpdate:"تازہ ترین APK ڈاؤن لوڈ کریں"});


/* Settings screen: keep every visible label in the selected app language. */
Object.assign(languageText.ml,{settingsIntro:"നിങ്ങളുടെ അക്കൗണ്ടും ആപ്പ് അനുഭവവും ഒരിടത്ത് നിയന്ത്രിക്കാം",accountControl:"അക്കൗണ്ട് നിയന്ത്രണം",privacyHelp:"നിങ്ങളുടെ ഓൺലൈൻ നിലയും സന്ദേശം വായിച്ചതിന്റെ അറിയിപ്പുകളും നിയന്ത്രിക്കാം",lastSeen:"അവസാനം കണ്ടതും ഓൺലൈൻ നിലയും",lastSeenHelp:"നിങ്ങളുടെ ഓൺലൈൻ നിലയും അവസാനമായി കണ്ട സമയവും",readReceipts:"വായനാ അറിയിപ്പുകൾ",readReceiptsHelp:"നിങ്ങൾ സന്ദേശം വായിച്ചെന്നറിയിക്കുന്ന നീല ടിക്ക്",pushEnable:"🔔 അറിയിപ്പുകളും Incoming Call Alerts-ഉം ഓൺ ചെയ്യുക",pushHelp:"ഫോൺ അടച്ചിരിക്കുമ്പോഴും അറിയിപ്പുകൾ ലഭിക്കാൻ ഇത് ഓൺ ചെയ്യുക",settingsContactsTitle:"നമ്പർ ചേർക്കുക",settingsGroupsTitle:"ഗ്രൂപ്പ് നിയന്ത്രണം",settingsManageTitle:"ചാറ്റുകൾ / ഗ്രൂപ്പുകൾ നിയന്ത്രിക്കുക",settingsLanguageTitle:"ഭാഷ തിരഞ്ഞെടുക്കുക",settingsPrivacyTitle:"സ്വകാര്യത",settingsAboutTitle:"ICHU CHAT-നെക്കുറിച്ച്",notificationPreview:"അറിയിപ്പിൽ സന്ദേശം കാണിക്കുക",notificationPreviewHelp:"ഓൺ ആക്കിയാൽ സന്ദേശത്തിന്റെ ചെറിയ ഭാഗം അറിയിപ്പിൽ കാണിക്കും. ഓഫ് ആക്കിയാൽ അയച്ചയാളുടെ പേര് മാത്രം കാണിക്കും."});
Object.assign(languageText.en,{settingsIntro:"Manage your account and app experience in one place",accountControl:"ACCOUNT CONTROL",privacyHelp:"Control your online visibility and message read receipts",lastSeen:"Last Seen & Online",lastSeenHelp:"Control your online status and last-seen time",readReceipts:"Read Receipts",readReceiptsHelp:"Blue ticks show when you have read a message",pushEnable:"🔔 Enable notifications and incoming call alerts",pushHelp:"Turn this on to receive alerts even when the app is closed",settingsContactsTitle:"Add a number",settingsGroupsTitle:"Group management",settingsManageTitle:"Manage chats / groups",settingsLanguageTitle:"Choose language",settingsPrivacyTitle:"Privacy",settingsAboutTitle:"About ICHU CHAT",notificationPreview:"Show message preview",notificationPreviewHelp:"When enabled, a short message preview appears in notifications. When disabled, only the sender name is shown."});
Object.assign(languageText.ar,{settingsIntro:"أدر حسابك وتجربة التطبيق من مكان واحد",accountControl:"إدارة الحساب",privacyHelp:"تحكم في ظهورك متصلاً وإشعارات قراءة الرسائل",lastSeen:"آخر ظهور وحالة الاتصال",lastSeenHelp:"تحكم في حالة اتصالك ووقت آخر ظهور",readReceipts:"إيصالات القراءة",readReceiptsHelp:"تُظهر العلامات الزرقاء أنك قرأت الرسالة",pushEnable:"🔔 تفعيل الإشعارات وتنبيهات المكالمات الواردة",pushHelp:"فعّل هذا الخيار لتلقي التنبيهات حتى عند إغلاق التطبيق",settingsContactsTitle:"إضافة رقم",settingsGroupsTitle:"إدارة المجموعات",settingsManageTitle:"إدارة المحادثات / المجموعات",settingsLanguageTitle:"اختر اللغة",settingsPrivacyTitle:"الخصوصية",settingsAboutTitle:"حول ICHU CHAT",notificationPreview:"إظهار معاينة الرسالة",notificationPreviewHelp:"عند التفعيل تظهر مقتطفات قصيرة من الرسائل في الإشعارات. عند الإيقاف يظهر اسم المرسل فقط."});
Object.assign(languageText.hi,{settingsIntro:"अपने खाते और ऐप अनुभव को एक जगह प्रबंधित करें",accountControl:"खाता नियंत्रण",privacyHelp:"अपनी ऑनलाइन स्थिति और संदेश पढ़ने की रसीदें नियंत्रित करें",lastSeen:"लास्ट सीन और ऑनलाइन",lastSeenHelp:"अपनी ऑनलाइन स्थिति और पिछली बार देखे जाने का समय नियंत्रित करें",readReceipts:"रीड रिसीट्स",readReceiptsHelp:"नीले टिक बताते हैं कि आपने संदेश पढ़ लिया है",pushEnable:"🔔 सूचनाएँ और आने वाली कॉल अलर्ट चालू करें",pushHelp:"ऐप बंद होने पर भी अलर्ट पाने के लिए इसे चालू करें",settingsContactsTitle:"नंबर जोड़ें",settingsGroupsTitle:"समूह प्रबंधन",settingsManageTitle:"चैट / समूह प्रबंधित करें",settingsLanguageTitle:"भाषा चुनें",settingsPrivacyTitle:"गोपनीयता",settingsAboutTitle:"ICHU CHAT के बारे में",notificationPreview:"सूचना में संदेश दिखाएँ",notificationPreviewHelp:"चालू होने पर सूचना में संदेश का छोटा अंश दिखेगा। बंद होने पर केवल भेजने वाले का नाम दिखेगा।"});
Object.assign(languageText.ur,{settingsIntro:"اپنے اکاؤنٹ اور ایپ کے تجربے کو ایک جگہ منظم کریں",accountControl:"اکاؤنٹ کنٹرول",privacyHelp:"اپنی آن لائن موجودگی اور پیغام پڑھنے کی رسیدیں کنٹرول کریں",lastSeen:"آخری بار دیکھا اور آن لائن",lastSeenHelp:"اپنی آن لائن حالت اور آخری بار دیکھنے کا وقت کنٹرول کریں",readReceipts:"پڑھنے کی رسیدیں",readReceiptsHelp:"نیلے ٹِک بتاتے ہیں کہ آپ نے پیغام پڑھ لیا ہے",pushEnable:"🔔 نوٹیفکیشن اور آنے والی کال کے الرٹس آن کریں",pushHelp:"ایپ بند ہونے پر بھی الرٹس حاصل کرنے کے لیے اسے آن کریں",settingsContactsTitle:"نمبر شامل کریں",settingsGroupsTitle:"گروپ مینجمنٹ",settingsManageTitle:"چیٹس / گروپس منظم کریں",settingsLanguageTitle:"زبان منتخب کریں",settingsPrivacyTitle:"رازداری",settingsAboutTitle:"ICHU CHAT کے بارے میں",notificationPreview:"اطلاع میں پیغام دکھائیں",notificationPreviewHelp:"فعال ہونے پر اطلاع میں پیغام کا مختصر حصہ دکھے گا۔ بند ہونے پر صرف بھیجنے والے کا نام دکھے گا۔"});



/* ICHU LIVE preview labels — localized before the tab is exposed. */
Object.assign(languageText.ml,{live:"ലൈവ്",liveEyebrow:"പരിധികളില്ലാതെ ബന്ധപ്പെടാം",liveTitle:"ICHU LIVE",liveIntro:"ലോകമെമ്പാടുമുള്ള ചർച്ചകളും കമ്മ്യൂണിറ്റികളും പരിപാടികളും കണ്ടെത്തൂ.",livePreview:"പ്രിവ്യൂ · ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല",liveExplore:"ICHU LIVE പര്യവേക്ഷണം ചെയ്യാം",liveForYou:"നിങ്ങൾക്കായി",liveForYouHelp:"നിങ്ങളുടെ താൽപര്യങ്ങൾക്ക് അനുയോജ്യമായ വിഷയങ്ങൾ കണ്ടെത്തൂ.",liveWorld:"ലോകം",liveWorldHelp:"രാജ്യവും ഭാഷയും അനുസരിച്ച് പൊതുചർച്ചകൾ കണ്ടെത്തൂ.",liveRooms:"ലൈവ് റൂമുകൾ",liveRoomsHelp:"മറ്റുള്ളവരുമായി തത്സമയ ശബ്ദ ചർച്ചകളിൽ പങ്കെടുക്കൂ.",liveEvents:"പരിപാടികൾ",liveEventsHelp:"ഓൺലൈൻ, പ്രാദേശിക പരിപാടികൾ കണ്ടെത്തൂ.",liveComingSoon:"ഉടൻ വരുന്നു",liveSafety:"നിങ്ങളുടെ സ്വകാര്യതയ്ക്കാണ് മുൻഗണന. സമീപത്തുള്ളവരെ കണ്ടെത്താനും ലൈവ് മീഡിയയ്ക്കും നിങ്ങളുടെ സമ്മതവും അനുമതിയും ആവശ്യമാണ്."});
Object.assign(languageText.en,{live:"LIVE",liveEyebrow:"CONNECT BEYOND LIMITS",liveTitle:"ICHU LIVE",liveIntro:"Discover conversations, communities and events around the world.",livePreview:"Preview · Not connected yet",liveExplore:"Explore ICHU LIVE",liveForYou:"For You",liveForYouHelp:"Discover topics selected by your interests.",liveWorld:"World",liveWorldHelp:"Explore public conversations by country and language.",liveRooms:"Live Rooms",liveRoomsHelp:"Join live voice discussions with other members.",liveEvents:"Events",liveEventsHelp:"Find online and local community events.",liveComingSoon:"Coming soon",liveSafety:"Your privacy comes first. Nearby discovery and live media will require your choice and permission."});
Object.assign(languageText.ar,{live:"مباشر",liveEyebrow:"تواصل بلا حدود",liveTitle:"ICHU LIVE",liveIntro:"اكتشف النقاشات والمجتمعات والفعاليات حول العالم.",livePreview:"معاينة · غير متصل بعد",liveExplore:"استكشف ICHU LIVE",liveForYou:"من أجلك",liveForYouHelp:"اكتشف موضوعات تناسب اهتماماتك.",liveWorld:"العالم",liveWorldHelp:"استكشف النقاشات العامة حسب البلد واللغة.",liveRooms:"غرف مباشرة",liveRoomsHelp:"شارك في نقاشات صوتية مباشرة مع الأعضاء.",liveEvents:"الفعاليات",liveEventsHelp:"اكتشف الفعاليات المحلية وعبر الإنترنت.",liveComingSoon:"قريباً",liveSafety:"خصوصيتك أولويتنا. يتطلب اكتشاف القريبين والوسائط المباشرة اختيارك وإذنك."});
Object.assign(languageText.hi,{live:"लाइव",liveEyebrow:"सीमाओं से परे जुड़ें",liveTitle:"ICHU LIVE",liveIntro:"दुनिया भर की बातचीत, समुदाय और कार्यक्रम खोजें।",livePreview:"पूर्वावलोकन · अभी कनेक्ट नहीं है",liveExplore:"ICHU LIVE देखें",liveForYou:"आपके लिए",liveForYouHelp:"अपनी रुचियों के अनुसार विषय खोजें।",liveWorld:"दुनिया",liveWorldHelp:"देश और भाषा के अनुसार सार्वजनिक बातचीत देखें।",liveRooms:"लाइव रूम",liveRoomsHelp:"अन्य सदस्यों के साथ लाइव वॉइस चर्चा में शामिल हों।",liveEvents:"कार्यक्रम",liveEventsHelp:"ऑनलाइन और स्थानीय सामुदायिक कार्यक्रम खोजें।",liveComingSoon:"जल्द आ रहा है",liveSafety:"आपकी गोपनीयता सबसे पहले है। आसपास की खोज और लाइव मीडिया के लिए आपकी पसंद और अनुमति आवश्यक होगी।"});
Object.assign(languageText.ur,{live:"لائیو",liveEyebrow:"حدود سے آگے جڑیں",liveTitle:"ICHU LIVE",liveIntro:"دنیا بھر کی گفتگو، کمیونٹیز اور تقریبات دریافت کریں۔",livePreview:"پیش نظارہ · ابھی منسلک نہیں",liveExplore:"ICHU LIVE دریافت کریں",liveForYou:"آپ کے لیے",liveForYouHelp:"اپنی دلچسپی کے مطابق موضوعات دریافت کریں۔",liveWorld:"دنیا",liveWorldHelp:"ملک اور زبان کے لحاظ سے عوامی گفتگو دیکھیں۔",liveRooms:"لائیو رومز",liveRoomsHelp:"دیگر اراکین کے ساتھ لائیو صوتی گفتگو میں شامل ہوں۔",liveEvents:"تقریبات",liveEventsHelp:"آن لائن اور مقامی کمیونٹی تقریبات تلاش کریں۔",liveComingSoon:"جلد آرہا ہے",liveSafety:"آپ کی رازداری اولین ترجیح ہے۔ قریبی افراد کی تلاش اور لائیو میڈیا کے لیے آپ کی اجازت ضروری ہوگی۔"});

/* ICHU LIVE World Feed preview labels — all five supported locales. */
Object.assign(languageText.ml,{liveFeedEyebrow:"പൊതു ചർച്ചകൾ",liveFeedTitle:"ലോക ഫീഡ്",liveFeedOffline:"ഇപ്പോൾ ബന്ധിപ്പിച്ചിട്ടില്ല",liveFeedForYou:"നിങ്ങൾക്കായി",liveFeedWorld:"ലോകം",liveFeedComposeTitle:"ഒരു ചർച്ച ആരംഭിക്കൂ",liveFeedComposeHelp:"നിങ്ങളുടെ ആശയം പങ്കിടൂ. ഈ പ്രിവ്യൂവിൽ പോസ്റ്റുകൾ അയയ്ക്കാനാവില്ല.",liveFeedPost:"പോസ്റ്റ് ചെയ്യുക",liveFeedEmptyTitle:"ഇനിയും പോസ്റ്റുകളില്ല",liveFeedEmptyHelp:"പൊതു ചർച്ചകൾ ഇവിടെ കാണാം."});
Object.assign(languageText.en,{liveFeedEyebrow:"PUBLIC DISCUSSIONS",liveFeedTitle:"World Feed",liveFeedOffline:"Not connected",liveFeedForYou:"For You",liveFeedWorld:"World",liveFeedComposeTitle:"Start a discussion",liveFeedComposeHelp:"Share an idea. Posting is not available in this preview.",liveFeedPost:"Post",liveFeedEmptyTitle:"No posts yet",liveFeedEmptyHelp:"Public discussions will appear here."});
Object.assign(languageText.ar,{liveFeedEyebrow:"نقاشات عامة",liveFeedTitle:"خلاصة العالم",liveFeedOffline:"غير متصل حاليًا",liveFeedForYou:"من أجلك",liveFeedWorld:"العالم",liveFeedComposeTitle:"ابدأ نقاشًا",liveFeedComposeHelp:"شارك فكرة. النشر غير متاح في هذه المعاينة.",liveFeedPost:"نشر",liveFeedEmptyTitle:"لا توجد منشورات بعد",liveFeedEmptyHelp:"ستظهر النقاشات العامة هنا."});
Object.assign(languageText.hi,{liveFeedEyebrow:"सार्वजनिक चर्चाएँ",liveFeedTitle:"वर्ल्ड फ़ीड",liveFeedOffline:"अभी कनेक्ट नहीं है",liveFeedForYou:"आपके लिए",liveFeedWorld:"दुनिया",liveFeedComposeTitle:"चर्चा शुरू करें",liveFeedComposeHelp:"अपना विचार साझा करें। इस पूर्वावलोकन में पोस्ट करना उपलब्ध नहीं है।",liveFeedPost:"पोस्ट करें",liveFeedEmptyTitle:"अभी कोई पोस्ट नहीं",liveFeedEmptyHelp:"सार्वजनिक चर्चाएँ यहाँ दिखाई देंगी।"});
Object.assign(languageText.ur,{liveFeedEyebrow:"عوامی گفتگو",liveFeedTitle:"ورلڈ فیڈ",liveFeedOffline:"ابھی منسلک نہیں",liveFeedForYou:"آپ کے لیے",liveFeedWorld:"دنیا",liveFeedComposeTitle:"گفتگو شروع کریں",liveFeedComposeHelp:"اپنا خیال شیئر کریں۔ اس پیش نظارہ میں پوسٹ کرنا دستیاب نہیں۔",liveFeedPost:"پوسٹ کریں",liveFeedEmptyTitle:"ابھی کوئی پوسٹ نہیں",liveFeedEmptyHelp:"عوامی گفتگو یہاں نظر آئے گی۔"});

/* ICHU LIVE safety copy — localized strings only; no actions or API wiring. */
Object.assign(languageText.ml,{"liveReport":"റിപ്പോർട്ട് ചെയ്യുക","liveBlock":"ബ്ലോക്ക് ചെയ്യുക","liveMute":"മ്യൂട്ട് ചെയ്യുക","liveUnblock":"ബ്ലോക്ക് ഒഴിവാക്കുക","liveUnmute":"മ്യൂട്ട് ഒഴിവാക്കുക","liveAppeal":"അപ്പീൽ നൽകുക","liveCancel":"റദ്ദാക്കുക","liveSubmit":"സമർപ്പിക്കുക","liveRetry":"വീണ്ടും ശ്രമിക്കുക","liveReportTitle":"ഈ പോസ്റ്റ് റിപ്പോർട്ട് ചെയ്യണോ?","liveReportReason":"കാരണം തിരഞ്ഞെടുക്കുക","liveReportDetails":"കൂടുതൽ വിശദാംശങ്ങൾ (ഐച്ഛികം)","liveReportReceived":"റിപ്പോർട്ട് ലഭിച്ചു. ഞങ്ങളുടെ ടീം പരിശോധിക്കും.","liveBlockTitle":"ഈ ഉപയോക്താവിനെ ബ്ലോക്ക് ചെയ്യണോ?","liveBlockBody":"ഈ വ്യക്തിയുടെ പോസ്റ്റുകൾ നിങ്ങളുടെ ഫീഡിൽ കാണിക്കില്ല. പിന്നീട് ബ്ലോക്ക് ഒഴിവാക്കാം.","liveBlockSuccess":"ഉപയോക്താവിനെ ബ്ലോക്ക് ചെയ്തു.","liveMuteTitle":"ഈ ഉപയോക്താവിനെ മ്യൂട്ട് ചെയ്യണോ?","liveMuteBody":"ഈ വ്യക്തിയുടെ പോസ്റ്റുകൾ നിങ്ങളുടെ ഫീഡിൽ മറയ്ക്കും. പിന്നീട് മ്യൂട്ട് ഒഴിവാക്കാം.","liveMuteSuccess":"ഉപയോക്താവിനെ മ്യൂട്ട് ചെയ്തു.","liveAppealTitle":"തീരുമാനത്തിനെതിരെ അപ്പീൽ","liveAppealBody":"ഈ നടപടി തെറ്റാണെന്ന് നിങ്ങൾ കരുതുന്നുവെങ്കിൽ വിശദീകരിക്കുക.","liveAppealReceived":"അപ്പീൽ ലഭിച്ചു. വീണ്ടും പരിശോധിക്കും.","liveNetworkError":"നെറ്റ്‌വർക്ക് ലഭ്യമല്ല. നടപടി സ്ഥിരീകരിച്ചിട്ടില്ല. വീണ്ടും ശ്രമിക്കുക.","liveSessionExpired":"സെഷൻ അവസാനിച്ചു. വീണ്ടും സൈൻ ഇൻ ചെയ്യുക.","liveRateLimited":"കുറച്ച് സമയം കാത്തിരുന്ന് വീണ്ടും ശ്രമിക്കുക.","livePostUnavailable":"ഈ പോസ്റ്റ് ലഭ്യമല്ല.","liveActionFailed":"മാറ്റം സ്ഥിരീകരിച്ചിട്ടില്ല. വീണ്ടും ശ്രമിക്കുക.","liveReportSpam":"സ്പാം","liveReportHarassment":"ഉപദ്രവം","liveReportHate":"വിദ്വേഷം","liveReportSexual":"ലൈംഗിക ഉള്ളടക്കം","liveReportViolence":"അക്രമം","liveReportMisinformation":"തെറ്റായ വിവരം","liveReportImpersonation":"ആൾമാറാട്ടം","liveReportOther":"മറ്റുള്ളവ"});
Object.assign(languageText.en,{"liveReport":"Report","liveBlock":"Block","liveMute":"Mute","liveUnblock":"Unblock","liveUnmute":"Unmute","liveAppeal":"Appeal","liveCancel":"Cancel","liveSubmit":"Submit","liveRetry":"Try again","liveReportTitle":"Report this post?","liveReportReason":"Choose a reason","liveReportDetails":"More details (optional)","liveReportReceived":"Report received. Our team will review it.","liveBlockTitle":"Block this user?","liveBlockBody":"Their posts will be hidden from your feed. You can unblock them later.","liveBlockSuccess":"User blocked.","liveMuteTitle":"Mute this user?","liveMuteBody":"Their posts will be hidden from your feed. You can unmute them later.","liveMuteSuccess":"User muted.","liveAppealTitle":"Appeal this decision","liveAppealBody":"If you think this action was incorrect, tell us why.","liveAppealReceived":"Appeal received. The decision will be reviewed.","liveNetworkError":"Network unavailable. The action was not confirmed. Try again.","liveSessionExpired":"Your session expired. Please sign in again.","liveRateLimited":"Please wait a moment and try again.","livePostUnavailable":"This post is unavailable.","liveActionFailed":"The change was not confirmed. Try again.","liveReportSpam":"Spam","liveReportHarassment":"Harassment","liveReportHate":"Hate","liveReportSexual":"Sexual content","liveReportViolence":"Violence","liveReportMisinformation":"Misinformation","liveReportImpersonation":"Impersonation","liveReportOther":"Other"});
Object.assign(languageText.ar,{"liveReport":"إبلاغ","liveBlock":"حظر","liveMute":"كتم","liveUnblock":"إلغاء الحظر","liveUnmute":"إلغاء الكتم","liveAppeal":"تقديم اعتراض","liveCancel":"إلغاء","liveSubmit":"إرسال","liveRetry":"إعادة المحاولة","liveReportTitle":"هل تريد الإبلاغ عن هذا المنشور؟","liveReportReason":"اختر سببًا","liveReportDetails":"تفاصيل إضافية (اختياري)","liveReportReceived":"تم استلام البلاغ. سيراجعه فريقنا.","liveBlockTitle":"هل تريد حظر هذا المستخدم؟","liveBlockBody":"ستُخفى منشوراته من خلاصتك. يمكنك إلغاء الحظر لاحقًا.","liveBlockSuccess":"تم حظر المستخدم.","liveMuteTitle":"هل تريد كتم هذا المستخدم؟","liveMuteBody":"ستُخفى منشوراته من خلاصتك. يمكنك إلغاء الكتم لاحقًا.","liveMuteSuccess":"تم كتم المستخدم.","liveAppealTitle":"الاعتراض على هذا القرار","liveAppealBody":"إذا كنت تعتقد أن هذا الإجراء غير صحيح، فاشرح السبب.","liveAppealReceived":"تم استلام الاعتراض. ستتم مراجعة القرار.","liveNetworkError":"الشبكة غير متاحة. لم يتم تأكيد الإجراء. حاول مجددًا.","liveSessionExpired":"انتهت جلستك. يرجى تسجيل الدخول مجددًا.","liveRateLimited":"يرجى الانتظار قليلًا ثم المحاولة مجددًا.","livePostUnavailable":"هذا المنشور غير متاح.","liveActionFailed":"لم يتم تأكيد التغيير. حاول مجددًا.","liveReportSpam":"محتوى مزعج","liveReportHarassment":"مضايقة","liveReportHate":"خطاب كراهية","liveReportSexual":"محتوى جنسي","liveReportViolence":"عنف","liveReportMisinformation":"معلومات مضللة","liveReportImpersonation":"انتحال شخصية","liveReportOther":"أخرى"});
Object.assign(languageText.hi,{"liveReport":"रिपोर्ट करें","liveBlock":"ब्लॉक करें","liveMute":"म्यूट करें","liveUnblock":"अनब्लॉक करें","liveUnmute":"अनम्यूट करें","liveAppeal":"अपील करें","liveCancel":"रद्द करें","liveSubmit":"जमा करें","liveRetry":"फिर से कोशिश करें","liveReportTitle":"क्या आप इस पोस्ट की रिपोर्ट करना चाहते हैं?","liveReportReason":"एक कारण चुनें","liveReportDetails":"अतिरिक्त विवरण (वैकल्पिक)","liveReportReceived":"रिपोर्ट मिल गई है। हमारी टीम इसकी समीक्षा करेगी।","liveBlockTitle":"क्या आप इस उपयोगकर्ता को ब्लॉक करना चाहते हैं?","liveBlockBody":"उनकी पोस्ट आपकी फ़ीड में छिप जाएँगी। आप बाद में अनब्लॉक कर सकते हैं।","liveBlockSuccess":"उपयोगकर्ता ब्लॉक हो गया।","liveMuteTitle":"क्या आप इस उपयोगकर्ता को म्यूट करना चाहते हैं?","liveMuteBody":"उनकी पोस्ट आपकी फ़ीड में छिप जाएँगी। आप बाद में अनम्यूट कर सकते हैं।","liveMuteSuccess":"उपयोगकर्ता म्यूट हो गया।","liveAppealTitle":"इस निर्णय के खिलाफ अपील करें","liveAppealBody":"यदि आपको लगता है कि यह कार्रवाई गलत है, तो कारण बताएं।","liveAppealReceived":"अपील मिल गई है। निर्णय की दोबारा समीक्षा होगी।","liveNetworkError":"नेटवर्क उपलब्ध नहीं है। कार्रवाई की पुष्टि नहीं हुई। फिर से कोशिश करें।","liveSessionExpired":"आपका सत्र समाप्त हो गया है। कृपया फिर से साइन इन करें।","liveRateLimited":"कृपया थोड़ी देर प्रतीक्षा करें और फिर कोशिश करें।","livePostUnavailable":"यह पोस्ट उपलब्ध नहीं है।","liveActionFailed":"बदलाव की पुष्टि नहीं हुई। फिर से कोशिश करें।","liveReportSpam":"स्पैम","liveReportHarassment":"उत्पीड़न","liveReportHate":"नफ़रत","liveReportSexual":"यौन सामग्री","liveReportViolence":"हिंसा","liveReportMisinformation":"भ्रामक जानकारी","liveReportImpersonation":"किसी और की पहचान अपनाना","liveReportOther":"अन्य"});
Object.assign(languageText.ur,{"liveReport":"رپورٹ کریں","liveBlock":"بلاک کریں","liveMute":"خاموش کریں","liveUnblock":"بلاک ختم کریں","liveUnmute":"خاموشی ختم کریں","liveAppeal":"اپیل کریں","liveCancel":"منسوخ کریں","liveSubmit":"جمع کریں","liveRetry":"دوبارہ کوشش کریں","liveReportTitle":"کیا آپ اس پوسٹ کی رپورٹ کرنا چاہتے ہیں؟","liveReportReason":"وجہ منتخب کریں","liveReportDetails":"مزید تفصیل (اختیاری)","liveReportReceived":"رپورٹ موصول ہو گئی ہے۔ ہماری ٹیم اس کا جائزہ لے گی۔","liveBlockTitle":"کیا آپ اس صارف کو بلاک کرنا چاہتے ہیں؟","liveBlockBody":"ان کی پوسٹس آپ کی فیڈ سے چھپ جائیں گی۔ آپ بعد میں بلاک ختم کر سکتے ہیں۔","liveBlockSuccess":"صارف بلاک ہو گیا۔","liveMuteTitle":"کیا آپ اس صارف کو خاموش کرنا چاہتے ہیں؟","liveMuteBody":"ان کی پوسٹس آپ کی فیڈ سے چھپ جائیں گی۔ آپ بعد میں خاموشی ختم کر سکتے ہیں۔","liveMuteSuccess":"صارف خاموش کر دیا گیا۔","liveAppealTitle":"اس فیصلے کے خلاف اپیل کریں","liveAppealBody":"اگر آپ کو لگتا ہے کہ یہ کارروائی غلط ہے تو وجہ بتائیں۔","liveAppealReceived":"اپیل موصول ہو گئی ہے۔ فیصلے کا دوبارہ جائزہ لیا جائے گا۔","liveNetworkError":"نیٹ ورک دستیاب نہیں۔ کارروائی کی تصدیق نہیں ہوئی۔ دوبارہ کوشش کریں۔","liveSessionExpired":"آپ کا سیشن ختم ہو گیا ہے۔ دوبارہ سائن اِن کریں۔","liveRateLimited":"تھوڑی دیر انتظار کریں اور دوبارہ کوشش کریں۔","livePostUnavailable":"یہ پوسٹ دستیاب نہیں۔","liveActionFailed":"تبدیلی کی تصدیق نہیں ہوئی۔ دوبارہ کوشش کریں۔","liveReportSpam":"اسپام","liveReportHarassment":"ہراسانی","liveReportHate":"نفرت انگیزی","liveReportSexual":"جنسی مواد","liveReportViolence":"تشدد","liveReportMisinformation":"گمراہ کن معلومات","liveReportImpersonation":"کسی اور کی نقالی","liveReportOther":"دیگر"});

function applyLanguage() {
  appLanguage = localStorage.getItem(languageKey()) || "ml";
  const dict = { ...languageFallbackText.en, ...(languageFallbackText[appLanguage] || {}), ...(languageText[appLanguage] || languageText.ml) };
  const betaText = betaNoticeText[appLanguage] || betaNoticeText.ml;
  const betaTitle = $("betaNoticeTitle");
  const betaBody = $("betaNoticeBody");
  if (betaTitle) betaTitle.textContent = betaText.title;
  if (betaBody) betaBody.textContent = betaText.body;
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
async function chooseAppLanguage(value) {
  if (!languageText[value]) return;
  appLanguage = value;
  localStorage.setItem(languageKey(), value);
  applyLanguage();
  updateVoiceTranslationLabels();
  if (me) { await Promise.all([loadChats(), loadGroups(), loadStatuses()]); if (activeChat) await loadMessages(); }
  note(t("languageChanged"));
}
function startVoiceTyping() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!voiceTranslationPrefs.voiceTyping) return note(appLanguage === "ml" ? "ക്രമീകരണങ്ങളിൽ Voice Typing ഓൺ ചെയ്യുക." : "Turn on Voice Typing in Settings first.");
  if (!SpeechRecognition) return note("ഈ ബ്രൗസറിൽ Voice Typing പിന്തുണയില്ല. Chrome-ൽ തുറന്ന് ശ്രമിക്കുക.");
  if (voiceTypingRecognition) {
    try { voiceTypingRecognition.stop(); } catch (_) {}
    voiceTypingRecognition = null;
    return;
  }
  const recognition = new SpeechRecognition();
  voiceTypingRecognition = recognition;
  recognition.lang = ({ ml: "ml-IN", en: "en-IN", ar: "ar-SA", hi: "hi-IN", ur: "ur-PK" })[appLanguage] || "en-IN";
  recognition.continuous = true;
  recognition.interimResults = false;
  const button = $("voiceTypingBtn");
  if (button) { button.classList.add("is-listening"); button.textContent = "⏹️"; }
  note("സംസാരം കേൾക്കുന്നു…");
  recognition.onresult = event => {
    const input = $("messageInput");
    if (!input) return;
    const words = Array.from(event.results || []).slice(event.resultIndex || 0)
      .map(result => result[0]?.transcript || "").filter(Boolean).join(" ").trim();
    if (words) {
      input.value = (input.value ? input.value.trimEnd() + " " : "") + words;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
  recognition.onerror = event => {
    if (event.error !== "no-speech" && event.error !== "aborted") note("Voice Typing: " + event.error);
  };
  recognition.onend = () => {
    if (voiceTypingRecognition === recognition) voiceTypingRecognition = null;
    if (button) { button.classList.remove("is-listening"); button.textContent = "🗣️"; }
  };
  try { recognition.start(); }
  catch (error) {
    voiceTypingRecognition = null;
    if (button) { button.classList.remove("is-listening"); button.textContent = "🗣️"; }
    note("Voice Typing ആരംഭിക്കാനായില്ല: " + (error.message || "വീണ്ടും ശ്രമിക്കുക"));
  }
}

const voiceTranslationPrefs = {
  voiceTyping: localStorage.getItem("ichu_pref_voice_typing") === "true",
  typingIndicator: localStorage.getItem("ichu_pref_typing_indicator") !== "false",
  translation: localStorage.getItem("ichu_pref_translation") !== "false"
};

function updateVoiceTranslationLabels() {
  const labels = {
    ml: ["ശബ്ദവും പരിഭാഷയും","നിങ്ങളുടെ സംഭാഷണാനുഭവം ക്രമീകരിക്കുക","ഓരോ സൗകര്യവും വേർതിരിച്ച് ഓൺ / ഓഫ് ചെയ്യാം.","ശബ്ദം എഴുത്താക്കൽ","സംസാരിച്ച് സന്ദേശം ടൈപ്പ് ചെയ്യുക.","Typing Indicator","നിങ്ങൾ എഴുതുമ്പോൾ മറ്റുള്ളവർക്ക് കാണിക്കുക.","സന്ദേശ പരിഭാഷ","ഓരോ സന്ദേശത്തിലും Translate അമർത്തുമ്പോൾ മാത്രം പരിഭാഷപ്പെടുത്തും.","വോയിസ് സന്ദേശത്തിന്റെ എഴുത്ത്","ട്രാൻസ്ക്രിപ്ഷൻ സേവനം ബന്ധിപ്പിച്ചിട്ടില്ല. ലഭ്യമാകുമ്പോൾ പ്രത്യേകം ഓൺ / ഓഫ് ചെയ്യാം.","ലൈവ് കോൾ ക്യാപ്ഷൻ","തത്സമയ ശബ്ദം എഴുത്താക്കാനുള്ള സേവനം ഇനിയും ബന്ധിപ്പിച്ചിട്ടില്ല.","തയ്യാറാകുന്നു","പരിഭാഷയ്ക്കായി നിങ്ങൾ Translate അമർത്തുന്ന സന്ദേശം മാത്രം Google സേവനത്തിലേക്ക് അയയ്ക്കും. സ്വയമേവ പരിഭാഷയില്ല."],
    en: ["Voice & Translation","Personalise your conversation experience","Turn each feature on or off independently.","Voice typing","Dictate a message using your voice.","Typing indicator","Let others see when you are typing.","Message translation","Translate only when you tap Translate on a message.","Voice message transcript","Speech-to-text service is not connected yet. This will be an optional setting when available.","Live call captions","Live speech transcription is not connected yet.","Coming soon","Only the message you choose to translate is sent to Google. Nothing is translated automatically."],
    ar: ["الصوت والترجمة","خصص تجربة المحادثة","يمكنك تشغيل كل ميزة أو إيقافها بشكل مستقل.","الإملاء الصوتي","اكتب رسالة باستخدام صوتك.","مؤشر الكتابة","أظهر للآخرين أنك تكتب الآن.","ترجمة الرسائل","تتم الترجمة فقط عند الضغط على زر الترجمة.","تفريغ الرسائل الصوتية","خدمة تحويل الصوت إلى نص غير متصلة بعد.","ترجمة المكالمات المباشرة","خدمة تحويل الكلام المباشر إلى نص غير متصلة بعد.","قريباً","يتم إرسال الرسالة التي تختار ترجمتها فقط إلى Google. لا توجد ترجمة تلقائية."],
    hi: ["आवाज़ और अनुवाद","अपने चैट अनुभव को व्यवस्थित करें","हर सुविधा को अलग से चालू या बंद करें।","वॉइस टाइपिंग","बोलकर संदेश लिखें।","टाइपिंग संकेतक","दूसरों को दिखाएँ कि आप टाइप कर रहे हैं।","संदेश अनुवाद","केवल संदेश पर अनुवाद दबाने पर अनुवाद होगा।","वॉइस संदेश का ट्रांसक्रिप्शन","आवाज़ से टेक्स्ट सेवा अभी कनेक्ट नहीं है।","लाइव कॉल कैप्शन","लाइव आवाज़ को टेक्स्ट में बदलने की सेवा अभी कनेक्ट नहीं है।","जल्द आ रहा है","केवल चुना हुआ संदेश Google को भेजा जाएगा। स्वचालित अनुवाद नहीं होगा।"],
    ur: ["آواز اور ترجمہ","اپنے چیٹ تجربے کو ترتیب دیں","ہر سہولت الگ سے آن یا آف کریں۔","وائس ٹائپنگ","بول کر پیغام لکھیں۔","ٹائپنگ اشارہ","دوسروں کو دکھائیں کہ آپ لکھ رہے ہیں۔","پیغام کا ترجمہ","صرف ترجمہ دبانے پر ترجمہ ہوگا۔","وائس پیغام کا متن","آواز سے متن کی سروس ابھی منسلک نہیں ہے۔","لائیو کال کیپشن","براہ راست آواز کو متن میں بدلنے کی سروس ابھی منسلک نہیں ہے۔","جلد آرہا ہے","صرف منتخب پیغام Google کو بھیجا جائے گا۔ خودکار ترجمہ نہیں ہوگا."]
  };
  const v = labels[appLanguage] || labels.ml;
  const keys = ["title","heading","help","voice-label","voice-help","typing-label","typing-help","translation-label","translation-help","transcript-label","transcript-help","captions-label","captions-help","soon","privacy"];
  keys.forEach((key, i) => { const el = document.querySelector("[data-vt-" + key + "]"); if (el) el.textContent = v[i]; });
}

function saveVoiceTranslationPreference(key, value) {
  voiceTranslationPrefs[key] = !!value;
  localStorage.setItem("ichu_pref_" + (key === "voiceTyping" ? "voice_typing" : key === "typingIndicator" ? "typing_indicator" : "translation"), String(!!value));
}

async function translateMessage(button) {
  const message = button.closest(".message");
  const content = message?.querySelector(".message-content");
  if (!content) return;
  const lang = ["ml","en","ar","hi","ur"].includes(appLanguage) ? appLanguage : "en";
  const label = (languageText[lang] || languageText.en).translate;
  let result = message.querySelector(".ichu-translation-result");
  if (result?.dataset.done === "true") {
    result.remove();
    button.textContent = label;
    return;
  }
  const original = content.textContent.trim();
  if (!original) return;
  if (!result) {
    result = document.createElement("div");
    result.className = "ichu-translation-result";
    content.after(result);
  }
  result.style.cssText = "display:block;margin-top:9px;padding:9px 11px;border:1px solid rgba(190,150,65,.35);border-left:3px solid #c79b3b;border-radius:8px;background:rgba(199,155,59,.08);white-space:pre-wrap;overflow-wrap:anywhere;font-size:.94em;line-height:1.5";
  result.textContent = lang === "ml" ? "പരിഭാഷപ്പെടുത്തുന്നു…" : "Translating…";
  button.disabled = true;

  const makeGoogleUrl = () => "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" + lang + "&dt=t&q=" + encodeURIComponent(original);
  const makeMemoryUrl = () => "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(original) + "&langpair=autodetect%7C" + lang;

  async function tryGoogle(signal) {
    const response = await fetch(makeGoogleUrl(), { signal, cache: "no-store" });
    if (!response.ok) throw new Error("Google translation HTTP " + response.status);
    const data = await response.json();
    const translated = Array.isArray(data?.[0]) ? data[0].map(part => part?.[0] || "").join("").trim() : "";
    if (!translated) throw new Error("Google returned no translated text");
    return translated;
  }

  async function tryMyMemory(signal) {
    const response = await fetch(makeMemoryUrl(), { signal, cache: "no-store" });
    if (!response.ok) throw new Error("MyMemory translation HTTP " + response.status);
    const data = await response.json();
    const translated = String(data?.responseData?.translatedText || "").trim();
    if (!translated || data?.responseStatus && Number(data.responseStatus) !== 200) {
      throw new Error("MyMemory returned no translated text");
    }
    return translated;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    let translated = "";
    let firstError = null;
    try {
      translated = await tryGoogle(controller.signal);
    } catch (error) {
      firstError = error;
      translated = await tryMyMemory(controller.signal);
    }
    if (!translated || translated.toLocaleLowerCase() === original.toLocaleLowerCase()) {
      result.textContent = lang === "ml"
        ? "ഈ സന്ദേശം തിരഞ്ഞെടുത്ത ഭാഷയിലായിരിക്കാം, അല്ലെങ്കിൽ വിവർത്തനം ലഭിച്ചില്ല."
        : "This message may already be in the selected language, or no translation was returned.";
      result.dataset.done = "false";
      button.textContent = label;
      return;
    }
    result.textContent = "✦ " + translated;
    result.dataset.done = "true";
    button.textContent = lang === "ml" ? "മൂല സന്ദേശം" : "Show original";
  } catch (error) {
    console.warn("ICHU CHAT translation failed:", error?.message || error);
    result.textContent = lang === "ml"
      ? "ഇപ്പോൾ പരിഭാഷ ലഭ്യമല്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക."
      : "Translation is unavailable right now. Check your internet connection and try again.";
    result.dataset.done = "false";
    button.textContent = label;
  } finally {
    clearTimeout(timer);
    button.disabled = false;
  }
}

function note(message) {
  // Never render a Promise object as the literal "[object Promise]" in the UI.
  if (message && typeof message.then === "function") {
    Promise.resolve(message).then(value => {
      if (value !== undefined && value !== null) note(value);
    }).catch(error => note(error?.message || "പ്രവർത്തനം പൂർത്തിയാക്കാനായില്ല."));
    return;
  }
  if (message && typeof message === "object") {
    message = message.message || message.error_description || "";
  }
  message = String(message ?? "");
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
  ["chats", "groups", "status", "calls", "profile", "live"].forEach(name =>
    visible(name + "Tab", name === tab)
  );
  document.querySelectorAll("[data-tab]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.tab === tab)
  );
}

/* ICHU MEET - hosted Jitsi trial integration. Existing 1:1 calls remain untouched. */
let ichuMeetApi = null;
let ichuMeetRoomName = "";
let ichuMeetRoomUrl = "";
const ichuMeetWords = {
  ml:{subtitle:"ഒന്നിലധികം ആളുകൾ പങ്കെടുക്കുന്ന വീഡിയോ മീറ്റിംഗ്",title:"പരിധികളില്ലാതെ കൂടിക്കാഴ്ച നടത്താം",help:"മീറ്റിംഗ് സൃഷ്ടിച്ച് ലിങ്ക് ഉപയോഗിച്ച് ആരെയും ക്ഷണിക്കാം.",create:"＋ ഉടൻ മീറ്റിംഗ് തുടങ്ങുക",joinLabel:"മീറ്റിംഗ് ലിങ്ക് അല്ലെങ്കിൽ റൂം കോഡ്",placeholder:"മീറ്റിംഗ് ലിങ്ക് പേസ്റ്റ് ചെയ്യുക അല്ലെങ്കിൽ കോഡ് നൽകുക",join:"മീറ്റിംഗിൽ ചേരുക",trial:"Jitsi-യുടെ പൊതുസേവനം ഉപയോഗിച്ചുള്ള സൗജന്യ പരീക്ഷണമാണ്. സ്ഥിരമായ പ്രൊഡക്ഷൻ സേവനമല്ല.",connecting:"മീറ്റിംഗുമായി ബന്ധിപ്പിക്കുന്നു…",copy:"ലിങ്ക് പകർത്തുക",share:"ക്ഷണിക്കുക",copied:"മീറ്റിംഗ് ലിങ്ക് പകർത്തി.",joined:"മീറ്റിംഗിൽ ചേർന്നു.",left:"മീറ്റിംഗ് അവസാനിച്ചു.",bad:"ശരിയായ മീറ്റിംഗ് ലിങ്കോ കോഡോ നൽകുക.",error:"മീറ്റിംഗ് തുറക്കാനായില്ല. നെറ്റ്‌വർക്ക് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക."},
  en:{subtitle:"Multi-participant video meetings",title:"Meet beyond limits",help:"Create a meeting and invite anyone with its link.",create:"＋ Create instant meeting",joinLabel:"Join with a meeting link or room code",placeholder:"Paste meeting link or enter room code",join:"Join meeting",trial:"Free trial connection via Jitsi public service. This is for testing, not a permanent production service.",connecting:"Connecting to meeting…",copy:"Copy link",share:"Share invite",copied:"Meeting link copied.",joined:"You joined the meeting.",left:"Meeting ended.",bad:"Enter a valid meeting link or room code.",error:"Could not open the meeting. Check your connection and try again."},
  ar:{subtitle:"اجتماعات فيديو متعددة المشاركين",title:"اجتمع بلا حدود",help:"أنشئ اجتماعاً وادعُ الآخرين عبر الرابط.",create:"＋ إنشاء اجتماع فوري",joinLabel:"انضم عبر رابط الاجتماع أو الرمز",placeholder:"الصق رابط الاجتماع أو أدخل الرمز",join:"انضم إلى الاجتماع",trial:"تجربة مجانية عبر خدمة Jitsi العامة. للاختبار فقط وليست خدمة إنتاج دائمة.",connecting:"جارٍ الاتصال بالاجتماع…",copy:"نسخ الرابط",share:"مشاركة الدعوة",copied:"تم نسخ رابط الاجتماع.",joined:"انضممت إلى الاجتماع.",left:"انتهى الاجتماع.",bad:"أدخل رابطاً أو رمز اجتماع صحيحاً.",error:"تعذر فتح الاجتماع. تحقق من الاتصال وحاول مجدداً."},
  hi:{subtitle:"कई प्रतिभागियों वाली वीडियो मीटिंग",title:"बिना सीमाओं के मिलें",help:"मीटिंग बनाएँ और लिंक से किसी को भी आमंत्रित करें।",create:"＋ तुरंत मीटिंग बनाएँ",joinLabel:"मीटिंग लिंक या रूम कोड से जुड़ें",placeholder:"मीटिंग लिंक पेस्ट करें या कोड डालें",join:"मीटिंग में शामिल हों",trial:"Jitsi सार्वजनिक सेवा के साथ निःशुल्क परीक्षण। केवल परीक्षण के लिए, स्थायी सेवा नहीं।",connecting:"मीटिंग से जुड़ रहा है…",copy:"लिंक कॉपी करें",share:"निमंत्रण साझा करें",copied:"मीटिंग लिंक कॉपी हो गया।",joined:"आप मीटिंग में शामिल हो गए।",left:"मीटिंग समाप्त हुई।",bad:"सही मीटिंग लिंक या कोड दर्ज करें।",error:"मीटिंग नहीं खुली। कनेक्शन जाँचें और फिर प्रयास करें।"},
  ur:{subtitle:"متعدد شرکاء کی ویڈیو میٹنگ",title:"بلا حدود ملاقات کریں",help:"میٹنگ بنائیں اور لنک کے ذریعے کسی کو بھی مدعو کریں۔",create:"＋ فوری میٹنگ بنائیں",joinLabel:"میٹنگ لنک یا روم کوڈ سے شامل ہوں",placeholder:"میٹنگ لنک پیسٹ کریں یا کوڈ درج کریں",join:"میٹنگ میں شامل ہوں",trial:"Jitsi عوامی سروس کے ذریعے مفت آزمائش۔ صرف ٹیسٹ کے لیے، مستقل سروس نہیں۔",connecting:"میٹنگ سے رابطہ ہو رہا ہے…",copy:"لنک کاپی کریں",share:"دعوت شیئر کریں",copied:"میٹنگ لنک کاپی ہوگیا۔",joined:"آپ میٹنگ میں شامل ہوگئے۔",left:"میٹنگ ختم ہوگئی۔",bad:"درست میٹنگ لنک یا کوڈ درج کریں۔",error:"میٹنگ نہیں کھل سکی۔ کنکشن چیک کرکے دوبارہ کوشش کریں۔"}
};
function renderIchuMeetLanguage(){
  const w=ichuMeetWords[appLanguage]||ichuMeetWords.en;
  const set=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
  set("ichuMeetSubtitle",w.subtitle);set("ichuMeetTitle",w.title);set("ichuMeetHelp",w.help);
  set("ichuMeetCreateBtn",w.create);set("ichuMeetJoinLabel",w.joinLabel);set("ichuMeetJoinBtn",w.join);
  set("ichuMeetTrialNote",w.trial);set("ichuMeetRoomStatus",w.connecting);
  set("ichuMeetCopyBtn",w.copy);set("ichuMeetShareBtn",w.share);
  if($("ichuMeetRoomInput"))$("ichuMeetRoomInput").placeholder=w.placeholder;
  const screen=$("ichuMeetScreen");if(screen)screen.dir=appLanguage==="ar"||appLanguage==="ur"?"rtl":"ltr";
}
function openIchuMeetPage(){
  if(!me)return note("ICHU MEET ഉപയോഗിക്കാൻ ആദ്യം ലോഗിൻ ചെയ്യുക.");
  visible("homeScreen",false);visible("settingsScreen",false);visible("communityScreen",false);
  visible("chatScreen",false);visible("bottomNav",false);visible("ichuMeetScreen",true);
  visible("ichuMeetLobby",true);visible("ichuMeetRoomPanel",false);renderIchuMeetLanguage();
}
function closeIchuMeetPage(){
  if(ichuMeetApi){try{ichuMeetApi.dispose();}catch(error){console.warn("ICHU MEET dispose:",error);}ichuMeetApi=null;}
  const frame=$("ichuMeetFrame");if(frame)frame.replaceChildren();
  visible("ichuMeetScreen",false);visible("ichuMeetRoomPanel",false);visible("ichuMeetLobby",true);
  visible("homeScreen",true);visible("bottomNav",true);ichuMeetRoomName="";ichuMeetRoomUrl="";
}
function loadIchuJitsiApi(){
  if(window.JitsiMeetExternalAPI)return Promise.resolve();
  if(window.__ichuJitsiApiPromise)return window.__ichuJitsiApiPromise;
  window.__ichuJitsiApiPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");script.src="https://meet.jit.si/external_api.js";script.async=true;
    script.onload=()=>window.JitsiMeetExternalAPI?resolve():reject(new Error("Jitsi API unavailable"));
    script.onerror=()=>reject(new Error("Jitsi API download failed"));
    document.head.appendChild(script);
  }).catch(error=>{window.__ichuJitsiApiPromise=null;throw error;});
  return window.__ichuJitsiApiPromise;
}
function normalizeIchuMeetRoom(value){
  let room=String(value||"").trim();
  if(/^https?:\/\//i.test(room)){
    try{const url=new URL(room);if(url.hostname!=="meet.jit.si")return "";room=decodeURIComponent(url.pathname.split("/").filter(Boolean)[0]||"");}catch(_){return "";}
  }
  return /^[A-Za-z0-9_-]{6,80}$/.test(room)?room:"";
}
async function startIchuMeeting(roomName){
  if(!me)return note("ICHU MEET ഉപയോഗിക്കാൻ ആദ്യം ലോഗിൻ ചെയ്യുക.");
  const room=normalizeIchuMeetRoom(roomName);if(!room)return note((ichuMeetWords[appLanguage]||ichuMeetWords.en).bad);
  ichuMeetRoomName=room;ichuMeetRoomUrl="https://meet.jit.si/"+encodeURIComponent(room);
  visible("ichuMeetLobby",false);visible("ichuMeetRoomPanel",true);
  const status=$("ichuMeetRoomStatus");if(status)status.textContent=(ichuMeetWords[appLanguage]||ichuMeetWords.en).connecting;
  const frame=$("ichuMeetFrame");if(frame)frame.replaceChildren();
  try{
    await loadIchuJitsiApi();
    const lang=({ml:"ml",en:"en",ar:"ar",hi:"hi",ur:"ur"})[appLanguage]||"en";
    ichuMeetApi=new window.JitsiMeetExternalAPI("meet.jit.si",{
      roomName:room,parentNode:frame,width:"100%",height:"100%",lang,
      userInfo:{displayName:me.full_name||me.phone||"ICHU CHAT member"},
      configOverwrite:{startWithAudioMuted:true,startWithVideoMuted:true,prejoinPageEnabled:true,disableDeepLinking:true},
      interfaceConfigOverwrite:{TILE_VIEW_MAX_COLUMNS:4,SHOW_JITSI_WATERMARK:true,SHOW_WATERMARK_FOR_GUESTS:true}
    });
    ichuMeetApi.addEventListener("videoConferenceJoined",()=>{
      if(status)status.textContent=(ichuMeetWords[appLanguage]||ichuMeetWords.en).joined;
    });
    ichuMeetApi.addEventListener("readyToClose",()=>{
      const w=ichuMeetWords[appLanguage]||ichuMeetWords.en;
      if(status)status.textContent=w.left;
      if(ichuMeetApi){try{ichuMeetApi.dispose();}catch(_){}ichuMeetApi=null;}
      if(frame)frame.replaceChildren();
      visible("ichuMeetRoomPanel",false);visible("ichuMeetLobby",true);
    });
  }catch(error){
    console.error("ICHU MEET launch:",error);
    if(status)status.textContent=(ichuMeetWords[appLanguage]||ichuMeetWords.en).error;
    visible("ichuMeetRoomPanel",false);visible("ichuMeetLobby",true);
    note((ichuMeetWords[appLanguage]||ichuMeetWords.en).error);
  }
}
function createIchuMeeting(){
  const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
  const suffix=Array.from(bytes,b=>b.toString(36).padStart(2,"0")).join("").slice(0,22).toUpperCase();
  startIchuMeeting("ICHU-MEET-"+suffix);
}
function joinIchuMeetingFromInput(){
  const room=normalizeIchuMeetRoom($("ichuMeetRoomInput")?.value);
  if(!room)return note((ichuMeetWords[appLanguage]||ichuMeetWords.en).bad);
  startIchuMeeting(room);
}
async function copyIchuMeetingInvite(){
  if(!ichuMeetRoomUrl)return;
  try{await navigator.clipboard.writeText(ichuMeetRoomUrl);}
  catch(_){const field=document.createElement("textarea");field.value=ichuMeetRoomUrl;document.body.appendChild(field);field.select();document.execCommand("copy");field.remove();}
  note((ichuMeetWords[appLanguage]||ichuMeetWords.en).copied);
}
async function shareIchuMeetingInvite(){
  if(!ichuMeetRoomUrl)return;
  const payload={title:"ICHU MEET",text:"Join my ICHU MEET video meeting",url:ichuMeetRoomUrl};
  try{if(navigator.share)await navigator.share(payload);else await copyIchuMeetingInvite();}
  catch(error){if(error?.name!=="AbortError")await copyIchuMeetingInvite();}
}

/* PWA notification clicks are routed into the same safe chat-opening handler as APK notifications. */
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.type === "ICHU_NOTIFICATION_CLICK" && event.data.payload) {
      window.ichuHandleNativeNotification?.(event.data.payload);
    }
  });
}

let pendingNativeNotification = null;
let handlingNativeNotification = false;

window.ichuHandleNativeNotification = async function(payload) {
  if (!payload || typeof payload !== "object") return;
  pendingNativeNotification = payload;
  if (me) await processNativeNotification();
};

async function processNativeNotification() {
  if (!me || !pendingNativeNotification || handlingNativeNotification) return;
  handlingNativeNotification = true;
  const payload = pendingNativeNotification;
  pendingNativeNotification = null;
  try {
    if (payload.call_id || payload.type === "call" || payload.signal_type === "offer") {
      showTab("calls");
      const { data: offer, error } = await db.from("call_signals")
        .select("*")
        .eq("receiver_id", me.id)
        .eq("call_id", payload.call_id || "")
        .eq("signal_type", "offer")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (offer) await handleCallSignal(offer);
      else note("ഈ കോൾ ഇനി ലഭ്യമല്ല. പുതിയ അറിയിപ്പുകൾ പരിശോധിക്കുക.");
      return;
    }

    let chatId = payload.chat_id || "";
    if (!chatId && payload.message_id) {
      const { data: message, error } = await db.from("messages")
        .select("chat_id").eq("id", payload.message_id).maybeSingle();
      if (error) throw error;
      chatId = message?.chat_id || "";
    }
    if (chatId) {
      const { data: chat, error } = await db.from("chats")
        .select("chat_type,title").eq("id", chatId).maybeSingle();
      if (error) throw error;
      if (!chat) return note("ഈ ചാറ്റ് ലഭ്യമല്ല അല്ലെങ്കിൽ നിങ്ങൾക്ക് പ്രവേശനമില്ല.");
      let title = chat.title || (chat.chat_type === "group" ? t("groupChat") : "Chat");
      if (chat.chat_type === "private") {
        const { data: members, error: memberError } = await db.from("chat_members")
          .select("user_id").eq("chat_id", chatId);
        if (memberError) throw memberError;
        const peerId = (members || []).find(member => member.user_id !== me.id)?.user_id;
        if (peerId) {
          const { data: profile } = await db.from("profiles")
            .select("full_name").eq("id", peerId).maybeSingle();
          title = profile?.full_name || title;
        }
      }
      await openChat(chatId, title, chat.chat_type || "private");
      return;
    }

    if (payload.status_id) {
      showTab("status");
      return;
    }
    note("ICHU CHAT തുറന്നു. ബന്ധപ്പെട്ട ഉള്ളടക്കം കണ്ടെത്താനായില്ല.");
  } catch (error) {
    console.warn("Native notification navigation:", error?.message || error);
    note("അറിയിപ്പിൽ നിന്നുള്ള ഉള്ളടക്കം തുറക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.");
  } finally {
    handlingNativeNotification = false;
    if (pendingNativeNotification && me) {
      await processNativeNotification();
    }
  }
}

async function refreshHome() {
  await Promise.all([loadChats(), loadGroups(), loadStatuses(), loadProfile()]);
}

window.ichuOnNativeFcmToken = async function(token) {
  try {
    if (!me || !token) return;
    const { error } = await db.from("push_subscriptions").upsert({
      user_id: me.id,
      fcm_token: token,
      device_name: "ICHU CHAT Android APK",
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id,fcm_token" });
    if (error) throw error;
    const status = $("pushStatus");
    if (status) status.textContent = "✅ Android ഫോണിന്റെ Push Notification രജിസ്റ്റർ ചെയ്തു.";
  } catch (error) {
    console.warn("Native FCM registration:", error.message);
    const status = $("pushStatus");
    if (status) status.textContent = "Android അറിയിപ്പ് രജിസ്ട്രേഷൻ പരാജയപ്പെട്ടു: " + error.message;
  }
};


/* Incoming shares from Android's system share sheet (PWA Web Share Target). */
let pendingIncomingShare = null;
async function openIncomingSharePicker(payload) {
  if (!me) { pendingIncomingShare = payload; return note("പങ്കിട്ട ഉള്ളടക്കം ലഭിച്ചു. ലോഗിൻ ചെയ്ത ശേഷം ചാറ്റ് തിരഞ്ഞെടുക്കുക."); }
  pendingIncomingShare = payload;
  const list = $("forwardChatList");
  if (!list) return note("ചാറ്റ് തിരഞ്ഞെടുക്കാനുള്ള പട്ടിക ലഭ്യമല്ല.");
  list.innerHTML = "<p>ഷെയർ ചെയ്യാനുള്ള ചാറ്റുകൾ കണ്ടെത്തുന്നു…</p>";
  visible("forwardPicker", true);
  const { data: memberships, error } = await db.from("chat_members").select("chat_id").eq("user_id", me.id);
  if (error) { list.innerHTML = ""; return note(error.message); }
  const ids = [...new Set((memberships || []).map(row => row.chat_id))];
  if (!ids.length) { list.innerHTML = "<p>ആദ്യം ഒരു ചാറ്റ് തുടങ്ങുക.</p>"; return; }
  const { data: chats, error: chatError } = await db.from("chats").select("id,chat_type,title").in("id", ids);
  if (chatError) { list.innerHTML = ""; return note(chatError.message); }
  const { data: members } = await db.from("chat_members").select("chat_id,user_id").in("chat_id", ids);
  const otherIds = [...new Set((members || []).filter(row => row.user_id !== me.id).map(row => row.user_id))];
  const { data: profiles } = otherIds.length ? await db.from("profiles").select("id,full_name").in("id", otherIds) : {data:[]};
  const names = Object.fromEntries((profiles || []).map(p => [p.id,p.full_name]));
  list.innerHTML = (chats || []).map(chat => {
    let label = chat.title || (chat.chat_type === "public" ? "ICHU COMMUNITY" : "Private Chat");
    if (chat.chat_type === "private") {
      const peer = (members || []).find(row => row.chat_id === chat.id && row.user_id !== me.id);
      label = names[peer?.user_id] || label;
    }
    return '<button type="button" class="forward-chat-option" data-share-target-chat="' + esc(chat.id) + '">' + esc(label) + '</button>';
  }).join("") || "<p>ചാറ്റുകളില്ല.</p>";
}
async function sendIncomingShareToChat(chatId) {
  const payload = pendingIncomingShare;
  if (!payload || !chatId) return;
  pendingIncomingShare = null;
  const chat = await db.from("chats").select("id,chat_type,title").eq("id",chatId).maybeSingle();
  if (chat.error || !chat.data) { pendingIncomingShare = payload; return note("ചാറ്റ് തുറക്കാനായില്ല."); }
  await openChat(chatId, chat.data.title || (chat.data.chat_type === "public" ? "ICHU COMMUNITY" : "Chat"), chat.data.chat_type);
  visible("forwardPicker", false);
  const combinedText = [payload.text, payload.url].filter(Boolean).join("\n").trim();
  if (combinedText) {
    const input = $("messageInput");
    if (input) {
      input.value = combinedText;
      await sendMessage({ preventDefault(){} });
    }
  }
  const files = Array.from(payload.files || []);
  for (const file of files) {
    if (file.size > MAX_CHAT_FILE_BYTES) { note(file.name + " · 20 MB-ൽ കൂടുതലാണ്."); continue; }
    await uploadChatAttachment(file);
  }
  if (!combinedText && !files.length && payload.title) note("ഷെയർ ചെയ്ത ഉള്ളടക്കം ശൂന്യമാണ്.");
}
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.type === "ICHU_INCOMING_SHARE") openIncomingSharePicker(event.data).catch(error => {
      console.warn("Incoming share handling failed:", error);
      note("മറ്റൊരു ആപ്പിൽ നിന്നുള്ള ഷെയർ സ്വീകരിക്കാനായില്ല.");
    });
  });
}

// Native Android APK share receiver. Android passes content URIs as bounded base64 data;
// convert them to real File objects so the same in-app share picker handles PWA and APK.
window.ichuHandleNativeShare = payload => {
  try {
    const files = (payload?.files || []).map(item => {
      const binary = atob(String(item.data || ""));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new File([bytes], String(item.name || "shared-file"), {
        type: String(item.type || "application/octet-stream")
      });
    });
    openIncomingSharePicker({
      type: "ICHU_INCOMING_SHARE",
      title: String(payload?.title || ""),
      text: String(payload?.text || ""),
      url: String(payload?.url || ""),
      files
    }).catch(error => {
      console.warn("Native Android share handling failed:", error);
      note("മറ്റൊരു ആപ്പിൽ നിന്നുള്ള ഷെയർ സ്വീകരിക്കാനായില്ല.");
    });
  } catch (error) {
    console.warn("Native Android share conversion failed:", error);
    note("ഷെയർ ചെയ്ത ഫയൽ തുറക്കാനായില്ല.");
  }
};


async function openSharedProfileFromUrl() {
  if (!me || typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const profileId = params.get("ichu_profile");
  if (!profileId || !/^[0-9a-f-]{36}$/i.test(profileId)) return;
  params.delete("ichu_profile");
  const query = params.toString();
  const cleanUrl = window.location.pathname + (query ? "?" + query : "") + window.location.hash;
  window.history.replaceState({}, "", cleanUrl);
  if (profileId === me.id) {
    note(t("profileOwnLink"));
    return;
  }
  await openMemberProfile(profileId);
}

async function showApp() {
  visible("authScreen", !me);
  visible("installAppCard", !me);
  visible("mainScreen", !!me);
  visible("chatScreen", false);
  visible("settingsScreen", false);
  visible("communityScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);

  if (me) {
    if (window.AndroidPush?.requestToken) window.AndroidPush.requestToken();
    applyLanguage();
    await loadPrivacySettings();
    if ($("welcomeName")) $("welcomeName").textContent =
      t("hello") + ", " + (me.full_name || me.phone || "ICHU");
    showTab("chats");
    await startPresence();
    await startCallSignals();
    await refreshHome();
    // Also resume queued offline messages when an existing session is restored on app launch.
    ichuFlushOfflineQueue();
    if (pendingIncomingShare) {
      const payload = pendingIncomingShare;
      pendingIncomingShare = null;
      await openIncomingSharePicker(payload);
    }
    if (pendingNativeNotification) await processNativeNotification();
    await openSharedProfileFromUrl();
  }
}

/* REGISTER */

function cancelRegistration() {
  registering = false;
  visible("registerFields", false);
  visible("loginBtn", true);
  visible("cancelRegisterBtn", false);
  if ($("fullName")) $("fullName").value = "";
  if ($("registerBtn")) $("registerBtn").textContent = t("createAccount");
  if ($("authMessage")) $("authMessage").textContent = "";
}

async function register() {
  if (!registering) {
    registering = true;
    visible("registerFields", true);
    visible("loginBtn", false);
    visible("cancelRegisterBtn", true);
    if ($("registerBtn")) $("registerBtn").textContent = "അക്കൗണ്ട് സൃഷ്ടിക്കുക";
    note("പേര്, ഫോൺ നമ്പർ, പാസ്‌വേഡ് നൽകി അക്കൗണ്ട് സൃഷ്ടിക്കുക.");
    $("fullName")?.focus();
    return;
  }

  const name = $("fullName")?.value.trim();
  const phone = phoneDigits($("phone")?.value);
  const password = $("password")?.value;

  if (!name || phone.length < 8 || !password || password.length < 6)
    return note(t("passwordHint"));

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
  await syncPushButtonState();
}

/* LOGIN */

// Keep the latest values typed into the login fields. This also protects
// against mobile browsers that briefly clear an input during button activation.
const loginDraft = { phone: "", password: "" };

async function login() {
  const button = $("loginBtn");
  if (button?.disabled) return;

  const phone = phoneDigits($("phone")?.value || loginDraft.phone);
  const password = $("password")?.value || loginDraft.password;

  if (phone.length < 8 || !password) {
    return note("ലോഗിൻ വിവരങ്ങൾ ലഭിച്ചില്ല. നമ്പറും പാസ്‌വേഡും വീണ്ടും ടൈപ്പ് ചെയ്ത് ശ്രമിക്കുക.");
  }

  if (button) {
    button.disabled = true;
    button.textContent = t("loading");
  }

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: loginEmail(phone), password
    });

    if (error) throw error;
    if (!data?.user) throw new Error("Login succeeded but no user profile was returned.");

    // Complete the signed-in state first. Profile syncing must not block login.
    const { data: profile, error: profileReadError } = await db.from("profiles")
      .select("*").eq("id", data.user.id).maybeSingle();

    const savedName = profile?.full_name ||
      data.user.user_metadata?.full_name || phone;

    me = {
      ...data.user,
      phone,
      full_name: savedName
    };

    let profileSyncError = profileReadError || null;
    if (!profileSyncError) {
      const { error: saveError } = await db.from("profiles").upsert({
        id: data.user.id,
        full_name: savedName,
        phone,
        username: profile?.username || ("user" + phone)
      });
      profileSyncError = saveError || null;
    }

    await showApp();
    await syncPushButtonState();
    ichuFlushOfflineQueue();

    if (profileSyncError) {
      console.warn("ICHU CHAT profile sync:", profileSyncError.message);
      note("Login successful. Profile sync needs attention: " + profileSyncError.message);
    }
  } catch (e) {
    note(e?.message || "Login failed. Please try again.");
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = t("login");
    }
  }
}

/* LOGOUT */



async function logout() {
  chatOpenToken++;
  await updateLastSeen();
  if (lastSeenTimer) clearInterval(lastSeenTimer);
  lastSeenTimer = null;
  if (realtime) await db.removeChannel(realtime);
  realtime = null;
  if (onlineChannel) await db.removeChannel(onlineChannel);
  onlineChannel = null;
  if (callSignalsChannel) await db.removeChannel(callSignalsChannel);
  callSignalsChannel = null;
  if (currentCall) closeCallMedia();
  onlineUserIds = new Set();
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
    .select("*").eq("chat_type", "community").limit(1).maybeSingle();
  if (error) throw error;
  if (data) return data;

  const { data: created, error: createError } = await db.from("chats")
    .insert({
      chat_type: "community",
      title: "ICHU COMMUNITY",
      created_by: me.id
    }).select().single();
  if (createError) throw createError;

  const { error: settingsError } = await db.from("community_settings").insert({
    chat_id: created.id,
    description: "A global multilingual community for ICHU CHAT members.",
    country_code: "GLOBAL",
    country_name: "Global",
    language_code: "multi",
    language_name: "Multiple languages",
    topic: "general",
    visibility: "public",
    join_mode: "open",
    posting_mode: "members"
  });
  if (settingsError) {
    await db.from("chats").delete().eq("id", created.id);
    throw settingsError;
  }
  return created;
}

async function loadCommunityPreferences() {
  if (!me) return;
  const { data, error } = await db.from("community_member_preferences")
    .select("*").eq("user_id", me.id).maybeSingle();
  if (error) throw error;
  const fields = {
    communityCountry: data?.country_name || "",
    communityLanguage: data?.language_name || "",
    communityState: data?.state_name || "",
    communityDistrict: data?.district_name || "",
    communityCity: data?.city_name || "",
    communityFeed: data?.preferred_feed || "all"
  };
  Object.entries(fields).forEach(([id, value]) => { if ($(id)) $(id).value = value; });
  if ($("communityShowLocation")) $("communityShowLocation").checked = !!data?.show_location;
}

async function saveCommunityPreferences() {
  if (!me) throw new Error("Please log in first.");
  const value = id => ($(id)?.value || "").trim().slice(0, 100) || null;
  const payload = {
    user_id: me.id,
    country_name: value("communityCountry"),
    language_name: value("communityLanguage"),
    state_name: value("communityState"),
    district_name: value("communityDistrict"),
    city_name: value("communityCity"),
    preferred_feed: $("communityFeed")?.value || "all",
    show_location: !!$("communityShowLocation")?.checked,
    updated_at: new Date().toISOString()
  };
  const { error } = await db.from("community_member_preferences").upsert(payload, { onConflict: "user_id" });
  if (error) throw error;
  return payload;
}

async function openMemberPrivateChat(member) {
  if (!me || !member?.id || member.id === me.id) return;
  const { data: mine, error: mineError } = await db.from("chat_members")
    .select("chat_id").eq("user_id", me.id);
  if (mineError) return note(mineError.message);
  const ids = [...new Set((mine || []).map(row => row.chat_id))];
  if (ids.length) {
    const { data: chats, error: chatsError } = await db.from("chats")
      .select("id,title").in("id", ids).eq("chat_type", "private");
    if (chatsError) return note(chatsError.message);
    for (const chat of chats || []) {
      const { data: peer, error } = await db.from("chat_members")
        .select("user_id").eq("chat_id", chat.id).eq("user_id", member.id).maybeSingle();
      if (error) return note(error.message);
      if (peer) {
        closeCommunityPage();
        return openChat(chat.id, chat.title || member.full_name || "ICHU CHAT", "private");
      }
    }
  }
  const title = String(member.full_name || member.username || "ICHU CHAT").slice(0, 80);
  const { data: chat, error: createError } = await db.from("chats")
    .insert({ chat_type: "private", title, created_by: me.id }).select().single();
  if (createError) return note(createError.message);
  const { error: addError } = await db.from("chat_members").insert([
    { chat_id: chat.id, user_id: me.id }, { chat_id: chat.id, user_id: member.id }
  ]);
  if (addError) {
    await db.from("chats").delete().eq("id", chat.id);
    return note(addError.message);
  }
  closeCommunityPage();
  await loadChats();
  await openChat(chat.id, title, "private");
}

async function findCommunityMembers() {
  const box = $("communityMembersList");
  if (!me || !box) return;
  box.innerHTML = '<p class="community-connect-loading">' + esc(t("connectLoading")) + '</p>';
  try {
    const community = await getCommunityChat();
    const { data: mine, error: membershipError } = await db.from("chat_members")
      .select("user_id").eq("chat_id", community.id).eq("user_id", me.id).maybeSingle();
    if (membershipError) throw membershipError;
    if (!mine) {
      box.innerHTML = '<p class="community-connect-empty">' + esc(t("connectJoinFirst")) + '</p>';
      return;
    }
    // Only show people who have actually joined ICHU COMMUNITY and
    // explicitly opted in to sharing their location. A saved preference alone
    // must never make a non-member discoverable in the community directory.
    const { data: communityMembers, error: membersError } = await db.from("chat_members")
      .select("user_id").eq("chat_id", community.id);
    if (membersError) throw membersError;
    const memberIds = [...new Set((communityMembers || []).map(row => row.user_id).filter(Boolean))]
      .filter(userId => userId !== me.id);
    if (!memberIds.length) {
      box.innerHTML = '<p class="community-connect-empty">' + esc(t("connectNoMembers")) + '</p>';
      return;
    }
    const { data: prefs, error } = await db.from("community_member_preferences")
      .select("user_id,country_name,language_name,state_name,district_name,city_name")
      .eq("show_location", true).in("user_id", memberIds).limit(500);
    if (error) throw error;
    const norm = value => String(value || "").trim().toLocaleLowerCase();
    const country = norm($("connectCountryFilter")?.value);
    const language = norm($("connectLanguageFilter")?.value);
    const place = norm($("connectPlaceFilter")?.value);
    const filtered = (prefs || []).filter(row => {
      const places = [row.state_name, row.district_name, row.city_name].map(norm).join(" ");
      return (!country || norm(row.country_name).includes(country)) &&
        (!language || norm(row.language_name).includes(language)) &&
        (!place || places.includes(place));
    }).slice(0, 80);
    if (!filtered.length) {
      box.innerHTML = '<p class="community-connect-empty">' + esc(t("connectNoMembers")) + '</p>';
      return;
    }
    const ids = filtered.map(row => row.user_id);
    const { data: profiles, error: profileError } = await db.from("profiles")
      .select("id,username,full_name,avatar_url").in("id", ids);
    if (profileError) throw profileError;
    const byId = Object.fromEntries((profiles || []).map(profile => [profile.id, profile]));
    box.innerHTML = filtered.map(row => {
      const profile = byId[row.user_id];
      if (!profile) return "";
      const name = profile.full_name || profile.username || "ICHU CHAT member";
      const placeText = [row.city_name, row.district_name, row.state_name, row.country_name].filter(Boolean).join(", ");
      const meta = [row.language_name, placeText].filter(Boolean).join(" · ");
      return '<article class="community-member-card">' +
        avatarMarkup(profile.avatar_url, name, "community-member-avatar") +
        '<div class="community-member-copy"><b>' + esc(name) + '</b><small>' + esc(meta || t("connectMember")) + '</small></div>' +
        '<button type="button" class="community-member-chat" data-connect-member="' + esc(profile.id) + '">' + esc(t("connectChat")) + '</button>' +
        '</article>';
    }).join("") || '<p class="community-connect-empty">' + esc(t("connectNoMembers")) + '</p>';
    box.querySelectorAll("[data-connect-member]").forEach(button => {
      button.addEventListener("click", () => {
        const member = byId[button.dataset.connectMember];
        if (member) openMemberPrivateChat(member);
      });
    });
  } catch (error) {
    console.error("ICHU CONNECT search:", error);
    box.innerHTML = '<p class="community-connect-empty">' + esc(t("connectError")) + '</p>';
    note("ICHU CONNECT: " + (error.message || "വീണ്ടും ശ്രമിക്കുക"));
  }
}

async function openCommunityPage() {
  visible("homeScreen", false);
  visible("settingsScreen", false);
  visible("communityScreen", true);
  visible("bottomNav", false);

  const button = $("joinCommunityBtn");
  if (!button || !me) return;
  button.disabled = true;
  button.textContent = t("checking");
  try {
    await loadCommunityPreferences();
    const community = await getCommunityChat();
    const { data: membership, error } = await db.from("chat_members")
      .select("user_id").eq("chat_id", community.id)
      .eq("user_id", me.id).maybeSingle();
    if (error) throw error;
    button.textContent = membership ? t("openCommunity") : t("joinCommunity");
  } catch (e) {
    button.textContent = t("joinCommunity");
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
    await saveCommunityPreferences();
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
  if (!confirm(t("leaveConfirm"))) return;
  const communityId = activeChat;
  const { error } = await db.from("chat_members")
    .delete().eq("chat_id", communityId).eq("user_id", me.id);
  if (error) return note("Community വിടാനായില്ല: " + error.message);

  if (realtime) await db.removeChannel(realtime);
  realtime = null;
  activeChat = null;
  activeChatType = null;
  activeChatPeerProfile = null;
  visible("chatScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);
  await refreshHome();
  note(t("leftCommunity"));
}

/* OPEN CHAT */

async function openChat(id, title, type) {
  if (!me || !id) return;
  const openToken = ++chatOpenToken;
  activeChat = id;
  activeChatType = type;
  activeChatPeerProfile = null;
  activeChatCanModerate = false;

  // Force the chat layer and composer visible on mobile browsers/WebViews.
  // Do not depend on inherited layout rules or a delayed stylesheet repaint.
  visible("mainScreen", true);
  visible("homeScreen", false);
  visible("bottomNav", false);
  visible("chatScreen", true);
  visible("groupInfoPanel", false);
  const chatLayer = $("chatScreen");
  if (chatLayer) {
    chatLayer.classList.remove("hidden");
    chatLayer.style.setProperty("display", "flex", "important");
    chatLayer.style.setProperty("position", "fixed", "important");
    chatLayer.style.setProperty("inset", "0", "important");
    chatLayer.style.setProperty("z-index", "9999", "important");
    chatLayer.style.setProperty("width", "100%", "important");
    chatLayer.style.setProperty("height", "100dvh", "important");
    chatLayer.style.setProperty("flex-direction", "column", "important");
    chatLayer.style.setProperty("visibility", "visible", "important");
    chatLayer.style.setProperty("opacity", "1", "important");
  }
  const messageList = $("messages");
  if (messageList) {
    messageList.style.setProperty("display", "flex", "important");
    messageList.style.setProperty("flex", "1 1 auto", "important");
    messageList.style.setProperty("min-height", "0", "important");
    messageList.style.setProperty("overflow-y", "auto", "important");
  }
  visible("communityAudienceControls", type === "public");
  if ($("communityAudienceType")) $("communityAudienceType").value = "all";
  if ($("communityAudienceValue")) { $("communityAudienceValue").value = ""; visible("communityAudienceValue", false); }
  const composer = $("messageForm");
  if (composer) {
    composer.style.setProperty("display", "flex", "important");
    composer.style.setProperty("flex", "0 0 auto", "important");
    composer.style.setProperty("visibility", "visible", "important");
    composer.style.setProperty("opacity", "1", "important");
    composer.style.setProperty("z-index", "10000", "important");
  }

  if ($("chatTitle")) $("chatTitle").textContent = title || "Chat";
  if ($("chatSubtitle")) $("chatSubtitle").textContent =
    type === "public" ? t("publicCommunity") :
    type === "group" ? t("groupChat") : t("privateChatSubtitle");
  ["voiceCallBtn","videoCallBtn"].forEach(buttonId => {
    if ($(buttonId)) $(buttonId).classList.toggle("hidden", type !== "private");
  });

  const avatar = $("chatHeaderAvatar");
  if (avatar) {
    avatar.textContent = type === "group" || type === "public" ? "👥" : "I";
    avatar.removeAttribute("data-view-photo");
  }

  // Load the header avatar in the background; it must not delay opening the chat.
  loadChatHeaderAvatar(id, type).catch(error => {
    console.warn("Chat header profile:", error?.message || error);
  });

  // Remove the previous channel without waiting for network teardown.
  const previousChannel = realtime;
  realtime = null;
  if (previousChannel) {
    db.removeChannel(previousChannel).catch(error => {
      console.warn("Previous chat channel:", error?.message || error);
    });
  }

  realtime = db.channel("chat-" + id)
    .on("broadcast", { event: "typing" }, event => {
      const payload = event?.payload || {};
      if (!me || payload.user_id === me.id || activeChat !== id || !voiceTranslationPrefs.typingIndicator) return;
      if ($("chatSubtitle")) $("chatSubtitle").textContent = payload.is_typing
        ? (appLanguage === "ml" ? "എഴുതിക്കൊണ്ടിരിക്കുന്നു…" : "typing…")
        : (activeChatType === "private" ? " " : t("groupChat"));
      if (!payload.is_typing && activeChatType === "private") {
        loadChatHeaderAvatar(id, "private").catch(error =>
          console.warn("Chat header refresh:", error?.message || error)
        );
      }
    })
    .on("postgres_changes", {
      event: "*", schema: "public", table: "messages",
      filter: "chat_id=eq." + id
    }, () => {
      if (activeChat === id) loadMessages().catch(error => console.error("Realtime messages:", error));
    })
    .on("postgres_changes", {
      event: "*", schema: "public", table: "message_receipts"
    }, () => {
      if (activeChat === id) loadMessages().catch(error => console.error("Realtime receipts:", error));
    })
    .subscribe();

  if (type === "public") {
    try {
      const { data: community } = await db.from("chats").select("created_by").eq("id", id).maybeSingle();
      activeChatCanModerate = community?.created_by === me.id;
      if (!activeChatCanModerate) {
        const { data: moderator } = await db.from("community_moderators").select("user_id").eq("chat_id", id).eq("user_id", me.id).maybeSingle();
        activeChatCanModerate = !!moderator;
      }
    } catch (error) { console.warn("Community moderation role:", error?.message || error); }
  }

  // Message loading continues after the input box is already visible.
  loadMessages().catch(error => {
    console.error("Open chat messages:", error);
    if (activeChat === id && openToken === chatOpenToken) {
      note("സന്ദേശങ്ങൾ ലോഡ് ചെയ്യാനായില്ല: " + (error?.message || "Unknown error"));
    }
  });
}

/* MESSAGES */

function linkifyMessageText(value) {
  const raw = String(value ?? "");
  // Recognize full URLs, www links and ordinary domains such as example.com.
  const pattern = /https?:\/\/[^\s<]+|www\.[^\s<]+|[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:\:\d+)?(?:\/[^\s<]*)?/gi;
  const safeText = text => esc(text).replace(/\n/g, "<br>");
  let output = "";
  let lastIndex = 0;
  for (const match of raw.matchAll(pattern)) {
    const index = match.index;
    let candidate = match[0];
    // Do not turn the domain part of an email address into a link.
    if (index > 0 && /[@\w]/.test(raw[index - 1])) continue;
    let trailing = "";
    while (/[),.!?;:，。！？）】]$/.test(candidate)) {
      trailing = candidate.slice(-1) + trailing;
      candidate = candidate.slice(0, -1);
    }
    if (!candidate) continue;
    output += safeText(raw.slice(lastIndex, index));
    const href = /^https?:\/\//i.test(candidate) ? candidate : "https://" + candidate;
    try {
      const parsed = new URL(href);
      if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) throw new Error("unsupported");
      output += '<a class="chat-message-link" href="' + esc(parsed.href) + '" target="_blank" rel="noopener noreferrer">' + esc(candidate) + '</a>' + safeText(trailing);
    } catch (_) {
      output += safeText(candidate + trailing);
    }
    lastIndex = index + match[0].length;
  }
  return output + safeText(raw.slice(lastIndex));
}

/* OFFLINE SUPPORT: per-account message cache and text outbox. */
const ICHU_OFFLINE_CACHE_PREFIX = "ichu_offline_messages_v1:";
const ICHU_OFFLINE_QUEUE_PREFIX = "ichu_offline_outbox_v1:";
let ichuFlushingOfflineQueue = false;

function ichuOfflineKey(prefix, chatId) {
  return prefix + encodeURIComponent(me?.id || "guest") + ":" + encodeURIComponent(chatId || "");
}
function ichuLocalMessageId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, char => {
    const random = Math.random() * 16 | 0;
    return (char === "x" ? random : (random & 3 | 8)).toString(16);
  });
}
function ichuReadOfflineQueue() {
  if (!me) return [];
  try {
    const value = JSON.parse(localStorage.getItem(ichuOfflineKey(ICHU_OFFLINE_QUEUE_PREFIX, "all")) || "[]");
    return Array.isArray(value) ? value : [];
  } catch (_) { return []; }
}
function ichuWriteOfflineQueue(rows) {
  if (!me) return false;
  try {
    localStorage.setItem(ichuOfflineKey(ICHU_OFFLINE_QUEUE_PREFIX, "all"), JSON.stringify(rows.slice(-100)));
    return true;
  } catch (error) {
    console.warn("Offline outbox storage:", error);
    return false;
  }
}
function ichuCacheMessages(chatId, html) {
  if (!me || !chatId) return;
  try {
    const value = JSON.stringify({ saved_at: Date.now(), html: String(html || "").slice(-900000) });
    localStorage.setItem(ichuOfflineKey(ICHU_OFFLINE_CACHE_PREFIX, chatId), value);
  } catch (error) { console.warn("Offline message cache:", error); }
}
function ichuRestoreCachedMessages(chatId) {
  const box = $("messages");
  if (!me || !box || !chatId) return false;
  try {
    const saved = JSON.parse(localStorage.getItem(ichuOfflineKey(ICHU_OFFLINE_CACHE_PREFIX, chatId)) || "null");
    if (!saved || typeof saved.html !== "string") return false;
    box.innerHTML = '<div class="ichu-offline-notice">ഓഫ്‌ലൈനിലാണ് · ഫോണിൽ സൂക്ഷിച്ച പഴയ സന്ദേശങ്ങൾ കാണിക്കുന്നു. പുതിയ സന്ദേശങ്ങൾ ലഭിക്കാൻ ഇന്റർനെറ്റ് ബന്ധിപ്പിക്കുക.</div>' + saved.html;
    box.querySelectorAll(".message-tools button, .message-actions summary").forEach(button => {
      button.disabled = true;
      button.setAttribute("aria-disabled", "true");
    });
    box.scrollTop = 0;
    return true;
  } catch (error) {
    console.warn("Offline message restore:", error);
    return false;
  }
}
async function ichuFlushOfflineQueue() {
  if (!me || !navigator.onLine || ichuFlushingOfflineQueue) return;
  const pending = ichuReadOfflineQueue();
  if (!pending.length) return;
  ichuFlushingOfflineQueue = true;
  const remaining = [];
  try {
    for (const item of pending) {
      if (item.sender_id !== me.id) continue;
      try {
        const { error } = await db.from("messages").upsert(item, { onConflict: "id", ignoreDuplicates: true });
        if (error) throw error;
      } catch (error) {
        console.warn("Offline message sync paused:", error?.message || error);
        remaining.push(item);
        remaining.push(...pending.slice(pending.indexOf(item) + 1));
        break;
      }
    }
    ichuWriteOfflineQueue(remaining);
    if (pending.length !== remaining.length) {
      note(remaining.length ? "ഇന്റർനെറ്റ് ലഭിച്ചു. ചില സന്ദേശങ്ങൾ കൂടി അയയ്ക്കാനുണ്ട്." : "ഓഫ്‌ലൈനിൽ സൂക്ഷിച്ച സന്ദേശങ്ങൾ അയച്ചു.");
      if (activeChat) await loadMessages();
    }
  } finally { ichuFlushingOfflineQueue = false; }
}
window.addEventListener("online", () => {
  note("ഇന്റർനെറ്റ് തിരിച്ചുകിട്ടി. സന്ദേശങ്ങൾ സമന്വയിപ്പിക്കുന്നു…");
  ichuFlushOfflineQueue();
  if (activeChat) loadMessages();
});
window.addEventListener("offline", () => {
  note("ഇന്റർനെറ്റ് ഇല്ല. മുമ്പ് തുറന്ന സന്ദേശങ്ങൾ വായിക്കാം; ടെക്സ്റ്റ് സന്ദേശങ്ങൾ ക്യൂവിൽ സൂക്ഷിക്കാം.");
});

async function loadMessages() {
  if (!activeChat || !me) return;

  // Ignore stale requests when the user switches chats or Realtime fires rapidly.
  const loadToken = ++messageLoadToken;
  const chatId = activeChat;
  if (!navigator.onLine) {
    if (!ichuRestoreCachedMessages(chatId)) note("ഇന്റർനെറ്റ് ഇല്ല. ഈ ചാറ്റിന്റെ പഴയ സന്ദേശങ്ങൾ ഫോണിൽ സൂക്ഷിച്ചിട്ടില്ല.");
    return;
  }
  const { data: recentRows, error } = await db.from("messages")
    .select("*").eq("chat_id", chatId)
    .order("created_at", { ascending: false }).limit(200);

  if (error) {
    if (activeChat === chatId && loadToken === messageLoadToken) {
      if (!ichuRestoreCachedMessages(chatId)) note("സന്ദേശങ്ങൾ ലോഡ് ചെയ്യാനായില്ല: " + error.message);
    }
    return;
  }
  if (activeChat !== chatId || loadToken !== messageLoadToken) return;

  // Fetch the newest 200 messages and keep newest-first order for top-first reading.
  let data = recentRows || [];

  // Global community audience targeting: always keep worldwide posts visible,
  // and show location/language-targeted posts only to matching members.
  // Authors can always see their own posts, including targeted drafts.
  if (activeChatType === "public" && data.length) {
    try {
      const { data: preferences, error: preferenceError } = await db
        .from("community_member_preferences")
        .select("country_name,language_name,state_name,district_name,city_name,preferred_feed")
        .eq("user_id", me.id).maybeSingle();
      if (preferenceError) throw preferenceError;
      const normalizeAudience = value => String(value || "").trim().toLocaleLowerCase();
      const preferenceByAudience = {
        country: preferences?.country_name,
        language: preferences?.language_name,
        state: preferences?.state_name,
        district: preferences?.district_name,
        city: preferences?.city_name
      };
      data = data.filter(message => {
        if (message.sender_id === me.id) return true;
        const type = String(message.audience_type || "all").toLowerCase();
        if (type === "all") return true;
        const feed = String(preferences?.preferred_feed || "all").toLowerCase();
        if (feed === "country" && type !== "country") return false;
        if (feed === "language" && type !== "language") return false;
        if (feed === "region" && !["state", "district", "city", "region"].includes(type)) return false;
        const target = normalizeAudience(message.audience_value);
        if (!target) return false;
        if (type === "region") {
          return ["state", "district", "city"].some(key =>
            normalizeAudience(preferenceByAudience[key]) === target
          );
        }
        if (type === "language") {
          const memberLanguages = normalizeAudience(preferenceByAudience.language)
            .split(/[,;|]/).map(item => item.trim()).filter(Boolean);
          return memberLanguages.includes(target) || memberLanguages.some(item => item === target);
        }
        return normalizeAudience(preferenceByAudience[type]) === target;
      });
    } catch (preferenceError) {
      console.warn("Community audience preferences:", preferenceError?.message || preferenceError);
      data = data.filter(message =>
        message.sender_id === me.id || !message.audience_type || message.audience_type === "all"
      );
    }
  }

  const box = $("messages");
  if (!box) return;

  const messageRows = data || [];
  const messageIds = messageRows.map(m => m.id);
  const senderIds = [...new Set(messageRows.map(m => m.sender_id))];
  const incomingIds = messageRows.filter(m => m.sender_id !== me.id).map(m => m.id);
  const sentIds = messageRows.filter(m => m.sender_id === me.id).map(m => m.id);

  // Fetch reactions, sender profiles and both receipt sets together to reduce
  // serial network round-trips on mobile connections.
  const emptyResult = { data: [], error: null };
  const [reactionResult, senderResult, ownReceiptResult, sentReceiptResult] = await Promise.all([
    messageIds.length
      ? db.from("message_reactions").select("message_id,user_id,reaction").in("message_id", messageIds)
      : Promise.resolve(emptyResult),
    senderIds.length
      ? db.from("profiles").select("id,full_name,avatar_url").in("id", senderIds)
      : Promise.resolve(emptyResult),
    incomingIds.length
      ? db.from("message_receipts").select("message_id,status").eq("user_id", me.id).in("message_id", incomingIds)
      : Promise.resolve(emptyResult),
    sentIds.length
      ? db.from("message_receipts").select("message_id,user_id,status").in("message_id", sentIds)
      : Promise.resolve(emptyResult)
  ]);

  if (activeChat !== chatId || loadToken !== messageLoadToken) return;

  if (reactionResult.error) console.warn("Message reactions:", reactionResult.error.message);
  const reactionsByMessage = {};
  (reactionResult.data || []).forEach(row => {
    (reactionsByMessage[row.message_id] ||= []).push(row);
  });

  if (senderResult.error) return note(senderResult.error.message);
  const bySender = Object.fromEntries((senderResult.data || []).map(p => [p.id, p]));
  visibleMessagesById = new Map(messageRows.map(message => [message.id, message]));

  const readCounts = {};
  const deliveredCounts = {};
  if (ownReceiptResult.error) {
    console.warn("Receipt lookup:", ownReceiptResult.error.message);
  } else if (incomingIds.length) {
    const receiptByMessage = new Map((ownReceiptResult.data || []).map(r => [r.message_id, r.status]));
    const receiptUpdates = incomingIds.flatMap(message_id => {
      const current = receiptByMessage.get(message_id);
      if (privacyPrefs.readReceipts && current !== "read") {
        return [{ message_id, user_id: me.id, status: "read", updated_at: new Date().toISOString() }];
      }
      if (!current) {
        return [{ message_id, user_id: me.id, status: "delivered", updated_at: new Date().toISOString() }];
      }
      return [];
    });
    if (receiptUpdates.length) {
      db.from("message_receipts").upsert(receiptUpdates, { onConflict: "message_id,user_id" })
        .then(({ error: receiptUpdateError }) => {
          if (receiptUpdateError) console.warn("Receipt update:", receiptUpdateError.message);
        })
        .catch(error => console.warn("Receipt update:", error?.message || error));
    }
  }

  if (sentReceiptResult.error) {
    console.warn("Receipt display:", sentReceiptResult.error.message);
  } else {
    for (const receipt of sentReceiptResult.data || []) {
      deliveredCounts[receipt.message_id] = (deliveredCounts[receipt.message_id] || 0) + 1;
      if (receipt.status === "read") {
        readCounts[receipt.message_id] = (readCounts[receipt.message_id] || 0) + 1;
      }
    }
  }

  const rendered = await Promise.all((data || []).map(async (m, messageIndex) => {
    const sender = bySender[m.sender_id];
    const name = m.sender_id === me.id ? t("you") : (sender?.full_name || t("member"));
    let body = m.message_type === "text" ? linkifyMessageText(m.content) : esc(m.content);
    let tools = "";
    if (m.message_type === "sticker") {
      body = '<div class="chat-sticker" aria-label="Sticker">' + esc(String(m.content || "")) + '</div>';
    } else if (m.message_type === "audio") {
      const path = String(m.content || "");
      if (!path.startsWith(String(m.chat_id) + "/") || path.includes("..")) {
        body = '<span class="voice-unavailable">Voice message unavailable</span>';
      } else {
        const { data: signed, error: signedError } = await db.storage
          .from("voice-messages").createSignedUrl(path, 3600);
        body = signed?.signedUrl
          ? `<div class="voice-player"><audio class="voice-audio" controls preload="none" src="${esc(signed.signedUrl)}"></audio><button type="button" class="voice-speed-btn" data-voice-speed aria-label="Playback speed">1x</button></div>`
          : '<span class="voice-unavailable">Audio could not be loaded</span>';
        if (signedError) console.warn("Voice signed URL:", signedError.message);
      }
    } else if (["image", "video", "file"].includes(m.message_type)) {
      const path = String(m.content || "");
      const parts = path.split("/");
      const validPath = parts.length >= 3 && parts[1] === String(m.chat_id)
        && /^[0-9a-f-]{36}$/i.test(parts[0]) && !parts.some(part => !part || part === "." || part === "..");
      if (!validPath) {
        body = '<span class="voice-unavailable">Attachment unavailable</span>';
      } else {
        const { data: signed, error: signedError } = await db.storage
          .from("ichu-media").createSignedUrl(path, 3600);
        if (!signed?.signedUrl) {
          body = '<span class="voice-unavailable">Attachment could not be loaded</span>';
          if (signedError) console.warn("Attachment signed URL:", signedError.message);
        } else {
          const url = esc(signed.signedUrl);
          const fileName = esc(parts[parts.length - 1].replace(/^\d+_/, "") || "Attachment");
          if (m.message_type === "image" && /_sticker_[^/]+$/i.test(parts[parts.length - 1])) {
            body = `<a class="chat-custom-sticker" href="${url}" target="_blank" rel="noopener noreferrer"><img src="${url}" alt="Custom sticker" loading="lazy"></a>`;
          } else if (m.message_type === "image") {
            body = `<a class="chat-image-link" href="${url}" target="_blank" rel="noopener noreferrer"><img class="chat-attachment-image" src="${url}" alt="${fileName}" loading="lazy"></a>`;
          } else if (m.message_type === "video") {
            body = `<video class="chat-attachment-video" controls playsinline preload="metadata" src="${url}"></video>`;
          } else {
            body = `<a class="chat-file-link" href="${url}" target="_blank" rel="noopener noreferrer" download="${fileName}">📎 <span>${fileName}</span></a>`;
          }
        }
      }
    }

    if (m.message_type === "poll") {
      try {
        const poll = JSON.parse(m.content || "{}");
        const options = Array.isArray(poll.options) ? poll.options.slice(0, 8) : [];
        const { data: votes, error: voteError } = await db.from("poll_votes")
          .select("user_id,option_index").eq("message_id", m.id);
        if (voteError) console.warn("Poll votes:", voteError.message);
        const rows = votes || [];
        const ownVote = rows.find(v => v.user_id === me.id);
        const total = rows.length;
        body = '<div class="ichu-poll"><b class="ichu-poll-question">' + esc(poll.question || "Poll") + '</b>' +
          options.map((option, index) => {
            const count = rows.filter(v => Number(v.option_index) === index).length;
            const percent = total ? Math.round(count * 100 / total) : 0;
            return '<button type="button" class="ichu-poll-option" data-poll-vote="' + m.id + '" data-poll-option="' + index + '"' +
              (ownVote ? ' disabled' : '') + '><span>' + esc(option) + '</span><b>' + count + '</b><i style="width:' + percent + '%"></i></button>';
          }).join("") + '<small>' + total + ' vote(s)' + (ownVote ? ' · You voted' : ' · One vote per person') + '</small></div>';
      } catch (_) { body = '<span class="voice-unavailable">Poll unavailable</span>'; }
    } else if (m.message_type === "location") {
      try {
        const loc = JSON.parse(m.content || "{}");
        const lat = Number(loc.latitude), lng = Number(loc.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("bad location");
        const mapUrl = "https://www.google.com/maps?q=" + encodeURIComponent(lat + "," + lng);
        body = '<a class="ichu-location-card" href="' + mapUrl + '" target="_blank" rel="noopener noreferrer">📍 <span><b>Location shared</b><small>Tap to open map</small></span></a>';
      } catch (_) { body = '<span class="voice-unavailable">Location unavailable</span>'; }
    } else if (m.message_type === "contact") {
      try {
        const contact = JSON.parse(m.content || "{}");
        body = '<div class="ichu-shared-contact">👤 <span><b>' + esc(contact.name || "Contact") + '</b><small>' + esc(contact.phone || "") + '</small></span><a href="tel:' + esc(String(contact.phone || "").replace(/[^+0-9]/g, "")) + '">Call</a></div>';
      } catch (_) { body = '<span class="voice-unavailable">Contact unavailable</span>'; }
    }
    const isCommunityPending = activeChatType === "public" && m.moderation_status !== "approved";
    if (isCommunityPending && !activeChatCanModerate) {
      body = m.moderation_status === "rejected"
        ? '<span class="community-moderation-state">ഈ സന്ദേശം അഡ്മിൻ അംഗീകരിച്ചില്ല.</span>'
        : '<span class="community-moderation-state">⏳ പരിശോധനയ്ക്ക് കാത്തിരിക്കുന്നു. അംഗീകരിച്ചാൽ മറ്റുള്ളവർക്ക് കാണാം.</span>';
    }
    const translationControl = m.message_type === "text" && !isCommunityPending && voiceTranslationPrefs.translation
      ? `<div class="message-translation-action"><button type="button" class="message-translate-btn" data-translate-message>${(languageText[appLanguage] || languageText.ml).translate}</button></div>`
      : "";
    if (isCommunityPending && activeChatCanModerate && m.moderation_status === "pending") {
      tools += `<button type="button" data-community-approve="${m.id}">✓ അംഗീകരിക്കുക</button>`;
      tools += `<button type="button" data-community-reject="${m.id}">✕ തടയുക</button>`;
    }
    tools += `<button type="button" data-react="${m.id}">❤️</button>`;
    tools += `<button type="button" data-reply="${m.id}">↩ Reply</button>`;
    tools += `<button type="button" data-share-message="${m.id}">⤴ Share</button>`;
    tools += `<button type="button" data-forward="${m.id}">↗ Forward</button>`;
    if (m.message_type === "text" && m.sender_id === me.id) {
      tools += `<button type="button" data-edit-message="${m.id}">✎ Edit</button>`;
    }
    if (m.sender_id === me.id) tools += `<button type="button" data-delete-message="${m.id}">🗑 Delete</button>`;
    const messageReactions = reactionsByMessage[m.id] || [];
    const reactionCounts = {};
    messageReactions.forEach(row => { reactionCounts[row.reaction] = (reactionCounts[row.reaction] || 0) + 1; });
    const reactionMarkup = Object.entries(reactionCounts).map(([emoji, count]) =>
      `<button type="button" class="message-reaction-chip ${messageReactions.some(row => row.user_id === me.id && row.reaction === emoji) ? "active" : ""}" data-react="${m.id}" data-reaction="${esc(emoji)}">${esc(emoji)} <span>${count}</span></button>`
    ).join("");
    let contextMarkup = "";
    if (m.reply_to_id) {
      const parent = visibleMessagesById.get(m.reply_to_id);
      if (parent) {
        const parentSender = bySender[parent.sender_id];
        const parentName = parent.sender_id === me.id ? t("you") : (parentSender?.full_name || t("member"));
        const preview = parent.message_type === "text" ? parent.content
          : parent.message_type === "sticker" ? "Sticker " + parent.content
          : parent.message_type === "image" ? "📷 Photo"
          : parent.message_type === "video" ? "🎬 Video"
          : parent.message_type === "audio" ? "🎙️ Voice message" : "📎 Attachment";
        contextMarkup = `<div class="message-reply-quote"><b>${esc(parentName)}</b><span>${esc(preview)}</span></div>`;
      }
    }
    if (m.forwarded_from_id) {
      contextMarkup = '<div class="message-forwarded-label">↗ Forwarded</div>' + contextMarkup;
    }
    const readCount = readCounts[m.id] || 0;
    const deliveredCount = deliveredCounts[m.id] || 0;
    const readState = m.sender_id === me.id
      ? `<span class="message-read-state" title="${readCount ? readCount + " read" : deliveredCount ? deliveredCount + " delivered" : "Sent"}">${deliveredCount ? "✓✓" : "✓"}</span>`
      : "";
    return `<div class="message ${m.sender_id === me.id ? "mine" : ""} ${messageIndex === 0 ? "latest-message" : ""}" data-message-search="${esc(m.message_type === "text" ? m.content : m.message_type + " " + String(m.content || "").split("/").pop())}">
      ${avatarMarkup(sender?.avatar_url, name, "message-avatar")}
      <div class="message-body">
        <div class="message-bubble">
          <small class="message-meta">${esc(name)} · ${ichuFormatDate(m.created_at, { hour: "2-digit", minute: "2-digit" })} ${m.edited_at ? "· edited" : ""} ${readState}</small>
          ${contextMarkup}
          <div class="message-content">${body}</div>
          ${translationControl}
          ${reactionMarkup ? '<div class="message-reactions">' + reactionMarkup + '</div>' : ""}
        </div>
        <details class="message-actions">
          <summary aria-label="Message actions" title="Message actions">•••</summary>
          <div class="message-tools">${tools}</div>
        </details>
      </div></div>`;
  }));
  if (activeChat !== chatId || loadToken !== messageLoadToken) return;
  box.innerHTML = rendered.join("");
  ichuCacheMessages(chatId, box.innerHTML);
  box.scrollTop = 0;
  filterChatMessages();
}

async function moderateCommunityMessage(messageId, decision) {
  if (!activeChatCanModerate || activeChatType !== "public" || !activeChat || !messageId) return;
  const status = decision === "approve" ? "approved" : "rejected";
  const { error } = await db.from("messages").update({
    moderation_status: status,
    moderation_reason: status === "approved" ? null : "Rejected by community moderator",
    moderated_at: new Date().toISOString(),
    moderated_by: me.id,
    moderation_source: "community_moderator"
  }).eq("id", messageId).eq("chat_id", activeChat);
  if (error) return note("മോഡറേഷൻ പൂർത്തിയാക്കാനായില്ല: " + error.message);
  await loadMessages();
  note(status === "approved" ? "സന്ദേശം അംഗീകരിച്ചു." : "സന്ദേശം തടഞ്ഞു.");
}

function filterChatMessages() {
  const query = String($("messageSearchInput")?.value || "").trim().toLocaleLowerCase();
  document.querySelectorAll("#messages .message").forEach(message => {
    const text = String(message.dataset.messageSearch || "").toLocaleLowerCase();
    message.classList.toggle("message-search-hidden", !!query && !text.includes(query));
  });
}

async function sendTypingState(isTyping) {
  if (!realtime || !me || !activeChat) return;
  try {
    await realtime.send({
      type: "broadcast", event: "typing",
      payload: { user_id: me.id, is_typing: !!isTyping }
    });
  } catch (error) { console.warn("Typing indicator:", error.message); }
}

async function sendMessage(e) {
  e.preventDefault();
  const input = $("messageInput");
  const content = input?.value.trim();

  if (!content || !activeChat || sendingMessage) return;

  const form = $("messageForm");
  const sendButton = form?.querySelector('button[type="submit"]');
  const chatIdAtSend = activeChat;
  const chatTypeAtSend = activeChatType;
  const replyId = replyToMessage?.chat_id === chatIdAtSend ? replyToMessage.id : null;
  const audienceType = chatTypeAtSend === "public" ? ($("communityAudienceType")?.value || "all") : "all";
  const audienceValue = audienceType === "all" ? null : ($("communityAudienceValue")?.value || "").trim();
  if (chatTypeAtSend === "public" && audienceType !== "all" && !audienceValue) {
    return note("ആർക്കായി അയക്കണമെന്ന് തിരഞ്ഞെടുക്കുമ്പോൾ രാജ്യം / ഭാഷ / സ്ഥലം നൽകണം.");
  }

  // Lock the composer while the database write is in progress. This prevents
  // accidental double-taps from creating duplicate community/chat messages.
  sendingMessage = true;
  if (sendButton) {
    sendButton.disabled = true;
    sendButton.setAttribute("aria-busy", "true");
    sendButton.dataset.originalLabel ||= sendButton.textContent;
    sendButton.textContent = "…";
  }
  if (input) input.disabled = true;

  let outgoingMessage = null;
  try {
    outgoingMessage = {
      id: ichuLocalMessageId(),
      chat_id: chatIdAtSend,
      sender_id: me.id,
      message_type: "text",
      content,
      reply_to_id: replyId,
      audience_type: audienceType,
      audience_value: audienceValue
    };
    if (!navigator.onLine) {
      const queue = ichuReadOfflineQueue();
      if (queue.length >= 100) throw new Error("ഓഫ്‌ലൈനിൽ കാത്തിരിക്കുന്ന സന്ദേശങ്ങളുടെ പരിധി കഴിഞ്ഞു. ഇന്റർനെറ്റ് ബന്ധിപ്പിക്കുക.");
      if (!ichuWriteOfflineQueue([...queue, outgoingMessage])) throw new Error("ഫോണിൽ സന്ദേശം സൂക്ഷിക്കാനായില്ല. സ്റ്റോറേജ് പരിശോധിക്കുക.");
      if (typingStopTimer) clearTimeout(typingStopTimer);
      if (activeChat === chatIdAtSend && input) {
        input.value = "";
        input.style.removeProperty("height");
        input.style.overflowY = "hidden";
        clearReplyTarget();
      }
      note("ഇന്റർനെറ്റ് ഇല്ല. സന്ദേശം ഫോണിൽ സൂക്ഷിച്ചു; കണക്ഷൻ ലഭിക്കുമ്പോൾ സ്വയം അയയ്ക്കും.");
      return;
    }
    const { error } = await db.from("messages").insert(outgoingMessage);
    if (error) throw error;

    if (typingStopTimer) clearTimeout(typingStopTimer);
    await sendTypingState(false);
    // Do not clear a draft in another chat if the user navigated while sending.
    if (activeChat === chatIdAtSend && input) {
      input.value = "";
      input.style.removeProperty("height");
      input.style.overflowY = "hidden";
      clearReplyTarget();
      try { await loadMessages(); }
      catch (refreshError) { console.warn("Messages sent; refresh failed:", refreshError); }
    }
    if (chatTypeAtSend === "public") {
      note("സന്ദേശം പരിശോധനയ്ക്ക് അയച്ചു. അംഗീകരിച്ചാൽ കമ്മ്യൂണിറ്റിയിൽ കാണാം.");
    }
  } catch (error) {
    console.error("Message send failed:", error);
    const networkFailure = !navigator.onLine || error instanceof TypeError ||
      /failed to fetch|network|offline|load failed|connection/i.test(String(error?.message || ""));
    if (outgoingMessage && networkFailure) {
      const queue = ichuReadOfflineQueue();
      if (queue.length < 100 && ichuWriteOfflineQueue([...queue, outgoingMessage])) {
        if (activeChat === chatIdAtSend && input) {
          input.value = "";
          input.style.removeProperty("height");
          input.style.overflowY = "hidden";
          clearReplyTarget();
        }
        note("നെറ്റ്‌വർക്ക് ലഭ്യമല്ല. സന്ദേശം ഫോണിൽ സൂക്ഷിച്ചു; കണക്ഷൻ ലഭിക്കുമ്പോൾ അയയ്ക്കും.");
      } else {
        note("സന്ദേശം അയയ്ക്കാനായില്ല; ഫോണിൽ സൂക്ഷിക്കാനും കഴിഞ്ഞില്ല. വീണ്ടും ശ്രമിക്കുക.");
      }
    } else {
      note("സന്ദേശം അയക്കാനായില്ല: " + (error?.message || "വീണ്ടും ശ്രമിക്കുക."));
    }
  } finally {
    sendingMessage = false;
    if (input) input.disabled = false;
    if (sendButton) {
      sendButton.disabled = false;
      sendButton.removeAttribute("aria-busy");
      sendButton.textContent = sendButton.dataset.originalLabel || "➤";
    }
  }
}

function clearReplyTarget() {
  replyToMessage = null;
  visible("messageReplyPreview", false);
  const label = $("replyPreviewText");
  if (label) label.textContent = "";
}

function setReplyTarget(messageId) {
  const message = visibleMessagesById.get(messageId);
  if (!message || message.chat_id !== activeChat) return;
  replyToMessage = message;
  const sender = message.sender_id === me.id ? t("you") : "ICHU CHAT അംഗം";
  const preview = message.message_type === "text" ? message.content
    : message.message_type === "sticker" ? "Sticker " + message.content
    : message.message_type === "image" ? "📷 Photo"
    : message.message_type === "video" ? "🎬 Video"
    : message.message_type === "audio" ? "🎙️ Voice message"
    : message.message_type === "poll" ? "📊 Poll"
    : message.message_type === "location" ? "📍 Location"
    : message.message_type === "contact" ? "👤 Contact" : "📎 Attachment";
  const label = $("replyPreviewText");
  if (label) label.textContent = sender + " · " + preview;
  visible("messageReplyPreview", true);
  $("messageInput")?.focus();
}

async function editOwnMessage(messageId) {
  const message = visibleMessagesById.get(messageId);
  if (!message || message.sender_id !== me.id || message.message_type !== "text") return;
  const updated = prompt("സന്ദേശം തിരുത്തുക:", message.content || "");
  if (updated === null) return;
  const content = updated.trim();
  if (!content) return note("ശൂന്യമായ സന്ദേശമാക്കാനാവില്ല. നീക്കം ചെയ്യണമെങ്കിൽ Delete ഉപയോഗിക്കുക.");
  if (content === message.content) return;
  const { error } = await db.from("messages").update({
    content, edited_at: new Date().toISOString()
  }).eq("id", messageId).eq("sender_id", me.id);
  if (error) return note("സന്ദേശം തിരുത്താനായില്ല: " + error.message);
  await loadMessages();
  note("സന്ദേശം തിരുത്തി.");
}

async function deleteOwnMessage(messageId) {
  const message = visibleMessagesById.get(messageId);
  if (!message || message.sender_id !== me.id) return;
  if (!confirm("ഈ സന്ദേശം എല്ലാവർക്കും വേണ്ടി നീക്കം ചെയ്യണോ?")) return;
  const { error } = await db.from("messages").delete()
    .eq("id", messageId).eq("sender_id", me.id);
  if (error) return note("സന്ദേശം നീക്കം ചെയ്യാനായില്ല: " + error.message);

  if (["image", "video", "file"].includes(message.message_type)
      && String(message.content || "").startsWith(me.id + "/")) {
    const { error: storageError } = await db.storage.from("ichu-media").remove([message.content]);
    if (storageError) console.warn("Attachment cleanup:", storageError.message);
  } else if (message.message_type === "audio") {
    const parts = String(message.content || "").split("/");
    if (parts.length >= 3 && parts[0] === String(message.chat_id)
        && parts[1] === me.id && !parts.includes("..")) {
      const { error: storageError } = await db.storage.from("voice-messages").remove([message.content]);
      if (storageError) console.warn("Voice cleanup:", storageError.message);
    }
  }
  await loadMessages();
  note("സന്ദേശം നീക്കം ചെയ്തു.");
}

async function openForwardPicker(messageId) {
  const message = visibleMessagesById.get(messageId);
  if (!message) return note("സന്ദേശം കണ്ടെത്താനായില്ല.");
  forwardingMessageId = messageId;
  const list = $("forwardChatList");
  if (!list) return;
  list.innerHTML = "<p>ചാറ്റുകൾ കണ്ടെത്തുന്നു…</p>";
  visible("forwardPicker", true);

  const { data: memberships, error: memberError } = await db.from("chat_members")
    .select("chat_id").eq("user_id", me.id);
  if (memberError) {
    list.innerHTML = "";
    return note(memberError.message);
  }
  const ids = [...new Set((memberships || []).map(row => row.chat_id))].filter(id => id !== activeChat);
  if (!ids.length) {
    list.innerHTML = "<p>ഫോർവേഡ് ചെയ്യാൻ മറ്റൊരു ചാറ്റില്ല.</p>";
    return;
  }
  const { data: chats, error: chatError } = await db.from("chats")
    .select("id,chat_type,title").in("id", ids);
  if (chatError) {
    list.innerHTML = "";
    return note(chatError.message);
  }
  const { data: members } = await db.from("chat_members")
    .select("chat_id,user_id").in("chat_id", ids);
  const otherIds = [...new Set((members || []).filter(row => row.user_id !== me.id).map(row => row.user_id))];
  const { data: profiles } = otherIds.length
    ? await db.from("profiles").select("id,full_name").in("id", otherIds)
    : { data: [] };
  const names = Object.fromEntries((profiles || []).map(profile => [profile.id, profile.full_name]));
  const labels = (chats || []).map(chat => {
    let label = chat.title || (chat.chat_type === "public" ? "ICHU COMMUNITY" : "Private Chat");
    if (chat.chat_type === "private") {
      const peer = (members || []).find(row => row.chat_id === chat.id && row.user_id !== me.id);
      label = names[peer?.user_id] || "Private Chat";
    }
    return { id: chat.id, label };
  });
  list.innerHTML = labels.map(chat =>
    `<button type="button" class="forward-chat-option" data-forward-chat="${chat.id}">${esc(chat.label)}</button>`
  ).join("") || "<p>ഫോർവേഡ് ചെയ്യാൻ ചാറ്റുകളില്ല.</p>";
}

async function forwardMessageToChat(chatId) {
  const message = visibleMessagesById.get(forwardingMessageId);
  if (!message) return;
  let content = message.content;
  let uploadedPath = "";
  let bucket = "";

  if (message.message_type === "sticker") {
    content = String(message.content || "");
  } else if (message.message_type !== "text") {
    const sourcePath = String(message.content || "");
    if (message.message_type === "audio") {
      if (!sourcePath.startsWith(String(message.chat_id) + "/") || sourcePath.includes("..")) {
        return note("വോയിസ് ഫയൽ കണ്ടെത്താനായില്ല.");
      }
      bucket = "voice-messages";
    } else if (["image", "video", "file"].includes(message.message_type)) {
      const parts = sourcePath.split("/");
      if (parts.length < 3 || parts[1] !== String(message.chat_id)
          || !/^[0-9a-f-]{36}$/i.test(parts[0])
          || parts.some(part => !part || part === "." || part === "..")) {
        return note("അറ്റാച്ച്മെന്റ് ഫയൽ കണ്ടെത്താനായില്ല.");
      }
      bucket = "ichu-media";
    } else return note("ഈ സന്ദേശ തരം ഫോർവേഡ് ചെയ്യാൻ കഴിയില്ല.");

    note("ഫയൽ പകർത്തി ഫോർവേഡ് ചെയ്യുന്നു…");
    const { data: fileBlob, error: downloadError } = await db.storage.from(bucket).download(sourcePath);
    if (downloadError || !fileBlob) {
      return note("പഴയ ഫയൽ ലഭിച്ചില്ല: " + (downloadError?.message || "Unknown error"));
    }
    const parts = sourcePath.split("/");
    const sourceName = parts[parts.length - 1];
    const extension = (sourceName.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    let targetPath;
    if (bucket === "voice-messages") {
      targetPath = chatId + "/" + me.id + "/" + Date.now() + "." + (extension || "webm");
    } else {
      const cleanName = safeAttachmentName(sourceName.replace(/^\d+_/, ""));
      targetPath = me.id + "/" + chatId + "/" + Date.now() + "_" + cleanName;
    }
    let mime = fileBlob.type || "";
    if (bucket === "voice-messages") {
      if (!mime.startsWith("audio/")) mime = "audio/webm";
    } else if (!CHAT_FILE_TYPES[mime]) {
      mime = Object.keys(CHAT_FILE_TYPES).find(type => CHAT_FILE_TYPES[type].extensions.includes(extension)) || "";
    }
    if (!mime) return note("ഫയലിന്റെ തരം തിരിച്ചറിയാനായില്ല; ഫോർവേഡ് ചെയ്യാനായില്ല.");

    const { error: uploadError } = await db.storage.from(bucket).upload(targetPath, fileBlob, {
      cacheControl: "3600", contentType: mime, upsert: false
    });
    if (uploadError) return note("ഫയൽ പകർത്താനായില്ല: " + uploadError.message);
    uploadedPath = targetPath;
    content = targetPath;
  }

  const { error } = await db.from("messages").insert({
    chat_id: chatId,
    sender_id: me.id,
    message_type: message.message_type,
    content,
    forwarded_from_id: message.id
  });
  if (error) {
    if (uploadedPath) await db.storage.from(bucket).remove([uploadedPath]);
    return note("ഫോർവേഡ് ചെയ്യാനായില്ല: " + error.message);
  }
  visible("forwardPicker", false);
  forwardingMessageId = null;
  note("സന്ദേശം ഫോർവേഡ് ചെയ്തു.");
}

const MAX_CHAT_FILE_BYTES = 20 * 1024 * 1024;
const CHAT_FILE_TYPES = {
  "image/jpeg": { type: "image", extensions: ["jpg", "jpeg"] },
  "image/png": { type: "image", extensions: ["png"] },
  "image/webp": { type: "image", extensions: ["webp"] },
  "image/gif": { type: "image", extensions: ["gif"] },
  "video/mp4": { type: "video", extensions: ["mp4"] },
  "video/webm": { type: "video", extensions: ["webm"] },
  "video/quicktime": { type: "video", extensions: ["mov"] },
  "application/pdf": { type: "file", extensions: ["pdf"] },
  "text/plain": { type: "file", extensions: ["txt"] },
  "text/csv": { type: "file", extensions: ["csv"] },
  "application/msword": { type: "file", extensions: ["doc"] },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { type: "file", extensions: ["docx"] },
  "application/vnd.ms-excel": { type: "file", extensions: ["xls"] },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { type: "file", extensions: ["xlsx"] },
  "application/vnd.ms-powerpoint": { type: "file", extensions: ["ppt"] },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": { type: "file", extensions: ["pptx"] }
};

function safeAttachmentName(name) {
  const cleaned = String(name || "attachment")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^\.+/, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, 90);
  return cleaned || "attachment";
}


/* CHAT ATTACHMENT MENU, LOCATION, POLLS AND CONTACT SHARING */
function closeAttachmentMenu() { visible("attachmentMenu", false); }
function openAttachmentMenu() {
  if (!activeChat) return note("ആദ്യം ഒരു ചാറ്റ് തുറക്കുക.");
  visible("attachmentMenu", true);
}
function sendChatLink() {
  closeAttachmentMenu();
  const raw = prompt(appLanguage === "ml" ? "അയയ്ക്കേണ്ട വെബ് ലിങ്ക് നൽകുക:" : "Enter the web link to send:");
  if (raw === null) return;
  const value = raw.trim();
  if (!value) return note("ലിങ്ക് നൽകുക.");
  const href = /^https?:\/\//i.test(value) ? value : "https://" + value;
  let parsed;
  try { parsed = new URL(href); } catch (_) { return note("ശരിയായ വെബ് ലിങ്ക് നൽകുക."); }
  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) {
    return note("ശരിയായ വെബ് ലിങ്ക് നൽകുക.");
  }
  const input = $("messageInput");
  if (!input || !$("messageForm")) return note("ചാറ്റ് സന്ദേശ ബോക്സ് ലഭ്യമല്ല.");
  input.value = parsed.href;
  $("messageForm").requestSubmit();
}
async function shareMessageExternally(messageId) {
  const message = visibleMessagesById.get(messageId);
  if (!message) return note("സന്ദേശം കണ്ടെത്താനായില്ല.");
  let shareText = "";
  if (message.message_type === "text" || message.message_type === "sticker") {
    shareText = String(message.content || "");
  } else if (message.message_type === "location") {
    try {
      const loc = JSON.parse(message.content || "{}");
      shareText = "https://www.google.com/maps?q=" + encodeURIComponent(Number(loc.latitude) + "," + Number(loc.longitude));
    } catch (_) { shareText = "ICHU CHAT location"; }
  } else if (["image", "video", "file", "audio"].includes(message.message_type)) {
    const path = String(message.content || "");
    const bucket = message.message_type === "audio" ? "voice-messages" : "ichu-media";
    const parts = path.split("/");
    const valid = message.message_type === "audio"
      ? parts.length >= 3 && parts[0] === String(message.chat_id) && /^[0-9a-f-]{36}$/i.test(parts[1]) && !parts.some(part => !part || part === "." || part === "..")
      : parts.length >= 3 && /^[0-9a-f-]{36}$/i.test(parts[0]) && parts[1] === String(message.chat_id) && !parts.some(part => !part || part === "." || part === "..");
    if (!valid) return note("ഷെയർ ചെയ്യാനുള്ള ഫയൽ പാത്ത് ശരിയല്ല.");
    const { data, error } = await db.storage.from(bucket).createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return note("ഫയലിന്റെ ഷെയർ ലിങ്ക് സൃഷ്ടിക്കാനായില്ല.");
    shareText = data.signedUrl;
  } else {
    shareText = String(message.content || "");
  }
  if (!shareText) return note("ഷെയർ ചെയ്യാൻ ഉള്ളടക്കമില്ല.");
  if (navigator.share) {
    try {
      await navigator.share({ title: "ICHU CHAT", text: shareText });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
      console.warn("Native share failed:", error?.message || error);
    }
  }
  try {
    await navigator.clipboard.writeText(shareText);
    note("ഷെയർ ചെയ്യാനുള്ള ഉള്ളടക്കം കോപ്പി ചെയ്തു. മറ്റൊരു ആപ്പിൽ പേസ്റ്റ് ചെയ്യാം.");
  } catch (_) {
    prompt("ഈ ഉള്ളടക്കം കോപ്പി ചെയ്ത് ഷെയർ ചെയ്യുക:", shareText);
  }
}
const ICHU_STICKERS = ["😍","🥰","😘","😂","🤣","😊","😎","🤩","🥳","😭","😢","😡","🤔","🙏","👏","👍","❤️","💕","💖","🔥","🎉","🌹","🌸","🌟","☀️","🌙","🤲","💐","🫶","😇","🤗","💯"];
async function sendSticker(sticker) {
  if (!me || !activeChat || !ICHU_STICKERS.includes(sticker)) return;
  const chatId = activeChat;
  const replyId = replyToMessage?.chat_id === chatId ? replyToMessage.id : null;
  const { error } = await db.from("messages").insert({
    chat_id: chatId, sender_id: me.id, message_type: "sticker", content: sticker, reply_to_id: replyId
  });
  if (error) return note("സ്റ്റിക്കർ അയയ്ക്കാനായില്ല: " + error.message);
  visible("stickerPicker", false);
  closeAttachmentMenu();
  if (activeChat === chatId) await loadMessages();
  clearReplyTarget();
}
function openStickerPicker() {
  closeAttachmentMenu();
  const picker = $("stickerPicker");
  if (!picker) return note("സ്റ്റിക്കർ പാനൽ ലഭ്യമല്ല. പേജ് പുതുക്കുക.");
  picker.innerHTML = '<div class="sticker-picker-head"><b>ICHU STUDIO · സ്റ്റിക്കറുകൾ</b><button type="button" data-sticker-close aria-label="Close">×</button></div>' +
    '<button type="button" class="sticker-create-btn" data-sticker-create>＋ ഫോട്ടോയിൽ നിന്ന് സ്റ്റിക്കർ നിർമ്മിക്കുക</button>' +
    '<input id="stickerPhotoInput" type="file" accept="image/jpeg,image/png,image/webp" hidden>' +
    '<div id="stickerPhotoPreview" class="sticker-photo-preview hidden"><img id="stickerPhotoPreviewImage" alt="Sticker preview"><div class="sticker-photo-actions"><button type="button" data-sticker-cancel>മാറ്റുക</button><button type="button" data-sticker-send>ചാറ്റിലേക്ക് അയയ്ക്കുക</button></div></div>' +
    '<div class="sticker-grid">' +
    ICHU_STICKERS.map(sticker => '<button type="button" data-sticker="' + sticker + '" aria-label="Send sticker">' + sticker + '</button>').join("") +
    '</div>';
  visible("stickerPicker", true);
}
let pendingPhotoSticker = null;
let pendingPhotoStickerUrl = "";

function clearPhotoStickerPreview() {
  if (pendingPhotoStickerUrl) URL.revokeObjectURL(pendingPhotoStickerUrl);
  pendingPhotoStickerUrl = "";
  pendingPhotoSticker = null;
  const preview = $("stickerPhotoPreview");
  if (preview) preview.classList.add("hidden");
  const input = $("stickerPhotoInput");
  if (input) input.value = "";
}
async function createPhotoSticker(file) {
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return note("JPG, PNG അല്ലെങ്കിൽ WebP ചിത്രം തിരഞ്ഞെടുക്കുക.");
  if (file.size > 10 * 1024 * 1024) return note("ചിത്രം 10 MB-ൽ താഴെയായിരിക്കണം.");
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = Math.round((bitmap.width - side) / 2);
    const sy = Math.round((bitmap.height - side) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const radius = 92;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(8, 8, 496, 496, radius);
    else {
      ctx.moveTo(100, 8); ctx.lineTo(412, 8); ctx.quadraticCurveTo(504, 8, 504, 100);
      ctx.lineTo(504, 412); ctx.quadraticCurveTo(504, 504, 412, 504);
      ctx.lineTo(100, 504); ctx.quadraticCurveTo(8, 504, 8, 412);
      ctx.lineTo(8, 100); ctx.quadraticCurveTo(8, 8, 100, 8);
    }
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.drawImage(bitmap, sx, sy, side, side, 8, 8, 496, 496);
    ctx.restore();
    bitmap.close?.();
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(8, 8, 496, 496, radius);
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("PNG conversion failed")), "image/png"));
    if (blob.size > 2 * 1024 * 1024) throw new Error("സ്റ്റിക്കർ ഫയൽ വലുതാണ്");
    clearPhotoStickerPreview();
    pendingPhotoSticker = new File([blob], "ichu-sticker.png", { type: "image/png" });
    pendingPhotoStickerUrl = URL.createObjectURL(blob);
    const img = $("stickerPhotoPreviewImage");
    if (img) img.src = pendingPhotoStickerUrl;
    $("stickerPhotoPreview")?.classList.remove("hidden");
    note("സ്റ്റിക്കർ പ്രിവ്യൂ തയ്യാറായി. അയയ്ക്കുന്നതിന് മുമ്പ് പരിശോധിക്കുക.");
  } catch (error) {
    console.warn("Photo sticker:", error);
    note(error.message || "സ്റ്റിക്കർ നിർമ്മിക്കാനായില്ല.");
  }
}
async function sendPhotoSticker() {
  if (!me || !activeChat || !pendingPhotoSticker) return note("ആദ്യം ചാറ്റ് തുറന്ന് ചിത്രം തിരഞ്ഞെടുക്കുക.");
  const chatId = activeChat;
  const file = pendingPhotoSticker;
  const path = me.id + "/" + chatId + "/" + Date.now() + "_sticker_" + safeAttachmentName(file.name);
  note("സ്റ്റിക്കർ അപ്‌ലോഡ് ചെയ്യുന്നു…");
  const { error: uploadError } = await db.storage.from("ichu-media").upload(path, file, {
    cacheControl: "3600", contentType: "image/png", upsert: false
  });
  if (uploadError) return note("സ്റ്റിക്കർ അപ്‌ലോഡ് പരാജയപ്പെട്ടു: " + uploadError.message);
  const replyId = replyToMessage?.chat_id === chatId ? replyToMessage.id : null;
  const { error } = await db.from("messages").insert({
    chat_id: chatId, sender_id: me.id, message_type: "image", content: path, reply_to_id: replyId
  });
  if (error) {
    await db.storage.from("ichu-media").remove([path]);
    return note("സ്റ്റിക്കർ സന്ദേശമായി ചേർക്കാനായില്ല: " + error.message);
  }
  clearPhotoStickerPreview();
  visible("stickerPicker", false);
  if (activeChat === chatId) await loadMessages();
  clearReplyTarget();
  note("നിങ്ങളുടെ സ്റ്റിക്കർ അയച്ചു.");
}
async function sendStructuredMessage(type, value) {
  if (!me || !activeChat) return note("ആദ്യം ഒരു ചാറ്റ് തുറക്കുക.");
  const chatId = activeChat;
  const replyId = replyToMessage?.chat_id === chatId ? replyToMessage.id : null;
  const { error } = await db.from("messages").insert({
    chat_id: chatId, sender_id: me.id, message_type: type,
    content: JSON.stringify(value), reply_to_id: replyId
  });
  if (error) return note("സന്ദേശം അയയ്ക്കാനായില്ല: " + error.message);
  closeAttachmentMenu();
  await loadMessages();
  clearReplyTarget();
}
async function shareCurrentLocation() {
  closeAttachmentMenu();
  if (!navigator.geolocation) return note("ഈ ബ്രൗസറിൽ ലൊക്കേഷൻ പിന്തുണയില്ല.");
  note("ലൊക്കേഷൻ അനുമതി കാത്തിരിക്കുന്നു…");
  navigator.geolocation.getCurrentPosition(async position => {
    const { latitude, longitude, accuracy } = position.coords;
    await sendStructuredMessage("location", { latitude, longitude, accuracy });
    note("ലൊക്കേഷൻ പങ്കിട്ടു.");
  }, error => {
    const message = error.code === 1 ? "ലൊക്കേഷൻ അനുമതി അനുവദിക്കുക." :
      error.code === 2 ? "ലൊക്കേഷൻ കണ്ടെത്താനായില്ല." : "ലൊക്കേഷൻ ലഭിക്കാൻ സമയം കഴിഞ്ഞു.";
    note(message);
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
function createChatPoll() {
  closeAttachmentMenu();
  const modal = $("pollComposer");
  if (!modal) return note("പോൾ ഫോം ലഭ്യമല്ല. പേജ് പുതുക്കുക.");
  $("pollQuestionInput").value = "";
  for (let i = 1; i <= 8; i++) {
    const field = $("pollOption" + i + "Input");
    if (field) field.value = "";
  }
  visible("pollComposer", true);
  $("pollQuestionInput").focus();
}
async function submitChatPoll(event) {
  event.preventDefault();
  const question = $("pollQuestionInput")?.value.trim() || "";
  const options = Array.from({ length: 8 }, (_, index) =>
    $("pollOption" + (index + 1) + "Input")?.value.trim() || ""
  ).filter(Boolean);
  if (!question) return note("ദയവായി പോൾ ചോദ്യം എഴുതുക.");
  if (options.length < 2) return note("കുറഞ്ഞത് രണ്ട് ഉത്തരങ്ങളെങ്കിലും നൽകണം.");
  if (options.some(option => option.length > 100)) return note("ഓരോ ഉത്തരവും 100 അക്ഷരത്തിൽ താഴെയായിരിക്കണം.");
  visible("pollComposer", false);
  await sendStructuredMessage("poll", { question: question.slice(0, 180), options });
}
async function voteInPoll(messageId, optionIndex) {
  if (!me || !messageId || !Number.isInteger(optionIndex) || optionIndex < 0) return;
  const { error } = await db.from("poll_votes").insert({
    message_id: messageId, user_id: me.id, option_index: optionIndex
  });
  if (error) {
    if (error.code === "23505") return note("ഈ പോളിൽ നിങ്ങൾ ഇതിനകം വോട്ട് ചെയ്തു.");
    return note("വോട്ട് രേഖപ്പെടുത്താനായില്ല: " + error.message);
  }
  await loadMessages();
}
async function shareChatContact() {
  closeAttachmentMenu();
  let name = "", phone = "";
  if (navigator.contacts && typeof navigator.contacts.select === "function") {
    try {
      const picked = await navigator.contacts.select(["name", "tel"], { multiple: false });
      const contact = picked?.[0];
      if (!contact) return;
      name = Array.isArray(contact.name) ? contact.name[0] : (contact.name || "");
      phone = Array.isArray(contact.tel) ? contact.tel[0] : (contact.tel || "");
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  if (!phone) {
    name = prompt(appLanguage === "ml" ? "കോൺടാക്ടിന്റെ പേര്:" : "Contact name:") || "";
    if (!name.trim()) return;
    phone = prompt(appLanguage === "ml" ? "ഫോൺ നമ്പർ:" : "Phone number:") || "";
  }
  phone = String(phone).trim();
  if (phoneDigits(phone).length < 7) return note("ശരിയായ ഫോൺ നമ്പർ നൽകുക.");
  await sendStructuredMessage("contact", { name: name.trim().slice(0, 100), phone: phone.slice(0, 40) });
}

async function uploadChatAttachment(file) {
  if (!me || !activeChat || !file) return;
  const spec = CHAT_FILE_TYPES[file.type];
  if (!spec) return note("ഈ ഫയൽ തരം പിന്തുണയ്ക്കുന്നില്ല. ചിത്രം, വീഡിയോ, PDF, Word, Excel, PowerPoint ഫയലുകൾ തിരഞ്ഞെടുക്കുക.");
  if (file.size > MAX_CHAT_FILE_BYTES) return note("ഫയൽ 20 MB-ൽ കൂടുതലാണ്. ചെറിയ ഫയൽ തിരഞ്ഞെടുക്കുക.");
  if (file.size <= 0) return note("ശൂന്യമായ ഫയൽ അയയ്ക്കാനാവില്ല.");

  const chatId = activeChat;
  const button = $("attachFileBtn");
  if (button) button.disabled = true;
  note("ഫയൽ അപ്‌ലോഡ് ചെയ്യുന്നു…");

  const path = me.id + "/" + chatId + "/" + Date.now() + "_" + safeAttachmentName(file.name);
  const { error: uploadError } = await db.storage.from("ichu-media").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false
  });
  if (uploadError) {
    if (button) button.disabled = false;
    return note("ഫയൽ അപ്‌ലോഡ് പരാജയപ്പെട്ടു: " + uploadError.message);
  }

  const replyId = replyToMessage?.chat_id === chatId ? replyToMessage.id : null;
  const { error: messageError } = await db.from("messages").insert({
    chat_id: chatId, sender_id: me.id, message_type: spec.type, content: path, reply_to_id: replyId
  });
  if (messageError) {
    await db.storage.from("ichu-media").remove([path]);
    if (button) button.disabled = false;
    return note("ഫയൽ സന്ദേശമായി ചേർക്കാനായില്ല: " + messageError.message);
  }

  if (button) button.disabled = false;
  if ($("chatFileInput")) $("chatFileInput").value = "";
  if (activeChat === chatId) await loadMessages();
  clearReplyTarget();
  note(activeChatType === "public" ? "ഫയൽ പരിശോധനയ്ക്ക് അയച്ചു. അംഗീകരിച്ചാൽ കമ്മ്യൂണിറ്റിയിൽ കാണാം." : "ഫയൽ അയച്ചു.");
}

/* VOICE MESSAGES */
let pendingVoiceBlob = null;
let pendingVoiceChatId = null;
let pendingVoiceUrl = "";
let voiceStartedAt = 0;
let voiceTimer = null;
let voiceTooLarge = false;

function chooseVoiceMimeType() {
  if (!window.MediaRecorder) return "";
  const choices = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return choices.find(type => MediaRecorder.isTypeSupported(type)) || "";
}
function formatVoiceDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
}
function updateVoiceTimer() {
  const el = $("voiceRecordingHint");
  if (el && voiceStartedAt) {
    const seconds = Math.floor((Date.now() - voiceStartedAt) / 1000);
    el.textContent = "🔴 റെക്കോർഡ് ചെയ്യുന്നു · " + formatVoiceDuration(seconds) + " · നിർത്താൻ അമർത്തുക";
  }
}
function clearPendingVoice() {
  if (pendingVoiceUrl) URL.revokeObjectURL(pendingVoiceUrl);
  pendingVoiceUrl = "";
  pendingVoiceBlob = null;
  pendingVoiceChatId = null;
  visible("voicePreviewPanel", false);
  const audio = $("voicePreviewAudio");
  if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
}
function showVoicePreview(blob, chatId) {
  clearPendingVoice();
  pendingVoiceBlob = blob;
  pendingVoiceChatId = chatId;
  pendingVoiceUrl = URL.createObjectURL(blob);
  const audio = $("voicePreviewAudio");
  if (audio) audio.src = pendingVoiceUrl;
  visible("voicePreviewPanel", true);
  note("വോയിസ് കേട്ട് ഉറപ്പാക്കിയ ശേഷം അയയ്ക്കാം.");
}
async function sendPendingVoice() {
  if (!pendingVoiceBlob || !pendingVoiceChatId) return;
  if (!me || activeChat !== pendingVoiceChatId) {
    return note("ഈ വോയിസ് അയയ്ക്കാൻ ആദ്യം അതേ ചാറ്റ് തുറക്കുക.");
  }
  const button = $("sendVoicePreviewBtn");
  if (button) button.disabled = true;
  const blob = pendingVoiceBlob;
  const chatId = pendingVoiceChatId;
  const mime = blob.type || "audio/webm";
  const extension = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
  const path = chatId + "/" + me.id + "/" + Date.now() + "." + extension;
  note("Voice message അയക്കുന്നു…");
  const { error: uploadError } = await db.storage.from("voice-messages").upload(path, blob, {
    cacheControl: "3600", contentType: mime.split(";")[0], upsert: false
  });
  if (uploadError) {
    if (button) button.disabled = false;
    return note("Voice upload പരാജയപ്പെട്ടു: " + uploadError.message);
  }
  const replyId = replyToMessage?.chat_id === chatId ? replyToMessage.id : null;
  const { error: messageError } = await db.from("messages").insert({
    chat_id: chatId, sender_id: me.id, message_type: "audio", content: path, reply_to_id: replyId
  });
  if (messageError) {
    await db.storage.from("voice-messages").remove([path]);
    if (button) button.disabled = false;
    return note("Voice message save ആയില്ല: " + messageError.message);
  }
  clearPendingVoice();
  if (button) button.disabled = false;
  if (activeChat === chatId) await loadMessages();
  clearReplyTarget();
  note("Voice message അയച്ചു.");
}
async function toggleVoiceRecording() {
  if (voiceRecorder && voiceRecorder.state === "recording") {
    voiceRecorder.stop();
    return;
  }
  if (!me || !activeChat) return note("ആദ്യം ഒരു ചാറ്റ് തുറക്കുക.");
  if (pendingVoiceBlob) return note("മുമ്പത്തെ വോയിസ് അയയ്ക്കുകയോ ഒഴിവാക്കുകയോ ചെയ്യുക.");
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return note("ഈ ബ്രൗസറിൽ Voice Recording പിന്തുണ ലഭ്യമല്ല. Chrome പുതുക്കി ശ്രമിക്കുക.");
  }
  const button = $("voiceRecordBtn");
  try {
    voiceStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    voiceMimeType = chooseVoiceMimeType();
    voiceRecorder = new MediaRecorder(voiceStream, voiceMimeType ? { mimeType: voiceMimeType } : undefined);
    voiceChatAtStart = activeChat;
    voiceChunks = [];
    voiceBytes = 0;
    voiceTooLarge = false;
    voiceStartedAt = Date.now();
    voiceRecorder.ondataavailable = event => {
      if (event.data && event.data.size) {
        voiceBytes += event.data.size;
        if (voiceBytes > MAX_VOICE_BYTES) {
          voiceTooLarge = true;
          note("ശബ്ദ സന്ദേശം 9 MB-ൽ കൂടുതലായി. റെക്കോർഡിങ് നിർത്തുന്നു.");
          if (voiceRecorder?.state === "recording") voiceRecorder.stop();
        } else voiceChunks.push(event.data);
      }
    };
    voiceRecorder.onstop = () => {
      const mime = voiceRecorder?.mimeType || voiceMimeType || "audio/webm";
      const chunks = voiceChunks.slice();
      const chatId = voiceChatAtStart;
      voiceStream?.getTracks().forEach(track => track.stop());
      voiceStream = null;
      voiceRecorder = null;
      voiceChunks = [];
      voiceChatAtStart = null;
      voiceBytes = 0;
      voiceStartedAt = 0;
      if (voiceTimer) clearInterval(voiceTimer);
      voiceTimer = null;
      if (button) { button.textContent = "🎙️"; button.classList.remove("is-recording"); button.disabled = false; }
      visible("voiceRecordingHint", false);
      if (voiceTooLarge) { voiceTooLarge = false; return note("9 MB പരിധി കഴിഞ്ഞതിനാൽ റെക്കോർഡിങ് ഒഴിവാക്കി."); }
      if (!chunks.length) return note("ശബ്ദം റെക്കോർഡ് ചെയ്തിട്ടില്ല.");
      const blob = new Blob(chunks, { type: mime });
      if (blob.size > MAX_VOICE_BYTES) return note("ശബ്ദ സന്ദേശം 9 MB-ൽ കൂടുതലാണ്.");
      showVoicePreview(blob, chatId);
    };
    voiceRecorder.start(1000);
    if (button) { button.textContent = "⏹"; button.classList.add("is-recording"); }
    visible("voiceRecordingHint", true);
    updateVoiceTimer();
    voiceTimer = setInterval(updateVoiceTimer, 500);
    note("റെക്കോർഡിങ് തുടങ്ങി. നിർത്താൻ മൈക്ക് ബട്ടൺ വീണ്ടും അമർത്തുക.");
  } catch (error) {
    voiceStream?.getTracks().forEach(track => track.stop());
    voiceStream = null;
    voiceRecorder = null;
    if (voiceTimer) clearInterval(voiceTimer);
    voiceTimer = null;
    voiceStartedAt = 0;
    if (button) { button.textContent = "🎙️"; button.classList.remove("is-recording"); }
    visible("voiceRecordingHint", false);
    note(error.name === "NotAllowedError"
      ? "മൈക്രോഫോൺ അനുമതി അനുവദിക്കുക."
      : "റെക്കോർഡിങ് ആരംഭിക്കാനായില്ല: " + error.message);
  }
}
$("sendVoicePreviewBtn")?.addEventListener("click", sendPendingVoice);
$("discardVoicePreviewBtn")?.addEventListener("click", () => {
  clearPendingVoice();
  note("വോയിസ് അയയ്ക്കാതെ ഒഴിവാക്കി.");
});

/* PRIVATE CHATS */

async function openMemberProfile(profileId) {
  if (!me || !profileId || profileId === me.id) return;
  const modal = $("memberProfileModal");
  const content = $("memberProfileContent");
  if (!modal || !content) return;
  content.innerHTML = '<p class="member-profile-loading">വിവരങ്ങൾ ലഭിക്കുന്നു…</p>';
  visible("memberProfileModal", true);
  const { data, error } = await db.from("profiles")
    .select("id,full_name,username,avatar_url,created_at")
    .eq("id", profileId).maybeSingle();
  if (error || !data) {
    content.innerHTML = '<p class="member-profile-loading">അംഗത്തിന്റെ വിവരങ്ങൾ ലഭ്യമല്ല.</p>';
    return;
  }
  const name = data.full_name || data.username || t("memberName");
  const joined = data.created_at ? ichuFormatDate(data.created_at, { year: "numeric", month: "short", day: "2-digit" }) : "—";
  const avatar = avatarMarkup(data.avatar_url, name, "member-profile-avatar");
  content.innerHTML = `
    <div class="member-profile-identity">${avatar}
      <h3>${esc(name)}</h3>
      <p>ICHU CHAT അംഗം</p>
    </div>
    <div class="member-profile-details">
      <div><small>യൂസർനെയിം</small><b>${esc(data.username || "ലഭ്യമല്ല")}</b></div>
      <div><small>അംഗമായ തീയതി</small><b>${esc(joined)}</b></div>
    </div>
    <button type="button" class="primary-btn member-profile-chat-btn" data-member-profile-chat="${esc(data.id)}" data-member-profile-name="${esc(name)}" data-member-profile-username="${esc(data.username || "")}">${esc(t("connectChat"))}</button>`;
}

function updateActiveChatPresence() {
  const profile = activeChatPeerProfile;
  if (!profile || !activeChat || activeChatType !== "private") return;
  const subtitle = $("chatSubtitle");
  if (!subtitle) return;
  subtitle.textContent = profile.privacy_last_seen === false ? "" : (onlineUserIds.has(profile.id)
    ? (appLanguage === "ml" ? "ഓൺലൈൻ" : "Online")
    : formatLastSeen(profile.last_seen));
}

function updateChatPresenceIndicators() {
  document.querySelectorAll(".chat-list-row[data-member-id]").forEach(row => {
    const memberId = row.dataset.memberId;
    const avatarWrap = row.querySelector(".chat-avatar-wrap");
    if (!avatarWrap || !memberId) return;
    const dot = avatarWrap.querySelector(".online-dot");
    const isOnline = onlineUserIds.has(memberId);
    if (isOnline && !dot) {
      const indicator = document.createElement("i");
      indicator.className = "online-dot";
      indicator.setAttribute("aria-label", "Online");
      avatarWrap.appendChild(indicator);
    } else if (!isOnline && dot) {
      dot.remove();
    }
  });
}

async function loadChats() {
  if (!me) return;
  const box = $("chatList");
  if (!box) return;
  const { data: members, error } = await db.from("chat_members")
    .select("chat_id").eq("user_id", me.id);
  if (error) return note(error.message);
  const ids = [...new Set((members || []).map(x => x.chat_id))];
  if (!ids.length) { box.innerHTML = t("noPrivate"); return; }
  const { data: chats, error: chatError } = await db.from("chats")
    .select("*").in("id", ids).eq("chat_type", "private");
  if (chatError) return note(chatError.message);
  const chatIds = (chats || []).map(c => c.id);
  if (!chatIds.length) { box.innerHTML = t("noPrivate"); return; }
  const { data: participants, error: participantError } = await db.from("chat_members")
    .select("chat_id,user_id").in("chat_id", chatIds);
  if (participantError) return note(participantError.message);
  const otherIds = [...new Set((participants || []).map(p => p.user_id).filter(id => id !== me.id))];
  const { data: profiles, error: profilesError } = otherIds.length
    ? await db.from("profiles").select("id,full_name,username,avatar_url").in("id", otherIds)
    : { data: [], error: null };
  if (profilesError) return note(profilesError.message);
  const byId = Object.fromEntries((profiles || []).map(p => [p.id, p]));
  const byChat = {};
  (participants || []).forEach(p => { if (p.user_id !== me.id) byChat[p.chat_id] = byId[p.user_id]; });

  const latestRows = await Promise.all(chatIds.map(async chatId => {
    const result = await db.from("messages").select("content,created_at,sender_id")
      .eq("chat_id", chatId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (result.error) return [chatId, null];
    return [chatId, result.data || null];
  }));
  const latestByChat = Object.fromEntries(latestRows);

  // Unread count: incoming messages without a read receipt for this account.
  const incomingResult = await db.from("messages").select("id,chat_id,created_at")
    .in("chat_id", chatIds).neq("sender_id", me.id)
    .order("created_at", { ascending: false }).limit(500);
  const unreadByChat = {};
  if (!incomingResult.error && incomingResult.data?.length) {
    const incomingIds = incomingResult.data.map(row => row.id);
    const receiptResult = await db.from("message_receipts").select("message_id,status")
      .eq("user_id", me.id).in("message_id", incomingIds);
    if (!receiptResult.error) {
      const readIds = new Set((receiptResult.data || []).filter(r => r.status === "read").map(r => r.message_id));
      for (const message of incomingResult.data) {
        if (!readIds.has(message.id)) unreadByChat[message.chat_id] = (unreadByChat[message.chat_id] || 0) + 1;
      }
    } else console.warn("Unread message lookup:", receiptResult.error.message);
  } else if (incomingResult.error) console.warn("Unread messages:", incomingResult.error.message);

  box.innerHTML = (chats || []).map(c => {
    const person = byChat[c.id];
    const title = person?.full_name || person?.username || c.title || "Private Chat";
    const latest = latestByChat[c.id];
    const preview = latest
      ? (latest.sender_id === me.id ? t("you") + ": " : "") + latest.content
      : t("privateChatSubtitle");
    const isOnline = !!person?.id && onlineUserIds.has(person.id);
    const unread = unreadByChat[c.id] || 0;
    return { chat: c, person, title, latest, preview, isOnline, unread };
  }).sort((a, b) => {
    // Keep the chat with the newest activity at the top, even when another
    // chat has unread messages. Unread status remains visible as a badge.
    const activityOrder = new Date(b.latest?.created_at || 0) - new Date(a.latest?.created_at || 0);
    if (activityOrder) return activityOrder;
    return Number(b.unread > 0) - Number(a.unread > 0);
  }).map(({chat:c,person,title,latest,preview,isOnline,unread}) =>
    `<button class="chat-list-row${unread ? ' has-unread' : ''}" data-open="${esc(c.id)}" data-title="${esc(title)}" data-type="private" data-member-id="${esc(person?.id || "")}">
      <span class="chat-avatar-wrap">${avatarMarkup(person?.avatar_url, title)}${isOnline ? '<i class="online-dot" aria-label="Online"></i>' : ''}</span>
      <span class="chat-list-copy">
        <span class="chat-list-top"><span class="chat-list-name" data-member-profile="${esc(person?.id || "")}" role="button" tabindex="0" aria-label="View member profile">${esc(title)}</span><time class="chat-list-time">${esc(formatChatTime(latest?.created_at))}</time></span>
        <span class="chat-list-preview">${esc(preview)}</span>
      </span>
      ${unread ? `<span class="unread-count" aria-label="${unread} unread messages">${unread > 99 ? '99+' : unread}</span>` : ''}
    </button>`).join("") || t("noPrivate");
}

function normalizeContactPhone(value) {
  let digits = phoneDigits(value);
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.length >= 8 ? digits : "";
}

function contactPhoneVariants(phone) {
  const normalized = normalizeContactPhone(phone);
  if (!normalized) return [];
  return normalized.length === 10
    ? [normalized, "91" + normalized]
    : [normalized];
}

async function pickContactForChat() {
  // Native Android app: read the phone address book after the user grants permission.
  if (window.AndroidContacts) return refreshSavedContacts();

  if (navigator.contacts && typeof navigator.contacts.select === "function") {
    try {
      const selected = await navigator.contacts.select(["name", "tel"], { multiple: true });
      if (!selected?.length) return;
      const contacts = selected.flatMap(contact => {
        const phones = Array.isArray(contact.tel) ? contact.tel : [contact.tel];
        return phones.filter(Boolean).map(phone => ({
          name: Array.isArray(contact.name) ? contact.name[0] : (contact.name || ""),
          phone
        }));
      });
      return await syncDeviceContacts(contacts);
    } catch (error) {
      if (error?.name === "AbortError") return;
      note("കോൺടാക്ട് Picker ലഭ്യമല്ല. എല്ലാ കോൺടാക്ടുകളും ഉള്ള .vcf ഫയൽ തിരഞ്ഞെടുക്കാം.");
    }
  }
  note("ഫോണിലെ Contacts ആപ്പിൽ നിന്ന് Export ചെയ്ത് എല്ലാ കോൺടാക്ടുകളും ഉൾപ്പെട്ട .vcf ഫയൽ തിരഞ്ഞെടുക്കുക.");
  $("contactVcfInput")?.click();
}

async function importContactVcf(file) {
  if (!file) return;
  try {
    const content = (await file.text()).replace(/\r?\n[ \t]/g, "");
    const cards = content.split(/BEGIN:VCARD/i).slice(1);
    const contacts = [];
    for (const card of cards) {
      const block = card.split(/END:VCARD/i)[0] || "";
      const name = block.match(/^FN(?:;[^:]*)?:(.*)$/im)?.[1]?.trim()
        || block.match(/^N(?:;[^:]*)?:(.*)$/im)?.[1]?.trim() || "";
      const phones = [...block.matchAll(/^TEL(?:;[^:]*)?:(.*)$/gim)]
        .map(match => match[1].trim()).filter(Boolean);
      for (const phone of phones) contacts.push({ name, phone });
    }
    if (!contacts.length) return note("ഈ VCF ഫയലിൽ ഫോൺ നമ്പറുകൾ കണ്ടെത്തിയില്ല.");
    await syncDeviceContacts(contacts);
  } catch (error) {
    note("കോൺടാക്ട് ഫയൽ വായിക്കാനായില്ല: " + (error?.message || ""));
  }
}

function savedContactsKey() {
  return me?.id ? "ichu_saved_contacts_" + me.id : "";
}

async function refreshSavedContacts() {
  if (!me) return;

  // Native Android: read the current device contacts each time the app opens or refreshes.
  if (window.AndroidContacts) {
    try {
      if (!window.AndroidContacts.hasPermission()) {
        note("അംഗങ്ങളെ കണ്ടെത്താൻ Contacts അനുമതി അനുവദിക്കുക. നമ്പറുകൾ മാത്രം Supabase-ൽ പരിശോധിക്കും; പേരുകൾ ഫോണിൽ തന്നെയിരിക്കും.");
        window.AndroidContacts.requestPermission();
        return;
      }
      const raw = window.AndroidContacts.getContacts();
      const deviceContacts = JSON.parse(raw || "[]");
      if (!deviceContacts.length) {
        visible("syncedContacts", true);
        $("syncedContactsList").innerHTML =
          '<div class="synced-contacts-empty">ഫോണിൽ പേരും നമ്പറും ഉള്ള കോൺടാക്ടുകൾ കണ്ടെത്തിയില്ല.</div>';
        return;
      }
      return await syncDeviceContacts(deviceContacts, false);
    } catch (error) {
      return note("ഫോൺ കോൺടാക്ടുകൾ വായിക്കാനായില്ല: " + (error?.message || ""));
    }
  }

  // Website fallback: use contacts previously selected or imported by the user.
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(savedContactsKey()) || "[]"); } catch (error) {}
  if (!saved.length) return note("ആദ്യമായി + അമർത്തി കോൺടാക്ടുകൾ തിരഞ്ഞെടുക്കുക. പിന്നീട് ഇവ സ്വയം കാണിക്കും.");
  await syncDeviceContacts(saved, false);
}

async function syncDeviceContacts(contacts, save = true) {
  if (!me) return;
  const box = $("syncedContacts");
  const list = $("syncedContactsList");
  if (!box || !list) return;
  const unique = new Map();
  for (const contact of contacts || []) {
    const phone = normalizeContactPhone(contact.phone);
    const name = String(contact.name || "").trim();
    if (!phone || !name || phone === normalizeContactPhone(me.phone)) continue;
    const key = phone;
    if (!unique.has(key)) unique.set(key, { name, phone });
  }
  if (!unique.size) return note("തിരയാൻ സാധുവായ കോൺടാക്ട് നമ്പറുകൾ ലഭിച്ചില്ല.");
  if (save) {
    try { localStorage.setItem(savedContactsKey(), JSON.stringify([...unique.values()])); }
    catch (error) { note("കോൺടാക്ടുകൾ ഈ ഫോണിൽ സൂക്ഷിക്കാനായില്ല."); }
  }
  visible("syncedContacts", true);
  list.innerHTML = "<p>കോൺടാക്ടുകൾ പരിശോധിക്കുന്നു…</p>";
  const variants = [...new Set([...unique.values()].flatMap(item => contactPhoneVariants(item.phone)))];
  const profiles = [];
  for (let i = 0; i < variants.length; i += 80) {
    const batch = variants.slice(i, i + 80);
    const [byPhone, byUsername] = await Promise.all([
      db.from("profiles").select("id,phone,username,full_name,avatar_url").in("phone", batch),
      db.from("profiles").select("id,phone,username,full_name,avatar_url")
        .in("username", batch.map(phone => "user" + phone))
    ]);
    if (byPhone.error) {
      list.innerHTML = "";
      return note("കോൺടാക്ടുകൾ പരിശോധിക്കാനായില്ല: " + byPhone.error.message);
    }
    if (byUsername.error) {
      list.innerHTML = "";
      return note("പഴയ അക്കൗണ്ടുകൾ പരിശോധിക്കാനായില്ല: " + byUsername.error.message);
    }
    profiles.push(...(byPhone.data || []), ...(byUsername.data || []));
  }
  const profileByPhone = new Map();
  for (const profile of profiles) {
    const phone = normalizeContactPhone(profile.phone)
      || normalizeContactPhone(String(profile.username || "").replace(/^user/, ""));
    if (phone && !profileByPhone.has(phone)) profileByPhone.set(phone, profile);
  }
  const matches = [];
  const seenIds = new Set();
  for (const contact of unique.values()) {
    const profile = profileByPhone.get(contact.phone);
    if (!profile || profile.id === me.id || seenIds.has(profile.id)) continue;
    seenIds.add(profile.id);
    matches.push({ ...contact, profile });
  }
  if (!matches.length) {
    list.innerHTML = '<div class="synced-contacts-empty">നിങ്ങളുടെ കോൺടാക്ടുകളിൽ ICHU CHAT അക്കൗണ്ട് കണ്ടെത്തിയില്ല.</div>';
    note("കോൺടാക്ടുകൾ പരിശോധിച്ചു. ICHU CHAT അക്കൗണ്ടുള്ളവരെ കണ്ടെത്തിയില്ല.");
    return;
  }
  list.innerHTML = matches.map(item => {
    const displayName = item.name;
    return `<button type="button" class="synced-contact-row" data-contact-phone="${esc(item.phone)}">
      ${avatarMarkup(item.profile.avatar_url, displayName, "list-avatar")}
      <span class="synced-contact-copy"><b>${esc(displayName)}</b><small>${esc(item.profile.full_name || "ICHU CHAT അംഗം")} · ${esc(item.phone)}</small></span>
      <span class="synced-contact-open">ചാറ്റ് ›</span>
    </button>`;
  }).join("");
  note(matches.length + " ICHU CHAT അംഗങ്ങളെ കോൺടാക്ടുകളിൽ കണ്ടെത്തി.");
}

async function searchMember(phoneOverride = "") {
  const phone = phoneDigits(phoneOverride || $("phoneSearch")?.value);
  if (phone.length < 8) return note(t("enterPhone"));

  // Match both local 10-digit and India +91 saved formats.
  const variants = contactPhoneVariants(phone);
  let { data: matches, error } = await db.from("profiles")
    .select("*").in("phone", variants).limit(5);
  let data = matches?.[0] || null;

  if (error) return note((appLanguage==="en"?"Search error: ":"") + error.message);

  if (!data) {
    const legacy = await db.from("profiles")
      .select("*").in("username", variants.map(value => "user" + value)).limit(5);
    data = legacy.data?.[0] || null;
    error = legacy.error;
  }

  if (error) return note("Search error: " + error.message);
  if (!data) return note(t("memberNotFound"));
  if (data.id === me.id) return note(t("ownNumber"));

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
  const title = prompt(t("groupNamePrompt"));
  if (!title?.trim()) return;

  const numbers = prompt(t("groupNumbersPrompt"));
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
  const { data: members, error } = await db.from("chat_members").select("chat_id").eq("user_id", me.id);
  if (error) return note(error.message);
  const ids = [...new Set((members || []).map(x => x.chat_id))];
  if (!ids.length) { $("groupList").innerHTML = t("noGroups"); return; }
  const { data, error: groupError } = await db.from("chats").select("*").in("id", ids).eq("chat_type", "group");
  if (groupError) return note(groupError.message);
  $("groupList").innerHTML = (data || []).map(c => `
    <button class="chat-list-row" data-open="${esc(c.id)}" data-title="${esc(c.title)}" data-type="group">
      ${avatarMarkup(c.avatar_url, c.title, "list-avatar group-avatar")}<span class="chat-list-name">${esc(c.title || "Group")}</span>
    </button>`
  ).join("") || t("noGroups");
}


/* GROUP PHOTO MANAGEMENT */
async function loadGroupPhotoSettings() {
  if (!activeChat || activeChatType !== "group") return;
  const preview = $("groupPhotoPreview");
  const { data: chat, error } = await db.from("chats").select("id,title,avatar_url,created_by").eq("id", activeChat).maybeSingle();
  if (error) return note(error.message);
  if (!chat) return;
  const safeUrl = safeAvatarUrl(chat.avatar_url);
  if (preview) preview.innerHTML = safeUrl
    ? avatarMarkup(safeUrl, chat.title || "Group", "group-photo-large")
    : "👥";
  const isCreator = chat.created_by === me.id;
  if ($("changeGroupPhotoBtn")) $("changeGroupPhotoBtn").disabled = !isCreator;
  if ($("removeGroupPhotoBtn")) $("removeGroupPhotoBtn").disabled = !isCreator || !safeUrl;
  if (!isCreator) {
    const hint = $("groupPhotoHint");
    if (hint) hint.textContent = "ഗ്രൂപ്പ് ഫോട്ടോ മാറ്റാൻ ഗ്രൂപ്പ് സൃഷ്ടിച്ചയാൾക്ക് മാത്രമേ കഴിയൂ.";
  }
}
async function uploadGroupPhoto(file) {
  if (!file || !activeChat || activeChatType !== "group") return;
  if (!["image/jpeg","image/png","image/webp"].includes(file.type)) return note("JPG, PNG അല്ലെങ്കിൽ WebP ചിത്രം തിരഞ്ഞെടുക്കുക.");
  if (file.size > 3 * 1024 * 1024) return note("ഫോട്ടോ 3 MB-ൽ താഴെയായിരിക്കണം.");
  const { data: chat, error: readError } = await db.from("chats").select("id,created_by,avatar_url").eq("id", activeChat).maybeSingle();
  if (readError) return note(readError.message);
  if (chat?.created_by !== me.id) return note("ഗ്രൂപ്പ് ഫോട്ടോ മാറ്റാൻ ഗ്രൂപ്പ് സൃഷ്ടിച്ചയാൾക്ക് മാത്രമേ കഴിയൂ.");
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = me.id + "/groups/" + activeChat + "/" + Date.now() + "." + ext;
  note("ഗ്രൂപ്പ് ഫോട്ടോ അപ്‌ലോഡ് ചെയ്യുന്നു...");
  const { error: uploadError } = await db.storage.from("avatars").upload(path, file, { cacheControl:"3600", upsert:false, contentType:file.type });
  if (uploadError) return note(uploadError.message);
  const { data: publicData } = db.storage.from("avatars").getPublicUrl(path);
  const { error: saveError } = await db.from("chats").update({ avatar_url:publicData.publicUrl }).eq("id", activeChat).eq("created_by", me.id);
  if (saveError) {
    await db.storage.from("avatars").remove([path]);
    return note(saveError.message);
  }
  await loadGroupPhotoSettings();
  await loadChatHeaderAvatar(activeChat, "group");
  await loadGroups();
  note("ഗ്രൂപ്പ് ഫോട്ടോ അപ്‌ഡേറ്റ് ചെയ്തു.");
}
async function removeGroupPhoto() {
  if (!activeChat || activeChatType !== "group") return;
  const { data: chat, error } = await db.from("chats").select("id,created_by,avatar_url").eq("id", activeChat).maybeSingle();
  if (error) return note(error.message);
  if (chat?.created_by !== me.id) return note("ഗ്രൂപ്പ് സൃഷ്ടിച്ചയാൾക്ക് മാത്രമേ ഫോട്ടോ നീക്കം ചെയ്യാനാകൂ.");
  const url = safeAvatarUrl(chat.avatar_url);
  const path = url ? decodeURIComponent(new URL(url).pathname.split("/storage/v1/object/public/avatars/")[1] || "") : "";
  const { error: saveError } = await db.from("chats").update({ avatar_url:null }).eq("id", activeChat).eq("created_by", me.id);
  if (saveError) return note(saveError.message);
  if (path && path.startsWith(me.id + "/")) {
    const { error: removeError } = await db.storage.from("avatars").remove([path]);
    if (removeError) note(removeError.message);
  }
  await loadGroupPhotoSettings();
  await loadChatHeaderAvatar(activeChat, "group");
  await loadGroups();
  note("ഗ്രൂപ്പ് ഫോട്ടോ നീക്കം ചെയ്തു.");
}

/* GROUP MEMBER MANAGEMENT */
async function openGroupInfo() {
  if (activeChatType !== "group" || !activeChat) {
    return note(t("groupOnly"));
  }
  visible("chatMenuPanel", false);
  visible("groupInfoPanel", true);
  await loadGroupPhotoSettings();
  await loadGroupMembers();
}

function openChatMenu() {
  if (!activeChat) return;
  if (activeChatType === "group") return openGroupInfo();
  const panel = $("chatMenuPanel");
  if (!panel) return;
  const isMuted = localStorage.getItem("ichu_chat_muted_" + activeChat) === "1";
  const muteButton = panel.querySelector('[data-chat-action="mute"]');
  if (muteButton) muteButton.textContent = isMuted ? "🔔 " + (appLanguage==="en"?"Notifications Unmute":t("unmute")) : "🔕 " + (appLanguage==="en"?"Notifications Mute":t("mute"));
  const willOpen = panel.classList.contains("hidden");
  visible("chatMenuPanel", willOpen);
  $("chatMenuBtn")?.setAttribute("aria-expanded", String(willOpen));
}

function handleChatMenuAction(action) {
  if (!activeChat) return;
  visible("chatMenuPanel", false);
  $("chatMenuBtn")?.setAttribute("aria-expanded", "false");
  if (action === "info") {
    note(activeChatType === "public" ? t("communityInfo") + " · A Product of ICHUNETCKD" : t("privateChatInfo"));
    return;
  }
  if (action === "mute") {
    const key = "ichu_chat_muted_" + activeChat;
    const muted = localStorage.getItem(key) === "1";
    if (muted) localStorage.removeItem(key);
    else localStorage.setItem(key, "1");
    note(muted ? t("unmuted") : t("muted"));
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
  box.innerHTML = "<p>" + esc(t("loadingMembers")) + "</p>";
  const { data: rows, error } = await db.from("chat_members")
    .select("user_id").eq("chat_id", activeChat);
  if (error) {
    box.innerHTML = "<p>" + esc(error.message) + "</p>";
    return;
  }
  const ids = [...new Set((rows || []).map(x => x.user_id))];
  if (!ids.length) {
    box.innerHTML = "<p>" + esc(t("noMembers")) + "</p>";
    return;
  }
  const { data: profiles, error: profileError } = await db.from("profiles")
    .select("id,full_name,phone,username,avatar_url").in("id", ids);
  if (profileError) {
    box.innerHTML = "<p>" + esc(t("namesUnavailable")) + ": " + esc(profileError.message) + "</p>";
    return;
  }
  box.innerHTML = (profiles || []).map(p =>
    '<div class="manage-row member-photo-row">' + avatarMarkup(p.avatar_url, p.full_name || p.username || t("memberName")) +
    '<div><b>' + esc(p.full_name || p.username || t("memberName")) +
    '</b><small>' + esc(p.phone || "") + (p.id === me.id ? " · " + t("you") : "") +
    '</small></div></div>'
  ).join("");
}

async function addGroupMember() {
  if (activeChatType !== "group" || !activeChat) return;
  const input = $("groupMemberPhone");
  const phone = phoneDigits(input?.value);
  if (phone.length < 8) return note(t("validPhone"));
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

const STATUS_COLORS = ["#075e54", "#6b3fa0", "#c0395b", "#d35400", "#2471a3", "#34495e", "#17202a", "#8e6e24"];

function openStatusComposer(mode = "text") {
  statusDraftMode = mode;
  statusDraftFile = null;
  if (statusPreviewObjectUrl) URL.revokeObjectURL(statusPreviewObjectUrl);
  statusPreviewObjectUrl = null;
  const text = $("statusComposerText");
  if (text) text.value = "";
  const caption = $("statusCaption");
  if (caption) caption.value = "";
  const filePreview = $("statusFilePreview");
  if (filePreview) filePreview.innerHTML = "";
  visible("statusComposer", true);
  updateStatusComposerMode();
  if (mode === "text") text?.focus();
  else if (mode === "image") $("statusImageInput")?.click();
  else if (mode === "video") $("statusVideoInput")?.click();
}

function updateStatusComposerMode() {
  document.querySelectorAll("[data-status-mode]").forEach(button => {
    button.classList.toggle("active", button.dataset.statusMode === statusDraftMode);
  });
  visible("statusTextTools", statusDraftMode === "text");
  visible("statusCaptionWrap", statusDraftMode !== "text");
  visible("statusTextWrap", statusDraftMode === "text");
  const preview = $("statusTextPreview");
  if (preview) {
    preview.style.background = statusDraftColor;
    preview.textContent = $("statusComposerText")?.value || t("statusPreview");
  }
  const hint = $("statusComposerHint");
  if (hint) hint.textContent = statusDraftMode === "text"
    ? t("statusHint")
    : statusDraftMode === "image" ? t("statusImageHint")
    : t("statusVideoHint");
}

function previewStatusFile(file) {
  if (!file) return;
  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");
  if (statusDraftMode === "image" && !isImage) return note(t("choosePhoto"));
  if (statusDraftMode === "video" && !isVideo) return note(t("chooseVideo"));
  if (file.size > 20 * 1024 * 1024) return note(t("statusFileLimit"));
  if (statusPreviewObjectUrl) URL.revokeObjectURL(statusPreviewObjectUrl);
  statusDraftFile = file;
  statusPreviewObjectUrl = URL.createObjectURL(file);
  const box = $("statusFilePreview");
  if (!box) return;
  box.innerHTML = isImage
    ? `<img src="${statusPreviewObjectUrl}" alt="Status preview">`
    : `<video src="${statusPreviewObjectUrl}" controls playsinline></video>`;
  updateStatusComposerMode();
}

async function publishStatus() {
  if (!me) return;
  const content = statusDraftMode === "text"
    ? String($("statusComposerText")?.value || "").trim()
    : String($("statusCaption")?.value || "").trim();
  if (statusDraftMode === "text" && !content) return note(t("writeYourStatus"));
  if (statusDraftMode !== "text" && !statusDraftFile) return note(t("chooseStatusMedia"));

  const publish = $("publishStatusBtn");
  if (publish) { publish.disabled = true; publish.textContent = t("sharingStatus"); }
  let mediaPath = null;
  let mediaType = statusDraftMode;

  try {
    if (statusDraftFile) {
      const file = statusDraftFile;
      const extension = (file.name.split(".").pop() || (mediaType === "image" ? "jpg" : "mp4"))
        .toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
      const safeName = (file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-70) || "status");
      mediaPath = me.id + "/" + Date.now() + "_" + safeName;
      const { error: uploadError } = await db.storage.from("status-media").upload(mediaPath, file, {
        cacheControl: "3600", contentType: file.type, upsert: false
      });
      if (uploadError) throw uploadError;
    }

    const { error } = await db.from("statuses").insert({
      user_id: me.id,
      content,
      media_url: mediaPath,
      status_type: mediaType,
      background_color: statusDraftColor,
      expires_at: new Date(Date.now() + 86400000).toISOString()
    });
    if (error) {
      if (mediaPath) await db.storage.from("status-media").remove([mediaPath]);
      throw error;
    }

    visible("statusComposer", false);
    statusDraftFile = null;
    if (statusPreviewObjectUrl) URL.revokeObjectURL(statusPreviewObjectUrl);
    statusPreviewObjectUrl = null;
    await loadStatuses();
    note(t("statusPublished"));
  } catch (error) {
    note(t("statusPublishFailed") + ": " + (error?.message || t("unknownError")));
  } finally {
    if (publish) { publish.disabled = false; publish.textContent = t("publishStatus"); }
  }
}

async function loadStatuses() {
  if (!me || !$("statusList")) return;
  const { data, error } = await db.from("statuses").select("*")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) return note(error.message);

  const ids = [...new Set((data || []).map(s => s.user_id))];
  const { data: profiles, error: profileError } = ids.length
    ? await db.from("profiles").select("id,full_name,username,avatar_url").in("id", ids)
    : { data: [], error: null };
  if (profileError) return note(profileError.message);
  const byId = Object.fromEntries((profiles || []).map(p => [p.id, p]));
  loadedStatusesById = new Map();
  const rendered = await Promise.all((data || []).map(async status => {
    const person = byId[status.user_id];
    const name = person?.full_name || person?.username || t("memberName");
    let mediaUrl = "";
    if (status.media_url) {
      const { data: signed, error: signedError } = await db.storage
        .from("status-media").createSignedUrl(status.media_url, 3600);
      if (!signedError) mediaUrl = signed?.signedUrl || "";
      else console.warn("Status media URL:", signedError.message);
    }
    const item = { ...status, mediaUrl, person, name };
    loadedStatusesById.set(status.id, item);
    const preview = status.status_type === "image" && mediaUrl
      ? `<img class="status-thumb" src="${esc(mediaUrl)}" alt="${esc(t("statusPhotoAlt"))}">`
      : status.status_type === "video"
        ? `<div class="status-video-thumb">▶ <span>${esc(t("videoStatusLabel"))}</span></div>`
        : `<div class="status-text-thumb" style="background:${esc(status.background_color || "#075e54")}">${esc(status.content || t("statusLabel"))}</div>`;
    return `<button type="button" class="status-item status-card" data-view-status="${status.id}">
      <span class="status-avatar-ring">${avatarMarkup(person?.avatar_url, name)}</span>
      <span class="status-copy"><b>${esc(name)} ${status.user_id === me.id ? `<small>· ${esc(t("yourStatus"))}</small>` : ""}</b>
      ${preview}
      <small>${ichuFormatDate(status.created_at, { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></span>
    </button>`;
  }));
  $("statusList").innerHTML = rendered.join("") || `<div class="status-empty"><div>◉</div><b>${esc(t("noStatusNow"))}</b><span>${esc(t("startStatusHint"))}</span></div>`;
  renderHomeStatusStrip(data || [], byId);
}

function renderHomeStatusStrip(statusRows, profilesById) {
  const strip = $("homeStatusStrip");
  if (!strip) return;
  const latestByUser = new Map();
  (statusRows || []).forEach(status => {
    if (!latestByUser.has(status.user_id)) latestByUser.set(status.user_id, status);
  });
  const entries = [...latestByUser.values()];
  const own = entries.find(status => status.user_id === me?.id);
  const ownProfile = profilesById?.[me?.id] || me || {};
  const ownCard = `<button type="button" class="home-status-own" data-home-add-status>
    <span class="home-status-avatar own">${avatarMarkup(ownProfile.avatar_url, ownProfile.full_name || "You")}<i>${own ? "✓" : "＋"}</i></span>
    <b>${esc(t("myStatus"))}</b><small>${esc(own ? t("viewStatus") : t("addStatusShort"))}</small></button>`;
  const otherCards = entries.filter(status => status.user_id !== me?.id).map(status => {
    const person = profilesById?.[status.user_id];
    const name = person?.full_name || person?.username || t("memberName");
    return `<button type="button" class="home-status-person" data-view-status="${esc(status.id)}">
      <span class="home-status-avatar">${avatarMarkup(person?.avatar_url, name)}</span>
      <b>${esc(name)}</b><small>${esc(t("memberStatus"))}</small></button>`;
  }).join("");
  strip.innerHTML = ownCard + otherCards + (otherCards ? "" : `<div class="home-status-empty">${esc(t("emptyHomeStatuses"))}</div>`);
}

async function openStatusViewer(statusId) {
  const status = loadedStatusesById.get(statusId);
  if (!status) return;
  const viewer = $("statusViewerContent");
  if (!viewer) return;
  const isMine = status.user_id === me.id;
  const time = ichuFormatDate(status.created_at, { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  let content = "";
  if (status.status_type === "image" && status.mediaUrl) {
    content = `<img class="status-view-media" src="${esc(status.mediaUrl)}" alt="Status photo">`;
  } else if (status.status_type === "video" && status.mediaUrl) {
    content = `<video class="status-view-media" src="${esc(status.mediaUrl)}" controls autoplay playsinline></video>`;
  } else {
    content = `<div class="status-view-text" style="background:${esc(status.background_color || "#075e54")}">${esc(status.content || "")}</div>`;
  }
  viewer.innerHTML = `<div class="status-view-top">
    <div>${avatarMarkup(status.person?.avatar_url, status.name)} <span><b>${esc(status.name)}</b><small>${esc(time)}</small></span></div>
    <button id="closeStatusViewerBtn" type="button" aria-label="Close">×</button>
  </div>
  <div class="status-view-stage">${content}</div>
  ${status.content && status.status_type !== "text" ? `<p class="status-view-caption">${esc(status.content)}</p>` : ""}
  ${isMine ? `<button id="deleteViewedStatusBtn" type="button" class="status-delete-btn">${esc(t("deleteMyStatus"))}</button>` : ""}`;

  visible("statusViewer", true);
  if (!isMine) {
    const { error } = await db.from("status_views").upsert({
      status_id: status.id, viewer_id: me.id, viewed_at: new Date().toISOString()
    }, { onConflict: "status_id,viewer_id" });
    if (error) console.warn("Status view record:", error.message);
  }
}

async function deleteViewedStatus() {
  const statusId = $("statusViewer")?.dataset.statusId;
  const status = loadedStatusesById.get(statusId);
  if (!status || status.user_id !== me.id) return;
  if (!confirm(t("confirmDeleteStatus"))) return;
  const { error } = await db.from("statuses").delete().eq("id", status.id).eq("user_id", me.id);
  if (error) return note(t("statusDeleteFailed") + ": " + error.message);
  if (status.media_url) {
    const { error: storageError } = await db.storage.from("status-media").remove([status.media_url]);
    if (storageError) console.warn("Status media cleanup:", storageError.message);
  }
  visible("statusViewer", false);
  await loadStatuses();
  note(t("statusDeleted"));
}

/* PROFILE */

async function loadProfile() {
  if (!me || !$("profileInfo")) return;

  const { data, error } = await db.from("profiles")
    .select("*").eq("id", me.id).maybeSingle();

  if (error) return note(error.message);

  const avatar = data?.avatar_url
    ? `<img class="profile-avatar photo-openable" src="${esc(data.avatar_url)}" alt="Profile photo" data-view-photo="${esc(data.avatar_url)}">`
    : `<div class="profile-avatar profile-avatar-fallback">${esc((data?.full_name || me.full_name || "I").trim().charAt(0).toUpperCase())}</div>`;

  $("profileInfo").innerHTML = `
    <div class="profile-avatar-wrap">${avatar}
      <button class="profile-avatar-edit" type="button" data-profile-change-photo aria-label="Change profile photo" title="Change profile photo">📷</button>
    </div>
    <h3>${esc(data?.full_name || me.full_name)}</h3>
    <p>${esc(t("phone"))}: ${esc(me.phone || "")}</p>
    <p>${esc(t("username"))}: ${esc(data?.username || "")}</p>
    <div class="profile-photo-actions">
      <button id="changePhotoBtn" type="button" class="primary-btn" data-profile-change-photo data-i18n="changePhoto">📷 ${esc(t("changePhoto"))}</button>
      <button id="removePhotoBtn" type="button" class="secondary-btn" data-profile-remove-photo data-i18n="removePhoto" ${data?.avatar_url ? "" : "disabled"}>🗑️ ${esc(t("removePhoto"))}</button>
      <small data-i18n="photoSizeLimit">${esc(t("photoSizeLimit"))}</small>
    </div>
    <section class="ichu-profile-share">
      <h4 data-i18n="profileQrTitle">My ICHU Profile QR</h4>
      <p data-i18n="profileQrHelp">Share this QR or profile link so people can find you on ICHU CHAT.</p>
      <img class="ichu-profile-qr" src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent("https://ichunetckd.github.io/ichu-chat/?ichu_profile=" + me.id)}" alt="ICHU CHAT profile QR code" loading="lazy">
      <div class="ichu-profile-share-actions">
        <button id="profileShareBtn" type="button" class="primary-btn" data-i18n="profileShare">Share profile</button>
        <button id="profileCopyBtn" type="button" class="secondary-btn" data-i18n="profileCopy">Copy profile link</button>
      </div>
      <small data-i18n="profileQrPrivacy">Your phone number is not included in the shared link.</small>
    </section>
  `;
}


const ICHU_PROFILE_BASE_URL = "https://ichunetckd.github.io/ichu-chat/";
function getMyProfileLink() {
  return ICHU_PROFILE_BASE_URL + "?ichu_profile=" + encodeURIComponent(me.id);
}
async function copyMyProfileLink() {
  if (!me) return;
  const link = getMyProfileLink();
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(link);
    else {
      const field = document.createElement("textarea");
      field.value = link;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      if (!copied) throw new Error("Copy unavailable");
    }
    note(t("profileLinkCopied"));
  } catch (error) {
    note(t("profileCopyFailed"));
  }
}
async function shareMyProfile() {
  if (!me) return;
  const link = getMyProfileLink();
  try {
    if (navigator.share) await navigator.share({title:"ICHU CHAT profile", text:t("profileShareMessage"), url:link});
    else await copyMyProfileLink();
  } catch (error) {
    if (error?.name !== "AbortError") await copyMyProfileLink();
  }
}

let profileCropImage = null;
let profileCropPurpose = "profile";
let profileCropObjectUrl = null;
let profileCropCenterX = 0;
let profileCropCenterY = 0;
let profileCropSize = 0;
let profileCropZoom = 1;
let profileCropDragging = false;
let profileCropLastX = 0;
let profileCropLastY = 0;

function drawProfileCrop() {
  const canvas = $("profileCropCanvas");
  if (!canvas || !profileCropImage) return;
  const ctx = canvas.getContext("2d");
  const size = Math.min(profileCropImage.naturalWidth, profileCropImage.naturalHeight);
  profileCropSize = size / profileCropZoom;
  profileCropCenterX = Math.max(profileCropSize / 2, Math.min(profileCropImage.naturalWidth - profileCropSize / 2, profileCropCenterX));
  profileCropCenterY = Math.max(profileCropSize / 2, Math.min(profileCropImage.naturalHeight - profileCropSize / 2, profileCropCenterY));
  const sx = profileCropCenterX - profileCropSize / 2;
  const sy = profileCropCenterY - profileCropSize / 2;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(profileCropImage, sx, sy, profileCropSize, profileCropSize, 0, 0, canvas.width, canvas.height);
}
function openProfileCropper(file, purpose = "profile") {
  profileCropPurpose = purpose;
  if (!file || !file.type.startsWith("image/")) return note(t("photoUploadError"));
  if (file.size > 12 * 1024 * 1024) {
    if ($("profilePhotoInput")) $("profilePhotoInput").value = "";
    return note("ഫോട്ടോയുടെ വലുപ്പം 12 MB-ൽ താഴെയാക്കുക.");
  }
  if (profileCropObjectUrl) URL.revokeObjectURL(profileCropObjectUrl);
  profileCropObjectUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    profileCropImage = img;
    profileCropCenterX = img.naturalWidth / 2;
    profileCropCenterY = img.naturalHeight / 2;
    profileCropZoom = 1;
    const zoom = $("profileCropZoom");
    if (zoom) zoom.value = "1";
    drawProfileCrop();
    visible("profileCropModal", true);
  };
  img.onerror = () => {
    URL.revokeObjectURL(profileCropObjectUrl);
    profileCropObjectUrl = null;
    if ($("profilePhotoInput")) $("profilePhotoInput").value = "";
    note(t("photoUploadError"));
  };
  img.src = profileCropObjectUrl;
}
function closeProfileCropper() {
  visible("profileCropModal", false);
  profileCropImage = null;
  if (profileCropObjectUrl) URL.revokeObjectURL(profileCropObjectUrl);
  profileCropObjectUrl = null;
  if ($("profilePhotoInput")) $("profilePhotoInput").value = "";
}
async function saveProfileCrop() {
  if (!profileCropImage) return;
  const output = document.createElement("canvas");
  output.width = 512;
  output.height = 512;
  const size = profileCropSize;
  output.getContext("2d").drawImage(profileCropImage,
    profileCropCenterX - size / 2, profileCropCenterY - size / 2, size, size,
    0, 0, 512, 512);
  const blob = await new Promise(resolve => output.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) return note(t("photoUploadError"));
  const croppedFile = new File([blob], "ichu-profile.jpg", { type: "image/jpeg", lastModified: Date.now() });
  const purpose = profileCropPurpose;
  closeProfileCropper();
  if (purpose === "chat") await uploadChatAttachment(croppedFile);
  else await uploadProfilePhoto(croppedFile);
}
function initProfileCropper() {
  const canvas = $("profileCropCanvas");
  if (!canvas || canvas.dataset.ready) return;
  canvas.dataset.ready = "1";
  canvas.addEventListener("pointerdown", e => {
    if (!profileCropImage) return;
    profileCropDragging = true;
    profileCropLastX = e.clientX;
    profileCropLastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!profileCropDragging || !profileCropImage) return;
    const scale = profileCropSize / canvas.width;
    profileCropCenterX -= (e.clientX - profileCropLastX) * scale;
    profileCropCenterY -= (e.clientY - profileCropLastY) * scale;
    profileCropLastX = e.clientX;
    profileCropLastY = e.clientY;
    drawProfileCrop();
  });
  const stop = () => { profileCropDragging = false; };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
  $("profileCropZoom")?.addEventListener("input", e => {
    profileCropZoom = Number(e.target.value) || 1;
    drawProfileCrop();
  });
  $("cancelProfileCropBtn")?.addEventListener("click", closeProfileCropper);
  $("saveProfileCropBtn")?.addEventListener("click", saveProfileCrop);
  $("profileCropModal")?.addEventListener("click", e => {
    if (e.target.id === "profileCropModal") closeProfileCropper();
  });
}

async function uploadProfilePhoto(file) {
  if (!me || !file) return;
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) return note(t("photoUploadError") + ": JPG, PNG, WebP only");
  if (file.size > 3 * 1024 * 1024) return note(t("photoSizeLimit"));

  const button = $("changePhotoBtn");
  if (button) button.disabled = true;
  note(t("uploadingPhoto"));

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${me.id}/${Date.now()}.${ext}`;
  const { error: uploadError } = await db.storage.from("avatars").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false
  });
  if (uploadError) {
    if (button) button.disabled = false;
    return note(uploadError.message || t("photoUploadError"));
  }

  const { data: publicData } = db.storage.from("avatars").getPublicUrl(path);
  const avatarUrl = publicData?.publicUrl;
  if (!avatarUrl) {
    await db.storage.from("avatars").remove([path]);
    if (button) button.disabled = false;
    return note(t("photoUploadError"));
  }

  const { error: saveError } = await db.from("profiles")
    .update({ avatar_url: avatarUrl }).eq("id", me.id);
  if (saveError) {
    await db.storage.from("avatars").remove([path]);
    if (button) button.disabled = false;
    return note(saveError.message);
  }

  if (button) button.disabled = false;
  if ($("profilePhotoInput")) $("profilePhotoInput").value = "";
  await loadProfile();
  note(t("photoUploaded"));
}

async function removeProfilePhoto() {
  if (!me) return;
  const { data, error } = await db.from("profiles")
    .select("avatar_url").eq("id", me.id).maybeSingle();
  if (error) return note(error.message);
  if (!data?.avatar_url) return note(t("photoRemoved"));

  const prefix = SUPABASE_URL + "/storage/v1/object/public/avatars/" + me.id + "/";
  if (data.avatar_url.startsWith(prefix)) {
    const objectPath = decodeURIComponent(data.avatar_url.slice(prefix.length).split("?")[0]);
    if (objectPath && !objectPath.includes("/") && !objectPath.includes("..")) {
      const { error: storageError } = await db.storage.from("avatars").remove([`${me.id}/${objectPath}`]);
      if (storageError) return note(storageError.message);
    }
  }

  const { error: updateError } = await db.from("profiles")
    .update({ avatar_url: null }).eq("id", me.id);
  if (updateError) return note(updateError.message);
  await loadProfile();
  note(t("photoRemoved"));
}

/* REACTIONS */

async function react(id, emoji = "❤️") {
  if (!me || !visibleMessagesById.has(id)) return note("സന്ദേശം കണ്ടെത്താനായില്ല.");
  const message = visibleMessagesById.get(id);
  if (message.chat_id !== activeChat) return note("ഈ ചാറ്റിലെ സന്ദേശമല്ല.");
  const { data: existing, error: lookupError } = await db.from("message_reactions")
    .select("id").eq("message_id", id).eq("user_id", me.id).eq("reaction", emoji).maybeSingle();
  if (lookupError) return note("പ്രതികരണം പരിശോധിക്കാനായില്ല: " + lookupError.message);
  if (existing) {
    const { error } = await db.from("message_reactions").delete().eq("id", existing.id).eq("user_id", me.id);
    if (error) return note("പ്രതികരണം നീക്കാനായില്ല: " + error.message);
  } else {
    const { error } = await db.from("message_reactions").insert({message_id:id,user_id:me.id,reaction:emoji});
    if (error) return note("പ്രതികരണം ചേർക്കാനായില്ല: " + error.message);
  }
  await loadMessages();
}


/* SETTINGS AND ACCOUNT MANAGEMENT */
async function openSettings() {
  updateVoiceTranslationLabels();
  if ($("vtVoiceTyping")) $("vtVoiceTyping").checked = voiceTranslationPrefs.voiceTyping;
  if ($("vtTypingIndicator")) $("vtTypingIndicator").checked = voiceTranslationPrefs.typingIndicator;
  if ($("vtTranslation")) $("vtTranslation").checked = voiceTranslationPrefs.translation;
  if (!me) return;
  visible("homeScreen", false);
  visible("chatScreen", false);
  visible("bottomNav", false);
  visible("ichuProductFooter", false);
  visible("settingsScreen", true);
  applyLanguage();
  await Promise.all([loadProfile(), loadManageList(), loadPrivacySettings()]);
}

async function closeSettings() {
  visible("settingsScreen", false);
  visible("homeScreen", true);
  visible("ichuProductFooter", true);
  visible("bottomNav", true);
  await refreshHome();
}

async function addNumberFromSettings() {
  const input = $("settingsPhone");
  const value = phoneDigits(input?.value);
  if (value.length < 8) return note(t("validPhone"));
  if ($("phoneSearch")) $("phoneSearch").value = value;
  await searchMember();
  if (input) input.value = "";
}

async function loadManageList() {
  const box = $("settingsManageList");
  if (!box || !me) return;
  box.innerHTML = "<p>" + esc(t("loading")) + "</p>";

  const { data: memberships, error } = await db.from("chat_members")
    .select("chat_id").eq("user_id", me.id);
  if (error) {
    box.innerHTML = "<p>" + esc(t("listUnavailable")) + ": " + esc(error.message) + "</p>";
    return;
  }
  const ids = [...new Set((memberships || []).map(x => x.chat_id))];
  if (!ids.length) {
    box.innerHTML = "<p>" + esc(t("noChatsGroups")) + "</p>";
    return;
  }

  const { data: chats, error: chatError } = await db.from("chats")
    .select("id,title,chat_type,created_by").in("id", ids)
    .in("chat_type", ["private", "group"]);
  if (chatError) {
    box.innerHTML = "<p>" + esc(t("listUnavailable")) + ": " + esc(chatError.message) + "</p>";
    return;
  }
  box.innerHTML = (chats || []).map(c =>
    '<div class="manage-row"><div><b>' +
    (c.chat_type === "group" ? "👥 " : "💬 ") + esc(c.title || "Chat") +
    '</b><small>' + (c.chat_type === "group" ? t("group") : t("privateChat")) +
    '</small></div><button type="button" class="remove-btn" data-remove-chat="' +
    esc(c.id) + '">' + t("remove") + '</button></div>'
  ).join("") || "<p>" + esc(t("noChatsGroups")) + "</p>";
}

async function removeMyMembership(chatId) {
  if (!confirm(t("removeConfirm"))) return;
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
  note(t("removedFromList"));
  await loadManageList();
  await refreshHome();
}


/* FREE PEER-TO-PEER VOICE / VIDEO CALLS */
let callSignalsChannel = null;
let callSignalsStatus = "CLOSED";
let callSignalPollTimer = null;
let callSignalPollBusy = false;
let callPC = null;
let callLocalStream = null;
let callRemoteStream = null;
let currentCall = null;
const handledIncomingCallIds = new Set();
const handledCallSignalIds = new Set();
let queuedIceCandidates = [];
let callToneContext = null;
let callToneSource = null;
let callToneGain = null;

// Unlock browser audio after the user's first tap, then ring for incoming calls.
function unlockCallTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!callToneContext) callToneContext = new AudioCtx();
    if (callToneContext.state === "suspended") callToneContext.resume().catch(() => {});
  } catch (_) {}
}
document.addEventListener("pointerdown", unlockCallTone, { once: true });
document.addEventListener("touchstart", unlockCallTone, { once: true, passive: true });

function startIncomingRingtone() {
  try {
    // Native Android plays the phone's selected default ringtone.
    if (window.AndroidCallAudio?.startIncomingRingtone) {
      if (window.AndroidCallAudio.startIncomingRingtone()) return;
    }
    unlockCallTone();
    if (!callToneContext || callToneContext.state !== "running" || callToneSource) return;
    const sampleRate = callToneContext.sampleRate;
    const duration = 2.2;
    const buffer = callToneContext.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buffer.getChannelData(0);
    // Original, gentle two-tone melodic ring; repeats with a short pause.
    const notes = [
      { start: 0.00, end: 0.20, frequency: 660 },
      { start: 0.25, end: 0.45, frequency: 880 },
      { start: 0.62, end: 0.82, frequency: 740 },
      { start: 0.87, end: 1.07, frequency: 988 }
    ];
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (const note of notes) {
        if (t >= note.start && t < note.end) {
          const local = t - note.start;
          const fade = Math.min(1, local / 0.018, (note.end - t) / 0.035);
          const wave = Math.sin(2 * Math.PI * note.frequency * t)
            + 0.16 * Math.sin(2 * Math.PI * note.frequency * 2 * t);
          sample += wave * Math.max(0, fade) * 0.34;
        }
      }
      data[i] = sample;
    }
    callToneSource = callToneContext.createBufferSource();
    callToneGain = callToneContext.createGain();
    callToneSource.buffer = buffer;
    callToneSource.loop = true;
    callToneGain.gain.value = 0.18;
    callToneSource.connect(callToneGain);
    callToneGain.connect(callToneContext.destination);
    callToneSource.start();
  } catch (error) {
    console.warn("Incoming ringtone unavailable:", error);
  }
}
// Caller-side ringback: familiar telephone cadence (two-tone ring for 2s,
// followed by 4s silence). This is heard by the person placing the call.
function startCallProgressTone() {
  try {
    unlockCallTone();
    if (!callToneContext || callToneContext.state !== "running" || callToneSource) return;
    const sampleRate = callToneContext.sampleRate;
    // Common Indian ringback cadence: 400 Hz, two short rings, then a pause.
    // Full 6-second cadence: two short rings followed by silence.
    const duration = 6;
    const buffer = callToneContext.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const inPulse = (t >= 0 && t < 0.4) || (t >= 0.6 && t < 1.0);
      if (inPulse) {
        const pulseStart = t < 0.4 ? 0 : 0.6;
        const pulseEnd = t < 0.4 ? 0.4 : 1.0;
        const envelope = Math.max(0, Math.min(1, (t - pulseStart) / 0.018, (pulseEnd - t) / 0.035));
        const fundamental = Math.sin(2 * Math.PI * 400 * t);
        const harmonic = 0.12 * Math.sin(2 * Math.PI * 800 * t);
        data[i] = (fundamental + harmonic) * 0.34 * envelope;
      } else {
        data[i] = 0;
      }
    }
    callToneSource = callToneContext.createBufferSource();
    callToneGain = callToneContext.createGain();
    callToneSource.buffer = buffer;
    callToneSource.loop = true;
    callToneGain.gain.value = 0.22;
    callToneSource.connect(callToneGain);
    callToneGain.connect(callToneContext.destination);
    callToneSource.start();
  } catch (error) {
    console.warn("Outgoing ringback tone unavailable:", error);
  }
}
function stopIncomingRingtone() {
  try { window.AndroidCallAudio?.stopIncomingRingtone?.(); } catch (_) {}
  try { if (callToneSource) callToneSource.stop(); } catch (_) {}
  try { callToneSource?.disconnect(); callToneGain?.disconnect(); } catch (_) {}
  callToneSource = null;
  callToneGain = null;
}

function showIncomingCallPrompt(caller, mode) {
  const panel = $("incomingCallPrompt");
  const acceptButton = $("acceptIncomingCallBtn");
  const declineButton = $("declineIncomingCallBtn");
  if (!panel || !acceptButton || !declineButton) {
    return Promise.resolve(window.confirm(caller + " · " + callText("incoming") + "\\n" +
      (mode === "video" ? callText("video") : callText("voice")) + "\\n\\n" +
      callText("accept") + " / " + callText("decline")));
  }
  $("incomingCallName").textContent = caller;
  $("incomingCallTitle").textContent = callText("incoming");
  $("incomingCallMode").textContent = mode === "video" ? callText("video") : callText("voice");
  acceptButton.querySelector("b").textContent = callText("accept");
  declineButton.querySelector("b").textContent = callText("decline");
  visible("incomingCallPrompt", true);
  unlockCallTone();
  startIncomingRingtone();
  return new Promise(resolve => {
    const finish = accepted => {
      acceptButton.onclick = null;
      declineButton.onclick = null;
      visible("incomingCallPrompt", false);
      stopIncomingRingtone();
      resolve(accepted);
    };
    acceptButton.onclick = () => finish(true);
    declineButton.onclick = () => finish(false);
  });
}

function callErrorMessage(error) {
  console.error("ICHU call setup failed:", error);
  if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
    return "മൈക്രോഫോൺ / ക്യാമറ അനുമതി അനുവദിച്ചിട്ടില്ല. ഫോണിലെ ആപ്പ് അനുമതികൾ പരിശോധിക്കുക.";
  }
  if (error?.name === "NotFoundError" || error?.name === "DevicesNotFoundError") {
    return "ക്യാമറയോ മൈക്രോഫോണോ കണ്ടെത്താനായില്ല.";
  }
  if (error?.name === "NotReadableError" || error?.name === "TrackStartError") {
    return "ക്യാമറയോ മൈക്രോഫോണോ മറ്റൊരു ആപ്പ് ഉപയോഗിക്കുന്നുണ്ടാകാം. മറ്റുള്ള ആപ്പുകൾ അടച്ച് വീണ്ടും ശ്രമിക്കുക.";
  }
  return "കോൾ ആരംഭിക്കാനായില്ല: " + (error?.message || "അറിയാത്ത പിശക്");
}

function callText(key) {
  const words = {
    ml:{voice:"വോയിസ് കോൾ",video:"വീഡിയോ കോൾ",incoming:"ഇൻകമിംഗ് കോൾ",accept:"സ്വീകരിക്കുക",decline:"നിരസിക്കുക",end:"കോൾ അവസാനിപ്പിക്കുക",connecting:"ബന്ധിപ്പിക്കുന്നു...",failed:"കോൾ ബന്ധിപ്പിക്കാനായില്ല",permission:"മൈക്രോഫോൺ / ക്യാമറ അനുമതി നൽകുക"},
    en:{voice:"Voice call",video:"Video call",incoming:"Incoming call",accept:"Accept",decline:"Decline",end:"End call",connecting:"Connecting...",failed:"Call could not connect",permission:"Allow microphone / camera access"},
    ar:{voice:"مكالمة صوتية",video:"مكالمة فيديو",incoming:"مكالمة واردة",accept:"قبول",decline:"رفض",end:"إنهاء المكالمة",connecting:"جارٍ الاتصال...",failed:"تعذر الاتصال",permission:"اسمح باستخدام الميكروفون / الكاميرا"},
    hi:{voice:"वॉइस कॉल",video:"वीडियो कॉल",incoming:"आने वाली कॉल",accept:"स्वीकार करें",decline:"अस्वीकार करें",end:"कॉल समाप्त करें",connecting:"कनेक्ट हो रहा है...",failed:"कॉल कनेक्ट नहीं हुई",permission:"माइक्रोफ़ोन / कैमरा अनुमति दें"},
    ur:{voice:"وائس کال",video:"ویڈیو کال",incoming:"آنے والی کال",accept:"قبول کریں",decline:"رد کریں",end:"کال ختم کریں",connecting:"رابطہ ہو رہا ہے...",failed:"کال منسلک نہیں ہو سکی",permission:"مائیکروفون / کیمرہ کی اجازت دیں"}
  };
  return (words[appLanguage] || words.ml)[key];
}
function setCallStatus(message) {
  if ($("callStatus")) $("callStatus").textContent = message || "";
}
function showCallPanel(show) {
  visible("callPanel", show);
  if (show) {
    const peerName = currentCall?.peerName || $("chatTitle")?.textContent || "ICHU CHAT";
    if ($("callPeerName")) $("callPeerName").textContent = peerName;
    if ($("callDirection")) $("callDirection").textContent = currentCall?.incoming
      ? (appLanguage === "en" ? "INCOMING CALL" : appLanguage === "ar" ? "مكالمة واردة" : appLanguage === "hi" ? "आने वाली कॉल" : appLanguage === "ur" ? "آنے والی کال" : "നിങ്ങൾക്ക് കോൾ വരുന്നു")
      : (appLanguage === "en" ? "OUTGOING CALL · YOU ARE CALLING" : appLanguage === "ar" ? "مكالمة صادرة · أنت تتصل" : appLanguage === "hi" ? "आप कॉल कर रहे हैं" : appLanguage === "ur" ? "آپ کال کر رہے ہیں" : "നിങ്ങൾ വിളിക്കുന്നു");
    if ($("callModeLabel")) $("callModeLabel").textContent = currentCall?.mode === "video"
      ? (appLanguage === "en" ? "VIDEO CALL" : appLanguage === "ar" ? "مكالمة فيديو" : appLanguage === "hi" ? "वीडियो कॉल" : appLanguage === "ur" ? "ویڈیو کال" : "വീഡിയോ കോൾ")
      : (appLanguage === "en" ? "VOICE CALL" : appLanguage === "ar" ? "مكالمة صوتية" : appLanguage === "hi" ? "वॉइस कॉल" : appLanguage === "ur" ? "وائس کال" : "വോയിസ് കോൾ");
    if ($("callCameraBtn")) $("callCameraBtn").classList.toggle("hidden", currentCall?.mode !== "video");
    // Native Android starts on the earpiece/headset; web browsers start with remote audio unmuted.
    // Keep the button state aligned with the real initial route so the first tap enables speakerphone.
    const speakerInitiallyOn = !window.AndroidCallAudio?.setSpeakerphone;
    updateCallControl("callSpeakerBtn", speakerInitiallyOn, "ശബ്ദം ഓൺ", "ശബ്ദം ഓഫ്");
  }
  if (!show) {
    ["callSpeakerBtn","callMicBtn","callCameraBtn"].forEach(id => {
      const button = $(id);
      if (button) button.setAttribute("aria-pressed", "false");
    });
    updateCallControl("callSpeakerBtn", false, "ശബ്ദം ഓൺ", "ശബ്ദം ഓഫ്");
    updateCallControl("callMicBtn", false, "മൈക്ക് ഓഫ്", "മൈക്ക് ഓൺ");
    updateCallControl("callCameraBtn", false, "ക്യാമറ ഓഫ്", "ക്യാമറ ഓൺ");
    if ($("callCameraBtn")) $("callCameraBtn").classList.remove("hidden");
  }
}
function updateCallControl(buttonId, pressed, onText, offText) {
  const button = $(buttonId);
  if (!button) return;
  button.setAttribute("aria-pressed", pressed ? "true" : "false");
  const label = button.querySelector(".call-control-label");
  const icon = button.querySelector(".call-control-icon");
  if (label) label.textContent = pressed ? onText : offText;
  if (icon) icon.textContent = buttonId === "callSpeakerBtn"
    ? (pressed ? "🔊" : "🔈")
    : buttonId === "callMicBtn"
      ? (pressed ? "🔇" : "🎙️")
      : (pressed ? "🚫" : "📷");
}
// Android browsers may require a fresh user gesture before remote media plays.
document.addEventListener("pointerdown", () => {
  if (!currentCall) return;
  ["remoteCallAudio", "remoteCallVideo"].forEach(id => {
    const media = $(id);
    if (media?.srcObject && media.paused) {
      media.play().catch(error => console.warn("Resume call media:", error.message));
    }
  });
}, true);

function closeCallMedia() {
  stopIncomingRingtone();
  if (callPC) { callPC.ontrack = null; callPC.onicecandidate = null; callPC.close(); }
  callPC = null;
  [callLocalStream, callRemoteStream].forEach(stream => {
    if (stream) stream.getTracks().forEach(track => track.stop());
  });
  callLocalStream = null;
  callRemoteStream = null;
  queuedIceCandidates = [];
  if ($("localCallVideo")) $("localCallVideo").srcObject = null;
  if ($("remoteCallVideo")) $("remoteCallVideo").srcObject = null;
  if ($("remoteCallAudio")) $("remoteCallAudio").srcObject = null;
  try { window.AndroidCallAudio?.endCallAudio?.(); } catch (error) {
    console.warn("Reset Android call audio:", error?.message || error);
  }
  currentCall = null;
  showCallPanel(false);
}
document.addEventListener("click", event => {
  const target = event.target.closest("#callSpeakerBtn, #callMicBtn, #callCameraBtn");
  if (!target || !currentCall) return;
  if (target.id === "callSpeakerBtn") {
    const enabled = target.getAttribute("aria-pressed") !== "true";
    const bridge = window.AndroidCallAudio;
    try {
      if (bridge?.setSpeakerphone) {
        const applied = bridge.setSpeakerphone(enabled);
        if (applied === false) throw new Error("സ്പീക്കർ ഓഡിയോ റൂട്ട് മാറ്റാനായില്ല");
      } else {
        // Standard browsers cannot select the phone loudspeaker route, but can
        // reliably mute/unmute the received call audio without requiring an APK.
        const audio = $("remoteCallAudio");
        if (!audio || !audio.srcObject) {
          return note("മറുവശത്തെ കോൾ ശബ്ദം ഇതുവരെ ലഭിച്ചിട്ടില്ല");
        }
        audio.muted = !enabled;
      }
      updateCallControl("callSpeakerBtn", enabled, "ശബ്ദം ഓൺ", "ശബ്ദം ഓഫ്");
    } catch (error) {
      note(error.message || "ഓഡിയോ നിയന്ത്രണം ലഭ്യമല്ല");
    }
  } else if (target.id === "callMicBtn") {
    const tracks = callLocalStream?.getAudioTracks?.() || [];
    if (!tracks.length) return note("മൈക്രോഫോൺ ട്രാക്ക് ലഭ്യമല്ല");
    const mute = tracks.some(track => track.enabled);
    tracks.forEach(track => { track.enabled = !mute; });
    updateCallControl("callMicBtn", mute, "മൈക്ക് ഓഫ്", "മൈക്ക് ഓൺ");
  } else if (target.id === "callCameraBtn") {
    const tracks = callLocalStream?.getVideoTracks?.() || [];
    if (!tracks.length) return note("വീഡിയോ കോൾ ആരംഭിച്ചാൽ മാത്രമേ ക്യാമറ ഉപയോഗിക്കാനാകൂ");
    const disable = tracks.some(track => track.enabled);
    tracks.forEach(track => { track.enabled = !disable; });
    if ($("localCallVideo")) $("localCallVideo").classList.toggle("hidden", disable);
    updateCallControl("callCameraBtn", disable, "ക്യാമറ ഓഫ്", "ക്യാമറ ഓൺ");
  }
});

async function sendCallSignal(receiverId, callId, signalType, payload = null, chatIdOverride = null) {
  const { error } = await db.from("call_signals").insert({
    chat_id: chatIdOverride || currentCall?.chatId || activeChat,
    call_id: callId,
    sender_id: me.id,
    receiver_id: receiverId,
    signal_type: signalType,
    payload
  });
  if (error) throw error;
}
async function waitForIceGatheringComplete(pc, timeoutMs = 10000) {
  if (!pc || pc.iceGatheringState === "complete") return;
  await new Promise(resolve => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onStateChange);
      resolve();
    };
    const onStateChange = () => {
      if (pc.iceGatheringState === "complete") finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    pc.addEventListener("icegatheringstatechange", onStateChange);
    onStateChange();
  });
}

async function setupCallPeer() {
  // Retrieve short-lived TURN credentials from our secured Supabase Edge Function.
  const sessionResult = await db.auth.getSession();
  const accessToken = sessionResult.data?.session?.access_token;
  if (!accessToken) throw new Error("കോൾ ചെയ്യാൻ വീണ്ടും ലോഗിൻ ചെയ്യുക.");

  const turnResponse = await fetch(
    SUPABASE_URL + "/functions/v1/metered-ice",
    {
      method: "GET",
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": "Bearer " + accessToken
      },
      cache: "no-store"
    }
  );
  if (!turnResponse.ok) {
    throw new Error("TURN വിവരങ്ങൾ ലഭിച്ചില്ല (" + turnResponse.status + ")");
  }
  const turnPayload = await turnResponse.json();
  const meteredIceServers = turnPayload?.iceServers;
  if (!Array.isArray(meteredIceServers) || meteredIceServers.length === 0) {
    throw new Error("TURN ICE server പട്ടിക ലഭ്യമല്ല");
  }
  // Keep a public STUN option as an additional route; Metered provides TURN relay.
  const iceServers = [
    ...meteredIceServers,
    { urls: "stun:stun.l.google.com:19302" }
  ];
  callPC = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 8 });
  // Send ICE candidates as soon as they are discovered instead of waiting
  // for the entire ICE gathering phase before ringing/answering.
  const pcForCandidates = callPC;
  pcForCandidates.onicecandidate = event => {
    if (!event.candidate || !currentCall || !me) return;
    sendCallSignal(currentCall.peerId, currentCall.id, "ice", event.candidate.toJSON())
      .catch(error => console.warn("ICE candidate send:", error.message));
  };
  callRemoteStream = new MediaStream();
  callPC.ontrack = async event => {
    const incomingTracks = event.streams?.[0]?.getTracks?.() || [event.track];
    incomingTracks.forEach(track => {
      if (track && !callRemoteStream.getTracks().some(existing => existing.id === track.id)) {
        callRemoteStream.addTrack(track);
      }
    });
    const remoteVideo = $("remoteCallVideo");
    const remoteAudio = $("remoteCallAudio");
    if (remoteVideo) {
      remoteVideo.srcObject = callRemoteStream;
      remoteVideo.muted = true;
      remoteVideo.play().catch(error => {
        console.warn("Remote video autoplay:", error.message);
        setCallStatus("വീഡിയോ/ശബ്ദം തുടങ്ങാൻ സ്ക്രീനിൽ ഒരിക്കൽ തൊടുക");
      });
    }
    if (remoteAudio) {
      remoteAudio.srcObject = callRemoteStream;
      remoteAudio.muted = false;
      remoteAudio.volume = 1;
      remoteAudio.play().catch(error => {
        console.warn("Remote audio autoplay:", error.message);
        setCallStatus("ശബ്ദം തുടങ്ങാൻ സ്ക്രീനിൽ ഒരിക്കൽ തൊടുക");
      });
    }
  };
  callPC.onconnectionstatechange = () => {
    if (!callPC) return;
    if (callPC.connectionState === "connected") setCallStatus("Connected");
    if (["failed","disconnected"].includes(callPC.connectionState)) setCallStatus(callText("failed"));
  };
  callPC.oniceconnectionstatechange = () => {
    if (!callPC) return;
    console.info("ICHU call ICE state:", callPC.iceConnectionState);
    if (callPC.iceConnectionState === "failed") setCallStatus("നെറ്റ്‌വർക്ക് ബന്ധം പരാജയപ്പെട്ടു");
  };
  callLocalStream.getTracks().forEach(track => callPC.addTrack(track, callLocalStream));
}

/* CALL HISTORY */
function callHistoryText(key) {
  const words = {
    ml:{incoming:"ഇൻകമിംഗ്",outgoing:"ഔട്ട്ഗോയിംഗ്",missed:"മിസ്ഡ് കോൾ",declined:"നിരസിച്ചു",cancelled:"റദ്ദാക്കി",busy:"ബിസി",failed:"പരാജയപ്പെട്ടു",completed:"പൂർത്തിയായി",ringing:"വിളിക്കുന്നു",voice:"വോയിസ് കോൾ",video:"വീഡിയോ കോൾ",empty:"ഇതുവരെ കോൾ ഹിസ്റ്ററി ഇല്ല",duration:"ദൈർഘ്യം"},
    en:{incoming:"Incoming",outgoing:"Outgoing",missed:"Missed call",declined:"Declined",cancelled:"Cancelled",busy:"Busy",failed:"Failed",completed:"Completed",ringing:"Ringing",voice:"Voice call",video:"Video call",empty:"No call history yet",duration:"Duration"},
    ar:{incoming:"واردة",outgoing:"صادرة",missed:"مكالمة فائتة",declined:"مرفوضة",cancelled:"ألغيت",busy:"مشغول",failed:"فشلت",completed:"مكتملة",ringing:"جارٍ الاتصال",voice:"مكالمة صوتية",video:"مكالمة فيديو",empty:"لا يوجد سجل مكالمات",duration:"المدة"},
    hi:{incoming:"आने वाली",outgoing:"जाने वाली",missed:"मिस्ड कॉल",declined:"अस्वीकृत",cancelled:"रद्द",busy:"व्यस्त",failed:"असफल",completed:"पूरी हुई",ringing:"कॉल हो रही है",voice:"वॉइस कॉल",video:"वीडियो कॉल",empty:"अभी कोई कॉल हिस्ट्री नहीं",duration:"अवधि"},
    ur:{incoming:"آنے والی",outgoing:"جانے والی",missed:"مسڈ کال",declined:"مسترد",cancelled:"منسوخ",busy:"مصروف",failed:"ناکام",completed:"مکمل",ringing:"کال ہو رہی ہے",voice:"وائس کال",video:"ویڈیو کال",empty:"ابھی کال ہسٹری نہیں",duration:"دورانیہ"}
  };
  return (words[appLanguage] || words.ml)[key] || key;
}
function formatCallDuration(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(value / 60), secs = value % 60;
  return mins ? mins + ":" + String(secs).padStart(2,"0") : secs + "s";
}
async function saveCallHistory(call, status = "ringing") {
  if (!me || !call?.id || !call?.chatId || !call?.peerId) return;
  const caller = call.incoming ? call.peerId : me.id;
  const receiver = call.incoming ? me.id : call.peerId;
  const callerName = call.incoming ? (call.peerName || "ICHU CHAT അംഗം") : (me.full_name || me.phone || "ICHU CHAT");
  const receiverName = call.incoming ? (me.full_name || me.phone || "ICHU CHAT") : (call.peerName || "ICHU CHAT അംഗം");
  const { error } = await db.from("call_history").upsert({
    call_id: call.id, chat_id: call.chatId, caller_id: caller, receiver_id: receiver,
    caller_name: callerName, receiver_name: receiverName,
    call_type: call.mode === "video" ? "video" : "voice", status
  }, { onConflict:"call_id", ignoreDuplicates:true });
  if (error) console.warn("Call history save:", error.message);
}
async function updateCallHistory(status, answeredAt = null) {
  if (!me || !currentCall?.id) return;
  const terminal = ["completed","missed","declined","cancelled","busy","failed"].includes(status);
  const patch = { status, ended_at: terminal ? new Date().toISOString() : null };
  if (answeredAt) patch.answered_at = answeredAt;
  if (terminal) {
    const started = currentCall.answeredAt ? new Date(currentCall.answeredAt).getTime() : 0;
    patch.duration_seconds = status === "completed" && started ? Math.max(0, Math.floor((Date.now()-started)/1000)) : 0;
  }
  const { error } = await db.from("call_history").update(patch).eq("call_id", currentCall.id);
  if (error) console.warn("Call history update:", error.message);
}
async function loadCallHistory() {
  const list = $("callHistoryList");
  if (!list || !me) return;
  list.replaceChildren();
  const { data, error } = await db.from("call_history").select("*")
    .or("caller_id.eq." + me.id + ",receiver_id.eq." + me.id)
    .order("started_at", {ascending:false}).limit(100);
  if (error) {
    list.textContent = "കോൾ ഹിസ്റ്ററി ലഭിച്ചില്ല: " + error.message;
    return;
  }
  if (!data?.length) {
    const empty = document.createElement("div");
    empty.className = "call-history-empty";
    empty.textContent = callHistoryText("empty");
    list.append(empty);
    return;
  }
  const dateLocale = ({ml:"ml-IN",en:"en-IN",ar:"ar",hi:"hi-IN",ur:"ur"})[appLanguage] || "ml-IN";
  for (const row of data) {
    const outgoing = row.caller_id === me.id;
    const item = document.createElement("article");
    item.className = "call-history-item";
    const icon = document.createElement("div");
    icon.className = "call-history-icon " + (row.status === "missed" || row.status === "failed" ? "missed" : "");
    icon.textContent = row.call_type === "video" ? "▣" : "☎";
    const details = document.createElement("div");
    details.className = "call-history-details";
    const name = document.createElement("strong");
    name.textContent = outgoing ? (row.receiver_name || "ICHU CHAT അംഗം") : (row.caller_name || "ICHU CHAT അംഗം");
    const meta = document.createElement("span");
    const direction = outgoing ? callHistoryText("outgoing") : callHistoryText("incoming");
    const displayStatus = row.status === "declined" && !outgoing ? "missed" : (row.status === "answered" ? "completed" : row.status);
    const state = callHistoryText(displayStatus);
    meta.textContent = (outgoing ? "↗ " : "↙ ") + direction + " · " + (row.call_type === "video" ? callHistoryText("video") : callHistoryText("voice")) + " · " + state;
    const date = document.createElement("small");
    const stamp = new Date(row.started_at);
    date.textContent = isNaN(stamp.getTime()) ? "" : ichuFormatDate(stamp, {day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}, dateLocale);
    if (row.duration_seconds > 0) date.textContent += " · " + callHistoryText("duration") + ": " + formatCallDuration(row.duration_seconds);
    details.append(name, meta, date);
    item.append(icon, details);
    list.append(item);
  }
}

async function startCall(mode) {
  if (!me || !activeChat || activeChatType !== "private") return;
  if (currentCall) return note("ഒരു കോൾ ഇതിനകം സജീവമാണ്");
  const { data: members, error } = await db.from("chat_members")
    .select("user_id").eq("chat_id", activeChat);
  if (error) return note(error.message);
  const peerId = (members || []).map(row => row.user_id).find(id => id !== me.id);
  if (!peerId) return note("മറ്റേ അംഗത്തെ കണ്ടെത്താനായില്ല");
  const callId = crypto.randomUUID();
  currentCall = { id: callId, chatId: activeChat, peerId, mode, incoming: false, peerName: $("chatTitle")?.textContent || "ICHU CHAT" };
  await saveCallHistory(currentCall, "ringing");
  try {
    try { window.AndroidCallAudio?.startCallAudio?.(); } catch (error) {
      console.warn("Start Android call audio:", error?.message || error);
    }
    callLocalStream = await navigator.mediaDevices.getUserMedia({
      audio: true, video: mode === "video"
    });
    if ($("localCallVideo")) $("localCallVideo").srcObject = callLocalStream;
    if ($("localCallVideo")) $("localCallVideo").classList.toggle("hidden", mode !== "video");
    if ($("remoteCallVideo")) $("remoteCallVideo").classList.toggle("hidden", mode !== "video");
    if ($("remoteCallAudio")) $("remoteCallAudio").classList.toggle("hidden", mode === "video");
    showCallPanel(true);
    setCallStatus(callText("connecting"));
    await setupCallPeer();
    const offer = await callPC.createOffer();
    await callPC.setLocalDescription(offer);
    await sendCallSignal(peerId, callId, "offer", {
      description: callPC.localDescription.toJSON(), mode
    });
    // Start the caller's conventional ringback only after the offer is sent.
    startCallProgressTone();
  } catch (error) {
    await updateCallHistory("failed");
    closeCallMedia();
    note(callErrorMessage(error));
  }
}
async function acceptIncomingCall(signal) {
  const row = signal;
  const mode = row.payload?.mode === "video" ? "video" : "voice";
  currentCall = { id: row.call_id, chatId: row.chat_id, peerId: row.sender_id, mode, incoming: true, peerName: row.caller_name || "ICHU CHAT അംഗം" };
  try {
    try { window.AndroidCallAudio?.startCallAudio?.(); } catch (error) {
      console.warn("Start Android call audio:", error?.message || error);
    }
    callLocalStream = await navigator.mediaDevices.getUserMedia({
      audio: true, video: mode === "video"
    });
    if ($("localCallVideo")) $("localCallVideo").srcObject = callLocalStream;
    if ($("localCallVideo")) $("localCallVideo").classList.toggle("hidden", mode !== "video");
    if ($("remoteCallVideo")) $("remoteCallVideo").classList.toggle("hidden", mode !== "video");
    if ($("remoteCallAudio")) $("remoteCallAudio").classList.toggle("hidden", mode === "video");
    showCallPanel(true);
    setCallStatus(callText("connecting"));
    await setupCallPeer();
    await callPC.setRemoteDescription(new RTCSessionDescription(row.payload.description));
    for (const queued of queuedIceCandidates.splice(0)) {
      if (queued.callId === row.call_id) await callPC.addIceCandidate(new RTCIceCandidate(queued.payload));
    }
    const answer = await callPC.createAnswer();
    await callPC.setLocalDescription(answer);
    await sendCallSignal(row.sender_id, row.call_id, "answer", {
      description: callPC.localDescription.toJSON()
    });
    currentCall.answeredAt = new Date().toISOString();
    await updateCallHistory("answered", currentCall.answeredAt);
  } catch (error) {
    try { await sendCallSignal(row.sender_id, row.call_id, "reject"); } catch (_) {}
    await updateCallHistory("missed");
    closeCallMedia();
    note(callErrorMessage(error));
  }
}
async function handleCallSignal(row) {
  if (!me || !row || row.sender_id === me.id) return;
  if (row.id != null && handledCallSignalIds.has(row.id)) return;
  if (row.id != null) {
    handledCallSignalIds.add(row.id);
    if (handledCallSignalIds.size > 300) {
      handledCallSignalIds.delete(handledCallSignalIds.values().next().value);
    }
  }

  // Trickle ICE can reach the receiver before the offer itself. Preserve
  // those early candidates until the matching peer connection is ready.
  if (row.signal_type === "ice" && row.payload) {
    if (!currentCall) {
      queuedIceCandidates.push({ callId: row.call_id, payload: row.payload });
      if (queuedIceCandidates.length > 100) queuedIceCandidates.shift();
      return;
    }
    if (row.call_id !== currentCall.id) return;
    if (callPC && callPC.remoteDescription) {
      await callPC.addIceCandidate(new RTCIceCandidate(row.payload));
    } else {
      queuedIceCandidates.push({ callId: row.call_id, payload: row.payload });
      if (queuedIceCandidates.length > 100) queuedIceCandidates.shift();
    }
    return;
  }

  if (row.signal_type === "offer") {
    if (handledIncomingCallIds.has(row.call_id)) return;
    handledIncomingCallIds.add(row.call_id);
    if (handledIncomingCallIds.size > 100) {
      handledIncomingCallIds.delete(handledIncomingCallIds.values().next().value);
    }
    if (currentCall) {
      // Reject the second incoming call without touching the already active call.
      try {
        await sendCallSignal(row.sender_id, row.call_id, "busy", null, row.chat_id);
      } catch (error) {
        console.warn("Busy call response:", error?.message || error);
      }
      return;
    }
    activeChat = row.chat_id;
    activeChatType = "private";
    visible("homeScreen", false);
    visible("bottomNav", false);
    visible("chatScreen", true);
    ["voiceCallBtn","videoCallBtn"].forEach(id => { if ($(id)) $(id).classList.remove("hidden"); });
    const { data: profile } = await db.from("profiles")
      .select("full_name").eq("id", row.sender_id).maybeSingle();
    const caller = profile?.full_name || "ICHU CHAT അംഗം";
    row.caller_name = caller;
    const accept = await showIncomingCallPrompt(caller, row.payload?.mode === "video" ? "video" : "voice");
    if (!accept) {
      currentCall = { id: row.call_id, chatId: row.chat_id, peerId: row.sender_id };
      try { await sendCallSignal(row.sender_id, row.call_id, "reject"); } catch (_) {}
      await updateCallHistory("missed");
      currentCall = null;
      return;
    }
    await acceptIncomingCall(row);
    return;
  }
  if (!currentCall || row.call_id !== currentCall.id) return;
  if (row.signal_type === "answer" && callPC) {
    stopIncomingRingtone();
    currentCall.answeredAt = new Date().toISOString();
    await updateCallHistory("answered", currentCall.answeredAt);
    await callPC.setRemoteDescription(new RTCSessionDescription(row.payload.description));
    for (const queued of queuedIceCandidates.splice(0)) {
      if (queued.callId === currentCall.id) await callPC.addIceCandidate(new RTCIceCandidate(queued.payload));
    }
  } else if (["reject","hangup","busy"].includes(row.signal_type)) {
    const finalStatus = row.signal_type === "reject" ? "declined" : row.signal_type === "busy" ? "busy" : (currentCall.answeredAt ? "completed" : "missed");
    await updateCallHistory(finalStatus);
    closeCallMedia();
    note(row.signal_type === "busy" ? "മറ്റേ അംഗം മറ്റൊരു കോളിലാണ്" :
      row.signal_type === "reject" ? "കോൾ നിരസിച്ചു" : "കോൾ അവസാനിച്ചു");
  }
}
async function pollPendingCallOffers() {
  if (!me || callSignalPollBusy) return;
  callSignalPollBusy = true;
  try {
    const cutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();

    // Recover answer/ICE/end events for either side of an active call.
    if (currentCall) {
      const { data: responses, error: responseError } = await db.from("call_signals")
        .select("*")
        .eq("receiver_id", me.id)
        .eq("call_id", currentCall.id)
        .in("signal_type", ["answer", "ice", "reject", "hangup", "busy"])
        .gte("created_at", cutoff)
        .order("created_at", { ascending: true })
        .limit(120);
      if (responseError) {
        console.warn("Call response fallback check:", responseError.message);
      } else {
        for (const response of (responses || [])) {
          await handleCallSignal(response);
          if (!currentCall) break;
        }
      }
      return;
    }

    const { data: pendingOffers, error } = await db.from("call_signals")
      .select("*")
      .eq("receiver_id", me.id)
      .eq("signal_type", "offer")
      .gte("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(10);
    if (error) {
      console.warn("Call offer fallback check:", error.message);
      return;
    }
    for (const offer of (pendingOffers || [])) {
      if (!currentCall && !handledIncomingCallIds.has(offer.call_id)) {
        await handleCallSignal(offer);
      }
    }
  } catch (error) {
    console.warn("Call signal fallback:", error.message);
  } finally {
    callSignalPollBusy = false;
  }
}
async function startCallSignals() {
  if (!me) return;
  if (callSignalPollTimer) clearInterval(callSignalPollTimer);
  if (callSignalsChannel) await db.removeChannel(callSignalsChannel);
  callSignalsChannel = db.channel("ichu-call-signals-" + me.id)
    .on("postgres_changes", {
      event: "INSERT", schema: "public", table: "call_signals",
      filter: "receiver_id=eq." + me.id
    }, event => handleCallSignal(event.new).catch(error => {
      console.error("Call signal:", error);
      note("കോൾ സിഗ്നൽ പിശക്: " + error.message);
    }))
    .subscribe(status => {
      callSignalsStatus = status;
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn("Call Realtime status:", status);
      }
    });

  // Realtime is the fast path. A short polling fallback recovers events if
  // the WebView websocket sleeps or briefly disconnects.
  // Realtime is the normal fast path. Poll only as a fallback, or while a call
  // is active to recover missed answer/ICE/end events on sleeping WebViews.
  callSignalPollTimer = setInterval(() => {
    if ((document.visibilityState !== "hidden" || currentCall)
        && (callSignalsStatus !== "SUBSCRIBED" || currentCall)) {
      pollPendingCallOffers();
    }
  }, 2500);
  // Run one immediate check after the subscription is established.
  await pollPendingCallOffers();
}
async function endCall() {
  if (currentCall) {
    await updateCallHistory(currentCall.answeredAt ? "completed" : "cancelled");
    try { await sendCallSignal(currentCall.peerId, currentCall.id, "hangup"); } catch (error) {
      console.warn("End call signal:", error.message);
    }
    try {
      await db.from("call_signals").delete().eq("call_id", currentCall.id);
    } catch (_) {}
  }
  closeCallMedia();
}

window.addEventListener("ichuNativeAppResume", () => {
  if (!me) return;
  if (callSignalsChannel) db.removeChannel(callSignalsChannel).catch(() => {});
  startCallSignals().catch(error => console.warn("Call channel resume:", error.message));
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && me) pollPendingCallOffers();
});
window.addEventListener("online", () => {
  if (me) startCallSignals().catch(error => console.warn("Call channel reconnect:", error.message));
});

/* NAVIGATION */

document.addEventListener("click", async e => {
  const addHomeStatus = e.target.closest("[data-home-add-status]");
  if (addHomeStatus) {
    const ownStatus = [...loadedStatusesById.values()].find(s => s.user_id === me?.id);
    if (ownStatus) openStatusViewer(ownStatus.id);
    else $("addStatusBtn")?.click();
    return;
  }
  const homeStatus = e.target.closest("[data-view-status]");
  if (homeStatus) {
    openStatusViewer(homeStatus.dataset.viewStatus);
    return;
  }

  const speedButton = e.target.closest("[data-voice-speed]");
  if (speedButton) {
    const player = speedButton.closest(".voice-player");
    const audio = player?.querySelector("audio");
    if (audio) {
      const rates = [1, 1.5, 2];
      const current = rates.indexOf(audio.playbackRate);
      const next = rates[(current + 1) % rates.length];
      audio.playbackRate = next;
      speedButton.textContent = next + "x";
      speedButton.setAttribute("aria-label", "Playback speed " + next + "x");
    }
    return;
  }
  const changeProfilePhoto = e.target.closest("[data-profile-change-photo]");
  if (changeProfilePhoto) { e.preventDefault(); return $("profilePhotoInput")?.click(); }
  const removeProfilePhotoButton = e.target.closest("[data-profile-remove-photo]");
  if (removeProfilePhotoButton) { e.preventDefault(); return removeProfilePhoto(); }
  const photo = e.target.closest("[data-view-photo]");
  if (photo) { e.preventDefault(); return showPhoto(photo.dataset.viewPhoto); }

  const tab = e.target.closest("[data-tab]");
  if (tab && me) {
    const name = tab.dataset.tab;
    showTab(name);
    if (name === "status") await loadStatuses();
    if (name === "calls") await loadCallHistory();
    if (name === "profile") await loadProfile();
    applyLanguage();
    return;
  }

  const memberProfile = e.target.closest("[data-member-profile]");
  if (memberProfile) {
    // A member name inside a chat-list row must open that chat.
    // Profile details remain available where the name is not inside a chat row.
    const chatRow = memberProfile.closest("[data-open]");
    if (chatRow) {
      e.preventDefault();
      return openChat(chatRow.dataset.open, chatRow.dataset.title, chatRow.dataset.type);
    }
    e.preventDefault();
    e.stopPropagation();
    return openMemberProfile(memberProfile.dataset.memberProfile);
  }

  const open = e.target.closest("[data-open]");
  if (open) return openChat(
    open.dataset.open, open.dataset.title, open.dataset.type
  );

  const translation = e.target.closest("[data-translate-message]");
  if (translation) return translateMessage(translation);

  const replyButton = e.target.closest("[data-reply]");
  if (replyButton) return setReplyTarget(replyButton.dataset.reply);

  const approveButton = e.target.closest("[data-community-approve]");
  if (approveButton) return moderateCommunityMessage(approveButton.dataset.communityApprove, "approve");
  const rejectButton = e.target.closest("[data-community-reject]");
  if (rejectButton) return moderateCommunityMessage(rejectButton.dataset.communityReject, "reject");

  const editButton = e.target.closest("[data-edit-message]");
  if (editButton) return editOwnMessage(editButton.dataset.editMessage);

  const deleteButton = e.target.closest("[data-delete-message]");
  if (deleteButton) return deleteOwnMessage(deleteButton.dataset.deleteMessage);

  const shareButton = e.target.closest("[data-share-message]");
  if (shareButton) return shareMessageExternally(shareButton.dataset.shareMessage);

  const forwardButton = e.target.closest("[data-forward]");
  if (forwardButton) return openForwardPicker(forwardButton.dataset.forward);

  const incomingShareChat = e.target.closest("[data-share-target-chat]");
  if (incomingShareChat) return sendIncomingShareToChat(incomingShareChat.dataset.shareTargetChat);

  const forwardChat = e.target.closest("[data-forward-chat]");
  if (forwardChat) return forwardMessageToChat(forwardChat.dataset.forwardChat);

  const reaction = e.target.closest("[data-react]");
  if (reaction) return react(reaction.dataset.react, reaction.dataset.reaction || "❤️");
});

/* BUTTONS */
$("ichuMeetOpenBtn")?.addEventListener("click",openIchuMeetPage);
$("ichuMeetBackBtn")?.addEventListener("click",closeIchuMeetPage);
$("ichuMeetCreateBtn")?.addEventListener("click",createIchuMeeting);
$("ichuMeetJoinBtn")?.addEventListener("click",joinIchuMeetingFromInput);
$("ichuMeetCopyBtn")?.addEventListener("click",copyIchuMeetingInvite);
$("ichuMeetShareBtn")?.addEventListener("click",shareIchuMeetingInvite);
$("ichuMeetRoomInput")?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();joinIchuMeetingFromInput();}});


$("memberProfileContent")?.addEventListener("click", async event => {
  const button = event.target?.closest?.("[data-member-profile-chat]");
  if (!button || !me) return;
  const member = {id:button.dataset.memberProfileChat,full_name:button.dataset.memberProfileName,username:button.dataset.memberProfileUsername};
  visible("memberProfileModal", false);
  await openMemberPrivateChat(member);
});
$("closeMemberProfileBtn")?.addEventListener("click", () => visible("memberProfileModal", false));
$("memberProfileModal")?.addEventListener("click", event => {
  if (event.target?.id === "memberProfileModal") visible("memberProfileModal", false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && $("memberProfileModal") && !$("memberProfileModal").classList.contains("hidden")) {
    visible("memberProfileModal", false);
  }
  if ((event.key === "Enter" || event.key === " ") && event.target?.matches?.("[data-member-profile]")) {
    event.preventDefault();
    const chatRow = event.target.closest("[data-open]");
    if (chatRow && me) {
      openChat(chatRow.dataset.open, chatRow.dataset.title, chatRow.dataset.type)
        .catch(error => note("ചാറ്റ് തുറക്കാനായില്ല: " + (error?.message || "വീണ്ടും ശ്രമിക്കുക")));
    } else {
      openMemberProfile(event.target.dataset.memberProfile);
    }
  }
});

$("registerBtn")?.addEventListener("click", register);
$("cancelRegisterBtn")?.addEventListener("click", cancelRegistration);
$("logoutBtn")?.addEventListener("click", logout);
$("profilePhotoInput")?.addEventListener("change", e => openProfileCropper(e.target.files?.[0]));
$("profileInfo")?.addEventListener("click", event => {
  if (event.target?.closest?.("#profileShareBtn")) shareMyProfile();
  if (event.target?.closest?.("#profileCopyBtn")) copyMyProfileLink();
});
initProfileCropper();
$("chatHeaderAvatar")?.addEventListener("click", () => {
  const url = $("chatHeaderAvatar")?.dataset.viewPhoto;
  if (url) showPhoto(url);
});
$("closePhotoViewer")?.addEventListener("click", closePhoto);
$("photoViewer")?.addEventListener("click", e => { if (e.target.id === "photoViewer") closePhoto(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closePhoto(); });
$("publicChatBtn")?.addEventListener("click", openCommunityPage);
$("communityBackBtn")?.addEventListener("click", closeCommunityPage);
$("communityLaterBtn")?.addEventListener("click", closeCommunityPage);
$("joinCommunityBtn")?.addEventListener("click", publicChat);
$("findCommunityMembersBtn")?.addEventListener("click", findCommunityMembers);
$("searchBtn")?.addEventListener("click", () => searchMember());
$("phoneSearch")?.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); searchMember(); } });
$("pickContactBtn")?.addEventListener("click", () => {
  const menu = $("contactsMenu");
  if (menu) visible("contactsMenu", menu.classList.contains("hidden"));
});
$("findSavedContactsBtn")?.addEventListener("click", () => {
  visible("contactsMenu", false);
  pickContactForChat();
});
$("refreshContactsBtn")?.addEventListener("click", () => {
  visible("contactsMenu", false);
  refreshSavedContacts();
});
$("settingsPickContactBtn")?.addEventListener("click", pickContactForChat);
$("contactVcfInput")?.addEventListener("change", e => {
  importContactVcf(e.target.files?.[0]);
  e.target.value = "";
});
window.addEventListener("ichuNativeContactsPermissionResult", () => {
  if (!me) return;
  if (window.AndroidContacts?.hasPermission?.()) refreshSavedContacts();
  else note("കോൺടാക്ടുകൾ കാണിക്കാൻ Android Contacts അനുമതി ആവശ്യമാണ്.");
});
window.addEventListener("ichuNativeAppResume", () => {
  if (me && window.AndroidContacts?.hasPermission?.() && !$("syncedContacts")?.classList.contains("hidden")) refreshSavedContacts();
});
$("syncedContactsList")?.addEventListener("click", event => {
  const button = event.target.closest("[data-contact-phone]");
  if (button) searchMember(button.dataset.contactPhone);
});
$("createGroupBtn")?.addEventListener("click", createGroup);
$("homeAddStatusBtn")?.addEventListener("click", () => $("addStatusBtn")?.click());
$("addStatusBtn")?.addEventListener("click", () => openStatusComposer("text"));
$("statusImageInput")?.addEventListener("change", e => previewStatusFile(e.target.files?.[0]));
$("statusVideoInput")?.addEventListener("change", e => previewStatusFile(e.target.files?.[0]));
$("statusComposerText")?.addEventListener("input", updateStatusComposerMode);
$("publishStatusBtn")?.addEventListener("click", publishStatus);
$("closeStatusComposerBtn")?.addEventListener("click", () => visible("statusComposer", false));
$("cancelStatusComposerBtn")?.addEventListener("click", () => visible("statusComposer", false));
document.addEventListener("click", event => {
  const mode = event.target.closest("[data-status-mode]");
  if (mode) {
    const next = mode.dataset.statusMode;
    if (next === "image") { statusDraftMode = "image"; updateStatusComposerMode(); $("statusImageInput")?.click(); return; }
    if (next === "video") { statusDraftMode = "video"; updateStatusComposerMode(); $("statusVideoInput")?.click(); return; }
    statusDraftMode = "text"; statusDraftFile = null; updateStatusComposerMode(); return;
  }
  const color = event.target.closest("[data-status-color]");
  if (color) {
    statusDraftColor = color.dataset.statusColor;
    document.querySelectorAll("[data-status-color]").forEach(button => button.classList.toggle("active", button === color));
    updateStatusComposerMode();
    return;
  }
  const open = event.target.closest("[data-open-status]");
  if (open) return openStatusComposer(open.dataset.openStatus);
  const card = event.target.closest("[data-view-status]");
  if (card) {
    const statusId = card.dataset.viewStatus;
    $("statusViewer").dataset.statusId = statusId;
    return openStatusViewer(statusId);
  }
  if (event.target.closest("#closeStatusViewerBtn")) return visible("statusViewer", false);
  if (event.target.closest("#deleteViewedStatusBtn")) return deleteViewedStatus();
});
$("communityAudienceType")?.addEventListener("change", async event => {
  const type = event.target.value;
  const valueInput = $("communityAudienceValue");
  if (!valueInput) return;
  if (type === "all") {
    valueInput.value = "";
    visible("communityAudienceValue", false);
    return;
  }
  const placeholders = {
    country: t("countryLabel") + "…",
    language: t("languagesLabel") + "…",
    state: t("stateLabel") + "…",
    district: t("districtLabel") + "…",
    city: t("cityLabel") + "…"
  };
  valueInput.placeholder = placeholders[type] || t("audienceValuePlaceholder");
  visible("communityAudienceValue", true);
  try {
    const { data } = await db.from("community_member_preferences").select("country_name,language_name,state_name,district_name,city_name").eq("user_id", me.id).maybeSingle();
    const key = {country:"country_name",language:"language_name",state:"state_name",district:"district_name",city:"city_name"}[type];
    if (data?.[key]) valueInput.value = data[key];
    else valueInput.focus();
  } catch (_) { valueInput.focus(); }
});
$("messageForm")?.addEventListener("submit", sendMessage);
$("messageSearchInput")?.addEventListener("input", filterChatMessages);
const chatMessageInput = $("messageInput");
function resizeChatMessageInput() {
  if (!chatMessageInput) return;
  chatMessageInput.style.setProperty("height", "auto", "important");
  const maxHeight = Math.min(168, Math.round(window.innerHeight * 0.24));
  const nextHeight = Math.min(chatMessageInput.scrollHeight, maxHeight);
  chatMessageInput.style.setProperty("height", Math.max(56, nextHeight) + "px", "important");
  chatMessageInput.style.overflowY = chatMessageInput.scrollHeight > maxHeight ? "auto" : "hidden";
}
chatMessageInput?.addEventListener("input", () => {
  resizeChatMessageInput();
  if (!activeChat || !realtime) return;
  sendTypingState(true);
  if (typingStopTimer) clearTimeout(typingStopTimer);
  typingStopTimer = setTimeout(() => sendTypingState(false), 1600);
});
chatMessageInput?.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    $("messageForm")?.requestSubmit();
  }
});
window.addEventListener("resize", resizeChatMessageInput);
$("cancelReplyBtn")?.addEventListener("click", clearReplyTarget);
$("cancelForwardBtn")?.addEventListener("click", () => {
  visible("forwardPicker", false);
  forwardingMessageId = null;
});
$("pollComposerForm")?.addEventListener("submit", submitChatPoll);
$("cancelPollComposerBtn")?.addEventListener("click", () => visible("pollComposer", false));
$("pollComposer")?.addEventListener("click", event => {
  if (event.target.id === "pollComposer") visible("pollComposer", false);
});
$("attachFileBtn")?.addEventListener("click", openAttachmentMenu);
$("stickerPicker")?.addEventListener("click", event => {
  const sticker = event.target.closest("[data-sticker]");
  if (sticker) return sendSticker(sticker.dataset.sticker);
  if (event.target.closest("[data-sticker-close]")) {
    clearPhotoStickerPreview();
    visible("stickerPicker", false);
  }
  if (event.target.closest("[data-sticker-create]")) $("stickerPhotoInput")?.click();
  if (event.target.closest("[data-sticker-cancel]")) clearPhotoStickerPreview();
  if (event.target.closest("[data-sticker-send]")) sendPhotoSticker();
});
$("stickerPicker")?.addEventListener("change", event => {
  if (event.target.id === "stickerPhotoInput") createPhotoSticker(event.target.files?.[0]);
});
$("attachmentMenu")?.addEventListener("click", event => {
  const action = event.target.closest("[data-attach-action]")?.dataset.attachAction;
  if (!action) return;
  if (action === "location") shareCurrentLocation();
  else if (action === "poll") createChatPoll();
  else if (action === "contact") shareChatContact();
  else if (action === "sticker") openStickerPicker();
  else if (action === "link") sendChatLink();
  else {
    closeAttachmentMenu();
    const input = $("chatFileInput");
    if (!input) return;
    input.removeAttribute("capture");
    if (action === "camera") {
      input.accept = "image/*";
      input.setAttribute("capture", "environment");
    } else if (action === "gallery") {
      input.accept = "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";
    } else {
      input.accept = "application/pdf,text/plain,text/csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx";
    }
    input.click();
  }
});
$("messages")?.addEventListener("click", event => {
  const vote = event.target.closest("[data-poll-vote]");
  if (vote && !vote.disabled) voteInPoll(vote.dataset.pollVote, Number(vote.dataset.pollOption));
});
$("chatFileInput")?.addEventListener("change", e => {
  const file = e.target.files?.[0];
  if (!file) return;
  const spec = CHAT_FILE_TYPES[file.type];
  if (spec?.type === "image") openProfileCropper(file, "chat");
  else uploadChatAttachment(file);
});
$("voiceTypingBtn")?.addEventListener("click", startVoiceTyping);
$("vtVoiceTyping")?.addEventListener("change", e => { saveVoiceTranslationPreference("voiceTyping", e.target.checked); if (!e.target.checked && voiceTypingRecognition) { try { voiceTypingRecognition.stop(); } catch (_) {} } });
$("vtTypingIndicator")?.addEventListener("change", e => { saveVoiceTranslationPreference("typingIndicator", e.target.checked); if (!e.target.checked) sendTypingState(false); });
$("vtTranslation")?.addEventListener("change", e => { saveVoiceTranslationPreference("translation", e.target.checked); if (activeChat) loadMessages().catch(err => console.warn("Refresh translation controls:", err)); });
$("voiceRecordBtn")?.addEventListener("click", toggleVoiceRecording);
$("voiceCallBtn")?.addEventListener("click", () => startCall("voice"));
$("videoCallBtn")?.addEventListener("click", () => startCall("video"));
$("endCallBtn")?.addEventListener("click", endCall);

$("backBtn")?.addEventListener("click", async () => {
  chatOpenToken++;
  const previousChannel = realtime;
  realtime = null;
  if (previousChannel) db.removeChannel(previousChannel).catch(error => console.warn("Close chat channel:", error?.message || error));
  activeChat = null;
  activeChatType = null;
  visible("chatScreen", false);
  visible("homeScreen", true);
  visible("bottomNav", true);
  await refreshHome();
});

const ICHU_ANDROID_VERSION = "1.0.12";
function compareAppVersions(a, b) {
  const aa = String(a || "").match(/\d+/g)?.map(Number) || [0];
  const bb = String(b || "").match(/\d+/g)?.map(Number) || [0];
  for (let i = 0; i < Math.max(aa.length, bb.length); i++) {
    const diff = (aa[i] || 0) - (bb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}
async function checkForAppUpdate() {
  const button = $("checkAppUpdateBtn");
  const status = $("appUpdateStatus");
  const download = $("downloadAppUpdateLink");
  const say = key => t(key) || key;
  if (button) button.disabled = true;
  if (download) { download.classList.add("hidden"); download.removeAttribute("href"); }
  if (status) status.textContent = say("checkingUpdates");
  try {
    const response = await fetch("https://api.github.com/repos/ichunetckd/ichu-chat/releases/latest", {
      cache: "no-store", headers: { Accept: "application/vnd.github+json" }
    });
    if (!response.ok) throw new Error("Release check failed: " + response.status);
    const release = await response.json();
    const latest = String(release.tag_name || "").match(/\d+(?:\.\d+){1,3}/)?.[0];
    const apk = (release.assets || []).find(asset => asset.name?.toLowerCase().endsWith(".apk"));
    if (!latest || !apk?.browser_download_url) throw new Error("Latest APK is not published");
    if (compareAppVersions(latest, ICHU_ANDROID_VERSION) > 0) {
      if (status) status.textContent = say("updateAvailable") + " v" + latest;
      if (download) { download.href = apk.browser_download_url; download.classList.remove("hidden"); }
    } else if (status) {
      status.textContent = say("updateCurrent") + " (v" + ICHU_ANDROID_VERSION + ")";
    }
  } catch (error) {
    console.warn("ICHU CHAT update check:", error);
    if (status) status.textContent = say("updateCheckFailed");
  } finally {
    if (button) button.disabled = false;
  }
}

function openShareSiteModal() {
  const modal = $("shareSiteModal");
  if (modal) modal.classList.remove("hidden");
}
function closeShareSiteModal() {
  $("shareSiteModal")?.classList.add("hidden");
}
async function copyIchuChatLink() {
  const url = "https://ichunetckd.github.io/ichu-chat/";
  const status = $("shareSiteStatus");
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const field = document.createElement("textarea");
      field.value = url; field.style.position = "fixed"; field.style.opacity = "0";
      document.body.appendChild(field); field.select();
      const ok = document.execCommand("copy"); field.remove();
      if (!ok) throw new Error("Copy command failed");
    }
    if (status) status.textContent = "✓ ലിങ്ക് കോപ്പി ചെയ്തു. ഇനി അയക്കാം.";
    note("ICHU CHAT ലിങ്ക് കോപ്പി ചെയ്തു.");
  } catch (error) {
    if (status) status.textContent = "ലിങ്ക്: " + url;
    note("ലിങ്ക് കോപ്പി ചെയ്യാനായില്ല. മുകളിലെ ലിങ്ക് ഉപയോഗിക്കുക.");
  }
}
async function shareIchuChatSite(method = "native") {
  const url = "https://ichunetckd.github.io/ichu-chat/";
  const message = "ICHU CHAT — Connect Beyond Limits. സൗജന്യമായി ചാറ്റ് ചെയ്യാനും സുഹൃത്തുക്കളുമായി ബന്ധപ്പെടാനും ഇവിടെ സന്ദർശിക്കൂ: " + url;
  const encoded = encodeURIComponent(message);
  if (method === "whatsapp") { window.open("https://wa.me/?text=" + encoded, "_blank", "noopener"); return; }
  if (method === "telegram") { window.open("https://t.me/share/url?url=" + encodeURIComponent(url) + "&text=" + encodeURIComponent("ICHU CHAT — Connect Beyond Limits"), "_blank", "noopener"); return; }
  if (method === "sms") { window.location.href = "sms:?body=" + encoded; return; }
  if (navigator.share) {
    try { await navigator.share({title:"ICHU CHAT · Connect Beyond Limits", text:message, url}); return; }
    catch (error) { if (error?.name === "AbortError") return; }
  }
  await copyIchuChatLink();
}
$("shareSiteBtn")?.addEventListener("pointerdown", event => { event.preventDefault(); openShareSiteModal(); });
$("shareSiteBtn")?.addEventListener("click", event => { if (event.detail === 0) openShareSiteModal(); });
$("closeShareSiteBtn")?.addEventListener("click", closeShareSiteModal);
$("shareSiteModal")?.addEventListener("click", event => {
  if (event.target === $("shareSiteModal")) closeShareSiteModal();
  const action = event.target.closest("[data-site-share]");
  if (action) shareIchuChatSite(action.dataset.siteShare);
});
$("copyShareSiteLinkBtn")?.addEventListener("click", copyIchuChatLink);

$("refreshBtn")?.addEventListener("click", async () => {
  const btn = $("refreshBtn");
  if (!me) {
    window.location.reload();
    return;
  }
  if (btn?.disabled) return;
  if (btn) { btn.disabled = true; btn.classList.add("is-refreshing"); }
  try {
    await refreshHome();
    if (activeChat && activeChatType) {
      await loadMessages();
    }
  } catch (error) {
    console.error("Refresh failed:", error);
    note(t("refreshFailed") || "Refresh failed. Please try again.");
  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove("is-refreshing"); }
  }
});

function closeSettingsAccordions(except = null) {
  document.querySelectorAll("#settingsScreen .settings-accordion").forEach(section => {
    if (section === except) return;
    const trigger = section.querySelector(".settings-accordion-trigger");
    const body = section.querySelector(".settings-accordion-body");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    if (body) body.hidden = true;
    section.classList.remove("is-open");
  });
}
$("settingsScreen")?.addEventListener("click", event => {
  const shortcut = event.target.closest(".settings-shortcuts a");
  if (shortcut) {
    const id = (shortcut.getAttribute("href") || "").slice(1);
    const section = id ? document.getElementById(id) : null;
    if (!section?.classList.contains("settings-accordion")) return;
    event.preventDefault();
    closeSettingsAccordions(section);
    const trigger = section.querySelector(".settings-accordion-trigger");
    const body = section.querySelector(".settings-accordion-body");
    if (trigger && body) {
      trigger.setAttribute("aria-expanded", "true");
      body.hidden = false;
      section.classList.add("is-open");
      section.scrollIntoView({behavior:"smooth", block:"start"});
    }
    return;
  }
  const trigger = event.target.closest(".settings-accordion-trigger");
  if (!trigger) return;
  const section = trigger.closest(".settings-accordion");
  const body = section?.querySelector(".settings-accordion-body");
  if (!section || !body) return;
  const willOpen = body.hidden;
  closeSettingsAccordions(section);
  body.hidden = !willOpen;
  trigger.setAttribute("aria-expanded", String(willOpen));
  section.classList.toggle("is-open", willOpen);
});

$("settingsBtn")?.addEventListener("click", openSettings);
$("checkAppUpdateBtn")?.addEventListener("click", checkForAppUpdate);
$("downloadAppUpdateLink")?.addEventListener("click", event => {
  const bridge = window.AndroidUpdateBridge;
  if (!bridge || typeof bridge.downloadAndInstall !== "function") return;
  event.preventDefault();
  const status = $("appUpdateStatus");
  try {
    const result = bridge.downloadAndInstall(event.currentTarget.href);
    if (status) {
      if (result === "downloading") status.textContent = "പുതിയ പതിപ്പ് ഡൗൺലോഡ് ചെയ്യുന്നു… പൂർത്തിയായാൽ ഇൻസ്റ്റാൾ ചെയ്യാം.";
      else if (result === "permission_required") status.textContent = "ICHU CHAT-ന് പുതിയ പതിപ്പ് ഇൻസ്റ്റാൾ ചെയ്യാനുള്ള അനുമതി നൽകുക. തിരികെ വന്ന് അപ്ഡേറ്റ് വീണ്ടും അമർത്തുക.";
      else status.textContent = "അപ്ഡേറ്റ് ആരംഭിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.";
    }
  } catch (error) {
    console.warn("ICHU CHAT native update:", error);
    if (status) status.textContent = "അപ്ഡേറ്റ് ആരംഭിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.";
  }
});
$("appLanguage")?.addEventListener("change", e => chooseAppLanguage(e.target.value));
$("privacyLastSeen")?.addEventListener("change", e => savePrivacyPreference("privacy_last_seen", e.target.checked));
$("privacyReadReceipts")?.addEventListener("change", e => savePrivacyPreference("privacy_read_receipts", e.target.checked));
$("privacyNotificationPreview")?.addEventListener("change", e => savePrivacyPreference("privacy_notification_preview", e.target.checked));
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
$("changeGroupPhotoBtn")?.addEventListener("click", () => $("groupPhotoInput")?.click());
$("groupPhotoInput")?.addEventListener("change", e => {
  uploadGroupPhoto(e.target.files?.[0]);
  e.target.value = "";
});
$("removeGroupPhotoBtn")?.addEventListener("click", removeGroupPhoto);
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
    await syncPushButtonState();
    applyLanguage();
  } catch (e) {
    note("ആപ്പ് ആരംഭിക്കാൻ കഴിഞ്ഞില്ല: " + e.message);
  }
}

startApp();

// Keep the last-seen timestamp fresh while active and update it when leaving the page.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") updateLastSeen();
});
window.addEventListener("pagehide", () => {
  if (me && privacyPrefs.lastSeen !== false) db.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", me.id);
});

/* PWA SERVICE WORKER */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .then(registration => console.info("ICHU CHAT service worker ready", registration.scope))
      .catch(error => console.warn("ICHU CHAT service worker registration failed:", error));
  });
}


/* FIREBASE CLOUD MESSAGING - DEVICE PUSH REGISTRATION */
const ICHU_FIREBASE_CONFIG = {
  apiKey: "AIzaSyA8zIVgGPrM8KQnpkAhaM-V9i7rjOsi0mw",
  authDomain: "ichu-chat.firebaseapp.com",
  databaseURL: "https://ichu-chat-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ichu-chat",
  storageBucket: "ichu-chat.firebasestorage.app",
  messagingSenderId: "1011612051726",
  appId: "1:1011612051726:web:45eae0b78871ab092e0f5f",
  measurementId: "G-3HHMK5C8S4"
};
const ICHU_FCM_VAPID_KEY = "BGdlkoyACsMfZMexSj04M1ooU2wyDe5YPdPgp4Hb1ebf252XzkC_v8hztPxMBFvvpdZ91E2b9ZKrdXQwYKW5dNA";

async function syncPushButtonState() {
  const button = $("enablePushBtn");
  const status = $("pushStatus");
  if (!button || !me) return;

  if (!("Notification" in window) || !("serviceWorker" in navigator) ||
      Notification.permission !== "granted" || !window.firebase?.messaging) {
    button.textContent = "🔔 അറിയിപ്പുകൾ / Incoming Call Alerts ഓൺ ചെയ്യുക";
    if (status) status.textContent = ("Notification" in window && Notification.permission === "denied")
      ? "ബ്രൗസർ ക്രമീകരണത്തിൽ ICHU CHAT അറിയിപ്പുകൾ Allow ചെയ്യുക."
      : "ഈ ഫോണിൽ അറിയിപ്പുകൾ ഓൺ ചെയ്യാൻ ഒരിക്കൽ അമർത്തുക.";
    return;
  }

  try {
    if (!firebase.apps.length) firebase.initializeApp(ICHU_FIREBASE_CONFIG);
    const registration = await navigator.serviceWorker.ready;
    const token = await firebase.messaging().getToken({
      vapidKey: ICHU_FCM_VAPID_KEY,
      serviceWorkerRegistration: registration
    });
    if (!token) throw new Error("Token unavailable");
    // Refresh this device's current FCM token on every signed-in app start.
    // This recovers automatically when Firebase rotates a token.
    const { error } = await db.from("push_subscriptions").upsert({
      user_id: me.id,
      fcm_token: token,
      device_name: (navigator.userAgent || "Android device").slice(0, 180),
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id,fcm_token" });
    if (error) throw error;

    button.textContent = "✅ അറിയിപ്പുകൾ ഓൺ ആണ്";
    if (status) status.textContent = "ഈ ഫോണിന്റെ അറിയിപ്പ് രജിസ്ട്രേഷൻ പുതുക്കി.";
  } catch (error) {
    console.warn("ICHU push status check:", error.message);
    button.textContent = "🔔 അറിയിപ്പുകൾ വീണ്ടും ക്രമീകരിക്കുക";
    if (status) status.textContent = "അറിയിപ്പ് നില പരിശോധിക്കാനായില്ല. വീണ്ടും ഓൺ ചെയ്യാം.";
  }
}

async function enablePushNotifications() {
  const button = $("enablePushBtn");
  const status = $("pushStatus");
  if (!me) return note("അറിയിപ്പുകൾ ഓൺ ചെയ്യാൻ ആദ്യം ലോഗിൻ ചെയ്യുക.");
  if (!("serviceWorker" in navigator) || !("Notification" in window)) {
    if (status) status.textContent = "ഈ ബ്രൗസറിൽ Push Notification പിന്തുണ ലഭ്യമല്ല.";
    return;
  }
  if (!window.firebase?.messaging) {
    if (status) status.textContent = "Firebase Messaging ലോഡ് ആയിട്ടില്ല. പേജ് പുതുക്കി വീണ്ടും ശ്രമിക്കുക.";
    return;
  }

  if (button) { button.disabled = true; button.textContent = "ദയവായി കാത്തിരിക്കുക…"; }
  try {
    const permission = Notification.permission === "default"
      ? await Notification.requestPermission()
      : Notification.permission;
    if (permission !== "granted") {
      if (status) status.textContent = "Notification അനുമതി ലഭിച്ചില്ല. Chrome Site Settings-ൽ Notifications Allow ചെയ്യുക.";
      return;
    }

    if (!firebase.apps.length) firebase.initializeApp(ICHU_FIREBASE_CONFIG);
    const messaging = firebase.messaging();
    const registration = await navigator.serviceWorker.ready;
    const token = await messaging.getToken({
      vapidKey: ICHU_FCM_VAPID_KEY,
      serviceWorkerRegistration: registration
    });
    if (!token) throw new Error("Firebase Token ലഭിച്ചില്ല. വീണ്ടും ശ്രമിക്കുക.");

    const { error } = await db.from("push_subscriptions").upsert({
      user_id: me.id,
      fcm_token: token,
      device_name: (navigator.userAgent || "Android device").slice(0, 180),
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id,fcm_token" });
    if (error) throw error;

    if (status) status.textContent = "✅ ഈ ഫോണിൽ അറിയിപ്പുകൾ രജിസ്റ്റർ ചെയ്തു. Incoming Call Alerts ലഭിക്കാൻ തയ്യാറാണ്.";
    if (button) button.textContent = "✅ അറിയിപ്പുകൾ ഓൺ ചെയ്തു";
  } catch (error) {
    console.error("ICHU push registration failed:", error);
    if (status) status.textContent = "അറിയിപ്പ് ക്രമീകരണം പരാജയപ്പെട്ടു: " + (error.message || "Unknown error");
    note("Push setup: " + (error.message || "Unknown error"));
  } finally {
    if (button && !button.textContent.includes("ഓൺ ചെയ്തു")) {
      button.disabled = false;
      button.textContent = "🔔 അറിയിപ്പുകൾ വീണ്ടും ശ്രമിക്കുക";
    }
  }
}

$("enablePushBtn")?.addEventListener("click", enablePushNotifications);


/* ICHU CHAT: free, user-confirmed SMS composer (no SMS gateway). */
$("ichuSmsComposeBtn")?.addEventListener("click", () => {
  const phone = String($("ichuSmsPhone")?.value || "").trim();
  const message = String($("ichuSmsMessage")?.value || "").trim();
  const status = $("ichuSmsStatus");
  const digits = phone.replace(/[^0-9+]/g, "");
  if (!digits || digits.replace(/\D/g, "").length < 6) {
    if (status) status.textContent = "ശരിയായ മൊബൈൽ നമ്പർ നൽകുക.";
    $("ichuSmsPhone")?.focus();
    return;
  }
  if (!message) {
    if (status) status.textContent = "അയയ്ക്കാനുള്ള സന്ദേശം എഴുതുക.";
    $("ichuSmsMessage")?.focus();
    return;
  }
  const ua = navigator.userAgent || "";
  if (!/Android|iPhone|iPad|iPod/i.test(ua)) {
    if (status) status.textContent = "SMS ആപ്പ് തുറക്കാൻ ഈ സൗകര്യം മൊബൈൽ ഫോണിൽ ഉപയോഗിക്കുക.";
    return;
  }
  const separator = /iPhone|iPad|iPod/i.test(ua) ? "&" : "?";
  const smsUrl = "sms:" + digits + separator + "body=" + encodeURIComponent(message);
  if (status) status.textContent = "ഫോണിലെ SMS ആപ്പ് തുറക്കുന്നു. അയയ്ക്കുന്നതിന് മുമ്പ് സന്ദേശം പരിശോധിച്ച് Send അമർത്തുക.";
  window.location.href = smsUrl;
});
