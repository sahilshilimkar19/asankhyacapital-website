// CloudFront Function (viewer-request, runtime cloudfront-js-2.0): canonical host, redirects, clean URLs.
// Mirrors what Vercel does today (vercel.json: cleanUrls, trailingSlash: false, /bharat-fund redirects).
//
//   www.asankhyacapital.com/<path>   -> 308 https://asankhyacapital.com/<path>
//   /index.html, /index              -> 308 /
//   /bharat-fund(.html)(/)           -> 308 /bharat-growth-fund
//   /about.html                      -> 308 /about
//   /about/                          -> 308 /about
//   /                                -> untouched (default root object serves index.html)
//   /about                           -> rewritten to /about.html (address bar unchanged)
//   /assets/x.js, /sitemap.xml, ...  -> untouched
//
// Every redirect is a single hop to an absolute https://asankhyacapital.com URL and keeps the query
// string (UTM tags). Unknown pages become /<name>.html, which S3 answers with 403; the distribution's
// custom error responses turn that into HTTP 404 with /404.html.

var CANONICAL_HOST = 'asankhyacapital.com';

var REDIRECTS = {
  '/index': '/',
  '/bharat-fund': '/bharat-growth-fund',
};

function queryString(qs) {
  var parts = [];
  for (var key in qs) {
    var entry = qs[key];
    if (entry.multiValue) {
      for (var i = 0; i < entry.multiValue.length; i++) {
        var v = entry.multiValue[i].value;
        parts.push(v === '' ? key : key + '=' + v);
      }
    } else {
      parts.push(entry.value === '' ? key : key + '=' + entry.value);
    }
  }
  return parts.length ? '?' + parts.join('&') : '';
}

function redirect(path, request) {
  return {
    statusCode: 308,
    statusDescription: 'Permanent Redirect',
    headers: {
      location: { value: 'https://' + CANONICAL_HOST + path + queryString(request.querystring) },
    },
  };
}

function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';

  // Work out the canonical path for this request.
  var path = uri;
  while (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  if (path.endsWith('.html')) {
    path = path.slice(0, -5);
    if (path === '') {
      path = '/';
    }
  }
  if (REDIRECTS[path]) {
    path = REDIRECTS[path];
  }

  // Wrong host (www) or non-canonical path: one redirect straight to the final URL.
  if (host === 'www.' + CANONICAL_HOST || path !== uri) {
    return redirect(path, request);
  }

  if (uri === '/') {
    return request;
  }

  // Extensionless last segment: serve the matching .html page.
  var lastSegment = uri.slice(uri.lastIndexOf('/') + 1);
  if (lastSegment.indexOf('.') === -1) {
    request.uri = uri + '.html';
  }
  return request;
}
