# Colocar o Fel.dubas na internet

Este guia leva o blog para um endereço público, como `https://fel-dubas.duckdns.org/`, que abre no celular, no computador e em qualquer rede. O servidor roda numa máquina gratuita do **Google Cloud** (e2-micro). O endereço vem do **DuckDNS**. O certificado HTTPS é emitido automaticamente pelo Caddy.

Leva de 30 a 60 minutos na primeira vez. As contas ficam no seu nome; o repositório não guarda nenhuma senha.

> **Por que não a Oracle?** Em dezembro de 2026, o cadastro da Oracle Cloud para o Brasil só oferecia o tipo *Corporate*, com nome de empresa. Quem tiver CNPJ próprio pode seguir a [seção da Oracle](#alternativa-oracle-cloud-com-cnpj-próprio). Nunca use o CNPJ de terceiros.

> **Custos.** O Google pede cartão de crédito para verificar identidade. A máquina gratuita só fica de graça com **todas** as escolhas do passo 2: e2-micro, uma região dos EUA e disco *Standard*. O nível gratuito inclui cerca de 1 GB por mês de tráfego de saída. Acima disso, o Google cobra centavos por GB. Crie o alerta de orçamento do passo 2. Confira os limites atuais em [Google Cloud Free](https://cloud.google.com/free/docs/free-cloud-features#compute).

## 1. Escolher o endereço (DuckDNS)

1. Entre em <https://www.duckdns.org> com a sua conta GitHub ou Google.
2. Em **sub domain**, escolha um nome, por exemplo `fel-dubas`, e clique em **add domain**. O endereço fica `fel-dubas.duckdns.org`.
3. Deixe a página aberta. Você volta nela no passo 3 para colar o IP da máquina.

## 2. Criar a máquina (Google Cloud)

### Conta

1. Entre em <https://cloud.google.com/free> e clique em **Comece a usar gratuitamente**.
2. Em **Tipo de conta**, escolha **Individual** (pessoa física) e informe o seu CPF quando ele for pedido. Cadastre um cartão de crédito.
3. A conta começa no teste gratuito de 90 dias, com US$ 300 em créditos. A máquina deste guia continua gratuita depois do teste.

### Alerta de orçamento

Em **Faturamento → Orçamentos e alertas → Criar orçamento**, defina **R$ 5** e deixe os alertas de e-mail ligados. Assim, qualquer cobrança chega ao seu e-mail logo no início.

### Máquina

1. Abra **Compute Engine → Instâncias de VM**. Se aparecer, clique em **Ativar** a API e espere um minuto.
2. Clique em **Criar instância** e preencha exatamente:

| Campo | Escolha |
|---|---|
| **Nome** | `fel-dubas` |
| **Região** | `us-east1 (Carolina do Sul)`, a mais próxima do Brasil entre as gratuitas. Também valem `us-central1` ou `us-west1`. |
| **Zona** | qualquer uma |
| **Configuração da máquina** | Série **E2** → Tipo **e2-micro** (2 vCPU compartilhadas, 1 GB de memória) |
| **Disco de inicialização → Alterar** | Sistema **Ubuntu**, versão **Ubuntu 24.04 LTS**, arquitetura **x86/64** (não *Minimal*, não *Arm*). Tipo de disco **Disco permanente padrão** (*Standard persistent disk*), tamanho **30 GB**. |
| **Firewall** | Marque **Permitir tráfego HTTP** e **Permitir tráfego HTTPS** |

O disco padrão sugerido pelo Google é *Balanced*, e ele é cobrado. Troque para **padrão/Standard**. Se a página mostrar uma estimativa mensal, ela pode não descontar o nível gratuito.

3. Clique em **Criar**. Quando a bolinha ficar verde, copie o **IP externo**.

O IP externo só muda se você **parar** a instância e ligá-la de novo. Nesse caso, atualize o IP no DuckDNS.

## 3. Ligar o endereço à máquina

Na página do DuckDNS, cole o IP público no campo **current ip** do seu domínio e clique em **update ip**.

## 4. Instalar o blog

Na lista de instâncias, clique em **SSH** ao lado de `fel-dubas`. Um terminal abre no navegador, e funciona até no celular. Nele, rode **trocando `fel-dubas.duckdns.org` pelo seu endereço**:

```sh
curl -fsSL https://raw.githubusercontent.com/lipedubas-tech/blog-/main/deploy/instalar.sh -o instalar.sh
sudo bash instalar.sh fel-dubas.duckdns.org
```

Em máquinas com menos de 2 GB, o script cria 2 GB de memória de troca para o build caber. Ele instala o Node 24 (pacote oficial com checksum verificado) e o Caddy, baixa o código e gera o build. Ele também cria o banco em `/var/lib/fel-dubas`, a configuração privada em `/etc/fel-dubas/fel-dubas.env` e o serviço que reinicia sozinho, e abre as portas 80 e 443 no firewall da máquina. No fim, ele mostra **"Servidor respondendo."** e o endereço público.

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
- Ateliê: `https://fel-dubas.duckdns.org/studio/`

Na primeira abertura, o certificado pode levar um ou dois minutos. No celular, use **Compartilhar → Adicionar à Tela de Início** (iPhone) ou **⋮ → Adicionar à tela inicial** (Android) para ter um atalho.

O acervo começa vazio. A página pública só mostra o que você publicar explicitamente no ateliê.

## Atualizar depois de mudanças no código

Quando um PR for aceito na `main`, abra o **SSH** da instância e rode:

```sh
sudo bash /opt/fel-dubas/deploy/instalar.sh fel-dubas.duckdns.org
```

Banco, senha e chave de backup são preservados.

## Se algo der errado

| Sintoma | O que verificar |
|---|---|
| O endereço não abre | IP no DuckDNS igual ao IP externo; HTTP e HTTPS permitidos na instância (**Editar → Firewall**). |
| Aviso de certificado | Espere dois minutos; veja `sudo journalctl -u caddy -n 50`. |
| Página abre, mas sem escritos e com aviso de serviço | `sudo systemctl status fel-dubas` e `sudo journalctl -u fel-dubas -n 50`. |
| Esqueci a senha | Rode `senha.sh` de novo e use **Encerrar sessões** no ateliê. |

## Limites desta hospedagem

- **Backup:** a cópia diária criptografada fica no mesmo disco da máquina, em `/var/backups/fel-dubas`. Isso protege contra erros de edição, mas não contra a perda da máquina ou da conta. Copie periodicamente um `.felbackup` para fora, por exemplo com o botão **SSH → ⚙ → Baixar arquivo** e o caminho `/var/backups/fel-dubas/ARQUIVO`, ou configure um destino externo.
- **Gratuidade e desempenho:** o nível gratuito do Google pode mudar. A máquina tem 1 GB de memória e fica nos EUA, então as páginas demoram um pouco mais a chegar ao Brasil. Mantenha uma cópia externa recente e acompanhe os e-mails de faturamento.
- **E-mail e IA:** contato, newsletter, GitHub OAuth e IA continuam desligados até você configurar as variáveis em `/etc/fel-dubas/fel-dubas.env` (veja [Operação](OPERACAO.md)) e reiniciar com `sudo systemctl restart fel-dubas`.
- **Endereço:** o `duckdns.org` pertence a um serviço de terceiros. Um domínio próprio pode substituir esse endereço depois. Nesse caso, rode o instalador com o novo nome e atualize `PUBLIC_ORIGIN`.
- **GitHub Pages:** é opcional. Este servidor já entrega a leitura e o ateliê no mesmo endereço. Para também servir a interface pelo Pages, siga [Operação](OPERACAO.md#github-pages-e-hospedagem) usando este endereço em `PUBLIC_API_ORIGIN`.

## Alternativa: Oracle Cloud com CNPJ próprio

1. Crie a conta, com dados da sua própria empresa, em <https://www.oracle.com/cloud/free/>. Escolha uma **região inicial** próxima, como *Brazil East (São Paulo)*. A região inicial não pode ser trocada depois, e os recursos gratuitos ficam nela.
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

Depois, ligue o IP no DuckDNS e entre na máquina com `ssh -i CHAVE ubuntu@SEU-IP` para rodar o mesmo passo 4. O limite atual do Always Free está em [Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm).
