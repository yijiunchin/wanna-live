// 產品網站文案（zh-TW / en）。醫療數字全部取自 packages/care/src/seed/xiaolu.json。
export type Lang = 'zh-TW' | 'en';

export const GITHUB_URL = 'https://github.com/yijiunchin/wanna-live';
export const SITE_URL = 'https://wannalive.yijiun.com';

const zh = {
  meta: {
    title: 'WannaLive｜口袋裡的 AI 個案管理師',
    description:
      '小盧在一年內住院三次。WannaLive 幫病人記得吃藥、吃什麼、哪次過敏，也把家人、朋友和醫護連成一個照護圈。AI 負責記得、提醒、翻譯；情感永遠來自真人。',
    ogAlt: 'WannaLive：想活下去的每一天，都有人記得。',
  },
  skip: '跳到主要內容',
  nav: { story: '故事', solution: '解法', features: '功能', circle: '照護圈', principle: '原則', tech: '技術' },
  cta: { start: '開始體驗', docs: '文件', story: '看小盧的故事', deck: '看簡報', github: 'GitHub 原始碼' },
  theme: { label: '佈景主題', light: '早晨', dark: '黎明前', system: '跟隨系統' },
  langSwitch: { zh: '中文', en: 'EN', label: '語言' },
  hero: {
    eyebrow: '口袋裡的 AI 個案管理師',
    title: ['想活下去的​每一天', '都有人記得'],
    sub: 'WannaLive 替病人記住每顆藥、每一餐和每一次過敏，再把家人、朋友、個管師和醫師連成一個照護圈。',
    principle: 'AI 負責記得、提醒、翻譯；情感永遠來自真人。',
    scroll: '往下看小盧的一年',
  },
  story: {
    kicker: '真實故事 · 已去識別化',
    title: '這是小盧的一年',
    intro:
      '小盧是大學生，也是我們的組員。2025 年 8 月確診費城染色體陽性急性淋巴性白血病（Ph+ ALL），一年內住院三次。以下內容取自小盧提供的病歷與手稿，經本人同意以化名公開。',
    timelineLabel: '病程時間軸',
    timeline: [
      { date: '2025-08-27', title: '第一次住院，確診', detail: '簽了一疊研究與基因檢測同意書，確診 Ph+ ALL。', tone: 'alert' },
      { date: '2025-09-03', title: '誘導化療', detail: '化療加標靶藥，同時打白血球生長激素。', tone: 'muted' },
      { date: '2025-10-05', title: '第一次全身過敏', detail: '打長效白血球生長激素的隔天，從脖子到大腿起蕁麻疹。', tone: 'rose' },
      { date: '2025-11-25', title: '第二次住院', detail: '12/2 鞏固化療 Course A，12/18 Course B。', tone: 'muted' },
      { date: '2025-12-05', title: '第二次全身過敏', detail: '又是打針的隔天。', tone: 'rose' },
      { date: '2026-01-11', title: '出院', detail: '開始每天吃標靶藥。', tone: 'gold' },
      { date: '2026-02-06', title: '第三次住院', detail: '2/7 鞏固化療 Course A，3/3 移植前調理化療。', tone: 'muted' },
      { date: '2026-03-11', title: '全合幹細胞移植', detail: '住進移植室隔離，白血球一度降到 20。', tone: 'sunrise' },
      { date: '2026-03-21', title: '血球回升', detail: 'D+10 白血球 340，D+12 回到 5,100。', tone: 'leaf' },
      { date: '2026-04-07', title: '門診追蹤，維持治療', detail: '每天一顆標靶藥。', tone: 'leaf' },
    ],
    allergy: {
      kicker: '手畫時序圖',
      title: '病歷沒記的過敏，小盧自己記',
      body:
        '兩次全身過敏，都發生在打長效白血球生長激素的隔天。小盧把日期一格一格畫在紙上，才看出這個規律。他說，因為後來要移植，移植後過敏原會跟著改變，這些過敏就不會記進病歷。',
      inject: '打長效白血球生長激素',
      react: '全身蕁麻疹、水便',
      rx: '醫師的提醒',
      rxValue: '不要到休克性過敏就好',
      note: '病歷不記，這張手畫的紙就是唯一的紀錄。WannaLive 把它變成隨時拿得出來的過敏摘要。',
    },
    curve: {
      kicker: '重生曲線',
      title: '從 20，回到 5,100',
      body: '移植後第 4 天，白血球掉到每微升 20，幾乎歸零。第 10 天開始回升，第 12 天回到 5,100。',
      unit: '白血球 /µL',
      axis: '移植後天數',
      low: '最低 20',
      day: 'D',
    },
    pill: {
      kicker: '現在',
      title: '每天一顆藥，維持生命',
      amount: 'NT$2,009',
      per: '每天',
      body: '移植後，小盧每天吃一顆標靶藥。21 顆自費 42,189 元，一顆 2,009 元，健保不給付。一年下來大約 73 萬。',
      note: '金額來自 2026 年 11 月的住院自費醫令清單。',
    },
    before: {
      kicker: '確診之前',
      title: '四個月，看了 6 個地方、10 次',
      stripLabel: '2025 年 4 月到 8 月的 10 次看診，8 月 25 日發現脾臟腫大，8 月 27 日住院確診',
      months: ['4 月', '5 月', '6 月', '7 月', '8 月'],
      body: '2025 年 4 到 8 月，小盧因為肋骨痛、腰痛和坐骨神經痛，跑了診所、骨科、中醫和醫院門診。8 月 25 日，診所發現脾臟腫大，兩天後住院確診。這 10 次紀錄分散在 6 個地方，每次看診只看得到其中一段。',
      note: '取自健保存摺門診紀錄。院所名稱不公開。',
    },
    bill: {
      kicker: '第一次住院的帳單',
      title: '健保付了大部分，家裡還是付了 18.8 萬',
      days: '54 天',
      total: 'NT$187,913',
      ward: '病房費自付',
      other: '檢驗、材料、藥、證明書',
      body: '健保給付約 68.8 萬點，部分負擔是 0。家裡自付的 187,913 元裡，180,000 元是病房費自付差額，分五期繳。化療前還自費 12,000 元冷凍保存精子，家人也去抽血做配對。',
      note: '取自急診與住院收據、繳費通知單和出院通知單，共 9 筆。',
    },
  },
  problem: {
    kicker: '我們看到的問題',
    title: '病人最累的，常常是​沒人整理的資訊',
    items: [
      {
        problem: '單子很多，還互相矛盾',
        problemBody: '出院叮囑單寫「飲食無特殊限制」，藥物衛教單卻列了葡萄柚、生食、酒精、中草藥。',
        solution: '放在一起看，矛盾直接標出來',
        solutionBody: '出院單、處方和衛教單整理成同一份清單，說法不一致的地方會標示，提醒你回診時問清楚。',
      },
      {
        problem: '家人不知道什麼時候該聯絡',
        problemBody: '怕打擾，又怕錯過。移植隔離時想關心，卻不知道能做什麼。',
        solution: '照護圈提醒每個人​現在能做的事',
        solutionBody: '依病程階段提醒家人和朋友：現在適合留言、適合打電話，或是先讓病人休息。',
      },
      {
        problem: '個管師一個人顧很多病人',
        problemBody: '每位病人的近況都要重新翻紀錄，追問容易漏掉。',
        solution: 'AI 先整理，個管師確認後才送出',
        solutionBody: '協作模式整理病人近況、列出要追問的事、草擬建議。最後由真人個管師決定要不要送出。',
      },
    ],
  },
  features: {
    kicker: '功能',
    title: '一個 App，替你記得​照護裡的大小事',
    items: [
      { icon: 'pill', title: '用藥提醒與漏藥處理', body: '依處方排好每天的服藥時間。忘了吃，就照用藥教育單告訴你能不能補吃，絕不會叫你一次吃兩倍。', tag: '8 種出院藥' },
      { icon: 'bowl', title: '住院營養規劃', body: '依飲食禁忌、喜好和目前的治療階段排出一日菜單，到了用餐時間提醒你。', tag: '少量多餐' },
      { icon: 'note', title: '過敏與症狀日誌', body: '隨手記下症狀和照片，自動整理成一頁給醫師看的過敏摘要。', tag: '一頁摘要' },
      { icon: 'route', title: '病程時間軸', body: '確診、化療、移植、出院，用一條時間軸看完，血球數字也在上面。', tag: '重生曲線' },
      { icon: 'coin', title: '治療費用估算', body: '把藥費、住院和交通等支出攤開來估算，讓家人提早準備。', tag: '估算，不是報價' },
      { icon: 'chat', title: 'AI 個管師', body: '用白話解釋醫囑和衛教單。預設用免費模型，也可以自備金鑰。看到危險症狀，第一句就請你就醫。', tag: '免費模型' },
      { icon: 'clip', title: '個管師協作模式', body: '替真人個管師整理病人近況和待追問的事，草稿由真人確認後才送出。', tag: '真人把關' },
      { icon: 'heart', title: '留言牆', body: '家人朋友寫下想說的話，可以指定在移植那天、出院那天送到病人手上。', tag: '在對的時候送到' },
    ],
  },
  roles: {
    kicker: '照護圈',
    title: '同一個病人，每個人​看到自己需要的',
    body: '病人決定誰能看什麼。切換角色看看：',
    list: [
      { id: 'patient', label: '病人', who: '小盧', items: ['08:00 Ponatinib 15mg，今天還沒吃', '午餐：清淡少量，避開葡萄柚', '媽媽在留言牆留了一句話給你'] },
      { id: 'family', label: '家屬', who: '媽媽', items: ['小盧今天的藥都吃了', '今晚可以視訊，小盧狀況穩定', '下週回診要空腹 8 小時'] },
      { id: 'case_manager', label: '個管師', who: '個案管理師', items: ['AI 草稿：追問 12/05 過敏後的處置', '近 7 天心情分數下降，建議聯絡', '確認後才會送給病人'] },
      { id: 'doctor', label: '醫師', who: '主治醫師', items: ['一頁過敏摘要：2 次，皆在打針隔天', '最新血球：WBC 5,100（D+12）', '目前用藥 8 項'] },
      { id: 'caregiver', label: '照顧者', who: '照顧者', items: ['今天 3 次用藥時間', '晚餐菜單已排好', '注意：發燒、發冷要立即就醫'] },
      { id: 'friend', label: '朋友', who: '同學', items: ['小盧這週心情：慢慢變好', '移植那天，你的留言會送到', '看不到病歷，只看得到心情'] },
    ],
    note: '畫面為示範資料。',
  },
  human: {
    kicker: '情感來自真人',
    quote: ['AI 負責記得、提醒、翻譯；', '情感永遠來自真人。'],
    body:
      'WannaLive 不會替家人寫話。AI 只負責提醒媽媽「今天移植，可以留言了」，再把那句話在對的時候送到小盧手上。',
    wall: [
      { from: '媽媽', when: '移植日 D0', text: '我們都在外面等你。' },
      { from: '同學', when: '出院那天', text: '你的位子我們一直留著。' },
      { from: '社團朋友', when: 'D+12', text: '聽說白血球回來了！' },
    ],
    wallNote: '示範留言，非真實對話。',
  },
  trust: {
    kicker: '界線',
    title: '我們做什麼，不做什麼',
    items: [
      { title: '不是醫療器材', body: '不診斷、不改劑量。每則 AI 回覆都標示「AI 產生，不取代醫療判斷」。' },
      { title: '真實資料，已去識別化', body: '示範資料來自小盧本人提供的病歷，移除姓名、病歷號和醫師姓名，經同意以化名公開。' },
      { title: '預設免費模型', body: '預設使用 Cloudflare Workers AI，不用付費也能用。' },
      { title: '金鑰不落地', body: '自備的 API 金鑰只在當次請求使用，不寫進資料庫，也不寫進日誌。' },
      { title: '開源 AGPL-3.0', body: '原始碼全部公開，歡迎檢查、修改和自行部署。' },
    ],
  },
  tech: {
    kicker: '給工程師',
    title: '一個 Worker，部署在邊緣',
    body: '產品網站、App、文件和 API 都由同一個 Cloudflare Worker 提供。',
    stack: ['Cloudflare Workers', 'D1', 'R2', 'Workers AI', 'Astro', 'React', 'Hono', 'TypeScript'],
    docs: '讀技術文件',
  },
  final: {
    title: '天亮之前，有人陪著。',
    body: '用小盧的示範資料，看看照護圈怎麼運作。',
  },
  footer: {
    tagline: '口袋裡的 AI 個案管理師。',
    disclaimer:
      'WannaLive 不是醫療器材，不提供診斷或治療建議。身體有任何不適，請聯絡你的醫療團隊；發燒、喘、流血不止請立即就醫。',
    care: {
      lead: 'WannaLive 陪你記得、提醒、整理，但它不是醫療器材，不做診斷，也不給治療建議。',
      normal: '身體不舒服時，先聯絡你的醫療團隊。',
      urgent: '出現這些狀況，請立即就醫：',
      signs: ['發燒', '呼吸喘', '流血不止'],
    },
    license: '以 AGPL-3.0 授權開源',
    links: { app: 'App', docs: '文件', github: 'GitHub' },
  },
  notFound: {
    title: '這一頁還沒天亮',
    body: '找不到這個網址。回首頁，或直接開始體驗。',
    home: '回首頁',
  },
};

type Dict = typeof zh;

const en: Dict = {
  meta: {
    title: 'WannaLive | A care manager in your pocket',
    description:
      'Lu spent three stays in hospital in one year. WannaLive remembers the pills, the meals and the reactions, and brings family, friends and clinicians into one care circle. AI remembers, reminds and translates; the feeling always comes from people.',
    ogAlt: 'WannaLive: Every day you choose to live, someone remembers.',
  },
  skip: 'Skip to content',
  nav: { story: 'Story', solution: 'Why', features: 'Features', circle: 'Care circle', principle: 'Principle', tech: 'Tech' },
  cta: { start: 'Try the demo', docs: 'Docs', story: "Read Lu's story", deck: 'View the pitch deck', github: 'Source on GitHub' },
  theme: { label: 'Theme', light: 'Morning', dark: 'Before dawn', system: 'System' },
  langSwitch: { zh: '中文', en: 'EN', label: 'Language' },
  hero: {
    eyebrow: 'An AI care manager in your pocket',
    title: ['Every day you choose to live,', 'someone remembers.'],
    sub: 'WannaLive keeps track of every pill, every meal and every reaction, and brings family, friends, case managers and doctors into one care circle.',
    principle: 'AI remembers, reminds and translates. The feeling always comes from people.',
    scroll: "Lu's year, below",
  },
  story: {
    kicker: 'A real story, de-identified',
    title: "This is Lu's year",
    intro:
      'Lu is a university student and one of our teammates. In August 2025 Lu was diagnosed with Philadelphia chromosome-positive acute lymphoblastic leukaemia (Ph+ ALL) and spent three stays in hospital within a year. Everything below comes from Lu’s own records and notes, shared under a pseudonym with consent.',
    timelineLabel: 'Journey timeline',
    timeline: [
      { date: '2025-08-27', title: 'First admission, diagnosis', detail: 'A stack of research and genetic-testing consents; diagnosed with Ph+ ALL.', tone: 'alert' },
      { date: '2025-09-03', title: 'Induction chemotherapy', detail: 'Chemo plus a targeted drug, with white-cell boosters (G-CSF).', tone: 'muted' },
      { date: '2025-10-05', title: 'First whole-body reaction', detail: 'Hives from neck to thighs, the day after a long-acting G-CSF shot.', tone: 'rose' },
      { date: '2025-11-25', title: 'Second admission', detail: 'Consolidation Course A on 2 Dec, Course B on 18 Dec.', tone: 'muted' },
      { date: '2025-12-05', title: 'Second whole-body reaction', detail: 'Again, the day after the shot.', tone: 'rose' },
      { date: '2026-01-11', title: 'Discharged', detail: 'Daily targeted pill begins.', tone: 'gold' },
      { date: '2026-02-06', title: 'Third admission', detail: 'Consolidation Course A on 7 Feb, conditioning chemotherapy on 3 Mar.', tone: 'muted' },
      { date: '2026-03-11', title: 'Matched stem-cell transplant', detail: 'Isolation room. White cells fell to 20.', tone: 'sunrise' },
      { date: '2026-03-21', title: 'Counts recovering', detail: 'WBC 340 on D+10, 5,100 on D+12.', tone: 'leaf' },
      { date: '2026-04-07', title: 'Follow-up and maintenance', detail: 'One targeted pill a day.', tone: 'leaf' },
    ],
    allergy: {
      kicker: 'Drawn by hand',
      title: 'Allergies the chart doesn’t keep, Lu keeps himself',
      body:
        'Both whole-body reactions came the day after a long-acting G-CSF injection. Lu drew the dates out on paper, box by box, and the pattern showed up. As he explains it, a transplant was coming and his allergens would change afterwards, so these reactions were never entered in his chart.',
      inject: 'Long-acting G-CSF injection',
      react: 'Whole-body hives, diarrhoea',
      rx: 'The doctor’s advice',
      rxValue: 'Fine, as long as it isn’t anaphylaxis',
      note: 'With nothing in the chart, this hand-drawn page is the only record. WannaLive turns it into an allergy summary you can show anytime.',
    },
    curve: {
      kicker: 'The rebirth curve',
      title: 'From 20 back to 5,100',
      body: 'Four days after the transplant, white cells dropped to 20 per microlitre, close to zero. They started climbing on day 10 and reached 5,100 on day 12.',
      unit: 'WBC /µL',
      axis: 'Days after transplant',
      low: 'Low 20',
      day: 'D',
    },
    pill: {
      kicker: 'Now',
      title: 'One pill a day, to stay alive',
      amount: 'NT$2,009',
      per: 'per day',
      body: 'After the transplant Lu takes one targeted pill a day. 21 pills cost NT$42,189 out of pocket: NT$2,009 each, not covered by national health insurance. That is about NT$730,000 a year.',
      note: 'From the hospital’s itemised self-pay statement, November 2026.',
    },
    before: {
      kicker: 'Before the diagnosis',
      title: 'Four months, six places, ten visits',
      stripLabel: 'Ten visits from April to August 2025; an enlarged spleen found on 25 August; admitted and diagnosed on 27 August',
      months: ['Apr', 'May', 'Jun', 'Jul', 'Aug'],
      body: 'From April to August 2025, Lu saw general clinics, orthopaedists, a Chinese-medicine clinic and hospital outpatients for rib pain, back pain and sciatica. On 25 August a clinic found an enlarged spleen; two days later he was admitted and diagnosed. Those ten records sat in six different places, and each visit saw only part of the picture.',
      note: 'From the NHI health passbook outpatient records. Clinic names are withheld.',
    },
    bill: {
      kicker: 'The first hospital bill',
      title: 'Insurance paid most of it. The family still paid NT$188,000',
      days: '54 days',
      total: 'NT$187,913',
      ward: 'Ward room (self-pay)',
      other: 'Tests, supplies, drugs, certificates',
      body: 'Insurance covered about 688,000 points with no co-pay. Of the NT$187,913 the family paid, NT$180,000 was the ward room, billed in five instalments. Before chemo Lu also paid NT$12,000 to freeze sperm, and a family member had a blood test for matching.',
      note: 'From 9 ER and inpatient receipts, payment notices and the discharge notice.',
    },
  },
  problem: {
    kicker: 'What we saw',
    title: 'The hardest part is often the paperwork nobody puts together',
    items: [
      {
        problem: 'Lots of sheets, and they disagree',
        problemBody: 'The discharge sheet said “no dietary restrictions”. The drug leaflets listed grapefruit, raw food, alcohol and herbal remedies.',
        solution: 'Side by side, with conflicts flagged',
        solutionBody: 'Discharge notes, prescriptions and leaflets become one list. Where they disagree, WannaLive flags it so you can ask at the next visit.',
      },
      {
        problem: 'Family never know when to reach out',
        problemBody: 'Afraid of intruding, afraid of missing the moment. During transplant isolation, they want to help and don’t know how.',
        solution: 'The circle tells everyone what helps now',
        solutionBody: 'Based on where the patient is in treatment, family and friends get a nudge: leave a message, give a call, or let them rest today.',
      },
      {
        problem: 'Case managers carry too many patients',
        problemBody: 'Every check-in means digging through records again, and follow-ups slip.',
        solution: 'AI drafts, a person decides',
        solutionBody: 'Assist mode summarises recent changes, lists what to ask and drafts advice. The human case manager decides whether it goes out.',
      },
    ],
  },
  features: {
    kicker: 'Features',
    title: 'One app that remembers the small things in care',
    items: [
      { icon: 'pill', title: 'Medication reminders', body: 'Daily dose times from the prescription. Missed one? It tells you whether you can still take it, using the hospital leaflet’s rule. It never tells you to double up.', tag: '8 discharge meds' },
      { icon: 'bowl', title: 'Inpatient nutrition', body: 'A day of meals planned around restrictions, preferences and the current phase of treatment, with a nudge at mealtime.', tag: 'Small, frequent meals' },
      { icon: 'note', title: 'Allergy & symptom journal', body: 'Log symptoms and photos as they happen. WannaLive turns them into a one-page allergy summary for the doctor.', tag: 'One-page summary' },
      { icon: 'route', title: 'Journey timeline', body: 'Diagnosis, chemo, transplant, discharge on one line, with blood counts alongside.', tag: 'Rebirth curve' },
      { icon: 'coin', title: 'Care-cost estimator', body: 'Lays out medicines, hospital stays and travel so the family can plan ahead.', tag: 'An estimate, not a quote' },
      { icon: 'chat', title: 'AI case manager', body: 'Explains orders and leaflets in plain words. Free models by default, or bring your own key. Red-flag symptoms get “seek care now” as the first line.', tag: 'Free models' },
      { icon: 'clip', title: 'Assist mode', body: 'Prepares a patient summary and follow-up list for a human case manager. Nothing is sent until they approve it.', tag: 'Human in the loop' },
      { icon: 'heart', title: 'Message wall', body: 'Family and friends write what they want to say, and choose when it arrives: transplant day, discharge day.', tag: 'At the right moment' },
    ],
  },
  roles: {
    kicker: 'Care circle',
    title: 'One patient. Everyone sees what they need.',
    body: 'The patient decides who sees what. Switch roles:',
    list: [
      { id: 'patient', label: 'Patient', who: 'Lu', items: ['08:00 Ponatinib 15mg, not taken yet', 'Lunch: light and small, no grapefruit', 'Mum left you a note on the wall'] },
      { id: 'family', label: 'Family', who: 'Mum', items: ['Lu has taken today’s meds', 'Good night for a video call: Lu is stable', 'Fast for 8 hours before next week’s visit'] },
      { id: 'case_manager', label: 'Case manager', who: 'Case manager', items: ['AI draft: follow up on the 12/05 reaction', 'Mood down over 7 days, suggest a call', 'Sent to the patient only after you approve'] },
      { id: 'doctor', label: 'Doctor', who: 'Attending', items: ['One-page allergy summary: 2 events, both after injection', 'Latest WBC 5,100 (D+12)', '8 current medicines'] },
      { id: 'caregiver', label: 'Caregiver', who: 'Caregiver', items: ['3 dose times today', 'Dinner plan is ready', 'Fever or chills: seek care now'] },
      { id: 'friend', label: 'Friend', who: 'Classmate', items: ['Lu’s mood this week: getting better', 'Your note arrives on transplant day', 'No medical records, only mood'] },
    ],
    note: 'Screens show demo data.',
  },
  human: {
    kicker: 'The feeling comes from people',
    quote: ['AI remembers, reminds and translates.', 'The feeling always comes from people.'],
    body:
      'WannaLive never writes on the family’s behalf. The AI reminds Mum that today is transplant day and a message would help, then delivers her words to Lu at the right moment.',
    wall: [
      { from: 'Mum', when: 'Transplant day, D0', text: 'We’re all right outside, waiting for you.' },
      { from: 'Classmate', when: 'Discharge day', text: 'Your seat is still here.' },
      { from: 'Club friend', when: 'D+12', text: 'Heard your white cells are back!' },
    ],
    wallNote: 'Sample messages, not real conversations.',
  },
  trust: {
    kicker: 'Boundaries',
    title: 'What we do, and what we don’t',
    items: [
      { title: 'Not a medical device', body: 'No diagnosis, no dose changes. Every AI reply is labelled “AI-generated, not medical advice”.' },
      { title: 'Real data, de-identified', body: 'Demo data comes from Lu’s own records with names, record numbers and clinicians removed, shared under a pseudonym with consent.' },
      { title: 'Free models by default', body: 'Runs on Cloudflare Workers AI out of the box. No payment needed.' },
      { title: 'Keys never stored', body: 'A key you bring is used for that one request. It is never written to the database or to logs.' },
      { title: 'Open source, AGPL-3.0', body: 'All the code is public. Read it, change it, host it yourself.' },
    ],
  },
  tech: {
    kicker: 'For engineers',
    title: 'One Worker, on the edge',
    body: 'Marketing site, app, docs and API are all served by a single Cloudflare Worker.',
    stack: ['Cloudflare Workers', 'D1', 'R2', 'Workers AI', 'Astro', 'React', 'Hono', 'TypeScript'],
    docs: 'Read the tech docs',
  },
  final: {
    title: 'Someone stays with you until morning.',
    body: "Open the demo with Lu's data and see how the care circle works.",
  },
  footer: {
    tagline: 'An AI care manager in your pocket.',
    disclaimer:
      'WannaLive is not a medical device and does not diagnose or recommend treatment. If you feel unwell, contact your care team. For fever, breathlessness or bleeding that won’t stop, seek care immediately.',
    care: {
      lead: 'WannaLive helps you remember, get reminders and make sense of things. It is not a medical device and does not diagnose or recommend treatment.',
      normal: 'If you feel unwell, contact your care team first.',
      urgent: 'Seek care right away for:',
      signs: ['Fever', 'Breathlessness', 'Bleeding that won’t stop'],
    },
    license: 'Open source under AGPL-3.0',
    links: { app: 'App', docs: 'Docs', github: 'GitHub' },
  },
  notFound: {
    title: 'The sun hasn’t risen on this page yet',
    body: 'We couldn’t find that address. Head home, or jump into the demo.',
    home: 'Home',
  },
};

export const dict: Record<Lang, Dict> = { 'zh-TW': zh, en };
export const t = (lang: Lang) => dict[lang];
export const homeHref = (lang: Lang) => (lang === 'en' ? '/en/' : '/');

// 重生曲線（移植後白血球），取自 xiaolu.json bloodCounts.series
export const WBC_SERIES = [
  { day: -1, wbc: 5420 },
  { day: 0, wbc: 1080 },
  { day: 2, wbc: 60 },
  { day: 4, wbc: 20 },
  { day: 8, wbc: 20 },
  { day: 9, wbc: 40 },
  { day: 10, wbc: 340 },
  { day: 11, wbc: 1830 },
  { day: 12, wbc: 5100 },
];
