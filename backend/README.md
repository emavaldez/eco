# ECO · cuentas en la nube

Login, monedas y compras guardadas en la cuenta, historial de partidas y ranking semanal. Todo entra en lo que AWS da gratis sin vencimiento:

| Pieza | Servicio | Gratis |
| --- | --- | --- |
| Login | Amazon Cognito (plan Lite) | 10.000 jugadores activos por mes |
| Datos | Amazon DynamoDB (capacidad aprovisionada 10 de lectura y 15 de escritura) | 25 GB y 25/25 de capacidad |
| API | AWS Lambda con Function URL | 1 millón de pedidos por mes |

No hay partidas online todavía: cada partida se juega en el navegador y al terminar se manda el resultado.

## Desplegar (una vez, unos 5 minutos)

1. Entrá a la consola de AWS con tu cuenta y elegí la región **São Paulo (sa-east-1)** arriba a la derecha.
2. Abrí **CloudShell** (el ícono `>_` de la barra de arriba).
3. Pegá esto, con tu mail para el aviso de gastos:

   ```bash
   git clone https://github.com/emavaldez/eco && bash eco/backend/deploy.sh tu@mail.com
   ```

4. Al final aparecen cuatro líneas (`region`, `userPoolId`, `clientId`, `api`). No son secretas: van en `cloud-config.js` y desde ese momento aparece el botón **Entrar** en el lobby del juego.

AWS te va a mandar un mail para confirmar el aviso de presupuesto (avisa si el mes pasa de USD 1).

## Qué protege el servidor

- Cada pedido tiene que traer un token válido de Cognito.
- Las monedas solo suben con partidas: como mucho 1500 por partida y 1200 por día de misiones, con 15 s entre partidas.
- El guardado no puede subir monedas. Lo que tenías en el navegador pasa a la cuenta una sola vez, con un tope de 50.000.
- Los nombres van de 3 a 16 caracteres, sin malas palabras. El mail no lo ve nadie.
- "Borrar mi cuenta" borra el usuario de Cognito y todos sus datos.

Como las partidas se juegan en el navegador, alguien que modifique el juego puede mentir dentro de esos topes.

## Probar

```bash
node --test backend/test/api.test.mjs
```
