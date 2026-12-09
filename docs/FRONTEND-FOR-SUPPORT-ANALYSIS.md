# کارکرد فرانت TradeXai: مرجع تحلیل چت‌های پشتیبانی

> هدف: هر شکایت یا سؤال کاربر را به **صفحه، کامپوننت و قانون** مشخصی در فرانت وصل کنیم تا ببینیم مشکل از کجای UX است.
> وضعیت کد: ۲۰۲۶-۱۱-۱۴ (branch `main` با تغییرات commit‌نشده). عددهایی مثل «۵۰ ترید» یا «۵۰ USDT» از سرور می‌آیند و ممکن است تغییر کنند.

---

## ۱. خلاصهٔ فنی

| مورد | مقدار |
|---|---|
| نوع اپ | Telegram Mini App، با Next.js 16 و React 19 |
| ورود | فقط از داخل تلگرام (`initData`). بیرون از تلگرام فقط پیام «Open TradeXai in Telegram» دیده می‌شود |
| داده | همه‌چیز از API بک‌اند خوانده می‌شود. فرانت **هیچ موجودی‌ای را خودش حساب نمی‌کند** |
| زبان | فارسی و انگلیسی. اصطلاحات ترید در فارسی با حروف فارسی نوشته می‌شوند (لوریج، ترید، استاپ‌لاس) |
| ایجنت | فقط یک ایجنت دائمی به اسم **XENO** (در UI: «ایجنت»). کاربر هیچ تنظیمی ندارد، فقط می‌تواند **ورود تریدهای جدید را متوقف یا ادامه دهد** |
| درآمد پلتفرم | کارمزد هر ترید. در حساب واقعیِ جدید ممکن است به‌جای کارمزد **Profit share** باشد (درصدی از سود بسته‌شده، ماهانه) |

---

## ۲. نقشهٔ صفحه‌ها

### تب‌های پایین (فقط روی این ۵ صفحه دیده می‌شوند)

| تب (EN / FA) | مسیر | محتوا |
|---|---|---|
| Home / خانه | `/` | دایرهٔ زندهٔ ایجنت، موجودی، PnL، دکمه‌های Deposit/Withdraw/Invite، کارت تریال، بنر «قدم بعدی»، ۳ فعالیت اخیر |
| Agent / ایجنت | `/agents` | وضعیت ایجنت، دکمهٔ توقف/ادامه، «Agent info» (قوانین)، لیست تریدها |
| Wallet / والت | `/wallet` | موجودی حساب، قابل برداشت، سود تریال قفل‌شده، اصل واریز قفل‌شده، Profit share، تاریخچهٔ واریز و برداشت |
| Statement / استیتمنت | `/statements` | سود دوره (7D و غیره)، نمودار روزانه، وین‌ریت، بهترین و بدترین ترید، تریدهای باز و بسته |
| Activity / فعالیت | `/leaderboard` | **فید کامیونیتی** (تب‌های Live, Top, Reviews, Deposits, Withdrawals). اسم کاربرها ماسک می‌شود |

> ⚠️ **ابهام نام‌گذاری:** تب «Activity» فید عمومی کامیونیتی است، ولی آیکون زنگ بالای Home و آیتم «Activity» در Profile به `/activity` می‌روند که **تاریخچهٔ خودِ کاربر** است. اگر کاربر گفت «فعالیتم را پیدا نمی‌کنم» یا «تراکنش بقیه را می‌بینم»، علتش احتمالاً همین است.

### صفحه‌های فرعی (دکمهٔ Back تلگرام دارند، تب‌بار ندارند)

| مسیر | محتوا | راه رسیدن |
|---|---|---|
| `/activity` | تاریخچهٔ ژورنال خود کاربر (7 روز، 30 روز، 6 ماه، همه) | آیکون زنگ در Home، Profile |
| `/profile` | Telegram ID، وضعیت حساب، کد رفرال، زبان، سوییچ «Share my results»، لینک‌ها | آواتار بالای Home |
| `/referrals` | لینک دعوت، تیر (tier)، تعداد دعوت‌ها (Registered, Funded, Qualified)، درآمد | دکمهٔ Invite، Wallet |
| `/trial` | «تریال چطور کار می‌کند» + سؤال‌های رایج | کارت تریال، Profile |
| `/feedback` | امتیاز، متن، رضایت به انتشار، لیست نظرهای قبلی | Profile، دعوت در Home، پاپ‌آپ امتیاز، پیام بات |
| `/agents/[id]` | تاریخچهٔ ایجنت‌های قدیمی (از دورهٔ قبل از ایجنت واحد) | لینک‌های قدیمی |

### Sheet‌ها (از پایین باز می‌شوند، صفحه نیستند)
- **Deposit sheet:** از Home، Wallet، بنرها و پیام بات باز می‌شود.
- **Withdraw sheet:** از Home و Wallet باز می‌شود.
- هر دو «Safe to close · tracked in Wallet» دارند، یعنی کاربر می‌تواند ببندد و بعداً از تاریخچهٔ Wallet برگردد.

---

## ۳. ورود و بالا آمدن اپ (Boot)

ترتیب: انتخاب زبان (اگر معلوم نباشد) ← «Signing you in» ← اپ.

| صفحه‌ای که کاربر می‌بیند | معنی |
|---|---|
| فقط لوگو | زبان هنوز معلوم نیست (از SDK تلگرام خوانده می‌شود) |
| Signing you in / Verifying your Telegram account… | در حال احراز هویت تلگرام |
| Open TradeXai in Telegram | خارج از تلگرام باز شده (مثلاً در مرورگر) |
| Your session ended / Reopen the app from Telegram | سشن منقضی شده (401). باید اپ را از تلگرام دوباره باز کند |
| خطا + Try again | سرور در دسترس نیست یا خطای دیگر (جدول بخش ۱۲) |
| نوار «You're offline…» بالای صفحه | اینترنت قطع است. بعد از وصل شدن، داده‌ها خودکار دوباره خوانده می‌شوند |
| نوار زندهٔ بالای همهٔ صفحه‌ها (Live ticker) | سود، واریز، برداشت و نظر کاربرهای دیگر در ۲۴ ساعت اخیر. با زدن رویش فید کامیونیتی باز می‌شود |

---

## ۴. Home، به ترتیب از بالا

1. **TopBar:** آواتار (به Profile می‌رود)، زنگ (به `/activity`)، **دکمهٔ Support** (فقط اگر لینک پشتیبانی یک URL معتبر `https` باشد، وگرنه **اصلاً نمایش داده نمی‌شود**).
2. **کارت Setup (OnboardingCard):** فقط تا وقتی مراحل تمام نشده‌اند: Account، Tutorial (۱ دقیقه)، Deposit («Trial grant doesn't count»)، Agent ready.
3. **دایرهٔ ایجنت (Agent Orb):** عنوان وضعیت، و اگر وضعیت خاص باشد یک chip زیرش. موقع اسکن چرخش دارد، موقع ترید باز ضربان دارد، و سودهای جدید به شکل حباب بالا می‌روند. سودهای ۷ روز اخیر هم با اسم کوین و زمانشان **دوباره پخش می‌شوند** (سود جدید نیستند). زیر دایره دکمهٔ Pause/Resume است.
4. **کارت تریال:** مثلاً «۵ / ۵۰ trial trades used».
5. **کارت سود تریال:** فقط وقتی سود تریال قفل است.
6. **کارت خلاصه:** Account balance (USDT)، Realized PnL و ROI، ماشین‌حساب، اشتراک‌گذاری، Withdrawable، Open PnL، Win rate.
7. **Profit share:** یک خط، فقط برای حساب واقعی.
8. **سه دکمه:** Deposit، Withdraw، Invite.
9. **«Rate your experience»:** فقط وقتی سرور اجازه بدهد.
10. **بنر «قدم بعدی» (NextStep):** پایین صفحه، بالای تب‌بار (بخش ۱۰).
11. **Recent activity:** سه آیتم آخر.

**پاپ‌آپ‌ها، به ترتیب اولویت:** Welcome (یک بار برای هر کاربر) ← Agent tour (اسلایدهای «How your agent works». زدن «Got it» مرحلهٔ Tutorial را تیک می‌زند، بستن زودتر تیک نمی‌زند) ← آموزش واریز کمپین (فقط برای کاربرانی که از لینک کمپین آمده‌اند) ← پاپ‌آپ امتیاز (بخش ۹).

---

## ۵. وضعیت ایجنت: کاربر چه می‌بیند و یعنی چه

اولویت از بالا به پایین است: اولین شرطی که برقرار باشد نمایش داده می‌شود. همین عنوان‌ها در Home و صفحهٔ Agent یکسان‌اند.

| عنوان (EN) | فارسی تقریبی | معنی | سؤال محتمل کاربر |
|---|---|---|---|
| Settling your previous trades | در حال تسویهٔ تریدهای قبلی | مهاجرت حساب قدیمی. **برداشت بسته است** | «چرا برداشت نمی‌شود؟» |
| Paused by you | متوقف‌شده توسط شما | خود کاربر Pause زده | «چرا ترید نمی‌کند؟» (یادش رفته) |
| Protective risk pause | توقف حفاظتی ریسک | افت شدید حساب. در حال بررسی است | «حسابم مشکل دارد؟» |
| Needs at least {min} USDT to trade | — | موجودی کمتر از حداقل سرمایه است | «واریز کردم ولی ترید نمی‌کند» |
| Finishing your trial trades | — | سهمیهٔ ورود تریال تمام شده و تریدهای باز در حال بسته شدن‌اند | |
| XENO Paused + «Your trial is complete» | XENO متوقف شد | تریال تمام شده | «چرا متوقف شد؟» |
| XENO Paused + «Invest {n} USDT to start real trading» | — | واریز داشته ولی هنوز به حداقل نرسیده | «واریز کردم چرا شروع نمی‌کند؟» |
| New trades are temporarily off | — | ورود در سطح انجین خاموش است | |
| New entries paused for now | ورود جدید موقتاً متوقف است | Kill switch پلتفرم برای همه (XENO v2). عمداً با لحن آرام | «ربات خراب است؟» |
| New trades paused for today | — | **سقف ضرر روزانه**. تا ریست (00:00 UTC، که در UI به ساعت محلی نشان داده می‌شود) ترید جدید باز نمی‌شود | «امروز چرا ترید نکرد؟» |
| Funding settlement in progress | — | فاندینگ در حال تسویه. نتایج هنوز نهایی نیستند و **برداشت بسته است** | |
| Some prices are unavailable | — | قیمت‌ها نمی‌رسند، پس Open PnL ممکن است قدیمی باشد | «عدد سودم عجیب است» |
| Managing {n} open trades + «The maximum; new entries wait» | — | به سقف تعداد پوزیشن باز رسیده | |
| Hourly entry limit reached + «Next entry slot at …» | به سقف ورود ساعتی رسیده | سهمیهٔ ساعتی پر شده | |
| Agent is scanning the market / XENO is trading on your free trial / … your real funds | ایجنت در حال بررسی بازار است | حالت عادی. «Next market check at {time}» یعنی چک ساعتی v2 | «**ساعت‌هاست ترید نکرده**» |
| Agent is managing your trades | — | ترید باز دارد | |
| Setting up your agent | — | حساب هنوز آماده نشده | |
| Entry held back by risk rules / Not enough free cash / … | — | قدم فعلی انجین (executionState) | |

**نکته‌های رفتاری که در چت‌ها زیاد پرسیده می‌شوند:**
- در Agent tour نوشته «Usually 2 to 5 trades a day; hours can pass without one». یعنی **ترید نکردن برای چند ساعت طبیعی است** و باگ نیست.
- XENO v2 حد سود ثابت ندارد و با **Trailing stop** خارج می‌شود. هر ترید حداکثر ۷۲ ساعت باز می‌ماند (دلیل بسته شدن: «72-hour limit»).
- دلیل‌های بسته شدن ترید: Stop loss، Take profit، Trailing stop (in profit)، Trailing stop، 72-hour limit، Liquidated، Risk stop (−80%)، Agent stopped.
- **Pause** فقط ورود جدید را متوقف می‌کند و تریدهای باز طبق برنامه بسته می‌شوند. اگر بعد از Resume هنوز یک توقف سیستمی (مثلاً کمبود موجودی) فعال باشد، پیام «Your pause is lifted. New trades start once …» نمایش داده می‌شود.
- در کارت هر ترید بخش «Why this leverage?» هست که سایز، مارجین، ریسک تخمینی و دلیل بالاتر نبودن لوریج را توضیح می‌دهد.

---

## ۶. مدل پول: بزرگ‌ترین منبع سردرگمی

| عدد در UI | منبع (API) | شامل چه چیزی است / نیست |
|---|---|---|
| **Account balance / موجودی حساب** | `balances.nonTrialEquity` | **Trial grant را شامل نمی‌شود.** واریزها، سود، و ارزش تریدهای باز را شامل می‌شود. در طول تریال **0.00 است** و زیرش نوشته «Your free trial trades aren't money…» |
| **Withdrawable / قابل برداشت** | `withdrawable` | عدد خود سرور. معمولاً کمتر از موجودی است، چون پول تریدهای باز، اصل واریزِ قفل‌شده، Trial grant و سود تریال قفل‌شده در آن نیست |
| Realized PnL + ROI | `performance` | فقط تریدهای بسته‌شده. ضررهایی که Trial grant پوشش داده حذف شده‌اند |
| Open PnL | `pnl.unrealizedNetEstimate` | تخمین تریدهای باز. وقتی عدد معلوم نیست «Pending» نشان می‌دهد |
| Win rate (n) | statement | وین‌ریت واقعی روی n ترید بسته |
| Trial grant / گرنت تریال | — | اعتبار آزمایشی. **هیچ‌وقت پول کاربر نیست و برداشت نمی‌شود** |
| Trial profit awaiting funding / on hold | `trialProfitProtection` | سودی که در تریال ساخته شده (بخش ۷) |
| Locked deposit principal / اصل واریز قفل‌شده | `depositLocks` | هر واریز تا N روز قابل برداشت نیست، ولی در این مدت ترید می‌کند. سود و درآمد رفرال قفل نمی‌شوند |
| Withdrawal pending | `withdrawalReserved` | مبلغی که برای برداشتِ در جریان نگه داشته شده |
| Profit share | `profitShare` | درصدی از سود بسته‌شده، ماهانه. بعد از ماهِ ضررده تا جبران ضرر سهمی گرفته نمی‌شود. **قبل از هر برداشت تسویه می‌شود** |

> شکایت‌های محتمل: «پولم صفر است» (در تریال)، «موجودی ۱۰۰ است ولی فقط ۴۰ قابل برداشت است»، «سودم کجا رفت»، «چرا از برداشتم کم شد» (Profit share یا کارمزد شبکه).

---

## ۷. تریال

1. حساب جدید **N ترید رایگان** می‌گیرد (`trial.limit`، معمولاً ۵۰). ترید **وقتی باز می‌شود** شمرده می‌شود، نه وقتی بسته می‌شود. سقف ورود ساعتی و تعداد پوزیشن باز هم دارد.
2. وقتی سهمیه تمام شود: «Finishing your trial trades»، و بعد «Your XENO trial is complete».
3. **هر واریزِ تأییدشده، حتی کم، تریال را تمام می‌کند.** ولی XENO فقط وقتی با پول واقعی ترید می‌کند که **مجموع واریزها به `minimumRealDeposit` برسد** (معمولاً ۵۰ USDT). تا آن موقع کارت «Almost ready for real trading» با «X / 50 USDT deposited» دیده می‌شود.
4. **سود تریال:**
   - مرحلهٔ ۱ (`needs_deposit`): تا مجموع واریز به حداقل نرسد قفل است. پیام: «Just {amount} USDT more, and your trial profit unlocks {days} days later».
   - مرحلهٔ ۲ (`holding`): بعد از رسیدن به حداقل، **۷ روز hold** با شمارش معکوس در Wallet. **واریز بیشتر این زمان را جلو نمی‌اندازد.**
5. صفحهٔ `/trial` این سؤال‌ها را جواب می‌دهد: «Is the trial money mine?»، «Why is my balance 0.00?»، «Can I withdraw my balance?»، «What happens to trial profit?».

> ⚠️ متن بنر `continue_with_real_funds` عدد «50 USDT» را **ثابت در کد** دارد («Continue with real funds — 50 USDT»). اگر حداقلِ سرور تغییر کند، این متن با کارت تریال تناقض پیدا می‌کند.

---

## ۸. واریز (Deposit sheet)

**فرم:**
1. **Network & token:** قید شده «Must match your wallet». اگر شبکه فقط یک توکن داشته باشد، توکن خودکار انتخاب می‌شود.
2. **Amount:** به **USD**. دکمه‌های سریع از سرور می‌آیند و یکی برچسب «Recommended» دارد. هر توکن حداقل مبلغ دارد («The minimum for {coin} is ${min}»). زیر مبلغ نوشته «Pay in {coin} · get USDT».
3. اگر مبلغ به حداقلِ لازم برای ترید واقعی نرسد، یادداشت اطلاع‌رسانی نمایش داده می‌شود (جلوی واریز را نمی‌گیرد).

**صفحهٔ پرداخت:** «Send exactly {مقدار کوین}» (معادل تقریبی دلاری، به‌اضافهٔ کارمزد شبکهٔ کیف‌پول خود کاربر)، آدرس با دکمهٔ Copy، QR (فقط آدرس را دارد و **مبلغ را کاربر باید خودش وارد کند**)، **Memo** در صورت نیاز («Required, or the payment can't be matched»)، هشدار «Send only {coin} on {network}. Other tokens or networks are lost»، تایمر «Time left»، نوار مراحل Created ← Paid ← Checking ← Added، و دکمهٔ Refresh status. وضعیت هر ۵ ثانیه چک می‌شود.

| وضعیت | برچسب | توضیح |
|---|---|---|
| creating | Preparing | «Getting your deposit address…» |
| waiting | Waiting for payment | منتظر پرداخت. اگر وقتش گذشته باشد: «Time's up» |
| confirming | Payment received | «Usually a few minutes» |
| confirmed / sending | Almost there | |
| **partially_paid** | **Paid too little** | «Underpaid, not credited. Contact support» ← **مستقیماً به پشتیبانی می‌رسد** |
| creation_unknown | Checking | «Don't start a new deposit yet» |
| rejected | Not accepted | توکن یا مبلغ دیگری امتحان کند |
| review | Under review | |
| expired / cancelled | Expired / Cancelled | «Don't send to this address. Late payments can still be credited» |
| credited | Added | «Deposit credited… Your agent trades with it automatically» |

خطاهای فرم: DEPOSIT_BELOW_MINIMUM، «Token unavailable» (توکن دیگری انتخاب کند)، «Deposits are busy» (چند لحظه بعد)، «Not sure it worked» (دوباره بزند، واریز تکراری ساخته نمی‌شود)، «Last try didn't finish».

---

## ۹. برداشت (Withdraw sheet)

**مرحلهٔ صفر، فعال‌سازی حساب:** تا وقتی مجموع واریز واقعی به حداقل نرسیده، فرم برداشت **اصلاً نمایش داده نمی‌شود**. به جایش «Activate your account / To withdraw, you need to activate your account» و دکمهٔ «Invest {n} USDT» می‌آید.
> این **تصمیم محصول (۲۰۲۶-۱۱-۰۱) از قرارداد بک‌اند سخت‌گیرانه‌تر است:** حتی درآمد رفرال هم تا فعال‌سازی قابل برداشت نیست، با اینکه سرور اجازه می‌دهد. احتمالاً یکی از منابع شکایت است.

**فرم:**
1. **آدرس:** فقط **USDT روی BEP20 (BSC)**، با فرمت `0x…`. اگر آدرس نامعتبر باشد: «Invalid BEP20 address». زیر فیلد: «{tag} only. Other networks lose funds». اگر Paste کار نکند: «Long-press to paste».
2. **مبلغ:** حداقل از سرور، دکمه‌های Min و Max، کارمزد («Fee X, included» یا جدا)، «You get …».
3. **Review:** «Your wallet receives»، «From your account»، Fee، «Profit share, settled first»، Network، «Irreversible. Double-check the address». مبلغ کامل **از لحظهٔ ارسال کد نگه داشته می‌شود**.
4. **کد OTP از بات تلگرام:** ۶ رقمی، با شمارش انقضا، Resend با cooldown، و **۵ بار اشتباه = لغو**. اگر بات نتواند کد بفرستد: «Start the bot, then tap Resend». دکمهٔ «Open the bot» هم هست.
5. نوار مراحل: Code ← Approved ← Sent ← Arrived، و لینک BscScan.

**دلیل‌های بسته بودن برداشت («Withdrawals are paused»):**
- migration_pending: تریدهای قبلی در حال تسویه‌اند.
- funding_pending: فاندینگ در حال تسویه است.
- valuation_unavailable: قیمت تازه در دسترس نیست.
- trial_profit_locked / trial_profit_hold: بخش ۷.
- کمتر از حداقل برداشت: «Withdrawals start at {min}». به همراه توضیح Trial grant، اصل واریز قفل‌شده، و پولی که در تریدهای باز است.

| وضعیت | برچسب | توضیح |
|---|---|---|
| awaiting_otp | Waiting for code | |
| queued | In line | «Approved. Sending soon» |
| signed / broadcast | Sending / On its way | «Usually arrives in a few minutes» |
| confirmed | Completed | «Money sent» |
| expired | Expired | «Code expired. Funds returned to your account» |
| cancelled | Cancelled | «Too many wrong codes. Funds returned» |
| failed / review | Failed / Under review | |

خطاهای ارسال: «Not enough withdrawable balance. The Trial grant itself can't be withdrawn»، «Recent deposit still locked + Next unlock …»، «Your trial profit is on hold/waiting» (با دکمهٔ Fund XENO)، «That code didn't work»، «Not sure it worked».
> ⚠️ وقتی Profit share در انتظار باشد: «It stays deducted even if the withdrawal expires or is cancelled». یعنی کسرِ سهم سود برگشت ندارد.

---

## ۱۰. بنر «قدم بعدی» (NextStep) و لینک‌های بات

سرور یک کد `recommendedCta` می‌فرستد و فرانت متن و رنگ آن را تعیین می‌کند. بنر در پایین Home ثابت است و ✕ دارد. اگر بنر dismissible باشد، **۲۴ ساعت روی همان دستگاه** مخفی می‌ماند (در localStorage). اگر نباشد، به یک دکمهٔ گرد کوچک تبدیل می‌شود.

| کد | عنوان |
|---|---|
| continue_deposit | Complete your deposit |
| deposit_processing | Deposit in progress |
| retry_deposit | Deposit incomplete |
| track_withdrawal | Withdrawal in progress |
| view_trader_status | Trading status update |
| restore_capital | Trading capital is low (برداشت سرمایه را زیر حداقل برده) |
| review_performance | Your recent results |
| fund_trial / fund_profitable_trial / fund_after_trial | Like what you see? / Your trial is in profit / Keep XENO trading |
| continue_with_real_funds | Continue with real funds — 50 USDT |
| fund_to_unlock_trial_profit | Unlock your trial profit |
| add_capital / add_to_profitable_account / add_after_withdrawal | Add to your XENO / Withdrawal done |

**لینک‌های پیام بات** (`startapp=ntf_…`): بعد از ورود، صفحهٔ مقصد باز می‌شود (Statement، Feedback، یا یک واریز مشخص). اگر سرور لینک را رد کند (منقضی، یا متعلق به کاربر دیگر) کاربر **بدون پیام به Home برمی‌گردد**. لینک قدیمیِ یادآوری سود تریال، اگر قفل دیگر وجود نداشته باشد، چیزی باز نمی‌کند.

---

## ۱۱. سایر بخش‌ها

- **Statement:** بازه‌ها (7D و غیره)، «Profit · {range}» (تریدهای بسته‌شده بعد از کارمزد و فاندینگ)، نمودار سود و ضرر روزانه به **UTC**، وین‌ریت، میانگین سود و ضرر، بهترین و بدترین ترید (روی آخرین N ترید)، و لیست تریدهای باز و بسته با ۵ ترید در هر صفحه. کارت هر ترید شامل سایز، مارجین، قیمت لیکوییدیشن، Trailing stop و «Profit locked»، «Closes by»، و بخش «Fees, funding and order steps» است.
- **Referrals:** لینک و کد، تیر و درصد کمیسیون از کارمزد، پاداش ثابت برای هر دوست Qualified («Once per friend… Nothing to claim»). سه شمارنده دارد: Registered، Funded، Qualified. فقط Qualified تیر را بالا می‌برد. شرط Qualified: واریزهای خود دوست به حداقل برسد **و** یک ترید که بعد از آن باز شده بسته و تسویه شود. Trial grant حساب نمی‌شود. درآمد کل (lifetime) با قابل برداشت یکی نیست.
- **Community feed:** سود فقط به شکل ROI نشان داده می‌شود و مبلغش نه. برداشت‌های در جریان «is withdrawing» نوشته می‌شوند. اسم‌ها ماسک می‌شوند. سوییچ «Share my results» در Profile هست.
- **Feedback و پاپ‌آپ امتیاز:** فقط برای کسی که هیچ‌وقت نظر نداده. هر **۵ بار باز کردن اپ** یا **۳ روز** بعد از آخرین نمایش، هر کدام زودتر برسد، و ۲.۵ ثانیه بعد از باز شدن. انتشار عمومی نظر فقط با رضایت کاربر و تأیید سرور انجام می‌شود.
- **ماشین‌حساب:** تخمین سناریوی رشد. **وعدهٔ سود نیست.**
- **Share:** کارت تصویری از نتایج حساب یا ترید.

---

## ۱۲. پیام‌های خطای عمومی

| HTTP | عنوان | متن |
|---|---|---|
| 0 (شبکه) | Can't reach TradeXai | Check your connection |
| 400 | Check the details | پیام سرور |
| 401 | Session expired | Reopen the app from Telegram |
| 403 | Not allowed | پیام سرور |
| 404 | Not found | It may have been removed |
| 409 | Already in progress | پیام سرور |
| 429 | Too many requests | Wait {s}s and try again |
| 5xx | Server unavailable | **Reference {id}**: این شناسه را از کاربر بگیرید تا در لاگ بک‌اند پیدا شود |

---

## ۱۳. تازه‌سازی داده (برای شکایت‌های «عدد آپدیت نمی‌شود»)

| داده | فاصلهٔ تازه‌سازی |
|---|---|
| `GET /trader` (موجودی، وضعیت، تریال) | هر ۱۰ ثانیه، فقط وقتی اپ جلوی صفحه است |
| وضعیت ایجنت (instance) | ۱۲ ثانیه |
| رویدادهای سود (حباب‌ها) | ۷ ثانیه. اگر کاربر بیش از ۲ دقیقه بیرون بوده، رویدادهای گذشته پخش نمی‌شوند |
| Live ticker و فید | ۱۰ ثانیه |
| وضعیت واریز یا برداشت باز | هر چند ثانیه، تا رسیدن به وضعیت نهایی |
| Referrals | ۶۰ ثانیه (بعد از خطای 429 هر ۳ دقیقه) |
| لیست واریزهای Wallet | **خودکار تازه نمی‌شود.** برای دیدن وضعیت جدید باید ردیف را باز کند |

درخواست‌های فرعی تا رسیدن جواب `/trader` صبر می‌کنند (بک‌اند هر بار یک درخواست را جواب می‌دهد). روی اینترنت کند، بخش‌های پایینی Home دیرتر پر می‌شوند.

---

## ۱۴. واژه‌نامهٔ EN ↔ FA برای پیدا کردن عبارت‌ها در چت‌ها

| EN | FA (متن اپ) |
|---|---|
| Account balance | موجودی حساب |
| Available to withdraw / Withdrawable | قابل برداشت |
| Trial grant | گرنت تریال |
| Trial profit / awaiting funding / on hold | سود تریال / در انتظار واریز / در دورهٔ قفل |
| Locked deposit principal | اصل واریز قفل‌شده |
| Activate your account | حساب خود را فعال کنید |
| Fund XENO / Continue with real funds | شارژ XENO / ادامه با سرمایهٔ واقعی |
| Realized PnL / Open PnL / Win rate | PnL بسته / PnL باز / وین‌ریت |
| Profit share | سهم سود |
| XENO Paused / Paused by you / Pause new trades | XENO متوقف شد / متوقف‌شده توسط شما / توقف تریدهای جدید |
| Protective risk pause | توقف حفاظتی ریسک |
| Hourly entry limit reached | به سقف ورود ساعتی رسیده |
| New entries paused for now | ورود جدید موقتاً متوقف است |
| Settling your previous trades | در حال تسویهٔ تریدهای قبلی شما |
| Waiting for payment / Paid too little / Time's up | در انتظار پرداخت / کمتر از مبلغ لازم پرداخت شده / زمان تمام شد |
| Enter the bot code | کد بات را وارد کنید |
| Withdrawals are paused | برداشت متوقف شده |
| Network & token | شبکه و توکن |
| Wallet / Statement / Activity / Agent | والت / استیتمنت / فعالیت / ایجنت |

برای پیدا کردن متن دقیق هر پیام: `lib/i18n/fa.ts` (کلید انگلیسی ← متن فارسی).

---

## ۱۵. راهنمای تحلیل چت‌ها

### برچسب‌گذاری پیشنهادی برای هر چت

```
category: onboarding | trial | deposit | withdraw | agent_status | balance_numbers | referral | statement | bot_otp | login | bug | feature_request
screen:   home | agent | wallet | statement | community | activity | deposit_sheet | withdraw_sheet | trial_page | referrals | bot
root:     ux_copy (متن گنگ) | discoverability (پیدا نکرد) | rule (قانون محصول) | bug | backend_delay | user_error
ui_text:  عبارت دقیقی که کاربر از اپ نقل کرده (برای تطبیق با بخش ۱۴)
answered_in_app: yes/no (آیا جوابش جایی در اپ هست؟ کجا؟)
```

### فرضیه‌هایی که از روی کد قابل آزمون‌اند

| # | فرضیه | چیزی که در چت‌ها دنبالش می‌گردیم |
|---|---|---|
| 1 | موجودی 0.00 در تریال باعث ترس می‌شود | «پولم کو؟»، «صفر شد» |
| 2 | تفاوت Balance و Withdrawable مبهم است | «فقط X قابل برداشته» |
| 3 | فعال‌سازی اجباری قبل از برداشت (حتی برای رفرال) | «سود رفرال را نمی‌توانم بردارم» |
| 4 | قفل ۷ روزهٔ سود تریال و قفل اصل واریز | «کی آزاد می‌شود؟»، «چرا قفل است؟» |
| 5 | واریز کمتر از ۵۰، تریال تمام می‌شود ولی ترید شروع نمی‌شود | «واریز کردم ولی کار نمی‌کند» |
| 6 | شبکه یا توکن اشتباه، Memo فراموش‌شده، QR بدون مبلغ | «واریزم نشست»، «Paid too little» |
| 7 | برداشت فقط BEP20 است | آدرس TRC20 یا شبکهٔ دیگر |
| 8 | کد OTP نمی‌رسد چون بات استارت نشده | «کد نیامد» |
| 9 | ترید نکردن برای چند ساعت، سقف ضرر روزانه، Kill switch | «ربات خوابیده»، «امروز ترید نکرد» |
| 10 | Pause که کاربر خودش زده و یادش رفته | «متوقف است» |
| 11 | ابهام اسم تب Activity در مقابل `/activity` | «تاریخچه‌ام کجاست؟» |
| 12 | دکمهٔ Support پیدا نمی‌شود (فقط آیکون بالای Home، و اگر URL خالی باشد اصلاً نیست) | «چطور با پشتیبانی تماس بگیرم؟» |
| 13 | بنر ۵۰ USDT ثابت با حداقلِ سرور تناقض دارد | عددهای متناقض |
| 14 | کسر Profit share قبل از برداشت، حتی اگر برداشت لغو شود | «چرا از پولم کم شد؟» |
| 15 | ساعت‌های UTC (ریست روزانه، نمودار روزانه) | ناهماهنگی تاریخ و ساعت |
| 16 | سشن منقضی یا باز کردن خارج از تلگرام | «اپ باز نمی‌شود» |

### خروجی پیشنهادی تحلیل
برای هر دسته: تعداد چت‌ها، ۲ تا ۳ نقل‌قول نمونه، صفحه یا کامپوننت مرتبط (از این فایل)، و نوع راه‌حل:
- تغییر متن (`lib/i18n/fa.ts` و `lib/trader.ts`)
- جابه‌جایی یا افزودن راهنما (مثلاً صفحهٔ `/trial`، tooltip، FAQ)
- تغییر قانون محصول (نیاز به هماهنگی با بک‌اند)
- باگ

---

## ۱۶. نقشهٔ فایل‌ها برای اعمال اصلاحات

| موضوع | فایل |
|---|---|
| متن‌های فارسی | `lib/i18n/fa.ts` |
| وضعیت ایجنت، تریال، قفل‌ها، CTA، دلیل‌های بسته بودن برداشت | `lib/trader.ts`، `components/trader/use-agent-status.ts` |
| برچسب وضعیت‌ها و پیام‌های خطا | `lib/labels.ts` |
| Home | `app/page.tsx`، `components/trader/*` |
| واریز | `components/deposit/deposit-sheet.tsx`، `deposit-payment.tsx` |
| برداشت | `components/withdraw/withdraw-sheet.tsx`، `withdraw-status.tsx` |
| Wallet | `app/wallet/page.tsx`، `components/wallet/deposit-locks.tsx` |
| صفحهٔ تریال | `app/trial/page.tsx` (متن‌ها در `trialGuide` در `lib/trader.ts`) |
| بنر قدم بعدی | `components/trader/next-step.tsx` |
| Boot، آفلاین و Back | `components/shell/boot-gate.tsx` |
| قرارداد API | `/www/api.tradexai/docs/FRONTEND-*.md` |
