#!/bin/sh
# Mac et Linux : installe ce qu'il faut, puis lance le jeu.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Installe d'abord Node.js : https://nodejs.org"; exit 1; }
npm install --no-audit --no-fund && npm start
