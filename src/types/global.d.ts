interface EyeDropperResult {
  sRGBHex: string;
}

interface EyeDropperConstructor {
  new (): {
    open: () => Promise<EyeDropperResult>;
  };
}

interface Window {
  EyeDropper?: EyeDropperConstructor;
}
