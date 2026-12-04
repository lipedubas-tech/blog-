# Colocar o Fel.dubas na internet

O blog roda no **Railway**, no plano gratuito. Leitura e ateliê ficam no mesmo endereço, com HTTPS automático:

- Leitura: `https://SEU-SERVICO.up.railway.app/`
- Ateliê: `https://SEU-SERVICO.up.railway.app/admin/`

O endereço antigo `/studio/` redireciona para `/admin/`.

## Por que o Railway

| Exigência do blog | Plano Free do Railway (consultado em 3 de dezembro de 2026) |
|---|---|
| Processo Node sempre disponível | Até 3 serviços com 1 vCPU e 0,5 GB de memória. O serviço dorme depois de 5 a 10 minutos sem tráfego de saída e acorda com a próxima visita. |
| Disco permanente para o SQLite | 1 volume de 0,5 GB, mantido entre implantações. |
| Custo | US$ 0. O plano dá US$ 5 de uso por mês e não pede cartão. Se o crédito acabar, o serviço para até o mês seguinte e o volume é preservado. |
| HTTPS e endereço | Domínio `*.up.railway.app` com certificado emitido pelo Railway. |

Outras opções avaliadas: a e2-micro do Google Cloud cobra cerca de US$ 3,65 por mês pelo IPv4 externo e exige cartão. O Fly.io exige cartão e cobra cerca de US$ 3,84 por mês por 512 MB e 1 GB de volume, a partir do primeiro centavo acima da franquia. A Oracle Cloud pede CNPJ no Brasil (ver [máquina virtual própria](HOSPEDAGEM-VM.md), que continua válida para quem tiver conta). Render Free não tem disco permanente.

## Limites que você vai notar

- **Primeira visita depois de um tempo parado.** O serviço dorme sem visitas e leva alguns segundos para acordar. Nesse primeiro acesso a página pode demorar ou, raramente, mostrar erro 502; recarregar resolve.
- **Agendamentos.** Uma publicação agendada sai na hora marcada se o serviço estiver acordado. Se ele estiver dormindo, sai na primeira visita depois da hora marcada.
- **0,5 GB de volume.** Cabem o banco e três dias de backups. Imagens enviadas ao ateliê ocupam a maior parte. Acompanhe com `railway volume list`. Se chegar perto do limite, o plano Hobby (US$ 5 por mês, com cartão) oferece 5 GB e não dorme.
- **Atualizações.** Cada nova implantação deixa o blog fora do ar por alguns segundos, porque um serviço com volume roda em uma única cópia.
- **Período de teste.** Contas novas começam num teste de 30 dias. Ao fim dele, os serviços param até você escolher o plano **Free** em <https://railway.com/account/plans>. Volumes de contas que não escolhem um plano são apagados 30 dias depois. Escolha o Free logo no início.
- **Condições do plano.** São do Railway e podem mudar. Guarde cópias dos backups fora dele (veja abaixo).

## Primeira publicação

Feita uma vez, a partir de um computador com este repositório e o [Railway CLI](https://docs.railway.com/guides/cli) (`npm install -g --allow-scripts=@railway/cli @railway/cli`).

No Git Bash do Windows, caminhos como `/data` viram `C:/Program Files/Git/data` antes de chegar ao CLI. Prefixe os comandos que contêm esses caminhos com `MSYS_NO_PATHCONV=1`, por exemplo `MSYS_NO_PATHCONV=1 railway volume add --mount-path /data`.

1. **Conta.** `railway login --browserless` mostra um link e um código. Abra o link em qualquer aparelho, entre com a conta GitHub e confirme o código. O mesmo fluxo cria a conta se ela não existir. Depois escolha o plano Free em <https://railway.com/account/plans>.
2. **Projeto, serviço e volume.** Na raiz do repositório:

   ```sh
   railway init --name fel-dubas
   railway add --service fel-dubas
   railway service fel-dubas
   railway volume add --mount-path /data
   railway domain --port 8080
   ```

   O último comando gera o endereço `https://….up.railway.app`.
3. **Variáveis.** Troque `ENDERECO` pelo endereço gerado. A senha do ateliê precisa ter ao menos 14 caracteres. Só o hash dela vai para o Railway:

   ```sh
   HASH=$(printf '%s' 'SUA-SENHA' | node scripts/password.mjs)
   railway variables \
     --set "ADMIN_ORIGIN=https://ENDERECO" \
     --set "PUBLIC_ORIGIN=https://ENDERECO" \
     --set "OWNER_EMAIL=autor@fel.dubas" \
     --set "OWNER_PASSWORD_HASH=$HASH" \
     --set "CLIENT_IP_HEADER=x-real-ip" \
     --set "BACKUP_DIR=/data/backups" \
     --set "BACKUP_DAYS=3" \
     --set "BACKUP_KEY_HEX=$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"
   ```

   O e-mail serve apenas como nome de usuário no formulário de entrada e não recebe mensagens. Guarde a senha e o valor de `BACKUP_KEY_HEX` (`railway variables --kv`) num gerenciador de senhas. Sem a chave, nenhum backup pode ser restaurado.
4. **Implantar.** `railway up --detach` envia o código e constrói a imagem pelo `Dockerfile` (Node 24, só dependências de produção). Arquivos listados no `.gitignore`, como `.env` e bancos locais, não são enviados. Acompanhe com `railway logs`.
5. **Entrar.** Abra `https://ENDERECO/admin/` e entre com o e-mail e a senha do passo 3. O acervo começa vazio. A página pública só mostra o que você publicar no ateliê.

`DB_PATH=/data/archive.sqlite`, `BIND=0.0.0.0` e `PORT=8080` já vêm definidos no `Dockerfile`.

## Atualizar depois de mudanças no código

Depois que um PR entrar na `main`, rode na raiz do repositório atualizado:

```sh
git switch main && git pull
railway up --detach
```

O banco, as sessões e os backups continuam no volume.

## Trocar a senha do ateliê

```sh
railway variables --set "OWNER_PASSWORD_HASH=$(printf '%s' 'NOVA-SENHA' | node scripts/password.mjs)"
```

O serviço reinicia sozinho com a variável nova. Depois, use **Encerrar sessões** no ateliê para desconectar os outros aparelhos.

## Backups

O servidor grava uma cópia criptografada por dia em `/data/backups` e mantém os últimos três dias (`BACKUP_DAYS`). Essas cópias ficam no mesmo volume e protegem contra erros de edição, não contra a perda da conta. Para guardar uma cópia fora do Railway, baixe o arquivo mais recente pelo SSH do serviço. O SSH do Railway exige registrar antes uma chave pública na sua conta (`railway ssh keys add` ou `railway ssh keys github`). Este procedimento ainda não foi testado na instalação atual:

```sh
railway ssh -- ls /data/backups
railway ssh -- cat /data/backups/archive-AAAA-MM-DD.felbackup > archive-AAAA-MM-DD.felbackup
```

Confira o tamanho do arquivo baixado. A restauração e a exportação estão em [Operação](OPERACAO.md#backup-exportação-e-transferência).

## Se algo der errado

| Sintoma | O que verificar |
|---|---|
| Erro 502 na primeira visita | O serviço estava dormindo. Recarregue depois de alguns segundos. |
| "Serviço indisponível" no lugar dos escritos | `railway logs`. Confira se o volume está montado em `/data` (`railway volume list`). |
| "Origem recusada" ao salvar no ateliê | `ADMIN_ORIGIN` precisa ser exatamente o endereço aberto no navegador, com `https://` e sem barra no fim. |
| "Credenciais inválidas" | Gere outro hash e troque a senha como descrito acima. |
| Serviço parado no painel | Crédito do mês esgotado ou teste encerrado. Confira o plano em <https://railway.com/account/plans>. |

## Fontes

[Plano Free e teste](https://docs.railway.com/reference/pricing/free-trial), [preços](https://railway.com/pricing), [volumes](https://docs.railway.com/reference/volumes), [serviços que dormem](https://docs.railway.com/reference/app-sleeping), [cabeçalhos do proxy](https://docs.railway.com/networking/public-networking/specs-and-limits), [login do CLI](https://docs.railway.com/cli/login), [preços do Fly.io](https://docs.fly.io/about/pricing) e [custo do IPv4 na e2-micro](https://yangworks.dev/guides/google-cloud-free-tier-e2-micro).
