// packages/web/src/mocks/async-storage.ts
const AsyncStorage = {
  setItem: async (key: string, value: string) => {
    console.warn(`AsyncStorage.setItem is mocked for web. Key: ${key}, Value: ${value}`);
    return;
  },
  getItem: async (key: string) => {
    console.warn(`AsyncStorage.getItem is mocked for web. Key: ${key}`);
    return null;
  },
  removeItem: async (key: string) => {
    console.warn(`AsyncStorage.removeItem is mocked for web. Key: ${key}`);
    return;
  },
  clear: async () => {
    console.warn('AsyncStorage.clear is mocked for web');
    return;
  },
  getAllKeys: async () => {
    console.warn('AsyncStorage.getAllKeys is mocked for web');
    return [];
  },
};

export default AsyncStorage;
