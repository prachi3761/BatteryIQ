
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const connectDB = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const appraisalRoutes = require('./routes/appraisalRoutes');
const telematicsRoutes = require('./routes/telematicsRoutes');
const integrationRoutes = require('./routes/integrationRoutes');
const calibrationRoutes = require('./routes/calibrationRoutes');
const aiRoutes = require('./routes/aiRoutes');

const app = express();

app.use(cors());
app.use(express.json());

// Health check
app.get('/', (req, res) => {
  res.json({
    message: 'BatteryIQ Backend is running successfully!',
    status: 'OK'
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'BatteryIQ API is working'
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/appraisals', appraisalRoutes);
app.use('/api/telematics', telematicsRoutes);
app.use('/api/integrations', integrationRoutes);
app.use('/api/calibration', calibrationRoutes);
app.use('/api/ai', aiRoutes);



const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`BatteryIQ server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
};

startServer();
