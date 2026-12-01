
const express = require('express');
const mongoose = require('mongoose');
const PDFDocument = require('pdfkit');

const Vehicle = require('../models/Vehicle');
const Appraisal = require('../models/Appraisal');
const { estimateBatteryHealth } = require('../services/batteryEstimator');

const router = express.Router();

const clamp = (value, min, max) =>
  Math.min(max, Math.max(min, value));

const round = (value) =>
  Math.round(value * 10) / 10;

// Existing template report: used as fallback if Gemini fails.
function buildReport(result) {
  const topFactor = Object.entries(result.factors)
    .sort((a, b) => b[1] - a[1])[0][0];

  const adjustmentDirection =
    result.valuation.adjPct >= 0 ? 'increase' : 'reduction';

  return {
    source: 'template',
    appraiser:
      `Battery SoH is ${result.soh}% with ${result.confidence.label} confidence (${result.confidence.score}/100). ` +
      `Age-expected SoH is ${result.valuation.expectedSoH}%. ` +
      `Battery adjustment is ${result.valuation.adjPct}%. ` +
      `Fade breakdown: calendar ${result.factors.calendar}%, cycle ${result.factors.cycle}%, stress ${result.factors.stress}%. ` +
      `Largest degradation factor: ${topFactor}. Estimated ${result.remainingYears} years and ${result.remainingKm} km until 70% SoH.`,

    customer:
      `Your EV battery currently has an estimated ${result.soh}% of its original capacity. ` +
      `Compared with the expected health for a vehicle of this age, the battery causes a ${Math.abs(result.valuation.adjPct)}% ${adjustmentDirection} in the trade-in value. ` +
      `The estimated remaining useful life is ${result.remainingYears} years.`
  };
}

// Gemini AI explanation with retry and fallback.
async function buildAIReport(result) {
  const fallback = buildReport(result);

  if (!process.env.GEMINI_API_KEY) {
    console.log('GEMINI_API_KEY missing. Using template report.');
    return fallback;
  }

  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const { GoogleGenAI } = await import('@google/genai');

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY
      });

      const prompt = `
You are an EV battery appraisal report assistant.

Write two concise explanations using ONLY the calculated data below.
Never change or invent numerical values.
Do not claim that this is a certified battery test.
This is an illustrative prototype estimate.

Battery SoH: ${result.soh}%
Confidence: ${result.confidence.label} (${result.confidence.score}/100)
Expected SoH: ${result.valuation.expectedSoH}%
Battery adjustment: ${result.valuation.adjPct}%
Calendar fade: ${result.factors.calendar}%
Cycle fade: ${result.factors.cycle}%
Stress fade: ${result.factors.stress}%
Remaining useful life: ${result.remainingYears} years
Remaining distance: ${result.remainingKm} km
Trade-in value: Rs. ${result.valuation.tradeIn}
Resale range: Rs. ${result.valuation.resaleLow} to Rs. ${result.valuation.resaleHigh}

Return ONLY valid JSON:
{
  "appraiser": "Professional technical explanation",
  "customer": "Simple customer-friendly explanation"
}
`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt
      });

      const raw = response.text?.trim();

      if (!raw) {
        console.log('Gemini returned empty response. Using template.');
        return fallback;
      }

      const cleaned = raw
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const generated = JSON.parse(cleaned);

      if (
        typeof generated.appraiser !== 'string' ||
        typeof generated.customer !== 'string' ||
        !generated.appraiser.trim() ||
        !generated.customer.trim()
      ) {
        console.log('Gemini returned invalid format. Using template.');
        return fallback;
      }

      console.log('Gemini AI report generated successfully.');

      return {
        source: 'gemini',
        appraiser: generated.appraiser.trim(),
        customer: generated.customer.trim()
      };

    } catch (error) {
      const message = error?.message || String(error);

      console.error(
        `Gemini attempt ${attempt}/${maxAttempts} failed:`,
        message
      );

      const isTemporaryError =
        /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|500|502|504|overloaded|high demand/i
          .test(message);

      if (!isTemporaryError || attempt === maxAttempts) {
        console.log('Using fallback template report.');
        return fallback;
      }

      const delayMs = attempt * 3000;

      console.log(
        `Retrying Gemini in ${delayMs / 1000} seconds...`
      );

      await new Promise(resolve =>
        setTimeout(resolve, delayMs)
      );
    }
  }

  return fallback;
}

// GET all appraisals
router.get('/', async (req, res) => {
  try {
    const appraisals = await Appraisal.find()
      .populate('vehicle')
      .sort({ createdAt: -1 });

    res.json(appraisals.map((item) => {
      const data = item.toObject();
      data.vehicle =
        item.vehicle?._id?.toString() || data.vehicle?.toString();
      return data;
    }));

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// CREATE battery appraisal
router.post('/', async (req, res) => {
  try {
    const { vehicleId, diagnostics, baseValue } = req.body;

    if (!mongoose.Types.ObjectId.isValid(vehicleId)) {
      return res.status(400).json({
        error: 'Valid vehicle ID is required'
      });
    }

    const vehicle = await Vehicle.findById(vehicleId);

    if (!vehicle) {
      return res.status(404).json({
        error: 'Vehicle not found'
      });
    }

    const d = diagnostics || {};

    const required = [
      'odometerKm',
      'avgSoc',
      'avgTemp',
      'dcFastPct',
      'heatPct',
      'deepPerMonth'
    ];

    for (const key of required) {
      if (
        d[key] === undefined ||
        d[key] === '' ||
        !Number.isFinite(Number(d[key]))
      ) {
        return res.status(400).json({
          error: `${key} is required and must be numeric`
        });
      }
    }

    const ranges = {
      odometerKm: [0, 1000000],
      lifetimeKwh: [0, 500000],
      avgSoc: [0, 100],
      avgTemp: [-30, 60],
      dcFastPct: [0, 100],
      heatPct: [0, 100],
      deepPerMonth: [0, 60],
      measuredSoH: [30, 100],
      resistanceMohm: [0.1, 1000],
      baselineMohm: [0.1, 1000]
    };

    for (const [key, [min, max]] of Object.entries(ranges)) {
      if (d[key] === undefined || d[key] === '') continue;

      const value = Number(d[key]);

      if (
        !Number.isFinite(value) ||
        value < min ||
        value > max
      ) {
        return res.status(400).json({
          error: `${key} must be between ${min} and ${max}`
        });
      }
    }

    const hasResistance =
      d.resistanceMohm !== undefined && d.resistanceMohm !== '';

    const hasBaseline =
      d.baselineMohm !== undefined && d.baselineMohm !== '';

    if (hasResistance !== hasBaseline) {
      return res.status(400).json({
        error: 'Enter both resistance values or leave both blank'
      });
    }

    if (
      !(Number(baseValue) > 0) ||
      !Number.isFinite(Number(baseValue))
    ) {
      return res.status(400).json({
        error: 'Base trade-in value must be above zero'
      });
    }

    const cleanDiagnostics = {};

    for (const key of Object.keys(ranges)) {
      if (d[key] !== undefined && d[key] !== '') {
        cleanDiagnostics[key] = Number(d[key]);
      }
    }

    // Existing battery health calculation
    const estimate = estimateBatteryHealth(
      vehicle,
      cleanDiagnostics
    );

    // Existing valuation calculation
    const expectedSoH = round(
      clamp(100 - 1.9 * estimate.inputs.ageYears, 0, 100)
    );

    const adjPct = round(
      clamp((estimate.soh - expectedSoH) * 1.5, -15, 8)
    );

    const base = Number(baseValue);
    const tradeIn = round(base * (1 + adjPct / 100));
    const resale = tradeIn * 1.12;

    const result = {
      ...estimate,
      valuation: {
        base,
        expectedSoH,
        adjPct,
        tradeIn: round(tradeIn),
        resaleLow: round(resale * 0.97),
        resaleHigh: round(resale * 1.03)
      }
    };

    // AI only generates explanations, not calculations.
    const report = await buildAIReport(result);

    const appraisal = await Appraisal.create({
      vehicle: vehicle._id,
      vehicleLabel: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
      result,
      report,
      finalOffer: tradeIn
    });

    res.status(201).json(appraisal);

  } catch (error) {
    console.error('Appraisal error:', error);

    res.status(500).json({
      error: error.message || 'Battery assessment failed'
    });
  }
});

// DOWNLOAD APPRAISAL PDF
router.get('/:id/pdf', async (req, res) => {
  try {
    const appraisal = await Appraisal.findById(req.params.id)
      .populate('vehicle');

    if (!appraisal) {
      return res.status(404).json({
        error: 'Appraisal not found'
      });
    }

    const vehicle = appraisal.vehicle;
    const result = appraisal.result;

    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="BatteryIQ-${appraisal._id}.pdf"`
    );

    doc.pipe(res);

    doc.fontSize(25).text('BatteryIQ', {
      align: 'center'
    });

    doc.fontSize(12).text(
      'EV Battery Health & Trade-In Report',
      { align: 'center' }
    );

    doc.moveDown(2);

    doc.fontSize(17).text('Vehicle Details');
    doc.moveDown(0.5);

    doc.fontSize(11);
    doc.text(`Vehicle: ${appraisal.vehicleLabel}`);
    doc.text(`VIN: ${vehicle?.vin || 'Not provided'}`);
    doc.text(`Battery capacity: ${vehicle?.packKwh || 'N/A'} kWh`);
    doc.text(`Odometer: ${vehicle?.odometerKm || 0} km`);
    doc.text(
      `Assessment date: ${new Date(appraisal.createdAt).toLocaleDateString('en-IN')}`
    );

    doc.moveDown();
    doc.fontSize(17).text('Battery Health Assessment');
    doc.moveDown(0.5);

    doc.fontSize(11);
    doc.text(`Estimated State of Health: ${result.soh}%`);
    doc.text(
      `Confidence: ${result.confidence.label} (${result.confidence.score}/100)`
    );
    doc.text(`Remaining useful life: ${result.remainingYears} years`);
    doc.text(`Remaining distance: ${result.remainingKm} km`);

    doc.moveDown();
    doc.fontSize(17).text('Degradation Breakdown');
    doc.moveDown(0.5);

    doc.fontSize(11);
    doc.text(`Calendar fade: ${result.factors.calendar}%`);
    doc.text(`Cycle fade: ${result.factors.cycle}%`);
    doc.text(`Stress fade: ${result.factors.stress}%`);

    doc.moveDown();
    doc.fontSize(17).text('Trade-In Valuation');
    doc.moveDown(0.5);

    doc.fontSize(11);
    doc.text(`Base value: Rs. ${result.valuation.base}`);
    doc.text(`Battery adjustment: ${result.valuation.adjPct}%`);
    doc.text(`Recommended trade-in: Rs. ${result.valuation.tradeIn}`);
    doc.text(`Final offer: Rs. ${appraisal.finalOffer}`);

    doc.text(
      `Recommended resale range: Rs. ${result.valuation.resaleLow} - Rs. ${result.valuation.resaleHigh}`
    );

    doc.moveDown();
    doc.fontSize(17).text('Appraiser Explanation');
    doc.moveDown(0.5);

    doc.fontSize(11).text(
      appraisal.report?.appraiser || 'No explanation available'
    );

    doc.moveDown();
    doc.fontSize(17).text('Customer Explanation');
    doc.moveDown(0.5);

    doc.fontSize(11).text(
      appraisal.report?.customer || 'No explanation available'
    );

    doc.moveDown(2);
    doc.fontSize(9).text(
      'Disclaimer: This is an illustrative prototype estimate, not a certified battery test. Model coefficients are not calibrated.'
    );

    doc.end();

  } catch (error) {
    console.error('PDF generation error:', error);

    if (!res.headersSent) {
      res.status(500).json({
        error: 'Unable to generate appraisal PDF'
      });
    }
  }
});

// UPDATE final offer
router.patch('/:id', async (req, res) => {
  try {
    const { finalOffer, note } = req.body;

    const appraisal = await Appraisal.findById(req.params.id);

    if (!appraisal) {
      return res.status(404).json({
        error: 'Appraisal not found'
      });
    }

    if (finalOffer !== undefined && finalOffer !== '') {
      const amount = Number(finalOffer);

      if (!Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({
          error: 'Invalid final offer'
        });
      }

      appraisal.overridden =
        amount !== appraisal.result.valuation.tradeIn;

      appraisal.finalOffer = amount;
    }

    if (note !== undefined) {
      appraisal.note = note;
    }

    await appraisal.save();

    res.json(appraisal);

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

module.exports = router;

