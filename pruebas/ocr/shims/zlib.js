const pako = require('pako'); module.exports = { gunzipSync: (d) => pako.ungzip(d) };
