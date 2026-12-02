#!/bin/sh
cd "$(dirname "$0")"; cat src/*.js > app.js; node --check app.js 2>&1 | head -20; wc -l app.js
