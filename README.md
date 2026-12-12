# Controle de Divergências de Inventário

Sistema web (PWA) em HTML, CSS e JavaScript puros. Cada central/loja lança as próprias divergências (Falta/Sobra); o gestor acompanha em tempo real. Banco: **Firebase (Firestore + Auth e-mail/senha)**. Publicação: **GitHub + Netlify**.

> Enquanto `js/firebase-config.js` tiver os valores `SUA_...`/`SEU_...`, o sistema abre em **MODO DEMONSTRAÇÃO** (dados fictícios, tudo funciona sem Firebase).

## Arquivos

| Arquivo | Para quê |
|---|---|
| `index.html` | Página única |
| `css/estilo.css` | Tema claro azul/branco, responsivo |
| `js/firebase-config.js` | **Onde você cola os dados do Firebase** |
| `js/dados.js` | Camada de dados (Firebase ou demonstração) |
| `js/demo-dados.js` | Dados fictícios da demonstração |
| `js/app.js` | Utilitários, menu, roteador |
| `js/auth.js` | Login, criar conta, primeiro acesso, tela de espera |
| `js/divergencias.js` | Nova divergência, rascunhos, pendências, resolvidas, histórico |
| `js/dashboard.js` | Painel, macro e gráficos |
| `js/admin.js` | Administração e rastreabilidade de preços |
| `js/boot.js` | Inicialização |
| `firestore.rules` | Regras de segurança (colar no Firebase) |
| `manifest.json`, `service-worker.js`, `icons/` | PWA |
| `netlify.toml`, `scripts/gerar-config.js` | Publicação e injeção das variáveis de ambiente |

## 1. Testar localmente (modo demonstração)

O service worker exige `localhost` ou HTTPS (não funciona abrindo o arquivo direto).

```bash
cd divergencias
python3 -m http.server 8000      # ou: npx serve .
```
Abra `http://localhost:8000`. Na tela de login há botões para entrar como Administrador, Líder (2 unidades), Leitor ou "Aguardando liberação". Os dados da demonstração ficam no navegador; "Restaurar dados de exemplo" volta ao início.

## 2. Criar o projeto Firebase

1. Acesse https://console.firebase.google.com → **Adicionar projeto**.
2. **Build → Authentication → Começar → E-mail/senha → Ativar**.
3. **Build → Firestore Database → Criar banco de dados** (modo produção; escolha a região mais próxima, ex.: `southamerica-east1`).
4. **Configurações do projeto (engrenagem) → Seus apps → `</>` (Web)** → registre o app → copie o objeto `firebaseConfig`.

## 3. Colar a configuração

**Opção A — manual:** abra `js/firebase-config.js` e troque cada valor `SUA_...`/`SEU_...` pelo valor do seu projeto.

**Opção B — variáveis de ambiente no Netlify (automática):** crie as 6 variáveis abaixo (passo 6). No build, `scripts/gerar-config.js` reescreve `js/firebase-config.js` sozinho. Se alguma variável faltar, o arquivo fica como está.

| Variável | Valor do `firebaseConfig` |
|---|---|
| `FIREBASE_API_KEY` | `apiKey` |
| `FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `FIREBASE_PROJECT_ID` | `projectId` |
| `FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `FIREBASE_APP_ID` | `appId` |

> A chave web do Firebase não é segredo: ela vai para o navegador de qualquer jeito. **Quem protege os dados são as regras do passo 4.**

## 4. Publicar as regras de segurança

Firestore Database → aba **Regras** → apague o conteúdo → cole o arquivo `firestore.rules` → **Publicar**.
As regras barram por nível e por unidade: líder só lê/escreve as unidades vinculadas; leitor só lê; quem aguarda liberação não lê nada; só o administrador lê a rastreabilidade de preços e importa a base; **ninguém apaga nada**.

## 5. Criar o primeiro administrador (Frank e Douglas)

O primeiro admin precisa ser criado à mão, porque ninguém pode liberar o primeiro:

1. Abra o sistema publicado (ou local já com o Firebase configurado), **crie a conta** e conclua o primeiro acesso. Para as unidades aparecerem na lista, crie ao menos uma antes no console: coleção `unidades`, documento com ID `central-cd104` e campos `nome` (string), `tipo` (`central`), `codigo` (string), `ativa` (boolean `true`).
2. No console: **Firestore → `usuarios` → documento da sua conta** → edite: `status` = `liberado`, `nivel` = `admin`, `telasPermitidas` = `["dashboard","nova","pendentes","resolvidas","historico"]`.
3. Entre no sistema. Repita para o segundo admin (ou libere-o pela tela **Administração → Usuários** e mude o nível para Administrador geral).
4. Em **Administração**: cadastre as centrais e lojas, importe a base de produtos e defina a base de inventário (Parâmetros). Depois é só liberar os cadastros que forem chegando.

## 6. Subir no GitHub e publicar no Netlify

```bash
cd divergencias
git init && git add . && git commit -m "Sistema de divergências"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/divergencias.git
git push -u origin main
```
No Netlify: **Add new site → Import an existing project → GitHub** → escolha o repositório. O `netlify.toml` já define build (`node scripts/gerar-config.js`) e pasta de publicação (`.`). Em **Site configuration → Environment variables**, crie as 6 variáveis da tabela (se usar a Opção B) e faça um novo deploy.
Por fim, em Firebase → Authentication → **Configurações → Domínios autorizados**, adicione o domínio do Netlify (`seu-site.netlify.app`).

## Como o sistema funciona (resumo)

- **Níveis:** Administrador geral (Frank e Douglas), Líder (lança/resolve nas suas unidades) e Leitor (só lê as telas liberadas).
- **Primeiro acesso:** conta → nome completo + usuário (até 10, MAIÚSCULO, disponibilidade em tempo real) + unidade → "Aguardando liberação" → admin define nível, unidades e telas.
- **Fluxo:** Rascunho (não entra no painel) → Pendente (conta os dias) → Resolvido (grava data e dias). Cancelar exige justificativa. Não existe apagar.
- **Valores congelados:** custo e venda do dia do lançamento. Recalcular é só do admin, com prévia, em 3 modos; o valor original fica guardado.
- **Rastreabilidade:** toda alteração de custo/venda (importação, lançamento, recálculo) aparece só para o admin, com variação em %; acima de 20% fica em destaque.

## Premissas que você deve conferir com o Frank

- **Macro do painel:** total em falta/sobra = divergências **pendentes** (quantidade × custo congelado). **% divergência** = (falta + sobra em aberto) ÷ **base de inventário** (valor que você informa em Administração → Parâmetros); **acuracidade** = 100% − % divergência. Se a fórmula da planilha for outra, ajuste `js/dashboard.js`.
- Datas são gravadas como texto ISO (`2026-12-12T15:30:00.000Z`) para funcionar igual na demonstração e no Firebase.
- A base de produtos é carregada uma vez por sessão (atualiza ao entrar). O painel de divergências é em tempo real.
- Histórico e rastreabilidade mostram os 500/1000 registros mais recentes (administrador); líderes/leitores veem o histórico das suas unidades.
- Divergência só pode ser lançada para produto que exista na base.
- Offline: o app abre sem sinal e o Firestore guarda escritas para enviar depois, mas o login precisa de internet na primeira vez.
