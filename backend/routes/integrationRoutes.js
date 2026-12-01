const express = require('express');
const Vehicle = require('../models/Vehicle');
const {
  getMockARCRecord,
  importARCRecord
} = require('../services/tekionAdapter');

const router = express.Router();

// Get mock Tekion ARC data
router.get('/tekion/mock', (req, res) => {
  try {
    const data = importARCRecord(getMockARCRecord());

    res.json({
      success: true,
      source: 'Mock Tekion ARC',
      data
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Import vehicle and service history
router.post('/tekion/import', async (req, res) => {
  try {
    const data = importARCRecord(req.body);

    if (!data.vehicle.vin) {
      return res.status(400).json({ error: 'VIN is required' });
    }

    const vehicle = await Vehicle.findOneAndUpdate(
      { vin: data.vehicle.vin },
      {
        $set: data.vehicle,
        $push: {
          serviceHistory: { $each: data.serviceHistory }
        }
      },
      {
        new: true,
        upsert: true,
        runValidators: true
      }
    );

    res.status(200).json({
      success: true,
      message: 'Vehicle imported successfully',
      vehicle
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
