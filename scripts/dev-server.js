const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function sendFile(res, filePath, extraHeaders = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType, ...extraHeaders });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let pathname;
  try {
    pathname = decodeURIComponent(urlObj.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (pathname === '/sw.js') {
    return sendFile(res, path.join(ROOT_DIR, 'sw.js'), {
      'Service-Worker-Allowed': '/',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    });
  }

  const hostHeader = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (
    hostHeader === 'admin.sarkarisetu.site' &&
    !pathname.startsWith('/public/') &&
    !pathname.startsWith('/assets/') &&
    pathname !== '/db-config.js' &&
    pathname !== '/younex-loader.js' &&
    pathname !== '/younex-pwa.js' &&
    pathname !== '/demo-sandbox.js' &&
    pathname !== '/younex-logo.svg' &&
    pathname !== '/favicon.svg' &&
    pathname !== '/site.webmanifest'
  ) {
    return sendFile(res, path.join(ROOT_DIR, 'super-admin', 'index.html'));
  }

  if (
    hostHeader === 'sscgd.sarkarisetu.site' &&
    !pathname.startsWith('/ssc-gd/') &&
    !pathname.startsWith('/public/') &&
    !pathname.startsWith('/assets/') &&
    pathname !== '/db-config.js' &&
    pathname !== '/younex-loader.js' &&
    pathname !== '/younex-pwa.js' &&
    pathname !== '/demo-sandbox.js' &&
    pathname !== '/younex-logo.svg' &&
    pathname !== '/favicon.svg' &&
    pathname !== '/site.webmanifest'
  ) {
    return sendFile(res, path.join(ROOT_DIR, 'ssc-gd', 'index.html'));
  }

  // Redirect subdirectory portals without trailing slash so relative assets resolve
  if (pathname === '/student-app' || pathname === '/teacher-app' || pathname === '/super-admin' || pathname === '/ssc-gd') {
    res.writeHead(301, { Location: `${pathname}/${urlObj.search}` });
    res.end();
    return;
  }

  let normalizedPath = pathname === '/' ? '/index.html' : pathname;
  if (pathname === '/portal' || pathname === '/portal/' || pathname === '/coaching-admin' || pathname === '/coaching-admin/') {
    normalizedPath = '/portal.html';
  } else if (pathname === '/admission' || pathname === '/admission/') {
    normalizedPath = '/admission.html';
  } else if (/^\/i\/[^/]+\/?$/i.test(pathname) || pathname === '/institute' || pathname === '/institute/') {
    normalizedPath = '/institute.html';
  } else if (pathname === '/results' || pathname === '/results/') {
    normalizedPath = '/results.html';
  }
  const candidate = path.resolve(ROOT_DIR, '.' + normalizedPath);

  // Prevent directory traversal outside ROOT_DIR
  if (candidate !== ROOT_DIR && !candidate.startsWith(ROOT_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  // Try exact file, directory index.html, or cleanUrl .html
  if (fs.existsSync(candidate)) {
    const stat = fs.statSync(candidate);
    if (stat.isDirectory()) {
      const idx = path.join(candidate, 'index.html');
      if (fs.existsSync(idx)) return sendFile(res, idx);
    } else {
      return sendFile(res, candidate);
    }
  } else if (fs.existsSync(candidate + '.html')) {
    return sendFile(res, candidate + '.html');
  }

  // Fallback to root index.html
  sendFile(res, path.join(ROOT_DIR, 'index.html'));
});

server.listen(PORT, HOST, () => {
  console.log(`Static preview server running at http://${HOST}:${PORT}`);
});
