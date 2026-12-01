
const mongoose = require('mongoose');

const serviceRecordSchema = new mongoose.Schema({
  date: {
    type: Date,
    required: true
  },
  type: {
    type: String,
    trim: true,
    default: 'Service'
  },
  odometerKm: {
    type: Number,
    default: null
  },
  measuredSoH: {
    type: Number,
    min: 30,
    max: 100,
    default: null
  },
  description: {
    type: String,
    trim: true,
    default: ''
  }
});

const vehicleSchema = new mongoose.Schema({
  vin: {
    type: String,
    trim: true,
    uppercase: true,
    sparse: true,
    unique: true
  },
  make: {
    type: String,
    required: true,
    trim: true
  },
  model: {
    type: String,
    required: true,
    trim: true
  },
  year: {
    type: Number,
    required: true
  },
  packKwh: {
    type: Number,
    required: true
  },
  odometerKm: {
    type: Number,
    default: 0
  },
  serviceHistory: [serviceRecordSchema]
}, {
  timestamps: true
});

module.exports = mongoose.model('Vehicle', vehicleSchema);

