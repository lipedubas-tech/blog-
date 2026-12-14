# Operação do Fel.dubas

## Primeira abertura

Na raiz, use Node 24.15+ e npm. `npm ci` instala as versões do lockfile. `npm run build` gera a interface de leitura em `dist/`. Copie `.env.example` para `.env`; no Linux e no macOS use `chmod 600 .env`. Mantenha o diretório privado fora de qualquer pasta servida pelo proxy ou sincronizada com Git. Use um volume permanente e espaço disponível para mídia e cópias.

Preencha `OWNER_EMAIL` no arquivo privado. Para criar o hash da senha no Bash, use o comando abaixo. Ele recebe a senha sem eco e acrescenta o hash ao arquivo. A senha tem ao menos 14 caracteres. Remova a linha vazia anterior de `OWNER_PASSWORD_HASH` para manter uma única definição.

```bash
read -rsp 'Senha do ateliê: ' atelier_password
printf '\n' >&2
printf 'OWNER_PASSWORD_HASH=' >> .env
printf '%s' "$atelier_password" | node scripts/password.mjs >> .env
unset atelier_password
```

Execute `npm start` e abra `http://localhost:4322/admin/`. A conta por e-mail usa senha local e não depende de envio de e-mail. Para recuperar acesso, gere outro hash no host privado e encerre as sessões existentes. A aplicação faz bind em loopback por padrão. Em produção configure `ADMIN_ORIGIN` com a origem HTTPS do ateliê e `PUBLIC_ORIGIN` com a origem do leitor. Use TLS no proxy. Restrinja o acesso direto à porta interna. Só ative `TRUST_LOOPBACK_PROXY=true` para um proxy local que substitua o cabeçalho de encaminhamento com o endereço real. Em uma plataforma cujo proxy sobrescreve um cabeçalho com o endereço do visitante, informe o nome dele em `CLIENT_IP_HEADER` (no Railway, `x-real-ip`). Não use essa opção sem proxy na frente, porque o visitante poderia escolher o próprio endereço. A limitação por IP pode agrupar leitores que compartilham a rede.

## Escrever, testar um design e publicar

Em **Escritos**, escolha **Criar escrito**. Escolha a forma, a data, o assunto e o estado. Fragmentos podem aparecer com as primeiras palavras como título de navegação. Os blocos aceitam texto com negrito, itálico, código e links Markdown, títulos, notas, imagens, galerias, links, diagramas sequenciais, componentes HTML declarativos e simulações lineares ajustáveis. O campo **Responde a** cria as relações. A rede pública só inclui destinos publicados. Os IDs de documento e de parágrafo sobrevivem à mudança de título e à reordenação.

Em **Mídia**, envie JPEG, PNG ou WebP. O servidor valida, reorienta e reconverte a imagem. Revise visualmente pessoas, documentos e locais identificáveis antes de usar uma foto em uma publicação ou capa. O texto do bloco funciona como descrição compartilhada da galeria. O editor salva automaticamente escritos com controle de revisão; diante de conflito, exporte a sua cópia antes de reabrir. **Revisões** permite examinar e restaurar versões. Para repetir uma composição, salve-a como modelo e escolha o modelo ao criar outro escrito.

**Prévia** e **Prévia celular** ficam na sessão do autor. **Design** permite organizar as três seções, editar navegação, cabeçalho, capa, rodapé, espaçamento, movimento, fonte, textura e paleta. Salve uma cópia privada, compare versões e confirme **Publicar design**. Cada escrito também aceita sua própria paleta.

**Publicar esta revisão** solicita confirmação. Edições seguintes ficam privadas até nova confirmação. Para compartilhar uma revisão antiga, abra **Revisões** e confirme a versão específica. O agendamento requer data futura e autorização explícita. O servidor verifica os agendamentos a cada minuto e ao iniciar. Salvar uma edição cancela o agendamento anterior. Se a mídia necessária foi removida, a versão não é publicada. Para retirar um texto, use **Retirar publicação**. A operação retira também o histórico compartilhado e os comentários desse texto. Cópias já baixadas por terceiros podem continuar existindo.

## Comunidade, OAuth e IA

Comentários públicos podem ser habilitados por escrito. O leitor pode responder, sugerir bibliografia, marcar parágrafo e denunciar. Em **Comunidade**, o autor pode remover a conversa ou bloquear o identificador de rede associado. As métricas registram dias, IDs públicos, intervalos de leitura ativa e transições. A manutenção elimina agregados após 90 dias.

Para GitHub OAuth, registre a aplicação na conta autorizada, configure o callback exato `https://SEU-HOST/auth/callback` e defina `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` e o ID numérico imutável da conta do proprietário em `GITHUB_OWNER_ID`. O fluxo usa state, PKCE e cookie de sessão revogável. **Encerrar sessões** revoga todos os dispositivos. Proteja a conta GitHub com MFA.

Para contato e newsletter, configure servidor SMTP, porta, usuário, senha e remetente verificado. `CONTACT_TO` recebe o formulário. O envio usa TLS implícito na porta 465 ou STARTTLS obrigatório nas outras portas. Opcionalmente, `SMTP_CA_FILE` aponta para a CA de uma instalação privada. O limite local padrão é 100 tentativas por dia UTC e 3.000 por mês. Reduza-o para a quota contratual disponível. Só um POST de confirmação ativa a inscrição. Confirmar ou cancelar exige um botão para que a abertura do link por verificadores de e-mail não altere a inscrição.

Uma carta com assunto e corpo idênticos evita reenvio à mesma inscrição. O painel informa quantos destinatários o SMTP aceitou. Em falha com resultado incerto, reconcilie a entrega no provedor com a tabela privada `mail_jobs` antes de liberar uma tentativa pendente. O cancelamento exclui a inscrição e os registros de entrega associados. Relatórios do provedor seguem a retenção definida na conta dele.

A área **Assistente** funciona por trecho. Escolha o bloco, revise o que será enviado e confirme cada consulta. Só configure `AI_URL`, `AI_MODEL` e, quando exigida, `AI_KEY` para um endpoint HTTPS autorizado, compatível com chat completions e com custo controlado. O modelo recebe apenas o texto mostrado e a finalidade. Você também pode exportar o trecho ao Codex e trazer a proposta de volta. Aplicá-la cria uma revisão privada. Para desativar o provedor, remova as variáveis e reinicie. A revogação local impede novos envios; retenção de trechos já enviados depende do provedor.

## GitHub Pages e hospedagem

O caminho gratuito escolhido para o servidor está em [Hospedagem](HOSPEDAGEM.md): plano Free do Railway, com imagem construída pelo `Dockerfile`, volume em `/data` e endereço `*.up.railway.app` com HTTPS. A alternativa com máquina virtual própria (Oracle Cloud, DuckDNS, Caddy e systemd por `deploy/instalar.sh`) está em [Máquina virtual](HOSPEDAGEM-VM.md). Em ambos os casos o servidor entrega leitura e ateliê no mesmo endereço; o Pages é opcional.

O Pages hospeda a interface estática. O banco, as sessões e a entrega de e-mail precisam de uma instância Node persistente, com volume privado, TLS e um supervisor que reinicie o serviço. Crie o banco no host definitivo usando o fluxo de primeira abertura ou restaure um backup. Use `npm start` como processo principal. A conta de hospedagem, o remetente e o destino externo de backup devem estar sob controle do proprietário.

Após revisão do PR, habilite **Settings → Pages → GitHub Actions**, configure a variável de repositório `PUBLIC_API_ORIGIN` com a origem HTTPS desse servidor e defina nele `PUBLIC_ORIGIN=https://lipedubas-tech.github.io`. No fluxo **Publicar interface no Pages**, selecione a branch principal e confirme com `PUBLICAR`. O preflight verifica a API pública, o CORS e a recusa de leitura administrativa anônima. O artefato enviado contém apenas `dist/`. Use o endereço devolvido ao concluir o job de deploy. Publicações editoriais posteriores atualizam a projeção de leitura no servidor e dispensam um rebuild do shell estático.

## Backup, exportação e transferência

Gere uma chave independente de 32 bytes e guarde-a em cofre privado. Defina o hexadecimal em `BACKUP_KEY_HEX` e um volume separado em `BACKUP_DIR`. `npm start` verifica o backup ao iniciar e a cada hora, produz uma cópia diária AES-256-GCM e conserva cerca de 30 dias, ou o número de dias definido em `BACKUP_DAYS`. Use volume externo ou replicado para sobreviver à perda da máquina. Teste uma restauração antes de depender dele. A chave de decifragem e as credenciais externas precisam de custódia independente. Falhas de backup são sinalizadas no stderr do processo.

Com os segredos já no arquivo privado e destinos novos:

```sh
node --env-file=.env scripts/backup.mjs backup private/archive.sqlite /volume-privado/copia.felbackup
node --env-file=.env scripts/backup.mjs restore /volume-privado/copia.felbackup /volume-de-teste/restaurado.sqlite
node scripts/export.mjs private/archive.sqlite /volume-privado/exportacao-nova
```

A restauração autentica o arquivo, verifica a integridade SQLite e revoga as sessões copiadas. Valide em uma origem isolada, sem SMTP, IA ou acesso público. Para migração definitiva, pare as escritas, faça o backup final, transfira por canal privado, restaure em caminho novo e ajuste `DB_PATH`. Revise agendamentos e dados excluídos após a data do backup antes de restabelecer a instância. O export editorial inclui escritos, revisões, publicações, design, modelos e mídia; o backup de banco é o formato de recuperação integral. O editor também exporta um escrito individual em Markdown, HTML ou JSON. Coloque a pasta de mídia exportada ao lado do HTML/Markdown para abrir imagens offline. Clone o Git para preservar o código e o histórico.

Para sucessão, designe o responsável em particular, registre onde estão repositório, host, backup e cofre, teste a restauração e combine o procedimento de transferência. No momento da transferência, altere o ID permitido, senha, credenciais e chave dos próximos backups. Licença e identidade do sucessor são decisões do proprietário.

## Verificação reproduzível

```sh
npm ci
npm run lint
npm audit --omit=dev
npm test
npm run build
npx playwright install --with-deps chromium
npm run e2e
```

Os testes criam bancos e contas temporários, inclusive um servidor SMTP de teste com TLS. Requerem OpenSSL; o CI usa Linux. Para Chromium já instalado, informe o executável em `CHROMIUM_PATH`. O build local padrão serve na raiz. No Pages, o workflow define `BASE_PATH=/blog-/`.
