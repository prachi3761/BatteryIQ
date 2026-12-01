// BatteryIQ - Tekion ARC Integration Adapter
// Prototype adapter using mock ARC data.
// Replace mock source with official Tekion API when credentials are available.

const normalizeVehicle = (record) => {
  if (!record) {
    throw new Error('Vehicle record is required');
  }

  return {
    vin: String(record.vin || '').trim().toUpperCase(),
    make: String(record.make || '').trim(),
    model: String(record.model || '').trim(),
    year: Number(record.year),
    odometerKm: Number(record.odometerKm || 0),
    packKwh: Number(record.packKwh || 0)
  };
};

const normalizeServiceHistory = (records = []) => {
  if (!Array.isArray(records)) {
    throw new Error('Service history must be an array');
  }

  return records.map((record) => ({
    date: record.date || new Date(),
    type: record.type || 'General service',
    odometerKm: Number(record.odometerKm || 0),
    measuredSoH:
      record.measuredSoH == null
        ? undefined
        : Number(record.measuredSoH),
    description: record.description || 'Imported from Tekion ARC'
  }));
};

// Mock ARC payload for prototype testing
const getMockARCRecord = () => ({
  vehicle: {
    vin: 'TEST1234567890001',
    make: 'Tata',
    model: 'Nexon EV',
    year: 2024,
    odometerKm: 12000,
    packKwh: 40.5
  },

  serviceHistory: [
    {
      date: '2026-01-15',
      type: 'Battery capacity test',
      odometerKm: 10000,
      measuredSoH: 95,
      description: 'Mock ARC battery capacity test'
    },
    {
      date: '2026-02-10',
      type: 'Software / BMS update',
      odometerKm: 11000,
      description: 'Mock ARC BMS update'
    }
  ]
});

const importARCRecord = (payload) => {
  if (!payload || !payload.vehicle) {
    throw new Error('Invalid ARC payload');
  }

  return {
    vehicle: normalizeVehicle(payload.vehicle),
    serviceHistory: normalizeServiceHistory(payload.serviceHistory)
  };
};

module.exports = {
  getMockARCRecord,
  importARCRecord
};