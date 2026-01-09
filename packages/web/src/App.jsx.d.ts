declare module './App.jsx' {
  import type { ComponentType } from 'react';
  const App: ComponentType;
  export default App;
}

declare module '../App.jsx' {
  import type { ComponentType } from 'react';
  const App: ComponentType;
  export default App;
}
