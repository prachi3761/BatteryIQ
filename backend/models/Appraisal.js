
const mongoose = require('mongoose');

const appraisalSchema = new mongoose.Schema({
  vehicle: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vehicle',
    required: true
  },

  vehicleLabel: {
    type: String,
    required: true
  },

  result: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },

  report: {
    source: {
      type: String,
      default: 'template'
    },
    status: {
      type: String,
      enum: ['pending', 'ready', 'failed'],
      default: 'ready'
    },
    appraiser: {
      type: String,
      default: ''
    },
    customer: {
      type: String,
      default: ''
    }
  },

  finalOffer: {
    type: Number,
    required: true
  },

  overridden: {
    type: Boolean,
    default: false
  },

  note: {
    type: String,
    default: ''
  }

}, { timestamps: true });

module.exports = mongoose.model('Appraisal', appraisalSchema);
