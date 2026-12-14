import { localServer } from './server.js';

const server = localServer();
server.listen(4173, '127.0.0.1', () => {
  console.log('Clavis is running at http://127.0.0.1:4173');
});
