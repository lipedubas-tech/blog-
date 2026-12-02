#!/usr/bin/env bash
# Define o e-mail e a senha do ateliê na máquina e reinicia o serviço.
# Uso: sudo bash /opt/fel-dubas/deploy/senha.sh
set -euo pipefail
export PATH="/usr/local/bin:$PATH"
ENVFILE=/etc/fel-dubas/fel-dubas.env
[ "$(id -u)" = 0 ] || { echo "Execute com sudo." >&2; exit 1; }
[ -f "$ENVFILE" ] || { echo "Rode o instalar.sh antes." >&2; exit 1; }
read -rp 'E-mail do ateliê: ' email
[[ "$email" =~ ^[^[:space:]@]+@[^[:space:]@]+$ ]] || { echo "E-mail inválido." >&2; exit 1; }
read -rsp 'Senha do ateliê (14+ caracteres): ' pw; printf '\n' >&2
read -rsp 'Repita a senha: ' pw2; printf '\n' >&2
[ "$pw" = "$pw2" ] || { echo "As senhas não conferem." >&2; exit 1; }
hash=$(printf '%s' "$pw" | node /opt/fel-dubas/scripts/password.mjs)
unset pw pw2
tmp=$(mktemp "$ENVFILE.XXXX")
grep -v '^OWNER_EMAIL=\|^OWNER_PASSWORD_HASH=' "$ENVFILE" > "$tmp"
printf 'OWNER_EMAIL=%s\nOWNER_PASSWORD_HASH=%s\n' "$email" "$hash" >> "$tmp"
chown root:feldubas "$tmp"; chmod 640 "$tmp"
mv "$tmp" "$ENVFILE"
systemctl restart fel-dubas
echo "Senha definida. Abra https://SEU-ENDERECO/studio/ e entre."
