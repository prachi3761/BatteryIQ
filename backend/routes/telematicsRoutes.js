
const express = require('express');
const Vehicle = require('../models/Vehicle');

const router = express.Router();

// Simulated EV telematics feed
router.get('/:vehicleId', async (req, res) => {
  try {
    const vehicle = await Vehicle.findById(req.params.vehicleId);

    if (!vehicle) {
      return res.status(404).json({
        error: 'Vehicle not found'
      });
    }

    const latestTest = [...(vehicle.serviceHistory || [])]
      .filter(
        (record) =>
          record.type === 'Battery capacity test' &&
          record.measuredSoH != null
      )
      .sort((a, b) => new Date(b.date) - new Date(a.date))[0];

    const data = {
      odometerKm: vehicle.odometerKm || 12000,
      lifetimeKwh: 18000,
      avgSoc: 75,
      avgTemp: 30,
      dcFastPct: 20,
      heatPct: 10,
      deepPerMonth: 2
    };

    if (latestTest) {
      data.measuredSoH = latestTest.measuredSoH;
      if (latestTest.odometerKm != null) {
        data.odometerKm = latestTest.odometerKm;
      }
    }

    res.json({
      source: 'BatteryIQ Mock Telematics',
      profile: 'moderate',
      data,
      simulated: true
    });

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

module.exports = router;
