
/* =========================================
   ICHU CHAT - PREMIUM APP ENGINE
   Existing Supabase Database
========================================= */

const SUPABASE_URL =
  "https://vgnxiqsyupcqdojbwrlq.supabase.co";

const SUPABASE_KEY =
  "sb_publishable_1drJCBu9oa_is9CVrCZXMA_J7M3nCLB";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

/* APP STATE */

let currentUser = null;
let currentProfile = null;
let activeChat = null;
let messageChannel = null;
let registerMode = false;

/* ELEMENTS */

const $ = id => document.getElementById(id);

function note(message) {
  const box = $("toast");
  if (!box) return;

  box.textContent = message;
  box.style.display = "block";

  clearTimeout(window.toastTimer);

  window.toastTimer = setTimeout(() => {
    box.style.display = "none";
  }, 3500);
}

function phoneDigits(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function phoneEmail(phone) {
  return phoneDigits(phone) + "@ichuchat.invalid";
}

function phoneUsername(phone) {
  return "user" + phoneDigits(phone);
}

/* AUTH SCREEN */

function showAuth() {
  $("authScreen").classList.remove("hidden");
  $("mainScreen").classList.add("hidden");
}

function showApp() {
  $("authScreen").classList.add("hidden");
  $("mainScreen").classList.remove("hidden");
}

/* REGISTER MODE */

$("registerBtn").onclick = () => {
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

/* LOGIN / REGISTER */

$("loginBtn").onclick = async () => {
  const phone = phoneDigits($("phone").value);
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

  const button = $("loginBtn");

  button.disabled = true;
  button.textContent = "Please wait...";

  try {
    if (registerMode) {
      const name = $("fullName").value.trim();

      if (!name) {
        throw new Error("പേര് നൽകുക");
      }

      const { data, error } = await db.auth.signUp({
        email: phoneEmail(phone),
        password: password,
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

    } else {
      const { data, error } =
        await db.auth.signInWithPassword({
          email: phoneEmail(phone),
          password: password
        });

      if (error) throw error;

      currentUser = data.user;
    }

    await loadApp();

  } catch (error) {
    $("authMessage").textContent =
      error.message || "Login പരാജയപ്പെട്ടു";

  } finally {
    button.disabled = false;

    button.textContent =
      registerMode ? "Create Account" : "Login";
  }
};

/* LOAD PROFILE */

async function loadApp() {
  if (!currentUser) return;

  const { data, error } = await db
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) throw error;

  let profile = data;

  if (!profile) {
    const { data: created, error: createError } =
      await db.from("profiles")
        .insert({
          id: currentUser.id,
          username:
            currentUser.user_metadata?.username ||
            "member" + currentUser.id.slice(0, 8),
          full_name:
            currentUser.user_metadata?.full_name ||
            "ICHU Member"
        })
        .select()
        .single();

    if (createError) throw createError;

    profile = created;
  }

  currentProfile = profile;

  $("welcomeName").textContent =
    "Hello, " + (profile.full_name || "Member");

  $("profileInfo").innerHTML = "";

  const name = document.createElement("h3");
  name.textContent = profile.full_name || "Member";

  const username = document.createElement("p");
  username.textContent = "@" + (profile.username || "");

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
    $(name + "Tab").classList.toggle(
      "hidden",
      name !== tab
    );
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

/* PUBLIC COMMUNITY */

async function ensurePublicChat() {
  const { data, error } = await db
    .from("chats")
    .select("*")
    .eq("chat_type", "public")
    .limit(1);

  if (error) throw error;

  let chat;

  if (data && data.length) {
    chat = data[0];
  } else {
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

    chat = created;
  }

  const { error: memberError } = await db
    .from("chat_members")
    .upsert({
      chat_id: chat.id,
      user_id: currentUser.id
    }, {
      onConflict: "chat_id,user_id",
      ignoreDuplicates: true
    });

  if (memberError) throw memberError;

  return chat.id;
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

  $("homeScreen").classList.add("hidden");
  $("bottomNav").classList.add("hidden");
  $("chatScreen").classList.remove("hidden");

  $("chatTitle").textContent = title;
  $("chatSubtitle").textContent = "ICHU CHAT";

  await loadMessages();

  subscribeMessages();
}

/* CLOSE CHAT */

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

  const chatId = activeChat;

  const { data, error } = await db
    .from("messages")
    .select("*")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) {
    note("Messages: " + error.message);
    return;
  }

  if (activeChat !== chatId) return;

  const ids = [...new Set(
    (data || []).map(m => m.sender_id)
  )];

  const profiles = {};

  if (ids.length) {
    const { data: people } = await db
      .from("profiles")
      .select("id,full_name")
      .in("id", ids);

    (people || []).forEach(person => {
      profiles[person.id] = person.full_name;
    });
  }

  if (activeChat !== chatId) return;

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
  if (!$("messages")) return;

  const item = document.createElement("div");

  const mine = message.sender_id === currentUser.id;

  item.style.cssText = `
    max-width:82%;
    padding:11px 14px;
    border-radius:15px;
    background:${mine ? "#075e4c" : "#12352f"};
    align-self:${mine ? "flex-end" : "flex-start"};
    overflow-wrap:anywhere;
    color:#effaf6;
  `;

  if (!mine) {
    const sender = document.createElement("small");

    sender.textContent = senderName;

    sender.style.cssText =
      "display:block;color:#20dca7;margin-bottom:5px";

    item.append(sender);
  }

  const content = document.createElement("div");

  content.textContent = String(message.content || "");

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

  const chatId = activeChat;

  $("messageInput").value = "";

  const { error } = await db.from("messages").insert({
    chat_id: chatId,
    sender_id: currentUser.id,
    message_type: "text",
    content: content
  });

  if (error) {
    if (activeChat === chatId) {
      $("messageInput").value = content;
    }

    note("Message അയക്കാനായില്ല: " + error.message);
  }
};

/* REALTIME MESSAGES */

function subscribeMessages() {
  if (messageChannel) {
    db.removeChannel(messageChannel);
    messageChannel = null;
  }

  const chatId = activeChat;

  messageChannel = db
    .channel("ichu-chat-" + chatId)

    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: "chat_id=eq." + chatId
      },

      async payload => {
        if (activeChat !== chatId) return;

        const message = payload.new;

        const { data: person } = await db
          .from("profiles")
          .select("full_name")
          .eq("id", message.sender_id)
          .maybeSingle();

        if (activeChat !== chatId) return;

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

  const { data: publicChats, error: publicError } =
    await db.from("chats")
      .select("*")
      .eq("chat_type", "public");

  if (publicError) {
    note(publicError.message);
    return;
  }

  const { data: memberships, error } = await db
    .from("chat_members")
    .select("chat_id")
    .eq("user_id", currentUser.id);

  if (error) {
    note(error.message);
    return;
  }

  const ids = (memberships || []).map(x => x.chat_id);

  let chats = [];

  if (ids.length) {
    const { data, error: chatError } = await db
      .from("chats")
      .select("*")
      .in("id", ids);

    if (chatError) {
      note(chatError.message);
      return;
    }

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

    button.onclick = () => {
      openChat(chat.id, chat.title || "Chat");
    };

    $("chatList").append(button);
  });
}

/* PRIVATE CHAT SEARCH */

$("searchBtn").onclick = async () => {
  const phone = phoneDigits($("phoneSearch").value);

  if (!/^\d{10,15}$/.test(phone)) {
    note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
    return;
  }

  try {
    const { data: person, error } = await db
      .from("profiles")
      .select("id,full_name")
      .eq("username", phoneUsername(phone))
      .maybeSingle();

    if (error) throw error;

    if (!person) {
      note("ഈ നമ്പറിൽ ICHU CHAT അക്കൗണ്ട് കണ്ടെത്തിയില്ല");
      return;
    }

    if (person.id === currentUser.id) {
      note("സ്വന്തം നമ്പറിലേക്ക് ചാറ്റ് ചെയ്യാൻ കഴിയില്ല");
      return;
    }

    const { data: myMemberships, error: membershipError } =
      await db.from("chat_members")
        .select("chat_id")
        .eq("user_id", currentUser.id);

    if (membershipError) throw membershipError;

    const myIds = (myMemberships || []).map(x => x.chat_id);

    if (myIds.length) {
      const { data: existing, error: existingError } =
        await db.from("chats")
          .select("*")
          .in("id", myIds)
          .eq("chat_type", "private");

      if (existingError) throw existingError;

      for (const chat of existing || []) {
        const { data: members, error: membersError } =
          await db.from("chat_members")
            .select("user_id")
            .eq("chat_id", chat.id);

        if (membersError) throw membersError;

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

    if (chatError) throw chatError;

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

    if (memberError) throw memberError;

    await refreshChats();

    await openChat(
      newChat.id,
      person.full_name || "Private Chat"
    );

  } catch (error) {
    note("Private Chat: " + error.message);
  }
};

/* CONTACT PICKER */

async function ichuPickContact() {
  try {
    if (
      !navigator.contacts ||
      typeof navigator.contacts.select !== "function"
    ) {
      note(
        "Contact Picker ലഭ്യമല്ല. ഫോൺ നമ്പർ സ്വയം നൽകുക."
      );

      return null;
    }

    const contacts = await navigator.contacts.select(
      ["name", "tel"],
      { multiple: false }
    );

    if (!contacts || !contacts.length) return null;

    const numbers = contacts[0].tel || [];

    if (!numbers.length) {
      note("ഈ Contact-ൽ ഫോൺ നമ്പർ ഇല്ല");
      return null;
    }

    return phoneDigits(numbers[0]);

  } catch (error) {
    note("Contact തുറക്കാനായില്ല");
    return null;
  }
}

/* CONTACT SEARCH BUTTON */

const searchBox = document.querySelector(".search-box");

if (searchBox && !$("contactSearchBtn")) {
  const contactButton = document.createElement("button");

  contactButton.id = "contactSearchBtn";
  contactButton.type = "button";
  contactButton.textContent = "📇";
  contactButton.title = "Choose Contact";

  searchBox.append(contactButton);

  contactButton.onclick = async () => {
    const phone = await ichuPickContact();

    if (!phone) return;

    $("phoneSearch").value = phone;

    $("searchBtn").click();
  };
}

/* CREATE GROUP */

$("createGroupBtn").onclick = async () => {
  const title = prompt("Group Name നൽകുക");

  if (!title?.trim()) return;

  let memberIds = [currentUser.id];

  const addMore = confirm(
    "📇 Contacts-ൽ നിന്ന് അംഗങ്ങളെ തിരഞ്ഞെടുക്കണോ?"
  );

  if (addMore) {
    let count = 0;

    while (count < 20) {
      const phone = await ichuPickContact();

      if (phone) {
        await ichuAddGroupMemberToList(
          phone,
          memberIds
        );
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
      .map(x => phoneDigits(x))
      .filter(x => /^\d{10,15}$/.test(x));

    for (const phone of phones) {
      await ichuAddGroupMemberToList(
        phone,
        memberIds
      );
    }
  }

  try {
    const { data: group, error } = await db
      .from("chats")
      .insert({
        chat_type: "group",
        title: title.trim(),
        created_by: currentUser.id
      })
      .select()
      .single();

    if (error) throw error;

    const members = memberIds.map(id => ({
      chat_id: group.id,
      user_id: id
    }));

    const { error: memberError } =
      await db.from("chat_members").insert(members);

    if (memberError) throw memberError;

    note("Group വിജയകരമായി സൃഷ്ടിച്ചു!");

    await refreshGroups();
    await refreshChats();

  } catch (error) {
    note("Group: " + error.message);
  }
};

/* ADD GROUP MEMBER TO SELECTION */

async function ichuAddGroupMemberToList(phone, memberIds) {
  const digits = phoneDigits(phone);

  if (!/^\d{10,15}$/.test(digits)) {
    note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
    return;
  }

  const { data: person, error } = await db
    .from("profiles")
    .select("id")
    .eq("username", phoneUsername(digits))
    .maybeSingle();

  if (error) {
    note(error.message);
    return;
  }

  if (!person) {
    note("ഈ നമ്പറിൽ ICHU CHAT അക്കൗണ്ട് കണ്ടെത്തിയില്ല");
    return;
  }

  if (!memberIds.includes(person.id)) {
    memberIds.push(person.id);
    note("അംഗത്തെ തിരഞ്ഞെടുത്തു");
  } else {
    note("ഈ അംഗം ഇതിനകം തിരഞ്ഞെടുത്തിട്ടുണ്ട്");
  }
}

/* REFRESH GROUPS */

async function refreshGroups() {
  $("groupList").innerHTML = "";

  const { data: memberships, error } = await db
    .from("chat_members")
    .select("chat_id")
    .eq("user_id", currentUser.id);

  if (error) {
    note(error.message);
    return;
  }

  const ids = (memberships || []).map(x => x.chat_id);

  if (!ids.length) return;

  const { data: groups, error: groupError } =
    await db.from("chats")
      .select("*")
      .in("id", ids)
      .eq("chat_type", "group");

  if (groupError) {
    note(groupError.message);
    return;
  }

  (groups || []).forEach(group => {
    const button = document.createElement("button");

    button.className = "public-card";
    button.style.marginBottom = "10px";

    button.textContent = "👥 " + group.title;

    button.onclick = () => {
      openChat(group.id, group.title);
    };

    $("groupList").append(button);
  });
}

/* GROUP ADMIN MENU */

$("chatMenuBtn").onclick = async () => {
  if (!activeChat) return;

  try {
    const { data: group, error } = await db
      .from("chats")
      .select("*")
      .eq("id", activeChat)
      .single();

    if (error) throw error;

    if (group.chat_type !== "group") {
      note("ഇത് Group Chat അല്ല");
      return;
    }

    if (group.created_by !== currentUser.id) {
      note("Group Admin-ന് മാത്രമേ നിയന്ത്രിക്കാനാകൂ");
      return;
    }

    const choice = prompt(
      "ICHU GROUP ADMIN\n\n" +
      "1 - ഗ്രൂപ്പിന്റെ പേര് മാറ്റുക\n" +
      "2 - Contact വഴി അംഗത്തെ ചേർക്കുക\n" +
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

      if (error) throw error;

      $("chatTitle").textContent = title.trim();

      await refreshGroups();
      await refreshChats();

      note("ഗ്രൂപ്പ് പേര് മാറ്റി");
    }

    if (choice === "2") {
      let phone = await ichuPickContact();

      if (!phone) {
        phone = prompt("ഫോൺ നമ്പർ നൽകുക");
      }

      if (!phone) return;

      await ichuAddGroupMember(phone);
    }

    if (choice === "3") {
      const phone = prompt(
        "നീക്കം ചെയ്യേണ്ട അംഗത്തിന്റെ ഫോൺ നമ്പർ"
      );

      if (!phone) return;

      const digits = phoneDigits(phone);

      if (!/^\d{10,15}$/.test(digits)) {
        note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
        return;
      }

      const { data: person, error } = await db
        .from("profiles")
        .select("id")
        .eq("username", phoneUsername(digits))
        .maybeSingle();

      if (error) throw error;

      if (!person) {
        note("അംഗത്തെ കണ്ടെത്തിയില്ല");
        return;
      }

      if (person.id === currentUser.id) {
        note("Admin-ന് സ്വയം നീക്കം ചെയ്യാനാവില്ല");
        return;
      }

      const { error: removeError } = await db
        .from("chat_members")
        .delete()
        .eq("chat_id", activeChat)
        .eq("user_id", person.id);

      if (removeError) throw removeError;

      note("അംഗത്തെ നീക്കം ചെയ്തു");
    }

    if (choice === "4") {
      const { data: members, error } = await db
        .from("chat_members")
        .select("user_id")
        .eq("chat_id", activeChat);

      if (error) throw error;

      const ids = (members || []).map(m => m.user_id);

      if (!ids.length) {
        alert("അംഗങ്ങളില്ല");
        return;
      }

      const { data: people, error: peopleError } =
        await db.from("profiles")
          .select("full_name,username")
          .in("id", ids);

      if (peopleError) throw peopleError;

      const list = (people || []).map(p =>
        (p.full_name || "Member") +
        " — @" + (p.username || "")
      ).join("\n");

      alert("GROUP MEMBERS\n\n" + list);
    }

  } catch (error) {
    note("Group Admin: " + error.message);
  }
};

/* ADD GROUP MEMBER */

async function ichuAddGroupMember(phone) {
  const digits = phoneDigits(phone);

  if (!/^\d{10,15}$/.test(digits)) {
    note("ശരിയായ ഫോൺ നമ്പർ നൽകുക");
    return;
  }

  const { data: person, error } = await db
    .from("profiles")
    .select("id,full_name")
    .eq("username", phoneUsername(digits))
    .maybeSingle();

  if (error) {
    note(error.message);
    return;
  }

  if (!person) {
    note("ഈ നമ്പറിൽ അക്കൗണ്ട് കണ്ടെത്തിയില്ല");
    return;
  }

  if (person.id === currentUser.id) {
    note("നിങ്ങൾ ഇതിനകം ഗ്രൂപ്പിലുണ്ട്");
    return;
  }

  const { error: addError } = await db
    .from("chat_members")
    .insert({
      chat_id: activeChat,
      user_id: person.id
    });

  if (addError) {
    if (addError.code === "23505") {
      note("ഈ അംഗം ഇതിനകം ഗ്രൂപ്പിലുണ്ട്");
    } else {
      note(addError.message);
    }

    return;
  }

  note(
    (person.full_name || "അംഗം") +
    " ഗ്രൂപ്പിൽ ചേർന്നു"
  );

  await refreshGroups();
}

/* ADD STATUS */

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

/* REFRESH STATUS */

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

    time.style.cssText =
      "display:block;margin-top:8px;color:#91aaa2";

    card.append(text, time);

    $("statusList").append(card);
  });
}

/* LOGOUT */

$("logoutBtn").onclick = async () => {
  try {
    if (messageChannel) {
      await db.removeChannel(messageChannel);
      messageChannel = null;
    }

    const { error } = await db.auth.signOut();

    if (error) throw error;

    currentUser = null;
    currentProfile = null;
    activeChat = null;

    showAuth();

    note("Logged out");

  } catch (error) {
    note(error.message);
  }
};

/* SETTINGS */

$("settingsBtn").onclick = () => {
  note("കൂടുതൽ Settings ഉടൻ ചേർക്കാം");
};

/* CHAT MENU DEFAULT */

$("chatMenuBtn").onclick = () => {
  note("Chat Options");
};

/* SESSION RESTORE */

async function startApp() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    note(error.message);
    showAuth();
    return;
  }

  if (data.session?.user) {
    currentUser = data.session.user;

    try {
      await loadApp();
    } catch (error) {
      note("App: " + error.message);
      showAuth();
    }
  } else {
    showAuth();
  }
}

/* START */

startApp();
