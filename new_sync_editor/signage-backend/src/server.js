require('express-async-errors'); // makes async route errors reach the handler
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Ensure uploads dir exists, then serve it so devices can download media.
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(path.join(UPLOAD_DIR, 'bundles'), { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/health', (req, res) => res.json({ ok: true, time: Date.now() }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/media', require('./routes/media'));
app.use('/api/bundles', require('./routes/bundles'));
app.use('/api/playlists', require('./routes/playlists'));
app.use('/api/groups', require('./routes/groups'));
app.use('/api/devices', require('./routes/devices'));

// JSON 404 + error handlers
app.use((req, res) => res.status(404).json({ error: 'not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Signage backend running on http://0.0.0.0:${PORT}`);
  console.log('Devices on your LAN should use this machine\'s local IP.');
});
