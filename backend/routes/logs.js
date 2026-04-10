const express = require('express');
const auth = require('../middleware/auth');
const Log = require('../models/Log');
const User = require('../models/User');
const router = express.Router();

// Get all logs for authenticated user
router.get('/', auth, async (req, res) => {
  try {
    const logs = await Log.find({ userId: req.userId }).sort({ date: -1 });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Add a new log
router.post('/', auth, async (req, res) => {
  try {
    const { activityName, category, co2Value, quantity, unit, date } = req.body;
    const log = new Log({
      userId: req.userId,
      activityName,
      category,
      co2Value,
      quantity,
      unit,
      date: date || new Date()
    });
    await log.save();
    res.status(201).json(log);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete a log
router.delete('/:id', auth, async (req, res) => {
  try {
    const log = await Log.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!log) {
      return res.status(404).json({ message: 'Log not found' });
    }
    res.json({ message: 'Log deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get summary statistics for dashboard
router.get('/summary', auth, async (req, res) => {
  try {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    
    const startOfPrevWeek = new Date(startOfWeek);
    startOfPrevWeek.setDate(startOfPrevWeek.getDate() - 7);
    
    const currentWeekLogs = await Log.find({
      userId: req.userId,
      date: { $gte: startOfWeek }
    });
    
    const prevWeekLogs = await Log.find({
      userId: req.userId,
      date: { $gte: startOfPrevWeek, $lt: startOfWeek }
    });
    
    const allLogs = await Log.find({ userId: req.userId });
    
    const currentWeekTotal = currentWeekLogs.reduce((sum, log) => sum + log.co2Value, 0);
    const prevWeekTotal = prevWeekLogs.reduce((sum, log) => sum + log.co2Value, 0);
    const allTimeTotal = allLogs.reduce((sum, log) => sum + log.co2Value, 0);
    
    const categoryTotals = { food: 0, transport: 0, energy: 0 };
    allLogs.forEach(log => {
      categoryTotals[log.category] += log.co2Value;
    });
    
    const dailyEmissions = {};
    for (let i = 0; i < 7; i++) {
      const day = new Date(startOfWeek);
      day.setDate(startOfWeek.getDate() + i);
      const dayStr = day.toISOString().split('T')[0];
      dailyEmissions[dayStr] = 0;
    }
    currentWeekLogs.forEach(log => {
      const dayStr = new Date(log.date).toISOString().split('T')[0];
      if (dailyEmissions[dayStr] !== undefined) {
        dailyEmissions[dayStr] += log.co2Value;
      }
    });
    
    let streak = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 0; i < 30; i++) {
      const checkDate = new Date(today);
      checkDate.setDate(today.getDate() - i);
      const nextDay = new Date(checkDate);
      nextDay.setDate(checkDate.getDate() + 1);
      const hasLog = await Log.findOne({
        userId: req.userId,
        date: { $gte: checkDate, $lt: nextDay }
      });
      if (hasLog) {
        streak++;
      } else {
        break;
      }
    }
    
    const allUsers = await User.find({}, '_id');
    const userIds = allUsers.map(u => u._id);
    const communityLogsThisWeek = await Log.find({
      userId: { $in: userIds },
      date: { $gte: startOfWeek }
    });
    const userWeekTotals = {};
    communityLogsThisWeek.forEach(log => {
      const uid = log.userId.toString();
      userWeekTotals[uid] = (userWeekTotals[uid] || 0) + log.co2Value;
    });
    const communityAverage = Object.values(userWeekTotals).length > 0
      ? Object.values(userWeekTotals).reduce((a, b) => a + b, 0) / Object.values(userWeekTotals).length
      : 0;
    
    res.json({
      currentWeekTotal,
      prevWeekTotal,
      allTimeTotal,
      categoryTotals,
      dailyEmissions,
      streak,
      communityAverage
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
