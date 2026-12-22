# ICHU LIVE — Safety UI Copy and Interaction Specification

**Status:** Localization and interaction proposal only — no UI wiring or safety API is implemented.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`
**Locales:** Malayalam (`ml`), English (`en`), Arabic (`ar`), Hindi (`hi`), Urdu (`ur`).

## 1. Shared interaction rules

- Use short, direct language. Do not shame users or assume a report is proven.
- Destructive or consequential actions require a clear confirmation step.
- Block and Mute are reversible; show an Undo action after success where safe.
- Report submission must not promise removal or a response deadline.
- Do not expose reporter identity, report counts, internal review states, or moderator notes.
- A user who is blocked/muted must not be told who applied the control.
- Every state must have loading, success, error, empty, and retry behavior.
- Buttons must be real, single-tap controls with accessible labels and visible pressed/disabled states.
- RTL locales (`ar`, `ur`) must mirror layout direction, but keep phone numbers, IDs, and timestamps in appropriate LTR isolation.
- Never rely on color alone to indicate report status or moderation outcomes.

## 2. Core labels

| Key | ml | en | ar | hi | ur |
|---|---|---|---|---|---|
| `live_report` | റിപ്പോർട്ട് ചെയ്യുക | Report | إبلاغ | रिपोर्ट करें | رپورٹ کریں |
| `live_block` | ബ്ലോക്ക് ചെയ്യുക | Block | حظر | ब्लॉक करें | بلاک کریں |
| `live_mute` | മ്യൂട്ട് ചെയ്യുക | Mute | كتم | म्यूट करें | خاموش करें |
| `live_unblock` | ബ്ലോക്ക് ഒഴിവാക്കുക | Unblock | إلغاء الحظر | अनब्लॉक करें | بلاک ختم کریں |
| `live_unmute` | മ്യൂട്ട് ഒഴിവാക്കുക | Unmute | إلغاء الكتم | अनम्यूट करें | خاموشی ختم کریں |
| `live_appeal` | അപ്പീൽ നൽകുക | Appeal | تقديم اعتراض | अपील करें | اپیل کریں |
| `live_cancel` | റദ്ദാക്കുക | Cancel | إلغاء | रद्द करें | منسوخ کریں |
| `live_submit` | സമർപ്പിക്കുക | Submit | إرسال | जमा करें | جمع کریں |
| `live_done` | പൂർത്തിയായി | Done | تم | हो गया | مکمل |
| `live_retry` | വീണ്ടും ശ്രമിക്കുക | Try again | إعادة المحاولة | फिर से कोशिश करें | دوبارہ کوشش کریں |

## 3. Report flow

### Reason labels

| Key | ml | en | ar | hi | ur |
|---|---|---|---|---|---|
| `report_spam` | സ്പാം | Spam | محتوى مزعج | स्पैम | اسپام |
| `report_harassment` | ഉപദ്രവം | Harassment | مضايقة | उत्पीड़न | ہراسانی |
| `report_hate` | വിദ്വേഷം | Hate | خطاب كراهية | नफ़रत | نفرت انگیزی |
| `report_sexual` | ലൈംഗിക ഉള്ളടക്കം | Sexual content | محتوى جنسي | यौन सामग्री | جنسی مواد |
| `report_violence` | അക്രമം | Violence | عنف | हिंसा | تشدد |
| `report_misinformation` | തെറ്റായ വിവരം | Misinformation | معلومات مضللة | भ्रामक जानकारी | گمراہ کن معلومات |
| `report_impersonation` | ആൾമാറാട്ടം | Impersonation | انتحال شخصية | किसी और की पहचान अपनाना | کسی اور کی نقالی |
| `report_other` | മറ്റുള്ളവ | Other | أخرى | अन्य | دیگر |

### Supporting copy

| Key | ml | en | ar | hi | ur |
|---|---|---|---|---|---|
| `report_title` | ഈ പോസ്റ്റ് റിപ്പോർട്ട് ചെയ്യണോ? | Report this post? | هل تريد الإبلاغ عن هذا المنشور؟ | क्या आप इस पोस्ट की रिपोर्ट करना चाहते हैं? | کیا آپ اس پوسٹ کی رپورٹ کرنا چاہتے ہیں؟ |
| `report_reason_hint` | കാരണം തിരഞ്ഞെടുക്കുക | Choose a reason | اختر سببًا | एक कारण चुनें | وجہ منتخب کریں |
| `report_details_hint` | കൂടുതൽ വിശദാംശങ്ങൾ (ഐച്ഛികം) | More details (optional) | تفاصيل إضافية (اختياري) | अतिरिक्त विवरण (वैकल्पिक) | مزید تفصیل (اختیاری) |
| `report_received` | റിപ്പോർട്ട് ലഭിച്ചു. ഞങ്ങളുടെ ടീം പരിശോധിക്കും. | Report received. Our team will review it. | تم استلام البلاغ. سيراجعه فريقنا. | रिपोर्ट मिल गई है। हमारी टीम इसकी समीक्षा करेगी। | رپورٹ موصول ہو گئی ہے۔ ہماری ٹیم اس کا جائزہ لے گی۔ |
| `report_no_promise` | റിപ്പോർട്ട് നൽകിയതുകൊണ്ട് മാത്രം പോസ്റ്റ് നീക്കം ചെയ്യണമെന്നില്ല. | A report does not automatically remove a post. | لا يؤدي البلاغ تلقائيًا إلى إزالة المنشور. | रिपोर्ट करने से पोस्ट अपने-आप नहीं हटती। | رپورٹ کرنے سے پوسٹ خودکار طور پر حذف نہیں ہوتی۔ |

## 4. Block and Mute flow

| Key | ml | en | ar | hi | ur |
|---|---|---|---|---|---|
| `block_confirm_title` | ഈ ഉപയോക്താവിനെ ബ്ലോക്ക് ചെയ്യണോ? | Block this user? | هل تريد حظر هذا المستخدم؟ | क्या आप इस उपयोगकर्ता को ब्लॉक करना चाहते हैं? | کیا آپ اس صارف کو بلاک کرنا چاہتے ہیں؟ |
| `block_confirm_body` | ഈ വ്യക്തിയുടെ പോസ്റ്റുകൾ നിങ്ങളുടെ ഫീഡിൽ കാണിക്കില്ല. പിന്നീട് ബ്ലോക്ക് ഒഴിവാക്കാം. | Their posts will be hidden from your feed. You can unblock them later. | ستُخفى منشوراته من خلاصتك. يمكنك إلغاء الحظر لاحقًا. | उनकी पोस्ट आपकी फ़ीड में छिप जाएँगी। आप बाद में अनब्लॉक कर सकते हैं। | ان کی پوسٹس آپ کی فیڈ سے چھپ جائیں گی۔ آپ بعد میں بلاک ختم کر سکتے ہیں۔ |
| `block_success` | ഉപയോക്താവിനെ ബ്ലോക്ക് ചെയ്തു. | User blocked. | تم حظر المستخدم. | उपयोगकर्ता ब्लॉक हो गया। | صارف بلاک ہو گیا۔ |
| `mute_confirm_title` | ഈ ഉപയോക്താവിനെ മ്യൂട്ട് ചെയ്യണോ? | Mute this user? | هل تريد كتم هذا المستخدم؟ | क्या आप इस उपयोगकर्ता को म्यूट करना चाहते हैं? | کیا آپ اس صارف کو خاموش کرنا چاہتے ہیں؟ |
| `mute_confirm_body` | ഈ വ്യക്തിയുടെ പോസ്റ്റുകൾ നിങ്ങളുടെ ഫീഡിൽ മറയ്ക്കും. പിന്നീട് മ്യൂട്ട് ഒഴിവാക്കാം. | Their posts will be hidden from your feed. You can unmute them later. | ستُخفى منشوراته من خلاصتك. يمكنك إلغاء الكتم لاحقًا. | उनकी पोस्ट आपकी फ़ीड में छिप जाएँगी। आप बाद में अनम्यूट कर सकते हैं। | ان کی پوسٹس آپ کی فیڈ سے چھپ جائیں گی۔ آپ بعد میں خاموشی ختم کر سکتے ہیں۔ |
| `mute_success` | ഉപയോക്താവിനെ മ്യൂട്ട് ചെയ്തു. | User muted. | تم كتم المستخدم. | उपयोगकर्ता म्यूट हो गया। | صارف خاموش کر دیا گیا۔ |
| `block_list_empty` | ബ്ലോക്ക് ചെയ്ത ഉപയോക്താക്കൾ ഇല്ല. | No blocked users. | لا يوجد مستخدمون محظورون. | कोई ब्लॉक किया हुआ उपयोगकर्ता नहीं है। | کوئی بلاک شدہ صارف نہیں۔ |
| `mute_list_empty` | മ്യൂട്ട് ചെയ്ത ഉപയോക്താക്കൾ ഇല്ല. | No muted users. | لا يوجد مستخدمون مكتومون. | कोई म्यूट किया हुआ उपयोगकर्ता नहीं है। | کوئی خاموش کیا گیا صارف نہیں۔ |

## 5. Appeal flow

| Key | ml | en | ar | hi | ur |
|---|---|---|---|---|---|
| `appeal_title` | തീരുമാനത്തിനെതിരെ അപ്പീൽ | Appeal this decision | الاعتراض على هذا القرار | इस निर्णय के खिलाफ अपील करें | اس فیصلے کے خلاف اپیل کریں |
| `appeal_body` | ഈ നടപടി തെറ്റാണെന്ന് നിങ്ങൾ കരുതുന്നുവെങ്കിൽ വിശദീകരിക്കുക. | If you think this action was incorrect, tell us why. | إذا كنت تعتقد أن هذا الإجراء غير صحيح، فاشرح السبب. | यदि आपको लगता है कि यह कार्रवाई गलत है, तो कारण बताएं। | اگر آپ کو لگتا ہے کہ یہ کارروائی غلط ہے تو وجہ بتائیں۔ |
| `appeal_details_hint` | നിങ്ങളുടെ വിശദീകരണം (പരമാവധി 1000 അക്ഷരങ്ങൾ) | Your explanation (up to 1,000 characters) | توضيحك (حتى 1000 حرف) | आपका स्पष्टीकरण (अधिकतम 1,000 अक्षर) | آپ کی وضاحت (زیادہ سے زیادہ 1000 حروف) |
| `appeal_received` | അപ്പീൽ ലഭിച്ചു. വീണ്ടും പരിശോധിക്കും. | Appeal received. The decision will be reviewed. | تم استلام الاعتراض. ستتم مراجعة القرار. | अपील मिल गई है। निर्णय की दोबारा समीक्षा होगी। | اپیل موصول ہو گئی ہے۔ فیصلے کا دوبارہ جائزہ لیا جائے گا۔ |
| `appeal_upheld` | മുൻ തീരുമാനം നിലനിർത്തി. | Original decision upheld. | تم تأييد القرار الأصلي. | मूल निर्णय बरकरार रखा गया। | اصل فیصلہ برقرار رکھا گیا۔ |
| `appeal_reversed` | തീരുമാനം മാറ്റി. | Decision reversed. | تم إلغاء القرار. | निर्णय बदल दिया गया। | فیصلہ تبدیل کر دیا گیا۔ |
| `appeal_modified` | തീരുമാനം തിരുത്തി. | Decision modified. | تم تعديل القرار. | निर्णय में बदलाव किया गया। | فیصلے میں ترمیم کی گئی۔ |

## 6. Error and empty states

Provide localized, non-sensitive messages for:
- Network unavailable: explain that the action was not confirmed; offer Retry.
- Session expired: ask the user to sign in again; do not silently retry a protected action.
- Rate limited: ask the user to wait and try later; show only a safe retry time.
- Post unavailable: say the post cannot be found or is no longer available; do not reveal whether it was hidden, removed, or deleted by another user.
- Action failed: state that no change was confirmed; avoid optimistic success UI.
- No appeal available: explain that this action cannot currently be appealed and provide a support path only if one exists.

## 7. UI behavior and accessibility checklist

- Report, Block, and Mute appear in a single overflow menu with clear labels and icons.
- Report opens a focused sheet/dialog; selecting a reason is required, details optional.
- Block/Mute show a confirmation dialog with the effect explained before commit.
- Success appears only after the server confirms the action.
- Undo is offered only if the server confirms and the undo endpoint is available.
- Double taps must not create duplicate reports or repeated state changes; disable while pending and use server idempotency.
- Use at least 44 CSS px target size for touch controls.
- Focus moves into dialogs and returns to the invoking control when closed.
- All interactive controls have accessible names; status changes are announced to assistive technology.
- RTL layout must be tested on Android Chrome for Arabic and Urdu; punctuation, mixed numerals, timestamps, and IDs must remain readable.
- Test long names, long text, narrow screens, large font settings, and offline/reconnect states.
- Keep the existing app language selection as the source of truth; never mix Malayalam UI text into English mode or vice versa.

## 8. Implementation gate

This specification is not a claim that any labels or controls are wired into the app. Before coding:
1. Confirm exact localization key naming and existing dictionary structure in `app.js`.
2. Add keys to all five locale dictionaries and verify missing-key detection.
3. Wire UI only to a test API/environment; no fake success states.
4. Add unit tests for locale completeness and RTL direction.
5. Add two-account authorization tests for report/block/mute/appeal privacy.
6. Complete Android manual review before any production release.

No database, RLS, grants, Edge Functions, secrets, or deployment changes are authorized by this document. Preserve existing chat/community features and do not modify `clever-task`.
