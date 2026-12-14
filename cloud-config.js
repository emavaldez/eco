/* Datos públicos de las cuentas en AWS: no son secretos, van dentro del juego.
   Los imprime backend/deploy.sh al terminar. Vacíos = el juego guarda solo en este navegador. */
export default {
  region: '',
  userPoolId: '',
  clientId: '',
  api: '',
  hosts: ['eco-two-self.vercel.app', 'localhost', '127.0.0.1'],
  home: 'https://eco-two-self.vercel.app',
};
