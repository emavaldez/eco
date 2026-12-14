#!/usr/bin/env bash
# ECO · despliega las cuentas en AWS. Correrlo en AWS CloudShell:
#   git clone https://github.com/emavaldez/eco && bash eco/backend/deploy.sh tu@mail.com
# El mail es para el aviso de presupuesto (opcional). La región por defecto es São Paulo.
set -euo pipefail
EMAIL="${1:-}"
REGION="${AWS_REGION:-sa-east-1}"
STACK="eco-cuentas"
cd "$(dirname "$0")"

echo "1/3 · Creando o actualizando los recursos en $REGION (tarda 1 a 3 minutos)…"
aws cloudformation deploy --region "$REGION" --stack-name "$STACK" --template-file template.yaml \
  --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset --parameter-overrides "AlertEmail=$EMAIL"

out() { aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
FN="$(out FunctionName)"; POOL="$(out UserPoolId)"; CLIENT="$(out ClientId)"; URL="$(out ApiUrl)"; URL="${URL%/}"

echo "2/3 · Subiendo el código de la API…"
rm -f /tmp/eco-api.zip
python3 -c "import zipfile,sys; z=zipfile.ZipFile('/tmp/eco-api.zip','w',zipfile.ZIP_DEFLATED); [z.write('lambda/'+f, f) for f in ('index.mjs','core.mjs','jwt.mjs')]; z.close()"
aws lambda update-function-code --region "$REGION" --function-name "$FN" --zip-file fileb:///tmp/eco-api.zip >/dev/null
aws lambda wait function-updated --region "$REGION" --function-name "$FN"

echo "3/3 · Probando la API…"
CODE="$(curl -s -o /dev/null -w '%{http_code}' "$URL/me")"
if [ "$CODE" = "401" ]; then echo "   La API responde bien (pide iniciar sesión)."; else echo "   Ojo: la API respondió $CODE en vez de 401."; fi

cat <<EOF

Listo. Pasale a Claude estas cuatro líneas (no son secretas: van dentro del juego):

export default {
  region: '$REGION',
  userPoolId: '$POOL',
  clientId: '$CLIENT',
  api: '$URL',
};
EOF
