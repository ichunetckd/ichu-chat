/* ICHU CHAT — first-use feature guides and Help centre. */
(function () {
  "use strict";
  const VERSION = "1";
  let userScope = "guest";
  let activeModal = null;
  let replayTarget = null;
  const seen = (id) => {
    try { return localStorage.getItem("ichu_guide_" + VERSION + "_" + userScope + "_" + id) === "1"; }
    catch (_) { return false; }
  };
  const markSeen = (id) => {
    try { localStorage.setItem("ichu_guide_" + VERSION + "_" + userScope + "_" + id, "1"); }
    catch (_) {}
  };
  const lang = () => {
    const value = document.documentElement.lang || "ml";
    return ["ml", "en", "ar", "hi", "ur"].includes(value) ? value : "en";
  };
  const copy = {
    ml: {
      help:"സഹായം", close:"അടയ്ക്കുക", continue:"മനസ്സിലായി · തുടരുക", later:"ഇപ്പോൾ വേണ്ട", how:"എങ്ങനെ ഉപയോഗിക്കാം", permissions:"അനുമതികൾ", cost:"ചെലവ്", privacy:"സ്വകാര്യതയും സുരക്ഷയും",
      welcome:["ICHU CHAT-ലേക്ക് സ്വാഗതം","ചാറ്റ്, ഗ്രൂപ്പുകൾ, സ്റ്റാറ്റസ്, കോളുകൾ, മീറ്റിംഗുകൾ, സമൂഹസേവനങ്ങൾ എന്നിവ ഒരിടത്ത് ഉപയോഗിക്കാം.","ആവശ്യമായ ഫീച്ചർ തിരഞ്ഞെടുക്കുക. ആദ്യമായി തുറക്കുമ്പോൾ അതിന്റെ മാർഗ്ഗനിർദ്ദേശം കാണിക്കും.","അനുമതി ആവശ്യമായ ഫീച്ചർ ഉപയോഗിക്കുമ്പോൾ മാത്രം ചോദിക്കും.","ആപ്പ് ഉപയോഗിക്കാൻ ഇന്റർനെറ്റ് ഡാറ്റ ആവശ്യമാണ്; സേവനങ്ങളുടെ ലഭ്യതയും ചെലവും ഫീച്ചർ അനുസരിച്ച് മാറാം.","പാസ്‌വേഡ്, OTP, സ്വകാര്യ വിവരങ്ങൾ എന്നിവ ആരുമായും പങ്കിടരുത്."],
      chats:["സ്വകാര്യ ചാറ്റുകൾ","ICHU CHAT അംഗങ്ങളുമായി വ്യക്തിഗത സന്ദേശങ്ങൾ കൈമാറാം.","അംഗത്തെ തിരഞ്ഞെടുത്ത് ചാറ്റ് തുറക്കുക. സന്ദേശം എഴുതിയ ശേഷം Send അമർത്തുക.","ടെക്സ്റ്റിന് പ്രത്യേക അനുമതി വേണ്ട; ഫോട്ടോ, ഫയൽ, വോയ്സ് എന്നിവയ്ക്കു ബന്ധപ്പെട്ട അനുമതി ചോദിക്കാം.","സാധാരണ ഡാറ്റാ ഉപയോഗം മാത്രം; മൊബൈൽ ഡാറ്റാ നിരക്ക് നിങ്ങളുടെ നെറ്റ്‌വർക്ക് ദാതാവിനനുസരിച്ചിരിക്കും.","സന്ദേശങ്ങൾ അക്കൗണ്ടും ചാറ്റ് അംഗത്വവും അടിസ്ഥാനമാക്കി ലഭ്യമാകും. അതീവ രഹസ്യ വിവരങ്ങൾ അയക്കരുത്."],
      groups:["ഗ്രൂപ്പുകൾ","ഒരേ വിഷയത്തിൽ നിരവധി അംഗങ്ങളുമായി ഒരുമിച്ച് സംസാരിക്കാം.","ഗ്രൂപ്പ് സൃഷ്ടിക്കുക, പേര് നൽകുക, അംഗങ്ങളെ ചേർക്കുക; തുടർന്ന് ഗ്രൂപ്പിൽ സന്ദേശം അയക്കാം.","അംഗങ്ങളെ ചേർക്കാൻ കോൺടാക്ട് തിരഞ്ഞെടുക്കുമ്പോൾ അനുമതി ആവശ്യമായി വരാം.","സാധാരണ ഡാറ്റാ ഉപയോഗം; ഗ്രൂപ്പ് ഉപയോഗത്തിന് പ്രത്യേക ഫീസ് നിലവിൽ ഇല്ല.","ഗ്രൂപ്പിലെ അംഗങ്ങൾക്ക് പങ്കിട്ട സന്ദേശങ്ങൾ കാണാം. പരിചയമില്ലാത്തവരെ ചേർക്കുമ്പോൾ ശ്രദ്ധിക്കുക."],
      status:["സ്റ്റാറ്റസ്","ഫോട്ടോ, വീഡിയോ, എഴുത്ത് എന്നിവ 24 മണിക്കൂർ പങ്കിടാം.","Add Status അമർത്തി എഴുത്ത്/ഫോട്ടോ/വീഡിയോ തിരഞ്ഞെടുക്കുക; പരിശോധിച്ച് Publish ചെയ്യുക.","ഫോട്ടോ/വീഡിയോ തിരഞ്ഞെടുക്കുമ്പോൾ ഗാലറി അല്ലെങ്കിൽ ക്യാമറ അനുമതി ചോദിക്കാം.","അപ്‌ലോഡ് ചെയ്യുമ്പോൾ ഇന്റർനെറ്റ് ഡാറ്റ ഉപയോഗിക്കും.","പങ്കിടുന്നതിന് മുമ്പ് ഉള്ളടക്കം പരിശോധിക്കുക. വ്യക്തിഗത/സൂക്ഷ്മ വിവരങ്ങൾ സ്റ്റാറ്റസിൽ ഇടരുത്."],
      calls:["വോയ്സ്, വീഡിയോ കോളുകൾ","ഇന്റർനെറ്റ് വഴി മറ്റൊരു അംഗവുമായി തത്സമയം സംസാരിക്കാം.","ചാറ്റ് തുറന്ന് Voice അല്ലെങ്കിൽ Video Call തിരഞ്ഞെടുക്കുക; ആവശ്യമെങ്കിൽ മൈക്ക്/ക്യാമറ ഓൺ ചെയ്യുക.","മൈക്രോഫോൺ, ക്യാമറ അനുമതികൾ ആവശ്യമാണ്; അനുമതി നിഷേധിച്ചാൽ ആ ഫീച്ചർ പ്രവർത്തിക്കില്ല.","കോളുകൾ ഡാറ്റ ഉപയോഗിക്കും. നെറ്റ്‌വർക്ക്/സേവന ദാതാവിന്റെ നിരക്കുകൾ ബാധകമാകും.","കോളിൽ ചേരുന്നതിന് മുമ്പ് വ്യക്തിയെ ഉറപ്പാക്കുക. റെക്കോർഡിംഗ്/സ്ക്രീൻ പങ്കിടൽ ഉണ്ടെങ്കിൽ സമ്മതം നേടുക."],
      community:["ICHU COMMUNITY","പൊതുവായ വിഷയങ്ങൾ ചർച്ച ചെയ്യാനും വിവരങ്ങൾ പങ്കിടാനും ഉള്ള അംഗങ്ങളുടെ വേദി.","Community തുറന്ന് നിയമങ്ങൾ വായിക്കുക; ചേരാൻ തീരുമാനിച്ചാൽ Join അമർത്തുക.","സാധാരണ ടെക്സ്റ്റ് ചർച്ചയ്ക്ക് പ്രത്യേക അനുമതി വേണ്ട.","സാധാരണ ഇന്റർനെറ്റ് ഡാറ്റ മാത്രം.","പൊതുവേദിയിൽ പങ്കിടുന്ന കാര്യങ്ങൾ മറ്റ് അംഗങ്ങൾ കാണാം. ഫോൺ നമ്പർ, വിലാസം, പാസ്‌വേഡ് പോലുള്ള വിവരങ്ങൾ ഇടരുത്."],
      meet:["ICHU MEET","ഒന്നിലധികം ആളുകൾക്ക് ലിങ്ക് ഉപയോഗിച്ച് വീഡിയോ മീറ്റിംഗിൽ ചേരാം.","Create Meeting അമർത്തി ലിങ്ക് പങ്കിടുക; മറ്റുള്ളവർക്ക് ലിങ്ക്/കോഡ് ഉപയോഗിച്ച് ചേരാം.","മൈക്രോഫോൺ, ക്യാമറ; സ്ക്രീൻ പങ്കിടലിന് ബ്രൗസർ/ഉപകരണ അനുമതി ആവശ്യമായേക്കാം.","നിലവിലെ പരീക്ഷണ കണക്ഷൻ Jitsi പൊതുസേവനമാണ്. സ്ഥിരമായ സൗജന്യ സേവനമോ ലഭ്യതയോ ഉറപ്പില്ല; ഡാറ്റ ഉപയോഗിക്കും.","പങ്കെടുക്കുന്നവർക്ക് നിങ്ങളുടെ പേര്/ശബ്ദം/വീഡിയോ ദൃശ്യമാകും. ലിങ്ക് വിശ്വസിക്കുന്നവർക്കു മാത്രം അയക്കുക."],
      profile:["പ്രൊഫൈൽ","നിങ്ങളുടെ പേര്, ചിത്രം, അക്കൗണ്ട് വിവരങ്ങൾ ക്രമീകരിക്കാം.","Settings അല്ലെങ്കിൽ Profile തുറന്ന് ആവശ്യമായ വിവരങ്ങൾ മാറ്റി Save ചെയ്യുക.","ചിത്രം മാറ്റുമ്പോൾ ഗാലറി അനുമതി ചോദിക്കാം.","സാധാരണ ഡാറ്റാ ഉപയോഗം മാത്രം.","പൊതുവായി കാണാവുന്ന വിവരങ്ങളിൽ സ്വകാര്യത പാലിക്കുക. ഫോൺ നമ്പർ/അധിക വിവരങ്ങൾ പങ്കിടുന്നതിന് മുമ്പ് പരിശോധിക്കുക."],
      settings:["ക്രമീകരണങ്ങൾ","ഭാഷ, സ്വകാര്യത, അറിയിപ്പുകൾ, അക്കൗണ്ട് നിയന്ത്രണം എന്നിവ ഇവിടെ ക്രമീകരിക്കാം.","Settings തുറന്ന് വിഭാഗം തിരഞ്ഞെടുക്കുക; മാറ്റങ്ങൾ വായിച്ച് സ്ഥിരീകരിക്കുക.","അറിയിപ്പുകൾ, കോൺടാക്ടുകൾ തുടങ്ങിയവയ്ക്ക് ആവശ്യമായപ്പോൾ മാത്രം അനുമതി ചോദിക്കും.","ക്രമീകരണങ്ങൾ ഉപയോഗിക്കാൻ പ്രത്യേക ഫീസ് ഇല്ല.","അറിയാത്ത ലിങ്കുകൾ തുറക്കരുത്. നിങ്ങളുടെ അക്കൗണ്ട് സുരക്ഷിതമാക്കാൻ ശക്തമായ പാസ്‌വേഡ് ഉപയോഗിക്കുക."]
    },
    en: {
      help:"Help", close:"Close", continue:"Got it · Continue", later:"Not now", how:"How to use", permissions:"Permissions", cost:"Cost", privacy:"Privacy & safety",
      welcome:["Welcome to ICHU CHAT","Use chats, groups, status, calls, meetings and community services in one place.","Choose a feature. Its guide appears the first time you open it.","Permissions are requested only when a feature needs them.","Internet data is required; availability and costs may vary by feature.","Never share your password, OTP or sensitive personal information."],
      chats:["Private chats","Exchange individual messages with ICHU CHAT members.","Find a member, open the chat, write a message and tap Send.","Text needs no special permission. Photos, files or voice features may request access.","Uses internet data; your carrier's data charges may apply.","Messages are available according to account and chat membership. Avoid sending highly sensitive information."],
      groups:["Groups","Talk with multiple members in one shared conversation.","Create a group, name it, add members and start messaging.","Contact access may be requested if you choose people from your phone contacts.","Uses internet data; no separate group fee is currently charged.","Group members can see content shared in the group. Add only people you trust."],
      status:["Status","Share a photo, video or text update for 24 hours.","Tap Add Status, choose text/photo/video, review it and publish.","Gallery or camera access may be requested when selecting or capturing media.","Uploading uses internet data.","Review the audience and content before publishing. Do not post sensitive personal details."],
      calls:["Voice & video calls","Talk live with another member over the internet.","Open a chat and choose Voice Call or Video Call; enable mic/camera when prompted.","Microphone and camera permissions are required for their respective call modes.","Calls use data; carrier charges and service availability may apply.","Verify who you are calling. Get consent before recording or sharing a screen."],
      community:["ICHU COMMUNITY","A member space for public discussions and useful announcements.","Open Community, read its rules and tap Join if you choose to participate.","No special permission is needed for text discussions.","Uses ordinary internet data.","Other members may see what you post. Never publish passwords, OTPs, private addresses or sensitive details."],
      meet:["ICHU MEET","Join multi-person video meetings using a shareable link.","Tap Create Meeting and share the invite link; others can join with the link or code.","Microphone and camera; screen sharing may require browser/device permission.","The current trial uses the public Jitsi service. Permanent free availability is not guaranteed; meetings use data.","Participants may see/hear your name, voice and video. Share links only with intended people."],
      profile:["Profile","Manage your display name, photo and account information.","Open Profile or Settings, edit the information and save your changes.","Gallery access may be requested when changing your photo.","Uses ordinary internet data.","Check what information is visible before sharing. Avoid exposing unnecessary personal details."],
      settings:["Settings","Manage language, privacy, notifications and account controls.","Open Settings, choose a section and review each change before saving.","Permissions such as notifications or contacts are requested only when needed.","No separate fee for settings.","Use a strong password and do not open links or requests you do not trust."]
    },
    ar: {
      help:"المساعدة", close:"إغلاق", continue:"فهمت · متابعة", later:"ليس الآن", how:"طريقة الاستخدام", permissions:"الأذونات", cost:"التكلفة", privacy:"الخصوصية والأمان",
      welcome:["مرحباً بك في ICHU CHAT","استخدم المحادثات والمجموعات والحالة والمكالمات والاجتماعات وخدمات المجتمع في مكان واحد.","اختر ميزة؛ سيظهر دليلها عند فتحها لأول مرة.","لن نطلب الأذونات إلا عندما تحتاج إليها الميزة.","يلزم اتصال بالإنترنت؛ وقد تختلف التكاليف والتوافر حسب الميزة.","لا تشارك كلمة المرور أو رمز OTP أو معلوماتك الحساسة."],
      chats:["المحادثات الخاصة","تبادل الرسائل الفردية مع أعضاء ICHU CHAT.","ابحث عن عضو وافتح المحادثة واكتب رسالتك ثم اضغط إرسال.","لا يحتاج النص إلى إذن خاص؛ وقد تطلب الصور والملفات والصوت أذونات مناسبة.","تُستخدم بيانات الإنترنت وقد يفرض مزود الشبكة رسوماً.","تتاح الرسائل وفق الحساب وعضوية المحادثة. تجنب إرسال معلومات شديدة الحساسية."],
      groups:["المجموعات","تحدث مع عدة أعضاء في محادثة مشتركة.","أنشئ مجموعة وسمّها وأضف الأعضاء ثم ابدأ المراسلة.","قد يُطلب الوصول إلى جهات الاتصال عند اختيار أشخاص من هاتفك.","تُستخدم بيانات الإنترنت؛ ولا توجد حالياً رسوم منفصلة للمجموعات.","يمكن لأعضاء المجموعة رؤية ما يُشارك فيها. أضف الأشخاص الذين تثق بهم فقط."],
      status:["الحالة","شارك صورة أو فيديو أو نصاً لمدة 24 ساعة.","اضغط إضافة حالة واختر النص أو الصورة أو الفيديو ثم راجع وانشر.","قد يُطلب إذن المعرض أو الكاميرا عند اختيار الوسائط أو التقاطها.","يستخدم الرفع بيانات الإنترنت.","راجع المحتوى قبل النشر ولا تشارك بيانات شخصية حساسة."],
      calls:["المكالمات الصوتية والمرئية","تحدث مباشرة مع عضو آخر عبر الإنترنت.","افتح محادثة واختر مكالمة صوتية أو مرئية وفعّل الميكروفون أو الكاميرا عند الطلب.","يلزم إذن الميكروفون والكاميرا حسب نوع المكالمة.","تستخدم المكالمات البيانات وقد تطبق رسوم الشبكة.","تحقق من هوية المتصل به واحصل على الموافقة قبل التسجيل أو مشاركة الشاشة."],
      community:["مجتمع ICHU","مساحة للأعضاء للنقاشات العامة والإعلانات المفيدة.","افتح المجتمع واقرأ القواعد واضغط انضمام إذا رغبت.","لا يلزم إذن خاص للنقاش النصي.","يستخدم بيانات الإنترنت العادية.","قد يرى الأعضاء الآخرون منشوراتك. لا تنشر كلمات المرور أو رموز OTP أو العناوين الخاصة."],
      meet:["ICHU MEET","انضم إلى اجتماعات فيديو متعددة المشاركين عبر رابط.","اضغط إنشاء اجتماع وشارك الرابط؛ ويمكن للآخرين الانضمام بالرابط أو الرمز.","الميكروفون والكاميرا؛ وقد يتطلب عرض الشاشة إذن المتصفح أو الجهاز.","التجربة الحالية تستخدم خدمة Jitsi العامة. لا نضمن استمرار توفرها مجاناً؛ وتستخدم الاجتماعات البيانات.","قد يرى المشاركون اسمك وصوتك وفيديوك. شارك الرابط مع الأشخاص المقصودين فقط."],
      profile:["الملف الشخصي","أدر اسم العرض والصورة ومعلومات الحساب.","افتح الملف الشخصي أو الإعدادات وعدّل المعلومات ثم احفظ.","قد يُطلب إذن المعرض عند تغيير الصورة.","يستخدم بيانات الإنترنت العادية.","تحقق من المعلومات الظاهرة ولا تكشف بيانات شخصية غير ضرورية."],
      settings:["الإعدادات","أدر اللغة والخصوصية والإشعارات والحساب.","افتح الإعدادات واختر القسم وراجع التغيير قبل الحفظ.","تُطلب أذونات الإشعارات أو جهات الاتصال عند الحاجة فقط.","لا توجد رسوم منفصلة للإعدادات.","استخدم كلمة مرور قوية ولا تفتح الروابط أو الطلبات غير الموثوقة."]
    },
    hi: {
      help:"सहायता", close:"बंद करें", continue:"समझ गया · जारी रखें", later:"अभी नहीं", how:"कैसे उपयोग करें", permissions:"अनुमतियाँ", cost:"लागत", privacy:"गोपनीयता और सुरक्षा",
      welcome:["ICHU CHAT में आपका स्वागत है","चैट, समूह, स्टेटस, कॉल, मीटिंग और कम्युनिटी सेवाएँ एक जगह उपयोग करें।","कोई सुविधा चुनें। पहली बार खोलने पर उसका मार्गदर्शक दिखेगा।","अनुमतियाँ केवल तभी माँगी जाएँगी जब सुविधा को उनकी आवश्यकता होगी।","इंटरनेट डेटा आवश्यक है; सुविधा के अनुसार उपलब्धता और लागत बदल सकती है।","अपना पासवर्ड, OTP या संवेदनशील जानकारी साझा न करें।"],
      chats:["निजी चैट","ICHU CHAT सदस्यों के साथ व्यक्तिगत संदेश भेजें।","सदस्य खोजें, चैट खोलें, संदेश लिखें और Send दबाएँ।","टेक्स्ट के लिए विशेष अनुमति नहीं; फोटो, फ़ाइल या वॉइस के लिए अनुमति माँगी जा सकती है।","इंटरनेट डेटा उपयोग होगा; नेटवर्क प्रदाता शुल्क लगा सकता है।","संदेश खाते और चैट सदस्यता के अनुसार उपलब्ध होते हैं। अत्यंत संवेदनशील जानकारी न भेजें।"],
      groups:["समूह","एक साझा बातचीत में कई सदस्यों से बात करें।","समूह बनाएँ, नाम दें, सदस्य जोड़ें और संदेश भेजें।","फोन संपर्कों से लोगों को चुनने पर संपर्क अनुमति माँगी जा सकती है।","इंटरनेट डेटा उपयोग होगा; अभी समूह के लिए अलग शुल्क नहीं है।","समूह के सदस्य साझा सामग्री देख सकते हैं। केवल भरोसेमंद लोगों को जोड़ें।"],
      status:["स्टेटस","फोटो, वीडियो या टेक्स्ट अपडेट 24 घंटे साझा करें।","Add Status दबाएँ, टेक्स्ट/फोटो/वीडियो चुनें, जाँचें और प्रकाशित करें।","मीडिया चुनने या लेने पर गैलरी या कैमरा अनुमति माँगी जा सकती है।","अपलोड में इंटरनेट डेटा लगेगा।","प्रकाशित करने से पहले सामग्री जाँचें। निजी जानकारी साझा न करें।"],
      calls:["वॉइस और वीडियो कॉल","इंटरनेट पर दूसरे सदस्य से लाइव बात करें।","चैट खोलें और Voice Call या Video Call चुनें; माँगे जाने पर माइक/कैमरा चालू करें।","संबंधित कॉल मोड के लिए माइक्रोफ़ोन और कैमरा अनुमति आवश्यक है।","कॉल डेटा उपयोग करती हैं; नेटवर्क शुल्क लागू हो सकता है।","किसे कॉल कर रहे हैं पुष्टि करें। रिकॉर्डिंग या स्क्रीन शेयर से पहले सहमति लें।"],
      community:["ICHU COMMUNITY","सार्वजनिक चर्चा और उपयोगी घोषणाओं के लिए सदस्य मंच।","Community खोलें, नियम पढ़ें और चाहें तो Join दबाएँ।","टेक्स्ट चर्चा के लिए विशेष अनुमति नहीं चाहिए।","सामान्य इंटरनेट डेटा उपयोग होगा।","अन्य सदस्य आपकी पोस्ट देख सकते हैं। पासवर्ड, OTP या निजी पता साझा न करें।"],
      meet:["ICHU MEET","साझा लिंक से कई लोगों की वीडियो मीटिंग में शामिल हों।","Create Meeting दबाएँ और लिंक साझा करें; अन्य लोग लिंक या कोड से जुड़ सकते हैं।","माइक्रोफ़ोन और कैमरा; स्क्रीन शेयर के लिए ब्राउज़र/डिवाइस अनुमति लग सकती है।","वर्तमान परीक्षण सार्वजनिक Jitsi सेवा का उपयोग करता है। स्थायी मुफ्त उपलब्धता की गारंटी नहीं; डेटा उपयोग होगा।","प्रतिभागी आपका नाम, आवाज़ और वीडियो देख सकते हैं। लिंक केवल इच्छित लोगों को भेजें।"],
      profile:["प्रोफ़ाइल","अपना नाम, फोटो और खाता जानकारी प्रबंधित करें।","Profile या Settings खोलें, जानकारी बदलें और सेव करें।","फोटो बदलने पर गैलरी अनुमति माँगी जा सकती है।","सामान्य इंटरनेट डेटा उपयोग होगा।","साझा करने से पहले देखें कि कौन-सी जानकारी दिखाई देती है।"],
      settings:["सेटिंग्स","भाषा, गोपनीयता, सूचनाएँ और खाता नियंत्रण प्रबंधित करें।","Settings खोलें, अनुभाग चुनें और बदलाव सेव करने से पहले जाँचें।","सूचनाओं या संपर्कों की अनुमति केवल आवश्यकता पर माँगी जाएगी।","सेटिंग्स के लिए अलग शुल्क नहीं है।","मज़बूत पासवर्ड रखें और अनजान लिंक न खोलें।"]
    },
    ur: {
      help:"مدد", close:"بند کریں", continue:"سمجھ گیا · جاری رکھیں", later:"ابھی نہیں", how:"استعمال کا طریقہ", permissions:"اجازتیں", cost:"لاگت", privacy:"رازداری اور حفاظت",
      welcome:["ICHU CHAT میں خوش آمدید","چیٹس، گروپس، اسٹیٹس، کالز، میٹنگز اور کمیونٹی خدمات ایک جگہ استعمال کریں۔","کوئی فیچر منتخب کریں؛ پہلی بار کھولنے پر اس کی رہنمائی دکھائی جائے گی۔","اجازت صرف اسی وقت مانگی جائے گی جب فیچر کو ضرورت ہو۔","انٹرنیٹ ڈیٹا درکار ہے؛ دستیابی اور لاگت فیچر کے مطابق بدل سکتی ہے۔","اپنا پاس ورڈ، OTP یا حساس معلومات کسی سے شیئر نہ کریں۔"],
      chats:["نجی چیٹس","ICHU CHAT اراکین کے ساتھ انفرادی پیغامات کا تبادلہ کریں۔","رکن تلاش کریں، چیٹ کھولیں، پیغام لکھیں اور Send دبائیں۔","متن کے لیے خاص اجازت نہیں؛ تصاویر، فائلوں یا آواز کے لیے اجازت مانگی جا سکتی ہے۔","انٹرنیٹ ڈیٹا استعمال ہوگا؛ نیٹ ورک فراہم کنندہ کے چارجز لاگو ہو سکتے ہیں۔","پیغامات اکاؤنٹ اور چیٹ کی رکنیت کے مطابق دستیاب ہوتے ہیں۔ انتہائی حساس معلومات نہ بھیجیں۔"],
      groups:["گروپس","ایک مشترکہ گفتگو میں کئی اراکین سے بات کریں۔","گروپ بنائیں، نام دیں، اراکین شامل کریں اور پیغام بھیجیں۔","فون رابطوں سے افراد منتخب کرنے پر رابطوں کی اجازت مانگی جا سکتی ہے۔","انٹرنیٹ ڈیٹا استعمال ہوگا؛ فی الحال گروپ کی الگ فیس نہیں۔","گروپ کے اراکین مشترکہ مواد دیکھ سکتے ہیں۔ صرف قابل اعتماد افراد شامل کریں۔"],
      status:["اسٹیٹس","تصویر، ویڈیو یا تحریری اپ ڈیٹ 24 گھنٹے شیئر کریں۔","Add Status دبائیں، متن/تصویر/ویڈیو منتخب کریں، جائزہ لیں اور شائع کریں۔","میڈیا منتخب یا ریکارڈ کرتے وقت گیلری یا کیمرہ کی اجازت مانگی جا سکتی ہے۔","اپ لوڈ میں انٹرنیٹ ڈیٹا استعمال ہوگا۔","شائع کرنے سے پہلے مواد دیکھ لیں۔ حساس ذاتی معلومات پوسٹ نہ کریں۔"],
      calls:["وائس اور ویڈیو کالز","انٹرنیٹ کے ذریعے دوسرے رکن سے براہ راست بات کریں۔","چیٹ کھولیں اور Voice Call یا Video Call منتخب کریں؛ ضرورت پر مائیک/کیمرہ فعال کریں۔","متعلقہ کال کے لیے مائیکروفون اور کیمرہ کی اجازت ضروری ہے۔","کالز ڈیٹا استعمال کرتی ہیں؛ نیٹ ورک چارجز لاگو ہو سکتے ہیں۔","کال کرنے والے کی شناخت کی تصدیق کریں۔ ریکارڈنگ یا اسکرین شیئر سے پہلے رضامندی لیں۔"],
      community:["ICHU COMMUNITY","عوامی گفتگو اور مفید اعلانات کے لیے اراکین کی جگہ۔","Community کھولیں، اصول پڑھیں اور چاہیں تو Join دبائیں۔","متنی گفتگو کے لیے خاص اجازت درکار نہیں۔","عام انٹرنیٹ ڈیٹا استعمال ہوگا۔","دوسرے اراکین آپ کی پوسٹس دیکھ سکتے ہیں۔ پاس ورڈ، OTP یا نجی پتہ پوسٹ نہ کریں۔"],
      meet:["ICHU MEET","شیئر کیے گئے لنک سے متعدد افراد کی ویڈیو میٹنگ میں شامل ہوں۔","Create Meeting دبائیں اور لنک شیئر کریں؛ دوسرے لنک یا کوڈ سے شامل ہو سکتے ہیں۔","مائیکروفون اور کیمرہ؛ اسکرین شیئر کے لیے براؤزر/ڈیوائس کی اجازت درکار ہو سکتی ہے۔","موجودہ آزمائش عوامی Jitsi سروس استعمال کرتی ہے۔ مستقل مفت دستیابی کی ضمانت نہیں؛ ڈیٹا استعمال ہوگا۔","شرکاء آپ کا نام، آواز اور ویڈیو دیکھ سکتے ہیں۔ لنک صرف متعلقہ افراد کو بھیجیں۔"],
      profile:["پروفائل","اپنا نام، تصویر اور اکاؤنٹ کی معلومات سنبھالیں۔","Profile یا Settings کھولیں، معلومات تبدیل کریں اور محفوظ کریں۔","تصویر بدلنے پر گیلری کی اجازت مانگی جا سکتی ہے۔","عام انٹرنیٹ ڈیٹا استعمال ہوگا۔","شیئر کرنے سے پہلے دیکھیں کہ کون سی معلومات نظر آئیں گی۔"],
      settings:["ترتیبات","زبان، رازداری، اطلاعات اور اکاؤنٹ کنٹرول سنبھالیں۔","Settings کھولیں، حصہ منتخب کریں اور تبدیلی محفوظ کرنے سے پہلے دیکھیں۔","اطلاعات یا رابطوں کی اجازت صرف ضرورت کے وقت مانگی جائے گی۔","ترتیبات کے لیے الگ فیس نہیں۔","مضبوط پاس ورڈ استعمال کریں اور نامعلوم لنکس نہ کھولیں۔"]
    }
  };
  const extraCopy = {
    ml: {
      poll:["പോൾ / വോട്ടെടുപ്പ്","ചാറ്റിലോ ഗ്രൂപ്പിലോ ഒരു ചോദ്യം നൽകി അംഗങ്ങളിൽ നിന്ന് അഭിപ്രായം ശേഖരിക്കാം.","Attachment മെനുവിൽ Poll തിരഞ്ഞെടുക്കുക. ചോദ്യം എഴുതി കുറഞ്ഞത് രണ്ട് ഉത്തരങ്ങൾ നൽകുക; Poll അയയ്ക്കുക. ഓരോ അംഗത്തിനും ഒരു വോട്ട് രേഖപ്പെടുത്താം.","പോൾ സൃഷ്ടിക്കാനും വോട്ട് ചെയ്യാനും പ്രത്യേക ഉപകരണ അനുമതി വേണ്ട.","സാധാരണ ഇന്റർനെറ്റ് ഡാറ്റ മാത്രം ഉപയോഗിക്കും.","പോൾ കാണുന്ന ചാറ്റിലെ അംഗങ്ങൾക്ക് ചോദ്യം, ഉത്തരങ്ങൾ, വോട്ടിന്റെ ഫലം എന്നിവ കാണാം. രഹസ്യ വോട്ടെടുപ്പായി ഇതിനെ കണക്കാക്കരുത്."],
      attachments:["ഫോട്ടോ, ഫയൽ, ലിങ്ക്, ലൊക്കേഷൻ","ചാറ്റിൽ ചിത്രങ്ങൾ, വീഡിയോകൾ, ഡോക്യുമെന്റുകൾ, ലിങ്കുകൾ, ലൊക്കേഷൻ, കോൺടാക്ട് എന്നിവ പങ്കിടാം.","📎 അമർത്തി ആവശ്യമായ ഇനം തിരഞ്ഞെടുക്കുക. അയയ്ക്കുന്നതിന് മുമ്പ് ഫയലും സ്വീകരിക്കുന്ന ചാറ്റും പരിശോധിക്കുക.","ക്യാമറ, ഗാലറി, ലൊക്കേഷൻ അല്ലെങ്കിൽ കോൺടാക്ട് അനുമതി തിരഞ്ഞെടുത്ത പ്രവർത്തനത്തിന് അനുസരിച്ച് ചോദിക്കാം. ആവശ്യമില്ലെങ്കിൽ അനുമതി നൽകരുത്.","ഫയലുകളും മീഡിയയും അയയ്ക്കുമ്പോൾ ഇന്റർനെറ്റ് ഡാറ്റയും സ്റ്റോറേജ് ഉപയോഗവും ഉണ്ടാകും.","ലൊക്കേഷൻ/കോൺടാക്ട് പങ്കിടുന്നത് ശ്രദ്ധയോടെ ചെയ്യുക. വിശ്വസനീയരായ ആളുകൾക്കു മാത്രം സ്വകാര്യ ഫയലുകൾ അയയ്ക്കുക."]
    },
    en: {
      poll:["Polls & voting","Ask a question in a chat or group and collect members' choices.","Tap the attachment menu and choose Poll. Enter a question and at least two options, then send it. Each member can cast one vote.","No device permission is required to create or vote in a poll.","Uses ordinary internet data.","Members who can see the chat can see the poll, options and results. Do not treat this as a confidential ballot."],
      attachments:["Photos, files, links & location","Share images, videos, documents, links, location or a contact in a chat.","Tap 📎, choose an item and review the file and recipient chat before sending.","Camera, gallery, location or contacts permission may be requested depending on the action. Deny access when it is not needed.","Uploads use internet data and storage.","Share location and contacts carefully. Send private files only to people you trust."]
    },
    ar: {
      poll:["استطلاعات الرأي والتصويت","اطرح سؤالاً في محادثة أو مجموعة واجمع اختيارات الأعضاء.","اضغط قائمة المرفقات واختر Poll، ثم أدخل السؤال وخيارين على الأقل وأرسل الاستطلاع. يمكن لكل عضو التصويت مرة واحدة.","لا يلزم إذن من الجهاز لإنشاء الاستطلاع أو التصويت.","يستخدم بيانات الإنترنت العادية.","يمكن لأعضاء المحادثة رؤية السؤال والخيارات والنتائج. لا تعتبره اقتراعاً سرياً."],
      attachments:["الصور والملفات والروابط والموقع","شارك الصور والفيديو والمستندات والروابط والموقع أو جهة اتصال في المحادثة.","اضغط 📎 واختر العنصر وراجع الملف والمحادثة المستلمة قبل الإرسال.","قد يُطلب إذن الكاميرا أو المعرض أو الموقع أو جهات الاتصال حسب الإجراء. ارفض الإذن إذا لم تكن هناك حاجة إليه.","تستخدم عمليات الرفع بيانات الإنترنت والتخزين.","شارك الموقع وجهات الاتصال بحذر، وأرسل الملفات الخاصة للأشخاص الموثوقين فقط."]
    },
    hi: {
      poll:["पोल और मतदान","चैट या समूह में सवाल पूछें और सदस्यों की पसंद जानें।","अटैचमेंट मेनू में Poll चुनें। सवाल और कम-से-कम दो विकल्प लिखकर भेजें। हर सदस्य एक बार वोट दे सकता है।","पोल बनाने या वोट देने के लिए डिवाइस अनुमति आवश्यक नहीं है।","सामान्य इंटरनेट डेटा उपयोग होगा।","चैट के सदस्य पोल और परिणाम देख सकते हैं। इसे गोपनीय मतदान न मानें।"],
      attachments:["फोटो, फ़ाइल, लिंक और लोकेशन","चैट में फोटो, वीडियो, दस्तावेज़, लिंक, लोकेशन या संपर्क साझा करें।","📎 दबाएँ, आइटम चुनें और भेजने से पहले फ़ाइल व प्राप्तकर्ता चैट जाँचें।","कार्य के अनुसार कैमरा, गैलरी, लोकेशन या संपर्क अनुमति माँगी जा सकती है। ज़रूरत न हो तो अनुमति न दें।","अपलोड में इंटरनेट डेटा और स्टोरेज उपयोग होगा।","लोकेशन और संपर्क सावधानी से साझा करें। निजी फ़ाइलें केवल भरोसेमंद लोगों को भेजें।"]
    },
    ur: {
      poll:["پول اور ووٹنگ","چیٹ یا گروپ میں سوال پوچھیں اور اراکین کی رائے حاصل کریں۔","اٹیچمنٹ مینو میں Poll منتخب کریں۔ سوال اور کم از کم دو اختیارات لکھ کر بھیجیں۔ ہر رکن ایک بار ووٹ دے سکتا ہے۔","پول بنانے یا ووٹ دینے کے لیے ڈیوائس کی اجازت ضروری نہیں۔","عام انٹرنیٹ ڈیٹا استعمال ہوگا۔","چیٹ کے اراکین پول اور نتائج دیکھ سکتے ہیں۔ اسے خفیہ ووٹنگ نہ سمجھیں۔"],
      attachments:["تصاویر، فائلیں، لنکس اور مقام","چیٹ میں تصاویر، ویڈیوز، دستاویزات، لنکس، مقام یا رابطہ شیئر کریں۔","📎 دبائیں، آئٹم منتخب کریں اور بھیجنے سے پہلے فائل اور وصول کنندہ چیٹ دیکھ لیں۔","عمل کے مطابق کیمرہ، گیلری، مقام یا رابطوں کی اجازت مانگی جا سکتی ہے۔ ضرورت نہ ہو تو اجازت نہ دیں۔","اپ لوڈ میں انٹرنیٹ ڈیٹا اور اسٹوریج استعمال ہوگا۔","مقام اور رابطے احتیاط سے شیئر کریں۔ نجی فائلیں صرف قابل اعتماد افراد کو بھیجیں۔"]
    }
  };
  const ids = ["welcome","chats","groups","status","calls","community","meet","profile","settings","poll","attachments"];
  const labels = {ml:["ആമുഖം","ചാറ്റുകൾ","ഗ്രൂപ്പുകൾ","സ്റ്റാറ്റസ്","കോളുകൾ","കമ്മ്യൂണിറ്റി","മീറ്റിംഗ്","പ്രൊഫൈൽ","ക്രമീകരണങ്ങൾ","പോൾ","അറ്റാച്ച്മെന്റുകൾ"],en:["Introduction","Chats","Groups","Status","Calls","Community","Meetings","Profile","Settings","Polls","Attachments"],ar:["مقدمة","المحادثات","المجموعات","الحالة","المكالمات","المجتمع","الاجتماعات","الملف الشخصي","الإعدادات","استطلاعات","مرفقات"],hi:["परिचय","चैट","समूह","स्टेटस","कॉल","कम्युनिटी","मीटिंग","प्रोफ़ाइल","सेटिंग्स","पोल","अटैचमेंट"],ur:["تعارف","چیٹس","گروپس","اسٹیٹس","کالز","کمیونٹی","میٹنگز","پروفائل","ترتیبات","پول","فائلیں اور میڈیا"]};
  function make(tag, cls, value) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value !== undefined) el.textContent = value;
    return el;
  }
  function closeModal() {
    if (activeModal) activeModal.remove();
    activeModal = null;
  }
  function showGuide(id, options) {
    const fromHelp = !!(options && options.fromHelp);
    const language = lang();
    const words = { ...(copy[language] || copy.en), ...(extraCopy[language] || extraCopy.en) };
    const item = words[id] || words.welcome;
    closeModal();
    const overlay = make("div","ichu-guide-overlay");
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-labelledby","ichuGuideTitle");
    const panel = make("section","ichu-guide-panel");
    const top = make("div","ichu-guide-top");
    top.appendChild(make("span","ichu-guide-brand","ICHU CHAT · GUIDE"));
    const close = make("button","ichu-guide-close","×");
    close.type = "button";
    close.setAttribute("aria-label",words.close);
    close.addEventListener("click",closeModal);
    top.appendChild(close);
    panel.appendChild(top);
    panel.appendChild(make("h2","",item[0]));
    panel.appendChild(make("p","ichu-guide-intro",item[1]));
    const sections = [
      [words.how,item[2]], [words.permissions,item[3]], [words.cost,item[4]], [words.privacy,item[5]]
    ];
    sections.forEach((section) => {
      const block = make("div","ichu-guide-section");
      block.appendChild(make("h3","",section[0]));
      block.appendChild(make("p","",section[1]));
      panel.appendChild(block);
    });
    const actions = make("div","ichu-guide-actions");
    if (fromHelp) {
      const done = make("button","ichu-guide-primary",words.close);
      done.type = "button";
      done.addEventListener("click",closeModal);
      actions.appendChild(done);
    } else {
      const later = make("button","ichu-guide-secondary",words.later);
      later.type = "button";
      later.addEventListener("click",closeModal);
      const next = make("button","ichu-guide-primary",words.continue);
      next.type = "button";
      next.addEventListener("click",() => {
        markSeen(id);
        closeModal();
        if (options && typeof options.onContinue === "function") options.onContinue();
      });
      actions.appendChild(later);
      actions.appendChild(next);
    }
    panel.appendChild(actions);
    overlay.appendChild(panel);
    overlay.addEventListener("click",event=>{if(event.target===overlay)closeModal();});
    document.body.appendChild(overlay);
    activeModal = overlay;
    const heading = panel.querySelector("h2");
    if (heading) heading.id = "ichuGuideTitle";
    panel.dir = language === "ar" || language === "ur" ? "rtl" : "ltr";
    close.focus();
  }
  function showHelp() {
    const language = lang();
    const words = { ...(copy[language] || copy.en), ...(extraCopy[language] || extraCopy.en) };
    closeModal();
    const overlay = make("div","ichu-guide-overlay");
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    const panel = make("section","ichu-guide-panel ichu-guide-library");
    const top = make("div","ichu-guide-top");
    top.appendChild(make("span","ichu-guide-brand","ICHU CHAT · " + words.help.toUpperCase()));
    const close = make("button","ichu-guide-close","×");
    close.type = "button"; close.setAttribute("aria-label",words.close); close.addEventListener("click",closeModal);
    top.appendChild(close); panel.appendChild(top);
    panel.appendChild(make("h2","",words.help));
    panel.appendChild(make("p","ichu-guide-intro",words.welcome[1]));
    ids.forEach((id,index)=>{
      const button = make("button","ichu-guide-library-item",labels[language][index]);
      button.type = "button";
      button.addEventListener("click",()=>showGuide(id,{fromHelp:true}));
      panel.appendChild(button);
    });
    overlay.appendChild(panel);
    overlay.addEventListener("click",event=>{if(event.target===overlay)closeModal();});
    document.body.appendChild(overlay); activeModal=overlay; panel.dir=language==="ar"||language==="ur"?"rtl":"ltr";
  }
  function resolveFeature(target) {
    if (!target || !target.closest) return null;
    const tab = target.closest("[data-tab]");
    if (tab) return ({chats:"chats",groups:"groups",status:"status",calls:"calls",profile:"profile"})[tab.dataset.tab] || null;
    const chat = target.closest("[data-open]");
    if (chat) return chat.dataset.type === "group" ? "groups" : (chat.dataset.type === "public" || chat.dataset.type === "community" ? "community" : "chats");
    const statusAction = target.closest("[data-open-status]");
    if (statusAction) return "status";
    const attachment = target.closest("[data-attach-action]");
    if (attachment) return attachment.dataset.attachAction === "poll" ? "poll" : "attachments";
    const map = {
      settingsBtn:"settings",ichuMeetOpenBtn:"meet",publicChatBtn:"community",
      createGroupBtn:"groups",addStatusBtn:"status",homeAddStatusBtn:"status"
    };
    const button = target.closest("button[id]");
    return button ? map[button.id] || null : null;
  }
  document.addEventListener("click",function(event){
    const target = event.target && event.target.closest ? event.target.closest("button,[data-open]") : null;
    if (!target) return;
    if (replayTarget === target) { replayTarget = null; return; }
    const id = resolveFeature(target);
    if (!id || seen(id)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    showGuide(id,{onContinue:function(){
      replayTarget = target;
      target.click();
    }});
  },true);
  document.addEventListener("keydown",event=>{if(event.key==="Escape" && activeModal)closeModal();});
  function installHelpButton() {
    const actions = document.querySelector(".header-actions");
    if (!actions || document.getElementById("ichuHelpBtn")) return;
    const button = make("button","icon-btn ichu-help-btn","?");
    button.id = "ichuHelpBtn"; button.type = "button"; button.title = (copy[lang()]||copy.en).help;
    button.setAttribute("aria-label",(copy[lang()]||copy.en).help);
    button.addEventListener("click",showHelp);
    const settings = document.getElementById("settingsBtn");
    actions.insertBefore(button,settings || null);
  }
  window.ICHUFeatureGuides = {
    setUser:function(id){
      userScope = String(id || "guest").replace(/[^a-zA-Z0-9_-]/g,"").slice(0,80) || "guest";
      if (!seen("welcome")) showGuide("welcome",{onContinue:function(){markSeen("welcome");}});
      installHelpButton();
    },
    openHelp:showHelp,
    openGuide:function(id){if(ids.includes(id))showGuide(id,{fromHelp:true});},
    refresh:function(){installHelpButton();}
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",installHelpButton,{once:true});
  else installHelpButton();
})();