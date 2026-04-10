const mongoose = require('mongoose');

const LogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  activityName: { type: String, required: true },
  category: { type: String, enum: ['food', 'transport', 'energy'], required: true },
  co2Value: { type: Number, required: true },
  quantity: { type: Number, required: true },
  unit: { type: String, default: '' },
  date: { type: Date, default: Date.now }
});

LogSchema.index({ userId: 1, date: -1 });

module.exports = mongoose.model('Log', LogSchema);