/**
 * Who acts on a finding.
 *
 * The owners in agendaThemes.js, newsWatch.js and the report service are the
 * government departments an issue belongs to. A party that is out of power
 * cannot assign work to a department or a Collector, so for such a client the
 * same issue goes to the matching wing of the party. The department stays
 * useful as "who the question is put to".
 */
const { ourPartyFor } = require('./verticalProfiles');

const PARTY_WING = [
    [/agricultur|food & civil|water resources|power department/i, 'Kisan Morcha'],
    [/education|personnel|general administration|sports/i, 'Yuva Morcha (BJYM)'],
    [/women|social (security|welfare)/i, 'Mahila Morcha'],
    [/home|police|vigilance|\bSIT\b/i, 'State spokesperson and legal cell'],
];

const inPower = (vertical) => ourPartyFor(vertical).in_power !== false;

/** The owner to print for an issue whose department is `department`. */
const ownerFor = (department, vertical) => {
    if (inPower(vertical)) return department || null;
    const hit = PARTY_WING.find(([rx]) => rx.test(String(department || '')));
    return hit ? `${hit[1]}, with the media cell` : 'State spokesperson and media cell';
};

/** Who handles a finding about one district. */
const districtOwner = (district, vertical) => (inPower(vertical)
    ? `Collector, ${district}`
    : `${ourPartyFor(vertical).name} ${district} district unit`);

module.exports = { inPower, ownerFor, districtOwner };
