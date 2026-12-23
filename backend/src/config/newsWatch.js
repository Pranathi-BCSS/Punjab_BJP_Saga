/**
 * newsWatch — offline developments tracked through news headlines (all
 * monitored outlets in the state, not only headlines naming the leader).
 *
 * Social posts show what people say online; strikes, pay demands, court orders
 * and the assembly calendar show up first in the news. Each item counts
 * headlines in the report window and keeps the latest ones as evidence. `issue`
 * links an item to the online issue it feeds (an agendaThemes `issue` label,
 * services/politicalReportService). `group` must stay 'workforce' or
 * 'calendar' — frontend/src/lib/politicalReports.js splits the panel on it.
 *
 * Gurmukhi has no \b, so short words carry (?<![\u0A00-\u0A7F]); words may be
 * separated by a zero-width non-joiner as well as a space ([\u200c\s]*), as in
 * agendaThemes. The workforce items are the Punjab groups whose strikes and
 * dharnas most often make the news (power-utility staff, roadways contract
 * workers, teachers, revenue officials, government doctors); they are watches,
 * not claims that a strike is on.
 */
const STRIKE_PA = '(ਹੜਤਾਲ|ਧਰਨਾ|ਧਰਨੇ|ਰੋਸ[\\u200c\\s]*ਪ੍ਰਦਰਸ਼ਨ|ਸੰਘਰਸ਼|ਚੱਕਾ[\\u200c\\s]*ਜਾਮ)';
const STRIKE_EN = '(strike|protest|agitation|dharna|chakka jam|mass leave|pen[- ]down)';
const watch = (pa, en) => new RegExp(`(${pa})[^।|]{0,60}${STRIKE_PA}|${STRIKE_PA}[^।|]{0,60}(${pa})|(${en})[^|]{0,60}${STRIKE_EN}`, 'i');

module.exports = [
    { key: 'power_staff', label: 'PSPCL / power-utility employees', rx: watch('ਪਾਵਰਕੌਮ|ਬਿਜਲੀ[\\u200c\\s]*ਮੁਲਾਜ਼ਮ|ਬਿਜਲੀ[\\u200c\\s]*ਕਾਮੇ', 'PSPCL|PSTCL|power (utility )?employees|power engineers|linemen'),
        issue: 'Power supply and free electricity', group: 'workforce', owner: 'Power department (PSPCL)' },
    { key: 'roadways_staff', label: 'Punjab Roadways / PRTC / PUNBUS workers', rx: watch('ਪਨਬੱਸ|ਪੀਆਰਟੀਸੀ|ਰੋਡਵੇਜ਼|ਕੱਚੇ[\\u200c\\s]*ਮੁਲਾਜ਼ਮ', 'PRTC|PUNBUS|Punjab Roadways|roadways (workers|employees)|contract (bus )?workers'),
        issue: null, group: 'workforce', owner: 'Transport department' },
    { key: 'teachers', label: 'Teachers (ETT, computer and contract teachers)', rx: watch('ਅਧਿਆਪਕ|ਈਟੀਟੀ|ਕੰਪਿਊਟਰ[\\u200c\\s]*ਅਧਿਆਪਕ', 'teachers|ETT|computer teachers'),
        issue: 'Education', group: 'workforce', owner: 'School Education department' },
    { key: 'employees_pay_da', label: "Employees' pay commission, DA and arrears", rx: /(?<![\u0A00-\u0A7F])ਡੀਏ(?![\u0A00-\u0A7F])|ਮਹਿੰਗਾਈ[\u200c\s]*ਭੱਤ|ਤਨਖਾਹ[\u200c\s]*ਕਮਿਸ਼ਨ|ਬਕਾਏ|\bDA\b|dearness allowance|pay commission|arrears|old pension scheme|\bOPS\b|ਪੁਰਾਣੀ[\u200c\s]*ਪੈਨਸ਼ਨ/,
        issue: null, group: 'workforce', owner: 'Finance department' },
    { key: 'anganwadi_asha', label: 'Anganwadi and ASHA workers', rx: /ਆਂਗਣਵਾੜੀ|ਆਂਗਨਵਾੜੀ|ਆਸ਼ਾ[\u200c\s]*(ਵਰਕਰ|ਵਰਕਰਾਂ)|anganwadi|asha workers/i,
        issue: null, group: 'workforce', owner: 'Social Security, Women & Child Development and Health departments' },
    { key: 'revenue_staff', label: 'Revenue officials (patwaris, tehsildars)', rx: watch('ਪਟਵਾਰੀ|ਤਹਿਸੀਲਦਾਰ|ਮਾਲ[\\u200c\\s]*ਅਧਿਕਾਰੀ', 'patwaris?|tehsildars?|revenue officials'),
        issue: null, group: 'workforce', owner: 'Revenue department' },
    { key: 'doctors', label: 'Government doctors (PCMS)', rx: watch('ਡਾਕਟਰ|ਡਾਕਟਰਾਂ', 'PCMS|government doctors|medical officers'),
        issue: 'Health and clinics', group: 'workforce', owner: 'Health & Family Welfare department' },
    { key: 'recruitment', label: 'Recruitment exams and results', rx: /ਭਰਤੀ[\u200c\s]*(ਪ੍ਰੀਖਿਆ|ਨਤੀਜ)|\bPPSC\b|\bPSSSB\b|recruitment (exam|result|drive)/i, issue: 'Jobs and recruitment', group: 'workforce',
        owner: 'Personnel department and recruiting boards' },
    { key: 'session', label: 'Assembly session', rx: /ਵਿਧਾਨ[\u200c\s]*ਸਭਾ[\u200c\s]*(ਸੈਸ਼ਨ|ਇਜਲਾਸ)|ਵਿਸ਼ੇਸ਼[\u200c\s]*ਸੈਸ਼ਨ|ਬਜਟ[\u200c\s]*ਸੈਸ਼ਨ|विधानसभा सत्र|(winter|monsoon|budget|special) session|assembly session|vidhan sabha session/i, group: 'calendar' },
    { key: 'local_polls', label: 'Local body elections', rx: /ਪੰਚਾਇਤ(ੀ)?[\u200c\s]*ਚੋਣ|ਸਰਪੰਚ[\u200c\s]*ਚੋਣ|ਜ਼ਿਲ੍ਹਾ[\u200c\s]*ਪ੍ਰੀਸ਼ਦ|ਬਲਾਕ[\u200c\s]*ਸੰਮਤੀ|ਨਗਰ[\u200c\s]*ਨਿਗਮ[\u200c\s]*ਚੋਣ|local body (poll|election)|panchayat (poll|election)|zila parishad|block samiti/i, group: 'calendar' },
    { key: 'delimitation', label: "Delimitation and women's reservation", rx: /ਹੱਦਬੰਦੀ|ਮਹਿਲਾ[\u200c\s]*ਰਾਖਵਾਂਕਰਨ|ਔਰਤਾਂ[\u200c\s]*ਲਈ[\u200c\s]*ਰਾਖਵਾਂਕਰਨ|परिसीमन|delimitation|women'?s reservation/i, group: 'calendar' },
    { key: 'flood_alert', label: 'Flood alerts and dam releases', rx: /ਹੜ੍ਹ[\u200c\s]*(ਦਾ[\u200c\s]*)?ਅਲਰਟ|ਪਾਣੀ[\u200c\s]*ਛੱਡਿਆ|ਭਾਖੜਾ|ਪੌਂਗ|flood (alert|warning)|water released|bhakra|pong dam|ranjit sagar|heavy rain (alert|warning)/i,
        issue: 'Floods and relief', group: 'calendar', owner: 'Revenue (Disaster Management) and Water Resources departments' },
];
