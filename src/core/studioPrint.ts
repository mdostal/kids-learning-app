export const dyes = [
  ['indigo blue', '●', '#395ba7'], ['saffron yellow', '▲', '#f6bc36'],
  ['berry red', '♥', '#ce395f'], ['pine green', '◆', '#13736c'],
  ['meadow green', '✿', '#70ad41'], ['violet', '★', '#8753ad'],
  ['orange', '☀', '#ed712b'], ['teal', '☾', '#199ead'],
  ['lime', '✦', '#b4cc40'], ['chestnut', '■', '#965241'],
] as const;
/** The same repeat in normalized coordinates on the loom and the wearable. */
export function patternStamp(recipe: string) {
  const [print, fiber, ...thread] = [...recipe].map(Number);
  const colors = thread.map(i => parseInt(dyes[i][2].slice(1), 16));
  return (x: number, y: number) => {
    const col = Math.floor(x * 8);
    const zig = Math.abs(x * 8 % 2 - 1);
    const spiral = Math.atan2(y-.5, x-.5) / (2*Math.PI) + 3*Math.hypot(x-.5, y-.5);
    const row = print === 4 ? spiral * colors.length : y * 12 +
      (print === 1 ? col : print === 2 ? zig + col : print === 3 ? zig : 0);
    const rgb = colors[(Math.floor(row) % colors.length + colors.length) % colors.length];
    const grain = fiber === 1 ? Math.sin(1357*x + Math.cos(753*y)*9)
      : fiber === 2 ? Math.sin(130*x)*Math.cos(110*y) : Math.sin(16*(x+y));
    const shade = 1 + grain * .14 - (row % 1 < .06 && row >= 0 ? .15 : 0);
    return [(rgb >> 16)*shade, ((rgb >> 8)&255)*shade, (rgb&255)*shade];
  };
}
