/* ============================================================
   CONFIGURAÇÃO DO FIREBASE
   ------------------------------------------------------------
   Cole abaixo os dados do SEU projeto Firebase:
   Console Firebase → Configurações do projeto (engrenagem)
   → "Seus apps" → app Web → "Configuração do SDK".

   Enquanto os valores abaixo forem "SUA_..." / "SEU_...", o sistema
   abre em MODO DEMONSTRAÇÃO (dados fictícios, sem Firebase).

   Opção automática no Netlify: se você criar as variáveis de ambiente
   FIREBASE_API_KEY etc. (veja o README.md), o comando de build
   "node scripts/gerar-config.js" reescreve ESTE arquivo sozinho.
   NÃO coloque credenciais reais no GitHub se o repositório for público
   (a chave do Firebase para web não é secreta, mas quem protege os dados
   são as regras do arquivo firestore.rules).
   ============================================================ */
const firebaseConfig = {
  apiKey: "SUA_API_KEY",                     // ← cole aqui
  authDomain: "SEU_AUTH_DOMAIN",             // ← cole aqui
  projectId: "SEU_PROJECT_ID",               // ← cole aqui
  storageBucket: "SEU_STORAGE_BUCKET",       // ← cole aqui
  messagingSenderId: "SEU_MESSAGING_SENDER_ID", // ← cole aqui
  appId: "SEU_APP_ID"                        // ← cole aqui
};

// Modo demonstração: ativo enquanto houver algum placeholder.
const MODO_DEMO = Object.values(firebaseConfig).some(v => v.startsWith("SUA_") || v.startsWith("SEU_"));
