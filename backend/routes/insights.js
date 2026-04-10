const express = require('express');
const auth = require('../middleware/auth');
const Log = require('../models/Log');
const User = require('../models/User');
const router = express.Router();

router.get('/', auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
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
    
    const currentTotal = currentWeekLogs.reduce((sum, log) => sum + log.co2Value, 0);
    const prevTotal = prevWeekLogs.reduce((sum, log) => sum + log.co2Value, 0);
    
    const categoryEmissions = { food: 0, transport: 0, energy: 0 };
    currentWeekLogs.forEach(log => {
      categoryEmissions[log.category] += log.co2Value;
    });
    
    const sortedCategories = Object.entries(categoryEmissions).sort((a, b) => b[1] - a[1]);
    const highestCategory = sortedCategories[0]?.[0] || null;
    const highestAmount = sortedCategories[0]?.[1] || 0;
    
    const tips = [];
    if (highestCategory === 'food') {
      tips.push('🥩 Try meatless Mondays - reducing meat consumption can significantly lower your food carbon footprint.');
      tips.push('🌱 Buy local and seasonal produce to reduce transportation emissions.');
      tips.push('🍽️ Plan meals to reduce food waste - wasted food generates methane in landfills.');
    } else if (highestCategory === 'transport') {
      tips.push('🚲 Consider biking or walking for short trips instead of driving.');
      tips.push('🚌 Use public transportation or carpool to reduce per-person emissions.');
      tips.push('✈️ For long distances, trains produce up to 90% less CO2 than flights.');
    } else if (highestCategory === 'energy') {
      tips.push('💡 Switch to LED bulbs - they use 75% less energy than incandescent.');
      tips.push('🔌 Unplug electronics when not in use to eliminate phantom power draw.');
      tips.push('🌞 Consider renewable energy options like solar panels or green energy plans.');
    } else {
      tips.push('📊 Start logging activities to get personalized reduction tips!');
      tips.push('🎯 Set a weekly reduction goal to track your progress.');
    }
    
    if (prevTotal > 0 && currentTotal > prevTotal) {
      tips.push(`⚠️ Your emissions increased by ${((currentTotal - prevTotal) / prevTotal * 100).toFixed(1)}% compared to last week. Review your highest impact activities.`);
    } else if (prevTotal > 0 && currentTotal < prevTotal) {
      tips.push(`🎉 Great job! Your emissions decreased by ${((prevTotal - currentTotal) / prevTotal * 100).toFixed(1)}% compared to last week. Keep it up!`);
    }
    
    const goalPercentage = user.weeklyReductionGoal || 10;
    const targetWeeklyTotal = prevTotal * (1 - goalPercentage / 100);
    let progressToGoal = null;
    let goalMessage = '';
    
    if (prevTotal > 0) {
      const reductionNeeded = Math.max(0, currentTotal - targetWeeklyTotal);
      const reductionPercentOfGoal = prevTotal > 0 
        ? ((prevTotal - currentTotal) / (prevTotal * goalPercentage / 100)) * 100
        : 0;
      progressToGoal = Math.min(100, Math.max(0, reductionPercentOfGoal));
      
      if (currentTotal <= targetWeeklyTotal) {
        goalMessage = `🎯 You've achieved your ${goalPercentage}% reduction goal! Current emissions: ${currentTotal.toFixed(1)} kg CO2 vs target ${targetWeeklyTotal.toFixed(1)} kg CO2.`;
      } else {
        goalMessage = `📉 To reach your ${goalPercentage}% reduction goal, reduce by ${reductionNeeded.toFixed(1)} kg CO2 this week. Target: ${targetWeeklyTotal.toFixed(1)} kg CO2.`;
      }
    } else {
      goalMessage = `🎯 Set a baseline by logging activities this week. Your goal is to reduce by ${goalPercentage}% from your first full week.`;
    }
    
    res.json({
      highestCategory: highestCategory ? { category: highestCategory, amount: highestAmount } : null,
      tips,
      goalProgress: {
        percentage: progressToGoal,
        message: goalMessage,
        targetWeeklyTotal: prevTotal > 0 ? targetWeeklyTotal : null,
        currentWeeklyTotal: currentTotal,
        previousWeeklyTotal: prevTotal,
        goalPercentage
      },
      weekComparison: {
        currentTotal,
        previousTotal: prevTotal,
        percentChange: prevTotal > 0 ? ((currentTotal - prevTotal) / prevTotal * 100) : 0
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;