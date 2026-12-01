
const express = require('express');
const Vehicle = require('../models/Vehicle');

const router = express.Router();

// GET all vehicles
router.get('/', async (req, res) => {
  try {
    const vehicles = await Vehicle.find().sort({ createdAt: -1 });
    res.json(vehicles);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// VIN decoding using NHTSA
router.get('/vin/:vin', async (req, res) => {
  try {
    const vin = req.params.vin.toUpperCase();

    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
      return res.status(400).json({ error: 'Invalid VIN' });
    }

    const response = await fetch(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`
    );

    if (!response.ok) {
      throw new Error('VIN decoding service unavailable');
    }

    const data = await response.json();
    const result = data.Results?.[0];

    if (!result || !result.Make || !result.Model) {
      return res.status(404).json({ error: 'Vehicle details not found for this VIN' });
    }

    res.json({
      vin,
      make: result.Make,
      model: result.Model,
      year: Number(result.ModelYear) || ''
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// REGISTER vehicle
router.post('/', async (req, res) => {
  try {
    const { vin, make, model, year, packKwh, odometerKm } = req.body;

    if (!make || !model || !year || !packKwh) {
      return res.status(400).json({
        error: 'Make, model, year and battery capacity are required'
      });
    }

    const vehicle = await Vehicle.create({
      vin: vin || undefined,
      make,
      model,
      year,
      packKwh,
      odometerKm: odometerKm || 0
    });

    res.status(201).json(vehicle);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// ADD service history
router.post('/:id/service', async (req, res) => {
  try {
    const { date, type, description, odometerKm, measuredSoH } = req.body;

    const vehicle = await Vehicle.findById(req.params.id);

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found' });
    }

    vehicle.serviceHistory.push({
      date,
      type,
      description,
      odometerKm,
      measuredSoH
    });

    await vehicle.save();

    res.status(201).json({
      success: true,
      vehicle
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE service record
router.delete('/:id/service/:rid', async (req, res) => {
  try {
    const vehicle = await Vehicle.findById(req.params.id);

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found' });
    }

    vehicle.serviceHistory.pull(req.params.rid);
    await vehicle.save();

    res.json({ success: true, message: 'Service record deleted' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE vehicle
router.delete('/:id', async (req, res) => {
  try {
    const vehicle = await Vehicle.findByIdAndDelete(req.params.id);

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found' });
    }

    res.json({ success: true, message: 'Vehicle deleted' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
