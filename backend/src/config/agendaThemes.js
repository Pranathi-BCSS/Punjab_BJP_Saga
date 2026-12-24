/**
 * agendaThemes — event and policy themes the topic classifier does not
 * separate out, matched on the post text (English, Gurmukhi Punjabi,
 * romanised Punjabi, Hindi).
 *
 * The classifier files posts under broad topics ("Governance & Administration",
 * "Agriculture & Farmers"). Reviewers ask what the conversation was actually
 * about — the drug drive, paddy procurement, gangster extortion calls, the SYL
 * canal, flood relief — so these are counted alongside the topics in the
 * client reports (services/politicalReportService). A post can match more than
 * one theme.
 *
 * `issue` groups critical posts into the grievance a reader recognises: the
 * classifier files the same unpaid-relief complaint under Agriculture,
 * Disaster Relief and Governance, so the report groups criticism by what the
 * post says (theme first, then topic). `owner` is the department that would
 * answer it. AAP governs Punjab alone, so every state department belongs to the
 * government the client opposes; reports print the party's own owner instead
 * (config/actionOwners.js). Issues the Centre answers say so.
 *
 * Patterns are deliberately specific: a theme that matches everything says
 * nothing. \b does not work on Gurmukhi script, so short Punjabi words are
 * matched with (?<![\u0A00-\u0A7F]) where a longer word could end in them, and
 * inflected stems list their endings (ਨਸ਼ਾ / ਨਸ਼ੇ / ਨਸ਼ਿਆਂ, but not ਨਸ਼ਟ
 * "destroyed"). Gurmukhi words are space-separated, so multi-word phrases
 * allow [\u200c\s]* between words. Themes with too few posts are dropped by the
 * report.
 *
 * Keywords tracked for each theme are in src/data/tracking_keywords.json.
 */
module.exports = [
    // Drugs: the "Udta Punjab" charge, chitta/heroin overdoses and the government's Yudh Nashian Virudh drive.
    { key: 'drugs', label: 'Drugs and the anti-drug drive', rx: /\bdrugs?\b|narcotic|chitta|heroin|overdose|\bnasha\b|nashe|nasheyan|udta ?punjab|yudh nash(ian|ean|eyan) virudh|de-?addiction|ਨਸ਼(ਾ|ੇ|ਿਆਂ|ੀ)|ਚਿੱਟ(ਾ|ੇ)|ਹੈਰੋਇਨ|ਓਵਰਡੋਜ਼|ਯੁੱਧ[\u200c\s]*ਨਸ਼ਿਆਂ[\u200c\s]*ਵਿਰੁੱਧ|ਨਸ਼ਾ[\u200c\s]*ਛੁਡਾਊ|नशा|नशे|चिट्टा|हेरोइन/i,
        issue: 'Drugs', owner: 'Home (Punjab Police) and Health departments' },
    // MSP, paddy/wheat procurement and lifting, mandis, farmer unions' protests (SKM, KMM; Shambhu/Khanauri borders).
    { key: 'farmers_msp', label: 'Farmers, MSP and procurement', rx: /\bMSP\b|minimum support price|procurement|paddy|wheat (purchase|lifting|arrival)|(paddy|grain) lifting|lifting of (paddy|grain)|\bmandis?\b|arhtiya|farmers'? (protest|agitation|union)|kisan (andolan|union|morcha)|\bSKM\b|\bKMM\b|shambhu|khanauri|ਐਮਐਸਪੀ|ਐੱਮਐੱਸਪੀ|ਝੋਨ(ਾ|ੇ)|ਮੰਡੀ|ਮੰਡੀਆਂ|ਕਣਕ[\u200c\s]*ਦੀ[\u200c\s]*ਖਰੀਦ|ਲਿਫਟਿੰਗ|ਆੜ੍ਹਤੀ|ਕਿਸਾਨ[\u200c\s]*(ਅੰਦੋਲਨ|ਮੋਰਚਾ|ਜਥੇਬੰਦੀ)|ਸ਼ੰਭੂ|ਖਨੌਰੀ|एमएसपी|धान|मंडी|किसान[\u200c\s]*आंदोलन/i,
        issue: 'Farmers, MSP and procurement', owner: 'Food & Civil Supplies and Agriculture departments; Union Agriculture and Food ministries' },
    { key: 'stubble', label: 'Stubble burning and air quality', rx: /stubble|parali|crop residue|farm fires?|ਪਰਾਲੀ|ਨਾੜ|पराली/i,
        issue: 'Stubble burning', owner: 'Agriculture department and Punjab Pollution Control Board' },
    { key: 'power', label: 'Power supply and free electricity', rx: /power ?cuts?|power outage|\bPSPCL\b|\bPSTCL\b|free (electricity|power|bijli)|300 units?|zero (electricity )?bill|smart meter|ਬਿਜਲੀ|ਪਾਵਰਕੌਮ|ਜ਼ੀਰੋ[\u200c\s]*ਬਿੱਲ|बिजली/i,
        issue: 'Power supply and free electricity', owner: 'Power department (PSPCL)' },
    { key: 'health', label: 'Health and Aam Aadmi Clinics', rx: /aam aadmi clinics?|mohalla clinics?|sehat bima|sehat card|civil hospital|government hospital|ਆਮ[\u200c\s]*ਆਦਮੀ[\u200c\s]*ਕਲੀਨਿਕ|ਸਿਹਤ[\u200c\s]*ਬੀਮਾ|ਸਿਹਤ[\u200c\s]*ਕਾਰਡ|ਸਿਵਲ[\u200c\s]*ਹਸਪਤਾਲ|ਸਰਕਾਰੀ[\u200c\s]*ਹਸਪਤਾਲ|आम आदमी क्लीनिक/i,
        issue: 'Health and clinics', owner: 'Health & Family Welfare department' },
    { key: 'education', label: 'Schools and teachers', rx: /schools? of eminence|government schools?|teachers?'? (recruitment|protest|transfer|shortage)|\bETT\b|computer teachers|ਸਕੂਲ[\u200c\s]*ਆਫ[਼]?[\u200c\s]*ਐਮੀਨੈਂਸ|ਸਰਕਾਰੀ[\u200c\s]*ਸਕੂਲ|ਅਧਿਆਪਕ|सरकारी स्कूल/i,
        issue: 'Education', owner: 'School Education department' },
    { key: 'jobs_recruitment', label: 'Jobs and recruitment', rx: /government jobs?|recruitment|unemploy|\bPPSC\b|\bPSSSB\b|naukri|appointment letters?|ਨੌਕਰੀ|ਨੌਕਰੀਆਂ|ਭਰਤੀ|ਬੇਰੁਜ਼ਗਾਰ|ਨਿਯੁਕਤੀ[\u200c\s]*ਪੱਤਰ|नौकरी|भर्ती|बेरोजगार/i,
        issue: 'Jobs and recruitment', owner: 'Personnel department and recruiting boards (PPSC, PSSSB)' },
    { key: 'law_order', label: 'Gangsters, extortion and law & order', rx: /gangsters?|extortion|ransom|shoot ?out|grenade|encounter|law (and|&) order|target(ed)? killing|ਗੈਂਗਸਟਰ|ਫ਼?ਿਰੌਤੀ|ਗੋਲੀਬਾਰੀ|ਐਨਕਾਊਂਟਰ|ਗ੍ਰਨੇਡ|ਕਾਨੂੰਨ[\u200c\s]*ਵਿਵਸਥਾ|ਅਮਨ[\u200c\s]*ਕਾਨੂੰਨ|गैंगस्टर|फिरौती|कानून व्यवस्था/i,
        issue: 'Law and order', owner: 'Home department (Punjab Police)' },
    { key: 'river_waters', label: 'SYL canal and river waters', rx: /\bSYL\b|satluj[- ]yamuna|sutlej[- ]yamuna|\bBBMB\b|bhakra|river waters?|riparian|water sharing|ਐਸਵਾਈਐਲ|ਐੱਸਵਾਈਐੱਲ|ਦਰਿਆਈ[\u200c\s]*ਪਾਣੀ|ਪਾਣੀਆਂ|ਬੀਬੀਐਮਬੀ|ਭਾਖੜਾ|एसवाईएल|भाखड़ा/i,
        issue: 'SYL and river waters', owner: 'Water Resources department' },
    { key: 'floods', label: 'Floods and relief', rx: /\bfloods?\b|flooding|ghaggar|dhussi|embankment breach|flood relief|girdawari|ਹੜ੍ਹ|ਘੱਗਰ|ਧੁੱਸੀ|ਗਿਰਦਾਵਰੀ|बाढ़/i,
        issue: 'Floods and relief', owner: 'Revenue (Disaster Management) and Water Resources departments' },
    { key: 'sacrilege', label: 'Sacrilege (beadbi) cases', rx: /sacrilege|beadbi|be-?adbi|bargari|behbal kalan|kotkapura firing|ਬੇਅਦਬੀ|ਬਰਗਾੜੀ|ਬਹਿਬਲ[\u200c\s]*ਕਲਾਂ|बेअदबी/i,
        issue: 'Sacrilege cases', owner: 'Home department (SIT, Punjab Police)' },
    { key: 'industry', label: 'Industry and investment', rx: /investment|investors'? summit|invest punjab|industrial policy|\bMoU\b|ਨਿਵੇਸ਼|ਉਦਯੋਗ|ਇੰਡਸਟਰੀ|निवेश/i,
        issue: 'Industry and investment', owner: 'Industries & Commerce department' },
    // ₹1,000 a month to women: the 2022 promise, now the Mawan Dheeyan Satkar scheme — delivery is still argued over.
    { key: 'women_1000', label: "₹1,000 a month to women (Mawan Dheeyan Satkar)", rx: /mawan dh(ee|i)yan satkar|maavan dheeyan|1000gift4punjabwomen|ਮਾਵਾਂ[\u200c\s]*ਧੀਆਂ[\u200c\s]*ਸਤਿਕਾਰ|(1,?000|1,?100|thousand)[^.|]{0,25}(women|ladies|mahilaon|aurtan)|(women|ladies|ਔਰਤਾਂ|ਬੀਬੀਆਂ)[^.|]{0,30}(1,?000|1,?100|ਹਜ਼ਾਰ)|ਹਜ਼ਾਰ[\u200c\s]*ਰੁਪਏ[^.|]{0,30}(ਔਰਤਾਂ|ਬੀਬੀਆਂ)/i,
        issue: '₹1,000 a month to women', owner: 'Finance and Social Security & Women and Child Development departments' },
    { key: 'illegal_mining', label: 'Illegal mining', rx: /illegal (sand )?mining|sand mafia|mining mafia|ਨਾਜਾਇਜ਼[\u200c\s]*ਮਾਈਨਿੰਗ|ਰੇਤ[\u200c\s]*ਮਾਫ਼?ੀਆ|ਮਾਈਨਿੰਗ[\u200c\s]*ਮਾਫ਼?ੀਆ|अवैध खनन/i,
        issue: 'Illegal mining', owner: 'Mines & Geology department' },
    { key: 'chandigarh', label: 'Chandigarh and Panjab University', rx: /chandigarh (issue|claim|transfer|administration|to punjab)|panjab university|article 240|ਚੰਡੀਗੜ੍ਹ[\u200c\s]*(ਦਾ[\u200c\s]*ਮੁੱਦਾ|ਪੰਜਾਬ[\u200c\s]*ਨੂੰ)|ਪੰਜਾਬ[\u200c\s]*ਯੂਨੀਵਰਸਿਟੀ|पंजाब यूनिवर्सिटी/i },
    { key: 'local_polls', label: 'Local body elections', rx: /local[ -]body (poll|election)|panchayat (poll|election)|municipal (poll|election)|zila parishad|block samiti|sarpanch|ਪੰਚਾਇਤ(ੀ)?[\u200c\s]*ਚੋਣ|ਸਰਪੰਚ|ਜ਼ਿਲ੍ਹਾ[\u200c\s]*ਪ੍ਰੀਸ਼ਦ|ਬਲਾਕ[\u200c\s]*ਸੰਮਤੀ|ਨਗਰ[\u200c\s]*ਨਿਗਮ[\u200c\s]*ਚੋਣ/i },
    { key: 'land_pooling', label: 'Land pooling policy', rx: /land[ -]pooling|ਲੈਂਡ[\u200c\s]*ਪੂਲਿੰਗ|लैंड पूलिंग/i },
    { key: 'state_debt', label: 'State debt and finances', rx: /state debt|debt (burden|trap)|punjab'?s debt|borrowing limit|ਕਰਜ਼ੇ[\u200c\s]*ਦਾ[\u200c\s]*ਬੋਝ|ਸੂਬੇ[\u200c\s]*ਸਿਰ[\u200c\s]*ਕਰਜ਼/i,
        issue: 'State finances', owner: 'Finance department' },
    { key: 'delhi_control', label: 'Delhi "remote control" charge', rx: /remote[ -]control|delhi (darbar|leaders running|team running)|run from delhi|ਰਿਮੋਟ[\u200c\s]*ਕੰਟਰੋਲ|रिमोट कंट्रोल/i },
    { key: 'migration', label: 'Migration, NRIs and deportations', rx: /\bNRIs?\b|deport|donkey route|dunki|study visa|\bIELTS\b|immigra|ਡੰਕੀ|ਡਿਪੋਰਟ|ਪਰਵਾਸ|ਐਨਆਰਆਈ/i },
];
