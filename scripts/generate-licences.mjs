import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const targetDir = resolve('dist/licences');
mkdirSync(targetDir, { recursive: true });

const stockfishPkg = JSON.parse(readFileSync(resolve('node_modules/stockfish/package.json'), 'utf8'));
const chessPkg = JSON.parse(readFileSync(resolve('node_modules/chess.js/package.json'), 'utf8'));
const idbPkg = JSON.parse(readFileSync(resolve('node_modules/idb/package.json'), 'utf8'));
const reactPkg = JSON.parse(readFileSync(resolve('node_modules/react/package.json'), 'utf8'));

copyFileSync(resolve('node_modules/stockfish/Copying.txt'), resolve(targetDir, 'STOCKFISH-GPL-3.0.txt'));
copyFileSync(resolve('docs/assets/fonts/fraunces-OFL.txt'), resolve(targetDir, 'FRAUNCES-OFL.txt'));
copyFileSync(resolve('docs/assets/fonts/nunito-OFL.txt'), resolve(targetDir, 'NUNITO-OFL.txt'));

const notices = `Chess Nook - Open-Source Licences & Attribution
===============================================

1. Stockfish & Stockfish.js (GPL-3.0)
   Package: stockfish@${stockfishPkg.version} (build ${stockfishPkg.buildVersion}, lite single-threaded WASM)
   Source repository: https://github.com/nmrugg/stockfish.js
   Upstream engine: https://github.com/official-stockfish/Stockfish
   Build command (from stockfish.js repo): npm run build-single-lite
   Modifications: Unmodified upstream prebuilt lite single-threaded JS/WASM pair staged directly from npm package stockfish@${stockfishPkg.version}.
   Full licence text: /licences/STOCKFISH-GPL-3.0.txt

2. chess.js (BSD-2-Clause)
   Package: chess.js@${chessPkg.version}
   Source: https://github.com/jhlywa/chess.js

3. idb (ISC)
   Package: idb@${idbPkg.version}
   Source: https://github.com/jakearchibald/idb

4. React & React DOM (MIT)
   Package: react@${reactPkg.version}
   Source: https://github.com/facebook/react

5. Typography (SIL Open Font License 1.1)
   Fraunces Bold: /licences/FRAUNCES-OFL.txt
   Nunito Regular & Bold: /licences/NUNITO-OFL.txt

6. Artwork & Icons
   Original Chess Nook knight mark, chess piece silhouettes, UI icons, and window-seat illustration created for Chess Nook.
`;

writeFileSync(resolve(targetDir, 'THIRD-PARTY-NOTICES.txt'), notices, 'utf8');
console.log('[generate-licences] Generated dist/licences/ notices.');
