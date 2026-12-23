/**
 * mhLeaderTarget — per-leader sentiment for an optional SECONDARY vertical.
 * DORMANT in the Punjab deployment: there are no monitored leaders here, so
 * classifyLeaderTarget always reports why it could not target anyone.
 */
const VERSION = 'dormant-1';

const sideOf = (stance) => {
    const s = String(stance || '');
    if (/^pro_target/.test(s)) return 'pro';
    if (/^anti_target/.test(s)) return 'anti';
    if (s === 'neutral') return 'neutral';
    return 'unrelated';
};

/** Ally: leader sentiment IS the government stance. Opposition: the inverse. */
const leaderSentimentFor = (side, camp) => {
    if (side === 'neutral') return 'neutral';
    if (side !== 'pro' && side !== 'anti') return null;
    const positiveForGovernment = side === 'pro';
    return (camp === 'ally' ? positiveForGovernment : !positiveForGovernment) ? 'positive' : 'negative';
};

const leaderForTarget = () => null;
const leaderForAuthor = () => null;

const classifyLeaderTarget = ({ stance, targetEntity } = {}) => {
    const side = sideOf(stance);
    return {
        version: VERSION,
        status: 'unclear',
        reason: side === 'unrelated' ? 'no_stance' : (targetEntity ? 'target_not_a_monitored_leader' : 'target_missing'),
        target_leader_key: null,
        target_leader_name: null,
        target_camp: null,
        author_leader_key: null,
        is_own_post: false,
        government_stance_side: side === 'unrelated' ? null : side,
        leader_sentiment: null,
        analysed_at: new Date(),
    };
};

module.exports = {
    VERSION, classifyLeaderTarget, leaderSentimentFor, leaderForTarget, leaderForAuthor, sideOf,
};
