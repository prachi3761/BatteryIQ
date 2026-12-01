
const { estimateBatteryHealth } = require('./batteryEstimator');

const evaluateCalibration = (records = []) => {
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('At least one calibration record is required');
  }

  const errors = records.map((record) => {
    const actualSoH = Number(record.actualSoH);

    if (!Number.isFinite(actualSoH) || actualSoH < 0 || actualSoH > 100) {
      throw new Error('Actual SoH must be between 0 and 100');
    }

    if (!record.vehicle || !record.diagnostics) {
      throw new Error('Vehicle and diagnostics are required');
    }

    // Estimator requires TWO arguments
    const predictedResult = estimateBatteryHealth(
      record.vehicle,
      record.diagnostics
    );

    const predictedSoH = Number(predictedResult.soh);

    const error = predictedSoH - actualSoH;

    return {
      predictedSoH,
      actualSoH,
      error: Number(error.toFixed(2)),
      absoluteError: Number(Math.abs(error).toFixed(2))
    };
  });

  const count = errors.length;

  const mae = errors.reduce(
    (sum, item) => sum + item.absoluteError, 0
  ) / count;

  const rmse = Math.sqrt(
    errors.reduce((sum, item) => sum + item.error ** 2, 0) / count
  );

  const bias = errors.reduce(
    (sum, item) => sum + item.error, 0
  ) / count;

  return {
    sampleCount: count,
    mae: Number(mae.toFixed(2)),
    rmse: Number(rmse.toFixed(2)),
    bias: Number(bias.toFixed(2)),
    results: errors,
    note: 'Evaluation only. Accuracy depends on actual battery test data.'
  };
};

module.exports = { evaluateCalibration };
