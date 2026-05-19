const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(express.json());
app.use(cors());
app.use(express.static(__dirname));

// ================= MONGODB CONNECT =================
const User = require('./models/User');

mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('✅ MongoDB Connected');
    await User.createCollection();
    console.log('✅ Database initialized for Compass');
  })
  .catch(err => console.log('❌ MongoDB Error:', err));

// ================= ROUTES =================
const authRoutes = require('./routes/auth');
const notesRoutes = require('./routes/notes');
const feedbackRoutes = require('./routes/feedback');

app.use('/api/auth', authRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/feedback', feedbackRoutes);

// ================= SERVER START =================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});