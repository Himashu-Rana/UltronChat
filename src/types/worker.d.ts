// Add TypeScript declaration for worker files
declare module "*.worker.ts" {
  class WebpackWorker extends Worker {
    constructor();
  }

  // eslint-disable-next-line import/no-default-export
  export default WebpackWorker;
}

// Simpler declaration for directly importing worker files
declare module "*.worker" {
  class WebpackWorker extends Worker {
    constructor();
  }

  // eslint-disable-next-line import/no-default-export
  export default WebpackWorker;
}

// Add TypeScript declaration for worker files (alternative syntax)
declare module "*?worker" {
  const workerConstructor: {
    new (): Worker;
  };
  export default workerConstructor;
}
