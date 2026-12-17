# ECO · cuentas con Firebase

Login (mail y contraseña, o Google), monedas y compras guardadas en la cuenta, historial de partidas y ranking semanal. Todo en el plan gratis de Firebase (Spark), que no pide tarjeta: si algo se pasa de la cuota gratis, se apaga hasta fin de mes en vez de cobrar.

No hay servidor propio: las reglas de `firestore.rules` hacen de servidor.

- Nadie puede leer ni cambiar los datos de otro jugador.
- Las monedas solo suben al terminar una partida: como mucho 1500 por partida y 1200 por día de misiones, con 15 segundos entre partidas.
- Al crear la cuenta, lo que había en el navegador pasa con un tope de 50.000 monedas.
- Cada fila del ranking tiene que coincidir con el perfil de su dueño.
- Los nombres van de 3 a 16 caracteres, sin malas palabras. El mail no lo ve nadie.

Como las partidas se juegan en el navegador, alguien que modifique el juego puede mentir dentro de esos topes.

## Crear el proyecto (una vez, unos 10 minutos)

1. Entrá a <https://console.firebase.google.com> con tu cuenta de Google y tocá **Crear un proyecto**. Nombre: `eco-juego` (o el que quieras). Google Analytics no hace falta.
2. **Authentication** → **Comenzar** → pestaña **Método de acceso**:
   - Activá **Correo electrónico/contraseña** (solo la primera opción).
   - Activá **Google**: elegí un mail de asistencia y guardá.
3. **Authentication** → **Configuración** → **Dominios autorizados** → **Agregar dominio**: `eco-two-self.vercel.app`.
4. **Firestore Database** → **Crear base de datos** → ubicación `southamerica-east1 (São Paulo)` → **modo de producción**.
5. En Firestore, pestaña **Reglas**: borrá lo que hay, pegá todo el contenido de `firestore.rules` y tocá **Publicar**.
6. Engranaje → **Configuración del proyecto** → abajo, **Tus apps** → ícono **`</>`** (web). Nombre: `eco-web`. No hace falta Hosting. Te muestra un bloque `firebaseConfig`.
7. Pasale a Claude los valores `apiKey`, `authDomain`, `projectId` y `appId`. No son secretos: van en `cloud-config.js`, dentro del juego. Desde ese momento aparece el botón **Entrar** en el lobby.

## Cuotas gratis que usa

- Authentication: hasta 50.000 jugadores activos por mes.
- Firestore: cada partida escribe 3 documentos; ver la cuenta lee unos 20; el ranking lee 25.
