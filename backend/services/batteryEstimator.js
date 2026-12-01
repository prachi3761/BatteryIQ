
const clamp = (value, min, max) =>
  Math.min(max, Math.max(min, value));

const round = (value) =>
  Math.round(value * 10) / 10;

// Prototype coefficients.
// These are illustrative and must be calibrated
// against public EV battery degradation datasets.

function estimateBatteryHealth(vehicle, diagnostics) {
  const {
    odometerKm,
    lifetimeKwh,
    avgSoc,
    avgTemp,
    dcFastPct,
    heatPct,
    deepPerMonth,
    measuredSoH,
    resistanceMohm,
    baselineMohm,
  } = diagnostics;

  const ageYears = Math.max(
    0,
    new Date().getFullYear() - Number(vehicle.year)
  );

  const packKwh = Number(vehicle.packKwh);

  // 1. Estimate lifetime energy throughput
  const estimatedLifetimeKwh =
    lifetimeKwh !== undefined && lifetimeKwh !== ''
      ? Number(lifetimeKwh)
      : Number(odometerKm) * 0.18;

  // 2. Equivalent Full Cycles
  const equivalentCycles =
    estimatedLifetimeKwh / packKwh;

  // 3. Calendar degradation
  const socFactor =
    1 + Math.max(0, Number(avgSoc) - 50) / 100;

  const temperatureFactor =
    Math.exp((Number(avgTemp) - 25) / 30);

  const calendarFade =
    ageYears * 1.5 * socFactor * temperatureFactor;

  // 4. Cycle degradation
  const cycleFade = equivalentCycles * 0.015;

  // 5. Stress degradation
  const fastChargeStress =
    Number(dcFastPct) * 0.025;

  const heatStress =
    Number(heatPct) * 0.03;

  const deepDischargeStress =
    Number(deepPerMonth) * ageYears * 0.04;

  const stressFade =
    fastChargeStress +
    heatStress +
    deepDischargeStress;

  // 6. Physics-inspired estimated SoH
  const calculatedSoH = clamp(
    100 - calendarFade - cycleFade - stressFade,
    30,
    100
  );

  // 7. Optional measured capacity cross-check
  let finalSoH = calculatedSoH;
  let measuredSource = 'model';

  if (measuredSoH !== undefined && measuredSoH !== '') {
    finalSoH =
      calculatedSoH * 0.4 +
      Number(measuredSoH) * 0.6;

    measuredSource = 'measured capacity';
  }

  // 8. Optional resistance cross-check
  let resistance = null;

  if (
    resistanceMohm !== undefined &&
    resistanceMohm !== '' &&
    baselineMohm !== undefined &&
    baselineMohm !== ''
  ) {
    const rise =
      ((Number(resistanceMohm) - Number(baselineMohm)) /
        Number(baselineMohm)) * 100;

    const resistanceSoH = clamp(
      100 - Math.max(0, rise) * 0.35,
      30,
      100
    );

    resistance = {
      rise: round(rise),
      soh: round(resistanceSoH),
    };

    finalSoH = finalSoH * 0.8 + resistanceSoH * 0.2;
  }

  finalSoH = round(clamp(finalSoH, 30, 100));

  // 9. Confidence score based on available evidence
  let confidenceScore = 45;

  if (lifetimeKwh !== undefined && lifetimeKwh !== '') {
    confidenceScore += 10;
  }

  if (measuredSoH !== undefined && measuredSoH !== '') {
    confidenceScore += 25;
  }

  if (resistance) confidenceScore += 10;

  if (Number(odometerKm) > 0) confidenceScore += 5;

  if (Number.isFinite(Number(avgTemp))) {
    confidenceScore += 5;
  }

  confidenceScore = clamp(confidenceScore, 0, 100);

  const confidenceLabel =
    confidenceScore >= 80
      ? 'High'
      : confidenceScore >= 60
        ? 'Medium'
        : 'Low';

  // 10. Remaining useful life estimate
  const totalFade =
    calendarFade + cycleFade + stressFade;

  const annualFade =
    Math.max(totalFade / Math.max(ageYears, 1), 0.5);

  const remainingYears = round(
    Math.max(0, (finalSoH - 70) / annualFade)
  );

  const remainingKm = Math.round(
    remainingYears * 15000
  );

  // 11. Degradation curve
  const curve = [];

  for (let year = 0; year <= 8; year++) {
    const t = year;

    curve.push({
      t,
      me: round(clamp(
        100 - t * annualFade,
        60,
        100
      )),
      gentle: round(clamp(
        100 - t * 1.5,
        60,
        100
      )),
      heavy: round(clamp(
        100 - t * 3.5,
        60,
        100
      )),
    });
  }

  return {
    soh: finalSoH,

    factors: {
      calendar: round(calendarFade),
      cycle: round(cycleFade),
      stress: round(stressFade),
    },

    remainingYears,
    remainingKm,

    confidence: {
      score: confidenceScore,
      label: confidenceLabel,
    },

    measured: measuredSoH !== undefined && measuredSoH !== ''
      ? Number(measuredSoH)
      : null,

    measuredSource,
    resistance,

    inputs: {
      ageYears,
      packKwh,
      equivalentCycles: round(equivalentCycles),
      estimatedLifetimeKwh,
    },

    curve,

    model: {
      calibrated: false,
      note: 'Illustrative prototype coefficients. Calibration on public EV degradation data is required.',
    },

    warnings: [
      'This is a prototype estimate, not a certified battery test.',
    ],
  };
}

module.exports = { estimateBatteryHealth };
