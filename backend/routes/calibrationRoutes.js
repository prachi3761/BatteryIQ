const express = require('express');
const { evaluateCalibration } = require('../services/calibrationService');

const router = express.Router();

// Evaluate battery model accuracy
router.post('/evaluate', (req, res) => {
  try {
    const { records } = req.body;

    const report = evaluateCalibration(records);

    res.json({
      success: true,
      message: 'Calibration evaluation completed',
      report
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
