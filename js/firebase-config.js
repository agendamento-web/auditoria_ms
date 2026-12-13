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
  apiKey: "AIzaSyCZlCCCLNv0yGeaVvRkRyMxL6iHPyT3luI",                     // ← cole aqui
  authDomain: "auditoria-ms-44af9.firebaseapp.com",             // ← cole aqui
  projectId: "auditoria-ms-44af9",               // ← cole aqui
  storageBucket: "auditoria-ms-44af9.firebasestorage.app",       // ← cole aqui
  messagingSenderId: "346574718048", // ← cole aqui
  appId: "1:346574718048:web:ef0c569d410779f2fdef05"                        // ← cole aqui
};

// Modo demonstração: ativo enquanto houver algum placeholder.
const MODO_DEMO = Object.values(firebaseConfig).some(v => v.startsWith("SUA_") || v.startsWith("SEU_"));
