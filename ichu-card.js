(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const modal = $("ichuCardModal");
  const fields = { name: $("ichuCardName"), phone: $("ichuCardPhone"), about: $("ichuCardAbout") };
  if (!modal || !fields.name || !fields.phone || !fields.about) return;
  const status = $("ichuCardStatus");
  const preview = () => {
    $("ichuCardPreviewName").textContent = fields.name.value.trim() || "ICHU CHAT അംഗം";
    $("ichuCardPreviewPhone").textContent = fields.phone.value.trim();
    $("ichuCardPreviewAbout").textContent = fields.about.value.trim() || "Connect Beyond Limits";
  };
  const open = () => {
    try {
      const saved = JSON.parse(localStorage.getItem("ichu_card_profile_v1") || "null");
      if (saved && typeof saved === "object") {
        fields.name.value = typeof saved.name === "string" ? saved.name : "";
        fields.phone.value = typeof saved.phone === "string" ? saved.phone : "";
        fields.about.value = typeof saved.about === "string" ? saved.about : "";
      }
    } catch (_) {}
    preview(); status.textContent = "";
    modal.classList.remove("hidden");
    fields.name.focus();
  };
  const close = () => modal.classList.add("hidden");
  const getText = () => {
    const name = fields.name.value.trim();
    if (!name) { status.textContent = "പേര് നൽകുക."; fields.name.focus(); return ""; }
    return ["ICHU CARD", name, fields.phone.value.trim() ? "ഫോൺ: " + fields.phone.value.trim() : "", fields.about.value.trim(), "A Product of ICHUNETCKD", "ICHU CHAT · Connect Beyond Limits"].filter(Boolean).join("\n");
  };
  $("ichuCardOpenBtn")?.addEventListener("click", open);
  $("ichuCardCloseBtn")?.addEventListener("click", close);
  modal.addEventListener("click", (event) => { if (event.target === modal) close(); });
  Object.values(fields).forEach((field) => field.addEventListener("input", preview));
  $("ichuCardSaveBtn")?.addEventListener("click", () => {
    const text = getText(); if (!text) return;
    try {
      localStorage.setItem("ichu_card_profile_v1", JSON.stringify({
        name: fields.name.value.trim(), phone: fields.phone.value.trim(), about: fields.about.value.trim()
      }));
      status.textContent = "ഈ ഫോണിൽ കാർഡ് സേവ് ചെയ്തു.";
    } catch (_) { status.textContent = "ഈ ബ്രൗസറിൽ സേവ് ചെയ്യാൻ കഴിഞ്ഞില്ല."; }
  });
  $("ichuCardShareBtn")?.addEventListener("click", async () => {
    const text = getText(); if (!text) return;
    const data = { title: "ICHU CARD", text };
    try {
      if (navigator.share) { await navigator.share(data); status.textContent = "പങ്കിടൽ തുറന്നു."; }
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); status.textContent = "കാർഡ് കോപ്പി ചെയ്തു. ഇനി ഇഷ്ടമുള്ള ആപ്പിൽ പേസ്റ്റ് ചെയ്യാം."; }
      else { status.textContent = "ഈ ബ്രൗസറിൽ പങ്കിടൽ ലഭ്യമല്ല."; }
    } catch (error) {
      if (error && error.name === "AbortError") status.textContent = "പങ്കിടൽ റദ്ദാക്കി.";
      else status.textContent = "പങ്കിടാൻ കഴിഞ്ഞില്ല. വീണ്ടും ശ്രമിക്കുക.";
    }
  });
})();
