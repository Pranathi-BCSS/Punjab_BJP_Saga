const MasterCalendarEvent = require('../models/MasterCalendarEvent');

// ── Seed data: recurring Punjab monitoring calendar ──────────────────
// Fixed-date state observances are exact; lunar/Nanakshahi festivals carry
// "Date varies each year" and should be re-dated annually by an operator. The
// client is the BJP in Punjab (in opposition to the AAP government of Chief
// Minister Bhagwant Mann). The AAP government's dates are kept because the
// client monitors and counters them; BJP, SAD and Congress dates drive the
// conversation around the government. Keywords
// are given in English, Gurmukhi (Punjabi) and Devanagari (Hindi).
const RECURRING_SEED = [
  { slNo: 1, occasion: 'New Year celebrations', date: '1 January', monitoringRange: '30 Dec – 2 Jan', keywords: 'New Year, ਨਵਾਂ ਸਾਲ, नया साल, drunk driving, crowd, traffic, Chandigarh, Ludhiana, Amritsar', remarks: 'Law & order — city crowds' },
  { slNo: 2, occasion: 'Lohri', date: '13 January', monitoringRange: '12 Jan – 14 Jan', keywords: 'Lohri, ਲੋਹੜੀ, लोहड़ी, bonfire, Chinese dor, ਚਾਈਨਾ ਡੋਰ, kite string injuries', remarks: 'Chinese (synthetic) kite-string ban enforcement and injuries are a recurring story' },
  { slNo: 3, occasion: 'Maghi — Mela Maghi, Sri Muktsar Sahib (political conferences)', date: '14 January', monitoringRange: '13 Jan – 15 Jan', keywords: 'Maghi, ਮਾਘੀ, माघी मेला, Mela Maghi, Sri Muktsar Sahib, ਸ੍ਰੀ ਮੁਕਤਸਰ ਸਾਹਿਬ, Chali Mukte, political conference, ਸਿਆਸੀ ਕਾਨਫਰੰਸ', remarks: 'Parties hold rival political conferences at the mela — speeches by the CM and opposition leaders' },
  { slNo: 4, occasion: 'Republic Day', date: '26 January', monitoringRange: '25 Jan – 27 Jan', keywords: 'Republic Day, ਗਣਤੰਤਰ ਦਿਵਸ, गणतंत्र दिवस, tableau, Punjab tableau, Governor, flag hoisting', remarks: 'State function — speeches by the Governor and CM; tableau selection has been contested with the Centre' },
  { slNo: 5, occasion: 'Basant Panchami', date: 'January/February', monitoringRange: '± 2 days', keywords: 'Basant Panchami, ਬਸੰਤ ਪੰਚਮੀ, बसंत पंचमी, kite flying, Chinese dor, ਪਤੰਗ', remarks: 'Kite-string injuries and enforcement — date varies' },
  { slNo: 6, occasion: 'Guru Ravidas Jayanti', date: 'February (Magh Purnima)', monitoringRange: '± 2 days', keywords: 'Guru Ravidas Jayanti, ਗੁਰੂ ਰਵਿਦਾਸ ਜਯੰਤੀ, रविदास जयंती, Dera Sachkhand Ballan, ਡੇਰਾ ਸੱਚਖੰਡ ਬੱਲਾਂ, Doaba, Dalit', remarks: 'Doaba Dalit politics — leaders of every party visit Ballan; date varies' },
  { slNo: 7, occasion: 'Punjab Vidhan Sabha — Budget Session', date: 'February – March', monitoringRange: 'Session duration', keywords: 'Punjab budget, ਪੰਜਾਬ ਬਜਟ, पंजाब बजट, Vidhan Sabha, ਵਿਧਾਨ ਸਭਾ, Governor address, walkout, debt, Harpal Cheema', remarks: 'Date varies each year — debt and the ₹1,000-a-month payment to women (Mawan Dheeyan Satkar) dominate the debate' },
  { slNo: 8, occasion: '2022 Assembly election results anniversary', date: '10 March', monitoringRange: '9 Mar – 11 Mar', keywords: 'AAP 92 seats, ਆਮ ਆਦਮੀ ਪਾਰਟੀ, आम आदमी पार्टी, Punjab results anniversary, badlav, ਬਦਲਾਅ', remarks: 'Client milestone — AAP won 92 of 117 seats' },
  { slNo: 9, occasion: 'Hola Mohalla, Sri Anandpur Sahib', date: 'March (day after Holi)', monitoringRange: '3 days', keywords: 'Hola Mohalla, ਹੋਲਾ ਮਹੱਲਾ, होला मोहल्ला, Anandpur Sahib, ਅਨੰਦਪੁਰ ਸਾਹਿਬ, Nihang, ਨਿਹੰਗ, crowd, traffic', remarks: 'Large congregation — Nihang processions and crowd management; date varies' },
  { slNo: 10, occasion: 'Holi', date: 'March', monitoringRange: '± 2 days', keywords: 'Holi, ਹੋਲੀ, होली, colours, celebration', remarks: 'Date varies each year' },
  { slNo: 11, occasion: 'AAP government anniversary (CM Bhagwant Mann sworn in at Khatkar Kalan, 16 March 2022)', date: '16 March', monitoringRange: '15 Mar – 17 Mar', keywords: 'Mann government anniversary, ਮਾਨ ਸਰਕਾਰ, मान सरकार, report card, ਰਿਪੋਰਟ ਕਾਰਡ, Khatkar Kalan, opposition criticism', remarks: 'Client leadership — report-card claims and opposition counter-campaigns' },
  { slNo: 12, occasion: 'Shaheedi Diwas — Bhagat Singh, Rajguru and Sukhdev', date: '23 March', monitoringRange: '22 Mar – 24 Mar', keywords: 'Shaheed Bhagat Singh, ਸ਼ਹੀਦ ਭਗਤ ਸਿੰਘ, शहीद भगत सिंह, Shaheedi Diwas, ਸ਼ਹੀਦੀ ਦਿਵਸ, Hussainiwala, ਹੁਸੈਨੀਵਾਲਾ, Khatkar Kalan, Rajguru, Sukhdev', remarks: 'State holiday — CM and party leaders pay tribute at Hussainiwala / Khatkar Kalan' },
  { slNo: 13, occasion: 'Jallianwala Bagh massacre anniversary', date: '13 April', monitoringRange: '12 Apr – 14 Apr', keywords: 'Jallianwala Bagh, ਜਲ੍ਹਿਆਂਵਾਲਾ ਬਾਗ, जलियांवाला बाग, Amritsar, martyrs', remarks: 'Tributes in Amritsar — coincides with Vaisakhi' },
  { slNo: 14, occasion: 'Vaisakhi / Baisakhi and Khalsa Sajna Diwas', date: '13/14 April', monitoringRange: '12 Apr – 15 Apr', keywords: 'Vaisakhi, ਵਿਸਾਖੀ, बैसाखी, Khalsa Sajna Diwas, ਖ਼ਾਲਸਾ ਸਾਜਨਾ ਦਿਵਸ, Talwandi Sabo, Damdama Sahib, Anandpur Sahib, wheat harvest, ਕਣਕ', remarks: 'High priority — Sikh jathas to Pakistan gurdwaras and wheat procurement start the same week' },
  { slNo: 15, occasion: 'Dr. B.R. Ambedkar Jayanti', date: '14 April', monitoringRange: '13 Apr – 15 Apr', keywords: 'Ambedkar Jayanti, ਡਾ. ਅੰਬੇਡਕਰ ਜਯੰਤੀ, आंबेडकर जयंती, Dalit, reservation, ਰਾਖਵਾਂਕਰਨ, Constitution', remarks: 'Punjab has the highest Scheduled Caste share of any state — Dalit outreach by every party' },
  { slNo: 16, occasion: 'Rabi (wheat) procurement season', date: 'April – May', monitoringRange: 'Whole season', keywords: 'wheat procurement, ਕਣਕ ਦੀ ਖਰੀਦ, गेहूं खरीद, mandi, ਮੰਡੀ, MSP, lifting, payment delay, arhtiyas, ਆੜ੍ਹਤੀਏ', remarks: 'Mandi arrangements, lifting delays and payments drive farmer criticism' },
  { slNo: 17, occasion: 'Parkash Singh Badal death anniversary', date: '25 April', monitoringRange: '24 Apr – 26 Apr', keywords: 'Parkash Singh Badal, ਪ੍ਰਕਾਸ਼ ਸਿੰਘ ਬਾਦਲ, प्रकाश सिंह बादल, barsi, ਬਰਸੀ, Shiromani Akali Dal, Sukhbir Badal, Badal village', remarks: 'Opposition (SAD) mobilisation date — former CM died 25 April 2023' },
  { slNo: 18, occasion: 'Sidhu Moosewala death anniversary', date: '29 May', monitoringRange: '28 May – 30 May', keywords: 'Sidhu Moosewala, ਸਿੱਧੂ ਮੂਸੇਵਾਲਾ, सिद्धू मूसेवाला, Justice for Sidhu, Mansa, gangsters, ਗੈਂਗਸਟਰ, Balkaur Singh', remarks: 'Very high social-media volume — gangster and law-and-order criticism of the government' },
  { slNo: 19, occasion: 'Shaheedi Purab of Guru Arjan Dev', date: 'May/June', monitoringRange: '± 2 days', keywords: 'Guru Arjan Dev, ਗੁਰੂ ਅਰਜਨ ਦੇਵ, गुरु अर्जन देव, Shaheedi Purab, ਸ਼ਹੀਦੀ ਪੁਰਬ, chhabeel, ਛਬੀਲ', remarks: 'Chhabeels on highways — traffic; date varies' },
  { slNo: 20, occasion: 'Operation Blue Star anniversary (Ghallughara Diwas)', date: '6 June', monitoringRange: '1 Jun – 7 Jun', keywords: 'Operation Blue Star, ਘੱਲੂਘਾਰਾ ਦਿਵਸ, ऑपरेशन ब्लू स्टार, Ghallughara, Akal Takht, ਅਕਾਲ ਤਖ਼ਤ, Golden Temple, Amritsar bandh, Khalistan slogans', remarks: 'Highly sensitive — Amritsar bandh calls, slogans at the Akal Takht, heavy police deployment' },
  { slNo: 21, occasion: 'Paddy transplanting season', date: 'June – July', monitoringRange: 'Whole season', keywords: 'paddy transplanting, ਝੋਨੇ ਦੀ ਲਵਾਈ, धान रोपाई, power supply, ਬਿਜਲੀ ਸਪਲਾਈ, 8 hours supply, groundwater, PSPCL, labour shortage', remarks: 'Farm power supply and power cuts are the main criticism of the season' },
  { slNo: 22, occasion: 'Monsoon — floods (Sutlej, Beas, Ravi, Ghaggar)', date: 'July – September', monitoringRange: 'Whole season', keywords: 'Punjab floods, ਹੜ੍ਹ, बाढ़, Sutlej, Beas, Ravi, Ghaggar, BBMB, Bhakra, Pong dam, dhussi bundh, relief, girdawari, ਗਿਰਦਾਵਰੀ, compensation', remarks: 'Relief, girdawari and compensation are scrutinised — BBMB dam releases become a Centre–state issue' },
  { slNo: 23, occasion: 'Teeyan (Teej) festival', date: 'July – August', monitoringRange: 'Sawan month', keywords: 'Teeyan, ਤੀਆਂ, तीज, Teej, giddha, ਗਿੱਧਾ, women', remarks: 'Women\'s festival — government and party Teeyan events; date varies' },
  { slNo: 24, occasion: 'Shaheed Udham Singh martyrdom day', date: '31 July', monitoringRange: '30 Jul – 1 Aug', keywords: 'Shaheed Udham Singh, ਸ਼ਹੀਦ ਊਧਮ ਸਿੰਘ, शहीद उधम सिंह, Sunam, ਸੁਨਾਮ, martyrdom', remarks: 'State function at Sunam (Sangrur district, the CM\'s home district)' },
  { slNo: 25, occasion: 'Independence Day', date: '15 August', monitoringRange: '14 Aug – 16 Aug', keywords: 'Independence Day, ਆਜ਼ਾਦੀ ਦਿਹਾੜਾ, स्वतंत्रता दिवस, flag hoisting, Har Ghar Tiranga, Partition, ਵੰਡ', remarks: 'State function — CM hoists the flag; Partition remembrance' },
  { slNo: 26, occasion: 'Arvind Kejriwal birthday', date: '16 August', monitoringRange: '15 Aug – 17 Aug', keywords: 'Arvind Kejriwal birthday, ਅਰਵਿੰਦ ਕੇਜਰੀਵਾਲ, अरविंद केजरीवाल, AAP national convenor, HBD Kejriwal', remarks: 'Client party\'s national convenor — AAP social-media push; opposition "remote control" jibes' },
  { slNo: 27, occasion: 'Shaheed Bhagat Singh birth anniversary', date: '28 September', monitoringRange: '27 Sep – 29 Sep', keywords: 'Bhagat Singh Jayanti, ਸ਼ਹੀਦ ਭਗਤ ਸਿੰਘ ਜਨਮ ਦਿਹਾੜਾ, भगत सिंह जयंती, Khatkar Kalan, ਖਟਕੜ ਕਲਾਂ, Inquilab Zindabad', remarks: 'State function at Khatkar Kalan — the AAP government\'s signature commemoration' },
  { slNo: 28, occasion: 'Gandhi Jayanti', date: '2 October', monitoringRange: '1 Oct – 3 Oct', keywords: 'Gandhi Jayanti, ਗਾਂਧੀ ਜਯੰਤੀ, गांधी जयंती, Mahatma Gandhi', remarks: '' },
  { slNo: 29, occasion: 'Kharif (paddy) procurement and stubble-burning season', date: 'October – November', monitoringRange: 'Whole season', keywords: 'paddy procurement, ਝੋਨੇ ਦੀ ਖਰੀਦ, धान खरीद, stubble burning, ਪਰਾਲੀ, पराली, farm fires, DAP shortage, lifting, millers, AQI Delhi', remarks: 'Highest farmer-criticism season — procurement delays, DAP shortages and stubble-burning blame from Delhi/Centre' },
  { slNo: 30, occasion: 'Dussehra', date: 'October', monitoringRange: '± 2 days', keywords: 'Dussehra, ਦੁਸਹਿਰਾ, दशहरा, Ravan dahan, crowd, Amritsar train tragedy', remarks: 'Crowd safety — date varies' },
  { slNo: 31, occasion: 'Bhagwan Valmiki Jayanti', date: 'October (Ashvin Purnima)', monitoringRange: '± 2 days', keywords: 'Valmiki Jayanti, ਭਗਵਾਨ ਵਾਲਮੀਕਿ ਜਯੰਤੀ, वाल्मीकि जयंती, Ram Tirath, Amritsar, Dalit', remarks: 'State function at Bhagwan Valmiki Tirath Sthal, Amritsar — date varies' },
  { slNo: 32, occasion: 'Chief Minister Bhagwant Mann birthday', date: '17 October', monitoringRange: '16 Oct – 18 Oct', keywords: 'Bhagwant Mann birthday, ਭਗਵੰਤ ਮਾਨ ਜਨਮ ਦਿਨ, भगवंत मान जन्मदिन, CM Mann, HBD Bhagwant Mann, Satauj', remarks: 'Client leader — highest-volume day of the year for the client' },
  { slNo: 33, occasion: 'Diwali and Bandi Chhor Divas', date: 'October/November', monitoringRange: '± 2 days', keywords: 'Diwali, ਦੀਵਾਲੀ, दिवाली, Bandi Chhor Divas, ਬੰਦੀ ਛੋੜ ਦਿਵਸ, Golden Temple, firecrackers, pollution, fire accidents', remarks: 'Firecracker rules and air quality — date varies' },
  { slNo: 34, occasion: 'Punjab Day / Punjabi Suba Diwas', date: '1 November', monitoringRange: '31 Oct – 2 Nov', keywords: 'Punjab Day, ਪੰਜਾਬ ਦਿਵਸ, पंजाब दिवस, Punjabi Suba, ਪੰਜਾਬੀ ਸੂਬਾ, 1 November 1966, Chandigarh, river waters', remarks: 'State formation (1966) — Chandigarh and river-water grievances resurface' },
  { slNo: 35, occasion: '1984 anti-Sikh violence anniversary', date: '1 – 3 November', monitoringRange: '31 Oct – 4 Nov', keywords: '1984, ਸਿੱਖ ਕਤਲੇਆਮ, 1984 सिख दंगे, Sikh genocide, justice, Sajjan Kumar, Congress', remarks: 'Sensitive — anti-Congress campaigns and demands for justice' },
  { slNo: 36, occasion: 'Guru Nanak Dev Ji Gurpurab (Parkash Purab)', date: 'November (Kartik Purnima)', monitoringRange: '± 2 days', keywords: 'Gurpurab, ਗੁਰਪੁਰਬ, गुरु नानक जयंती, Guru Nanak Dev, ਗੁਰੂ ਨਾਨਕ ਦੇਵ, Parkash Purab, Kartarpur corridor, ਕਰਤਾਰਪੁਰ ਲਾਂਘਾ, Sultanpur Lodhi, nagar kirtan', remarks: 'High priority — Kartarpur corridor status and Sikh jathas to Pakistan; date varies' },
  { slNo: 37, occasion: 'Shaheedi Purab of Guru Tegh Bahadur', date: 'November – December', monitoringRange: '± 2 days', keywords: 'Guru Tegh Bahadur, ਗੁਰੂ ਤੇਗ ਬਹਾਦਰ, गुरु तेग बहादुर, Shaheedi Purab, ਸ਼ਹੀਦੀ ਪੁਰਬ, Anandpur Sahib, Hind di Chadar', remarks: 'State-level commemorations at Sri Anandpur Sahib — date varies' },
  { slNo: 38, occasion: 'AAP Foundation Day and Constitution Day', date: '26 November', monitoringRange: '25 Nov – 27 Nov', keywords: 'AAP Foundation Day, ਆਮ ਆਦਮੀ ਪਾਰਟੀ ਸਥਾਪਨਾ ਦਿਵਸ, आप स्थापना दिवस, Constitution Day, ਸੰਵਿਧਾਨ ਦਿਵਸ, Kisan Andolan anniversary', remarks: 'Client party founded 26 Nov 2012; also the anniversary of the 2020 Delhi Chalo farmers\' march' },
  { slNo: 39, occasion: 'Punjab Vidhan Sabha — Monsoon/Winter Session and special sessions', date: 'September – December', monitoringRange: 'Session duration', keywords: 'Punjab Vidhan Sabha session, ਵਿਧਾਨ ਸਭਾ ਸੈਸ਼ਨ, विधानसभा सत्र, special session, SYL resolution, BBMB, walkout, Partap Singh Bajwa', remarks: 'Date varies each year — special sessions on SYL, BBMB and Chandigarh are common' },
  { slNo: 40, occasion: 'Christmas', date: '25 December', monitoringRange: '24 Dec – 26 Dec', keywords: 'Christmas, ਕ੍ਰਿਸਮਸ, क्रिसमस, church, conversion, ਧਰਮ ਪਰਿਵਰਤਨ, धर्मांतरण, Gurdaspur', remarks: 'Religious sensitivity — conversion debate in the Majha border districts' },
  { slNo: 41, occasion: 'Shaheedi Jor Mel, Fatehgarh Sahib (Chaar Sahibzade) and Veer Bal Diwas', date: '25 – 27 December', monitoringRange: '20 Dec – 28 Dec', keywords: 'Shaheedi Jor Mel, ਸ਼ਹੀਦੀ ਜੋੜ ਮੇਲ, शहीदी जोड़ मेल, Fatehgarh Sahib, ਫ਼ਤਹਿਗੜ੍ਹ ਸਾਹਿਬ, Sahibzade, ਸਾਹਿਬਜ਼ਾਦੇ, Veer Bal Diwas, वीर बाल दिवस, Mata Gujri', remarks: 'Mourning period — the name "Veer Bal Diwas" (set by the Union government) is contested by Sikh bodies' },
];

// Ensure recurring seed events exist in the DB (replaces old data with updated list)
const seedRecurringEvents = async () => {
  try {
    // Remove old seed data and re-insert the current seed list
    const existing = await MasterCalendarEvent.find({ isRecurring: true, createdBy: 'system' });
    const existingSlNos = new Set(existing.map(e => e.slNo));
    const seedSlNos = new Set(RECURRING_SEED.map(e => e.slNo));

    // Delete old system events whose slNo no longer exists in seed
    for (const evt of existing) {
      if (!seedSlNos.has(evt.slNo)) {
        await MasterCalendarEvent.deleteOne({ _id: evt._id });
      }
    }

    // Upsert all seed events
    for (const evt of RECURRING_SEED) {
      await MasterCalendarEvent.findOneAndUpdate(
        { isRecurring: true, slNo: evt.slNo },
        { $set: { ...evt, isRecurring: true, createdBy: 'system' } },
        { upsert: true, new: true }
      );
    }
    console.log(`[MasterCalendar] ${RECURRING_SEED.length} Punjab recurring events seeded`);
  } catch (err) {
    console.error('[MasterCalendar] Seed error:', err.message);
  }
};

// ── CRUD controllers ──────────────────────────────────────

const listEvents = async (req, res) => {
  try {
    const { recurring } = req.query;
    const query = {};
    if (recurring === 'true') query.isRecurring = true;
    else if (recurring === 'false') query.isRecurring = false;

    const events = await MasterCalendarEvent.find(query).sort({ slNo: 1, createdAt: -1 });
    res.json(events);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createEvent = async (req, res) => {
  try {
    const { occasion, date, monitoringRange, keywords, remarks, isRecurring } = req.body;
    if (!occasion || !date) {
      return res.status(400).json({ message: 'Occasion and date are required' });
    }

    // Auto-assign slNo
    const maxDoc = await MasterCalendarEvent.findOne({ isRecurring: !!isRecurring })
      .sort({ slNo: -1 }).select('slNo').lean();
    const slNo = (maxDoc?.slNo || 0) + 1;

    const event = await MasterCalendarEvent.create({
      slNo,
      occasion,
      date,
      monitoringRange: monitoringRange || '',
      keywords: keywords || '',
      remarks: remarks || '',
      isRecurring: !!isRecurring,
      createdBy: req.user?.email || 'unknown'
    });

    res.status(201).json(event);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const event = await MasterCalendarEvent.findOne({ id });
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const allowedFields = ['occasion', 'date', 'monitoringRange', 'keywords', 'remarks'];
    for (const field of allowedFields) {
      if (updates[field] !== undefined) event[field] = updates[field];
    }
    await event.save();
    res.json(event);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const event = await MasterCalendarEvent.findOne({ id });
    if (!event) return res.status(404).json({ message: 'Event not found' });

    await MasterCalendarEvent.deleteOne({ id });
    res.json({ message: 'Event deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  seedRecurringEvents,
  listEvents,
  createEvent,
  updateEvent,
  deleteEvent
};
