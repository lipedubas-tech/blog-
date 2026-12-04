#!/usr/bin/env bash
# Instala ou atualiza o Fel.dubas numa máquina Ubuntu 24.04 (Google Cloud e2-micro ou Oracle Cloud Always Free).
# Uso: sudo bash instalar.sh SEU-NOME.duckdns.org [branch]
# Pode ser executado de novo: atualiza o código e preserva banco, chave e senha.
set -euo pipefail
export PATH="/usr/local/bin:$PATH"

HOST="${1:-}"
REF="${2:-main}"
REPO="${REPO:-https://github.com/lipedubas-tech/blog-.git}"
APP=/opt/fel-dubas
DATA=/var/lib/fel-dubas
BACKUPS=/var/backups/fel-dubas
CONF=/etc/fel-dubas
ENVFILE="$CONF/fel-dubas.env"
SVC=feldubas

[ "$(id -u)" = 0 ] || { echo "Execute com sudo." >&2; exit 1; }
[[ "$HOST" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] ||
  { echo "Informe o endereço, por exemplo: sudo bash instalar.sh fel-dubas.duckdns.org" >&2; exit 1; }

echo "== Pacotes do sistema"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q git curl xz-utils ca-certificates caddy

echo "== Node.js 24"
case "$(uname -m)" in
  aarch64) ARCH=arm64 ;;
  x86_64) ARCH=x64 ;;
  *) echo "Arquitetura não suportada: $(uname -m)" >&2; exit 1 ;;
esac
NODE_OK=0
if command -v node >/dev/null; then
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a===24&&b>=15?0:1)' && NODE_OK=1
fi
if [ "$NODE_OK" = 0 ]; then
  TMP=$(mktemp -d)
  BASE=https://nodejs.org/dist/latest-v24.x
  curl -fsSL "$BASE/SHASUMS256.txt" -o "$TMP/SHASUMS256.txt"
  FILE=$(awk -v a="linux-$ARCH.tar.xz" '$2 ~ a"$" {print $2; exit}' "$TMP/SHASUMS256.txt")
  [ -n "$FILE" ] || { echo "Pacote do Node não encontrado." >&2; exit 1; }
  curl -fsSL "$BASE/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" SHASUMS256.txt | sha256sum -c -)
  tar -xJf "$TMP/$FILE" -C /usr/local --strip-components=1 --exclude CHANGELOG.md --exclude README.md --exclude LICENSE
  rm -rf "$TMP"
fi
node --version

echo "== Memória de troca (máquinas com menos de 2 GB)"
MEM_KB=$(awk '/^MemTotal:/{print $2}' /proc/meminfo)
if [ "$MEM_KB" -lt 2000000 ] && ! swapon --show=NAME --noheadings | grep -q .; then
  if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  if swapon /swapfile; then
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
    echo "Swap de 2 GB ativado."
  else
    echo "Aviso: não foi possível ativar o swap; o build pode faltar memória." >&2
  fi
fi

echo "== Usuário e pastas"
id "$SVC" >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin "$SVC"
install -d -o "$SVC" -g "$SVC" -m 700 "$DATA" "$BACKUPS"
install -d -o root -g "$SVC" -m 750 "$CONF"
install -d -o "$SVC" -g "$SVC" -m 755 "$APP" /var/cache/fel-dubas-npm

echo "== Código ($REF)"
as_app() { runuser -u "$SVC" -- env HOME="$DATA" npm_config_cache=/var/cache/fel-dubas-npm ASTRO_TELEMETRY_DISABLED=1 "$@"; }
if [ -d "$APP/.git" ]; then
  as_app git -C "$APP" fetch --depth 1 origin "$REF"
  as_app git -C "$APP" checkout --force --detach FETCH_HEAD
else
  as_app git clone --depth 1 --branch "$REF" "$REPO" "$APP"
fi
(cd "$APP" && as_app npm ci --no-audit --no-fund && as_app npm run build)

echo "== Configuração privada"
if [ ! -f "$ENVFILE" ]; then
  umask 027
  cat > "$ENVFILE" <<CONFIG
ADMIN_ORIGIN=https://$HOST
PUBLIC_ORIGIN=https://$HOST
PORT=4322
BIND=127.0.0.1
DB_PATH=$DATA/archive.sqlite
TRUST_LOOPBACK_PROXY=true
BACKUP_DIR=$BACKUPS
BACKUP_KEY_HEX=$(od -An -tx1 -N32 /dev/urandom | tr -d ' \n')
OWNER_EMAIL=
OWNER_PASSWORD_HASH=
CONFIG
  chown root:"$SVC" "$ENVFILE"
  chmod 640 "$ENVFILE"
  NEWKEY=1
else
  sed -i "s#^ADMIN_ORIGIN=.*#ADMIN_ORIGIN=https://$HOST#" "$ENVFILE"
fi

echo "== Serviço"
cat > /etc/systemd/system/fel-dubas.service <<UNIT
[Unit]
Description=Fel.dubas
After=network-online.target
Wants=network-online.target

[Service]
User=$SVC
Group=$SVC
WorkingDirectory=$APP
ExecStart=/usr/local/bin/node --env-file=$ENVFILE server/start.mjs
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA $BACKUPS
UMask=0077

[Install]
WantedBy=multi-user.target
UNIT

cat > /etc/caddy/Caddyfile <<CADDY
$HOST {
	encode zstd gzip
	reverse_proxy 127.0.0.1:4322
}
CADDY

echo "== Firewall da máquina (portas 80 e 443)"
if command -v iptables >/dev/null; then
  for PORT in 80 443; do
    if ! iptables -C INPUT -p tcp --dport "$PORT" -m state --state NEW -j ACCEPT 2>/dev/null; then
      POS=$(iptables -L INPUT --line-numbers -n | awk '$2=="REJECT"{print $1; exit}')
      iptables -I INPUT "${POS:-1}" -p tcp --dport "$PORT" -m state --state NEW -j ACCEPT
    fi
  done
  command -v netfilter-persistent >/dev/null && netfilter-persistent save >/dev/null || true
fi

systemctl daemon-reload
systemctl enable --now fel-dubas
systemctl restart fel-dubas
systemctl enable caddy
systemctl reload-or-restart caddy

echo "== Verificação local"
for _ in $(seq 1 20); do
  curl -fsS http://127.0.0.1:4322/api/public/archive >/dev/null 2>&1 && break
  sleep 1
done
if curl -fsS http://127.0.0.1:4322/api/public/archive >/dev/null; then
  echo "Servidor respondendo."
else
  echo "O servidor não respondeu. Veja: sudo journalctl -u fel-dubas -n 50" >&2
  exit 1
fi

echo
echo "Pronto. Endereço público: https://$HOST/"
echo "O certificado HTTPS pode levar um ou dois minutos na primeira vez."
if [ "${NEWKEY:-0}" = 1 ]; then
  echo
  echo "IMPORTANTE: guarde a chave dos backups em local seguro (gerenciador de senhas):"
  echo "  sudo grep BACKUP_KEY_HEX $ENVFILE"
fi
echo "Para criar o acesso ao ateliê: sudo bash $APP/deploy/senha.sh"
