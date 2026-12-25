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

## Nginx no Docker

Conecte o front e a API à mesma rede Docker criada pelo usuário. O Nginx usa o DNS interno do Docker para localizar a API ao encaminhar requisições a `/api/` e `/health`. A página inicial pode carregar mesmo quando a API está fora do ar.

O front usa `API_UPSTREAM=snfin-api:8080` por padrão. Na VPS, os dois contêineres usam a rede `snfin-network`. A porta `12000` é a porta publicada no host. Entre contêineres, use a porta interna `8080`.

Para manter a compatibilidade com imagens anteriores, passe `--env API_UPSTREAM=snfin-api:8080` no `docker run` do front. Remova `--env-file /opt/snfin-novo/.env` desse comando, pois o arquivo contém as credenciais do banco da API. Recrie o contêiner do front para aplicar a alteração. Se mudar o nome da API, use o novo nome e a porta interna, sem `http://`.

Para conferir os nomes e as redes e testar o caminho completo pela porta local usada em `nginx/snfin-novo.vps.conf`, execute na VPS

```bash
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Networks}}\t{{.Status}}'
curl -fsS http://127.0.0.1:13000/health
```

O retorno esperado é `{"status":"UP"}`. Se o Nginx registrar `could not be resolved`, confira o nome ou alias da API na rede compartilhada. Se registrar `connection refused`, confira a porta e a inicialização do Java.
