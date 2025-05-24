// Mock implementation of the 'tls' module for React Native
// This provides just enough functionality to prevent errors

const net = require('./net');
const EventEmitter = require('events');

class TLSSocket extends net.Socket {
  constructor(socket, options) {
    super();
    this.authorized = false;
    this.authorizationError = 'TLS not supported in React Native';
  }
}

module.exports = {
  TLSSocket,
  connect: (options) => {
    const socket = new TLSSocket();
    process.nextTick(() => {
      socket.emit('error', new Error('TLS connection not supported in React Native'));
    });
    return socket;
  },
  createServer: () => {
    const server = new EventEmitter();
    server.listen = () => server;
    server.close = (cb) => {
      if (cb) cb();
      return server;
    };
    return server;
  }
};
