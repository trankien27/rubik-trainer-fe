declare module 'min2phase.js' {
  export interface Min2PhaseSearch {
    solution(
      facelets: string,
      maxDepth?: number,
      probeMax?: number,
      probeMin?: number,
      verbose?: number
    ): string;
  }

  export interface Min2PhaseModule {
    Search: new () => Min2PhaseSearch;
    solve(facelets: string): string;
    randomCube(): string;
    fromScramble(scramble: string): string;
    initFull(): void;
    INVERSE_SOLUTION: number;
  }

  const min2phase: Min2PhaseModule;
  export default min2phase;
}
