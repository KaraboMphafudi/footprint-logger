// frontend/script.js
// CO2 emission factors (kg per unit)
const EMISSION_FACTORS = {
    car: { value: 0.21, name: 'Car Travel', category: 'transport', unit: 'km' },
    meat: { value: 4.0, name: 'Meat Consumption', category: 'food', unit: 'meal' },
    electricity: { value: 0.5, name: 'Electricity Use', category: 'energy', unit: 'kWh' }
};

// Global state
let currentUser = null;
let authToken = null;
let logs = [];
let categoryChart = null;
let weeklyChart = null;

// DOM Elements
const authModal = document.getElementById('authModal');
const authBtn = document.getElementById('authBtn');
const logoutBtn = document.getElementById('logoutBtn');
const userStatus = document.getElementById('userStatus');
const addActivityBtn = document.getElementById('addActivityBtn');
const activityType = document.getElementById('activityType');
const quantityInput = document.getElementById('quantity');
const runningTotalSpan = document.getElementById('runningTotal');
const logsListDiv = document.getElementById('logsList');
const categoryFilter = document.getElementById('categoryFilter');
const clearLogsBtn = document.getElementById('clearLogsBtn');
const totalEmissionsSpan = document.getElementById('totalEmissions');
const weeklyEmissionsSpan = document.getElementById('weeklyEmissions');
const communityAvgSpan = document.getElementById('communityAvg');
const streakSpan = document.getElementById('streak');
const weeklySummaryList = document.getElementById('weeklySummaryList');
const goalProgressFill = document.getElementById('goalProgressFill');
const goalMessage = document.getElementById('goalMessage');
const highestCategorySpan = document.getElementById('highestCategory');
const tipsList = document.getElementById('tipsList');

// Tab switching
document.querySelectorAll('[data-dashboard]').forEach(btn => {
    btn.addEventListener('click', () => {
        const panelId = btn.dataset.dashboard + 'Panel';
        document.querySelectorAll('.dashboard-panel').forEach(panel => panel.classList.remove('active'));
        document.getElementById(panelId).classList.add('active');
        document.querySelectorAll('[data-dashboard]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        if (panelId === 'statsPanel') {
            updateStatistics();
        } else if (panelId === 'insightsPanel') {
            updateInsights();
        }
    });
});

// Auth modal handling
authBtn.addEventListener('click', () => {
    authModal.style.display = 'block';
});

document.querySelector('.close').addEventListener('click', () => {
    authModal.style.display = 'none';
});

window.addEventListener('click', (e) => {
    if (e.target === authModal) authModal.style.display = 'none';
});

// Auth tabs
document.querySelectorAll('.auth-tabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.getElementById('loginForm').style.display = tab === 'login' ? 'block' : 'none';
        document.getElementById('registerForm').style.display = tab === 'register' ? 'block' : 'none';
        document.querySelectorAll('.auth-tabs .tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    });
});

// Login form
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginForm').querySelector('input[type="email"]').value;
    const password = document.getElementById('loginForm').querySelector('input[type="password"]').value;
    
    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        
        const data = await response.json();
        if (response.ok) {
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem('authToken', authToken);
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            authModal.style.display = 'none';
            updateAuthUI();
            await loadUserLogs();
            updateRunningTotal();
            updateStatistics();
            updateInsights();
        } else {
            alert(data.message);
        }
    } catch (error) {
        alert('Login failed');
    }
});

// Register form
document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('registerForm').querySelector('input[type="text"]').value;
    const email = document.getElementById('registerForm').querySelector('input[type="email"]').value;
    const password = document.getElementById('registerForm').querySelector('input[type="password"]').value;
    
    try {
        const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });
        
        const data = await response.json();
        if (response.ok) {
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem('authToken', authToken);
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            authModal.style.display = 'none';
            updateAuthUI();
            
            // Check for guest logs to import
            const guestLogs = localStorage.getItem('guestLogs');
            if (guestLogs && JSON.parse(guestLogs).length > 0) {
                if (confirm('You have guest logs. Would you like to import them to your account?')) {
                    await importGuestLogs();
                }
            }
            await loadUserLogs();
            updateRunningTotal();
            updateStatistics();
            updateInsights();
        } else {
            alert(data.message);
        }
    } catch (error) {
        alert('Registration failed');
    }
});

logoutBtn.addEventListener('click', () => {
    authToken = null;
    currentUser = null;
    localStorage.removeItem('authToken');
    localStorage.removeItem('currentUser');
    updateAuthUI();
    loadGuestLogs();
    updateRunningTotal();
    updateLogsList();
    updateStatistics();
    updateInsights();
});

function updateAuthUI() {
    if (currentUser && authToken) {
        userStatus.textContent = `👤 ${currentUser.username}`;
        authBtn.style.display = 'none';
        logoutBtn.style.display = 'block';
    } else {
        userStatus.textContent = 'Guest Mode';
        authBtn.style.display = 'block';
        logoutBtn.style.display = 'none';
    }
}

// LocalStorage operations for guest mode
function saveGuestLogs() {
    localStorage.setItem('guestLogs', JSON.stringify(logs));
}

function loadGuestLogs() {
    const stored = localStorage.getItem('guestLogs');
    if (stored) {
        logs = JSON.parse(stored);
    } else {
        logs = [];
    }
    updateLogsList();
    updateRunningTotal();
    updateStatistics();
    updateInsights();
}

async function importGuestLogs() {
    const guestLogs = JSON.parse(localStorage.getItem('guestLogs') || '[]');
    for (const log of guestLogs) {
        await addLogToServer(log);
    }
    localStorage.removeItem('guestLogs');
    await loadUserLogs();
}

async function loadUserLogs() {
    if (!authToken) return;
    
    try {
        const response = await fetch('/api/logs', {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        if (response.ok) {
            logs = await response.json();
            updateLogsList();
            updateRunningTotal();
        }
    } catch (error) {
        console.error('Failed to load logs:', error);
    }
}

async function addLogToServer(logData) {
    const response = await fetch('/api/logs', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify(logData)
    });
    return response.ok;
}

async function deleteLogFromServer(logId) {
    const response = await fetch(`/api/logs/${logId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
    });
    return response.ok;
}

async function addActivity() {
    const type = activityType.value;
    const quantity = parseFloat(quantityInput.value);
    if (isNaN(quantity) || quantity <= 0) {
        alert('Please enter a valid quantity');
        return;
    }
    
    const factor = EMISSION_FACTORS[type];
    const co2Value = factor.value * quantity;
    const logEntry = {
        activityName: factor.name,
        category: factor.category,
        co2Value: co2Value,
        quantity: quantity,
        unit: factor.unit,
        date: new Date().toISOString()
    };
    
    if (authToken) {
        await addLogToServer(logEntry);
        await loadUserLogs();
    } else {
        logs.unshift({ ...logEntry, _id: Date.now().toString() });
        saveGuestLogs();
        updateLogsList();
    }
    updateRunningTotal();
    updateStatistics();
    updateInsights();
}

async function deleteLog(logId) {
    if (authToken) {
        await deleteLogFromServer(logId);
        await loadUserLogs();
    } else {
        logs = logs.filter(log => log._id !== logId);
        saveGuestLogs();
        updateLogsList();
    }
    updateRunningTotal();
    updateStatistics();
    updateInsights();
}

async function clearAllLogs() {
    if (!confirm('Are you sure you want to clear all logs? This action cannot be undone.')) return;
    
    if (authToken) {
        for (const log of logs) {
            await deleteLogFromServer(log._id);
        }
        await loadUserLogs();
    } else {
        logs = [];
        saveGuestLogs();
        updateLogsList();
    }
    updateRunningTotal();
    updateStatistics();
    updateInsights();
}

function updateRunningTotal() {
    const total = logs.reduce((sum, log) => sum + log.co2Value, 0);
    runningTotalSpan.textContent = `Total Emissions: ${total.toFixed(2)} kg CO₂`;
}

function updateLogsList() {
    const filter = categoryFilter.value;
    const filteredLogs = filter === 'all' 
        ? logs 
        : logs.filter(log => log.category === filter);
    
    if (filteredLogs.length === 0) {
        logsListDiv.innerHTML = '<p>No activities logged yet. Add your first activity above!</p>';
        return;
    }
    
    logsListDiv.innerHTML = filteredLogs.map(log => `
        <div class="log-item">
            <div class="log-info">
                <strong>${log.activityName}</strong> - ${log.quantity} ${log.unit} = ${log.co2Value.toFixed(2)} kg CO₂
                <br>
                <small>${new Date(log.date).toLocaleDateString()}</small>
                <span class="log-category category-${log.category}">${log.category}</span>
            </div>
            <button class="delete-log" onclick="deleteLog('${log._id}')">Delete</button>
        </div>
    `).join('');
}

async function updateStatistics() {
    if (authToken) {
        try {
            const response = await fetch('/api/logs/summary', {
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            if (response.ok) {
                const data = await response.json();
                totalEmissionsSpan.textContent = `${data.allTimeTotal.toFixed(1)} kg`;
                weeklyEmissionsSpan.textContent = `${data.currentWeekTotal.toFixed(1)} kg`;
                communityAvgSpan.textContent = `${data.communityAverage.toFixed(1)} kg`;
                streakSpan.textContent = `${data.streak} days`;
                
                // Update weekly summary
                weeklySummaryList.innerHTML = Object.entries(data.dailyEmissions)
                    .map(([date, amount]) => `<p>${date}: ${amount.toFixed(2)} kg CO₂</p>`)
                    .join('');
                
                updateCategoryChart(data.categoryTotals);
                updateWeeklyChart(data.dailyEmissions);
                return;
            }
        } catch (error) {
            console.error('Failed to fetch statistics:', error);
        }
    }
    
    // Guest mode statistics
    const total = logs.reduce((sum, log) => sum + log.co2Value, 0);
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    
    const weeklyLogs = logs.filter(log => new Date(log.date) >= startOfWeek);
    const weeklyTotal = weeklyLogs.reduce((sum, log) => sum + log.co2Value, 0);
    
    totalEmissionsSpan.textContent = `${total.toFixed(1)} kg`;
    weeklyEmissionsSpan.textContent = `${weeklyTotal.toFixed(1)} kg`;
    communityAvgSpan.textContent = 'Login to compare';
    streakSpan.textContent = 'Login to track';
    
    const categoryTotals = { food: 0, transport: 0, energy: 0 };
    logs.forEach(log => {
        categoryTotals[log.category] += log.co2Value;
    });
    updateCategoryChart(categoryTotals);
    
    const dailyEmissions = {};
    for (let i = 0; i < 7; i++) {
        const day = new Date(startOfWeek);
        day.setDate(startOfWeek.getDate() + i);
        const dayStr = day.toISOString().split('T')[0];
        dailyEmissions[dayStr] = 0;
    }
    weeklyLogs.forEach(log => {
        const dayStr = new Date(log.date).toISOString().split('T')[0];
        if (dailyEmissions[dayStr] !== undefined) {
            dailyEmissions[dayStr] += log.co2Value;
        }
    });
    updateWeeklyChart(dailyEmissions);
    weeklySummaryList.innerHTML = Object.entries(dailyEmissions)
        .map(([date, amount]) => `<p>${date}: ${amount.toFixed(2)} kg CO₂</p>`)
        .join('');
}

function updateCategoryChart(categoryTotals) {
    const ctx = document.getElementById('categoryChart').getContext('2d');
    if (categoryChart) categoryChart.destroy();
    
    categoryChart = new Chart(ctx, {
        type: 'pie',
        data: {
            labels: ['Food', 'Transport', 'Energy'],
            datasets: [{
                data: [categoryTotals.food, categoryTotals.transport, categoryTotals.energy],
                backgroundColor: ['#fbbf24', '#60a5fa', '#f87171']
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

function updateWeeklyChart(dailyEmissions) {
    const ctx = document.getElementById('weeklyChart').getContext('2d');
    if (weeklyChart) weeklyChart.destroy();
    
    const labels = Object.keys(dailyEmissions);
    const data = Object.values(dailyEmissions);
    
    weeklyChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels.map(d => d.slice(5)),
            datasets: [{
                label: 'CO₂ Emissions (kg)',
                data: data,
                backgroundColor: '#667eea'
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'top' } }
        }
    });
}

async function updateInsights() {
    if (authToken) {
        try {
            const response = await fetch('/api/insights', {
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            if (response.ok) {
                const data = await response.json();
                
                if (data.goalProgress.percentage !== null) {
                    goalProgressFill.style.width = `${data.goalProgress.percentage}%`;
                    goalProgressFill.textContent = `${Math.round(data.goalProgress.percentage)}%`;
                }
                goalMessage.textContent = data.goalProgress.message;
                
                if (data.highestCategory) {
                    highestCategorySpan.innerHTML = `${data.highestCategory.category.toUpperCase()}: ${data.highestCategory.amount.toFixed(1)} kg CO₂ this week`;
                } else {
                    highestCategorySpan.textContent = 'No data yet. Add activities to see insights.';
                }
                
                tipsList.innerHTML = data.tips.map(tip => `<li>${tip}</li>`).join('');
                return;
            }
        } catch (error) {
            console.error('Failed to fetch insights:', error);
        }
    }
    
    // Guest mode insights
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    
    const weeklyLogs = logs.filter(log => new Date(log.date) >= startOfWeek);
    const categoryTotals = { food: 0, transport: 0, energy: 0 };
    weeklyLogs.forEach(log => {
        categoryTotals[log.category] += log.co2Value;
    });
    
    const sorted = Object.entries(categoryTotals).sort((a,b) => b[1] - a[1]);
    if (sorted[0] && sorted[0][1] > 0) {
        highestCategorySpan.innerHTML = `${sorted[0][0].toUpperCase()}: ${sorted[0][1].toFixed(1)} kg CO₂ this week`;
    } else {
        highestCategorySpan.textContent = 'No data yet. Add activities to see insights.';
    }
    
    goalMessage.textContent = '📝 Register an account to track weekly reduction goals and get personalized insights!';
    goalProgressFill.style.width = '0%';
    
    tipsList.innerHTML = `
        <li>🌱 Create a free account to save your data and compare with community averages.</li>
        <li>📊 Track your weekly progress and get personalized reduction tips.</li>
        <li>🎯 Set reduction goals and monitor your achievements over time.</li>
    `;
}

// Event listeners
addActivityBtn.addEventListener('click', addActivity);
categoryFilter.addEventListener('change', updateLogsList);
clearLogsBtn.addEventListener('click', clearAllLogs);

// Initialize
function init() {
    const savedToken = localStorage.getItem('authToken');
    const savedUser = localStorage.getItem('currentUser');
    
    if (savedToken && savedUser) {
        authToken = savedToken;
        currentUser = JSON.parse(savedUser);
        updateAuthUI();
        loadUserLogs().then(() => {
            updateRunningTotal();
            updateStatistics();
            updateInsights();
        });
    } else {
        loadGuestLogs();
    }
}

init();


