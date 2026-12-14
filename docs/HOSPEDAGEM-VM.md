# Alternativa: máquina virtual própria (Oracle Cloud)

Este guia leva o blog para um endereço público, como `https://fel-dubas.duckdns.org/`, que abre no celular, no computador e em qualquer rede. Ele usa dois serviços gratuitos. O servidor roda numa máquina **Oracle Cloud Always Free** e o endereço vem do **DuckDNS**. O certificado HTTPS é emitido automaticamente pelo Caddy.

Leva de 30 a 60 minutos na primeira vez. As contas ficam no seu nome; o repositório não guarda nenhuma senha.

> **Antes de começar.** A Oracle pede um cartão de crédito no cadastro só para verificar identidade. Os recursos marcados *Always Free* não são cobrados. Não clique em **Upgrade to Pay As You Go**. Fique dentro dos limites deste guia: 1 máquina Ampere A1 com até 2 OCPUs e 12 GB de memória, mais o disco de inicialização. A Oracle reduziu esse limite em agosto de 2026 e pode mudar de novo. Confira a página oficial [Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm) antes de criar a máquina.

## 1. Escolher o endereço (DuckDNS)

1. Entre em <https://www.duckdns.org> com a sua conta GitHub ou Google.
2. Em **sub domain**, escolha um nome, por exemplo `fel-dubas`, e clique em **add domain**. O endereço fica `fel-dubas.duckdns.org`.
3. Deixe a página aberta. Você volta nela no passo 3 para colar o IP da máquina.

## 2. Criar a máquina (Oracle Cloud)

1. Crie a conta em <https://www.oracle.com/cloud/free/>. Escolha uma **região inicial** próxima, como *Brazil East (São Paulo)*. A região inicial não pode ser trocada depois, e os recursos gratuitos ficam nela.
2. No painel, abra **Compute → Instances → Create instance**.
3. Preencha:
   - **Name:** `fel-dubas`
   - **Image:** *Canonical Ubuntu 24.04* (clique em **Change image**)
   - **Shape:** **Change shape → Ampere → VM.Standard.A1.Flex**, com **1 OCPU** e **6 GB** de memória. Se aparecer *Out of capacity*, tente outro *Availability domain* ou volte mais tarde.
   - **Networking:** deixe criar a rede nova e marque **Assign a public IPv4 address**.
   - **SSH keys:** escolha **Generate a key pair for me** e baixe **as duas chaves**. Sem a chave privada você não entra na máquina.
4. Clique em **Create** e espere o estado **Running**. Copie o **Public IP address**.

### Abrir as portas da web

Na página da instância, clique na **Subnet** → **Security Lists** → **Default Security List** → **Add Ingress Rules**. Crie duas regras:

| Source CIDR | IP Protocol | Destination Port Range |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

A porta 22 (SSH) já vem aberta.

## 3. Ligar o endereço à máquina

Na página do DuckDNS, cole o IP público no campo **current ip** do seu domínio e clique em **update ip**.

## 4. Instalar o blog

Entre na máquina pelo terminal do seu computador (no Windows, use o PowerShell). Troque o caminho da chave e o IP:

```sh
chmod 600 ~/Downloads/ssh-key-*.key          # só no Mac/Linux
ssh -i ~/Downloads/ssh-key-XXXX.key ubuntu@SEU-IP
```

Na máquina, rode **trocando `fel-dubas.duckdns.org` pelo seu endereço**:

```sh
curl -fsSL https://raw.githubusercontent.com/lipedubas-tech/blog-/main/deploy/instalar.sh -o instalar.sh
sudo bash instalar.sh fel-dubas.duckdns.org
```

O script instala o Node 24 (pacote oficial com checksum verificado) e o Caddy, baixa o código e gera o build. Ele também cria o banco em `/var/lib/fel-dubas`, a configuração privada em `/etc/fel-dubas/fel-dubas.env` e o serviço que reinicia sozinho, e abre as portas 80 e 443 no firewall da máquina. No fim, ele mostra **"Servidor respondendo."** e o endereço público.

**Guarde a chave dos backups** no seu gerenciador de senhas. Sem ela, nenhum backup pode ser restaurado:

```sh
sudo grep BACKUP_KEY_HEX /etc/fel-dubas/fel-dubas.env
```

## 5. Criar o acesso ao ateliê

```sh
sudo bash /opt/fel-dubas/deploy/senha.sh
```

Informe o e-mail e uma senha de pelo menos 14 caracteres. A senha não aparece na tela e só o hash fica gravado.

## 6. Abrir no celular

- Leitura: `https://fel-dubas.duckdns.org/`
- Ateliê: `https://fel-dubas.duckdns.org/admin/`

Na primeira abertura, o certificado pode levar um ou dois minutos. No celular, use **Compartilhar → Adicionar à Tela de Início** (iPhone) ou **⋮ → Adicionar à tela inicial** (Android) para ter um atalho.

O acervo começa vazio. A página pública só mostra o que você publicar explicitamente no ateliê.

## Atualizar depois de mudanças no código

Quando um PR for aceito na `main`, entre na máquina e rode o mesmo comando:

```sh
sudo bash /opt/fel-dubas/deploy/instalar.sh fel-dubas.duckdns.org
```

Banco, senha e chave de backup são preservados.

## Se algo der errado

| Sintoma | O que verificar |
|---|---|
| O endereço não abre | IP no DuckDNS igual ao da instância; regras 80 e 443 na Security List. |
| Aviso de certificado | Espere dois minutos; veja `sudo journalctl -u caddy -n 50`. |
| Página abre, mas sem escritos e com aviso de serviço | `sudo systemctl status fel-dubas` e `sudo journalctl -u fel-dubas -n 50`. |
| Esqueci a senha | Rode `senha.sh` de novo e use **Encerrar sessões** no ateliê. |

## Limites desta hospedagem

- **Backup:** a cópia diária criptografada fica no mesmo disco da máquina, em `/var/backups/fel-dubas`. Isso protege contra erros de edição, mas não contra a perda da máquina ou da conta. Copie periodicamente um `.felbackup` para fora, por exemplo com `scp -i CHAVE ubuntu@SEU-IP:/var/backups/fel-dubas/ARQUIVO .`, ou configure um destino externo.
- **Gratuidade:** a Oracle pode recuperar instâncias Always Free ociosas e já mudou os limites. Mantenha uma cópia externa recente e confira os e-mails da Oracle.
- **E-mail e IA:** contato, newsletter, GitHub OAuth e IA continuam desligados até você configurar as variáveis em `/etc/fel-dubas/fel-dubas.env` (veja [Operação](OPERACAO.md)) e reiniciar com `sudo systemctl restart fel-dubas`.
- **Endereço:** o `duckdns.org` pertence a um serviço de terceiros. Um domínio próprio pode substituir esse endereço depois. Nesse caso, rode o instalador com o novo nome e atualize `PUBLIC_ORIGIN`.
- **GitHub Pages:** é opcional. Este servidor já entrega a leitura e o ateliê no mesmo endereço. Para também servir a interface pelo Pages, siga [Operação](OPERACAO.md#github-pages-e-hospedagem) usando este endereço em `PUBLIC_API_ORIGIN`.
