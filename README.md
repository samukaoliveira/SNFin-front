# SNFin Front

Interface do SNFin em Angular, seguindo a identidade visual da aplicação Python: logo original, tons de verde, fundo cinza claro, cards brancos e tabelas com cabeçalho verde.

## Requisitos

- Node.js 20.19+, 22.12+ ou 24+
- API Java em execução em `http://127.0.0.1:8080`

## Executar

```bash
npm install
npm start
```

Abra `http://localhost:4200` e entre com o usuário e a senha configurados na API Java. Os valores padrão são `admin` e `123456`, respectivamente, definidos por `contas.username=${CONTAS_USERNAME:admin}` e `contas.password=${CONTAS_PASSWORD:123456}`. O navegador mantém uma sessão Spring com proteção CSRF; o guard Angular valida a sessão em `/api/me` antes de abrir o app. Tokens Bearer continuam reservados aos clientes mobile. O servidor Angular encaminha `/api` e `/health` para a aplicação Java local.

Para gerar os arquivos de produção:

```bash
npm run build
```

O front-end usa a API REST do projeto `contas-java`. Em produção, sirva o diretório gerado pelo mesmo host da API ou configure o proxy do servidor web para encaminhar as rotas `/api`.
