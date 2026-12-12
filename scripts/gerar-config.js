// Gera js/firebase-config.js a partir das variáveis de ambiente do Netlify.
// Uso (automático no build): node scripts/gerar-config.js
const fs = require('fs'), path = require('path');
const mapa = {
  apiKey: 'FIREBASE_API_KEY', authDomain: 'FIREBASE_AUTH_DOMAIN', projectId: 'FIREBASE_PROJECT_ID',
  storageBucket: 'FIREBASE_STORAGE_BUCKET', messagingSenderId: 'FIREBASE_MESSAGING_SENDER_ID', appId: 'FIREBASE_APP_ID'
};
const faltando = Object.values(mapa).filter(v => !process.env[v]);
if (faltando.length) {
  console.log('[gerar-config] Variáveis ausentes (' + faltando.join(', ') + '): mantendo js/firebase-config.js como está (modo demonstração se houver placeholders).');
  process.exit(0);
}
const cfg = Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, process.env[v]]));
const conteudo = `/* ARQUIVO GERADO NO BUILD (scripts/gerar-config.js) a partir das variáveis de ambiente do Netlify. */
const firebaseConfig = ${JSON.stringify(cfg, null, 2)};
const MODO_DEMO = Object.values(firebaseConfig).some(v => v.startsWith("SUA_") || v.startsWith("SEU_"));
`;
fs.writeFileSync(path.join(__dirname, '..', 'js', 'firebase-config.js'), conteudo);
console.log('[gerar-config] js/firebase-config.js gerado com as variáveis de ambiente.');
