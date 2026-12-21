/* ============================================================
   Audiowizard Workspace — состояние, демо-данные, утилиты
   ============================================================ */
'use strict';

const LS_KEY = 'aw_state_v1';
/* Версия схемы данных. Поднимается при добавлении сущностей, чтобы
   импорт из старой версии приложения можно было обновить на лету. */
const SCHEMA_VERSION = 2;
const BACKUP_PREFIX = 'aw_backup_';

const STATUS_META = {
  draft:    { label:'Черновик',    cls:'c-gray',   row:'tr-draft' },
  waiting:  { label:'В ожидании',  cls:'c-gray',   row:'tr-waiting' },
  work:     { label:'В работе',    cls:'c-yellow', row:'tr-work' },
  review:   { label:'На проверке', cls:'c-blue',   row:'tr-review' },
  done:     { label:'Выполнено',   cls:'c-green',  row:'tr-done' },
  revision: { label:'В доработке', cls:'c-orange', row:'tr-revision' },
  problem:  { label:'Проблема',    cls:'c-red',    row:'tr-problem' },
  archived: { label:'В архиве',    cls:'c-gray',   row:'tr-archived' }
};
const ROLE_LABEL = {
  admin:'Администратор', top_manager:'ТОП-менеджер', manager:'Менеджер',
  executor:'Исполнитель', client:'Заказчик', marketing:'Маркетолог',
  security:'Служба безопасности', support:'Техподдержка'
};
const MODE_LIST = ['system','dark','light'];
const ACCENT_LIST = ['violet','blue','red','green','mono'];
const MODE_LABEL = { system:'Системная', dark:'Тёмная', light:'Светлая' };
const ACCENT_LABEL = { violet:'Фиолетовый', blue:'Синий', red:'Красный', green:'Зелёный', mono:'Монохром' };
const BG_LABEL = { doodle:'Дудлы', photo:'Моё фото', none:'Без фона' };

/* Горячие клавиши по умолчанию: id действия → строка-комбинация.
   Формат: модификаторы через '+' + клавиша (lowercase). */
const DEFAULT_KEYS = {
  search: 'ctrl+k',
  newOrder: 'ctrl+b',
  settings: 'ctrl+,',
  theme: 'ctrl+shift+y',
  zen: 'ctrl+shift+z'
};
/* миграция старого поля theme → mode + accent */
function migrateThemes(){
  if (!S) return;
  S.users.forEach(u => {
    if (u.mode !== undefined) return;
    const t = u.theme || 'system';
    const m = t.match(/^(dark|light)-(red|blue|green)$/);
    u.mode = m ? m[1] : 'system';
    u.accent = m ? m[2] : 'red';
    delete u.theme;
  });
}

/* ---------- Утилиты ---------- */
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

/* Глобальное переопределение текста интерфейса.
   __t('dash.subtitle', 'Значение по умолчанию') → берёт S.uiText['dash.subtitle'], если задано.
   Имя __t — чтобы не конфликтовать с локальными const t в других модулях. */
const __t = (key, fallback) => (S && S.uiText && S.uiText[key] != null && S.uiText[key] !== '') ? S.uiText[key] : (fallback ?? key);
const DAY = 86400000;
const today = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };

const fmtMoney = n => new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(n||0);

/* ---------- Пароли ----------
   Открытым текстом пароли не храним: PBKDF2-SHA-256 с индивидуальной солью
   (WebCrypto). Старые записи с полем pw переводим на хэш при первой проверке
   и фоновой миграцией при запуске. Это защищает localStorage от чтения
   паролей, но не заменяет серверную авторизацию: роли и права по-прежнему
   считаются на клиенте. */
const PW_ITER = 120000;
const PW_ENC = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;
function pwAvailable(){
  return !!(PW_ENC && globalThis.crypto && globalThis.crypto.subtle && globalThis.crypto.getRandomValues);
}
function pwSalt(){
  const a = new Uint8Array(16);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
}
function pwHex(buf){
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}
async function pwDerive(pw, salt, iter){
  const key = await globalThis.crypto.subtle.importKey('raw', PW_ENC.encode(String(pw)), 'PBKDF2', false, ['deriveBits']);
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name:'PBKDF2', hash:'SHA-256', salt: PW_ENC.encode(String(salt)), iterations: iter }, key, 256);
  return pwHex(bits);
}
async function pwSet(user, pw){
  if (!user || pw == null) return false;
  /* Без WebCrypto (старый браузер) остаётся прежний режим — поле pw. */
  if (!pwAvailable()){ user.pw = String(pw); delete user.pwHash; return false; }
  const salt = pwSalt();
  user.pwHash = { v:1, algo:'pbkdf2-sha256', salt, iter:PW_ITER, hash: await pwDerive(pw, salt, PW_ITER) };
  delete user.pw;
  return true;
}
async function pwVerify(user, pw){
  if (!user) return false;
  if (user.pwHash && pwAvailable()){
    const h = await pwDerive(pw, user.pwHash.salt, user.pwHash.iter || PW_ITER);
    return h === user.pwHash.hash;
  }
  if (user.pw != null && String(user.pw) === String(pw)){
    try { if (await pwSet(user, pw)) saveState(); } catch(e){}
    return true;
  }
  return false;
}
/* Фоновая миграция: старые сохранения и демо-сид получают хэши без
   изменения сценария входа (пароль тот же). */
async function pwMigrateAll(){
  if (!pwAvailable()) return 0;
  let n = 0;
  for (const u of (S.users || []).filter(x => x && x.pw != null && !x.pwHash)){
    try { if (await pwSet(u, u.pw)) n++; } catch(e){}
  }
  if (n) saveState();
  return n;
}
/* Часовой пояс текущего пользователя: город из профиля, по умолчанию Москва.
   Все даты и дедлайны показываем в нём, а не в часовом поясе браузера. */
function currentTz(){
  try {
    const u = (typeof S !== 'undefined' && S && Array.isArray(S.users)) ? S.users.find(x => x.id === S.currentUserId) : null;
    const tz = (u && u.tz) || 'Europe/Moscow';
    new Intl.DateTimeFormat('en', { timeZone: tz }).format(0);
    return tz;
  } catch(e){ return 'Europe/Moscow'; }
}
const fmtNum = n => new Intl.NumberFormat('ru-RU').format(n||0);
const fmtDate = t => t ? new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'short',year:'numeric',timeZone:currentTz()}).format(new Date(t)) : '—';
const fmtDT = t => t ? new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:currentTz()}).format(new Date(t)) : '—';
const fmtTime = t => new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:currentTz()}).format(new Date(t));
const fmtDur = s => { s = Math.round(s||0); const m = Math.floor(s/60); return m >= 60 ? `${Math.floor(m/60)}:${String(m%60).padStart(2,'0')}:${String(s%60).padStart(2,'0')}` : `${m}:${String(s%60).padStart(2,'0')}`; };
const timeAgo = t => {
  const d = Date.now() - t;
  if (d < 60000) return 'только что';
  if (d < 3600000) return `${Math.floor(d/60000)} мин назад`;
  if (d < DAY) return `${Math.floor(d/3600000)} ч назад`;
  const days = Math.floor(d/DAY);
  if (days === 1) return 'вчера';
  if (days < 7) return `${days} дн назад`;
  return fmtDate(t);
};
const initials = fio => (fio||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0].toUpperCase()).join('');
const norm = s => String(s||'').toLowerCase().trim();
/* Базовые ставки «на язык» для распространённых языков. Это только значение
   по умолчанию: в настройках калькулятора любую ставку можно переопределить.
   Нужны, чтобы перестановка пары меняла цену даже без ручной настройки. */
const DEFAULT_LANG_TO_PCT = { ru:10, en:15, de:18, fr:17, es:17, it:16, pt:16, zh:20, ja:20, ko:20, tr:16, pl:15, uk:12, ar:18 };
function defaultLangToRate(code){ const base=String(code||'').split('-')[0].toLowerCase(); return DEFAULT_LANG_TO_PCT[base] ?? 15; }
const debounce = (fn, ms=160) => { let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), ms); }; };
const rndIp = () => `192.168.${1+Math.floor(Math.random()*40)}.${1+Math.floor(Math.random()*240)}`;

/* ---------- Промокоды калькулятора ----------
   Не хардкод в расчёте: список живёт в настройках и редактируется админом.
   once — одноразовый (гасится при применении), volume — скидка за объём
   стенограмм от minHours часов. */
const DEFAULT_PROMOS = [
  { id:'pm-promo10', code:'PROMO10', percent:10, kind:'once',   minHours:0,  active:true },
  { id:'pm-pack10',  code:'PACK10',  percent:10, kind:'volume', minHours:10, active:true },
  { id:'pm-pack15',  code:'PACK15',  percent:15, kind:'volume', minHours:30, active:true }
];
function promosDefault(){ return JSON.parse(JSON.stringify(DEFAULT_PROMOS)); }

/* Каталог услуг — цены, единицы и формулировки с audiowizard.ru/price.
   Сид и разовая миграция заполняют им «Настройки → Калькулятор и услуги».
   Маржа платформы — 25%, как в финансовой модели по умолчанию. */
const SITE_CALC_VERSION = 1;
const SMARTCAT_LANGUAGES = [["ab","Abkhaz"],["ach-Latn","Acholi"],["aa","Afar"],["af","Afrikaans"],["ak","Akan"],["sq","Albanian"],["am","Amharic"],["anp-Deva","Angika"],["ar","Arabic"],["ar-DZ","Arabic (Algeria)"],["ar-BH","Arabic (Bahrain)"],["ar-EG","Arabic (Egypt)"],["ar-IQ","Arabic (Iraq)"],["ar-IL","Arabic (Israel)"],["ar-JO","Arabic (Jordan)"],["ar-KW","Arabic (Kuwait)"],["ar-LB","Arabic (Lebanon)"],["ar-MA","Arabic (Morocco)"],["ar-QA","Arabic (Qatar)"],["ar-SA","Arabic (Saudi Arabia)"],["ar-SD","Arabic (Sudan)"],["ar-AE","Arabic (UAE)"],["hy","Armenian"],["hy-arevela","Armenian (Eastern)"],["hy-arevmda","Armenian (Western)"],["as","Assamese (Bengali)"],["as-Latn","Assamese (Latin)"],["aii","Assyrian Neo-Aramaic"],["rop-Latn","Australian Kriol"],["av","Avar"],["az-Cyrl","Azerbaijani (Cyrillic)"],["az-Latn","Azerbaijani (Latin)"],["bcc","Balochi (Southern)"],["bm","Bambara"],["ba","Bashkir"],["eu","Basque"],["bsq-Latn","Bassa"],["beq","Beembe (Kibembe)"],["be","Belarusian"],["bem-Latn","Bemba"],["bn","Bengali"],["bho-Deva","Bhojpuri"],["bh","Bihari"],["bi-Latn","Bislama"],["brx-Deva","Bodo"],["bs","Bosnian"],["bg","Bulgarian"],["bum","Bulu (Bantu)"],["my","Burmese"],["kea","Cape Verdean Creole"],["ca","Catalan"],["ceb","Cebuano"],["esu","Central Alaskan Yupʼik"],["aer-Latn","Central-Eastern Arrernte"],["ce","Chechen"],["hne-Deva","Chhattisgarhi (Devanagari)"],["hne-Orya","Chhattisgarhi (Odia)"],["ny","Chichewa"],["yue","Chinese (Cantonese)"],["zh-Latn-pinyin","Chinese (Pinyin)"],["zh-Hans","Chinese (simplified)"],["zh-Hans-MY","Chinese (simplified, Malaysia)"],["zh-Hans-CN","Chinese (simplified, PRC)"],["zh-Hans-SG","Chinese (simplified, Singapore)"],["zh-Hant","Chinese (traditional)"],["zh-Hant-HK","Chinese (traditional, Hong Kong)"],["zh-Hant-MO","Chinese (traditional, Macau)"],["zh-Hant-TW","Chinese (traditional, Taiwan)"],["ctg-Arab","Chittagonian (Arabic)"],["ctg-Beng","Chittagonian (Bengali)"],["ctg-Latn","Chittagonian (Latin)"],["cjk-Latn","Chokwe"],["cac-Latn","Chuj"],["chk-Latn","Chuukese"],["cv","Chuvash"],["rar","Cook Islands Māori"],["kw","Cornish"],["hr","Croatian"],["cs","Czech"],["da","Danish"],["luo-Latn","Dholuo"],["dwu-Latn","Dhuwal"],["din","Dinka"],["doi-Arab","Dogri (Arabic)"],["doi-Deva","Dogri (Devanagari)"],["doi-Dogr","Dogri (Dogri)"],["nl","Dutch"],["nl-AW","Dutch (Aruba)"],["nl-BE","Dutch (Belgium)"],["nl-BQ","Dutch (Bonaire, Sint Eustatius and Saba)"],["nl-CW","Dutch (Curaçao)"],["nl-NL","Dutch (Netherlands)"],["nl-SX","Dutch (Sint Maarten)"],["nl-SR","Dutch (Suriname)"],["dyu-Arab","Dyula (Arabic)"],["dyu-Latn","Dyula (Latin)"],["dyu-Nkoo","Dyula (N'Ko)"],["dz","Dzongkha"],["eky","Eastern Kayah"],["en","English"],["en-AU","English (Australia)"],["en-CA","English (Canada)"],["en-IN","English (India)"],["en-IE","English (Ireland)"],["en-NZ","English (New Zealand)"],["en-PH","English (Philippines)"],["en-SG","English (Singapore)"],["en-ZA","English (South Africa)"],["en-GB","English (United Kingdom)"],["en-US","English (USA)"],["eo","Esperanto"],["et","Estonian"],["ee-Latn","Ewe"],["cfm-Latn","Falam Chin"],["fo","Faroese"],["fj","Fijian"],["fil","Filipino"],["fi","Finnish"],["fon-Latn","Fon"],["fr","French"],["fr-BE","French (Belgium)"],["fr-CM","French (Cameroon)"],["fr-CA","French (Canada)"],["fr-FR","French (France)"],["fr-GH","French (Ghana)"],["fr-CI","French (Ivory Coast)"],["fr-SN","French (Senegal)"],["fr-CH","French (Switzerland)"],["fy","Frisian"],["ff","Fula"],["gaa-Latn","Ga"],["gl","Galician"],["lg","Ganda"],["grt-Beng","Garo (Bengali)"],["grt-Latn","Garo (Latin)"],["ka","Georgian"],["de","German"],["de-AT","German (Austria)"],["de-DE","German (Germany)"],["de-CH","German (Switzerland)"],["gil-Latn","Gilbertese"],["el","Greek"],["kl","Greenlandic"],["gn","Guarani"],["gu","Gujarati"],["guz-Arab","Gusii (Arabic)"],["guz-Latn","Gusii (Latin)"],["ht","Haitian Creole"],["cnh-Latn","Hakha Chin"],["ha-Latn","Hausa (Latin)"],["haw-Latn","Hawaiian"],["haz","Hazaragi"],["he","Hebrew"],["hz","Herero"],["hil-Latn","Hiligaynon"],["hi","Hindi (Devanagari)"],["hi-Latn","Hindi (Latin)"],["hmn","Hmong"],["hu","Hungarian"],["is","Icelandic"],["ig","Igbo"],["ikw","Ikwere"],["ilo-Latn","Ilocano"],["id","Indonesian"],["inh","Ingush"],["ga","Irish"],["it","Italian"],["it-IT","Italian (Italy)"],["it-CH","Italian (Switzerland)"],["ium-Latn","Iu Mien"],["ja","Japanese"],["jv","Javanese"],["dyo-Latn","Jola"],["pga-Latn","Juba Arabic (Latin)"],["kbd-Cyrl","Kabardian"],["kab","Kabyle"],["bjj-Deva","Kanauji"],["kn","Kannada"],["kqn-Latn","Kaonde"],["pam","Kapampangan"],["kar-Mymr","Karen"],["ks-Arab","Kashmiri (Arabic)"],["ks-Deva","Kashmiri (Devanagari)"],["kk","Kazakh"],["kha-Beng","Khasi"],["km","Khmer"],["cgg-Latn","Kiga"],["ki-Latn","Kikuyu"],["kmb-Latn","Kimbundu"],["rw","Kinyarwanda"],["rn","Kirundi"],["kv","Komi"],["kok","Konkani (Devanagari)"],["kok-Latn","Konkani (Latin)"],["koo-Latn","Konzo"],["ko","Korean"],["kri","Krio"],["kmr-Latn","Kurdish (Kurmandji)"],["sdh-Arab","Kurdish (Palewani)"],["ckb-Arab","Kurdish (Sorani)"],["kj-Latn","Kwanyama"],["ky","Kyrgyz"],["quc-Latn","Kʼicheʼ"],["lam-Latn","Lamba"],["laj-Latn","Lango"],["lo","Lao"],["la","Latin"],["lv","Latvian"],["leh-Latn","Lenje"],["li","Limburgish"],["ln","Lingala"],["lt","Lithuanian"],["loz","Lozi"],["lua-Latn","Luba-Kasai"],["lch-Latn","Luchazi"],["luy-Latn","Luhya"],["lun-Latn","Lunda"],["lue-Latn","Luvale"],["lb","Luxembourgish"],["mas-Latn","Maasai"],["mca","Maca"],["mk","Macedonian"],["mad-Arab","Madurese (Arabic)"],["mad-Java","Madurese (Javanese)"],["mad-Latn","Madurese (Latin)"],["mag-Deva","Magahi"],["mai","Maithili"],["vmw-Latn","Makhuwa"],["mg","Malagasy"],["ms","Malay"],["ms-MY","Malay (Malaysia)"],["ms-SG","Malay (Singapore)"],["ml","Malayalam"],["mt","Maltese"],["mam-Latn","Mam"],["mnk-Arab","Mandinka (Arabic)"],["mnk-Latn","Mandinka (Latin)"],["mnk-Nkoo","Mandinka (N'Ko)"],["mi","Maori"],["mr","Marathi"],["mhr","Mari"],["mh","Marshallese"],["mfe","Mauritian Creole"],["mni-Beng","Meitei (Bengali)"],["mni-Latn","Meitei (Latin)"],["mni-Mtei","Meitei (Meitei)"],["lus-Latn","Mizo"],["mn","Mongolian"],["cnr-Latn","Montenegrin"],["mos-Latn","Mooré (Latin)"],["mos-Nkoo","Mooré (N'Ko)"],["sck-Deva","Nagpuri"],["nv-Latn","Navaho"],["ng-Latn","Ndonga"],["ne","Nepali"],["pcm","Nigerian Pidgin"],["niu","Niuean"],["nyn-Latn","Nkore"],["nd","Northern Ndebele"],["nso","Northern Sotho"],["no","Norwegian"],["nb","Norwegian (Bokmål)"],["nn","Norwegian (Nynorsk)"],["nus","Nuer"],["nyo-Latn","Nyoro"],["oc","Occitan"],["or","Odia"],["om","Oromo"],["os","Ossetian"],["pap","Papiamento"],["pap-AW","Papiamento (Aruba)"],["pap-BQ","Papiamentu (Bonaire, Sint Eustatius and Saba)"],["pap-CW","Papiamentu (Curaçao)"],["ps","Pashto"],["fa","Persian"],["fa-AF","Persian (Afghanistan) / Dari"],["fa-IR","Persian (Iran)"],["pis-Latn","Pijin"],["pjt-Latn","Pitjantjatjara"],["pon-Latn","Pohnpeian"],["pl","Polish"],["pt","Portuguese"],["pt-BR","Portuguese (Brazil)"],["pt-PT","Portuguese (Portugal)"],["fuc-Adlm","Pulaar (Adlam)"],["fuc-Arab","Pulaar (Arabic)"],["fuc-Latn","Pulaar (Latin)"],["pa","Punjabi (Gurmukhi)"],["pa-Arab","Punjabi (Shahmukhi)"],["kek-Latn","Qʼeqchiʼ"],["lag-Latn","Rangi"],["rhg-Rohg","Rohingya (Hanifi)"],["rhg-Latn","Rohingya (Latin)"],["ro","Romanian"],["ro-MD","Romanian (Moldova)"],["ro-RO","Romanian (Romania)"],["nbu-Latn","Rongmei (Latin)"],["nbu-Mtei","Rongmei (Meitei)"],["ru","Russian"],["ru-BY","Russian (Belarus)"],["ru-KZ","Russian (Kazakhstan)"],["ru-RU","Russian (Russia)"],["ksw-Mymr","S'gaw Karen (Burmese)"],["ksw-Latn","S'gaw Karen (Latin)"],["sah","Sakha"],["sm","Samoan"],["sg","Sango"],["sa","Sanskrit"],["sat-Beng","Santali (Bengali)"],["sat-Latn","Santali (Latin)"],["sat-Orya","Santali (Odia)"],["sat-Olck","Santali (Ol Chiki)"],["skr-Arab","Saraiki"],["sc","Sardinian"],["gd-Latn","Scottish Gaelic"],["sr-Cyrl","Serbian (Cyrillic)"],["sr-Latn","Serbian (Latin)"],["srr-Latn","Serer"],["st","Sesotho"],["shn-Mymr","Shan"],["sn","Shona"],["sd","Sindhi (Arabic)"],["sd-Deva","Sindhi (Devanagari)"],["si","Sinhalese"],["sk","Slovak"],["sl","Slovenian"],["so","Somali"],["snk","Soninke"],["nr","Southern Ndebele"],["es","Spanish"],["es-AR","Spanish (Argentina)"],["es-CL","Spanish (Chile)"],["es-CO","Spanish (Colombia)"],["es-GT","Spanish (Guatemala)"],["es-419","Spanish (Latin America)"],["es-MX","Spanish (Mexico)"],["es-NI","Spanish (Nicaragua)"],["es-PE","Spanish (Peru)"],["es-PR","Spanish (Puerto Rico)"],["es-ES","Spanish (Spain)"],["es-US","Spanish (USA)"],["su","Sundanese"],["sus","Susu"],["sw","Swahili"],["ss","Swati"],["sv","Swedish"],["shi-Arab","Tachelhit (Shilha) (Arabic)"],["shi-Latn","Tachelhit (Shilha) (Latin)"],["tl","Tagalog"],["ty","Tahitian"],["tg","Tajik"],["ta","Tamil"],["ta-IN","Tamil (India)"],["ta-MY","Tamil (Malaysia)"],["ta-SG","Tamil (Singapore)"],["ta-LK","Tamil (Sri Lanka)"],["tt","Tatar"],["ctd-Latn","Tedim Chin"],["te","Telugu"],["tet","Tetum"],["th","Thai"],["bo","Tibetan"],["ti","Tigrinya"],["tiw-Latn","Tiwi"],["toi-Latn","Tonga"],["to","Tongan"],["ttj-Latn","Tooro"],["tcs-Latn","Torres Strait Creole"],["ts","Tsonga"],["tn","Tswana"],["tr","Turkish"],["tk","Turkmen"],["tw-Latn","Twi"],["udm","Udmurt"],["uk","Ukrainian"],["ur","Urdu (Arabic)"],["ur-IN","Urdu (Arabic, India)"],["ur-PK","Urdu (Arabic, Pakistan)"],["ur-Latn","Urdu (Latin)"],["ug","Uyghur"],["uz-Cyrl","Uzbek (Cyrillic)"],["uz-Latn","Uzbek (Latin)"],["ve","Venda"],["vi","Vietnamese"],["rmy-Cyrl","Vlax Romani (Cyrillic)"],["rmy-Latn","Vlax Romani (Latin)"],["war","Waray"],["wbp-Latn","Warlpiri"],["cy","Welsh"],["are-Latn","Western Arrernte"],["wo","Wolof"],["xh","Xhosa"],["yi","Yiddish"],["yo","Yoruba"],["zu","Zulu"]];
/* Русские названия языков для интерфейса: коды Smartcat остаются как есть. */
const SMART_LANG_RU = (()=>{
  try { return new Intl.DisplayNames(['ru'], { type:'language' }); } catch(e){ return null; }
})();
function smartcatLanguageName(code, fallback){
  const tag = String(code || '').replace(/_/g, '-');
  if (SMART_LANG_RU && tag){
    try {
      const name = SMART_LANG_RU.of(tag);
      if (name && name !== tag){
        return name.charAt(0).toUpperCase() + name.slice(1);
      }
    } catch(e){}
  }
  return fallback || code;
}
const SITE_CALC_SERVICES = {
  n1: [
    { id:'cs-a1',  name:'Стенограмма аудиозаписи', price:20, unit:'за минуту', margin:25 },
    { id:'cs-a2',  name:'Стенограмма с несколькими участниками', price:23, unit:'за минуту', margin:25 },
    { id:'cs-a3',  name:'Стенограмма судебного заседания', price:30, unit:'за минуту', margin:25 },
    { id:'cs-a4',  name:'Стенограмма в прямом эфире', price:80, unit:'за минуту', margin:25 },
    { id:'cs-a5',  name:'ИИ-стенограмма', price:9, unit:'за минуту', margin:25 },
    { id:'cs-a6',  name:'ИИ + человек', price:18, unit:'за минуту', margin:25 },
    { id:'cs-a7',  name:'Подготовка диалоговых/субтитровых листов', price:22, unit:'за минуту', margin:25 },
    { id:'cs-a8',  name:'Изготовление субтитров для видео', price:3000, unit:'за час видео', margin:25 },
    { id:'cs-a9',  name:'Подготовка монтажных листов', price:3600, unit:'за час видео', margin:25 },
    { id:'cs-a11', name:'Тестовая расшифровка', price:0, unit:'2 минуты', margin:25 },
    { id:'cs-a12', name:'Улучшение звука и очистка от шумов', price:2000, unit:'за запись', margin:25 },
    { id:'cs-a13', name:'Озвучка диктором', price:12000, unit:'за час', margin:25 }
  ],
  n2: [
    { id:'cs-t1', name:'Копирайтинг', price:0, unit:'договорная', margin:25 },
    { id:'cs-t2', name:'SEO-копирайтинг', price:0, unit:'договорная', margin:25 },
    { id:'cs-t3', name:'Рерайтинг', price:0, unit:'договорная', margin:25 },
    { id:'cs-t4', name:'Набор текста', price:100, unit:'за лист', margin:25 },
    { id:'cs-t5', name:'Индивидуально', price:0, unit:'договорная', margin:25 }
  ],
  n3: [
    { id:'cs-r1', name:'Перевод с иностранного', price:300, unit:'за страницу', margin:25 },
    { id:'cs-r2', name:'Перевод на иностранный', price:400, unit:'за страницу', margin:25 },
    { id:'cs-r3', name:'Стенограмма на иностранном', price:300, unit:'за страницу', margin:25 },
    { id:'cs-r4', name:'Перевод с украинского', price:200, unit:'за страницу', margin:25 },
    { id:'cs-r5', name:'Перевод на украинский', price:300, unit:'за страницу', margin:25 },
    { id:'cs-r6', name:'Стенограмма на украинском', price:200, unit:'за страницу', margin:25 },
    { id:'cs-r7', name:'Перевод презентаций', price:200, unit:'за страницу', margin:25 }
  ]
};
/* Надбавки за срочность и доп. опции. Проценты взяты с сайта
   («Факторы надбавки к стоимости»), фиксированные цены — из прайса. */
const DEFAULT_CALC_SETTINGS = {
  rushPct: { n1:10, n2:10, n3:10 },
  /* Минимумы и стандартный срок по категории: 0 = взять общий минимум
     из «Выплат» / считать срок по истории. */
  minPrice: { n1:1000, n2:1000, n3:1000 },
  minExecPrice: { n1:200, n2:200, n3:200 },
  deadlineDays: { n1:0, n2:0, n3:0 },
  langPct: 10,
  langPctByCode: {},
  extras: {
    n1: [
      { id:'ce-a1', name:'Плохое качество записи', price:0, pct:30, unit:'% от стоимости', active:true },
      { id:'ce-a2', name:'Корректура', price:0, pct:20, unit:'% от стоимости', active:true },
      { id:'ce-a3', name:'Повышенная сложность', price:0, pct:20, unit:'% от стоимости', active:true },
      { id:'ce-a4', name:'Особые требования к оформлению', price:0, pct:10, unit:'% от стоимости', active:true },
      { id:'ce-a0', name:'Заверение стенограммы', price:1299, pct:0, unit:'за документ', active:true },
      { id:'ce-a5', name:'Распечатка копии', price:99, pct:0, unit:'за копию', active:true, multi:true, extraPrice:49 }
    ],
    n2: [],
    n3: [
      { id:'ce-r2', name:'Апостиль', price:0, pct:0, unit:'за документ', active:true },
      { id:'ce-r3', name:'Легализация', price:0, pct:0, unit:'за документ', active:true }
    ]
  }
};
/* Категории услуг, которые нужны для выгрузки в Smartcat. Добавляем их
   в специализацию «Переводы», не перетирая уже настроенный каталог. */
const SMARTCAT_SERVICES = [
  { id:'cs-sc1',  name:'Перевод', price:400, unit:'за страницу', margin:25 },
  { id:'cs-sc2',  name:'Редактура перевода', price:250, unit:'за страницу', margin:25 },
  { id:'cs-sc3',  name:'Корректура', price:200, unit:'за страницу', margin:25 },
  { id:'cs-sc4',  name:'Вычитка', price:150, unit:'за страницу', margin:25 },
  { id:'cs-sc5',  name:'Локализация', price:450, unit:'за страницу', margin:25 },
  { id:'cs-sc6',  name:'Транскреация', price:600, unit:'за страницу', margin:25 },
  { id:'cs-sc7',  name:'Постредактирование машинного перевода', price:200, unit:'за страницу', margin:25 },
  { id:'cs-sc8',  name:'Субтитрование', price:150, unit:'за минуту', margin:25 },
  { id:'cs-sc9',  name:'Транскрибация', price:100, unit:'за минуту', margin:25 },
  { id:'cs-sc10', name:'Перевод аудио и видео', price:200, unit:'за минуту', margin:25 },
  { id:'cs-sc11', name:'Копирайтинг', price:300, unit:'за страницу', margin:25 },
  { id:'cs-sc12', name:'Озвучивание', price:3000, unit:'за час', margin:25 },
  { id:'cs-sc13', name:'Верстка и DTP', price:300, unit:'за страницу', margin:25 },
  { id:'cs-sc14', name:'Тестирование и QA', price:2000, unit:'за час', margin:25 },
  { id:'cs-sc15', name:'Управление проектами', price:1500, unit:'за час', margin:25 },
  { id:'cs-sc16', name:'Терминология', price:500, unit:'за час', margin:25 },
  { id:'cs-sc17', name:'Машинный перевод', price:100, unit:'за страницу', margin:25 }
];
const SERVICE_DESCRIPTIONS = {
  'cs-a1':'Дословная расшифровка аудиозаписи, до двух участников.',
  'cs-a2':'Транскрибация с тремя и более участниками: вебинары, конференции, круглые столы.',
  'cs-a3':'Транскрибация записи судебного заседания.',
  'cs-a4':'Стенограмма мероприятия в режиме реального времени.',
  'cs-a5':'Быстрая авторасшифровка, по запросу — тайм-коды.',
  'cs-a6':'Авторасшифровка с вычиткой и проверкой текста.',
  'cs-a7':'Диалоговые и субтитровые листы с тайм-кодами и именами говорящих.',
  'cs-a8':'Субтитры в любом формате по ГОСТу и для слабослышащих.',
  'cs-a9':'Монтажные листы по Госфильмофонду или РГАКФД.',
  'cs-a10':'Заверение бумажного варианта стенограммы для суда.',
  'cs-a11':'Бесплатная расшифровка двух минут для проверки качества.',
  'cs-a12':'Улучшение качества записи и подавление шума.',
  'cs-a13':'Озвучка диктором заготовленного текста на любом языке.',
  'cs-t1':'Текст с нуля под задачу, аудиторию и Tone of Voice.',
  'cs-t2':'SEO-текст с ключевыми запросами и структурой под поиск.',
  'cs-t3':'Переписывание готового текста с сохранением смысла.',
  'cs-t4':'Набор текста, графиков и формул с изображений.',
  'cs-t5':'Индивидуальная задача, если нужной услуги нет в списке.',
  'cs-r1':'Перевод с иностранного языка на русский.',
  'cs-r2':'Перевод с русского языка на иностранный.',
  'cs-r3':'Стенограмма аудиозаписи с диктором на иностранном языке.',
  'cs-r4':'Перевод с украинского языка на русский.',
  'cs-r5':'Перевод с русского языка на украинский.',
  'cs-r6':'Стенограмма аудиозаписи с диктором на украинском языке.',
  'cs-r7':'Перевод презентаций, буклетов и брошюр с сохранением вида оригинала.',
  'cs-sc1':'Перевод документов с сохранением смысла и терминологии.',
  'cs-sc2':'Редактура перевода: точность, стиль, терминология.',
  'cs-sc3':'Корректура текста и исправление ошибок.',
  'cs-sc4':'Вычитка готового текста без глубокой правки.',
  'cs-sc5':'Адаптация контента под язык и культуру рынка.',
  'cs-sc6':'Перевод с переосмыслением под аудиторию и бренд.',
  'cs-sc7':'Постредактирование машинного перевода.',
  'cs-sc8':'Создание субтитров с тайм-кодами.',
  'cs-sc9':'Расшифровка аудио и видео в текст.',
  'cs-sc10':'Перевод аудио и видео с сохранением тайминга.',
  'cs-sc11':'Продающие и информационные тексты под задачу.',
  'cs-sc12':'Озвучивание текста диктором.',
  'cs-sc13':'Верстка и подготовка макета к публикации.',
  'cs-sc14':'Проверка качества перевода и локализации.',
  'cs-sc15':'Ведение переводческого проекта под ключ.',
  'cs-sc16':'Составление и ведение глоссария терминов.',
  'cs-sc17':'Машинный перевод с последующей обработкой.',
  'cs-r8':'Апостиль документа для использования за рубежом.',
  'cs-r9':'Легализация документа в консульстве или МИД.'
};
function siteCalcServices(){
  const copy = JSON.parse(JSON.stringify(SITE_CALC_SERVICES));
  copy.n3 = (copy.n3 || []).concat(SMARTCAT_SERVICES.map(x => ({ ...x })));
  Object.values(copy).forEach(list => list.forEach(s => { if (!s.desc) s.desc = SERVICE_DESCRIPTIONS[s.id] || ''; }));
  return copy;
}
function defaultCalcSettings(){ return JSON.parse(JSON.stringify(DEFAULT_CALC_SETTINGS)); }
function calcSettingsSeed(){
  const base = defaultCalcSettings();
  const rushPct = {}, extras = {}, minPrice = {}, minExecPrice = {}, deadlineDays = {};
  /* Ключи привязаны к сид-нишам; для новых ниш значения создаёт миграция. */
  (Object.keys(base.rushPct) || []).forEach(k => { rushPct[k] = base.rushPct[k]; });
  Object.keys(base.extras).forEach(k => { extras[k] = base.extras[k]; });
  Object.keys(base.minPrice).forEach(k => { minPrice[k] = base.minPrice[k]; });
  Object.keys(base.minExecPrice).forEach(k => { minExecPrice[k] = base.minExecPrice[k]; });
  Object.keys(base.deadlineDays).forEach(k => { deadlineDays[k] = base.deadlineDays[k]; });
  return { rushPct, extras, minPrice, minExecPrice, deadlineDays };
}
/* Безопасные значения для расчётов и формы заказа. */
function minPriceFor(nid){
  const v = (((S || {}).calcSettings || {}).minPrice || {})[nid];
  return Math.max(0, Math.round(Number(v) || 0));
}
function minExecPriceFor(nid){
  const v = (((S || {}).calcSettings || {}).minExecPrice || {})[nid];
  return Math.max(200, Math.round(Number(v) || 0));
}
function deadlineDaysFor(nid){
  const v = (((S || {}).calcSettings || {}).deadlineDays || {})[nid];
  return Math.max(0, Math.round(Number(v) || 0));
}
function dailyNormFor(nid){
  const v = (((S || {}).calcSettings || {}).dailyNorm || {})[nid];
  return Math.max(0, Number(v) || 0);
}
function dailyNormForSvc(nid, sid){
  const all = (((S || {}).calcSettings || {}).dailyNormSvc || {})[nid] || {};
  const v = all[sid];
  return v != null && Number(v) > 0 ? Math.max(0, Number(v) || 0) : dailyNormFor(nid);
}
function clientBufferPct(){
  const v = (((S || {}).calcSettings || {}).clientBufferPct);
  return Math.max(0, Math.min(200, Number(v == null ? 30 : v) || 0));
}

/* ---------- Сид-данные ---------- */
const DEMO_ORDER_SERVICES = {
  o1:'Стенограмма аудиозаписи', o2:'Стенограмма с несколькими участниками',
  o3:'Перевод с иностранного', o4:'Расшифровка аудиозаписи', o5:'Стенограмма аудиозаписи',
  o6:'Перевод с иностранного', o7:'Копирайтинг', o8:'Стенограмма аудиозаписи',
  o9:'Улучшение звука и очистка от шумов', o10:'Перевод с иностранного',
  o11:'Копирайтинг', o12:'Стенограмма аудиозаписи', o13:'Копирайтинг'
};
function seedState(){
  const now = Date.now(), T = today();
  const days = n => new Date(T.getTime() - n*DAY).getTime();
  const daysFwd = n => new Date(T.getTime() + n*DAY).getTime();
  /* Демо: у каждого профиля одинаковый стартовый личный баланс. */
  const DEMO_BALANCE = 100000;

  const users = [
    { id:'u-admin', username:'admin', email:'admin@audiowizard.ru', pw:'admin123', role:'admin', full_name:'Алексей Дьяченко', phone:'+7 912 345-67-01', about:'Слежу за тем, чтобы всё работало как часы.', mode:'system', accent:'violet', is_online:true, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(300),
      ext:{ earned:0, status:'active', comment:'', commentPersonal:'' } },
    { id:'u-top', username:'top', email:'handzhyan@audiowizard.ru', pw:'top123', role:'top_manager', full_name:'Анжелика Ханджян', phone:'+7 912 345-67-02', about:'Топ-менеджер. Приоритетное распределение заказов.', mode:'dark', accent:'violet', is_online:true, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(290),
      ext:{ earned:2375, status:'active', comment:'', commentPersonal:'' } },
    { id:'u-manager', username:'manager', email:'denisyuk@audiowizard.ru', pw:'manager123', role:'manager', full_name:'Андрей Денисюк', phone:'+7 912 345-67-03', about:'Веду проекты по аудио и переводам.', mode:'dark', accent:'violet', is_online:true, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(240),
      ext:{ earned:2150, status:'active', comment:'', commentPersonal:'' } },
    { id:'u-ex1', username:'maria', email:'maria@audiowizard.ru', pw:'executor123', role:'executor', full_name:'Мария Кузнецова', phone:'+7 903 111-22-33', about:'Стенографист, 4 года опыта. Конференции, интервью, подкасты.', mode:'system', accent:'violet', is_online:true, avatar:'', consent_marketing:false, tour_completed:false, created_at:days(200),
      ext:{ specializations:['Стенографирование','Расшифровка интервью'], qualification:{'Стенографирование':3,'Расшифровка интервью':2}, qualOverall:3, earned:268400, status:'active', workStatus:'working', comment:'', commentPersonal:'', managerId:'u-manager' } },
    { id:'u-ex2', username:'pavel', email:'pavel@audiowizard.ru', pw:'executor123', role:'executor', full_name:'Павел Смирнов', phone:'+7 903 111-22-34', about:'Копирайтинг и рерайт. Люблю сложные тексты.', mode:'dark', accent:'green', is_online:true, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(190),
      ext:{ specializations:['Копирайтинг','Рерайт'], qualification:{'Копирайтинг':3,'Рерайт':3}, qualOverall:3, earned:151900, status:'active', workStatus:'working', comment:'Надёжный, сдаёт вовремя.', commentPersonal:'', managerId:'u-manager' } },
    { id:'u-ex3', username:'olga', email:'olga@audiowizard.ru', pw:'executor123', role:'executor', full_name:'Ольга Лебедева', phone:'+7 903 111-22-35', about:'Английский и немецкий. Письменные переводы.', mode:'light', accent:'red', is_online:false, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(160),
      ext:{ specializations:['Письменный перевод'], qualification:{'Письменный перевод':2}, qualOverall:2, earned:98200, status:'active', workStatus:'working', comment:'', commentPersonal:'Просит заказы заранее, уходит оффлайн после 21:00.', managerId:'u-top' } },
    { id:'u-ex4', username:'dmitry', email:'dmitry@audiowizard.ru', pw:'executor123', role:'executor', full_name:'Дмитрий Ершов', phone:'+7 903 111-22-36', about:'Монтаж аудио, чистка записей.', mode:'dark', accent:'violet', is_online:false, avatar:'', consent_marketing:false, tour_completed:false, created_at:days(120),
      ext:{ specializations:['Монтаж аудио'], qualification:{'Монтаж аудио':2}, qualOverall:2, earned:47500, status:'active', workStatus:'not_working', comment:'', commentPersonal:'', managerId:'u-manager' } },
    { id:'u-ex5', username:'tanya', email:'tanya@audiowizard.ru', pw:'executor123', role:'executor', full_name:'Татьяна Морозова', phone:'+7 903 111-22-37', about:'SEO-тексты и редактура.', mode:'system', accent:'violet', is_online:false, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(40),
      ext:{ specializations:['SEO-тексты','Редактура'], qualification:{'SEO-тексты':1,'Редактура':2}, qualOverall:1, earned:8600, status:'active', workStatus:'working', comment:'Новенькая. Рейтинг не подтверждён.', commentPersonal:'', managerId:'u-manager' } },
    { id:'u-ex6', username:'ilya', email:'ilya@audiowizard.ru', pw:'executor123', role:'executor', full_name:'Илья Гущин', phone:'+7 903 111-22-38', about:'Расшифровки.', mode:'system', accent:'violet', is_online:false, avatar:'', consent_marketing:false, tour_completed:false, created_at:days(210),
      ext:{ specializations:['Стенографирование'], qualification:{'Стенографирование':1}, qualOverall:1, earned:22000, status:'blacklisted', workStatus:'not_working', comment:'Нарушение сроков и передача контактов. В ЧС.', commentPersonal:'', managerId:'u-top' } },
    { id:'u-cl1', username:'client', email:'petrov@media-line.ru', pw:'client123', role:'client', full_name:'ООО «Медиа-Лайн»', phone:'+7 495 200-30-40', about:'Продюсерский центр. Подкасты и видео.', theme:'system', is_online:true, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(220),
      ext:{ company:'ООО «Медиа-Лайн»', roleIn:'Сотрудник', comment:'Постоянный клиент. Скидка 10% (PROMO10).', discountApplied:true, managerId:'u-manager', status:'active', requisites:{ inn:'7712345678', kpp:'771201001', bank:'АО «Альфа-Банк»', account:'40702810123450000000', corr:'30101810200000000593', bik:'044525593', address:'г. Москва, ул. Примерная, д. 1' }, consentNews:true } },
    { id:'u-cl2', username:'sokolova_ap', email:'a.sokolova@ip-sokolova.ru', pw:'client123', role:'client', full_name:'ИП Соколова А. П.', phone:'+7 916 555-10-20', about:'Индивидуальные переводы.', mode:'dark', accent:'violet', is_online:false, avatar:'', consent_marketing:false, tour_completed:false, created_at:days(180),
      ext:{ company:'', roleIn:'', comment:'', discountApplied:false, managerId:'u-manager', status:'active', requisites:{}, consentNews:false } },
    { id:'u-cl3', username:'rgpartner', email:'office@rg-partner.ru', pw:'client123', role:'client', full_name:'ООО «РГ-Партнер»', phone:'+7 812 600-40-50', about:'Юридическая компания. Много NDA.', mode:'dark', accent:'violet', is_online:true, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(150),
      ext:{ company:'ООО «РГ-Партнер»', roleIn:'Директор', comment:'Всегда NDA на заказах. Конфиденциальные материалы.', discountApplied:false, managerId:'u-top', status:'active', requisites:{ inn:'7801234567', kpp:'780101001', bank:'ПАО «Сбербанк»', account:'40702810900012345678', corr:'30101810600000000603', bik:'044030653', address:'г. Санкт-Петербург, Невский пр-т, д. 10' }, consentNews:true } },
    { id:'u-cl4', username:'voicelab', email:'hi@voicelab.studio', pw:'client123', role:'client', full_name:'Studio «VoiceLab»', phone:'+7 495 777-80-90', about:'Звукозаписывающая студия.', mode:'light', accent:'green', is_online:false, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(90),
      ext:{ company:'Studio «VoiceLab»', roleIn:'Менеджер', comment:'', discountApplied:false, managerId:'u-manager', status:'active', requisites:{}, consentNews:true } },
    { id:'u-cl5', username:'fincom', email:'zakaz@finkom.ru', pw:'client123', role:'client', full_name:'АО «ФинКом»', phone:'+7 495 123-45-67', about:'Финансовая организация. Тендеры и конференции.', mode:'light', accent:'violet', is_online:true, avatar:'', consent_marketing:true, tour_completed:false, created_at:days(60),
      ext:{ company:'АО «ФинКом»', roleIn:'Сотрудник', comment:'Крупный клиент, предоплата 50%.', discountApplied:false, managerId:'u-manager', status:'active', requisites:{ inn:'9705123456', kpp:'970501001', bank:'АО «Тинькофф Банк»', account:'40701810100000001234', corr:'30101810145250000974', bik:'044525974', address:'г. Москва, ул. Финансовая, д. 5' }, consentNews:true } }
  ];

  /* В демо у каждого профиля на старте 100 000 ₽ на балансе. */
  users.forEach(u => { u.ext = u.ext || {}; u.ext.earned = DEMO_BALANCE; });

  /* Smartcat-аккаунты для выплат. Менеджеры тоже получают оплату через
     Smartcat — закладываем это сразу, чтобы модель не пришлось менять. */
  const smartcatSeed = {
    'u-ex1': { login:'maria.kuznetsova', status:'approved', approvedBy:'u-manager', approvedAt:days(40) },
    'u-ex2': { login:'pavel.smirnov.copy', status:'pending', requestedBy:'u-ex2', requestedAt:days(1) },
    'u-ex3': { login:'olga.lebedeva.translations', status:'approved', approvedBy:'u-top', approvedAt:days(70) },
    'u-ex4': { login:'dmitry.ershov.audio', status:'approved', approvedBy:'u-manager', approvedAt:days(30) },
    'u-ex5': { login:'', status:'none' },
    'u-ex6': { login:'', status:'none' },
    'u-manager': { login:'andrey.denisyuk', status:'approved', approvedBy:'u-admin', approvedAt:days(90) },
    'u-top': { login:'angelika.handzhyan', status:'approved', approvedBy:'u-admin', approvedAt:days(120) }
  };
  users.forEach(u => {
    if (!u.ext) return;
    u.ext.smartcat = smartcatSeed[u.id] || { login:'', status:'none' };
  });

  const niches = [
    { id:'n1', name:'Аудио', description:'Расшифровки, стенограммы, монтаж' },
    { id:'n2', name:'Тексты', description:'Копирайтинг, рерайт, редактура' },
    { id:'n3', name:'Переводы', description:'Письменные переводы и редактура' }
  ];
  const specializations = [
    { id:'s1', nish_id:'n1', name:'Стенографирование' }, { id:'s2', nish_id:'n1', name:'Расшифровка интервью' },
    { id:'s3', nish_id:'n1', name:'Монтаж аудио' }, { id:'s4', nish_id:'n2', name:'Копирайтинг' },
    { id:'s5', nish_id:'n2', name:'Рерайт' }, { id:'s6', nish_id:'n2', name:'SEO-тексты' },
    { id:'s7', nish_id:'n2', name:'Редактура' }, { id:'s8', nish_id:'n3', name:'Письменный перевод' },
    { id:'s9', nish_id:'n3', name:'Редактура перевода' }
  ];

  const projects = [
    { id:'p1', name:'Подкаст «Медиа-Лайн» — сезон 4', client_id:'u-cl1', nish_id:'n1', status:'active', created_at:days(80), description:'Еженедельные выпуски: расшифровки, монтаж, описания.' },
    { id:'p2', name:'Конференция FinTalk 2026', client_id:'u-cl5', nish_id:'n1', status:'active', created_at:days(30), description:'Стенографирование секций, переводы докладов.' },
    { id:'p3', name:'Каталог текстов VoiceLab', client_id:'u-cl4', nish_id:'n2', status:'archived', created_at:days(120), description:'Описание услуг студии для сайта.' }
  ];
  const folders = [
    { id:'f1', name:'Июльские расшифровки', client_id:'u-cl1', nish_id:'n1', created_at:days(70) },
    { id:'f2', name:'Договоры и NDA', client_id:'u-cl3', nish_id:'n3', created_at:days(50) }
  ];

  const mk = (id, order_id, client_id, status, total, opts={}) => ({
    id, order_id, client_id,
    order_date: opts.date ?? days(2),
    start_date: opts.start ?? opts.date ?? days(2),
    deadline: opts.deadline ?? null,
    executor_deadline: null,
    status, total,
    certification_amount: opts.cert || 0,
    comment: opts.comment || '',
    manager_id: opts.manager || 'u-manager',
    project_id: opts.project || null,
    folder_id: opts.folder || null,
    nish_id: opts.nish,
    service: opts.service || '',
    executors: opts.execs || [],
    pool: !!opts.pool,
    audio: opts.audio || 0,
    files: opts.files || [],
    proposed_price: opts.proposed || 0,
    paid_amount: opts.paid ?? (status==='done' ? total : 0),
    need_cert: !!(opts.cert),
    forbid_download: !!opts.forbid,
    portfolio_ban: true,
    nda: !!opts.nda,
    archived_at: status==='archived' ? days(3) : null,
    created_at: opts.date ?? days(2),
    history: opts.history || []
  });

  const orders = [
    mk('o1','AW-1042','u-cl1','work',34800,{ nish:'n1', project:'p1', folder:'f1', deadline:daysFwd(2), start:days(4), cert:5600, comment:'Выпуск №17. Чистка записи + расшифровка.', execs:[{uid:'u-ex1',amount:14200,is_paid:false},{uid:'u-ex4',amount:8300,is_paid:false}], audio:5340, files:[{name:'episode17_raw.m4a',size:184000000,type:'audio/x-m4a',duration:5340}], date:days(6), history:[{t:days(6),txt:'Заказ создан (Игорь Волков)'},{t:days(4),txt:'Статус: В ожидании → В работе'}] }),
    mk('o2','AW-1043','u-cl5','work',61200,{ nish:'n1', manager:'u-top', deadline:daysFwd(4), comment:'Стенограммы секций A/B, синхронный перевод — позже.', execs:[{uid:'u-ex1',amount:22500,is_paid:false},{uid:'u-ex3',amount:15000,is_paid:false}], audio:14200, files:[{name:'fintalk_day1.mp3',size:210000000,type:'audio/mpeg',duration:14200}], date:days(5), project:'p2', nda:true, history:[{t:days(5),txt:'Заказ создан (Марина Соколова)'},{t:days(3),txt:'NDA подписан всеми участниками'}] }),
    mk('o3','AW-1044','u-cl2','waiting',12800,{ nish:'n3', deadline:daysFwd(6), comment:'Перевод договоров с немецкого, 24 стр.', execs:[{uid:'u-ex3',amount:7600,is_paid:false}], date:days(1), history:[{t:days(1),txt:'Заказ создан (Игорь Волков)'}] }),
    mk('o4','AW-1045','u-cl4','waiting',9400,{ nish:'n1', proposed:8200, pool:true, audio:2400, comment:'Расшифровка подкаста: 3 файла · 40 мин. Разбирайте файлы по минутам — можно взять один или несколько.', execs:[], date:days(0), history:[{t:days(0),txt:'Заказ создан. Клиент предложил цену: 8 200 ₽'},{t:days(0),txt:'Заказ выставлен в общий пул для исполнителей'}] }),
    mk('o5','AW-1046','u-cl1','done',24100,{ nish:'n1', project:'p1', cert:3100, execs:[{uid:'u-ex1',amount:9800,is_paid:true}], audio:7420, files:[{name:'ep16_final.m4a',size:170000000,type:'audio/x-m4a',duration:7420}], date:days(9), deadline:days(4), history:[{t:days(9),txt:'Заказ создан'},{t:days(4),txt:'Статус: В работе → Выполнено. Начислен заработок исполнителям.'},{t:days(2),txt:'Получена полная оплата'}] }),
    mk('o6','AW-1047','u-cl3','done',47500,{ nish:'n3', manager:'u-top', nda:true, forbid:true, comment:'Перевод аудита. Запрет на скачивание файлов.', execs:[{uid:'u-ex3',amount:27000,is_paid:true}], date:days(15), deadline:days(6), history:[{t:days(15),txt:'Заказ создан (Марина Соколова)'},{t:days(6),txt:'Выполнено. NDA соблюдено.'}] }),
    mk('o7','AW-1048','u-cl4','revision',8600,{ nish:'n2', deadline:daysFwd(1), comment:'Правки по стилю от клиента.', execs:[{uid:'u-ex5',amount:4200,is_paid:false}], date:days(7), history:[{t:days(7),txt:'Заказ создан'},{t:days(1),txt:'Статус: Выполнено → В доработке. Начисления аннулированы.'}] }),
    mk('o8','AW-1049','u-cl1','done',18900,{ nish:'n1', project:'p1', folder:'f1', execs:[{uid:'u-ex1',amount:7600,is_paid:true}], audio:4980, files:[{name:'ep15.m4a',size:96000000,type:'audio/x-m4a',duration:4980}], date:days(16), deadline:days(9), history:[{t:days(9),txt:'Выполнено и оплачено'}] }),
    mk('o9','AW-1050','u-cl5','problem',30800,{ nish:'n1', manager:'u-top', deadline:days(1), comment:'Трек испорчен при передаче, нужен дубль.', execs:[{uid:'u-ex1',amount:12000,is_paid:false}], audio:9100, date:days(8), history:[{t:days(8),txt:'Заказ создан'},{t:days(1),txt:'Статус: В работе → Проблема. Создан тикет #3'}] }),
    mk('o10','AW-1051','u-cl3','work',27400,{ nish:'n3', nda:true, deadline:daysFwd(3), start:days(2), execs:[{uid:'u-ex3',amount:15800,is_paid:false}], date:days(3), folder:'f2', history:[{t:days(3),txt:'Заказ создан (Игорь Волков)'},{t:days(2),txt:'NDA подписан'}] }),
    mk('o11','AW-1052','u-cl2','draft',5600,{ nish:'n2', comment:'Черновик: статья для блога.', execs:[], date:days(0), history:[{t:days(0),txt:'Черновик создан'}] }),
    mk('o12','AW-1035','u-cl1','archived',21500,{ nish:'n1', project:'p1', folder:'f1', execs:[{uid:'u-ex1',amount:8700,is_paid:true}], audio:4210, date:days(40), deadline:days(33), history:[{t:days(33),txt:'Выполнено'},{t:days(3),txt:'Перемещено в архив'}] }),
    mk('o13','AW-1031','u-cl4','archived',9700,{ nish:'n2', execs:[{uid:'u-ex2',amount:4800,is_paid:true}], date:days(55), deadline:days(48), history:[{t:days(48),txt:'Выполнено'},{t:days(20),txt:'Перемещено в архив'}] })
  ];
  orders.forEach(o => { o.service = DEMO_ORDER_SERVICES[o.id] || ''; });
  /* Демо объёма по файлам: у AW-1042 объём разложен на части по исполнителям. */
  const demoFiles = orders.find(o => o.id === 'o1');
  if (demoFiles){
    demoFiles.volume = 89; demoFiles.volume_unit = 'min';
    demoFiles.files = [
      { name:'episode17_raw.m4a', size:92000000, type:'audio/x-m4a', duration:2670, volumes:{ 'u-ex1':44.5, 'u-ex4':0 } },
      { name:'episode17_part2.m4a', size:92000000, type:'audio/x-m4a', duration:2670, volumes:{ 'u-ex1':0, 'u-ex4':44.5 } }
    ];
    demoFiles.history = demoFiles.history || [];
    demoFiles.history.push({ t: days(5), txt: 'Объём разделён по файлам: episode17_raw.m4a — Мария, 44,5 мин; episode17_part2.m4a — Иван, 44,5 мин' });
  }

  /* Демо раздачи по файлам в заказе в ожидании: AW-1044 с двумя исполнителями. */
  const demoWaiting = orders.find(o => o.id === 'o3');
  if (demoWaiting){
    demoWaiting.volume = 24; demoWaiting.volume_unit = 'page';
    demoWaiting.executors = [
      { uid:'u-ex3', amount:4000, is_paid:false },
      { uid:'u-ex4', amount:3600, is_paid:false }
    ];
    demoWaiting.files = [
      { name:'dogovor_1_de.pdf', size:1200000, type:'application/pdf', duration:0, volumes:{ 'u-ex3':12, 'u-ex4':0 } },
      { name:'dogovor_2_de.pdf', size:1300000, type:'application/pdf', duration:0, volumes:{ 'u-ex3':0, 'u-ex4':12 } }
    ];
    demoWaiting.history = demoWaiting.history || [];
    demoWaiting.history.push({ t: days(1), txt: 'Файлы розданы: dogovor_1_de.pdf — 12 стр. Ирине, dogovor_2_de.pdf — 12 стр. Ивану' });
  }

  const demoPool = orders.find(o => o.id === 'o4');
  if (demoPool){
    demoPool.volume = 40; demoPool.volume_unit = 'min';
    demoPool.audio = 2400;
    demoPool.files = [
      { name:'podcast_intro.m4a', size:11000000, type:'audio/x-m4a', duration:720, volume:12 },
      { name:'podcast_issue.m4a', size:17000000, type:'audio/x-m4a', duration:1080, volume:18 },
      { name:'podcast_outro.m4a', size:9500000, type:'audio/x-m4a', duration:600, volume:10 }
    ];
    demoPool.history = demoPool.history || [];
    demoPool.history.push({ t: days(0), txt: 'Файлы выставлены на раздачу в пул: 3 файла · 40 мин' });
  }

  /* Финансовые доли выполненных заказов. Хранятся в самом заказе (splitAccrual):
     админу — маржа 25%, менеджеру заказа — 5%, исполнителям — их суммы.
     Долг виден там, где доля ещё не оплачена — без отдельных сущностей. */
  orders.forEach(o => {
    if (!['done','archived'].includes(o.status)) return;
    const mgr = o.manager_id || 'u-manager';
    o.splitAccrual = {
      admin: { uid:'u-admin', amount: Math.round(o.total * 0.25), paid: true },
      manager: { uid: mgr, amount: Math.round(o.total * 0.05), paid: o.status === 'archived' },
      exec: o.executors.reduce((a, e) => a + (e.amount || 0), 0)
    };
    if (!o.done_at){
      const h = (o.history || []).reduce((a, x) => Math.max(a, x.t || 0), 0);
      o.done_at = h || o.order_date;
    }
  });
  /* Свежий выполненный заказ с долгом исполнителю — чтобы демо показывало
     «выполнено, но не оплачено» и общий долг в таблице заказов. */
  const o6demo = orders.find(o => o.order_id === 'AW-1047');
  if (o6demo){ o6demo.executors.forEach(e => { e.is_paid = false; }); o6demo.done_at = days(3); }

  const chats = [
    { id:'ch1', type:'corporate', name:'Корпоративный чат', description:'Общий чат для всех исполнителей и менеджеров', avatar:'', is_active:true, unread:{'u-admin':1,'u-manager':0} },
    { id:'ch2', type:'order', name:'Заказ AW-1042 — Подкаст', description:'Менеджер, заказчик и исполнители заказа', avatar:'', is_active:true, order_id:'o1', unread:{'u-manager':2} },
    { id:'ch3', type:'manager', name:'Менеджеры и админ', description:'Управленческий состав', avatar:'', is_active:true, system:true, unread:{'u-top':0,'u-admin':0} },
    { id:'ch4', type:'group', name:'Стенографисты', description:'Группа по специализации «Стенографирование»', avatar:'', is_active:true, unread:{} },
    { id:'ch5', type:'company', name:'VoiceLab — команда', description:'Клиенты компании и менеджер', avatar:'', is_active:true, system:true, company:'Studio «VoiceLab»', unread:{} }
  ];
  const messages = [
    { id:'m1', chat_id:'ch1', user_id:'u-admin', text:'Коллеги, добро пожаловать в новый рабочий инструмент! Нашли баг или есть идея — раздел «Идеи» всегда открыт.', created_at:days(6)+3600000, reactions:{'👍':['u-manager','u-ex1','u-ex2']} },
    { id:'m2', chat_id:'ch1', user_id:'u-ex2', text:'Красиво! Таблица заказов огонь 🔥', created_at:days(6)+7200000, reactions:{'😂':['u-ex1'],'❤️':['u-top']} },
    { id:'m3', chat_id:'ch1', user_id:'u-top', text:'Напоминаю: дедлайны ставим с запасом, клиент должен успеть проверить.', created_at:days(5)+8*3600000 },
    { id:'m4', chat_id:'ch2', user_id:'u-manager', text:'Мария, трек подкаста уже в заказе. Срок — послезавтра к 18:00.', created_at:days(3)+10*3600000 },
    { id:'m5', chat_id:'ch2', user_id:'u-ex1', text:'Приняла! Начала с первой половины, качество записи хорошее.', created_at:days(3)+11*3600000, reactions:{'👍':['u-cl1']} },
    { id:'m6', chat_id:'ch2', user_id:'u-cl1', text:'Ребята, в выпуске есть момент на 45:12 — оттуда убрать рекламную вставку, пожалуйста.', created_at:days(1)+15*3600000 },
    { id:'m7', chat_id:'ch2', user_id:'u-manager', text:'Принято, добавил в комментарий заказа.', created_at:days(1)+15*3600000+600000 },
    { id:'m8', chat_id:'ch3', user_id:'u-top', text:'AW-1050 у клиента горит. Игорь, возьми на контроль, я передала заказ себе.', created_at:days(2)+9*3600000 },
    { id:'m9', chat_id:'ch4', user_id:'u-ex1', text:'Есть у кого опыт с многочасовыми круглыми столами? Делимся шаблонами.', created_at:days(4)+12*3600000, reactions:{'🙌':['u-ex6']} },
    { id:'m10', chat_id:'ch5', user_id:'u-cl4', text:'Готовим бриф по новым текстам, скоро пришлём.', created_at:days(2)+14*3600000 }
  ];
  const polls = [
    { id:'pl1', chat_id:'ch1', user_id:'u-top', question:'Какой формат еженедельного созвона удобнее?', options:['Вторник 11:00','Четверг 16:00','Без созвона — письменно'], votes:{'Вторник 11:00':['u-manager','u-ex1'],'Четверг 16:00':['u-ex2','u-cl1']}, created_at:days(2) }
  ];

  const tickets = [
    { id:'t1', user_id:'u-ex1', order_id:'AW-1042', subject:'Не загружается вторая часть трека', message:'Файл episode17_raw.m4a отдаёт ошибку при повторной загрузке. Первая часть на месте.', status:'in_progress', created_at:days(2)+11*3600000, resolved_at:null },
    { id:'t2', user_id:'u-cl5', order_id:'AW-1050', subject:'Проблема с испорченной записью', message:'Запись с секции B повреждена. Просим разобраться и сделать дубль.', status:'new', created_at:days(1)+9*3600000, resolved_at:null },
    { id:'t3', user_id:'u-cl2', order_id:null, subject:'Вопрос по способам оплаты', message:'Можно ли оплатить по счёту от ИП?', status:'resolved', created_at:days(8)+13*3600000, resolved_at:days(7)+10*3600000 }
  ];

  const ideas = [
    { id:'i1', user_id:'u-ex1', title:'Умные шаблоны договоров', description:'Готовые шаблоны договоров с автоподстановкой реквизитов клиента — чтобы не заполнять вручную каждый раз.', likes:24, likedBy:['u-cl1','u-cl3','u-ex2','u-manager'], visibility:'all', status:'active', rewarded:true, created_at:days(20) },
    { id:'i2', user_id:'u-cl1', title:'Напоминания о дедлайне в календарь', description:'Кнопка «Добавить дедлайн в календарь» в карточке заказа. ICS-файл — и ничего не теряется.', likes:17, likedBy:['u-ex3','u-cl5'], visibility:'all', status:'active', rewarded:false, created_at:days(12) },
    { id:'i3', user_id:'u-ex2', title:'Тёмная тема с красным акцентом по умолчанию', description:'Фирменная тёмная тема смотрится дорого — сделать её стандартной для новых пользователей.', likes:9, likedBy:['u-ex1'], visibility:'executors', status:'active', rewarded:false, created_at:days(9) },
    { id:'i4', user_id:'u-cl5', title:'Сравнение цен исполнителей в заказе', description:'Показывать вилку ставок по специализации, чтобы понимать адекватность бюджета.', likes:13, likedBy:[], visibility:'clients', status:'active', rewarded:false, created_at:days(5) },
    { id:'i5', user_id:'u-ex6', title:'Спам-фильтр в общий чат', description:'(скрыта модератором — дублирует идею i3)', likes:0, likedBy:[], visibility:'executors', status:'hidden', rewarded:false, created_at:days(30) }
  ];

  const kanban = [
    { id:'kb1', name:'Производство', type:'shared', columns:['Новые','В работе','На проверке','Готово'], owner_id:null },
    { id:'kb2', name:'Мои задачи', type:'personal', columns:['План','Делаю','Готово'], owner_id:'u-manager' }
  ];
  const kbCards = [
    { id:'kc1', board_id:'kb1', column_id:'Новые', position:0, title:'Стенограмма FinTalk — секция C', order_id:'AW-1043', description:'14 200 ₽ · дедлайн 4 дня' },
    { id:'kc2', board_id:'kb1', column_id:'В работе', position:0, title:'Подкаст №17 — расшифровка', order_id:'AW-1042', description:'Мария Кузнецова' },
    { id:'kc3', board_id:'kb1', column_id:'В работе', position:1, title:'Перевод аудита (NDA)', order_id:'AW-1051', description:'Ольга Лебедева' },
    { id:'kc4', board_id:'kb1', column_id:'На проверке', position:0, title:'Правки лендинга VoiceLab', order_id:null, description:'Татьяна Морозова, ждём ответ клиента' },
    { id:'kc5', board_id:'kb1', column_id:'Готово', position:0, title:'Подкаст №16 — выпущен', order_id:'AW-1046', description:'Оплачен' },
    { id:'kc6', board_id:'kb2', column_id:'План', position:0, title:'Созвон с VoiceLab по брифу', order_id:null, description:'Среда, 12:00' },
    { id:'kc7', board_id:'kb2', column_id:'Делаю', position:0, title:'Проверить ставки по AW-1043', order_id:'AW-1043', description:'Сверить с лимитом комиссии' }
  ];

  const changelog = [
    { id:'v0', version:'0.1-prototype', title:'Прототип Audiowizard Workspace', content:'Первая версия приложения', created_at:Date.now()-3600000, is_published:true },
    { id:'v4', version:'0.1-prototype', title:'PWA-оболочка и финальная полировка', content:'Тосты, плавные модалки, глобальный поиск, офлайн-очередь, обновления через service worker.', created_at:days(1), is_published:true, demo:true },
    { id:'v1', version:'0.1-prototype', title:'Онбординг, темы и калькулятор', content:'Обучающий тур для новых ролей, пять тем оформления (включая системную), калькулятор услуг встроен в форму заказа, автосохранение черновиков и очередь офлайн-операций.', created_at:days(2), is_published:true, demo:true },
    { id:'v2', version:'0.1-prototype', title:'Чаты: реакции и опросы', content:'Реакции на сообщения, опросы с голосованием, массовые сообщения клиентам от менеджеров. Исправлена мелкая ошибка в таблице заказов.', created_at:days(6), is_published:true, demo:true },
    { id:'v3', version:'0.1-prototype', title:'Первый бета-релиз', content:'Дашборды, заказы со статусами, клиенты и исполнители, импорт/экспорт, тикеты и идеи. Добро пожаловать в Audiowizard Workspace!', created_at:days(20), is_published:true, demo:true }
  ];

  const importRules = [
    { id:'r-d1', entity:'client', conditions:[{ field:'name', op:'not_empty' }], action_type:'manager', action_value:'u-top' },
    { id:'r-a1', entity:'client', conditions:[{ field:'comment', op:'contains', value:'Андрей' }], action_type:'manager', action_value:'u-manager' },
    { id:'r-p1', entity:'client', conditions:[{ field:'comment', op:'regex', value:'промокод|скидка|PROMO10' }], action_type:'discount', action_value:'' }
  ];

  const calcServices = siteCalcServices();

  const notifs = [
    { id:'nf1', icon:'i-orders', title:'Заказ AW-1042 в работе', text:'Игорь Волков изменил статус заказа', t:days(4), read:{'u-manager':true} },
    { id:'nf2', icon:'i-bell', title:'Доступна версия 0.9.2-beta', text:'Онбординг, темы и калькулятор услуг. Обновите приложение.', t:Date.now()-2*3600000, read:{} },
    { id:'nf3', icon:'i-tickets', title:'Новый тикет #2', text:'АО «ФинКом»: проблема с испорченной записью', t:days(1)+9*3600000, read:{'u-manager':false} }
  ];

  /* помечаем только демо-записи аудита (seed) */
function getDemoAudit(){ return [
    { id:uid(), user:'Игорь Волков', action:'Статус заказа AW-1042: В работе', entity:'Заказ', ip:rndIp(), t:days(1)+15*3600000, demo:true },
    { id:uid(), user:'Мария Кузнецова', action:'Скачивание файла episode17_raw.m4a', entity:'Файл', ip:rndIp(), t:days(2)+10*3600000, demo:true },
    { id:uid(), user:'Марина Соколова', action:'Смена статуса AW-1046: Выполнено, начисление 9 800 ₽', entity:'Заказ', ip:rndIp(), t:days(4)+12*3600000, demo:true },
    { id:uid(), user:'Алексей Орлов', action:'Гостевой вход в аккаунт: Игорь Волков (guest access by admin)', entity:'Сессия', ip:rndIp(), t:days(5)+9*3600000, demo:true },
    { id:uid(), user:'Неизвестный IP', action:'5 неудачных попыток входа — блокировка на 15 минут', entity:'Безопасность', ip:'203.0.113.66', t:days(3)+21*3600000, demo:true }
  ];
}
const audit = getDemoAudit();

  const sessions = u => ([
    { device:'MacBook Pro · Chrome', ip:rndIp(), t:Date.now()-40*60000, current:true },
    { device:'iPhone 15 · Safari', ip:rndIp(), t:Date.now()-26*3600000 },
    { device:'Windows 11 · Edge', ip:rndIp(), t:Date.now()-3*DAY }
  ]).slice(0, u.role==='client' ? 2 : 3);

  const importLogs = [
    { t:days(3)+4*3600000, added:12, skipped:1, ruled:2, errs:0, warns:1, infos:2, file:'clients-2026.csv', entity:'clients' },
    { t:days(1)+9*3600000, added:8, skipped:0, ruled:1, errs:1, warns:0, infos:1, file:'executors.xlsx', entity:'executors' }
  ];
  const importLogLines = [
    { t:days(3)+4*3600000, file:'clients-2026.csv', entity:'clients', kind:'ok', text:'Кодировка: UTF-8 (определена автоматически)' },
    { t:days(3)+4*3600000, file:'clients-2026.csv', entity:'clients', kind:'ok', text:'[Клиенты] Строка 2: + клиент ООО «Медиа-Лайн»' },
    { t:days(3)+4*3600000, file:'clients-2026.csv', entity:'clients', kind:'rule', text:'[Клиенты] Правило: назначить менеджера (u-top)' },
    { t:days(3)+4*3600000, file:'clients-2026.csv', entity:'clients', kind:'warn', text:'[Клиенты] Строка 9: дубликат (ИП Соколова) — пропущен' },
    { t:days(1)+9*3600000, file:'executors.xlsx', entity:'executors', kind:'ok', text:'XLSX прочитан напрямую: 8 строк' },
    { t:days(1)+9*3600000, file:'executors.xlsx', entity:'executors', kind:'ok', text:'Итог: добавлено 8, пропущено 0 · листов: 1' }
  ];

  return {
    _v:2,
    users, niches, specializations, projects, folders, orders, chats, messages, polls,
    tickets, ideas, kanbanBoards:kanban, kbCards, changelog, importRules, calcServices,
    calcSettings: calcSettingsSeed(),
    /* Командные аккаунты: задел под группы клиентов/исполнителей с общим
       доступом, балансом и заказами от имени команды. */
    teams: [],
    calcHistory:[], notifs, audit, backups:[], importLogs, importLogLines,
    settings:{ demoEnabled:true, minPrepay:50, selfDeleteDays:90, hiddenRoutes:[], balance: DEMO_BALANCE, appBgDoodles:true, calcCatalogVersion: SITE_CALC_VERSION, promos: promosDefault(),
      referral:{ enabled:true, percent:2, fixedBonus:0, karmaPerRef:2, role:'client' },
      /* Доли от суммы заказа: админ — 25% (маржа услуг), менеджер — 5%.
         Разница (итого − исполнители − админ − менеджер) показывается как
         свободный остаток; отрицательная — предупреждение о превышении. */
      finance:{ adminMargin:25, managerFee:10, executorShare:40, payoutCommission:4, minOrderTotal:500, minExecutorPay:200, reviewFee:10 },
      /* Платёжный провайдер не захардкожен: имя, комиссия и включённость
         берутся отсюда, чтобы смена/отключение провайдера не требовали правок кода. */
      integrations:{ payout:{ key:'smartcat', name:'Smartcat', commission:4, enabled:true, perUser:true } },
      /* Выплаты исполнителям: 1-е и 15-е число в 15:00 МСК, полуинтервалы
         [1;14] и [15;последнее число]. Полностью настраивается. */
      payout:{ enabled:true, auto:true, days:[1,15], time:'15:00', tz:'Europe/Moscow', lastRunAt:null, history:[] },
      betaRoutes:['ai-transcribe','ai-texts','ai-translate'] },
    product:{ beta:true, version:'0.1-prototype', build:1, notes:['Прототип Audiowizard Workspace'] },
    featureUsage:[
      { name:'Заказы', share:34 }, { name:'Чаты', share:26 }, { name:'Дашборды', share:16 },
      { name:'Импорт/экспорт', share:10 }, { name:'Идеи', share:8 }, { name:'Тикеты', share:6 }
    ],
    usageConsent:{}, cookiesAccepted:false,
    draftPrefs:{}, currentUserId:null, rememberedLogin:null,
    invites:[], /* приглашения: { id, token, role, limit, used, expiresAt, createdBy, email?, note? } */
    fines:[],
    /* Страховочный резерв: только движения, баланс всегда выводится из них.
       opening — стартовый остаток (перенос из прошлой системы), entries —
       ручные корректировки админа и будущие автоматические начисления. */
    reserve:{ opening:0, entries:[] },
    keys:{ ...DEFAULT_KEYS },
    uiText:{} /* переопределения текстов интерфейса: {ключ: текст} (правит админ) */
  };
}

/* ---------- Персистентность ---------- */
let S;
function loadState(){
  try{
    const raw = localStorage.getItem(LS_KEY);
    if (raw){ S = JSON.parse(raw); if (S && (S._v >= 1 || Array.isArray(S.users))){ S._v = Number(S._v) || 1; migrateSchema(); migrateSiteCatalog(); migrateTranscriptionMinutes(); migrateSmartcatServices(); migrateLegalServices(); migrateTranscriptCertification(); migrateCopiesAsSub(); migrateCopiesQty(); migrateServiceDescriptions(); migrateOrderServices(); migrateThemes(); migrateRules(); migrateVioletDefault(); migrateDemoMarks(); migrateImportRulesSeed(); migrateUiText(); migrateKeys(); migrateStaffBalances(); migrateFinance(); saveState(); return; } }
  }catch(e){}
  S = seedState();
  saveState();
}
/* ---------- Демо-данные: пометки и полная очистка для продакшена ---------- */
const SEED_DEMO_RE = /^(u-(manager|top|ex\d+|cl\d+)|(o|ch|m\d|n\d|nf\d|i\d|t\d|p\d|f\d|v\d|kb\d|kc\d)\d*$)/;
/* Стафф в демо раньше не имел личного earned: заголовок показывал общий
   баланс платформы, и у админа/топ-менеджера/менеджера была одна цифра.
   Восстанавливаем личный баланс из ещё не выплаченных долей заказов.
   Явно заданный earned (в том числе 0) не трогаем. */
function migrateStaffBalances(){
  (S.users || []).forEach(u => {
    if (!['admin','top_manager','manager'].includes(u.role)) return;
    u.ext = u.ext || {};
    if (u.ext.earned != null) return;
    let sum = 0;
    (S.orders || []).forEach(o => {
      const a = o.splitAccrual;
      if (!a) return;
      if (a.admin && a.admin.uid === u.id && !a.admin.paid) sum += Number(a.admin.amount) || 0;
      if (a.manager && a.manager.uid === u.id && !a.manager.paid) sum += Number(a.manager.amount) || 0;
    });
    u.ext.earned = sum;
  });
}
function migrateFinance(){
  if (!S.settings) S.settings = {};
  S.settings.finance = Object.assign({ adminMargin:25, managerFee:10, executorShare:40, payoutCommission:4, minOrderTotal:500, minExecutorPay:200, reviewFee:10 }, S.settings.finance || {});
  /* Старые сохранения держали прежний дефолт 5% — поднимаем до 10%,
     если пользователь явно не менял значение (метка версии дефолтов). */
  if (S.settings.finance._defaultsVersion !== 2){
    if (S.settings.finance.managerFee == null || Number(S.settings.finance.managerFee) === 5) S.settings.finance.managerFee = 10;
    S.settings.finance._defaultsVersion = 2;
  }
  if (S.settings.finance._defaultsVersion !== 3){
    if (S.settings.finance.minExecutorPay == null || Number(S.settings.finance.minExecutorPay) === 100) S.settings.finance.minExecutorPay = 200;
    S.settings.finance._defaultsVersion = 3;
  }
  S.settings.integrations = Object.assign({ payout:{ key:'smartcat', name:'Smartcat', commission:4, enabled:true, perUser:true } }, S.settings.integrations || {});

  /* Сборы провайдера: прежние ориентиры 2% и 5% заменяем на 4% и переносим
     это в уже сохранённые настройки (только старые дефолты, не ручной выбор). */
  if (S.settings.finance._defaultsVersion !== 4){
    const pc = Number(S.settings.finance.payoutCommission);
    if (S.settings.finance.payoutCommission == null || pc === 2 || pc === 5) S.settings.finance.payoutCommission = 4;
    const ip = S.settings.integrations.payout;
    const ic = ip ? Number(ip.commission) : null;
    if (ip && (ip.commission == null || ic === 2 || ic === 5)) ip.commission = 4;
    S.settings.finance._defaultsVersion = 4;
  }
  S.settings.payout = Object.assign({ enabled:true, auto:true, days:[1,15], time:'15:00', tz:'Europe/Moscow', lastRunAt:null, history:[] }, S.settings.payout || {});
  if (!Array.isArray(S.fines)) S.fines = [];
  /* Резерв: старые сохранения его не знали. Не подставляем демо-сумму —
     стартовый остаток должен быть подтверждён админом вручную. */
  if (!S.reserve || typeof S.reserve !== 'object' || Array.isArray(S.reserve)) S.reserve = { opening:0, entries:[] };
  S.reserve.opening = Math.round(Number(S.reserve.opening) || 0);
  if (!Array.isArray(S.reserve.entries)) S.reserve.entries = [];
  S.reserve.entries = S.reserve.entries.filter(e => e && typeof e === 'object').map(e => ({
    ...e,
    id: e.id || 'rv' + String(e.at || Date.now()) + Math.random().toString(36).slice(2, 6),
    at: Number(e.at) || Date.now(),
    amount: Math.round(Number(e.amount) || 0),
    reason: String(e.reason || ''),
    comment: String(e.comment || ''),
    type: String(e.type || 'manual'),
    source: e.source === 'auto' ? 'auto' : 'admin'
  }));
  if (!Array.isArray(S.settings.promos)) S.settings.promos = promosDefault();
  if (!Array.isArray(S.settings.payout.days) || !S.settings.payout.days.length) S.settings.payout.days = [1,15];
  (S.users || []).forEach(u => {
    if (!u.ext) return;
    if (!u.ext.smartcat) u.ext.smartcat = { login:'', status:'none' };
  });
  /* Частичные оплаты: у старых записей paid не было — выводим из is_paid.
     is_paid остаётся производным «оплачено полностью». */
  (S.orders || []).forEach(o => (o.executors || []).forEach(e => {
    const amount = Number(e.amount) || 0;
    if (e.paid == null) e.paid = e.is_paid ? amount : 0;
    e.paid = Math.max(0, Math.min(amount, Number(e.paid) || 0));
    e.is_paid = amount > 0 && e.paid >= amount;
  }));
}
/* Разовая замена демо-каталога услуг на прайс audiowizard.ru.
   Меняет только три сид-ниши и запоминает версию каталога, чтобы правки
   администратора после этого не перетирались при каждой загрузке. */
function migrateSiteCatalog(){
  if (!S) return;
  S.settings = S.settings || {};
  if (S.settings.calcCatalogVersion === SITE_CALC_VERSION) return;
  if (!S.calcServices) S.calcServices = {};
  if (!S.calcSettings) S.calcSettings = { rushPct:{}, extras:{} };
  if (!S.calcSettings.rushPct) S.calcSettings.rushPct = {};
  if (!S.calcSettings.extras) S.calcSettings.extras = {};
  if (!S.calcSettings.minPrice) S.calcSettings.minPrice = {};
  if (!S.calcSettings.minExecPrice) S.calcSettings.minExecPrice = {};
  if (S.calcSettings.langPct == null) S.calcSettings.langPct = 10;
  if (!S.calcSettings.langPctByCode || typeof S.calcSettings.langPctByCode !== 'object') S.calcSettings.langPctByCode = {};
  if (!S.calcSettings.deadlineDays) S.calcSettings.deadlineDays = {};
  const services = siteCalcServices();
  const def = defaultCalcSettings();
  (S.niches || []).forEach(n => {
    if (services[n.id]) S.calcServices[n.id] = services[n.id];
    if (def.rushPct[n.id] != null) S.calcSettings.rushPct[n.id] = def.rushPct[n.id];
    if (def.extras[n.id]) S.calcSettings.extras[n.id] = JSON.parse(JSON.stringify(def.extras[n.id]));
    if (def.minPrice[n.id] != null) S.calcSettings.minPrice[n.id] = def.minPrice[n.id];
    if (def.minExecPrice[n.id] != null) S.calcSettings.minExecPrice[n.id] = def.minExecPrice[n.id];
    if (def.deadlineDays[n.id] != null) S.calcSettings.deadlineDays[n.id] = def.deadlineDays[n.id];
  });
  S.settings.calcCatalogVersion = SITE_CALC_VERSION;
}
/* Стенограммы тарифицируются в минутах, а не в часах. Переводим только
   нетронутые дефолтные услуги: если админ уже менял цену, не трогаем. */
function migrateTranscriptionMinutes(){
  const prices = {
    'cs-a1':[1200,20], 'cs-a2':[1380,23], 'cs-a3':[1800,30], 'cs-a4':[4800,80],
    'cs-a5':[540,9], 'cs-a6':[1080,18], 'cs-a7':[1320,22]
  };
  ((S.calcServices || {}).n1 || []).forEach(s => {
    const p = prices[s.id];
    if (!p) return;
    if (/^за час/i.test(String(s.unit || '')) && Number(s.price) === p[0]){
      s.price = p[1];
      s.unit = 'за минуту';
    }
  });
}
/* Разовая добавка категорий Smartcat в «Переводы» для уже сохранённых
   профилей. Существующие услуги и цены не трогаем. */
function migrateSmartcatServices(){
  if (!S || !S.settings) return;
  if (S.settings.smartcatCatsVersion >= 1) return;
  S.calcServices = S.calcServices || {};
  const list = S.calcServices.n3 = Array.isArray(S.calcServices.n3) ? S.calcServices.n3 : [];
  const have = new Set(list.map(x => String(x.name || '').toLowerCase()));
  SMARTCAT_SERVICES.forEach(x => { if (!have.has(x.name.toLowerCase())) list.push({ ...x }); });
  S.settings.smartcatCatsVersion = 1;
}
/* Апостиль и легализация — локальные услуги, их нет в Smartcat. */
function migrateLegalServices(){
  if (!S || !S.settings) return;
  if (S.settings.legalServicesVersion >= 2) return;
  S.calcServices = S.calcServices || {};
  const list = S.calcServices.n3 = Array.isArray(S.calcServices.n3) ? S.calcServices.n3 : [];
  S.calcServices.n3 = list.filter(x => !['cs-r8','cs-r9','ce-r1'].includes(x.id));
  S.calcSettings = S.calcSettings || {};
  S.calcSettings.extras = S.calcSettings.extras || {};
  const ex = S.calcSettings.extras.n3 = Array.isArray(S.calcSettings.extras.n3) ? S.calcSettings.extras.n3 : [];
  [['ce-r2','Апостиль'],['ce-r3','Легализация']].forEach(([id,name]) => {
    if (!ex.some(x => x.id === id)) ex.push({ id, name, price:0, pct:0, unit:'за документ', active:true });
  });
  S.calcSettings.extras.n3 = ex.filter(x => x.id !== 'ce-r1');
  S.settings.legalServicesVersion = 2;
}
/* «Заверение стенограммы» раньше было отдельной услугой и терялось среди
   объёма. Переносим его в доп. опции — сразу перед распечатками и копиями. */
function migrateTranscriptCertification(){
  if (!S || !S.settings) return;
  if (S.settings.transcriptCertVersion >= 1) return;
  S.calcServices = S.calcServices || {};
  if (Array.isArray(S.calcServices.n1)) S.calcServices.n1 = S.calcServices.n1.filter(x => x && x.id !== 'cs-a10');
  S.calcSettings = S.calcSettings || {};
  S.calcSettings.extras = S.calcSettings.extras || {};
  const ex = S.calcSettings.extras.n1 = Array.isArray(S.calcSettings.extras.n1) ? S.calcSettings.extras.n1 : [];
  if (!ex.some(e => e && e.id === 'ce-a0')){
    const item = { id:'ce-a0', name:'Заверение стенограммы', price:1299, pct:0, unit:'за документ', active:true };
    const at = ex.findIndex(e => e && (/^(распечат|дополнительн).*копи/i.test(e.name || '') || e.id === 'ce-a5' || e.id === 'ce-a6'));
    if (at >= 0) ex.splice(at, 0, item); else ex.unshift(item);
  }
  S.settings.transcriptCertVersion = 1;
}
/* Доп. копия — подпункт распечатки: выбор распечатки включает её,
   а количество копий вводится числом прямо в калькуляторе. */
function migrateCopiesAsSub(){
  if (!S || !S.settings) return;
  if (S.settings.copiesSubVersion >= 1) return;
  const ex = (((S.calcSettings || {}).extras || {}).n1) || [];
  ex.forEach(e => {
    if (!e) return;
    if (e.id === 'ce-a6') e.parent = e.parent || 'ce-a5';
    if (e.id === 'ce-a5' && /копи|распечат|экземпляр/i.test(e.unit || '')) e.multi = e.multi !== false;
  });
  S.settings.copiesSubVersion = 1;
}
function migrateCopiesQty(){
  if (!S || !S.settings) return;
  if ((S.settings.copiesQtyVersion || 0) >= 3) return;
  const all = (((S.calcSettings || {}).extras) || {});
  /* Доплата за дополнительные копии нужна в любой нише: старые сохранения
     пришли без extraPrice, и сумма тогда считалась как «копии × цена»,
     то есть без доплаты за доп. распечатку. */
  Object.keys(all).forEach(nid => {
    const list = Array.isArray(all[nid]) ? all[nid] : [];
    const extra = list.find(e => e && e.id === 'ce-a6');
    list.forEach(e => {
      if (!e || e.id === 'ce-a6') return;
      const isCopy = e.id === 'ce-a5' || /копи|распечат|экземпляр/i.test(String(e.unit || '') + ' ' + String(e.name || ''));
      if (!isCopy) return;
      if (e.extraPrice == null) e.extraPrice = extra ? Math.max(0, Number(extra.price) || 0) : 49;
      e.multi = true;
    });
    all[nid] = list.filter(e => e && e.id !== 'ce-a6');
  });
  /* v3: даже если миграция v2 отметилась, старый extraPrice мог остаться
     пустым — проставляем его копиям ещё раз, чтобы «2 × 99» не вылезало. */
  Object.keys(all).forEach(nid => {
    (Array.isArray(all[nid]) ? all[nid] : []).forEach(e => {
      if (!e) return;
      const isCopy = e.id === 'ce-a5' || /копи|распечат|экземпляр/i.test(String(e.unit || '') + ' ' + String(e.name || ''));
      if (isCopy && e.extraPrice == null) e.extraPrice = 49;
      if (isCopy) e.multi = true;
    });
  });
  S.settings.copiesQtyVersion = 3;
}
function migrateServiceDescriptions(){
  Object.values(S.calcServices || {}).forEach(list => {
    if (!Array.isArray(list)) return;
    list.forEach(s => { if (!s.desc) s.desc = SERVICE_DESCRIPTIONS[s.id] || ''; });
  });
}
/* У старых демо-заказов не было услуги — без неё разрез «Услуги» показывал
   бы только «Без услуги». Заполняем известные демо-заказы, пользовательские
   записи не трогаем: их услугу выбирает менеджер в форме заказа. */
function migrateOrderServices(){
  (S.orders || []).forEach(o => {
    if (!o.service && DEMO_ORDER_SERVICES[o.id]) o.service = DEMO_ORDER_SERVICES[o.id];
  });
}

/* Обновление схемы сохранения до текущей версии. Вызывается при загрузке
   и при импорте пакета из другой версии приложения. Все шаги идемпотентны:
   недостающие сущности добавляются, существующие значения не перетираются. */
function migrateSchema(){
  if (!S || typeof S !== 'object') return S;
  if (!Array.isArray(S.teams)) S.teams = [];
  S.teams.forEach((t, i) => {
    if (!t.id) t.id = 'team-legacy-' + i;
    if (!Array.isArray(t.member_ids)) t.member_ids = [];
    if (!t.kind) t.kind = 'mixed';
    if (!t.status) t.status = 'active';
  });
  const def = defaultCalcSettings();
  if (!S.calcSettings || typeof S.calcSettings !== 'object') S.calcSettings = {};
  if (!S.calcSettings.rushPct || typeof S.calcSettings.rushPct !== 'object') S.calcSettings.rushPct = {};
  if (!S.calcSettings.extras || typeof S.calcSettings.extras !== 'object') S.calcSettings.extras = {};
  ['minPrice','minExecPrice','deadlineDays'].forEach(k => {
    if (!S.calcSettings[k] || typeof S.calcSettings[k] !== 'object') S.calcSettings[k] = {};
  });
  (S.niches || []).forEach(n => {
    if (S.calcSettings.rushPct[n.id] == null) S.calcSettings.rushPct[n.id] = def.rushPct[n.id] != null ? def.rushPct[n.id] : 10;
    if (S.calcSettings.minPrice[n.id] == null) S.calcSettings.minPrice[n.id] = def.minPrice[n.id] != null ? def.minPrice[n.id] : 0;
    if (S.calcSettings.minExecPrice[n.id] == null) S.calcSettings.minExecPrice[n.id] = def.minExecPrice[n.id] != null ? def.minExecPrice[n.id] : 0;
    if (S.calcSettings.deadlineDays[n.id] == null) S.calcSettings.deadlineDays[n.id] = def.deadlineDays[n.id] != null ? def.deadlineDays[n.id] : 0;
    if (!Array.isArray(S.calcSettings.extras[n.id])) S.calcSettings.extras[n.id] = def.extras[n.id] ? JSON.parse(JSON.stringify(def.extras[n.id])) : [];
    S.calcSettings.extras[n.id] = S.calcSettings.extras[n.id].filter(x => x && x.name).map((x, i) => ({
      id: x.id || ('ce-' + n.id + '-' + i),
      name: String(x.name),
      price: Math.max(0, Number(x.price) || 0),
      pct: Math.max(0, Math.min(200, Number(x.pct) || 0)),
      unit: x.unit || '',
      active: x.active !== false
    }));
  });
  if (!Array.isArray(S.backups)) S.backups = [];
  S.backups.forEach((b, i) => {
    if (!b.id) b.id = 'legacy-' + i;
    if (b.schema == null) b.schema = 1;
  });
  if (!(S._v >= SCHEMA_VERSION)) S._v = SCHEMA_VERSION;
  return S;
}
/* Настройки срочности и опций для ниши — с безопасными значениями по умолчанию. */
function rushPctFor(nid){
  const v = (((S || {}).calcSettings || {}).rushPct || {})[nid];
  return Math.max(0, Math.min(200, v == null ? 10 : Number(v) || 0));
}
function calcExtrasFor(nid){
  const list = (((S || {}).calcSettings || {}).extras || {})[nid];
  return Array.isArray(list) ? list.filter(x => x && x.active !== false) : [];
}

function migrateDemoMarks(){
  /* Демо раздачи: заказ AW-1045 без исполнителей показывается в «Пуле». */
  const poolDemo = (S.orders || []).find(o => o.id === 'o4');
  if (poolDemo){
    if (!(poolDemo.executors || []).length) poolDemo.pool = true;
    const demoFiles = poolDemo.files || [];
    const oldDemoFiles = !demoFiles.length || demoFiles.every(f => /^landing_/.test(String((f && f.name) || '')));
    if (oldDemoFiles){
      poolDemo.nish_id = 'n1';
      poolDemo.service = 'Расшифровка аудиозаписи';
      poolDemo.comment = 'Расшифровка подкаста: 3 файла · 40 мин. Разбирайте файлы по минутам — можно взять один или несколько.';
      poolDemo.audio = 2400;
      poolDemo.volume = 40;
      poolDemo.volume_unit = 'min';
      poolDemo.files = [
        { name:'podcast_intro.m4a', size:11000000, type:'audio/x-m4a', duration:720, volume:12 },
        { name:'podcast_issue.m4a', size:17000000, type:'audio/x-m4a', duration:1080, volume:18 },
        { name:'podcast_outro.m4a', size:9500000, type:'audio/x-m4a', duration:600, volume:10 }
      ];
      poolDemo.executors = (poolDemo.executors || []).filter(e => !e.file_take);
      if (!(poolDemo.executors || []).length){ poolDemo.status = 'waiting'; poolDemo.pool = true; }
      poolDemo.history = (poolDemo.history || []).filter(h => !/выставлены на раздачу|Взят файл/.test(String((h && h.txt) || '')));
      poolDemo.history.push({ t: Date.now(), txt: 'Файлы выставлены на раздачу в пул: 3 файла · 40 мин' });
    }
  }
  /* Гарантия: баланс платформы есть для всех пользователей (и старых сохранений) */
  if (S.settings && S.settings.balance == null) S.settings.balance = 100000;
  /* Реферальная программа: настройки по умолчанию и журналы */
  if (S.settings){
    S.settings.referral = Object.assign({ enabled:true, percent:2, fixedBonus:0, karmaPerRef:2, role:'client' }, S.settings.referral || {});
  }
  S.referrals = S.referrals || [];
  S.referralAccruals = S.referralAccruals || [];
  /* Beta-режим вкладок: какие разделы помечать значком Beta */
  if (S.settings && !Array.isArray(S.settings.betaRoutes)){
    S.settings.betaRoutes = ['ai-transcribe','ai-texts','ai-translate'];
  }
  /* Дудл-фон по умолчанию: для старых сохранений без явного поля включаем дудлы */
  if (S.settings && S.settings.appBgDoodles === undefined) S.settings.appBgDoodles = true;
  /* Настройки интерфейса теперь хранятся у аккаунта (u.prefs): глобальные
     значения переносим только текущему пользователю и без zen-состояния,
     чтобы полноэкранный режим и позиция аватара не переходили между аккаунтами. */
  /* Старая позиция «низ по центру» больше не используется — только углы. */
  /* Угловой аватар фуллскрина по умолчанию — нижний левый угол. */
  if (S.draftPrefs && S.draftPrefs.zenAvatarPos === 'bc') S.draftPrefs.zenAvatarPos = 'bl';
  (S.users||[]).forEach(u => { if (u.prefs && u.prefs.zenAvatarPos === 'bc') u.prefs.zenAvatarPos = 'bl'; });
  if (S.settings && !S.settings.zenAvatarBlDefault){
    S.settings.zenAvatarBlDefault = true;
    if (S.draftPrefs && (S.draftPrefs.zenAvatarPos === 'br' || S.draftPrefs.zenAvatarPos === 'bc')) S.draftPrefs.zenAvatarPos = 'bl';
    (S.users||[]).forEach(u => { if (u.prefs && (u.prefs.zenAvatarPos === 'br' || u.prefs.zenAvatarPos === 'bc')) u.prefs.zenAvatarPos = 'bl'; });
  }
  if (S.draftPrefs && S.currentUserId){
    const cu = (S.users||[]).find(x => x.id === S.currentUserId);
    if (cu && !cu.prefs){
      cu.prefs = Object.assign({}, S.draftPrefs);
      delete cu.prefs.zen;
      delete cu.prefs.zenAvatarPos;
    }
  }
  /* Первый вход: приветствие показываем каждому, пока он его не прошёл.
     Одноразово снимаем старые отметки «тур пройден» — иначе демо-аккаунты
     и пользователи из старых сохранений не увидели бы онбординг. */
  if (S.settings && !S.settings.welcomeResetV1){
    (S.users||[]).forEach(u => { u.tour_completed = false; });
    S.settings.welcomeResetV1 = true;
  }
  /* Патчноут прототипа: у v0 всегда есть описание «Первая версия приложения» */
  (S.changelog || []).forEach(c => { if (c.id === 'v0' && !c.content) c.content = 'Первая версия приложения'; });
  if (S.__demoMarked) {
    (S.featureUsage || []).forEach(f => { if (!f.demo) f.demo = true; });
    (S.changelog || []).forEach(c => { if (c.id === 'v0') delete c.demo; else if (!c.demo) c.demo = true; });
    if (!S.importLogs || !S.importLogs.length) S.importLogs = [
      { t:Date.now()-3*DAY, added:12, skipped:1, ruled:2, errs:0, warns:1, infos:2, file:'clients-2026.csv', entity:'clients' },
      { t:Date.now()-DAY, added:8, skipped:0, ruled:1, errs:1, warns:0, infos:1, file:'executors.xlsx', entity:'executors' }
    ];
    if (!S.importLogLines || !S.importLogLines.length) S.importLogLines = [
      { t:Date.now()-3*DAY, file:'clients-2026.csv', entity:'clients', kind:'ok', text:'Кодировка: UTF-8 (определена автоматически)' },
      { t:Date.now()-3*DAY, file:'clients-2026.csv', entity:'clients', kind:'ok', text:'[Клиенты] Строка 2: + клиент ООО «Медиа-Лайн»' },
      { t:Date.now()-3*DAY, file:'clients-2026.csv', entity:'clients', kind:'rule', text:'[Клиенты] Правило: назначить менеджера (u-top)' },
      { t:Date.now()-3*DAY, file:'clients-2026.csv', entity:'clients', kind:'warn', text:'[Клиенты] Строка 9: дубликат (ИП Соколова) — пропущен' },
      { t:Date.now()-DAY, file:'executors.xlsx', entity:'executors', kind:'ok', text:'XLSX прочитан напрямую: 8 строк' },
      { t:Date.now()-DAY, file:'executors.xlsx', entity:'executors', kind:'ok', text:'Итог: добавлено 8, пропущено 0 · листов: 1' }
    ];
    return;
  }
  (S.users || []).forEach(u => { if (u.id !== 'u-admin' && SEED_DEMO_RE.test(u.id)) u.demo = true; });
  (S.orders || []).forEach(o => { if (SEED_DEMO_RE.test(o.id)) o.demo = true; });
  (S.chats || []).forEach(c => { if (SEED_DEMO_RE.test(c.id)) c.demo = true; });
  (S.messages || []).forEach(m => { if (SEED_DEMO_RE.test(m.id) || SEED_DEMO_RE.test(m.chat_id || '')) m.demo = true; });
  (S.notifs || []).forEach(n => { if (SEED_DEMO_RE.test(n.id)) n.demo = true; });
  (S.ideas || []).forEach(i => { if (SEED_DEMO_RE.test(i.id)) i.demo = true; });
  (S.tickets || []).forEach(t => { if (SEED_DEMO_RE.test(t.id)) t.demo = true; });
  (S.kbCards || []).forEach(k => { if (SEED_DEMO_RE.test(k.id)) k.demo = true; });
  (S.projects || []).forEach(p => { if (SEED_DEMO_RE.test(p.id)) p.demo = true; });
  (S.folders || []).forEach(f => { if (SEED_DEMO_RE.test(f.id)) f.demo = true; });
  (S.featureUsage || []).forEach(f => { f.demo = true; });
  S.__demoMarked = true;
}

function migrateImportRulesSeed(){
  /* Обновить демонстрационные правила до актуальных (не трогает пользовательские) */
  if (S.__rulesSeedV2) return;
  const seedIds = ['r1','r2','r3','r4'];
  const had = (S.importRules||[]).filter(r=>seedIds.includes(r.id));
  if (had.length === 4 || had.length === 0 && !(S.importRules||[]).length){
    S.importRules = [
      { id:'r-d1', entity:'client', conditions:[{ field:'name', op:'not_empty' }], action_type:'manager', action_value:'u-top' },
      { id:'r-a1', entity:'client', conditions:[{ field:'comment', op:'contains', value:'Андрей' }], action_type:'manager', action_value:'u-manager' },
      { id:'r-p1', entity:'client', conditions:[{ field:'comment', op:'regex', value:'промокод|скидка|PROMO10' }], action_type:'discount', action_value:'' },
  
      ...((S.importRules||[]).filter(r=>!seedIds.includes(r.id) && !['r-d1','r-a1','r-p1'].includes(r.id)))
    ];
  }
  S.__rulesSeedV2 = true;
}
function migrateVioletDefault(){
  if (S.violetDefaultDone) return;
  S.users.forEach(u => { u.accent = 'violet'; });
  S.violetDefaultDone = true;
}
function migrateUiText(){
  if (!S.uiText || typeof S.uiText !== 'object') S.uiText = {};
}
function migrateKeys(){
  if (!S.keys || typeof S.keys !== 'object') S.keys = { ...DEFAULT_KEYS };
  else {
    // Конфликтные хоткеи заменяем на новые дефолты
    if (S.keys.theme === 'ctrl+shift+t') S.keys.theme = DEFAULT_KEYS.theme;
    if (S.keys.newOrder === 'ctrl+n' || S.keys.newOrder === 'ctrl+shift+enter') S.keys.newOrder = DEFAULT_KEYS.newOrder;
    if (S.keys.zen === 'ctrl+shift+f') S.keys.zen = DEFAULT_KEYS.zen;
    Object.keys(DEFAULT_KEYS).forEach(id => { if (!S.keys[id]) S.keys[id] = DEFAULT_KEYS[id]; });
  }
}
function migrateRules(){
  (S.importRules || []).forEach(r => {
    if (r.conditions) return;
    r.conditions = [{ field:'comment', op:'contains', value: r.trigger_text || '' }];
    delete r.trigger_text;
  });
}
let saveTimer = null;
/* Вид списка («таблица/карточки») храним у каждого профиля отдельно:
   ключ — id текущего пользователя, поэтому переключение профиля не меняет
   вид у остальных. Старые общие значения остаются запасным вариантом. */
function viewPref(key, def){
  if (!S.settings) S.settings = {};
  const uid = S.currentUserId || '';
  const own = (S.settings.viewPrefs && S.settings.viewPrefs[uid]) || {};
  if (own[key] != null) return own[key];
  if (S.settings[key] != null) return S.settings[key];
  return def;
}
function setViewPref(key, val){
  if (!S.settings) S.settings = {};
  S.settings.viewPrefs = S.settings.viewPrefs || {};
  const uid = S.currentUserId || '';
  S.settings.viewPrefs[uid] = S.settings.viewPrefs[uid] || {};
  S.settings.viewPrefs[uid][key] = val;
  saveState();
}

function saveState(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(()=>{
    try{ localStorage.setItem(LS_KEY, JSON.stringify(S)); }catch(e){}
    /* Плашки баланса живут вне рендера раздела: любое изменение состояния
       (штраф, начисление, выплата) обновляет цифру без перерисовки оболочки. */
    try{ window.refreshSideBalance && window.refreshSideBalance(); }catch(e){}
  }, 120);
}

/* ---------- Миграция, перенос и бекапы ---------- */
function stateSummary(st){
  st = st || S || {};
  const users = Array.isArray(st.users) ? st.users : [];
  const orders = Array.isArray(st.orders) ? st.orders : [];
  const services = Object.values(st.calcServices || {}).reduce((a, l) => a + (Array.isArray(l) ? l.length : 0), 0);
  return {
    users: users.length,
    clients: users.filter(u => u.role === 'client').length,
    executors: users.filter(u => u.role === 'executor').length,
    staff: users.filter(u => isStaff(u.role)).length,
    orders: orders.length,
    teams: (st.teams || []).length,
    niches: (st.niches || []).length,
    services
  };
}

/* Пакет переноса: всё состояние или только профили и настройки.
   Версия схемы указана явно, чтобы принять пакет из другой версии. */
function portableSnapshot(scope = 'full'){
  const full = JSON.parse(JSON.stringify(S));
  delete full.backups;
  const profileKeys = ['users','teams','niches','specializations','calcServices','calcSettings','settings','importRules','product'];
  const payload = scope === 'profiles'
    ? profileKeys.reduce((a, k) => { if (full[k] !== undefined) a[k] = full[k]; return a; }, {})
    : full;
  return {
    format: 'audiowizard-migration',
    formatVersion: 1,
    schema: SCHEMA_VERSION,
    scope: scope === 'profiles' ? 'profiles' : 'full',
    exported_at: new Date().toISOString(),
    app: { name: 'Audiowizard Workspace', product: 'MultiTool' },
    version: (S.product || {}).version || '',
    build: (S.product || {}).build || 0,
    summary: stateSummary(payload),
    payload
  };
}

function validatePortable(obj){
  const errors = [], warnings = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['Файл не содержит JSON-объект состояния'], warnings, payload: null };
  }
  const wrapped = obj.format === 'audiowizard-migration';
  const payload = wrapped ? obj.payload : obj;
  if (!payload || typeof payload !== 'object') errors.push('В пакете нет блока payload');
  if (payload && !Array.isArray(payload.users)) errors.push('В пакете нет массива профилей users');
  if (payload && payload.settings != null && typeof payload.settings !== 'object') errors.push('Блок settings повреждён');
  const schema = Number(wrapped ? obj.schema : payload && payload._v) || 1;
  if (schema > SCHEMA_VERSION) warnings.push('Пакет собран в более новой версии (схема ' + schema + ' > ' + SCHEMA_VERSION + '): неизвестные поля сохраним, но новые возможности могут не отобразиться.');
  if (!wrapped && !errors.length) warnings.push('Это «сырой» файл состояния без упаковки. Импорт продолжится, но лучше использовать пакет миграции.');
  return { ok: !errors.length, errors, warnings, payload, schema, wrapped, scope: wrapped ? (obj.scope || 'full') : 'full', meta: wrapped ? obj : null };
}

/* Прогон схемных миграций на импортируемых данных без изменения текущего S. */
function preparePortable(payload){
  const saved = S;
  try {
    S = JSON.parse(JSON.stringify(payload || {}));
    if (!Array.isArray(S.users)) S.users = [];
    migrateSchema();
    return S;
  } finally { S = saved; }
}

function diffProfiles(payload){
  const imported = Array.isArray(payload && payload.users) ? payload.users : [];
  const add = [], update = [];
  imported.forEach(u => {
    if (!u) return;
    const cur = S.users.find(x => x.id === u.id) || S.users.find(x => u.login && x.login === u.login) || S.users.find(x => u.email && x.email && x.email === u.email);
    if (cur) update.push({ from: cur.full_name, to: u.full_name || cur.full_name, id: cur.id });
    else add.push({ name: u.full_name || u.login || u.id, role: u.role || '' });
  });
  return { add, update, imported: imported.length, teams: ((payload || {}).teams || []).length };
}

function deepMergeState(base, patch){
  if (Array.isArray(patch)) return JSON.parse(JSON.stringify(patch));
  if (!patch || typeof patch !== 'object') return patch === undefined ? base : patch;
  const out = (base && typeof base === 'object' && !Array.isArray(base)) ? base : {};
  Object.keys(patch).forEach(k => { out[k] = deepMergeState(out[k], patch[k]); });
  return out;
}

function mergeProfiles(payload){
  const p = payload || {};
  (Array.isArray(p.users) ? p.users : []).forEach(u => {
    if (!u || !u.id) return;
    const cur = S.users.find(x => x.id === u.id) || S.users.find(x => u.login && x.login === u.login) || S.users.find(x => u.email && x.email && x.email === u.email);
    if (cur) Object.assign(cur, u, { id: cur.id });
    else S.users.push(JSON.parse(JSON.stringify(u)));
  });
  if (Array.isArray(p.teams)) {
    S.teams = S.teams || [];
    p.teams.forEach(t => {
      if (!t || !t.id) return;
      const cur = S.teams.find(x => x.id === t.id);
      if (cur) Object.assign(cur, t);
      else S.teams.push(JSON.parse(JSON.stringify(t)));
    });
  }
  ['niches','specializations','calcServices','calcSettings','importRules'].forEach(k => {
    if (p[k] !== undefined) S[k] = deepMergeState(S[k], p[k]);
  });
  if (p.settings) S.settings = deepMergeState(S.settings || {}, p.settings);
  if (p.product) S.product = deepMergeState(S.product || {}, p.product);
  migrateSchema();
  return stateSummary(S);
}

function backupPayloadKey(id){ return BACKUP_PREFIX + id; }
function createBackup(type = 'manual', name = ''){
  const id = 'bk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const copy = JSON.parse(JSON.stringify(S));
  delete copy.backups;
  const raw = JSON.stringify({ format: 'audiowizard-backup', formatVersion: 1, schema: SCHEMA_VERSION, created_at: Date.now(), payload: copy });
  try { localStorage.setItem(backupPayloadKey(id), raw); }
  catch(e){ return { error: 'Недостаточно места в браузере для нового бекапа' }; }
  const meta = {
    id,
    name: name || ('aw-backup-' + new Date().toISOString().slice(0,16).replace(/[T:]/g,'-') + '.json'),
    type, t: Date.now(), schema: SCHEMA_VERSION, size: raw.length,
    summary: stateSummary(copy)
  };
  S.backups = S.backups || [];
  S.backups.unshift(meta);
  return meta;
}
function readBackup(id){
  try {
    const raw = localStorage.getItem(backupPayloadKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch(e){ return null; }
}
function restoreBackup(id){
  const pack = readBackup(id);
  if (!pack || !pack.payload) return { error: 'Файл бекапа не найден или повреждён' };
  const prepared = preparePortable(pack.payload);
  const metas = S.backups;
  prepared.backups = metas;
  S = prepared;
  migrateSchema();
  saveState();
  return { ok: true, summary: stateSummary(S) };
}

/* ---------- Хелперы над состоянием ---------- */
/* Глобальное правило: строка, состоящая только из дефисов/тире (—, –, -, −),
   считается пустым значением — и при импорте, и при вводе. */
const DASH_ONLY_RE = /^[\s\-—–−_]+$/;
function cleanValue(v){
  if (v == null) return '';
  const s = String(v).trim();
  return DASH_ONLY_RE.test(s) ? '' : s;
}
function cleanRecord(obj){
  if (!obj || typeof obj !== 'object') return obj;
  Object.keys(obj).forEach(k => { if (typeof obj[k] === 'string') obj[k] = cleanValue(obj[k]); });
  return obj;
}
const userById = id => S.users.find(u=>u.id===id);
const clientById = id => S.users.find(u=>u.id===id && u.role==='client');
const clientsOf = o => ((o.client_ids && o.client_ids.length ? o.client_ids : [o.client_id]).filter(Boolean)).map(clientById).filter(Boolean);
const me = () => userById(S.currentUserId);
const isStaff = r => ['admin','top_manager','manager'].includes(r);
/* Прод-режим: при отключённом демо демо-записи скрываются во всех разделах (данные не удаляются) */
const isProd = () => !!(S.settings && S.settings.demoEnabled === false);
const noDemo = arr => isProd() ? arr.filter(x => !x.demo) : arr;
const isManagerLike = r => ['admin','top_manager','manager'].includes(r);

const ordersFor = user => {
  if (!user) return [];
  if (isStaff(user.role)) return noDemo(S.orders);
  if (user.role==='executor'){
    const hasOpenFile = o => (o.files || []).some(f => !Object.entries(f.volumes || {}).some(([uid,v]) => +v > 0) && (Number(f.volume) > 0 || Number(f.duration) > 0));
    return noDemo(S.orders.filter(o => (o.executors||[]).some(e=>e.uid===user.id) || ((o.status==='waiting' || o.pool) && (!(o.executors||[]).length || hasOpenFile(o)))));
  }
  if (user.role==='client') return noDemo(S.orders.filter(o => o.client_ids && o.client_ids.length ? o.client_ids.includes(user.id) : o.client_id===user.id));
  return [];
};
const nichesById = {}; S && S.niches && S.niches.forEach(n=>nichesById[n.id]=n);
function nicheName(id){ const n = (S.niches||[]).find(n=>n.id===id); return n ? n.name : '—'; }

function executorMetrics(u){
  const mine = S.orders.filter(o=>o.executors.some(e=>e.uid===u.id) && o.status!=='archived');
  const done = mine.filter(o=>o.status==='done');
  const rev = mine.filter(o=>o.status==='revision');
  const overdue = mine.filter(o=>o.deadline && o.deadline < Date.now() && !['done','archived'].includes(o.status));
  const help = 2; // демо-метрика
  const total = mine.length || 1;
  const sum = mine.reduce((a,o)=>a+o.total,0); // сумма заказов исполнителя
  return { orders:mine.length, done:done.length, revision:rev.length, overdue:overdue.length, help,
    success: Math.round((done.length/total)*100), sum };
}
function clientMetrics(u){
  const mine = S.orders.filter(o=>o.client_id===u.id && o.status!=='archived');
  const sum = mine.reduce((a,o)=>a+o.total,0);
  return { orders:mine.length, sum };
}
function chatForUser(u){
  const removed = (u && u.ext && Array.isArray(u.ext.chatRemoved)) ? u.ext.chatRemoved : [];
  return noDemo(S.chats.filter(c=>{
    if (removed.includes(c.id) && !isSystemChat(c)) return false;
    if (c.type === 'direct') return !!(c.member_ids || []).includes(u.id);
    if (isStaff(u.role)) return true;
    if (u.role==='executor') return ['corporate','order','group'].includes(c.type);
    if (u.role==='client') return ['corporate','company','order'].includes(c.type);
    return false;
  }));
}
/* Пустое ЛС удаляется при выходе из чата (как в ТГ): если в личном
   сообщении нет ни одного сообщения, чат не имеет смысла оставаться
   в списке. «Избранное» (ЛС с собой) не трогаем. */
function pruneEmptyDirects(){
  const u = me && me();
  if (!u) return 0;
  const emptyIds = [];
  S.chats.forEach(c=>{
    if (c.type !== 'direct' || c.isSelf) return;
    if (!(c.member_ids||[]).includes(u.id)) return;
    const hasMsg = (S.messages||[]).some(m=>m.chat_id===c.id && !(m.type==='system'));
    if (!hasMsg) emptyIds.push(c.id);
  });
  if (!emptyIds.length) return 0;
  S.chats = S.chats.filter(c=>!emptyIds.includes(c.id));
  return emptyIds.length;
}
/* ---------- Карма: полуавтоматический рейтинг лояльности ----------
   База 50 баллов + автоматические начисления за реальную работу
   (выполненные заказы +, проблемы/доработки −, полученные реакции +)
   + ручные корректировки staff с причиной. Диапазон 0..100.
   Бонусы за карму — в будущем; сейчас только рейтинг и история. */
const KARMA_LEVELS = [
  { min:85, key:'excellent', label:'Отличная', cls:'c-green' },
  { min:60, key:'good',      label:'Хорошая',  cls:'c-blue' },
  { min:30, key:'normal',    label:'Обычная',  cls:'c-gray' },
  { min:0,  key:'low',       label:'Низкая',   cls:'c-red' }
];
function karmaLevel(score){
  return KARMA_LEVELS.find(l => score >= l.min) || KARMA_LEVELS[KARMA_LEVELS.length-1];
}
function calcKarma(u){
  if (!u) return { score:50, ...karmaLevel(50), parts:{} };
  const orders = (S.orders || []).filter(o=>{
    if (u.role === 'executor') return (o.executors || []).some(e=>e.uid === u.id);
    if (u.role === 'client') return o.client_id === u.id;
    return false;
  });
  const done = orders.filter(o=>o.status === 'done').length;
  const problems = orders.filter(o=>o.status === 'problem').length;
  const revisions = orders.filter(o=>o.status === 'revision').length;
  /* Реакции, которые пользователь получал на свои сообщения */
  let reactions = 0;
  (S.messages || []).forEach(m=>{
    if (m.user_id !== u.id || !m.reactions) return;
    Object.values(m.reactions).forEach(us=>{ if (Array.isArray(us) && us.length) reactions += us.length; });
  });
  const adjList = u.karmaAdj || [];
  const adj = adjList.reduce((a, x) => a + (Number(x.delta) || 0), 0);
  let score = 50;
  score += Math.min(20, done * (u.role === 'executor' ? 2 : 1));
  score -= problems * 3;
  score -= revisions * 1;
  score += Math.min(8, Math.round(reactions / 3));
  score += adj;
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, ...karmaLevel(score), parts:{ done, problems, revisions, reactions, adj } };
}
/* Ручная корректировка (staff): сохраняет историю с причиной */
function karmaAdjust(userId, delta, reason){
  const u = userById(userId);
  if (!u) return null;
  u.karmaAdj = u.karmaAdj || [];
  u.karmaAdj.unshift({ delta:Number(delta)||0, reason:String(reason||'Корректировка'), at:Date.now(), by:(me()||{}).id || null });
  saveState();
  return calcKarma(u);
}


/* Архив чатов (как в ТГ): скрытые из основного списка, список хранится у пользователя */
function archiveIds(u){
  return (u && u.ext && Array.isArray(u.ext.chatArchive)) ? u.ext.chatArchive : [];
}
function isArchived(c, u){
  return archiveIds(u).includes(c.id);
}
function setArchived(c, u, val){
  if (!u || !c) return;
  u.ext = u.ext || {};
  const arr = archiveIds(u);
  const i = arr.indexOf(c.id);
  if (val && i < 0) arr.push(c.id);
  if (!val && i >= 0) arr.splice(i, 1);
  u.ext.chatArchive = arr;
  saveState();
}
/* Системные чаты (по умолчанию) нельзя удалять и скрывать */
function isSystemChat(c){
  return !!(c && (c.system || c.type === 'corporate'));
}

/* Раздел помечен как Beta (управляется админом в настройках) */
function isBetaRoute(route){
  const list = (S.settings && S.settings.betaRoutes) || [];
  return Array.isArray(list) && list.includes(route);
}

/* ---------- Реферальная программа ----------
   У каждого пользователя — постоянный личный код и ссылка. Приглашённый
   привязывается к рефереру (referredBy). За его заказы рефереру начисляется
   процент (настраивается), возможен фикс-бонус за первый заказ и карма. */
function refConfig(){
  S.settings = S.settings || {};
  S.settings.referral = Object.assign({ enabled:true, percent:2, fixedBonus:0, karmaPerRef:2, role:'client' }, S.settings.referral || {});
  return S.settings.referral;
}
/* Постоянный личный код: генерируется один раз и сохраняется */
function refCode(u){
  if (!u) return '';
  if (!u.refCode){
    u.refCode = (String(u.username || 'ref').replace(/[^a-z0-9]/gi,'').slice(0,8) || 'ref').toLowerCase()
      + '-' + Math.random().toString(36).slice(2,6);
    try { saveState(); } catch(e){}
  }
  return u.refCode;
}
function refLink(u){
  if (!u) return '';
  const base = location.origin + location.pathname;
  return base + '#/join?ref=' + encodeURIComponent(refCode(u));
}
function userByRefCode(code){
  if (!code) return null;
  const c = String(code).toLowerCase();
  return (S.users || []).find(x => (x.refCode||'').toLowerCase() === c) || null;
}
/* Привязать нового пользователя к рефереру */
function addReferral(newUserId, referrerId, via){
  const nu = userById(newUserId), ref = userById(referrerId);
  if (!nu || !ref || nu.id === ref.id) return null;
  if (nu.referredBy) return null; /* уже привязан */
  nu.referredBy = ref.id;
  S.referrals = S.referrals || [];
  S.referrals.unshift({ id:uid(), userId:nu.id, referrerId:ref.id, via:via||'link', at:Date.now() });
  const cfg = refConfig();
  if (cfg.karmaPerRef){
    try { karmaAdjust(ref.id, cfg.karmaPerRef, 'Приглашён новый пользователь'); } catch(e){}
  }
  saveState();
  return nu;
}
/* Начисление за выполненный заказ приглашённого */
function accrueReferral(order){
  if (!order || order.status !== 'done') return null;
  const cfg = refConfig();
  if (!cfg.enabled) return null;
  /* Платим тому, кто привёл заказчика заказа */
  const buyer = userById(order.client_id);
  const referrer = buyer && buyer.referredBy ? userById(buyer.referredBy) : null;
  if (!referrer) return null;
  S.referralAccruals = S.referralAccruals || [];
  /* Один заказ — одно начисление */
  if (S.referralAccruals.some(a => a.orderId === order.id)) return null;
  const firstOrder = !(S.referralAccruals.some(a => a.userId === buyer.id));
  const base = Number(order.total) || 0;
  const percent = Number(cfg.percent) || 0;
  let amount = Math.round(base * percent / 100);
  if (firstOrder && Number(cfg.fixedBonus)) amount += Number(cfg.fixedBonus);
  if (amount <= 0) return null;
  const rec = { id:uid(), referrerId:referrer.id, userId:buyer.id, orderId:order.id,
    base, percent, amount, first:firstOrder, at:Date.now() };
  S.referralAccruals.unshift(rec);
  S.referralAccruals = S.referralAccruals.slice(0, 500);
  referrer.refEarned = (Number(referrer.refEarned) || 0) + amount;
  saveState();
  return rec;
}
/* Статистика реферера */
function referralStats(userId){
  const invited = (S.referrals || []).filter(r => r.referrerId === userId);
  const ids = invited.map(r => r.userId);
  const accruals = (S.referralAccruals || []).filter(a => a.referrerId === userId);
  const earned = accruals.reduce((s, a) => s + (Number(a.amount)||0), 0);
  const active = ids.filter(id => {
    const u2 = userById(id); if (!u2) return false;
    return u2.is_online || (S.orders||[]).some(o => o.client_id === id || (o.executors||[]).some(e=>e.uid===id));
  });
  return { invited, ids, accruals, earned, activeCount: active.length, total: ids.length };
}

/* ---------- Приглашения ---------- */
const INVITE_ROLES = ['executor','client']; /* базовые роли по ссылке: staff и исполнители */
const INVITE_ROLES_ALL = ['top_manager','manager','executor','client']; /* полный набор для админа */
/* Кто какую роль вправе раздавать приглашением */
function canInviteRole(actorRole, targetRole){
  if (!actorRole || !targetRole) return false;
  if (actorRole === 'admin') return INVITE_ROLES_ALL.includes(targetRole);
  if (isStaff(actorRole)) return INVITE_ROLES.includes(targetRole);
  if (actorRole === 'executor') return targetRole === 'client';
  return false;
}
/* Менять роли (повышать привилегии) может ТОЛЬКО админ */
function canChangeRoles(actorRole){ return actorRole === 'admin'; }
function inviteToken(){
  /* Криптостойкий токен: длинная случайная строка, не угадывается */
  const bytes = (typeof crypto!=='undefined' && crypto.getRandomValues)
    ? crypto.getRandomValues(new Uint8Array(18))
    : Array.from({length:18},()=>Math.floor(Math.random()*256));
  return Array.from(bytes).map(b=>b.toString(36).padStart(2,'0')).join('');
}
/* Статус приглашения: active / used / expired / revoked */
function inviteStatus(inv){
  if (!inv) return 'revoked';
  if (inv.revoked) return 'revoked';
  if (inv.limit && inv.used != null && inv.used >= inv.limit) return 'used';
  if (inv.expiresAt && Date.now() > inv.expiresAt) return 'expired';
  return 'active';
}
function inviteValid(inv){
  return !!inv && inviteStatus(inv) === 'active';
}
function inviteLink(inv){
  const base = location.origin + location.pathname;
  return base + '#/join?token=' + inv.token;
}
function inviteById(token){
  return (S.invites||[]).find(i=>i.token===token);
}
/* Учесть использование приглашения (по токену). Возвращает true, если можно использовать. */
function consumeInvite(token, newUserId){
  const inv = inviteById(token);
  if (!inviteValid(inv)) return false;
  inv.used = (inv.used||0) + 1;
  inv.usedBy = inv.usedBy || [];
  inv.usedBy.push({ userId:newUserId, at:Date.now() });
  saveState();
  return true;
}

function unreadCount(chat, uidv){
  const lastRead = (chat.unread||{})[uidv];
  if (lastRead === undefined) return 0;
  return S.messages.filter(m=>m.chat_id===chat.id && m.created_at>lastRead && m.user_id!==uidv).length;
}
/* Отображение непрочитанного для пользователя:
   - если после отметки есть ЧУЖИЕ сообщения — число (счётчик);
   - если просрочены только СВОИ (чат помечен непрочитанным вручную) — просто точка.
   Возвращает { count } или { dot:true }. */
function chatUnreadUI(chat, uidv){
  const lastRead = (chat.unread||{})[uidv];
  if (lastRead === undefined) return { count: 0 };
  const unread = S.messages.filter(m=>m.chat_id===chat.id && m.created_at>lastRead);
  const otherN = unread.filter(m=>m.user_id!==uidv && m.type!=='system').length;
  /* Упомянут: в непрочитанном есть сообщение, где я в mentions (включая ответ на моё).
     replyToMe — пинг именно ответом на моё сообщение (для подсказки в списке). */
  let mentioned = false, replyToMe = false;
  unread.some(m=>{
    if (m.user_id === uidv) return false;
    if (m.reply_to){
      const s = S.messages.find(x=>x.id===m.reply_to);
      if (s && s.user_id === uidv){ mentioned = true; replyToMe = true; return true; }
    }
    if ((m.mentions||[]).includes(uidv)){ mentioned = true; return true; }
    return false;
  });
  if (otherN > 0) return { count: otherN, mentioned, replyToMe };
  const anyN = unread.length;
  if (anyN > 0) return { dot:true, mentioned, replyToMe };
  return { count: 0, mentioned: false, replyToMe: false };
}

/* Audit + ops queue */
function logAudit(action, entity){
  S.audit.unshift({ id:uid(), user:me()?me().full_name:'Система', action, entity:entity||'—', ip:rndIp(), t:Date.now() });
  S.audit = S.audit.slice(0,200);
  saveState();
}
/* Draft autosave (IndexedDB) */
const DraftsDB = (()=>{
  let dbp = null;
  function open(){
    if (dbp) return dbp;
    dbp = new Promise((res)=>{
      const rq = indexedDB.open('aw-workspace', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('drafts');
      rq.onsuccess = () => { dbp = rq.result; res(dbp); };
      rq.onerror = () => res(null);
    });
    return dbp;
  }
  return {
    async put(key, val){ const db = await open(); if(!db) return; return new Promise(r=>{ const tx=db.transaction('drafts','readwrite'); tx.objectStore('drafts').put({val,t:Date.now()}, key); tx.oncomplete=r; }); },
    async get(key){ const db = await open(); if(!db) return null; return new Promise(r=>{ const tx=db.transaction('drafts','readonly'); const rq=tx.objectStore('drafts').get(key); rq.onsuccess=()=>r(rq.result||null); rq.onerror=()=>r(null); }); },
    async del(key){ const db = await open(); if(!db) return; return new Promise(r=>{ const tx=db.transaction('drafts','readwrite'); tx.objectStore('drafts').delete(key); tx.oncomplete=r; }); }
  };
})();

/* XSS-безопасный текст → HTML с \n */
const nl2br = s => esc(s).replace(/\n/g,'<br>');

/* Портативная миграция: используется админ-разделом «Данные и бекапы»
   и доступна из консоли/других версий приложения. */
window.Migrate = {
  schemaVersion: SCHEMA_VERSION,
  summary: stateSummary,
  snapshot: portableSnapshot,
  validate: validatePortable,
  prepare: preparePortable,
  diff: diffProfiles,
  merge: mergeProfiles,
  replace(payload){
    const prepared = preparePortable(payload);
    const metas = S.backups;
    prepared.backups = metas;
    S = prepared;
    migrateSchema();
    saveState();
    return stateSummary(S);
  },
  createBackup,
  readBackup,
  restoreBackup,
  backupKey: backupPayloadKey
};

/* ---------- Согласование импорта/экспорта ----------
   Любая выгрузка или загрузка данных не-админом сначала становится
   заявкой. После одобрения сотрудник повторяет действие один раз. */
function dataRequestsList(){
  if (!S.settings) S.settings = {};
  if (!Array.isArray(S.settings.dataRequests)) S.settings.dataRequests = [];
  return S.settings.dataRequests;
}
function dataRequestGate({ kind, entity, title, details } = {}){
  const u = (typeof me === 'function') ? me() : null;
  if (!u || u.role === 'admin') return true;
  const list = dataRequestsList();
  const approved = list.find(r => r.status === 'approved' && r.author === u.id && r.kind === kind && r.entity === entity);
  if (approved){
    approved.status = 'used';
    approved.used_at = Date.now();
    saveState();
    return true;
  }
  const pending = list.find(r => r.status === 'pending' && r.author === u.id && r.kind === kind && r.entity === entity);
  if (pending){
    if (typeof toast === 'function') toast('Этот запрос уже на согласовании у администратора', 'info');
    return false;
  }
  const req = { id:'dr' + Date.now() + Math.floor(Math.random()*1000), kind, entity, title, details, author:u.id, at:Date.now(), status:'pending' };
  list.unshift(req);
  S.notifs = S.notifs || [];
  const authorName = (userById(u.id) || {}).full_name || u.full_name || 'Сотрудник';
  (S.users || []).filter(x => x.role === 'admin').forEach(a => {
    S.notifs.unshift({ id:'n' + Date.now() + Math.floor(Math.random()*1000), icon:'i-file',
      title:'Согласование: ' + title, text: authorName + ': ' + details, t:Date.now(), read:{} });
  });
  if (typeof logAudit === 'function') logAudit('Запрос на согласование: ' + title, 'Согласование');
  saveState();
  if (typeof toast === 'function') toast('Отправлено администратору на согласование', 'ok');
  return false;
}

/* Копирование без падения в консоль, если браузер не дал clipboard API. */
function copyPlainText(text){
  const value = String(text == null ? '' : text);
  const fallback = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch(e){}
  };
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(value).catch(fallback);
  } else {
    fallback();
  }
}
