const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

// Ensure subdirectory portals have a trailing slash so relative JS/CSS paths resolve
app.use((req, res, next) => {
  if (
    req.path === '/student-app' ||
    req.path === '/teacher-app' ||
    req.path === '/super-admin'
  ) {
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    return res.redirect(301, `${req.path}/${query}`);
  }
  next();
});

// Serve static HTML, JS, CSS, and portal subdirectories with cleanUrls support
app.use(
  express.static(ROOT_DIR, {
    extensions: ['html'],
    index: ['index.html'],
  })
);

// Fallback to main admin portal
app.get('*', (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Coaching ERP server running at http://${HOST}:${PORT}`);
});
