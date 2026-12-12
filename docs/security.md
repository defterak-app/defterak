# ملاحظات الأمان

التطبيق ده بيمسك بيانات شغل حد: كام كاش معاه، وكام ليه عند الشركة، والخصومات اللي اتحطت عليه. مفيش فيه حساب بنكي ولا كلمات سر، بس ده مش سبب للتراخي.

## نموذج التهديد

**اللي بنحاول نمنعه:**

1. نص من المستخدم (سبب خصم، ملف مستورد) يتحول لكود بيشتغل في الصفحة.
2. البيانات تطلع من الموبايل لأي طرف تالت، عن طريق سكربت أو تحليلات أو خطأ في الكود.
3. ملف مستورد أو تخزين قديم يخرّب الحالة أو يخلي الأرقام غلط.
4. صفحة تانية تحط الموقع في iframe وتخدع المستخدم.

**اللي خارج نطاق الحماية:**

- حد ماسك الموبايل نفسه ومفتوح على التطبيق. أي بيانات في المتصفح مفتوحة لصاحب الجهاز.
- إضافة المتصفح أو النظام. لو الجهاز مخترق، مفيش حاجة في صفحة ويب بتحمي.
- ضياع الموبايل. البيانات مش مرفوعة لأي مكان، فالحل هو ملف التصدير، والتطبيق بيقول كده للمستخدم.

## اللي اتفحص فعلاً

| البند | الطريقة | النتيجة |
| --- | --- | --- |
| `innerHTML` وأخواتها | `grep -rn "innerHTML\|outerHTML\|insertAdjacentHTML\|document.write" src/` | مفيش أي استخدام. الأيقونة الوحيدة اللي بتترسم بالكود بتتبني بـ `createElementNS` في `dom.js` |
| `eval` و`new Function` و`setTimeout` بنص | `grep -rn "eval(\|new Function" src/` | مفيش |
| نصوص المستخدم في الشاشة | مراجعة كل موضع بيرسم بيانات | كلها `textContent` أو `el(tag, class, text)` |
| معالجات أحداث داخل HTML | `grep -c "onclick=" index.html` | صفر. كل التوصيل في `wire()` |
| أسرار في الريبو | `grep -rniE "api[_-]?key\|token\|secret\|password" src/ index.html` | مفيش |
| سكربتات خارجية | مراجعة `index.html` | مفيش. الخطوط بس من Google Fonts |
| بيانات بتطلع لبره | مراجعة كل `fetch` / `XMLHttpRequest` / `sendBeacon` | مفيش أي طلب شبكة في الكود |
| مدخلات غير موثوقة | `normalize()` + `cleanEvent()` في `storage.js` | كل سطر بيتظبط أو بيترمي، والأرقام السالبة بتبقى صفر |
| ترويسات الحماية | `_headers` | CSP، nosniff، منع iframe، Referrer-Policy، Permissions-Policy |

## سياسة أمن المحتوى

في `_headers`، وبتتطبق على كل المسارات:

```
default-src 'none';
script-src 'self';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com;
img-src 'self' data:;
connect-src 'self';
base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none';
upgrade-insecure-requests
```

`default-src 'none'` معناها إن أي حاجة مش مذكورة ممنوعة، فالموقع مش قادر يحمّل سكربت من نطاق تاني ولا يبعت بيانات لأي مكان.

`'unsafe-inline'` في الأنماط موجودة لأن الكود بيظبط عرض شريط السقف بـ `style.width`، وGoogle Fonts بتحتاج تحميل الستايل بتاعها. لو حبينا نشيلها، الحل هو CSS variables بدل الكتابة المباشرة.

## التحقق بعد أي تعديل

```bash
npm test
grep -rn "innerHTML\|eval(\|new Function" src/ index.html
grep -rniE "api[_-]?key|token|secret|password" src/ index.html
```

وبعد النشر، اتأكد إن الترويسات وصلت:

```bash
curl -sI https://benzinek.pages.dev | grep -i "content-security-policy"
```

## حاجات مقصودة

- **مفيش تسجيل دخول.** مفيش حاجة تستاهل كلمة سر، ومفيش حاجة على السيرفر تتسرق.
- **مفيش تحليلات ولا عدّاد زيارات.** حتى عدّاد زيارات بيبعت معلومة عن المستخدم.
- **الاستيراد بيضيف مش بيمسح.** ملف قديم ميمسحش شغل أحدث بالغلط.
- **مفيش `eval` في الاختبارات ولا في الأدوات.** السكربتات اللي في `scripts/` بتشتغل على ملفات ثابتة.
