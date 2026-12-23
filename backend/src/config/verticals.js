/**
 * verticals — row-level separation of two client datasets inside ONE database.
 *
 * ── WHY THIS EXISTS ──────────────────────────────────────────────────
 * The shared codebase can serve more than one client dataset from one
 * database. This deployment serves ONE client — the Government of Punjab — under
 * the host key `cg` (a legacy DB value inherited from the cloned codebase; it
 * is never shown to users). A second key, `ext`, holds incidents monitored for
 * someone other than the client (see below).
 *
 * Every document carries a `vertical`. Every read made on behalf of a logged-in
 * user is filtered to the verticals that user is allowed to see.
 *
 * ── THE RULE THAT KEEPS THIS SAFE ────────────────────────────────────
 * `cg` is the DEFAULT. Anything written without an explicit vertical is the
 * Punjab client's. Rows that predate this feature carry no `vertical` and do
 * NOT match the filter — scripts/backfill_vertical_cg.js stamps them and MUST
 * be run before the app is started on an existing database.
 *
 * ── NO CONTEXT MEANS NO FILTER, AND THAT IS INTENTIONAL ──────────────
 * Background collection, schedulers and CLI scripts run with no logged-in
 * user. They must see everything, or `ext` event sources would never be
 * polled. So `currentVerticals()` returns null outside a request and the
 * plugin applies no filter. Anything running outside a request that SHOULD be
 * scoped must say so itself with `runWithVerticals([...])` — the daily report
 * does exactly that.
 */
const { AsyncLocalStorage } = require('node:async_hooks');
const { STATE_NAME, STATE_NAME_NATIVE } = require('./deployment');

/** The deployment's own (Punjab Government) client. */
const DEFAULT_VERTICAL = 'cg';

const VERTICALS = {
    // Key `cg` is legacy (DB value inherited from the cloned codebase); in this
    // deployment it is the Punjab Government host client.
    cg: {
        key: 'cg',
        label: STATE_NAME,
        state_name: STATE_NAME,
        state_name_native: STATE_NAME_NATIVE,
        /** The resident client — this is the deployment's reason for existing. */
        is_host: true,
    },
    /**
     * Incidents monitored for someone other than either client (an event such
     * about an outside person or organisation). The EVENT itself lives
     * in the client's vertical, so it is created and run from the normal
     * Events page; the posts, comments and analyses it collects are stamped
     * `ext` (Event.data_vertical), which no account is given — so none of it
     * can reach a client's feeds, counts or dashboards. The event's own
     * dashboard and report read `ext` explicitly.
     */
    ext: {
        key: 'ext',
        label: 'External incidents',
        state_name: '',
        state_name_native: '',
        is_host: false,
    },
};

const VERTICAL_KEYS = Object.keys(VERTICALS);
const isVertical = (v) => Object.prototype.hasOwnProperty.call(VERTICALS, String(v || ''));

/**
 * Per-request store. A mutable object is placed on the stack at the very top of
 * the request so that `protect()` can fill in the user's verticals later,
 * once the JWT has actually been resolved, without re-entering `run()`.
 */
const storage = new AsyncLocalStorage();

/**
 * Run `fn` inside a vertical context.
 *
 * ⚠ THE `await` IS LOAD-BEARING. A Mongoose query is lazy: `Model.find()`
 * builds a Query and runs nothing until it is awaited, and the `pre` hook that
 * applies the vertical filter fires at EXECUTION time, not construction time.
 *
 * So `storage.run(store, () => Model.find())` returns an unexecuted Query, the
 * store pops as `run()` returns, and the caller's `await` then executes it with
 * NO CONTEXT AND THEREFORE NO FILTER. That is not a hypothetical: it made the
 * isolation test report identical counts for both clients — every row visible
 * to everyone — while every unit-level check still passed.
 *
 * Awaiting inside the store makes the helper correct whether the callback
 * returns a value, a promise, or a lazy Query.
 */
const runWithVerticals = (verticals, fn) => storage.run(
    { verticals: normalize(verticals) },
    async () => fn(),
);

/** Open a store whose verticals are filled in later by the auth middleware. */
const runWithPendingVerticals = (fn) => storage.run({ verticals: null }, fn);

const setVerticals = (verticals) => {
    const store = storage.getStore();
    if (store) store.verticals = normalize(verticals);
};

/** null ⇒ unscoped (no request context). An array ⇒ scope to exactly these. */
const currentVerticals = () => {
    const store = storage.getStore();
    const v = store ? store.verticals : null;
    return Array.isArray(v) && v.length > 0 ? v : null;
};

function normalize(verticals) {
    if (!verticals) return null;
    const list = (Array.isArray(verticals) ? verticals : [verticals])
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(isVertical);
    return list.length > 0 ? [...new Set(list)] : null;
}

/**
 * Which verticals a user may see.
 *
 * A user with nothing recorded gets `cg` — every account that exists today
 * predates this feature and belongs to the Punjab client. Defaulting to "all"
 * instead would hand `ext` incident data to every existing login.
 */
const verticalsForUser = (user) => normalize(user && user.verticals) || [DEFAULT_VERTICAL];

module.exports = {
    DEFAULT_VERTICAL,
    VERTICALS,
    VERTICAL_KEYS,
    isVertical,
    runWithVerticals,
    runWithPendingVerticals,
    setVerticals,
    currentVerticals,
    verticalsForUser,
};
