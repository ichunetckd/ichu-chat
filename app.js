
/* =====================================
   ICHU CHAT - APP ENGINE
   Existing Supabase database
===================================== */

const SUPABASE_URL =
  "https://vgnxiqsyupcqdojbwrlq.supabase.co";

const SUPABASE_KEY =
  "sb_publishable_1drJCBu9oa_is9CVrCZXMA_J7M3nCLB";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let currentUser = null;
let currentProfile = null;
let activeChat = null;
let activeChatTitle = "";
let publicChatId = null;
let messageChannel = null;
let registerMode = false;

/* ELEMENTS */

const $ = id => document.getElementById(id);

function note(message) {
  const box = $("toast");
  box.textContent = message;
  box.style.display = "block";

  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => {
    box.style.display = "none";
  }, 3500);
}

function escapeText(value) {
  return String(value ?? "");
}

function phoneEmail(phone) {
  return phone.replace(/\D/g, "") + "@ichuchat.invalid";
}

function phoneUsername(phone) {
  return "user" + phone.replace(/\D/g, "");
}

function showAuth() {
  $("authScreen").classList.remove("hidden");
  $("mainScreen").classList.add("hidden");
}

function showApp() {
  $("authScreen").classList.add("hidden");
  $("mainScreen").classList.remove("hidden");
}

/* REGISTER / LOGIN */

$("registerBtn").onclick = async () => {
  registerMode = !registerMode;

  $("registerFields").classList.toggle(
    "hidden",
    !registerMode
  );

  $("loginBtn").textContent =
    registerMode ? "Create Account" : "Login";

  $("registerBtn").textContent =
    registerMode ? "Back to Login" : "Create New Account";

  $("authMessage").textContent = "";
};

$("loginBtn").onclick = async () => {
  const phone = $("phone").value.trim();
  const password = $("password").value;

  if (!/^\d{10,15}$/.test(phone)) {
    $("authMessage").textContent =
      "ശരിയായ ഫോൺ നമ്പർ നൽകുക";
    return;
  }

  if (password.length < 6) {
    $("authMessage").textContent =
      "Password കുറഞ്ഞത് 6 അക്ഷരമെങ്കിലും വേണം";
    return;
  }

  $("loginBtn").disabled = true;
  $("loginBtn").textContent = "Please wait...";

  try {
    if (registerMode) {
      const name = $("fullName").value.trim();

      if (!name) {
        throw new Error("പേര് നൽകുക");
      }

      const { data, error } = await db.auth.signUp({
        email: phoneEmail(phone),
        password,
        options: {
          data: {
            full_name: name,
            username: phoneUsername(phone)
          }
        }
      });

      if (error) throw error;

      if (!data.user) {
        throw new Error("Account സൃഷ്ടിക്കാൻ കഴിഞ്ഞില്ല");
      }

      if (!data.session) {
        throw new Error(
          "Email confirmation ആവശ്യമാണ്. Supabase Auth Settings പരിശോധിക്കുക."
        );
      }

      currentUser = data.user;

      const { error: profileError } =
        await db.from("profiles").upsert({
          id: currentUser.id,
          username: phoneUsername(phone),
          full_name: name
        });

      if (profileError) throw profileError;

      note("Account വിജയകരമായി സൃഷ്ടിച്ചു!");
      await loadApp();

    } else {
      const { data, error } =
        await db.auth.signInWithPassword({
          email: phoneEmail(phone),
          password
        });

      if (error) throw error;

      currentUser = data.user;
      await loadApp();
    }

  } catch (error) {
    $("authMessage").textContent =
      error.message || "Login പരാജയപ്പെട്ടു";
  } finally {
    $("loginBtn").disabled = false;
    $("loginBtn").textContent =
      registerMode ? "Create Account" : "Login";
  }
};

/* SESSION */

async function loadApp() {
  if (!currentUser) return;

  let { data: profile, error } = await db
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  if (!profile) {
    const { data, error: insertError } =
      await db.from("profiles")
        .insert({
          id: currentUser.id,
          username:
            currentUser.user_metadata?.username ||
            "member" + currentUser.id.slice(0, 8),
          full_name:
            currentUser.user_metadata?.full_name || "ICHU Member"
        })
        .select()
        .single();

    if (insertError) throw insertError;
    profile = data;
  }

  currentProfile = profile;

  $("welcomeName").textContent =
    "Hello, " + (profile.full_name || "Member");

  $("profileInfo").innerHTML = "";

  const name = document.createElement("h3");
  name.textContent = profile.full_name || "Member";

  const username = document.createElement("p");
  username.textContent =
    "@" + (profile.username || "");

  $("profileInfo").append(name, username);

  showApp();
  showTab("chats");
  await refreshChats();
  await refreshGroups();
  await refreshStatuses();
}

/* NAVIGATION */

function showTab(tab) {
  closeChat(false);

  ["chats", "groups", "status", "profile"].forEach(name => {
    const element = $(name + "Tab");
    if (element) {
      element.classList.toggle("hidden", name !== tab);
    }
  });

  document.querySelectorAll(".bottom-nav button")
    .forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.tab === tab
      );
    });
}

document.querySelectorAll("[data-tab]").forEach(button => {
  button.onclick = () => showTab(button.dataset.tab);
});

/* PUBLIC CHAT */

async function ensurePublicChat() {
  const { data, error } = await db
    .from("chats")
    .select("*")
    .eq("chat_type", "public")
    .limit(1);

  if (error) throw error;

  if (data && data.length) {
    publicChatId = data[0].id;
    return publicChatId;
  }

  const { data: created, error: createError } =
    await db.from("chats")
      .insert({
        chat_type: "public",
        title: "ICHU CHAT PUBLIC",
        created_by: currentUser.id
      })
      .select()
      .single();

  if (createError) throw createError;

  publicChatId = created.id;
  return publicChatId;
}

$("publicChatBtn").onclick = async () => {
  try {
    const id = await ensurePublicChat();
    await openChat(id, "🌍 Public Community");
  } catch (error) {
    note("Public Chat: " + error.message);
  }
};

/* OPEN CHAT */

async function openChat(chatId, title) {
  activeChat = chatId;
  activeChatTitle = title;

  $("homeScreen").classList.add("hidden");
  $("bottomNav").classList.add("hidden");
  $("chatScreen").classList.remove("hidden");

  $("chatTitle").textContent = title;
  $("chatSubtitle").textContent = "ICHU CHAT";

  await loadMessages();
  subscribeMessages();
}

function closeChat(clear = true) {
  if (clear) {
    activeChat = null;
  }

  $("chatScreen").classList.add("hidden");
  $("homeScreen").classList.remove("hidden");
  $("bottomNav").classList.remove("hidden");

  if (messageChannel) {
    db.removeChannel(messageChannel);
    messageChannel = null;
  }
}

$("backBtn").onclick = () => {
  closeChat();
};

/* LOAD MESSAGES */

async function loadMessages() {
  if (!activeChat) return;

  $("messages").innerHTML = "";

  const { data, error } = await db
    .from("messages")
    .select("*")
    .eq("chat_id", activeChat)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) {
    note("Messages: " + error.message);
    return;
  }

  const ids = [...new Set(
    (data || []).map(item => item.sender_id)
  )];

  let profiles = {};

  if (ids.length) {
    const { data: people } = await db
      .from("profiles")
      .select("id,full_name")
      .in("id", ids);

    (people || []).forEach(person => {
      profiles[person.id] = person.full_name;
    });
  }

  (data || []).forEach(message => {
    renderMessage(
      message,
      profiles[message.sender_id] || "Member"
    );
  });

  $("messages").scrollTop =
    $("messages").scrollHeight;
}

/* MESSAGE DISPLAY */

function renderMessage(message, senderName) {
  const item = document.createElement("div");

  item.style.cssText = `
    max-width:82%;
    padding:11px 14px;
    border-radius:15px;
    background:${message.sender_id === currentUser.id
      ? "#075e4c" : "#12352f"};
    align-self:${message.sender_id === currentUser.id
      ? "flex-end" : "flex-start"};
    overflow-wrap:anywhere;
  `;

  if (message.sender_id !== currentUser.id) {
    const sender = document.createElement("small");
    sender.textContent = senderName;
    sender.style.cssText =
      "display:block;color:#20dca7;margin-bottom:5px";
    item.append(sender);
  }

  const content = document.createElement("div");
  content.textContent = escapeText(message.content);

  const time = document.createElement("small");
  time.textContent = new Date(
    message.created_at
  ).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });

  time.style.cssText =
    "display:block;text-align:right;color:#a8c6bb;font-size:10px;margin-top:6px";

  item.append(content, time);
  $("messages").append(item);
}

/* SEND MESSAGE */

$("messageForm").onsubmit = async event => {
  event.preventDefault();

  const content = $("messageInput").value.trim();

  if (!content || !activeChat) return;

  $("messageInput").value = "";

  const { error } = await db.from("messages").insert({
    chat_id: activeChat,
    sender_id: currentUser.id,
    message_type: "text",
    content
  });

  if (error) {
    $("messageInput").value = content;
    note("Message അയക്കാനായില്ല: " + error.message);
  }
};

/* REALTIME */

function subscribeMessages() {
  if (messageChannel) {
    db.removeChannel(messageChannel);
  }

  messageChannel = db
    .channel("ichu-chat-" + activeChat)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: "chat_id=eq." + activeChat
      },
      async payload => {
        const message = payload.new;

        const { data: person } = await db
          .from("profiles")
          .select("full_name")
          .eq("id", message.sender_id)
          .maybeSingle();

        renderMessage(
          message,
          person?.full_name || "Member"
        );

        $("messages").scrollTop =
          $("messages").scrollHeight;
      }
    )
    .subscribe();
}

/* CHAT LIST */

async function refreshChats() {
  $("chatList").innerHTML = "";

  const { data: publicChats } = await db
    .from("chats")
    .select("*")
    .eq("chat_type", "public");

  const { data: memberships, error } = await db
    .from("chat_members")
    .select("chat_id")
    .eq("user_id", currentUser.id);

  if (error) {
    note("Chat List: " + error.message);
    return;
  }

  const ids = (memberships || []).map(x => x.chat_id);

  let chats = [];

  if (ids.length) {
    const { data } = await db
      .from("chats")
      .select("*")
      .in("id", ids);

    chats = data || [];
  }

  const all = [
    ...(publicChats || []),
    ...chats
  ];

  const unique = [...new Map(
    all.map(chat => [chat.id, chat])
  ).values()];

  unique.forEach(chat => {
    const button = document.createElement("button");

    button.className = "public-card";
    button.style.marginTop = "10px";

    button.textContent =
      (chat.chat_type === "group" ? "👥 " : "💬 ") +
      (chat.title || "Chat");

    button.onclick = () => openChat(
      chat.id,
      chat.title || "Chat"
    );

    $("chatList").append(button);
  });
}

/* PRIVATE CHAT BY PHONE */

$("searchBtn").onclick = async () => {
  const phone = $("phoneSearch").value.trim();

  if (!/^\d{10,15}$/.test(phone)) {
    note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
    return;
  }

  const username = phoneUsername(phone);

  const { data: person, error } = await db
    .from("profiles")
    .select("id,full_name")
    .eq("username", username)
    .maybeSingle();

  if (error) {
    note(error.message);
    return;
  }

  if (!person) {
    note("ഈ നമ്പറിൽ ICHU CHAT അക്കൗണ്ട് കണ്ടെത്തിയില്ല");
    return;
  }

  if (person.id === currentUser.id) {
    note("സ്വന്തം നമ്പറിലേക്ക് ചാറ്റ് ചെയ്യാൻ കഴിയില്ല");
    return;
  }

  const { data: myMemberships } = await db
    .from("chat_members")
    .select("chat_id")
    .eq("user_id", currentUser.id);

  const myIds = (myMemberships || []).map(x => x.chat_id);

  if (myIds.length) {
    const { data: existing } = await db
      .from("chats")
      .select("*")
      .in("id", myIds)
      .eq("chat_type", "private");

    for (const chat of existing || []) {
      const { data: members } = await db
        .from("chat_members")
        .select("user_id")
        .eq("chat_id", chat.id);

      if ((members || []).some(
        x => x.user_id === person.id
      )) {
        await openChat(
          chat.id,
          person.full_name || "Private Chat"
        );
        return;
      }
    }
  }

  const { data: newChat, error: chatError } =
    await db.from("chats")
      .insert({
        chat_type: "private",
        title: person.full_name || "Private Chat",
        created_by: currentUser.id
      })
      .select()
      .single();

  if (chatError) {
    note(chatError.message);
    return;
  }

  const { error: memberError } =
    await db.from("chat_members").insert([
      {
        chat_id: newChat.id,
        user_id: currentUser.id
      },
      {
        chat_id: newChat.id,
        user_id: person.id
      }
    ]);

  if (memberError) {
    note(memberError.message);
    return;
  }

  await refreshChats();
  await openChat(
    newChat.id,
    person.full_name || "Private Chat"
  );
};

/* GROUPS */

$("createGroupBtn").onclick = async () => {
  const title = prompt("Group Name നൽകുക");
  if (!title?.trim()) return;

  const phoneList = prompt(
    "അംഗങ്ങളുടെ ഫോൺ നമ്പറുകൾ നൽകുക (കോമ ഉപയോഗിച്ച് വേർതിരിക്കുക)"
  );

  const phones = (phoneList || "")
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);

  let memberIds = [currentUser.id];

  for (const phone of phones) {
    const { data: person } = await db
      .from("profiles")
      .select("id")
      .eq("username", phoneUsername(phone))
      .maybeSingle();

    if (person && !memberIds.includes(person.id)) {
      memberIds.push(person.id);
    }
  }

  const { data: group, error } = await db
    .from("chats")
    .insert({
      chat_type: "group",
      title: title.trim(),
      created_by: currentUser.id
    })
    .select()
    .single();

  if (error) {
    note("Group: " + error.message);
    return;
  }

  const members = memberIds.map(id => ({
    chat_id: group.id,
    user_id: id
  }));

  const { error: memberError } =
    await db.from("chat_members").insert(members);

  if (memberError) {
    note("Members: " + memberError.message);
    return;
  }

  note("Group സൃഷ്ടിച്ചു!");
  await refreshGroups();
  await refreshChats();
};

async function refreshGroups() {
  $("groupList").innerHTML = "";

  const { data: memberships } = await db
    .from("chat_members")
    .select("chat_id")
    .eq("user_id", currentUser.id);

  const ids = (memberships || []).map(x => x.chat_id);
  if (!ids.length) return;

  const { data: groups } = await db
    .from("chats")
    .select("*")
    .in("id", ids)
    .eq("chat_type", "group");

  (groups || []).forEach(group => {
    const button = document.createElement("button");
    button.className = "public-card";
    button.style.marginBottom = "10px";
    button.textContent = "👥 " + group.title;
    button.onclick = () => openChat(group.id, group.title);
    $("groupList").append(button);
  });
}

/* STATUS */

$("addStatusBtn").onclick = async () => {
  const content = prompt("നിങ്ങളുടെ Status എഴുതുക");
  if (!content?.trim()) return;

  const { error } = await db.from("statuses").insert({
    user_id: currentUser.id,
    content: content.trim(),
    expires_at: new Date(
      Date.now() + 24 * 60 * 60 * 1000
    ).toISOString()
  });

  if (error) {
    note("Status: " + error.message);
    return;
  }

  note("Status ചേർത്തു!");
  await refreshStatuses();
};

async function refreshStatuses() {
  $("statusList").innerHTML = "";

  const { data, error } = await db
    .from("statuses")
    .select("*")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  if (error) {
    note("Status: " + error.message);
    return;
  }

  (data || []).forEach(status => {
    const card = document.createElement("div");
    card.className = "public-card";
    card.style.marginBottom = "10px";

    const text = document.createElement("div");
    text.textContent = status.content || "";

    const time = document.createElement("small");
    time.textContent = new Date(
      status.created_at
    ).toLocaleString();

    card.append(text, time);
    $("statusList").append(card);
  });
}

/* PROFILE / LOGOUT */

$("logoutBtn").onclick = async () => {
  if (messageChannel) {
    await db.removeChannel(messageChannel);
    messageChannel = null;
  }

  await db.auth.signOut();

  currentUser = null;
  currentProfile = null;
  activeChat = null;

  showAuth();
  note("Logged out");
};

$("settingsBtn").onclick = () => {
  note("Settings കൂടുതൽ സൗകര്യങ്ങളോടെ പിന്നീട് ചേർക്കാം");
};

$("chatMenuBtn").onclick = () => {
  note("Chat options പിന്നീട് ചേർക്കാം");
};

/* RESTORE LOGIN SESSION */

async function startApp() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    note(error.message);
    return;
  }

  if (data.session?.user) {
    currentUser = data.session.user;

    try {
      await loadApp();
    } catch (error) {
      note("App: " + error.message);
    }
  } else {
    showAuth();
  }
}

startApp();

/* ===== ICHU GROUP MANAGEMENT ===== */

$("chatMenuBtn").onclick = async () => {
  if (!activeChat) return;

  const { data: group, error } = await db
    .from("chats")
    .select("*")
    .eq("id", activeChat)
    .single();

  if (error) {
    note(error.message);
    return;
  }

  if (group.chat_type !== "group") {
    note("ഇത് ഒരു Group Chat അല്ല");
    return;
  }

  if (group.created_by !== currentUser.id) {
    note("Group Admin-ന് മാത്രമേ നിയന്ത്രിക്കാനാകൂ");
    return;
  }

  const choice = prompt(
    "GROUP ADMIN\n\n" +
    "1 - ഗ്രൂപ്പിന്റെ പേര് മാറ്റുക\n" +
    "2 - അംഗത്തെ ചേർക്കുക\n" +
    "3 - അംഗത്തെ നീക്കം ചെയ്യുക\n" +
    "4 - അംഗങ്ങളെ കാണുക\n\n" +
    "നമ്പർ നൽകുക"
  );

  if (choice === "1") {
    const title = prompt("പുതിയ ഗ്രൂപ്പ് പേര് നൽകുക");
    if (!title?.trim()) return;

    const { error } = await db
      .from("chats")
      .update({ title: title.trim() })
      .eq("id", activeChat);

    if (error) return note(error.message);

    $("chatTitle").textContent = title.trim();
    note("ഗ്രൂപ്പ് പേര് മാറ്റി");
    await refreshGroups();
  }

  if (choice === "2") {
    const phone = prompt("അംഗത്തിന്റെ രജിസ്റ്റർ ചെയ്ത ഫോൺ നമ്പർ നൽകുക");
    if (!phone) return;

    const username = phoneUsername(phone);

    const { data: person, error } = await db
      .from("profiles")
      .select("id,full_name")
      .eq("username", username)
      .maybeSingle();

    if (error) return note(error.message);
    if (!person) return note("അംഗത്തെ കണ്ടെത്തിയില്ല");

    const { error: addError } = await db
      .from("chat_members")
      .insert({
        chat_id: activeChat,
        user_id: person.id
      });

    if (addError) return note(addError.message);

    note("അംഗത്തെ ഗ്രൂപ്പിൽ ചേർത്തു");
  }

  if (choice === "3") {
    const phone = prompt("നീക്കം ചെയ്യേണ്ട അംഗത്തിന്റെ ഫോൺ നമ്പർ നൽകുക");
    if (!phone) return;

    const { data: person, error } = await db
      .from("profiles")
      .select("id,full_name")
      .eq("username", phoneUsername(phone))
      .maybeSingle();

    if (error) return note(error.message);
    if (!person) return note("അംഗത്തെ കണ്ടെത്തിയില്ല");

    if (person.id === currentUser.id) {
      return note("Admin-ന് സ്വയം നീക്കം ചെയ്യാനാവില്ല");
    }

    const { error: removeError } = await db
      .from("chat_members")
      .delete()
      .eq("chat_id", activeChat)
      .eq("user_id", person.id);

    if (removeError) return note(removeError.message);

    note("അംഗത്തെ നീക്കം ചെയ്തു");
  }

  if (choice === "4") {
    const { data: members, error } = await db
      .from("chat_members")
      .select("user_id")
      .eq("chat_id", activeChat);

    if (error) return note(error.message);

    const ids = (members || []).map(m => m.user_id);

    const { data: people } = await db
      .from("profiles")
      .select("full_name,username")
      .in("id", ids);

    const list = (people || [])
      .map(p => (p.full_name || "Member") +
        " — " + (p.username || ""))
      .join("\n");

    alert("GROUP MEMBERS\n\n" + (list || "അംഗങ്ങളില്ല"));
  }
};

/* ===== ICHU CHAT CONTACT PICKER ===== */

async function ichuPickContact() {
  try {
    if (!("contacts" in navigator) ||
        !navigator.contacts.select) {
      note("ഈ ബ്രൗസറിൽ Contact Picker ലഭ്യമല്ല. നമ്പർ സ്വയം നൽകാം.");
      return null;
    }

    const contacts = await navigator.contacts.select(
      ["name", "tel"],
      { multiple: false }
    );

    if (!contacts || !contacts.length) {
      note("Contact തിരഞ്ഞെടുത്തിട്ടില്ല");
      return null;
    }

    const numbers = contacts[0].tel || [];

    if (!numbers.length) {
      note("ഈ Contact-ൽ ഫോൺ നമ്പർ ഇല്ല");
      return null;
    }

    return numbers[0].replace(/\D/g, "");

  } catch (error) {
    note("Contact തുറക്കാനായില്ല: " + error.message);
    return null;
  }
}

/* PRIVATE CHAT CONTACT BUTTON */

const searchBox = document.querySelector(".search-box");

if (searchBox && !$("contactSearchBtn")) {
  const contactButton = document.createElement("button");
  contactButton.id = "contactSearchBtn";
  contactButton.textContent = "📇";
  contactButton.type = "button";
  contactButton.title = "Choose Contact";

  searchBox.append(contactButton);

  contactButton.onclick = async () => {
    const phone = await ichuPickContact();

    if (!phone) return;

    $("phoneSearch").value = phone;
    $("searchBtn").click();
  };
}

/* GROUP ADMIN WITH CONTACT PICKER */

$("chatMenuBtn").onclick = async () => {
  if (!activeChat) return;

  const { data: group, error } = await db
    .from("chats")
    .select("*")
    .eq("id", activeChat)
    .single();

  if (error) return note(error.message);

  if (group.chat_type !== "group") {
    return note("ഇത് Group Chat അല്ല");
  }

  if (group.created_by !== currentUser.id) {
    return note("Admin-ന് മാത്രമേ നിയന്ത്രിക്കാനാകൂ");
  }

  const choice = prompt(
    "GROUP ADMIN\n\n" +
    "1 - പേര് മാറ്റുക\n" +
    "2 - Contact-ൽ നിന്ന് അംഗത്തെ ചേർക്കുക\n" +
    "3 - ഫോൺ നമ്പർ ഉപയോഗിച്ച് അംഗത്തെ നീക്കം ചെയ്യുക\n" +
    "4 - അംഗങ്ങളെ കാണുക\n\n" +
    "നമ്പർ നൽകുക"
  );

  if (choice === "1") {
    const title = prompt("പുതിയ ഗ്രൂപ്പ് പേര്");
    if (!title?.trim()) return;

    const { error } = await db
      .from("chats")
      .update({ title: title.trim() })
      .eq("id", activeChat);

    if (error) return note(error.message);

    $("chatTitle").textContent = title.trim();
    await refreshGroups();
    note("ഗ്രൂപ്പ് പേര് മാറ്റി");
  }

  if (choice === "2") {
    const phone = await ichuPickContact();

    if (!phone) {
      const manual = prompt(
        "Contact Picker ലഭ്യമല്ലെങ്കിൽ ഫോൺ നമ്പർ നൽകുക"
      );
      if (!manual) return;

      const digits = manual.replace(/\D/g, "");
      if (!/^\d{10,15}$/.test(digits)) {
        return note("ശരിയായ നമ്പർ നൽകുക");
      }

      await ichuAddGroupMember(digits);
    } else {
      await ichuAddGroupMember(phone);
    }
  }

  if (choice === "3") {
    const phone = prompt("നീക്കം ചെയ്യേണ്ട അംഗത്തിന്റെ ഫോൺ നമ്പർ");
    if (!phone) return;

    const digits = phone.replace(/\D/g, "");
    const { data: person, error } = await db
      .from("profiles")
      .select("id")
      .eq("username", phoneUsername(digits))
      .maybeSingle();

    if (error) return note(error.message);
    if (!person) return note("അംഗത്തെ കണ്ടെത്തിയില്ല");
    if (person.id === currentUser.id) {
      return note("സ്വയം നീക്കം ചെയ്യാനാവില്ല");
    }

    const { error: removeError } = await db
      .from("chat_members")
      .delete()
      .eq("chat_id", activeChat)
      .eq("user_id", person.id);

    if (removeError) return note(removeError.message);

    note("അംഗത്തെ നീക്കം ചെയ്തു");
  }

  if (choice === "4") {
    const { data: members, error } = await db
      .from("chat_members")
      .select("user_id")
      .eq("chat_id", activeChat);

    if (error) return note(error.message);

    const ids = (members || []).map(m => m.user_id);

    const { data: people, error: peopleError } = await db
      .from("profiles")
      .select("full_name,username")
      .in("id", ids);

    if (peopleError) return note(peopleError.message);

    alert(
      "GROUP MEMBERS\n\n" +
      (people || []).map(p =>
        (p.full_name || "Member") +
        " — " + (p.username || "")
      ).join("\n")
    );
  }
};

/* ADD MEMBER FUNCTION */

async function ichuAddGroupMember(phone) {
  const digits = phone.replace(/\D/g, "");

  if (!/^\d{10,15}$/.test(digits)) {
    return note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
  }

  const { data: person, error } = await db
    .from("profiles")
    .select("id,full_name")
    .eq("username", phoneUsername(digits))
    .maybeSingle();

  if (error) return note(error.message);
  if (!person) return note("ഈ നമ്പറിൽ അക്കൗണ്ട് കണ്ടെത്തിയില്ല");

  if (person.id === currentUser.id) {
    return note("നിങ്ങൾ ഇതിനകം ഗ്രൂപ്പിലുണ്ട്");
  }

  const { error: addError } = await db
    .from("chat_members")
    .insert({
      chat_id: activeChat,
      user_id: person.id
    });

  if (addError) {
    if (addError.code === "23505") {
      return note("ഈ അംഗം ഇതിനകം ഗ്രൂപ്പിലുണ്ട്");
    }
    return note(addError.message);
  }

  note((person.full_name || "അംഗം") + " ഗ്രൂപ്പിൽ ചേർന്നു");

/* ===== ICHU GROUP CONTACT PICKER ===== */

$("createGroupBtn").onclick = async () => {
  const title = prompt("Group Name നൽകുക");
  if (!title?.trim()) return;

  let memberIds = [currentUser.id];

  const addMore = confirm(
    "📇 Contacts-ൽ നിന്ന് ഗ്രൂപ്പ് അംഗങ്ങളെ തിരഞ്ഞെടുക്കണോ?"
  );

  if (addMore) {
    let count = 0;

    while (count < 20) {
      const phone = await ichuPickContact();

      if (phone) {
        const digits = phone.replace(/\D/g, "");

        if (!/^\d{10,15}$/.test(digits)) {
          note("ശരിയായ ഫോൺ നമ്പർ അല്ല");
        } else {
          const { data: person, error } = await db
            .from("profiles")
            .select("id")
            .eq("username", phoneUsername(digits))
            .maybeSingle();

          if (error) {
            note(error.message);
          } else if (!person) {
            note("ഈ നമ്പറിൽ ICHU CHAT അക്കൗണ്ട് കണ്ടെത്തിയില്ല");
          } else if (!memberIds.includes(person.id)) {
            memberIds.push(person.id);
            note("അംഗത്തെ തിരഞ്ഞെടുത്തു");
          } else {
            note("ഈ അംഗം ഇതിനകം തിരഞ്ഞെടുത്തിട്ടുണ്ട്");
          }
        }
      }

      count++;

      if (!confirm("മറ്റൊരു അംഗത്തെ കൂടി ചേർക്കണോ?")) {
        break;
      }
    }
  } else {
    const phoneList = prompt(
      "അംഗങ്ങളുടെ ഫോൺ നമ്പറുകൾ കോമ ഉപയോഗിച്ച് നൽകുക"
    );

    const phones = (phoneList || "")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);

    for (const phone of phones) {
      const digits = phone.replace(/\D/g, "");

      if (!/^\d{10,15}$/.test(digits)) continue;

      const { data: person, error } = await db
        .from("profiles")
        .select("id")
        .eq("username", phoneUsername(digits))
        .maybeSingle();

      if (error) {
        note(error.message);
      } else if (person && !memberIds.includes(person.id)) {
        memberIds.push(person.id);
      }
    }
  }

  const { data: group, error } = await db
    .from("chats")
    .insert({
      chat_type: "group",
      title: title.trim(),
      created_by: currentUser.id
    })
    .select()
    .single();

  if (error) {
    note("Group: " + error.message);
    return;
  }

  const members = memberIds.map(id => ({
    chat_id: group.id,
    user_id: id
  }));

  const { error: memberError } = await db
    .from("chat_members")
    .insert(members);

  if (memberError) {
    note("Members: " + memberError.message);
    return;
  }

  note("ഗ്രൂപ്പ് വിജയകരമായി സൃഷ്ടിച്ചു!");
  await refreshGroups();
  await refreshChats();
};
   
