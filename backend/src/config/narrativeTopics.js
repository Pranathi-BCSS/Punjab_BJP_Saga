/**
 * narrativeTopics — how the Narrative Brief recognises a subject (Intelligence Brief → Export).
 *
 * POSITIVE = direct support or praise for the BJP (stored stance pro_target).
 * NEGATIVE = direct criticism of the BJP (stored stance anti_target).
 * Nothing here is printed as advice: messages, replies, next steps, counts, dates and
 * examples all come from the posts of the chosen period (services/narrativeBriefService.js).
 * Posts that fit none of these are grouped by their stored topic, so a new subject still appears.
 *
 *   why      tested on the English explanation, the target and (for news) the headline
 *   text     tested on the post itself; needed for Punjabi and Hindi wording
 *   not      an item whose explanation matches this is left out
 *   exclude  leave out items already counted under these subjects
 *   title    used when none of the parts is common enough
 *   parts    [words for the title, test]: the most common ones make the title ("MSP and stubble burning")
 *   most     how many parts the title may hold (default 3)
 *   wrap     the title around those parts; {} is where they go
 *   place    the title when most items name one district; {} is the district
 *   vary     examples must name different people
 *   serious  a matter of faith or loss: never answered by changing the subject
 *   filler   shown only when there is room left
 *   pair     the subject on the other side that answers or questions this one
 *   answers  what a supporter's post must mention to count as the party's answer (default: why)
 */
const POSITIVE = [
    {
        key: 'centre', icon: 'train', short: 'the Centre’s work',
        title: 'The Centre’s work', pair: 'farm', wrap: 'The Centre’s work: {}', most: 2,
        parts: [['trade deals', /trade deals?/i], ['railways', /railway|\brail\b|bullet train|vande bharat|overbridge/i], ['fertiliser', /fertili[sz]er|urea|nangal/i], ['roads', /highway|four-lane|\broads?\b/i], ['health', /ESIC|ayushman|hospital|aid camp|assistive/i], ['farm schemes', /crop insurance|farmer income|kisan/i], ['industry', /industry|industrial|semiconductor/i], ['central funds', /crore|budget|funds?\b/i]],
        why: /trade deals?|railway|\brail\b|metro|bullet train|rail bridge|overbridge|highway|airport|fertili[sz]er|urea|nangal|electric bus|e-?bus|ESIC|(central|union|modi) (ministry|commission|scheme|fund|project|government'?s? (work|fund|project|scheme|spend|welfare|achievement|help))|central (support|welfare|pm )|modi'?s? (work|welfare|policies|schemes)|the centre'?s? (work|fund|project|scheme|help|approv|sends?|gives?|gave|\d)|welfare schemes|union (budget|(finance )?minister)|sends crores|\bcrore\b.{0,80}(punjab|modi|centre|union)|(punjab|modi|centre|union).{0,80}\bcrore\b|aid camp|assistive|free aids|crop insurance|industry package|sitharaman|ayushman|vande bharat|semiconductor|big projects|consumer law/i,
        text: /trade deal|canada|railway station|ਰੇਲਵੇ|ਟਰੇਡ ਡੀਲ|रेलवे|vande bharat/i,
        not: /\bjoin|alliance|manifesto|reservation|khalistan|subscription|incite|campaign funding|haryana|in canada|chitta|(impressed by|crediting|pleased with) modi|leave AAP/i,
    },
    {
        key: 'women', icon: 'woman', short: 'women’s seats',
        title: 'One-third of seats for women',
        pair: 'rights',
        why: /33 ?%|33 per ?cent|one-third|women'?s? (reservation|quota|seats|bill)|reservation for women|nari shakti|women mps/i,
        text: /women'?s? reservation|33 ?% (reservation|ਰਾਖਵਾਂਕਰਨ|आरक्षण)|narishakti|ਮਹਿਲਾ ਰਾਖਵਾਂਕਰਨ|महिला आरक्षण|nari shakti/i,
    },
    {
        key: 'heritage', icon: 'dome', short: 'heritage',
        title: 'Respect for Sikh and Punjabi heritage',
        pair: 'gurdwara', most: 2,
        parts: [['the Guru Ravidas yatra', /ravidas|samras?a?ta|samarasta|harmony yatra/i], ['the 1984 families', /1984|blue star/i], ['the Sahibzade', /sahibzad|veer bal/i], ['gurdwara projects', /gurdwara|gurudwara|kartarpur|manila/i], ['the Punjabi language', /punjabi language/i], ['the Gurus’ teachings', /gurpurab|parkash purb|guru (nanak|gobind|tegh)/i]],
        why: /ravidas|samras?a?ta|samarasta|harmony yatra|gurdwara|gurudwara|sikh (heritage|communit|faith|sentiment|families|guru|service)|respects? (the )?sikh|for sikhs|1984|blue star|sahibzad|parkash purb|gurpurab|\bgurus?\b.{0,4} (teach|nanak|gobind|tegh|granth)|the gurus|kartarpur|golden temple|heritage|punjabi (language|culture)|punjab'?s (culture|heroes)|patna sahib|fatehgarh sahib|pilgrim|veer bal|jallianwala|bhangra|manila/i,
        text: /ravidas|ਰਵਿਦਾਸ|रविदास|sahibzad|1984 (sikh|riots|anti|genocide|victim)/i,
        not: /\bmoga\b|alliance|gujarat|visnagar|ahmedabad|gurdwara (claim|charge|issue|row|wall)|nitin nabin at adampur/i,
    },
    {
        key: 'pm', icon: 'flag', short: 'the Prime Minister’s visits',
        title: 'The Prime Minister’s rallies and visits',
        pair: 'pm', place: 'The Prime Minister’s {} rally',
        why: /moga|sadbhavna|(modi|prime minister|\bPM\b).{0,60}(rally|visit|welcom|arriv|coming to punjab|stage)|(rally|visit|welcom).{0,60}(modi|prime minister|\bPM\b)/i,
        text: /moga rally|modi.{0,40}\bmoga\b|\bmoga\b.{0,60}(modi|rally)|ਮੋਗਾ.{0,60}(ਰੈਲੀ|ਮੋਦੀ)|(ਰੈਲੀ|ਮੋਦੀ).{0,60}ਮੋਗਾ|मोगा.{0,60}(रैली|मोदी)|(रैली|मोदी).{0,60}मोगा|sadbhavna|ਸਦਭਾਵਨਾ/i,
        not: /\bjoin(s|ed|ing)? (the )?bjp|canada|toronto|manila|welcomes (an?|the akali)|\byatra|akali return|back to nda|national (executive|president)|government spent|pro-people policies|traders and asks/i,
    },
    {
        key: 'alliance', icon: 'link', short: 'the alliance',
        title: 'Support for the Akali Dal alliance',
        pair: 'alliance',
        why: /alliance|akali[- –]bjp|bjp[- –](akali|sad)|sad[- –]bjp|tie-up|oldest ally|akali dal|dhillon-badal|badal meeting/i,
    },
    {
        key: 'drugs', icon: 'shield', short: 'the drug-free pledge',
        title: 'The pledge of a drug-free Punjab',
        pair: 'drugs',
        why: /drug|chitta|addict|nasha/i,
        not: /lawlessness and drugs|lawlessness, drugs|suffers (on )?drugs|drug crisis under AAP/i,
    },
    {
        key: 'manifesto', icon: 'clip', short: 'the public hearings',
        title: 'A manifesto and hearings with the people',
        most: 2,
        parts: [['the manifesto', /manifesto|suggestion/i], ['public hearings', /hearing|people'?s court|kachehri/i], ['village and ward meetings', /village|ward|booth|door/i], ['meetings with traders', /trader|industrialist|shopkeeper/i]],
        why: /manifesto|suggestion|people'?s court|kachehri|public (hearing|meeting)|hearings?|outreach|hears? (people|residents|problems|traders)|meets? (residents|traders|voters|people|farmers|youth|shopkeepers)|door[- ]to[- ]door|led van|QR code|booth/i,
        text: /ਕਚਹਿਰੀ|kachehri|manifesto|ਸੁਝਾਅ|ਮੈਨੀਫੈਸਟੋ|सुझाव|घोषणा ?पत्र/i,
        not: /\bjoin(s|ed|ing)?\b(?! the party in)|co-?(chair|convenor)|public meeting in moga|hearing its/i,
    },
    {
        key: 'wave', icon: 'up', short: 'the call for 2027',
        title: 'Calls for a BJP government in 2027',
        why: /BJP (government|govt|will (win|form|contest|bring|end)|can win|looks? confident|level with|victory|wave|to power|is (the|ready|right|building))|\bNDA\b.{0,40}(government|2027|hope|seats|chance)|(look|hope)s?.{0,20}(to|in|from|by) (the )?(NDA|BJP)|only hope|only (the )?(bjp|an? nda)|form(ing|s)? (a |an |the |its )?(BJP |NDA |next |strong )?government|bring (the )?BJP|vote (for )?(the )?BJP|voting bjp|vote share|2027|double[- ]engine|(for|give|gives|asks?).{0,30}\bchance|all 117|(success|win|history).{0,20}repeat|repeat.{0,30}(success|bengal)|(wants?|needs?|supports?|hopes? for) (a |the )?(BJP|NDA|change|development and good)|growing (trust|support|connect|daily)|big hopes|bjp('s)? (states|only aim|policies)|as a force|stands with modi|as chief minister|changing in punjab|government under modi|long live bjp|slogan/i,
        exclude: ['alliance'],
        text: /bjp (government|govt|sarkar) (in|banegi|banao)|ਭਾਜਪਾ (ਦੀ )?ਸਰਕਾਰ|भाजपा (की )?सरकार|double engine|vote for bjp/i,
        not: /\bjoin(s|ed)?\b|gujarat|haryana'?s|by-elections/i,
    },
    {
        key: 'joining', icon: 'plus', short: 'new members',
        title: 'Leaders and families joining',
        pair: 'switch',
        why: /\bjoin(s|ed|ing)? (the )?(bjp|party)|joiners?|inducts?|inducted|(welcomes?|welcomed|welcoming) .{0,120}(into|to) (the )?(bjp|party)|(leav(e|es|ing)|left|quit|switch(es|ed|ing)?|mov(e|es|ing)) .{0,40}(to|for) (the )?bjp|leaving other parties|new (bjp )?(members|entrants?)|two-time .{0,20}MLA|rejoin/i,
        text: /joined (the )?bjp|joins (the )?bjp|ਭਾਜਪਾ (ਵਿੱਚ|'ਚ|’ਚ|ਵਿਚ) ?(ਹੋਏ )?ਸ਼ਾਮ[ਲਿ]/i,
        not: /national executive|on joining the bjp national|joins? the party yatra|tilt the result|new level|(rally|yatra)$/i,
    },
    {
        key: 'leaders', icon: 'star', short: 'trusted leaders',
        title: 'Leaders praised by the public',
        pair: 'leaders', most: 2, wrap: 'Praise for {}',
        parts: [['Raghav Chadha', /chadha/i], ['Sunil Jakhar', /jakhar/i], ['Vikramjit Sahney', /sahney/i], ['Kewal Dhillon', /dhillon/i], ['Ravneet Bittu', /bittu/i], ['Ashwani Sharma', /ashwani sharma/i], ['Sandeep Pathak', /pathak/i], ['Tarun Chugh', /chugh/i]],
        speakers: ['public'],
        vary: /jakhar|chadha|sahney|dhillon|bittu|ashwani sharma|pathak|chugh|sirsa|nabin/i,
        why: /(prais|thank|admir|honest|decent|respect|best|salut|proud|support|appreciat|hail|good (work|leader)|credit|congratulat|great|popular|humble|capable|gentleman|material|agree|applaud|enjoy|cheer|back|warm|highlight|shows|welcom|raised a real|vision|favourable|approving|happy).{0,140}(jakhar|chadha|sahney|dhillon|bittu|ashwani sharma|pathak|chugh|sirsa|nabin)|(jakhar|chadha|sahney|dhillon|bittu|ashwani sharma|pathak|chugh|sirsa).{0,140}(prais|admir|honest|decent|best|salut|proud|appreciat|hail|great|popular|humble|capable|elevation|raising)/i,
        not: /\bjoin(s|ed|ing)? (the )?(bjp|party)\b(?! national)|alliance|trade deal|inducts|\byatra|\bmarch\b|reuniting|on 1984/i,
    },
    {
        key: 'promises', icon: 'bulb', short: 'the promises',
        title: 'Promises on power, pay and housing',
        wrap: 'Promises on {}',
        parts: [['power', /electric|power|units/i], ['pay', /dearness|\bDA\b|arrears/i], ['pensions', /pension/i], ['housing', /house/i], ['ration', /ration\b/i], ['shagun aid', /shagun/i]],
        why: /free (electricity|power|units)|units of (free )?(electricity|power)|free units|(cheap|affordable) (power|electricity)|dearness|\bDA\b|pension|pucca houses?|arrears|shagun|ration card|rahat scheme/i,
        text: /free electricity|ਮੁਫ਼?ਤ ਬਿਜਲੀ|मुफ्त बिजली/i,
        not: /drug|chitta|manifesto|reservation/i,
    },
    {
        key: 'safety', icon: 'alert', short: 'safety',
        title: 'Safety under BJP governments',
        pair: 'safety',
        why: /goon|gangster|extort|law and order|criminals?|safety|crime|mafia|bulldozer/i,
        not: /\bjoin(s|ed|ing)?\b|drug/i,
    },
    {
        key: 'farmers', icon: 'sprout', short: 'farmers',
        title: 'Support on farming',
        pair: 'farm', most: 2, wrap: 'Support on {}',
        parts: [['MSP', /\bMSP\b/i], ['farm schemes', /insurance|income|scheme|kisan/i], ['mandis', /mandi\b|procure|grain market/i], ['fertiliser', /fertili[sz]er|urea/i]],
        why: /farm|\bMSP\b|crop|paddy|wheat|kisan|mandi/i,
        not: /\bjoin(s|ed|ing)?\b|turban|moga/i,
    },
    {
        key: 'meetings', icon: 'users', short: 'party meetings', filler: true,
        title: 'Party meetings and campaign work',
        why: /meeting|office[- ]bearer|\bcell\b|programme|campaign|national executive|conclave|appoint|party office|visits?\b/i,
        exclude: ['centre', 'women', 'heritage', 'pm', 'alliance', 'drugs', 'manifesto', 'wave', 'joining', 'leaders', 'promises', 'safety', 'farmers'],
    },
];

const NEGATIVE = [
    {
        key: 'gurdwara', serious: true, icon: 'dome', short: 'gurdwara complaints',
        title: 'Gurdwara and sacrilege complaints',
        pair: 'heritage', most: 2,
        parts: [['the Visnagar gurdwara', /visnagar/i], ['the Ahmedabad gurdwara', /ahmedabad/i], ['sacrilege', /sacrilege|desecrat/i], ['the gurdwara demolition', /demoli|bulldoz/i]],
        why: /visnagar|gurdwara|gurudwara|sacrilege|akal takht/i,
        text: /visnagar|ਵਿਸਨਗਰ|विसनगर|(gujarat|ਗੁਜਰਾਤ|गुजरात).{0,200}(sacrilege|gurdwara|gurudwara|ਗੁਰਦੁਆਰ|ਬੇਅਦਬੀ|गुरुद्वार|बेअदबी)|(sacrilege|gurdwara|gurudwara|ਗੁਰਦੁਆਰ|ਬੇਅਦਬੀ|गुरुद्वार|बेअदबी).{0,200}(gujarat|ਗੁਜਰਾਤ|गुजरात)/i,
        not: /bargari|behbal|kotkapura/i,
        answers: /gurdwara|gurudwara|sacrilege|visnagar/i,
    },
    {
        key: 'agencies', icon: 'search', short: 'ED and CBI action',
        title: 'Action by central agencies', wrap: '{} action',
        parts: [['ED', /\bED\b|enforcement directorate/i], ['CBI', /\bCBI\b/i], ['income tax', /income tax/i]],
        why: /\bED\b|\bCBI\b|enforcement directorate|agenc(y|ies)|\braid/i,
        text: /ਈ\.?ਡੀ\.? ਦੀ|ਈਡੀ|ईडी/i,
        not: /visnagar|gurdwara/i,
    },
    {
        key: 'alliance', icon: 'link', short: 'the alliance',
        title: 'The Akali Dal alliance',
        pair: 'alliance',
        why: /alliance|tie-up|akali[- –]bjp|bjp[- –](akali|sad|badal)|sad[- –]bjp|badal[- –]bjp|bjp and (the )?(akali|sad\b|badal)|akali dal|akalis|\bSAD\b|\bthag|thug-?jo|allied with|2007|badals?\b|sukhbir|\bNDA rule/i,
        exclude: ['gurdwara', 'agencies'],
        text: /ਠੱਗ ?-?ਜੋੜ|thag ?-?jo[dr]|thug ?-?jo[dr]/i,
        answers: /alliance|akali/i,
    },
    {
        key: 'switch', icon: 'swap', short: 'leaders who changed party',
        title: 'Leaders who came from other parties',
        pair: 'joining',
        why: /chadha|pathak|sahney|mittal|defect|turncoat|party[- ]hopp|harbhajan|(left|quit|came from) (the )?AAP|AAP (man|leaders?|MLAs?) who joined|former AAP|\bjoin(ed|ing)? (the )?bjp/i,
        exclude: ['gurdwara', 'agencies'],
        not: /1984|genocide|sikh riots|anti-sikh|alliance|\bED\b|raids?|khalistan|golden temple|share of taxes|amarinder/i,
    },
    {
        key: 'farm', icon: 'sprout', short: 'farm issues',
        title: 'Farm issues', pair: 'farmers',
        parts: [['farm laws', /farm laws?|black laws?/i], ['MSP', /\bMSP\b/i], ['the US trade deal', /trade deal|US deal|america/i], ['stubble burning', /stubble|smoke|pollution|foul air/i], ['crop purchase', /procure|mandi\b|paddy/i], ['farmers’ protests', /protest|barricade|nails|march|dharna/i]],
        why: /farm|\bMSP\b|stubble|trade deal|swaminathan|agricultur|procurement|paddy|mandi\b/i,
        not: /chadha|pathak|sahney.{0,40}(mock|insult)/i,
        text: /\bMSP\b|farm laws/i,
        answers: /farm|\bMSP\b|crop|procurement/i,
    },
    {
        key: 'rights', icon: 'pin', short: 'Punjab’s rights',
        title: 'Punjab’s rights', pair: 'women',
        parts: [['delimitation', /delimitation/i], ['river waters', /BBMB|bhakra|\bSYL\b|river|\bdam\b|water/i], ['Chandigarh', /chandigarh/i], ['central funds', /\bfunds?\b|step-?mother/i], ['Panjab University', /panjab university/i]],
        why: /delimitation|\bBBMB\b|bhakra|\bSYL\b|\bdam\b|federal|\bfunds?\b|panjab university|over chandigarh|haryana land|\bKang\b|river water|water rights|punjab'?s (rights|share|voice|water)|step-?mother|discriminat/i,
        not: /bridge|taxpayers|ED threats|two days/i,
        text: /delimitation|ਹੱਦਬੰਦੀ|परिसीमन|ਪੰਜਾਬ ਯੂਨੀਵਰਸਿਟੀ/i,
        answers: /delimitation|seats|\bBBMB\b|water/i,
    },
    {
        key: 'safety', icon: 'alert', short: 'law and order',
        title: 'Law and order', pair: 'safety',
        why: /murder|law and order|policing|daylight|nobody is safe|chandigarh('s)? (police|security)|security in chandigarh|shot dead|kill(ing|ed)s?\b/i,
        not: /farmer|1984|farm laws|visnagar|gurdwara|democracy|fish|sikh riots|genocide|khalistani terror/i,
    },
    {
        key: 'works', icon: 'bridge', short: 'highway works',
        title: 'Highways, bridges and railways',
        pair: 'centre',
        parts: [['bridges', /bridge/i], ['highways', /highway|NHAI|toll/i], ['railways', /rail|train/i]],
        why: /bridge|\bNHAI\b|highway|railway|train accident|toll/i,
    },
    {
        key: 'division', icon: 'users', short: 'communal politics',
        title: 'Charges of dividing people',
        pair: 'heritage',
        why: /communal|divid|divisi|hindutva|\bRSS\b|minorit|muslim|dalit|caste|constitution|hatred|polari[sz]|anti-?(sikh|punjab|dalit)|1984/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works'],
    },
    {
        key: 'economy', icon: 'up', short: 'prices and jobs',
        title: 'Prices, jobs and the economy',
        pair: 'centre',
        parts: [['prices', /inflation|price|costl|petrol|diesel|cylinder|\bLPG\b/i], ['jobs', /job|unemploy/i], ['taxes', /\bGST\b|tax/i], ['big business', /adani|ambani|corporat/i], ['the rupee', /rupee/i]],
        why: /inflation|price|unemploy|jobs?\b|\bGST\b|tax|petrol|diesel|\bLPG\b|cylinder|rupee|adani|ambani|corporat|economy|costl/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works'],
    },
    {
        key: 'corruption', icon: 'search', short: 'corruption charges',
        title: 'Corruption and broken promises',
        parts: [['corruption', /corrupt|scam|bribe|loot|electoral bond/i], ['broken promises', /promise|jumla/i], ['voter lists', /vote (theft|chori)|voter/i], ['buying of legislators', /horse|\bbuy/i], ['misleading claims', /fake|mislead|\blie|lying/i]],
        why: /corrupt|scam|bribe|loot|electoral bond|broken promise|false promise|jumla|\blie|\blying|fake|mislead|vote (theft|chori)|horse[- ]trading|buy(ing)? (mla|leader)/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works'],
    },
    {
        key: 'record', icon: 'pin', short: 'BJP-run states',
        title: 'The record of BJP-run states',
        wrap: 'BJP governments in {}', most: 2,
        parts: [['Gujarat', /gujarat/i], ['Uttar Pradesh', /uttar pradesh|\bUP\b|yogi/i], ['Haryana', /haryana/i], ['Delhi', /delhi/i], ['Rajasthan', /rajasthan/i], ['Maharashtra', /maharashtra/i], ['Bihar', /bihar/i], ['Uttarakhand', /uttarakhand/i], ['Assam', /assam/i]],
        why: /BJP-?(ruled|run)|BJP'?s? (government (of|in) )?(delhi|haryana|gujarat|rajasthan|uttar pradesh|uttarakhand|maharashtra|bihar|assam)|(delhi|haryana|gujarat|rajasthan|uttar pradesh|uttarakhand|maharashtra|bihar|assam)('s)? BJP|yogi|\bUP\b.{0,30}(crime|rule)|pollution/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works'],
    },
    {
        key: 'drugs', icon: 'shield', short: 'drug and gangster charges',
        title: 'Charges on drugs and gangsters',
        pair: 'drugs', wrap: 'Charges on {}',
        parts: [['drugs', /drug|chitta|smuggl/i], ['gangsters', /gangster|bishnoi/i], ['liquor', /liquor/i]],
        why: /drug|chitta|gangster|majithia|bishnoi|liquor|smuggl/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works'],
    },
    {
        key: 'pm', icon: 'flag', short: 'remarks on the Prime Minister',
        title: 'Remarks on the Prime Minister and his visits',
        pair: 'pm',
        why: /\bmodi\b|prime minister|amit shah|\bPM\b|union government|the centre\b/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works', 'record', 'drugs'],
    },
    {
        key: 'leaders', icon: 'users', short: 'remarks on state leaders',
        title: 'Remarks on the party’s state leaders',
        pair: 'leaders', most: 2, wrap: 'Remarks on {}',
        parts: [['Ravneet Bittu', /bittu/i], ['Sunil Jakhar', /jakhar/i], ['Kewal Dhillon', /dhillon/i], ['Ashwani Sharma', /ashwani sharma/i], ['Tarun Chugh', /chugh/i], ['Manpreet Badal', /manpreet/i]],
        vary: /bittu|jakhar|dhillon|ashwani sharma|chugh|sirsa|manpreet/i,
        why: /bittu|jakhar|dhillon|ashwani sharma|chugh|sirsa|manpreet/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works', 'record', 'drugs', 'pm'],
    },
    {
        key: 'leaving', icon: 'swap', short: 'leaders who left',
        title: 'Leaders and workers who left the party', pair: 'joining',
        why: /join(s|ed|ing)? (the )?(AAP|aam aadmi|congress|akali)|(left|quits?|leaves?|leaving|resign(s|ed)? from) (the )?BJP/i,
        exclude: ['gurdwara', 'agencies', 'alliance', 'switch', 'farm', 'rights', 'safety', 'works'],
    },
];

module.exports = { POSITIVE, NEGATIVE };
