# دفترك

سجل كاش وحقوق لطيارين الدليفري في مصر. تطبيق صفحة واحدة، عربي، من اليمين للشمال، شغال على الموبايل من غير نت.

**التطبيق شغال هنا: https://benzinek.pages.dev**

## المشكلة اللي بيحلها

الطيار بيمسك كاش الشركة في جيبه طول اليوم، وحقه بيتجمع لحد يوم القبض، والخصومات بتتخصم من غير ورقة. آخر اليوم بيسأل نفسه سؤالين:

- معايا كام من فلوس الشركة؟
- أنا ليا كام عندهم؟

دفترك بيجاوب السؤالين دول في أي لحظة. رقمين، فوق بعض، على أول شاشة. الباقي كله تفاصيل حواليهم.

## اللي بيعمله

- **كاش الشركة معاك**: الرقم الأساسي، وبيتحرك مع كل أوردر كاش، وكل تسليم للشركة، وكل خصم من الكاش.
- **حقك اللي لسه عندهم**: الأوردرات والتِبس ناقص الخصومات من الأجر واللي قبضته.
- **سقف المحفظة**: لو الشركة حاطة حد للكاش اللي تشيله، التطبيق بيوريك إنت فين منه.
- **تسجيل أوردر في لمسة**: كاش أو كارد، الأجرة، التِبس، الكيلو.
- **سجل الخصومات**: المبلغ، السبب زي ما قالوه لك، والتاريخ.
- **السجل**: النهاردة والأسبوع والشهر، وأحسن وأوحش يوم، وصافي بعد البنزين.
- **حاسبة بنزين** صغيرة، مش هي البطل.

كل حاجة محفوظة على الموبايل نفسه. مفيش حساب، مفيش سيرفر، مفيش حد تاني بيشوف البيانات. وفيه تصدير واستيراد كملف لو غيّرت الموبايل.

## التشغيل عندك

محتاج Node.js 20 أو أحدث. مفيش أي اعتماديات، مفيش `npm install`.

```bash
git clone https://github.com/zaidelkady/defterak.git
cd defterak
npm run serve      # يفتح http://localhost:8080
```

والتستات:

```bash
npm test
```

التستات بتشتغل بـ `node --test` وبتغطي حساب الفلوس ومحرك التخزين. مفيش خدمة مدفوعة ولا خدمة خارجية.

## النشر

الموقع مستضاف على Cloudflare Pages، مشروع اسمه `benzinek`، والدومين المجاني `benzinek.pages.dev`.

النشر المباشر (direct upload) بالطريقة اللي بنستخدمها:

1. اعمل zip فيه `index.html` و`styles.css` و`favicon.svg` و`_headers` ومجلد `src` في جذر الـ zip (مش جوه مجلد تاني).
2. من لوحة Cloudflare: المشروع ← Create deployment ← Production ← ارفع الملف ← Save and deploy.

مفيش build step. الملفات اللي في الريبو هي الملفات اللي بتتنشر بالحرف.

## شكل البيانات

كل حاجة في مفتاح واحد في `localStorage` اسمه `defterak.v1`، ومفيش أي حاجة بتتبعت لأي مكان.

```json
{
  "v": 2,
  "settings": { "walletCap": 1000, "payday": 5, "kmPerL": 40, "fuelPrice": 12.75, "vehicle": "moto" },
  "day": { "id": "abc123", "startedAt": "2026-12-11T17:20:00.000Z" },
  "events": [
    { "id": "o1", "type": "order", "at": "2026-12-11T17:27:00.000Z", "pay": "cash", "collected": 120, "earn": 22, "tip": 5, "km": 3.5 },
    { "id": "d1", "type": "deduction", "at": "2026-12-11T17:28:00.000Z", "amount": 15, "reason": "تأخير أوردر", "from": "pay" },
    { "id": "e1", "type": "dayend", "at": "2026-12-11T19:05:00.000Z", "otherCost": 15, "km": 48 }
  ],
  "last": { "pay": "cash", "earn": 31 }
}
```

`events` هو دفتر واحد متسلسل: `order` و`deduction` و`handover` (كاش سلّمته للشركة) و`payout` (قبضت حقك) و`dayend` (قفلت اليوم). كل التقارير بتتحسب من السجل ده، مفيش أرقام محفوظة زيادة عليه، عشان مفيش رقم يبقى غلط لوحده. التفاصيل في [docs/data-model.md](docs/data-model.md).

## القرارات ورا التصميم

**ليه `localStorage` ومفيش سيرفر؟** الطيار بيشتغل على موبايله، في الشارع، من غير نت مضمون. أي سيرفر معناه حساب، وتسجيل دخول، وبيانات ناس على جهازنا، وسعر شهري. مفيش حاجة في التطبيق محتاجة السيرفر ده، فمفيش سيرفر. التكلفة إن البيانات بتضيع لو الموبايل ضاع، وده اللي بيغطيه التصدير.

**ليه من غير فريمورك؟** التطبيق شاشتين ونص. فريمورك هيزود حجم التحميل، ويحتاج build step، ويخلي أي مطور يفتح الريبو محتاج يعرف أدواتنا. HTML وCSS وJavaScript عاديين: أي حد بيعرف الويب يقدر يقرا الكود ويعدله من غير ما يتعلم حاجة.

**ليه كل حاجة في سجل واحد؟** لأن كل رقم في التطبيق لازم يتحسب من نفس المصدر. لو خزّنا "إجمالي الكاش" كرقم مستقل، كان زمانه غلط من أول مرة حد مسح سطر.

**ليه الوحدات ES modules ومفيش globals؟** عشان اللي يقرا الكود يشوف حدود واضحة: `core` بيحسب، `ui` بيرسم، `app.js` بيركّب الحاجتين ويوصّل الأزرار. مفيش حالة مخفية في أي مكان.

**ليه مفيش تحليلات؟** البيانات دي بيانات شغل حد. مفيش أي حاجة بتتبعت بره الموبايل، ولا حتى عدّاد زيارات.

## الريبو

```
index.html          الصفحة الواحدة
styles.css          كل التنسيقات
src/core/           الحسابات والتخزين: من غير DOM خالص
src/ui/             الرسم: من غير حسابات
src/app.js          التركيب والتوصيل
tests/              تستات node:test
docs/               معمارية، شكل البيانات، وملاحظات الأمان
_headers            ترويسات Cloudflare Pages، منها الـ CSP
```

اقرا [docs/architecture.md](docs/architecture.md) لو عايز تفهم الكود بالتفصيل، و[CONTRIBUTING.md](CONTRIBUTING.md) لو عايز تعدل فيه.

---

# English

A one-page cash-and-pay ledger for delivery riders in Egypt. Arabic, right-to-left, works offline, stores everything on the phone.

**Live: https://benzinek.pages.dev**

## What it does

A rider carries the company's cash all day, earns money that is paid out later, and gets deductions with no paperwork. This app answers two questions at any moment: how much company cash is in my pocket, and how much of my own money is the company still holding. Everything else, logging orders, deductions, daily close-out, history, is in service of those two numbers.

## Run it locally

Requires Node.js 20 or newer. No dependencies, no build step.

```bash
git clone https://github.com/zaidelkady/defterak.git
cd defterak
npm run serve      # http://localhost:8080
npm test           # unit tests, node:test, no paid services
```

## Deploy

Static hosting on Cloudflare Pages (project `benzinek`, domain `benzinek.pages.dev`). Upload a zip of the repository root, with `index.html`, `styles.css`, `favicon.svg`, `_headers` and `src/` at the top level, as a production deployment. There is no build step: what is in the repository is what ships.

## Data model

One `localStorage` key, `defterak.v1`, holding settings, the open day, and one append-only list of events (`order`, `deduction`, `handover`, `payout`, `dayend`). Every number on screen is derived from that list. See [docs/data-model.md](docs/data-model.md).

## Design decisions

- **localStorage, no backend.** The rider is on the street with unreliable data; a server would mean accounts, personal data on our side, and a monthly bill for no benefit. The trade-off is that a lost phone loses the ledger, which the export file covers.
- **No framework.** Two screens do not need one, and a plain HTML/CSS/JS codebase can be read and changed by any developer without learning our tooling.
- **One event log.** Storing running totals separately would let them drift out of sync with the entries.
- **No analytics, no third-party scripts.** This is someone's working life, and nothing leaves the device.

## License

MIT, see [LICENSE](LICENSE).
