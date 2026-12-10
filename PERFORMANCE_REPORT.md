# PERFORMANCE_REPORT — 0.15

Barcha o‘lchovlar shu ish muhitida, **dasturiy GPU (SwiftShader, headless Chromium)** bilan qilingan. Sizning noutbukingizda (i7-1165G7, 8 GB RAM, MX350 2 GB / Iris Xe) **o‘lchanmagan**.

| Ko‘rsatkich | Natija (dasturiy GPU) |
|---|---|
| Menyu paydo bo‘lishi | 18,9 s (bitta HTML fayl, 8,9 MB) |
| Init bosqichlari | shahar ≈ 3,5 s · osmon ≈ 0,3 s · personaj ≈ 0,26 s · GLB kutubxonasi fonda |
| Qo‘shimcha HDRI va bulutlar | menyudan keyin fonda yuklanadi (jami ≈ 520 KB) |
| JS xotirasi | ≈ 95–115 MB |
| FPS | dasturiy GPU’da 3–5; haqiqiy GPU uchun ma’lumot emas |

## Noutbukingiz uchun sozlamalar (0.15)
- **GPU aniqlash.** MX-seriya (MX250/MX350/MX450) va Iris Xe endi «O‘rta» darajaga tushadi. Avval MX350 «Yuqori» deb aniqlanardi.
- **O‘rta preset:**
  - 512 px teksturalar;
  - soyalar 2-daraja;
  - GTAO (ambient occlusion) o‘chiq;
  - SMAA yoqilgan;
  - bloom yoqilgan.
- **Yuqori va Ultra:** teksturalar 1024 px (avval 512 px).
- **Muhim: Chrome’ni NVIDIA kartasida ishga tushiring.** Optimus noutbuklarda brauzer ko‘pincha Iris Xe’da ishlaydi. Yo‘li: Windows → Sozlamalar → Tizim → Displey → Grafika → Chrome → «Yuqori unumdorlik».


## 0.22 — unumdorlik o‘tkazmasi (bir xil kamera pozitsiyasi: uy oldidagi ko‘cha, O‘rta preset)

| O‘lchov | Oldin | Keyin | O‘zgarish |
|---|---|---|---|
| Bir kadrdagi uchburchaklar | 4 498 931 | **1 245 773** | **−72 %** |
| Draw call’lar | 759 | 799 | +5 % (mintaqa guruhlari sababli) |
| Kadr vaqti (dasturiy GPU) | 2 812 ms | 1 467 ms | −48 % |

**Asosiy sabab topildi.** Butun shahar bo‘ylab to‘xtab turgan mashinalar har kadrda chizilardi va soya o‘tkazmasida ham ikki marta chizilardi. Endi ular daraxt va chiroqlar kabi 240 m mintaqalar bo‘yicha yashiriladi.

**Boshqa o‘zgarishlar:**
- bog‘lardagi daraxtlar taxminan ikki barobar kam;
- bo‘sh joylardagi o‘t to‘plamlari olib tashlandi (yashil rangni yer qoplamasi beradi);
- O‘rta preset: ko‘rinish masofasi 450 → 360 m, daraxt bargi zichligi 0,8 → 0,6;
- Past preset ham yengillashtirildi;
- daraxtlar 300 m dan keyin ko‘rinmaydi.

**Sizning kompyuteringizdagi o‘lchov:** o‘zgarishlardan oldin skrinshotingizda 20 FPS edi. Yangi versiyada FPS’ni o‘lchab ko‘ring — taxmin qilib yozmayman.

## 0.24 — o‘lchov (headless SwiftShader, 1280×720, O‘rta preset; noutbukingizda EMAS)
| Joy | Draw call | Uchburchak | O‘yin hisoblagichi |
|---|---|---|---|
| Uy darvozasi oldida, yangi o‘yin | 522–529 | 1 161 596 – 1 169 422 | — |
| Hovlida, mashinadan tushgandan keyin | 555–577 | 989 544 – 1 011 374 | 22–24 FPS* |

\* Bu raqam dasturiy GPU’dagi o‘yin hisoblagichi, i7-1165G7 + MX350 uchun natija emas. FPS’ni o‘z kompyuteringizda o‘lchang.

Joshqin modeli 6 732 uchburchak, NPC’lar 6–7 ming. Bu bosqichda alohida optimizatsiya qilinmadi. Hovlilarga qo‘shilgan detallar chunk geometriyasiga birlashadi, ya’ni yangi draw call qo‘shmaydi.

## 0.24 «Living Uzbekistan» — o‘lchov (2026-11-14)
Muhit: headless Chromium 1243, **SwiftShader (dasturiy GPU)**, 1 CPU yadro, 1280×720, O‘rta preset. Bu i7-1165G7 + MX350 natijasi EMAS; haqiqiy FPS o‘lchanmagan.

| Kadr | Draw call | Uchburchak |
|---|---|---|
| a1_courtyard_from_ayvon | 887 | 1,539,841 |
| a9_tapchan_pergola | 815 | 1,475,124 |
| a2_courtyard_aerial | 536 | 1,502,541 |
| a3_car_closeup | 855 | 1,503,809 |
| a4_sitting_area | 784 | 1,430,586 |
| a5_street_gate_closed | 1585 | 2,480,902 |
| a6_street_gate_open | 1215 | 2,111,970 |
| a8_street_view | 1279 | 2,111,351 |
| a7_driver_seated | 673 | 1,454,186 |
| b1_season_autumn | 1212 | 2,089,128 |
| b2_season_winter_fog | 1146 | 2,016,864 |
| b3_season_summer_dust | 928 | 1,793,550 |
| b4_season_spring_rain | 1048 | 1,915,424 |

Oldingi 0.24 (darvoza oldi): 522–529 draw call, ≈1,16 mln uchburchak. Yuk OSHDI: mashina modeli ≈112 ming uchburchak, hovli buyumlari, NPC tanalari, trotuar/pilyastrlar. Ko‘chadan qaraganda 1 200–1 600 draw call va 2,1–2,5 mln uchburchak — MX350 uchun og‘ir bo‘lishi mumkin. Hovli buyumlari instancing bilan chiziladi; LOD hali yo‘q (`REMAINING_TASKS.md`).

## 0.25 A bosqich — o‘lchov (2026-11-14, headless Chromium + SwiftShader, 1280×720; MX350 EMAS)
Haqiqiy kadr (`scripts/test/profile_render.py`), yangi game o‘yini, 3 s simulyatsiyadan keyin:

| Preset / ko‘rinish | Oldin: draw call / uchburchak | Keyin: draw call / uchburchak |
|---|---|---|
| Low · ko‘cha | 772 / 1 600 164 | **646 / 1 313 169** |
| Low · hovli | 773 / 1 413 324 | **672 / 1 159 477** |
| Low · darvoza | 932 / 1 812 850 | **617 / 1 340 031** |
| Medium · ko‘cha (soya pass’i bilan) | o‘lchab bo‘lmagan (hisoblagich xatosi) | 1 112 / 2 142 601 |

Medium’da soya xaritasi sahnani ikkinchi marta chizadi — MX350 uchun asosiy og‘irlik shu. Noutbukda Low’da FPS’ni o‘lchang (Sozlamalar → FPS ko‘rsatish); men MX350’da o‘lchay olmayman.


## 0.25 D bosqich — hovli o‘lchovi (2026-11-17, headless Chromium + SwiftShader, 1280×720; MX350 EMAS)
`scripts/test/courtyard_shots.py` — bir xil kamera nuqtalari, «oldin» = C bosqich ZIP’i, «keyin» = D. Draw call soya pass’i bilan birga hisoblanadi.

| Ko‘rinish | Medium oldin | Medium keyin | Low oldin | Low keyin |
|---|---|---|---|---|
| darvozadan uyga | 1016 / 2 045 608 | **1036 / 1 999 229** | 588 / 1 335 201 | **592 / 1 326 885** |
| ayvon va eshik | 872 / 1 900 823 | **894 / 1 858 702** | 452 / 1 260 379 | **454 / 1 252 013** |
| shiypon/tapchan | 913 / 1 900 821 | **946 / 1 871 620** | 489 / 1 228 060 | **502 / 1 232 580** |
| tepadan | 976 / 2 114 980 | **1000 / 2 072 098** | 543 / 1 377 489 | **556 / 1 377 997** |
| uydan darvozaga | 1123 / 1 966 886 | **1159 / 1 936 928** | 650 / 1 188 525 | **666 / 1 193 133** |
| tok (pastdan) | 832 / 1 856 180 | **849 / 1 809 747** | 432 / 1 228 996 | **433 / 1 220 626** |
| kechqurun 19:39 | 1061 / 2 066 274 | **1071 / 2 011 571** | 532 / 1 261 325 | **556 / 1 281 957** |
| tun 21:00 | 852 / 1 813 032 | **860 / 1 746 061** | 415 / 1 174 778 | **439 / 1 195 410** |

- Medium: +8…+36 draw call, uchburchak 29–67 ming **kamaydi** (tok o‘rnidagi 16 ta yassilangan buta ≈56 ming uchburchak edi; yangi tok ≈1 000 kartochka × 2 uchburchak).
- Low: +1…+24 draw call, uchburchak −8 ming…+21 ming (±1,7 %). Kechki farqning bir qismi NPC/transport holatidan (har o‘lchovda sahna bir xil emas).
- Yangi detallarning o‘zi 17 ta mesh (Medium’da soya pass’i bilan ≈22 draw call): yog‘och (ustunlar, to‘sin, vassa, eshik romi) 1, naqsh 1, shift 1, supa 1, eshik 1, metall 1, oyna 1, yorug‘lik dog‘lari 1, g‘isht 1, maysa 1, chekka 1, ariq 2, o‘t tutamlari 1, tok barglari 1, uzum 1, tok tanasi 1.
- Haqiqiy chiroq (PointLight) qo‘shilmadi: chiroqlar emissive + additive yorug‘lik dog‘lari — sahnadagi har bir materialning shader’i og‘irlashmaydi.
- MX350’da FPS o‘lchanmadi.
