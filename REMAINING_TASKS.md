# Qolgan ishlar

## D bosqichdan keyin (hovli)
- Ariqdagi suv harakatsiz (to‘lqin/oqim animatsiyasi yo‘q); devorlar ichki tomoni hali tekis suvoq.
- Chiroqlar haqiqiy yorug‘lik bermaydi (emissive + yorug‘lik dog‘lari) — atrofdagi narsalarda soya/yorug‘lik o‘zgarmaydi.
- Hovli daraxti (Poly Haven) qishda ham bargli — fasl tizimiga ulanmagan.
- Ayvon ustunlari va eshik faqat Joshqin uyida; boshqa mahalla uylari oldingicha.

## C bosqichdan keyin (Joshqin)
- Model o‘zgarmadi (Rocketbox Male_Adult_10, 1024 px teksturalar); yuz yaqindan oddiy ko‘rinadi.
- Joyida burilish va to‘xtash/boshlash kliplari ishlatilmaydi (yurish/to‘xtash darhol aralashadi).
- Oyoq IK yo‘q: zinapoya va bordyurda oyoq yerga moslashmaydi.

## B bosqichdan keyin (mashina)
- Orqaga yurish chiroqlari yo‘q (modelda alohida material yo‘q).
- Faqat haydovchi eshigi ochiladi; yo‘lovchi eshigi va kapot/bagaj animatsiyasi yo‘q.
- Dvigatel ovozi oldingi sintez (aylanish va gazga qarab o‘zgaradi); eshik/tormoz ovozlari yo‘q.
- Mashina «Car Concept» — konsept kupe, Chevrolet emas; Chevrolet modellari uchun Sketchfab tokeni kerak.
 (0.24 «Living Uzbekistan» dan keyin)

## Bajarilmagan
1. **Chevrolet modellari** — Sketchfab’da CC BY modellar bor (Nexia 3, Lacetti, Gentra, Cobalt, Spark, Damas), yuklab olish uchun akkaunt tokeni kerak (`npm run vehicles:fetch`). Hozirgi litsenziyali mashina — konsept kupe.
2. **Boshqa mashinalar** (yo‘l harakati va salondagi 8 ta model) hali protsedural.
3. **Vizual namuna faqat Joshqin uyi va uning oldi.** Bu GTA V darajasi emas. D bosqichda ayvon, eshik, tok va hovli yerlari yangilandi; devorlar tekis suvoq bo‘lib qoldi. Boshqa mahallalar, do‘konlar, yo‘l belgilari yangilanmagan.
4. **Optimizatsiya:** ko‘chadan 1 200–1 600 draw call / 2,1–2,5 mln uchburchak (dasturiy GPU o‘lchovi). LOD, mashina uchun past-poli model, uzoqdagi buyumlarni yashirish qilinmagan. MX350’da FPS o‘lchanmagan.
5. **Bitta HTML fayl (`OYNASH-uzbek-life.html`)** ichida mashina modeli, hovli buyumlari va foto-teksturalar yo‘q — to‘liq ko‘rinish uchun `npm run dev` yoki `npm run build` + `npm run preview`.
6. **NPC’lar:** yo‘l markazidan 4,2 m chetda yuradi (alohida trotuar grafi yo‘q); eski `Pedestrians.ts` piyodalari ham qolgan; bir vaqtda ko‘rinadigan tanalar soni kam.
7. **Bozor kuni chegirmasi** yo‘q; tadbir bezaklari oddiy geometriya.
8. **Salon rangi va g‘ildirak dizayni tuningi** yo‘q; faralar tuningi faqat yorug‘lik rangi/kuchi/masofasini o‘zgartiradi.
9. **Uy interyeri kamerasi** g‘alati burchakdan ko‘rsatadi (eski muammo).

## Tekshirilmagan
- Qo‘lda klaviatura/sichqoncha bilan to‘liq o‘ynash (testlar o‘yin funksiyalarini chaqiradi va vazifa nuqtalariga teleport qiladi; faqat hovliga kirish haqiqiy gaz/tormoz bilan).
- Telefon/touch boshqaruvi, real GPU’dagi ishlash, uzoq sessiya (xotira).
