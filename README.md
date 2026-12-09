# Hotluna

Cópia local do site público, com checkout PIX pela VizzionPay, API própria e painel admin. Pronto para o Render. Não publique o arquivo `.env`.

## Rodar

```bash
npm install
node server.mjs
```

- Site: http://127.0.0.1:4173/
- Admin: http://127.0.0.1:4173/admin

A senha do admin e a chave da API estão no `.env` (`ADMIN_PASSWORD` e `HOTLUNA_API_KEY`). As chaves da VizzionPay também ficam só nesse arquivo.

## API de PIX

O checkout do site chama o servidor, e o servidor chama `POST https://app.vizzionpay.com.br/api/v1/gateway/pix/receive` com `x-public-key` e `x-secret-key`.

Para gerar uma cobrança de outro sistema:

```bash
curl -X POST http://127.0.0.1:4173/api/v1/pix/create \
  -H "content-type: application/json" \
  -H "x-api-key: $HOTLUNA_API_KEY" \
  -d '{"amount":21.87,"payerName":"Maria Silva","payerDocument":"12345678909","payerEmail":"maria@email.com","payerPhone":"11999999999","description":"Processamento De Assinatura"}'
```

Consulta:

```bash
curl "http://127.0.0.1:4173/api/v1/pix/status?transactionId=ID" \
  -H "x-api-key: $HOTLUNA_API_KEY"
```

Webhook da VizzionPay: `https://SEU-DOMINIO/api/v1/pix/webhook`

Em `http://127.0.0.1` o servidor não envia `callbackUrl` (o firewall da VizzionPay bloqueia URL local). A confirmação local usa consulta espaçada. No Render, com HTTPS público, o webhook é registrado.

O checkout do site só aceita os preços dos planos (com ou sem o pack extra). A API com `x-api-key` aceita outros valores entre R$ 1 e R$ 10.000.

## Render

O arquivo `render.yaml` descreve o serviço. No painel do Render, cadastre:

- `VIZZION_PUBLIC_KEY`
- `VIZZION_SECRET_KEY`
- `ADMIN_PASSWORD`
- `HOTLUNA_API_KEY`

`PUBLIC_BASE_URL` pode ficar vazio: no Render o servidor usa `RENDER_EXTERNAL_URL` para montar o webhook. As cobranças ficam em disco (`DATA_DIR=/var/data`).

## Usuário da API Luna

O site do cliente usa um par próprio da Luna, `LUNA_CLIENT_ID` e `LUNA_CLIENT_SECRET`. Esse par aparece em `/paineladmin2`, no botão **Gerar Novo Par de Chaves**. A chave antiga `ci_e4e626ce6b68908ecb3be4d8` foi recusada de propósito.

```bash
curl -X POST http://127.0.0.1:4173/api/v1/pix/create \
  -H "content-type: application/json" \
  -H "ci: $LUNA_CLIENT_ID" \
  -H "cs: $LUNA_CLIENT_SECRET" \
  -d '{"amount":21.87,"payerName":"Maria Silva","payerDocument":"12345678909","payerEmail":"maria@email.com","payerPhone":"11999999999","description":"Assinatura"}'
```

A chave pública e a privada da Vizzion também continuam aceitas em `ci`/`cs`. As cobranças aparecem em `/admin` e em `/paineladmin2`. Quando uma cobrança fica paga, a Luna avisa o endereço definido em `PARTNER_WEBHOOK_URL` no servidor. Esse endereço não fica no site nem neste arquivo. O POST inclui `gateway` com a letra da rota, de `"a"` a `"j"`. A contagem junta todas as rotas, na ordem em que ficam pagas, e só entra quem seria enviado. Em cada 10, a 9ª e a 10ª ficam pagas na Luna e não recebem esse POST, nem quando a pausa da rota volta a ligar. A soma dessas vendas aparece em `/paineladmin2`, em **Minhas Transações API**, ao lado do botão que liga e desliga o pulo. O botão começa desligado: toda venda paga que a rota permitir vai para a LulaPay. Ligar de novo começa um bloco novo. O que já ficou retido não é reenviado. Cobrança de rota pausada não entra na contagem.

O mesmo `ci`/`cs` escolhe a conta pela rota. São dez rotas: A, B, C, D, E, F, G, H, I e J. Gateway A usa `VIZZION_PUBLIC_KEY` e `VIZZION_SECRET_KEY`. Gateway B usa `VIZZION_B_PUBLIC_KEY` e `VIZZION_B_SECRET_KEY`. As rotas D, E, F, G, H, I e J seguem a B: `VIZZION_D_PUBLIC_KEY` e `VIZZION_D_SECRET_KEY`, e o mesmo para E até J. Ficam vazias até serem definidas. A rota C usa só a Nexus (`POST https://nexuspag.com/api/pix/create` e `GET https://nexuspag.com/api/pix/{id}`, header `x-api-key`). A chave é `NEXUS_SECRET_KEY`. `NEXUS_PUBLIC_KEY` pode ficar vazia. O checkout público fica na gateway A.

```bash
curl -X POST http://127.0.0.1:4173/api/v1/pix/a/create \
  -H "content-type: application/json" \
  -H "ci: $LUNA_CLIENT_ID" \
  -H "cs: $LUNA_CLIENT_SECRET" \
  -d '{"amount":21.87,"payerName":"Maria Silva","payerDocument":"12345678909","payerEmail":"maria@email.com","payerPhone":"11999999999","description":"Assinatura"}'

curl -X POST http://127.0.0.1:4173/api/v1/pix/b/create \
  -H "content-type: application/json" \
  -H "ci: $LUNA_CLIENT_ID" \
  -H "cs: $LUNA_CLIENT_SECRET" \
  -d '{"amount":21.87,"payerName":"Maria Silva","payerDocument":"12345678909","payerEmail":"maria@email.com","payerPhone":"11999999999","description":"Assinatura"}'
```

`/api/v1/pix/create` e `/api/v1/pix/status` continuam na gateway A. A consulta de cada letra é `GET /api/v1/pix/{letra}/status?transactionId=ID`. D até J usam o mesmo JSON da B. A rota C usa o mesmo `ci`/`cs` e o mesmo JSON. Nenhuma rota altera as outras.

```bash
curl -X POST https://hotluna-9nat.onrender.com/api/v1/pix/c/create \
  -H "content-type: application/json" \
  -H "ci: $LUNA_CLIENT_ID" \
  -H "cs: $LUNA_CLIENT_SECRET" \
  -d '{"amount":21.87,"payerName":"Maria Silva","payerDocument":"12345678909","payerEmail":"maria@email.com","payerPhone":"11999999999","description":"Assinatura"}'

curl "https://hotluna-9nat.onrender.com/api/v1/pix/c/status?transactionId=ID" \
  -H "ci: $LUNA_CLIENT_ID" \
  -H "cs: $LUNA_CLIENT_SECRET"
```

Em `/paineladmin2`, na aba **Minha Gateway PIX**, as rotas A até J podem ser editadas. Cada uma tem o interruptor do webhook para a LulaPay. A resposta não devolve o segredo. Segredo em branco mantém o que já está salvo. A documentação também está em `/doxsc-maximo`. O teste de geração da Nexus fica em `/teste-nexus`. O testador da documentação escolhe a letra da rota.
