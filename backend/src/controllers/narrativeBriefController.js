/**
 * narrativeBriefController — the Narrative Brief PDF for a chosen period.
 * Data: services/narrativeBriefService. Pages: utils/narrativeBriefHtml.
 */
const { buildNarrativeBrief } = require('../services/narrativeBriefService');
const { buildNarrativeBriefHtml } = require('../utils/narrativeBriefHtml');
const { htmlToPdf, sendPdf } = require('./briefPdfController');

/** @route GET /api/cm-dashboard/narrative-brief?from=YYYY-MM-DD&to=YYYY-MM-DD */
const getNarrativeBrief = async (req, res) => {
    try {
        const { from, to } = req.query;
        const data = await buildNarrativeBrief({ from, to });
        const pdf = await htmlToPdf(buildNarrativeBriefHtml(data), { layout: 'brief', fit: true });
        // For the export dialog only: posts in the report that nobody has checked by hand yet.
        res.setHeader('X-Unchecked-Items', String(data.review.unchecked_sided + data.review.waiting));
        res.append('Access-Control-Expose-Headers', 'X-Unchecked-Items');
        return sendPdf(res, pdf, `Punjab-BJP-Narrative-Brief_${from}${from === to ? '' : `_to_${to}`}`);
    } catch (err) {
        if (err.status !== 400) console.error(`[NarrativeBrief] ${err.stack || err.message}`);
        return res.status(err.status || 500).json({ message: err.status === 400 ? err.message : 'The report could not be made. Please try again.' });
    }
};

module.exports = { getNarrativeBrief };
