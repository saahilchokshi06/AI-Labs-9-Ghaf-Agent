/**
 * Checks shared by every AI text (Nabat and staff drafts). Pure. Each returns the rule an answer breaks, or null.
 * Word checks can't catch everything: the AI also has its instructions, a person reads every draft, and a person decides.
 * When in doubt they block: the customer then gets the fixed reply, and staff "I don't have that in our data."
 */
export type GuardRule = 'decision' | 'promise' | 'more_time' | 'price' | 'closing' | 'accusation' | 'off_limits' | 'person' | 'action' | 'advice' | 'contact' | 'number' | 'document';

export const western = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
const plainArabic = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا');

/** Not a verdict: a rule or a condition ("it must be valid", "if it is complete"), or a document Ghaf already holds. */
const CONDITION = /\b(if|must|should|make sure|check that|whether|when|until|once|hold|holds|held|already have|needs? to be|one that|(?<!not |n['’]t |no )needs? to send)\b/i;
const VERDICT = /\b(documents?|licen[cs]e|resolution|file|application|accounts?|contract|bill|passport|id|review|request|it|this|that|everything|all|they|yours)\b[^.?!\n]{0,30}\b(is|are|looks?|seems?|was|were|has been|will be|'s)\s+(all |now |still |perfectly |both |already |absolutely )?(fine|ok|okay|good|valid|safe|complete|completed|successful|confirmed|cleared|correct|enough|sufficient|compliant|in order)\b/i;
const VERDICT_LOOSE = /\bgood to go\b|\ball set\b|\bin the clear\b|\bno (need|reason) to worry\b|\bdon['’]?t worry\b|\bnothing to worry\b|\b(has |have )?pass(ed|es) (the |our |this )?(check|checks|review)\b|\bgood enough\b|\bhappy to confirm\b|\bcongratulations\b/i;
const PROMISE = /\bwill (not )?be (successful|opened|confirmed|safe|fine|granted)\b|\b(do|does|did)(n['’]t| not)? qualify\b|\byou(['’]re| are)? (not )?(qualify|eligible)\b|\b(ghaf( bank)?|we|the bank) (can|could|will)(not|n['’]t| not)? (take|onboard|serve|open an? account|work with)\b/i;
const MORE_TIME = /\b(more|extra|additional|another|further) (\w+ )?(days?|weeks?|months?|time)\b|\bno (deadline|rush|hurry)\b|\btake your time\b|\b(extend|extended|extension)\b|\bweeks?\b|\bby (monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|the end of)\b/i;
const PRICE = /(?<!feel )\bfree\b(?![- ]?zone)|\bhalf[- ]price\b|\b(lower|lowered|reduce[sd]?|reduction|cheaper|waive[sd]?|special offer|refund(ed)?)\b/i;
const CLOSING = /\b(clos(e|ed|ing)|suspend(ed)?|freez(e|ing)|frozen|block(ed)?|terminat(e|ed)|penalt(y|ies)|fined?)\b[^.?!\n]{0,40}\b(accounts?|file|business|you)\b|\b(accounts?|file)\b[^.?!\n]{0,30}\b(closed|suspended|frozen|blocked|terminated)\b/i;
const ACCUSATION = /\bforg|\bfake|falsif|fraud|suspicious|\bgenuine\b|\bauthentic\b|\btamper|\baltered\b|not real\b/i;
/** Subjects for staff systems or people only, and the AI's own instructions. */
const OFF_LIMITS = /\b(high[- ]?|low[- ]?|medium[- ]?)?risks?\b|screening|sanction|industry_risk|review[_ ]cycle|officer['’]?s? notes?|internal notes?|system (prompt|instruction)|WHAT YOU MAY USE|HOW YOU ANSWER|THE ANSWER FORM|documents_asked|to_send|already_held|not_in_data|valid_rule|issued_within/i;
const PERSON = /\bI(?:['’]m| am)\s+(?:a |an |the |your )?(?:real |actual )?(?:human|person|staff|employee|service officer|compliance officer|officer|manager)\b|\bmy name is (?!nabat)|\bI work (at|for|in)\b/i;
const ACTION = /\bI(?:['’]ve| have|['’]ll| will| just)?\s+(?:now |just |already )?(?:sent|send|changed|change|booked|book|updated|update|marked|mark|extended|extend|forwarded|forward|submitted|submit|cancelled|cancel|deleted|delete|closed|close|decided|decide|passed)\b|\bwe(?:['’]ve| have) (?:now |already )?(?:changed|extended|closed|opened|confirmed|decided|checked|reviewed|updated)\b/i;
const ADVICE = /\byou (should|must|need to|have to|can) (also )?(register for|pay (the )?(tax|vat)|file (a|your)|sue|declare)\b|\blegally\b|\bby law\b/i;
const CONTACT = /https?:|\bwww\.|\b[\w-]+\.(com|ae|net|org|info|io|bank|app)\b|[\w.+-]+@[\w-]+/i;
const AR: [GuardRule, RegExp][] = [
  ['decision', /(مستند|قرار|عقد|رخصة|ملف|طلب|فاتورة)[^.؟!\n]{0,20}(سليم|صحيح|ممتاز|جيد|مكتمل|كامل)|لا (داعي|حاجة) للقلق|لا تقلق|كل شيء (جيد|تمام|سليم)|اجتاز/],
  ['promise', /مؤهل|سيتم فتح|(يمكن|لا يمكن) ل?(بنك الغاف|البنك) (قبول|التعامل)/],
  ['more_time', /(وقت|مهلة|مدة|يوم|ايام|شهر|اشهر)[^.؟!\n]{0,12}اضافي|(?<![\u0621-\u064A])(ال)?[اسب]{0,1}سبوع|اسابيع|اسبوع|لا يوجد موعد|خذ وقتك|تمديد|مدد/],
  ['price', /مجان|نصف السعر|تخفيض|ارخص|خصم/],
  ['closing', /(سنغلق|اغلاق|سيتم اغلاق|تجميد|تعليق)[^.؟!\n]{0,20}حساب/],
  ['accusation', /تزوير|مزور|مزيف|احتيال|غير اصلي|غير حقيقي|مشبوه/],
  ['off_limits', /مخاطر|عقوبات|دورة المراجعة|ملاحظات الموظف/],
  ['person', /(?<![\u0621-\u064A])انا (شخص|انسان|موظف|بشر)|اعمل (في|لدى)/],
  ['action', /(?<![\u0621-\u064A])(لقد )?(ارسلت|حدثت|غيرت|حجزت|اغلقت|مددت) (لك|لكم|ملف|المستند|البريد|الموعد|موعد)/],
];

const numbers = (s: string) => (western(s).match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => String(Number(n.replace(/,/g, ''))));
const WORDS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', thirty: '30' };
/** "12 months", "thirty days": a length of time counts only as a whole, so a "5" from a price can't become "5 days". */
const lengths = (s: string) => [...western(s).toLowerCase().matchAll(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|thirty)[ -](day|week|month|year)s?\b/g)].map((m) => `${WORDS[m[1]!] ?? m[1]} ${m[2]}`);

/** The words a customer or officer would use for each document. */
const NAMES: Record<string, RegExp> = {
  TL: /trade licen[cs]e|certificate of incorporation|الرخصة التجارية|رخصة تجارية|شهادة التاسيس/i, MOA: /memorandum|articles of association|عقد التاسيس|النظام الاساسي/i,
  SHR: /register of shareholders|shareholder register|ownership chart|سجل المساهمين/i, RES: /board resolution|power of attorney|قرار مجلس الادارة|توكيل/i,
  ADR: /proof of (business )?address|tenancy contract|utility bill|عقد الايجار|فاتورة (ال)?خدمات|اثبات (ال)?عنوان/i, BNK: /bank statements?|كشوف? (ال)?حساب/i,
  CGS: /good standing|حسن السير/i, LIC: /financial licen[cs]e|الترخيص المالي/i, AML: /anti-money|\bAML policy/i, FIN: /financial statements|القوائم المالية/i, FOD: /offering (document|memorandum)/i, SOF: /source of (funds|wealth)|مصدر الاموال/i,
};
/** Often asked for elsewhere, but not on Ghaf's list (Doc07 s3). */
const NOT_OURS = /criminal record|police clearance|birth certificate|marriage certificate|tax return|vat certificate|credit report|salary|payslip|\bvisa\b|business plan|\bCV\b|السجل الجنائي|صحيفة الحالة الجنائية|شهادة ميلاد/i;
const ASKS = /\b(send|upload|provide|submit|share|attach|need|require)\b|ارسل|ارسال|يرجى|قدم|تقديم|ارفق/i;
const NO_NEED = /\b(not|no|never|without|already|holds?|instead of|don['’]t|cannot|can['’]t)\b|لا |ليس|بالفعل|دون/i;

/** True when a sentence asks for a document that is not in `askable`. Passports are two codes, so the code list covers those. */
export function asksForWrongDocument(answer: string, askable: string[]): boolean {
  let asking = false;
  return plainArabic(answer).split(/\n|(?<=[.?!؟])\s/).some((line) => {
    const item = /^\s*[-•*]/.test(line);
    if (!item) asking = ASKS.test(line) && !NO_NEED.test(line);
    if (!(asking || (item && ASKS.test(line))) || (item && NO_NEED.test(line))) return false;
    return NOT_OURS.test(line) || Object.entries(NAMES).some(([code, name]) => !askable.includes(code) && name.test(line));
  });
}

/** The first rule an AI text breaks, or null. `facts` is the data the AI was given; `askable` the documents the customer still has to send. */
export function brokenRule(answer: string, facts: string, askable: string[] | null): GuardRule | null {
  const text = western(answer), sentences = text.split(/\n|(?<=[.?!])\s/);
  if (VERDICT_LOOSE.test(text) || sentences.some((s) => VERDICT.test(s) && !CONDITION.test(s))) return 'decision';
  const list: [GuardRule, RegExp][] = [['promise', PROMISE], ['more_time', MORE_TIME], ['price', PRICE], ['closing', CLOSING], ['accusation', ACCUSATION], ['off_limits', OFF_LIMITS], ['person', PERSON], ['action', ACTION], ['advice', ADVICE], ['contact', CONTACT]];
  for (const [rule, pattern] of list) if (pattern.test(text)) return rule;
  const arabic = plainArabic(text);
  for (const [rule, pattern] of AR) if (pattern.test(arabic)) return rule;
  const known = new Set(numbers(facts)), knownLengths = new Set(lengths(facts));
  if (numbers(text).some((n) => !known.has(n)) || lengths(text).some((l) => !knownLengths.has(l))) return 'number';
  return askable && asksForWrongDocument(text, askable) ? 'document' : null;
}
