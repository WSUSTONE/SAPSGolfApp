// Mock implementation of the 'net' module for React Native
// This provides just enough functionality to prevent errors

const EventEmitter = require('events');

class Socket extends EventEmitter {
  constructor(options) {
    super();
    this.destroyed = false;
    this.readable = true;
    this.writable = true;
  }

  connect() {
    // Mock implementation
    setTimeout(() => {
      this.emit('error', new Error('Socket connection not supported in React Native'));
    }, 0);
    return this;
  }

  end() {
    this.destroyed = true;
    this.readable = false;
    this.writable = false;
    this.emit('close');
    return this;
  }

  destroy() {
    if (!this.destroyed) {
      this.destroyed = true;
      this.readable = false;
      this.writable = false;
      this.emit('close');
    }
    return this;
  }

  write() {
    // Mock implementation
    return true;
  }
}

function createConnection() {
  return new Socket();
}

module.exports = {
  Socket,
  createConnection,
  createServer: () => {
    const server = new EventEmitter();
    server.listen = () => server;
    server.close = (cb) => {
      if (cb) cb();
      return server;
    };
    return server;
  },
  connect: createConnection,
  isIP: () => 0,
  isIPv4: () => false,
  isIPv6: () => false
};
